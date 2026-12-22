import { trechosNegrito } from '../lib/negrito'

const URL_RE = /(https?:\/\/[^\s]+)/g

/** Trecho de texto com os links (http/https) clicáveis. */
function ComLinks({ texto }: { texto: string }) {
  return texto.split(URL_RE).map((parte, i) =>
    i % 2 === 1 ? (
      <a key={i} className="link-texto" href={parte} target="_blank" rel="noopener noreferrer">
        {parte}
      </a>
    ) : (
      parte
    ),
  )
}

/** Exibe um texto do evento com os trechos **marcados** em negrito e os links clicáveis. */
export function TextoNegrito({ texto }: { texto: string }) {
  return trechosNegrito(texto).map((t, i) =>
    t.negrito ? (
      <strong key={i} style={{ fontWeight: 700 }}><ComLinks texto={t.texto} /></strong>
    ) : (
      <span key={i}><ComLinks texto={t.texto} /></span>
    ),
  )
}
