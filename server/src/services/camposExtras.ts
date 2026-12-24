// ============================================================================
// Perguntas extras (lista de opções ou texto) do formulário público, definidas por evento.
// ============================================================================

import type { CampoExtra, RespostaExtra } from '../types.js'

/** Tamanho máximo de uma resposta em texto (igual ao do formulário). */
const MAX_RESPOSTA_TEXTO = 500

/** Limpa o que veio do cliente: descarta perguntas sem texto, listas sem opções
 *  e opções vazias/repetidas. */
export function normalizarCamposExtras(entrada: unknown): CampoExtra[] {
  if (!Array.isArray(entrada)) return []
  const ids = new Set<string>()
  const campos: CampoExtra[] = []
  for (const c of entrada as Partial<CampoExtra>[]) {
    const id = String(c?.id ?? '').trim()
    const pergunta = String(c?.pergunta ?? '').trim()
    const tipo = c?.tipo === 'texto' ? 'texto' : 'select'
    const opcoes =
      tipo === 'texto'
        ? []
        : Array.from(
            new Set((Array.isArray(c?.opcoes) ? c.opcoes : []).map((o) => String(o).trim()).filter(Boolean)),
          )
    if (!id || ids.has(id) || !pergunta || (tipo === 'select' && !opcoes.length)) continue
    ids.add(id)
    const campo: CampoExtra = { id, pergunta, tipo, opcoes, obrigatorio: c.obrigatorio !== false }
    // Pergunta que define o valor: só uma por evento, só em lista e só se todas
    // as opções tiverem preço. Sempre obrigatória.
    if (c.defineValor && tipo === 'select' && !campos.some((x) => x.defineValor)) {
      const brutos = (c.valores && typeof c.valores === 'object' ? c.valores : {}) as Record<string, unknown>
      const valores: Record<string, number> = {}
      for (const o of opcoes) {
        const v = Number(brutos[o])
        if (brutos[o] !== null && brutos[o] !== '' && Number.isFinite(v) && v >= 0) valores[o] = Math.round(v * 100) / 100
      }
      if (opcoes.every((o) => o in valores)) {
        campo.defineValor = true
        campo.valores = valores
        campo.obrigatorio = true
        const linksBrutos = (c.links && typeof c.links === 'object' ? c.links : {}) as Record<string, unknown>
        const links: Record<string, string> = {}
        for (const o of opcoes) {
          const url = String(linksBrutos[o] ?? '').trim()
          if (/^https?:\/\/\S+$/i.test(url)) links[o] = url
        }
        if (Object.keys(links).length) campo.links = links
      }
    }
    campos.push(campo)
  }
  return campos
}

/** Valor da inscrição pela opção escolhida na pergunta que define o valor.
 *  null = o evento não tem essa pergunta (vale o valor do evento). */
export function valorPelaOpcao(campos: CampoExtra[], respostas: RespostaExtra[]): number | null {
  const campo = campos.find((c) => c.defineValor && c.valores)
  if (!campo) return null
  const resposta = respostas.find((r) => r.id === campo.id)?.resposta ?? ''
  const v = campo.valores?.[resposta]
  return typeof v === 'number' ? v : null
}

/** Valida as respostas ({ [idDaPergunta]: resposta }) contra as perguntas do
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
    if (c.tipo === 'texto') {
      if (resposta.length > MAX_RESPOSTA_TEXTO)
        throw new Error(`Resposta muito longa em "${c.pergunta}" (máximo de ${MAX_RESPOSTA_TEXTO} caracteres).`)
    } else if (!c.opcoes.includes(resposta))
      throw new Error(`Opção indisponível em "${c.pergunta}". Recarregue a página e escolha novamente.`)
    respostas.push({ id: c.id, pergunta: c.pergunta, resposta })
  }
  return respostas
}
