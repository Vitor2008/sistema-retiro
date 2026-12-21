import { novoCampoExtra } from '../../lib/camposExtras'
import type { CampoExtra } from '../../types'

const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }

/** Editor das perguntas extras (lista de opções ou texto) do formulário de inscrição. */
export function CamposExtrasEditor({ campos, onChange }: { campos: CampoExtra[]; onChange: (c: CampoExtra[]) => void }) {
  const alterar = (id: string, parcial: Partial<CampoExtra>) =>
    onChange(campos.map((c) => (c.id === id ? { ...c, ...parcial } : c)))

  return (
    <div>
      <div style={label}>Perguntas extras do formulário (opcional)</div>
      <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginBottom: 8 }}>
        O inscrito pode escolher em uma lista de opções ou escrever a resposta em texto.
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {campos.map((c, i) => (
          <div key={c.id} style={{ border: '1px solid var(--border-default)', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={label} htmlFor={c.id + '-pergunta'}>Pergunta {i + 1}</label>
              <input
                id={c.id + '-pergunta'}
                className="input"
                value={c.pergunta}
                onChange={(e) => alterar(c.id, { pergunta: e.target.value })}
                placeholder="Ex.: Tamanho da camiseta"
              />
            </div>
            <div>
              <div style={label}>Tipo de resposta</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {([['select', 'Lista de opções'], ['texto', 'Texto']] as const).map(([tipo, nome]) => {
                  const on = (c.tipo ?? 'select') === tipo
                  return (
                    <button
                      key={tipo}
                      type="button"
                      aria-pressed={on}
                      className={'btn btn-sm ' + (on ? 'btn-primary' : 'btn-default')}
                      style={{ flex: 1, justifyContent: 'center' }}
                      onClick={() => alterar(c.id, { tipo })}
                    >
                      {nome}
                    </button>
                  )
                })}
              </div>
            </div>
            {c.tipo !== 'texto' && <div>
              <label style={label} htmlFor={c.id + '-opcoes'}>Opções (uma por linha)</label>
              <textarea
                id={c.id + '-opcoes'}
                className="input"
                style={{ minHeight: 84, resize: 'vertical', fontFamily: 'inherit' }}
                value={c.opcoes.join('\n')}
                onChange={(e) => alterar(c.id, { opcoes: e.target.value.split('\n') })}
                placeholder={'P\nM\nG'}
              />
            </div>}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={c.obrigatorio}
                  onChange={(e) => alterar(c.id, { obrigatorio: e.target.checked })}
                  style={{ width: 16, height: 16, accentColor: 'var(--color-primary)' }}
                />
                Resposta obrigatória
              </label>
              <button type="button" className="btn btn-default btn-xs" onClick={() => onChange(campos.filter((x) => x.id !== c.id))}>
                Remover pergunta
              </button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: campos.length ? 10 : 0 }}>
        <button type="button" className="btn btn-default btn-sm" onClick={() => onChange([...campos, novoCampoExtra('select')])}>
          + Pergunta com opções
        </button>
        <button type="button" className="btn btn-default btn-sm" onClick={() => onChange([...campos, novoCampoExtra('texto')])}>
          + Pergunta em texto
        </button>
      </div>
    </div>
  )
}
