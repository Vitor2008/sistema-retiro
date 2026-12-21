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

/** Remove espaços, opções vazias e repetidas antes de salvar. */
export function limparCamposExtras(campos: CampoExtra[]): CampoExtra[] {
  return campos.map((c) => ({
    ...c,
    pergunta: c.pergunta.trim(),
    opcoes: c.tipo === 'texto' ? [] : Array.from(new Set(c.opcoes.map((o) => o.trim()).filter(Boolean))),
  }))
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
