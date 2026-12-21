import { trechosNegrito } from '../lib/negrito'

/** Exibe um texto do evento com os trechos **marcados** em negrito. */
export function TextoNegrito({ texto }: { texto: string }) {
  return trechosNegrito(texto).map((t, i) =>
    t.negrito ? <strong key={i} style={{ fontWeight: 700 }}>{t.texto}</strong> : <span key={i}>{t.texto}</span>,
  )
}
