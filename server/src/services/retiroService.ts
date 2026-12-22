import { retiroRepository } from '../repositories/retiroRepository.js'
import { categoriaRepository, conducaoRepository } from '../repositories/listaRepository.js'
import type { Retiro } from '../types.js'
import { normalizarCamposExtras } from './camposExtras.js'
import type { TokenPayload } from './authService.js'

function uid(): string {
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

function slugify(nome: string): string {
  // NFD decompõe acentos; remover não-ASCII descarta os diacríticos.
  const base = nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\x00-\x7f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return base || 'retiro'
}

async function slugUnico(base: string): Promise<string> {
  let slug = base
  let n = 2
  while (await retiroRepository.getBySlug(slug)) {
    slug = base + '-' + n
    n++
  }
  return slug
}

export const retiroService = {
  list: () => retiroRepository.list(),
  get: (id: string) => retiroRepository.get(id),

  /** Retiros visíveis para o usuário: adm vê todos; os demais, só os eventos em
   *  cuja equipe estão. Lista vazia num evento = somente administradores. */
  async listForUser(user: TokenPayload): Promise<Retiro[]> {
    if (user.acessos?.includes('adm')) return retiroRepository.list()
    return retiroRepository.listByUsuario(user.sub)
  },

  /** O usuário pode abrir este evento? Reaproveita listForUser para não ter
   *  duas cópias da regra de visibilidade. */
  async podeAcessar(user: TokenPayload, retiroId: string): Promise<boolean> {
    if (user.acessos?.includes('adm')) return true
    const visiveis = await this.listForUser(user)
    return visiveis.some((r) => r.id === retiroId)
  },

  getAcesso: (id: string) => retiroRepository.getAcesso(id),

  async setAcesso(id: string, ids: unknown): Promise<number[]> {
    const atual = await retiroRepository.get(id)
    if (!atual) throw new Error('Evento não encontrado.')
    const limpos = Array.from(
      new Set((Array.isArray(ids) ? ids : []).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0)),
    )
    await retiroRepository.setAcesso(id, limpos)
    return limpos
  },

  /** Cria um retiro e semeia as listas padrão (categorias e conduções). */
  async create(input: Partial<Retiro>): Promise<Retiro> {
    if (!input.nome?.trim()) throw new Error('Informe o nome do retiro.')
    if (input.pixProprio && !String(input.pixChave ?? '').trim())
      throw new Error('Informe a chave PIX do evento.')
    if (input.whatsappAtivo && !String(input.whatsappLink ?? '').trim())
      throw new Error('Informe o link do grupo do WhatsApp.')
    if (input.comprovanteWhatsAtivo && !String(input.comprovanteWhats ?? '').trim())
      throw new Error('Informe o WhatsApp de quem recebe os comprovantes.')
    const id = uid()
    const slug = await slugUnico(slugify(input.nome))
    const retiro: Retiro = {
      id,
      nome: input.nome.trim(),
      inicio: input.inicio ?? '',
      fim: input.fim ?? '',
      valor: input.valor ?? 0,
      max: input.max ?? 0,
      oferta: 0,
      local: input.local ?? '',
      saida: input.saida ?? '',
      tipo: input.tipo === 'avulso' ? 'avulso' : 'retiro',
      descricao: input.descricao ?? '',
      linkPagamento: input.linkPagamento ?? '',
      pixProprio: !!input.pixProprio,
      pixChave: String(input.pixChave ?? '').trim(),
      pixInfo: String(input.pixInfo ?? '').trim(),
      pixQrId: input.pixQrId ?? null,
      whatsappAtivo: !!input.whatsappAtivo,
      whatsappLink: String(input.whatsappLink ?? '').trim(),
      comprovanteWhatsAtivo: !!input.comprovanteWhatsAtivo,
      comprovanteWhats: String(input.comprovanteWhats ?? '').trim(),
      camposExtras: normalizarCamposExtras(input.camposExtras),
      formTitulo: input.formTitulo ?? '',
      formDescricao: input.formDescricao ?? '',
      formVersiculo: input.formVersiculo ?? '',
      formVersiculoRef: input.formVersiculoRef ?? '',
      mostrarLider: input.mostrarLider !== false,
      mostrarPredio: input.mostrarPredio !== false,
      mostrarConducao: input.mostrarConducao !== false,
      mostrarIdade: input.mostrarIdade !== false,
      mostrarGenero: input.mostrarGenero !== false,
      mostrarTelefone: input.mostrarTelefone !== false,
      mostrarNascimento: input.mostrarNascimento !== false,
      aberto: input.aberto ?? true,
      slug,
      bannerId: input.bannerId ?? null,
      criadoEm: new Date().toISOString(),
    }
    await retiroRepository.create(retiro)
    await categoriaRepository.seedDefaults(id)
    await conducaoRepository.seedDefaults(id)
    return retiro
  },

  async update(id: string, patch: Partial<Retiro>): Promise<Retiro> {
    const atual = await retiroRepository.get(id)
    if (!atual) throw new Error('Retiro não encontrado.')
    await retiroRepository.save(id, { ...patch, id })
    return (await retiroRepository.get(id))!
  },

  /** Exclui um evento — só permitido com o link de inscrição fechado E todas as
   *  inscrições canceladas (nenhuma ativa). Remove em cascata os dados do evento. */
  async remove(id: string): Promise<void> {
    const retiro = await retiroRepository.get(id)
    if (!retiro) throw new Error('Evento não encontrado.')
    if (retiro.aberto)
      throw new Error('Feche o link de inscrição antes de excluir o evento.')
    const ativas = await retiroRepository.countInscricoesAtivas(id)
    if (ativas > 0)
      throw new Error(
        'Não é possível excluir: há inscrições ativas. Cancele todas as inscrições antes.',
      )
    await retiroRepository.remove(id)
  },
}
