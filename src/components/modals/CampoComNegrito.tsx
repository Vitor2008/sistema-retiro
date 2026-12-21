import { useId, useRef } from 'react'
import { alternarNegrito } from '../../lib/negrito'

/** Campo de texto com botão que põe/tira o negrito do trecho selecionado. */
export function CampoComNegrito({
  label,
  value,
  onChange,
  placeholder,
  minHeight,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  /** Informado = campo de várias linhas com esta altura mínima. */
  minHeight?: number
}) {
  const id = useId()
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  const negrito = () => {
    const el = ref.current
    if (!el) return
    const r = alternarNegrito(value, el.selectionStart ?? value.length, el.selectionEnd ?? value.length)
    onChange(r.texto)
    // Espera o React atualizar o campo para repor a seleção.
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(r.ini, r.fim)
    })
  }

  const props = {
    id,
    ref,
    className: 'input',
    value,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
        <label htmlFor={id} style={{ fontSize: 12, fontWeight: 600 }}>{label}</label>
        <button
          type="button"
          className="btn btn-default btn-xs"
          style={{ flexShrink: 0 }}
          title="Selecione um trecho do texto e clique para pôr ou tirar o negrito"
          aria-label={`Negrito em ${label}`}
          // Mantém a seleção do campo ao clicar no botão.
          onMouseDown={(e) => e.preventDefault()}
          onClick={negrito}
        >
          <b>N</b>&nbsp;Negrito
        </button>
      </div>
      {minHeight ? (
        <textarea {...props} style={{ minHeight, resize: 'vertical', fontFamily: 'inherit' }} />
      ) : (
        <input {...props} />
      )}
    </div>
  )
}
