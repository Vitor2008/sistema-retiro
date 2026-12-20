// ============================================================================
// Perguntas extras (selects) do formulário público, definidas por evento.
// ============================================================================

import type { CampoExtra, RespostaExtra } from '../types.js'

/** Limpa o que veio do cliente: descarta perguntas sem texto ou sem opções e
 *  opções vazias/repetidas. */
export function normalizarCamposExtras(entrada: unknown): CampoExtra[] {
  if (!Array.isArray(entrada)) return []
  const ids = new Set<string>()
  const campos: CampoExtra[] = []
  for (const c of entrada as Partial<CampoExtra>[]) {
    const id = String(c?.id ?? '').trim()
    const pergunta = String(c?.pergunta ?? '').trim()
    const opcoes = Array.from(
      new Set((Array.isArray(c?.opcoes) ? c.opcoes : []).map((o) => String(o).trim()).filter(Boolean)),
    )
    if (!id || ids.has(id) || !pergunta || !opcoes.length) continue
    ids.add(id)
    campos.push({ id, pergunta, opcoes, obrigatorio: c.obrigatorio !== false })
  }
  return campos
}

/** Valida as respostas ({ [idDaPergunta]: opção }) contra as perguntas do
 *  evento. Lança erro com mensagem para o inscrito. */
export function validarRespostasExtras(campos: CampoExtra[], entrada: unknown): RespostaExtra[] {
  const mapa = (entrada && typeof entrada === 'object' ? entrada : {}) as Record<string, unknown>
  const respostas: RespostaExtra[] = []
  for (const c of campos) {
    const resposta = String(mapa[c.id] ?? '').trim()
    if (!resposta) {
      if (c.obrigatorio) throw new Error(`Responda: ${c.pergunta}`)
      continue
    }
    if (!c.opcoes.includes(resposta))
      throw new Error(`Opção indisponível em "${c.pergunta}". Recarregue a página e escolha novamente.`)
    respostas.push({ id: c.id, pergunta: c.pergunta, resposta })
  }
  return respostas
}
