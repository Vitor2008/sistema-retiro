import { useEffect, useState } from 'react'
import { FileDropField } from '../FileDropField'
import { ConteudoEvento, Hero } from '../FormularioTopo'
import { CampoComNegrito } from './CampoComNegrito'
import { CamposExtrasEditor } from './CamposExtrasEditor'
import { appConfig } from '../../config'
import { useViewport } from '../../hooks/useViewport'
import { fmtData } from '../../lib/format'
import { campoDeValor, limparCamposExtras } from '../../lib/camposExtras'
import { whatsappContatoHref } from '../../lib/whatsapp'
import { fileService } from '../../services/fileService'
import { useRetiro } from '../../store/RetiroContext'
import { useRetiroSelection } from '../../store/RetiroSelection'
import { ativos } from '../../store/selectors'
import { useActions } from '../../store/useActions'
import type { ModalRetiro } from '../../types'

const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }

/** Campos do formulário público que podem ser ocultados em evento avulso. */
const CAMPOS_FORM: { key: keyof ModalRetiro; label: string }[] = [
  { key: 'mostrarIdade', label: 'Idade' },
  { key: 'mostrarGenero', label: 'Gênero' },
  { key: 'mostrarTelefone', label: 'Telefone / WhatsApp' },
  { key: 'mostrarNascimento', label: 'Data de nascimento' },
  { key: 'mostrarPredio', label: 'Qual prédio?' },
  { key: 'mostrarConducao', label: 'Como pretende ir?' },
  { key: 'mostrarLider', label: 'Quem lhe convidou? (líder)' },
]

/** URL local (object URL) de uma imagem (banner ou QR Code) — resolve o blob local/servidor. */
function useImagemUrl(bannerId: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    if (!bannerId) return
    let vivo = true
    let objeto: string | null = null
    void fileService.toObjectURL(bannerId).then((u) => {
      if (vivo) {
        objeto = u
        setUrl(u)
      } else if (u) {
        URL.revokeObjectURL(u)
      }
    })
    return () => {
      vivo = false
      if (objeto) URL.revokeObjectURL(objeto)
    }
  }, [bannerId])
  return url
}

/** Miniatura do banner atual. */
function BannerPreview({ bannerId }: { bannerId: string }) {
  const url = useImagemUrl(bannerId)
  if (!url) return null
  return (
    <img
      src={url}
      alt="Banner do formulário"
      style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-default)' }}
    />
  )
}

export function RetiroModal({ modal }: { modal: ModalRetiro }) {
  const { state, patchModal, closeModal, toast } = useRetiro()
  const { salvarRetiro } = useActions()
  const { criarRetiro } = useRetiroSelection()
  const [salvando, setSalvando] = useState(false)
  const { narrow } = useViewport()
  const bannerUrl = useImagemUrl(modal.bannerId)
  const qrUrl = useImagemUrl(modal.pixQrId)

  // Pré-visualização do topo do formulário público com o que está sendo editado.
  const max = Number(modal.max) || 0
  const vagasRestantes = Math.max(0, max - (modal.novo ? 0 : ativos(state).length))
  const periodo = modal.inicio || modal.fim ? fmtData(modal.inicio) + ' a ' + fmtData(modal.fim) : '—'
  const preview = (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-muted)', marginBottom: 8 }}>
        Pré-visualização do formulário de inscrição
      </div>
      <div className="form-inscricao" style={{ background: 'var(--bg-app)', borderRadius: 10, padding: 16, border: '1px solid var(--border-default)' }}>
        <Hero bannerUrl={bannerUrl} igreja={appConfig.nomeIgreja} nome={modal.nome.trim()} />
        <ConteudoEvento
          evento={{
            nome: modal.nome,
            tipo: modal.tipoEvento,
            descricao: modal.descricao,
            local: modal.local,
            saida: modal.saida,
            formTitulo: modal.formTitulo.trim(),
            formDescricao: modal.formDescricao.trim(),
            formVersiculo: modal.formVersiculo.trim(),
            formVersiculoRef: modal.formVersiculoRef.trim(),
          }}
          periodo={periodo}
          vagasRestantes={vagasRestantes}
        />
      </div>
    </div>
  )

  const onSalvar = async () => {
    if (!modal.nome.trim()) {
      toast('Informe o nome do evento.')
      return
    }
    if (modal.pixProprio && !modal.pixChave.trim()) {
      toast('Informe a chave PIX do evento ou escolha o PIX padrão.')
      return
    }
    const whatsappLink = modal.whatsappLink.trim()
    if (modal.whatsappAtivo && !/^https?:\/\/\S+$/i.test(whatsappLink)) {
      toast('Informe o link do grupo do WhatsApp (começando com https://) ou desmarque a opção.')
      return
    }
    const comprovanteWhats = modal.comprovanteWhats.trim()
    if (modal.comprovanteWhatsAtivo && !whatsappContatoHref(comprovanteWhats)) {
      toast('Informe o WhatsApp de quem recebe os comprovantes (número com DDD ou link) ou desmarque a opção.')
      return
    }
    const camposExtras = limparCamposExtras(modal.camposExtras)
    if (camposExtras.some((c) => !c.pergunta || (c.tipo !== 'texto' && c.opcoes.length < 2))) {
      toast('Cada pergunta extra precisa do enunciado e, se for lista, de pelo menos 2 opções.')
      return
    }
    const deValor = campoDeValor(camposExtras)
    if (deValor && deValor.opcoes.some((o) => typeof deValor.valores?.[o] !== 'number')) {
      toast(`Informe o valor de cada opção em "${deValor.pergunta}" ou desmarque "define o valor da inscrição".`)
      return
    }
    const linkRuim = deValor && Object.entries(deValor.links ?? {}).find(([, url]) => !/^https?:\/\/\S+$/i.test(url))
    if (linkRuim) {
      toast(`O link de pagamento de "${linkRuim[0]}" precisa começar com https://.`)
      return
    }
    if (!modal.novo) {
      salvarRetiro()
      return
    }
    // Novo retiro: cria via API (isso troca o retiro selecionado e remonta o app).
    setSalvando(true)
    try {
      await criarRetiro({
        nome: modal.nome.trim(),
        inicio: modal.inicio,
        fim: modal.fim,
        valor: Number(modal.valor) || 0,
        max: Number(modal.max) || 0,
        local: modal.local,
        saida: modal.saida,
        tipo: modal.tipoEvento,
        descricao: modal.descricao,
        linkPagamento: modal.linkPagamento,
        pixProprio: modal.pixProprio,
        pixChave: modal.pixChave.trim(),
        pixInfo: modal.pixInfo.trim(),
        pixQrId: modal.pixQrId,
        whatsappAtivo: modal.whatsappAtivo,
        whatsappLink,
        comprovanteWhatsAtivo: modal.comprovanteWhatsAtivo,
        comprovanteWhats,
        camposExtras,
        bannerId: modal.bannerId,
        formTitulo: modal.formTitulo.trim(),
        formDescricao: modal.formDescricao.trim(),
        formVersiculo: modal.formVersiculo.trim(),
        formVersiculoRef: modal.formVersiculoRef.trim(),
        mostrarIdade: modal.mostrarIdade,
        mostrarGenero: modal.mostrarGenero,
        mostrarTelefone: modal.mostrarTelefone,
        mostrarNascimento: modal.mostrarNascimento,
        mostrarLider: modal.mostrarLider,
        mostrarPredio: modal.mostrarPredio,
        mostrarConducao: modal.mostrarConducao,
      })
      closeModal()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Erro ao criar evento.')
      setSalvando(false)
    }
  }

  return (
    <div style={{ padding: '22px 24px' }}>
      <h3 style={{ marginBottom: 16 }}>{modal.novo ? 'Criar evento' : 'Editar evento'}</h3>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 20, alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <label style={label}>Nome / edição do evento</label>
          <input className="input" value={modal.nome} onChange={(e) => patchModal({ nome: e.target.value })} placeholder="Ex.: nome do evento" />
        </div>
        <div>
          <label style={label}>Tipo de evento</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={'btn btn-sm ' + (modal.tipoEvento === 'retiro' ? 'btn-primary' : 'btn-default')}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => patchModal({ tipoEvento: 'retiro' })}
            >
              Retiro (template fixo)
            </button>
            <button
              type="button"
              className={'btn btn-sm ' + (modal.tipoEvento === 'avulso' ? 'btn-primary' : 'btn-default')}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => patchModal({ tipoEvento: 'avulso' })}
            >
              Avulso (descrição livre)
            </button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={label}>Data de início</label>
            <input className="input" type="date" value={modal.inicio} onChange={(e) => patchModal({ inicio: e.target.value })} />
          </div>
          <div>
            <label style={label}>Data de fim</label>
            <input className="input" type="date" value={modal.fim} onChange={(e) => patchModal({ fim: e.target.value })} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={label}>Valor da inscrição (R$)</label>
            <input className="input" type="number" min="0" value={modal.valor} onChange={(e) => patchModal({ valor: e.target.value })} />
            {campoDeValor(modal.camposExtras) && (
              <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
                O valor vem da opção escolhida em “{campoDeValor(modal.camposExtras)!.pergunta || 'pergunta extra'}”. Este vale só para inscrições sem opção (ex.: lançadas pelo painel).
              </div>
            )}
          </div>
          <div>
            <label style={label}>Máximo de inscrições</label>
            <input className="input" type="number" min="1" value={modal.max} onChange={(e) => patchModal({ max: e.target.value })} />
          </div>
        </div>
        <div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
          Para destacar um trecho nos textos abaixo, selecione-o e clique em <b>Negrito</b>. Ele fica entre ** no campo e
          aparece em negrito no formulário.
        </div>
        <CampoComNegrito label="Local (exibido no formulário público)" value={modal.local} onChange={(local) => patchModal({ local })} placeholder="Ex.: Chácara da Igreja (detalhes enviados após a inscrição)" />
        {modal.tipoEvento !== 'avulso' && (
          <CampoComNegrito label="Ponto e horário de saída" value={modal.saida} onChange={(saida) => patchModal({ saida })} placeholder="Ex.: Sexta-feira, 20h, no Prédio do Areão" />
        )}

        {modal.tipoEvento !== 'avulso' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, border: '1px solid var(--border-default)', borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
              Textos do formulário público (mesmo layout do template). Deixe um campo vazio para usar o texto padrão.
            </div>
            <div>
              <label style={label}>Título</label>
              <input className="input" value={modal.formTitulo} onChange={(e) => patchModal({ formTitulo: e.target.value })} />
            </div>
            <CampoComNegrito label="Texto de apresentação" value={modal.formDescricao} onChange={(formDescricao) => patchModal({ formDescricao })} minHeight={100} />
            <CampoComNegrito label="Versículo" value={modal.formVersiculo} onChange={(formVersiculo) => patchModal({ formVersiculo })} minHeight={60} />
            <div>
              <label style={label}>Referência do versículo</label>
              <input className="input" value={modal.formVersiculoRef} onChange={(e) => patchModal({ formVersiculoRef: e.target.value })} placeholder="Ex.: Jeremias 33:3" />
            </div>
          </div>
        )}

        {modal.tipoEvento === 'avulso' && (
          <div>
            <CampoComNegrito
              label="Descrição do evento (exibida no formulário público)"
              value={modal.descricao}
              onChange={(descricao) => patchModal({ descricao })}
              minHeight={130}
              placeholder={'Escreva a descrição do evento.\nPode usar várias linhas — o que inclui, horários, orientações, etc.'}
            />
            <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
              Para eventos avulsos, este texto substitui o template fixo do retiro no formulário.
            </div>
          </div>
        )}

        {modal.tipoEvento === 'avulso' && (
          <div>
            <label style={label}>Campos do formulário de inscrição</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--fg-muted)' }}>
                <input type="checkbox" checked disabled style={{ width: 16, height: 16 }} />
                Nome completo (sempre)
              </label>
              {CAMPOS_FORM.map((c) => (
                <label key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!!modal[c.key]}
                    onChange={(e) => patchModal({ [c.key]: e.target.checked })}
                    style={{ width: 16, height: 16, accentColor: 'var(--color-primary)' }}
                  />
                  {c.label}
                </label>
              ))}
            </div>
            <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
              Campos marcados aparecem no formulário e são obrigatórios.
            </div>
          </div>
        )}

        <div>
          <label style={label}>Banner do formulário público (imagem)</label>
          {modal.bannerId && (
            <div style={{ marginBottom: 8 }}>
              <BannerPreview bannerId={modal.bannerId} />
            </div>
          )}
          <FileDropField
            accept="image/*"
            label={modal.bannerId ? 'Trocar imagem do banner' : 'Anexar imagem de banner (opcional)'}
            onFile={(a) => patchModal({ bannerId: a?.fileId ?? modal.bannerId })}
          />
          {modal.bannerId && (
            <button
              className="btn btn-default btn-xs"
              style={{ marginTop: 8 }}
              onClick={() => patchModal({ bannerId: null })}
            >
              Remover banner
            </button>
          )}
        </div>

        <CamposExtrasEditor campos={modal.camposExtras} onChange={(camposExtras) => patchModal({ camposExtras })} />

        <div>
          <label style={label}>PIX para recebimento</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              aria-pressed={!modal.pixProprio}
              className={'btn btn-sm ' + (!modal.pixProprio ? 'btn-primary' : 'btn-default')}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => patchModal({ pixProprio: false })}
            >
              PIX padrão
            </button>
            <button
              type="button"
              aria-pressed={modal.pixProprio}
              className={'btn btn-sm ' + (modal.pixProprio ? 'btn-primary' : 'btn-default')}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => patchModal({ pixProprio: true })}
            >
              Outro PIX neste evento
            </button>
          </div>
          {!modal.pixProprio ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8, fontSize: 12, color: 'var(--fg-muted)' }}>
              {appConfig.formulario.qrCodeUrl && (
                <img src={appConfig.formulario.qrCodeUrl} alt="QR Code PIX padrão" style={{ width: 64, height: 64, objectFit: 'contain' }} />
              )}
              <div>
                <div className="mono" style={{ fontWeight: 600, color: 'var(--fg-default)' }}>{appConfig.formulario.pixChave}</div>
                {appConfig.formulario.pixInfo}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, border: '1px solid var(--border-default)', borderRadius: 8, padding: 12, marginTop: 8 }}>
              <div>
                <label style={label} htmlFor="evento-pix-chave">Chave PIX</label>
                <input
                  id="evento-pix-chave"
                  className="input"
                  value={modal.pixChave}
                  onChange={(e) => patchModal({ pixChave: e.target.value })}
                  placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"
                />
              </div>
              <div>
                <label style={label} htmlFor="evento-pix-info">Identificação do recebedor (opcional)</label>
                <input
                  id="evento-pix-info"
                  className="input"
                  value={modal.pixInfo}
                  onChange={(e) => patchModal({ pixInfo: e.target.value })}
                  placeholder="Ex.: Maria Silva · Nubank"
                />
              </div>
              <div>
                <div style={label}>Imagem do QR Code (opcional)</div>
                {qrUrl && (
                  <img src={qrUrl} alt="QR Code PIX do evento" style={{ display: 'block', width: 140, height: 140, objectFit: 'contain', marginBottom: 8 }} />
                )}
                <FileDropField
                  accept="image/*"
                  label={modal.pixQrId ? 'Trocar imagem do QR Code' : 'Anexar imagem do QR Code'}
                  onFile={(a) => a && patchModal({ pixQrId: a.fileId })}
                />
                {modal.pixQrId ? (
                  <button type="button" className="btn btn-default btn-xs" style={{ marginTop: 8 }} onClick={() => patchModal({ pixQrId: null })}>
                    Remover QR Code
                  </button>
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
                    Sem a imagem, o formulário mostra só a chave.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div>
          <label style={label}>Link de pagamento (cartão/checkout) — opcional</label>
          <input
            className="input"
            type="url"
            value={modal.linkPagamento}
            onChange={(e) => patchModal({ linkPagamento: e.target.value })}
            placeholder="https://..."
          />
          <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
            Se preenchido, aparece como botão “Pagar com cartão” no formulário público.
          </div>
        </div>

        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={modal.whatsappAtivo}
              onChange={(e) => patchModal({ whatsappAtivo: e.target.checked })}
              style={{ width: 16, height: 16, accentColor: 'var(--color-primary)' }}
            />
            Mostrar botão do grupo do WhatsApp ao finalizar a inscrição
          </label>
          {modal.whatsappAtivo && (
            <div style={{ marginTop: 8 }}>
              <label style={label} htmlFor="evento-whatsapp-link">Link do grupo do WhatsApp</label>
              <input
                id="evento-whatsapp-link"
                className="input"
                type="url"
                value={modal.whatsappLink}
                onChange={(e) => patchModal({ whatsappLink: e.target.value })}
                placeholder="https://chat.whatsapp.com/..."
              />
              <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
                Aparece como botão “Entrar no grupo do WhatsApp” na mensagem de inscrição recebida.
              </div>
            </div>
          )}
        </div>

        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={modal.comprovanteWhatsAtivo}
              onChange={(e) => patchModal({ comprovanteWhatsAtivo: e.target.checked })}
              style={{ width: 16, height: 16, accentColor: 'var(--color-primary)' }}
            />
            Mostrar botão “Enviar comprovante no WhatsApp” ao finalizar a inscrição
          </label>
          {modal.comprovanteWhatsAtivo && (
            <div style={{ marginTop: 8 }}>
              <label style={label} htmlFor="evento-comprovante-whats">WhatsApp de quem recebe os comprovantes</label>
              <input
                id="evento-comprovante-whats"
                className="input"
                value={modal.comprovanteWhats}
                onChange={(e) => patchModal({ comprovanteWhats: e.target.value })}
                placeholder="(61) 99999-9999 ou https://wa.me/..."
              />
              <div style={{ fontSize: 11, color: 'var(--fg-muted)', marginTop: 4 }}>
                Número com DDD ou link do WhatsApp. Com o número, a conversa já abre com uma mensagem com o nome do inscrito e do evento.
              </div>
            </div>
          )}
        </div>

        <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
          {modal.novo
            ? 'Ao criar, um link público único de inscrição é gerado automaticamente e categorias/conduções padrão são preparadas.'
            : 'As alterações são sincronizadas automaticamente.'}
        </div>
      </div>
      {/* Fica visível enquanto o formulário rola (o modal rola por inteiro). */}
      <div style={narrow ? undefined : { position: 'sticky', top: 0 }}>{preview}</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
        <button className="btn btn-default" onClick={closeModal} disabled={salvando}>Fechar</button>
        <button className="btn btn-primary" onClick={onSalvar} disabled={salvando}>
          {salvando ? 'Criando…' : modal.novo ? 'Criar evento' : 'Salvar evento'}
        </button>
      </div>
    </div>
  )
}
