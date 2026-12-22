import { and, asc, eq, ne } from 'drizzle-orm'
import { db } from '../db/client.js'
import { escalas, inscritos, retiros } from '../db/schema.js'
import type { Retiro } from '../types.js'

type Row = typeof retiros.$inferSelect

function toDTO(row: Row): Retiro {
  return {
    id: row.id,
    nome: row.nome,
    inicio: row.inicio,
    fim: row.fim,
    valor: row.valor,
    max: row.max,
    oferta: row.oferta,
    local: row.local,
    saida: row.saida,
    tipo: row.tipo,
    descricao: row.descricao,
    linkPagamento: row.linkPagamento,
    pixProprio: row.pixProprio,
    pixChave: row.pixChave,
    pixInfo: row.pixInfo,
    pixQrId: row.pixQrId,
    whatsappAtivo: row.whatsappAtivo,
    whatsappLink: row.whatsappLink,
    comprovanteWhatsAtivo: row.comprovanteWhatsAtivo,
    comprovanteWhats: row.comprovanteWhats,
    camposExtras: row.camposExtras,
    formTitulo: row.formTitulo,
    formDescricao: row.formDescricao,
    formVersiculo: row.formVersiculo,
    formVersiculoRef: row.formVersiculoRef,
    mostrarLider: row.mostrarLider,
    mostrarPredio: row.mostrarPredio,
    mostrarConducao: row.mostrarConducao,
    mostrarIdade: row.mostrarIdade,
    mostrarGenero: row.mostrarGenero,
    mostrarTelefone: row.mostrarTelefone,
    mostrarNascimento: row.mostrarNascimento,
    aberto: row.aberto,
    slug: row.slug,
    bannerId: row.bannerId,
    criadoEm: row.criadoEm,
  }
}

export const retiroRepository = {
  /** Todos os retiros, mais recentes primeiro. */
  async list(): Promise<Retiro[]> {
    const rows = await db.select().from(retiros).orderBy(asc(retiros.criadoEm))
    return rows.map(toDTO).reverse()
  },

  async get(id: string): Promise<Retiro | null> {
    const [row] = await db.select().from(retiros).where(eq(retiros.id, id))
    return row ? toDTO(row) : null
  },

  async getBySlug(slug: string): Promise<Retiro | null> {
    if (!slug) return null
    const [row] = await db.select().from(retiros).where(eq(retiros.slug, slug))
    return row ? toDTO(row) : null
  },

  /** Nomes dos prédios participantes de um evento. */
  async getPredios(retiroId: string): Promise<string[]> {
    const [row] = await db
      .select({ p: retiros.prediosParticipantes })
      .from(retiros)
      .where(eq(retiros.id, retiroId))
    return row?.p ?? []
  },

  /** Eventos em que um prédio (nome) participa. */
  /** Eventos que um usuário comum pode organizar: só os que o listam na equipe.
   *
   *  O prédio do usuário NÃO entra nesta conta. `prediosParticipantes` diz para
   *  quem o evento é (campo "Qual prédio?" do formulário público), não quem o
   *  administra — misturar as duas coisas fazia um evento de vários prédios
   *  aparecer para todo mundo. */
  async listByUsuario(userId: number): Promise<Retiro[]> {
    const rows = await db.select().from(retiros).orderBy(asc(retiros.criadoEm))
    return rows
      .filter((r) => (r.usuariosPermitidos ?? []).includes(userId))
      .map(toDTO)
      .reverse()
  },

  /** Ids dos usuários que formam a equipe do evento ([] = somente adm). */
  async getAcesso(id: string): Promise<number[]> {
    const [row] = await db
      .select({ ids: retiros.usuariosPermitidos })
      .from(retiros)
      .where(eq(retiros.id, id))
    return row?.ids ?? []
  },

  async setAcesso(id: string, ids: number[]): Promise<void> {
    await db.update(retiros).set({ usuariosPermitidos: ids }).where(eq(retiros.id, id))
  },

  async create(dto: Retiro): Promise<Retiro> {
    await db.insert(retiros).values(dto)
    return dto
  },

  /** Atualiza um retiro existente (por id). */
  async save(id: string, dto: Partial<Retiro>): Promise<void> {
    const { id: _omit, ...set } = dto as Retiro
    await db.update(retiros).set(set).where(eq(retiros.id, id))
  },

  /** Quantidade de inscrições NÃO canceladas de um evento (bloqueia exclusão). */
  async countInscricoesAtivas(retiroId: string): Promise<number> {
    const rows = await db
      .select({ id: inscritos.id })
      .from(inscritos)
      .where(and(eq(inscritos.retiroId, retiroId), ne(inscritos.statusInscricao, 'cancelada')))
    return rows.length
  },

  async remove(id: string): Promise<void> {
    // As tabelas filhas (inscritos, líderes, despesas, quartos, etc.) têm FK
    // ON DELETE cascade. A escala é keyed pelo id do retiro sem FK, então some
    // manualmente antes.
    await db.delete(escalas).where(eq(escalas.id, id))
    await db.delete(retiros).where(eq(retiros.id, id))
  },
}
