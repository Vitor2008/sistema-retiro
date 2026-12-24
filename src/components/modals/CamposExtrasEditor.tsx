import { novoCampoExtra } from '../../lib/camposExtras'
import type { CampoExtra } from '../../types'

/** Opções sem espaços, vazias ou repetidas (as que vão ser salvas). */
function opcoesUnicas(opcoes: string[]): string[] {
  return Array.from(new Set(opcoes.map((o) => o.trim()).filter(Boolean)))
}

const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }

/** Editor das perguntas extras (lista de opções ou texto) do formulário de inscrição. */
export function CamposExtrasEditor({ campos, onChange }: { campos: CampoExtra[]; onChange: (c: CampoExtra[]) => void }) {
  const alterar = (id: string, parcial: Partial<CampoExtra>) =>
    onChange(campos.map((c) => (c.id === id ? { ...c, ...parcial } : c)))

  /** Só uma pergunta define o valor: marcar uma desmarca as outras. */
  const marcarDefineValor = (id: string, on: boolean) =>
    onChange(
      campos.map((c) =>
        c.id === id
          ? { ...c, defineValor: on, valores: c.valores ?? {}, obrigatorio: on ? true : c.obrigatorio }
          : on
            ? { ...c, defineValor: false }
            : c,
      ),
    )

  const alterarLink = (c: CampoExtra, opcao: string, texto: string) =>
    alterar(c.id, { links: { ...(c.links ?? {}), [opcao]: texto } })

  const alterarPreco = (c: CampoExtra, opcao: string, texto: string) => {
    const valores = { ...(c.valores ?? {}) }
    const v = Number(texto)
    if (texto.trim() === '' || !Number.isFinite(v) || v < 0) delete valores[opcao]
    else valores[opcao] = Math.round(v * 100) / 100
    alterar(c.id, { valores })
  }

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
            {c.tipo !== 'texto' && (
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!!c.defineValor}
                    onChange={(e) => marcarDefineValor(c.id, e.target.checked)}
                    style={{ width: 16, height: 16, accentColor: 'var(--color-primary)' }}
                  />
                  Esta pergunta define o valor da inscrição
                </label>
                {c.defineValor && (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {opcoesUnicas(c.opcoes).map((o) => (
                      <div key={o} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 8, borderBottom: '1px dashed var(--border-default)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 130px', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{o}</span>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={'Valor de ' + o}
                            placeholder="R$"
                            defaultValue={c.valores?.[o] ?? ''}
                            onChange={(e) => alterarPreco(c, o, e.target.value)}
                          />
                        </div>
                        <input
                          className="input"
                          type="url"
                          aria-label={'Link de pagamento (cartão) de ' + o}
                          placeholder="Link de pagamento com cartão desta opção (opcional)"
                          value={c.links?.[o] ?? ''}
                          onChange={(e) => alterarLink(c, o, e.target.value)}
                        />
                      </div>
                    ))}
                    {!opcoesUnicas(c.opcoes).length && (
                      <div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>Escreva as opções acima para definir o valor de cada uma.</div>
                    )}
                    <div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
                      O valor da opção escolhida vira o valor da inscrição e aparece no “Investimento” do formulário.
                      No cartão, o botão “Pagar com cartão” usa o link da opção escolhida; sem link, usa o link de
                      pagamento do evento. No PIX nada muda.
                    </div>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: c.defineValor ? 'default' : 'pointer' }}>
                <input
                  type="checkbox"
                  checked={c.obrigatorio || !!c.defineValor}
                  disabled={!!c.defineValor}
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
