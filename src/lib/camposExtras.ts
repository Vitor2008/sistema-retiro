import type { CampoExtra, Inscrito, RespostaExtra, Retiro } from '../types'

/** Tamanho máximo de uma resposta em texto (o servidor aplica o mesmo limite). */
export const MAX_RESPOSTA_TEXTO = 500

export function novoCampoExtra(tipo: 'select' | 'texto'): CampoExtra {
  return {
    id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    pergunta: '',
    tipo,
    opcoes: [],
    obrigatorio: true,
  }
}

/** Remove espaços, opções vazias e repetidas antes de salvar. Na pergunta que
 *  define o valor, guarda só os preços das opções que existem. */
export function limparCamposExtras(campos: CampoExtra[]): CampoExtra[] {
  return campos.map((c) => {
    const opcoes = c.tipo === 'texto' ? [] : Array.from(new Set(c.opcoes.map((o) => o.trim()).filter(Boolean)))
    const { defineValor: _d, valores: _v, links: _l, ...base } = c
    if (!c.defineValor || c.tipo === 'texto') return { ...base, pergunta: c.pergunta.trim(), opcoes }
    const valores: Record<string, number> = {}
    const links: Record<string, string> = {}
    for (const o of opcoes) {
      if (typeof c.valores?.[o] === 'number') valores[o] = c.valores[o]
      const url = (c.links?.[o] ?? '').trim()
      if (url) links[o] = url
    }
    return { ...base, pergunta: c.pergunta.trim(), opcoes, obrigatorio: true, defineValor: true, valores, links }
  })
}

/** A pergunta (lista) cujas opções definem o valor da inscrição, se houver. */
export function campoDeValor(campos: CampoExtra[] | undefined): CampoExtra | null {
  return (campos ?? []).find((c) => c.defineValor && c.tipo !== 'texto' && c.valores) ?? null
}

/** Link de pagamento (cartão) da opção escolhida. '' = a opção não tem link
 *  próprio (ou nenhuma foi escolhida): vale o link do evento. */
export function linkDaOpcao(campos: CampoExtra[] | undefined, respostas: Record<string, string>): string {
  const campo = campoDeValor(campos)
  if (!campo) return ''
  return campo.links?.[respostas[campo.id] ?? ''] ?? ''
}

/** Preço da opção escolhida ({ [idDaPergunta]: resposta }). null = sem pergunta
 *  de valor ou opção ainda não escolhida. */
export function valorDaOpcao(campos: CampoExtra[] | undefined, respostas: Record<string, string>): number | null {
  const campo = campoDeValor(campos)
  if (!campo) return null
  const v = campo.valores?.[respostas[campo.id] ?? '']
  return typeof v === 'number' ? v : null
}

/** Perguntas do evento com a resposta do inscrito ('' = não respondeu). As já
 *  respondidas que foram removidas do evento continuam aparecendo no fim. */
export function respostasDoInscrito(retiro: Retiro, p: Inscrito): RespostaExtra[] {
  const campos = retiro.camposExtras ?? []
  const dadas = p.respostasExtras ?? []
  return [
    ...campos.map((c) => ({
      id: c.id,
      pergunta: c.pergunta,
      resposta: dadas.find((r) => r.id === c.id)?.resposta ?? '',
    })),
    ...dadas.filter((r) => !campos.some((c) => c.id === r.id)),
  ]
}
