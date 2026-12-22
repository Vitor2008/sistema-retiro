import { and, eq, isNotNull } from 'drizzle-orm'
import { db } from '../db/client.js'
import {
  categorias,
  conducoes,
  coordenacoes,
  despesas,
  escalas,
  inscritos,
  lideres,
  pagamentos,
  produtos,
  quartos,
  retiros,
  vendaItens,
  vendas,
} from '../db/schema.js'
import { normalizarCamposExtras } from '../services/camposExtras.js'
import type { DomainSnapshot } from '../types.js'
import { coordenacaoRepository } from './coordenacaoRepository.js'
import { despesaRepository } from './despesaRepository.js'
import { escalaRepository } from './escalaRepository.js'
import { inscritoRepository } from './inscritoRepository.js'
import {
  categoriaRepository,
  conducaoRepository,
  lideresRepository,
} from './listaRepository.js'
import { produtoRepository } from './produtoRepository.js'
import { quartoRepository } from './quartoRepository.js'
import { retiroRepository } from './retiroRepository.js'
import { vendaRepository } from './vendaRepository.js'

/** Remove itens com id repetido, mantendo a última ocorrência. Evita "duplicate
 *  key" caso o cliente envie ids duplicados (ex.: clique-duplo). */
function dedupePorId<T extends { id: string }>(itens: T[]): T[] {
  return Array.from(new Map(itens.map((x) => [x.id, x])).values())
}

export const snapshotRepository = {
  /** Snapshot de UM retiro. */
  async loadAll(retiroId: string): Promise<DomainSnapshot | null> {
    const retiro = await retiroRepository.get(retiroId)
    if (!retiro) return null

    const [
      lideresLista,
      categoriasLista,
      conducoesLista,
      inscritosLista,
      quartosLista,
      coordenacoesLista,
      produtosLista,
      vendasLista,
      despesasLista,
      escala,
      retRow,
    ] = await Promise.all([
      lideresRepository.list(retiroId),
      categoriaRepository.list(retiroId),
      conducaoRepository.list(retiroId),
      inscritoRepository.list(retiroId),
      quartoRepository.list(retiroId),
      coordenacaoRepository.list(retiroId),
      produtoRepository.list(retiroId),
      vendaRepository.list(retiroId),
      despesaRepository.list(retiroId),
      escalaRepository.get(retiroId),
      db.select({ p: retiros.prediosParticipantes }).from(retiros).where(eq(retiros.id, retiroId)),
    ])
    const prediosLista = retRow[0]?.p ?? []

    return {
      retiro,
      lideres: lideresLista,
      categorias: categoriasLista,
      predios: prediosLista,
      conducoes: conducoesLista,
      inscritos: inscritosLista,
      quartos: quartosLista,
      coordenacoes: coordenacoesLista,
      produtos: produtosLista,
      vendas: vendasLista,
      despesas: despesasLista,
      escala,
    }
  },

  /** Substitui o estado de UM retiro (transacional, last-write-wins). Prédios
   *  NÃO são tocados aqui (são persistentes, geridos por endpoint próprio). */
  async replaceAll(retiroId: string, snap: DomainSnapshot, podeEditarPix: boolean): Promise<void> {
    await db.transaction(async (tx) => {
      // Limpa apenas o que é deste retiro. vendaItens e pagamentos caem por
      // cascata (FK) ao apagar vendas/inscritos.
      await tx.delete(vendas).where(eq(vendas.retiroId, retiroId))
      await tx.delete(quartos).where(eq(quartos.retiroId, retiroId))
      await tx.delete(coordenacoes).where(eq(coordenacoes.retiroId, retiroId))
      await tx.delete(produtos).where(eq(produtos.retiroId, retiroId))
      await tx.delete(despesas).where(eq(despesas.retiroId, retiroId))
      await tx.delete(lideres).where(eq(lideres.retiroId, retiroId))
      await tx.delete(categorias).where(eq(categorias.retiroId, retiroId))
      await tx.delete(conducoes).where(eq(conducoes.retiroId, retiroId))

      // Atualiza os campos editáveis do retiro.
      const r = snap.retiro
      await tx
        .update(retiros)
        .set({
          nome: r.nome,
          inicio: r.inicio,
          fim: r.fim,
          valor: r.valor,
          max: r.max,
          oferta: r.oferta,
          local: r.local,
          saida: r.saida,
          tipo: r.tipo,
          descricao: r.descricao,
          linkPagamento: r.linkPagamento,
          // O PIX define para onde vai o dinheiro: só muda por quem edita eventos.
          // Nos demais casos (ou campo ausente) mantém o que está gravado.
          ...(podeEditarPix
            ? { pixProprio: r.pixProprio, pixChave: r.pixChave, pixInfo: r.pixInfo, pixQrId: r.pixQrId }
            : {}),
          // Ausente (aparelho com versão antiga em cache) = mantém o que está gravado.
          whatsappAtivo: r.whatsappAtivo,
          whatsappLink: r.whatsappLink === undefined ? undefined : String(r.whatsappLink).trim(),
          comprovanteWhatsAtivo: r.comprovanteWhatsAtivo,
          comprovanteWhats: r.comprovanteWhats === undefined ? undefined : String(r.comprovanteWhats).trim(),
          camposExtras: r.camposExtras ? normalizarCamposExtras(r.camposExtras) : undefined,
          formTitulo: r.formTitulo ?? '',
          formDescricao: r.formDescricao ?? '',
          formVersiculo: r.formVersiculo ?? '',
          formVersiculoRef: r.formVersiculoRef ?? '',
          mostrarLider: r.mostrarLider,
          mostrarPredio: r.mostrarPredio,
          mostrarConducao: r.mostrarConducao,
          mostrarIdade: r.mostrarIdade ?? true,
          mostrarGenero: r.mostrarGenero ?? true,
          mostrarTelefone: r.mostrarTelefone ?? true,
          mostrarNascimento: r.mostrarNascimento ?? true,
          prediosParticipantes: snap.predios ?? [],
          aberto: r.aberto,
          slug: r.slug,
          bannerId: r.bannerId,
        })
        .where(eq(retiros.id, retiroId))

      if (snap.lideres.length)
        await tx
          .insert(lideres)
          .values(snap.lideres.map((l) => ({ nome: l.nome, predio: l.predio ?? '', retiroId })))
      if (snap.categorias.length)
        await tx.insert(categorias).values(snap.categorias.map((nome) => ({ nome, retiroId })))
      if (snap.conducoes.length)
        await tx.insert(conducoes).values(snap.conducoes.map((nome) => ({ nome, retiroId })))

      // Inscritos: MERGE (upsert), escopado ao retiro. Nunca apaga inscritos que
      // não vieram no snapshot (inscrições públicas sobrevivem a um save do admin).
      // Inscrições excluídas (exclusão lógica) são ignoradas: um aparelho com
      // cache antigo não as ressuscita.
      const excluidos = new Set(
        (
          await tx
            .select({ id: inscritos.id })
            .from(inscritos)
            .where(and(eq(inscritos.retiroId, retiroId), isNotNull(inscritos.excluidoEm)))
        ).map((r) => r.id),
      )
      const inscritosAtivos = snap.inscritos.filter((p) => !excluidos.has(p.id))
      for (const p of inscritosAtivos) {
        const row = {
          id: p.id,
          retiroId,
          nome: p.nome,
          genero: p.genero,
          tipo: p.tipo,
          idade: p.idade,
          dataNascimento: p.dataNascimento,
          valor: p.valor ?? null,
          vez: p.vez,
          dormeChacara: p.dormeChacara ?? '',
          lider: p.lider,
          predio: p.predio,
          conducao: p.conducao,
          forma: p.forma,
          tel: p.tel,
          statusInscricao: p.statusInscricao,
          cancelInfo: p.cancelInfo,
          comprovante: p.comprovante,
          comprovanteId: p.comprovanteId,
          quarto: p.quarto,
          criadoEm: p.criadoEm || new Date().toISOString(),
          cortesia: p.cortesia ?? false,
          cortesiaMotivo: p.cortesiaMotivo ?? '',
          presente: p.presente ?? false,
          // Ausente (aparelho com versão antiga em cache) = mantém o que está gravado.
          respostasExtras: p.respostasExtras,
        }
        // No update, NÃO sobrescreve criadoEm (preserva a data original da inscrição).
        const { criadoEm: _ce, ...setSemCriadoEm } = row
        await tx.insert(inscritos).values(row).onConflictDoUpdate({ target: inscritos.id, set: setSemCriadoEm })
        await tx.delete(pagamentos).where(eq(pagamentos.inscritoId, p.id))
      }
      const pags = inscritosAtivos.flatMap((p) =>
        p.pagamentos.map((pg, i) => ({
          inscritoId: p.id,
          ordem: i,
          valor: pg.valor,
          oferta: pg.oferta,
          forma: pg.forma,
          obs: pg.obs,
          data: pg.data,
          usuario: pg.usuario,
          dataPrevista: pg.dataPrevista ?? null,
        })),
      )
      if (pags.length) await tx.insert(pagamentos).values(pags)

      const quartosU = dedupePorId(snap.quartos)
      const coordenacoesU = dedupePorId(snap.coordenacoes ?? [])
      const produtosU = dedupePorId(snap.produtos)
      const despesasU = dedupePorId(snap.despesas)
      const vendasU = dedupePorId(snap.vendas)

      if (quartosU.length)
        await tx.insert(quartos).values(quartosU.map((q) => ({ ...q, retiroId })))
      if (coordenacoesU.length)
        await tx.insert(coordenacoes).values(coordenacoesU.map((c) => ({ ...c, retiroId })))
      if (produtosU.length)
        await tx.insert(produtos).values(
          produtosU.map((p) => ({
            id: p.id,
            retiroId,
            nome: p.nome,
            valor: p.valor,
            estoque: p.estoque,
            catalogoId: p.catalogoId ?? null,
            ativo: p.ativo ?? true,
          })),
        )
      if (despesasU.length)
        await tx.insert(despesas).values(despesasU.map((d) => ({ ...d, retiroId })))

      if (vendasU.length) {
        await tx.insert(vendas).values(
          vendasU.map((v) => ({
            id: v.id,
            retiroId,
            tipo: v.tipo,
            cliente: v.cliente,
            forma: v.forma,
            status: v.status,
            data: v.data,
          })),
        )
        const itens = vendasU.flatMap((v) =>
          v.itens.map((i) => ({
            vendaId: v.id,
            itemId: i.id,
            nome: i.nome,
            valor: i.valor,
            qtd: i.qtd,
          })),
        )
        if (itens.length) await tx.insert(vendaItens).values(itens)
      }

      // Prédios participantes já foram gravados no update do retiro acima
      // (retiros.predios_participantes). O catálogo de prédios é gerido à parte.

      await tx
        .insert(escalas)
        .values({ id: retiroId, data: snap.escala ?? null })
        .onConflictDoUpdate({ target: escalas.id, set: { data: snap.escala ?? null } })
    })
  },
}
