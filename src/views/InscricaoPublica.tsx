// ============================================================================
// Formulário PÚBLICO de inscrição — renderizado FORA do login (landing page).
//
// Totalmente autossuficiente: não usa o store offline nem o token de sessão.
// Fala apenas com as rotas /api/public/* (sem autenticação). Estrutura:
//  - carrega os dados do retiro pelo slug da URL (/inscricao/:slug)
//  - exibe banner + conteúdo institucional (fixo) + formulário
//  - envia a inscrição direto ao backend (uma linha, sem snapshot)
// ============================================================================

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Loader } from '../components/Loader'
import { Cartao, ConteudoEvento, Hero } from '../components/FormularioTopo'
import { appConfig } from '../config'
import { MAX_RESPOSTA_TEXTO, campoDeValor, linkDaOpcao, valorDaOpcao } from '../lib/camposExtras'
import { fmt, fmtData } from '../lib/format'
import { whatsappContatoHref } from '../lib/whatsapp'
import type { CampoExtra, DormeChacara, FormaPagamento, Genero, TipoInscricao, Vez } from '../types'

const BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001/api'

interface RetiroPublico {
  nome: string
  inicio: string
  fim: string
  valor: number
  max: number
  local: string
  saida: string
  tipo: string
  descricao: string
  linkPagamento: string
  /** PIX próprio do evento; null/ausente = PIX padrão do app. */
  pix?: { chave: string; info: string; qrId: string | null } | null
  /** Link do grupo do WhatsApp (botão na tela final); null/ausente = sem botão. */
  whatsappLink?: string | null
  /** WhatsApp de quem recebe os comprovantes (número ou link); null/ausente = sem botão. */
  comprovanteWhats?: string | null
  camposExtras?: CampoExtra[]
  /** Textos do template (vazio = padrão do app). */
  formTitulo?: string
  formDescricao?: string
  formVersiculo?: string
  formVersiculoRef?: string
  mostrarLider: boolean
  mostrarPredio: boolean
  mostrarConducao: boolean
  /** Só valem para evento avulso (no retiro são sempre exibidos). */
  mostrarIdade?: boolean
  mostrarGenero?: boolean
  mostrarTelefone?: boolean
  mostrarNascimento?: boolean
  slug: string
  bannerId: string | null
  lideres: { nome: string; predio: string }[]
  predios: string[]
  conducoes: string[]
  aberto: boolean
  vagasRestantes: number
}

interface FormState {
  nome: string
  idade: string
  genero: Genero | ''
  tel: string
  dataNascimento: string
  tipo: TipoInscricao
  vez: Vez
  dormeChacara: DormeChacara
  lider: string
  predio: string
  conducao: string
  forma: FormaPagamento
  /** Respostas às perguntas extras: { [idDaPergunta]: resposta }. */
  respostas: Record<string, string>
}

const formInicial: FormState = {
  nome: '',
  idade: '',
  genero: '',
  tel: '',
  dataNascimento: '',
  tipo: 'Encontrista',
  vez: '',
  dormeChacara: '',
  lider: '',
  predio: '',
  conducao: '',
  forma: '',
  respostas: {},
}

type Fase = 'carregando' | 'erro' | 'fechado' | 'aberto' | 'enviado'

export function InscricaoPublica() {
  const { slug = '' } = useParams()
  const cfg = appConfig.formulario
  const [retiro, setRetiro] = useState<RetiroPublico | null>(null)
  const [fase, setFase] = useState<Fase>('carregando')
  const [form, setForm] = useState<FormState>(formInicial)
  const [erros, setErros] = useState<Record<string, boolean>>({})
  const [comprovanteId, setComprovanteId] = useState<string | null>(null)
  const [comprovanteNome, setComprovanteNome] = useState<string>('')
  const [enviando, setEnviando] = useState(false)
  const [erroEnvio, setErroEnvio] = useState<string | null>(null)
  const [pixCopiado, setPixCopiado] = useState(false)

  useEffect(() => {
    let vivo = true
    setFase('carregando')
    fetch(`${BASE_URL}/public/retiro/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('nao-encontrado')
        return (await res.json()) as RetiroPublico
      })
      .then((r) => {
        if (!vivo) return
        setRetiro(r)
        setFase(r.aberto ? 'aberto' : 'fechado')
      })
      .catch(() => vivo && setFase('erro'))
    return () => {
      vivo = false
    }
  }, [slug])

  const bannerUrl = retiro?.bannerId
    ? `${BASE_URL}/public/banner/${retiro.bannerId}`
    : null

  const setF = (partial: Partial<FormState>) => setForm((f) => ({ ...f, ...partial }))

  const uploadComprovante = async (file: File) => {
    setErroEnvio(null)
    try {
      const res = await fetch(`${BASE_URL}/public/arquivo/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      })
      if (!res.ok) throw new Error()
      const meta = (await res.json()) as { id: string }
      setComprovanteId(meta.id)
      setComprovanteNome(file.name)
    } catch {
      setErroEnvio('Não foi possível anexar o comprovante. Tente novamente.')
    }
  }

  // PIX próprio do evento ou o padrão. Se o próprio não tem QR, nenhum é exibido
  // (o QR padrão levaria o pagamento para outra conta).
  const pix = retiro?.pix
    ? {
        chave: retiro.pix.chave,
        info: retiro.pix.info,
        qrUrl: retiro.pix.qrId ? `${BASE_URL}/public/banner/${encodeURIComponent(retiro.pix.qrId)}` : '',
      }
    : { chave: cfg.pixChave, info: cfg.pixInfo, qrUrl: cfg.qrCodeUrl }
  const camposExtras = retiro?.camposExtras ?? []
  // Evento com valor por opção (ex.: dias): o investimento acompanha a escolha.
  const perguntaValor = campoDeValor(camposExtras)
  const valorEscolhido = valorDaOpcao(camposExtras, form.respostas)
  // Cartão: link da opção escolhida; sem link próprio, o link do evento.
  const linkCartao = linkDaOpcao(camposExtras, form.respostas) || retiro?.linkPagamento || cfg.linkPagamento
  // Opções com links diferentes: só mostra o botão depois da escolha.
  const aguardaOpcaoCartao =
    !!perguntaValor && Object.keys(perguntaValor.links ?? {}).length > 0 && valorEscolhido == null
  const menorValor = perguntaValor ? Math.min(...Object.values(perguntaValor.valores ?? {})) : null

  const copiarPix = () => {
    navigator.clipboard?.writeText(pix.chave).catch(() => {})
    setPixCopiado(true)
    setTimeout(() => setPixCopiado(false), 2000)
  }

  // Idade, gênero, telefone e nascimento podem ser ocultados em evento avulso.
  const exibe = (k: 'mostrarIdade' | 'mostrarGenero' | 'mostrarTelefone' | 'mostrarNascimento') =>
    retiro?.tipo !== 'avulso' || retiro?.[k] !== false

  const validar = (): boolean => {
    const e: Record<string, boolean> = {}
    if (!form.nome.trim() || form.nome.trim().split(/\s+/).length < 2) e.nome = true
    if (exibe('mostrarIdade') && !(Number(form.idade) > 0)) e.idade = true
    if (exibe('mostrarGenero') && !form.genero) e.genero = true
    if (exibe('mostrarTelefone') && !form.tel.trim()) e.tel = true
    if (exibe('mostrarNascimento') && !form.dataNascimento) e.dataNascimento = true
    if (retiro?.tipo !== 'avulso' && form.tipo === 'Encontrista' && !form.vez) e.vez = true
    if (retiro?.tipo !== 'avulso' && form.tipo === 'Servo' && !form.dormeChacara) e.dormeChacara = true
    if (retiro?.mostrarLider !== false && !form.lider.trim()) e.lider = true
    if (retiro?.mostrarPredio !== false && !form.predio) e.predio = true
    if (retiro?.mostrarConducao !== false && !form.conducao) e.conducao = true
    for (const c of camposExtras) if (c.obrigatorio && !form.respostas[c.id]?.trim()) e['extra:' + c.id] = true
    if (!form.forma) e.forma = true
    setErros(e)
    return Object.keys(e).length === 0
  }

  const enviar = async () => {
    setErroEnvio(null)
    if (!validar()) {
      setErroEnvio('Revise os campos destacados.')
      return
    }
    setEnviando(true)
    try {
      const res = await fetch(`${BASE_URL}/public/inscricao/${encodeURIComponent(slug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: form.nome.trim(),
          idade: Number(form.idade),
          genero: form.genero,
          tel: form.tel.trim(),
          dataNascimento: form.dataNascimento,
          tipo: form.tipo,
          vez: form.tipo === 'Encontrista' ? form.vez : '',
          dormeChacara: form.tipo === 'Servo' ? form.dormeChacara : '',
          lider: form.lider.trim(),
          predio: form.predio,
          conducao: form.conducao,
          forma: form.forma,
          respostasExtras: form.respostas,
          comprovanteId,
        }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error || 'Não foi possível enviar a inscrição.')
      }
      setFase('enviado')
    } catch (err) {
      setErroEnvio(err instanceof Error ? err.message : 'Falha ao enviar. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  const periodo = useMemo(() => {
    if (!retiro) return ''
    return `${fmtData(retiro.inicio)} a ${fmtData(retiro.fim)}`
  }, [retiro])

  return (
    <div className="form-inscricao" style={{ minHeight: '100vh', background: 'var(--bg-app)', padding: '32px 16px 64px' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {/* ---- Hero / banner ---- */}
        <Hero bannerUrl={bannerUrl} igreja={appConfig.nomeIgreja} nome={retiro?.nome} />

        {fase === 'carregando' && (
          <Cartao>
            <Loader />
          </Cartao>
        )}

        {fase === 'erro' && (
          <Cartao>
            <div style={{ textAlign: 'center', padding: '24px 8px' }}>
              <IconeCirculo tipo="erro">✕</IconeCirculo>
              <h3 style={{ marginTop: 8 }}>Formulário não encontrado</h3>
              <p style={{ marginTop: 8 }}>
                O link de inscrição pode estar incorreto ou o evento não está mais disponível.
              </p>
            </div>
          </Cartao>
        )}

        {fase === 'fechado' && retiro && (
          <Cartao>
            <div style={{ textAlign: 'center', padding: '24px 8px' }}>
              <IconeCirculo tipo="erro">✕</IconeCirculo>
              <h3 style={{ marginTop: 8 }}>Inscrições encerradas</h3>
              <p style={{ marginTop: 8 }}>
                {retiro.vagasRestantes === 0
                  ? `As vagas do ${retiro.nome} esgotaram. Fale com seu líder para entrar na lista de espera.`
                  : `As inscrições do ${retiro.nome} estão temporariamente fechadas.`}
              </p>
            </div>
          </Cartao>
        )}

        {fase === 'enviado' && (
          <Cartao>
            <div style={{ textAlign: 'center', padding: '24px 8px' }}>
              <IconeCirculo tipo="ok">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5L20 7"></path>
                </svg>
              </IconeCirculo>
              <h3 style={{ marginTop: 8 }}>Inscrição recebida!</h3>
              <p style={{ marginTop: 8 }}>
                Sua inscrição está <b>pendente de confirmação</b>. A confirmação acontece no
                check-in presencial do evento.
              </p>
              {retiro?.comprovanteWhats && whatsappContatoHref(retiro.comprovanteWhats) && (
                <p style={{ marginTop: 8 }}>
                  Se ainda não enviou, mande o <b>comprovante de pagamento</b> pelo WhatsApp no botão
                  “Enviar comprovante no WhatsApp” abaixo.
                </p>
              )}
              {retiro?.whatsappLink && (
                <a
                  href={retiro.whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                  style={{ marginTop: 20, width: '100%', justifyContent: 'center', padding: 12, background: '#25D366', borderColor: '#25D366', color: '#fff' }}
                >
                  Entrar no grupo do WhatsApp
                </a>
              )}
              {retiro?.comprovanteWhats && whatsappContatoHref(retiro.comprovanteWhats) && (
                <a
                  href={whatsappContatoHref(
                    retiro.comprovanteWhats,
                    `Olá! Segue o comprovante de pagamento da inscrição de ${form.nome.trim()} no ${retiro.nome}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline"
                  style={{ marginTop: 10, width: '100%', justifyContent: 'center', padding: 12, borderColor: '#25D366', color: '#128C7E' }}
                >
                  Enviar comprovante no WhatsApp
                </a>
              )}
              <button
                className="btn btn-outline btn-sm"
                style={{ marginTop: 20 }}
                onClick={() => {
                  setForm(formInicial)
                  setComprovanteId(null)
                  setComprovanteNome('')
                  setErros({})
                  setErroEnvio(null)
                  setFase('aberto')
                }}
              >
                Fazer outra inscrição
              </button>
            </div>
          </Cartao>
        )}

        {fase === 'aberto' && retiro && (
          <>
            {/* ---- Conteúdo do evento ---- */}
            <ConteudoEvento evento={retiro} periodo={periodo} vagasRestantes={retiro.vagasRestantes} />

            {/* ---- Formulário ---- */}
            <div style={{ marginTop: 16 }}>
              <Cartao>
                <h3 style={{ marginBottom: 4 }}>Faça sua inscrição</h3>
                <p className="dim" style={{ fontSize: 12, marginBottom: 18 }}>
                  Campos com * são obrigatórios.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <Campo label="Nome completo *" erro={erros.nome ? 'Informe o nome completo.' : ''}>
                    <input className="input" value={form.nome} placeholder="Seu nome completo"
                      onChange={(e) => setF({ nome: e.target.value })} />
                  </Campo>

                  {(exibe('mostrarIdade') || exibe('mostrarGenero')) && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                    {exibe('mostrarIdade') && (
                      <Campo label="Idade *" erro={erros.idade ? 'Informe a idade.' : ''}>
                        <input className="input" type="number" min="0" inputMode="numeric" value={form.idade}
                          placeholder="Somente número" onChange={(e) => setF({ idade: e.target.value })} />
                      </Campo>
                    )}
                    {exibe('mostrarGenero') && (
                      <Campo label="Gênero *" erro={erros.genero ? 'Selecione o gênero.' : ''}>
                        <select className="input" value={form.genero}
                          onChange={(e) => setF({ genero: e.target.value as Genero | '' })}>
                          <option value="">Selecione…</option>
                          <option value="M">Homem</option>
                          <option value="F">Mulher</option>
                        </select>
                      </Campo>
                    )}
                  </div>
                  )}

                  {(exibe('mostrarTelefone') || exibe('mostrarNascimento')) && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                    {exibe('mostrarTelefone') && (
                      <Campo label="Telefone / WhatsApp *" erro={erros.tel ? 'Informe o telefone.' : ''}>
                        <input className="input" value={form.tel} placeholder="(65) 99999-9999"
                          onChange={(e) => setF({ tel: e.target.value })} />
                      </Campo>
                    )}
                    {exibe('mostrarNascimento') && (
                      <Campo label="Data de nascimento *" erro={erros.dataNascimento ? 'Informe a data de nascimento.' : ''}>
                        <input className="input" type="date" value={form.dataNascimento}
                          onChange={(e) => setF({ dataNascimento: e.target.value })} />
                      </Campo>
                    )}
                  </div>
                  )}

                  {/* "Como está indo" e "vez" não se aplicam a eventos avulsos. */}
                  {retiro.tipo !== 'avulso' && (
                    <Campo label="Você está indo como? *">
                      <div style={{ display: 'flex', gap: 8 }}>
                        <BotaoSel on={form.tipo === 'Encontrista'} onClick={() => setF({ tipo: 'Encontrista' })}>
                          Convidado
                        </BotaoSel>
                        <BotaoSel on={form.tipo === 'Servo'} onClick={() => setF({ tipo: 'Servo', vez: '' })}>
                          Servo
                        </BotaoSel>
                      </div>
                    </Campo>
                  )}

                  {retiro.tipo !== 'avulso' && form.tipo === 'Servo' && (
                    <Campo label="Vai dormir na chácara? *" erro={erros.dormeChacara ? 'Selecione Sim ou Não.' : ''}>
                      <select className="input" value={form.dormeChacara}
                        onChange={(e) => setF({ dormeChacara: e.target.value as DormeChacara })}>
                        <option value="">Selecione…</option>
                        <option value="Sim">Sim</option>
                        <option value="Não">Não</option>
                      </select>
                    </Campo>
                  )}

                  {retiro.tipo !== 'avulso' && form.tipo === 'Encontrista' && (
                    <Campo label="Se convidado, é a sua… *" erro={erros.vez ? 'Selecione uma opção.' : ''}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <BotaoSel on={form.vez === '1ª Vez'} onClick={() => setF({ vez: '1ª Vez' })}>1ª Vez</BotaoSel>
                        <BotaoSel on={form.vez === '2ª Vez'} onClick={() => setF({ vez: '2ª Vez' })}>2ª Vez</BotaoSel>
                        <BotaoSel on={form.vez === '+ de 2'} onClick={() => setF({ vez: '+ de 2' })}>+ de 2</BotaoSel>
                      </div>
                    </Campo>
                  )}

                  {(retiro.mostrarPredio || retiro.mostrarConducao) && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                      {retiro.mostrarPredio && (
                        <Campo label="Qual prédio? *" erro={erros.predio ? 'Selecione o prédio.' : ''}>
                          <select className="input" value={form.predio} onChange={(e) => {
                            const predio = e.target.value
                            // Líder já escolhido que não é deste prédio é descartado.
                            const liderOk = retiro.lideres.some((l) => l.nome === form.lider && (!l.predio || l.predio === predio))
                            setF({ predio, lider: liderOk ? form.lider : '' })
                          }}>
                            <option value="">Selecione…</option>
                            {retiro.predios.map((p) => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        </Campo>
                      )}
                      {retiro.mostrarConducao && (
                        <Campo label="Como pretende ir? *" erro={erros.conducao ? 'Selecione a condução.' : ''}>
                          <select className="input" value={form.conducao} onChange={(e) => setF({ conducao: e.target.value })}>
                            <option value="">Selecione…</option>
                            {retiro.conducoes.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </Campo>
                      )}
                    </div>
                  )}

                  {retiro.mostrarLider && (
                    <Campo label="Quem lhe convidou? (líder) *" erro={erros.lider ? 'Selecione quem convidou.' : ''}>
                      <select className="input" value={form.lider} onChange={(e) => setF({ lider: e.target.value })}>
                        <option value="">
                          {!retiro.mostrarPredio || form.predio ? 'Selecione o líder…' : 'Escolha o prédio primeiro…'}
                        </option>
                        {retiro.lideres
                          .filter((l) => !form.predio || l.predio === form.predio || !l.predio)
                          .map((l) => (
                            <option key={l.nome + '|' + l.predio} value={l.nome}>{l.nome}</option>
                          ))}
                      </select>
                    </Campo>
                  )}

                  {/* Perguntas extras definidas pelo adm para este evento. */}
                  {camposExtras.map((c) => (
                    <Campo key={c.id} label={c.pergunta + (c.obrigatorio ? ' *' : '')} erro={erros['extra:' + c.id] ? (c.tipo === 'texto' ? 'Preencha este campo.' : 'Selecione uma opção.') : ''}>
                      {c.tipo === 'texto' ? (
                        <textarea className="input" aria-label={c.pergunta} maxLength={MAX_RESPOSTA_TEXTO} placeholder="Sua resposta"
                          style={{ minHeight: 60, resize: 'vertical', fontFamily: 'inherit' }}
                          value={form.respostas[c.id] ?? ''}
                          onChange={(e) => setF({ respostas: { ...form.respostas, [c.id]: e.target.value } })} />
                      ) : (
                      <div role="radiogroup" aria-label={c.pergunta} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {c.opcoes.map((o) => (
                          <label key={o} className="opcao-extra">
                            <input type="radio" name={'extra-' + c.id} value={o}
                              checked={form.respostas[c.id] === o}
                              onChange={() => setF({ respostas: { ...form.respostas, [c.id]: o } })} />
                            <span>
                              {o}
                              {c.defineValor && typeof c.valores?.[o] === 'number' && (
                                <b style={{ whiteSpace: 'nowrap' }}> — {fmt(c.valores[o])}</b>
                              )}
                            </span>
                          </label>
                        ))}
                        {!c.obrigatorio && form.respostas[c.id] && (
                          <button type="button" className="btn btn-default btn-xs" style={{ alignSelf: 'flex-start' }}
                            onClick={() => setF({ respostas: { ...form.respostas, [c.id]: '' } })}>
                            Limpar resposta
                          </button>
                        )}
                      </div>
                      )}
                    </Campo>
                  ))}
                </div>
              </Cartao>
            </div>

            {/* ---- Pagamento ---- */}
            <div style={{ marginTop: 16 }}>
              <Cartao>
                <h3 style={{ marginBottom: 12 }}>Pagamento</h3>
                <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>
                  {valorEscolhido != null || !perguntaValor ? (
                    <>
                      Investimento: <span style={{ color: 'var(--color-primary)' }}>{fmt(valorEscolhido ?? retiro.valor)}</span> por pessoa
                      {valorEscolhido != null && (
                        <div style={{ fontSize: 12, fontWeight: 400, color: 'var(--fg-muted)', marginTop: 2 }}>
                          {perguntaValor!.pergunta}: {form.respostas[perguntaValor!.id]}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      Investimento: a partir de <span style={{ color: 'var(--color-primary)' }}>{fmt(menorValor ?? retiro.valor)}</span> por pessoa
                      <div style={{ fontSize: 12, fontWeight: 400, color: 'var(--fg-muted)', marginTop: 2 }}>
                        Escolha uma opção em “{perguntaValor.pergunta}” para ver o valor.
                      </div>
                    </>
                  )}
                </div>

                <Campo label="Forma de pagamento *" erro={erros.forma ? 'Selecione a forma de pagamento.' : ''}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <BotaoSel on={form.forma === 'Pix'} onClick={() => setF({ forma: 'Pix' })}>PIX</BotaoSel>
                    <BotaoSel on={form.forma === 'Cartão'} onClick={() => setF({ forma: 'Cartão' })}>Cartão</BotaoSel>
                  </div>
                </Campo>

                {form.forma === 'Pix' && (
                  <div style={{ background: 'var(--bg-app)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '12px 14px', marginTop: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--fg-muted)', marginBottom: 4 }}>
                      Chave PIX {pix.info ? `(${pix.info})` : ''}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="mono" style={{ fontSize: 14, fontWeight: 600, flex: 1, wordBreak: 'break-all' }}>{pix.chave}</span>
                      <button className="btn btn-default btn-xs" style={{ flexShrink: 0 }} onClick={copiarPix}>
                        {pixCopiado ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                    {pix.qrUrl && (
                      <div style={{ textAlign: 'center', marginTop: 12 }}>
                        <div style={{ fontSize: 12, color: 'var(--fg-muted)', marginBottom: 6 }}>
                          Aponte a câmera do celular para o QR Code
                        </div>
                        <img src={pix.qrUrl} alt="QR Code PIX" style={{ width: 200, height: 200, objectFit: 'contain' }} />
                      </div>
                    )}
                  </div>
                )}

                {form.forma === 'Cartão' && (
                  <div style={{ marginTop: 14 }}>
                    {aguardaOpcaoCartao ? (
                      <div style={{ fontSize: 12, color: 'var(--fg-muted)', background: 'var(--bg-app)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '10px 12px' }}>
                        Escolha uma opção em “{perguntaValor!.pergunta}” para ver o link de pagamento.
                      </div>
                    ) : linkCartao ? (
                      <a href={linkCartao} target="_blank" rel="noopener noreferrer"
                        className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 12 }}>
                        Pagar com cartão (débito/crédito)
                      </a>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--fg-muted)', background: 'var(--bg-app)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '10px 12px' }}>
                        Link de pagamento por cartão ainda não configurado para este evento.
                      </div>
                    )}
                  </div>
                )}

                <div style={{ marginTop: 14 }}>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>
                    Comprovante de pagamento (imagem ou PDF)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1px dashed var(--border-strong)', borderRadius: 8, padding: '10px 12px', cursor: 'pointer', background: 'var(--bg-app)' }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-sage)" strokeWidth="2" strokeLinecap="round">
                      <path d="M15 7l-6.5 6.5a2.1 2.1 0 0 0 3 3L18 10a4.2 4.2 0 0 0-6-6L5.5 10.5"></path>
                    </svg>
                    <span style={{ fontSize: 12, color: 'var(--fg-default)' }}>
                      {comprovanteNome || 'Anexar comprovante (opcional se pagar no check-in)'}
                    </span>
                    <input type="file" accept="image/*,.pdf" style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void uploadComprovante(file)
                      }} />
                  </label>
                </div>

                {erroEnvio && (
                  <div style={{ fontSize: 12, color: 'var(--status-rejected-fg)', background: 'var(--status-rejected-bg)', padding: '8px 12px', borderRadius: 8, marginTop: 14 }}>
                    {erroEnvio}
                  </div>
                )}

                <button className="btn btn-primary" disabled={enviando}
                  style={{ justifyContent: 'center', padding: 12, fontSize: 15, marginTop: 16, width: '100%', opacity: enviando ? 0.7 : 1 }}
                  onClick={enviar}>
                  {enviando ? 'Enviando…' : 'Enviar inscrição'}
                </button>
                <div style={{ fontSize: 11, color: 'var(--fg-muted)', textAlign: 'center', marginTop: 8 }}>
                  A inscrição fica pendente de confirmação até o check-in presencial.
                </div>
              </Cartao>
            </div>
          </>
        )}

        <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--fg-muted)', marginTop: 20 }}>
          {appConfig.nomeIgrejaCompleto}
        </p>
      </div>
    </div>
  )
}

// ---- Subcomponentes ---------------------------------------------------------

function Campo({ label, erro, children }: { label: string; erro?: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 5 }}>{label}</label>
      {children}
      {erro ? <div style={{ fontSize: 11, color: 'var(--status-rejected-fg)', marginTop: 3 }}>{erro}</div> : null}
    </div>
  )
}

function BotaoSel({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      className={'btn btn-sm ' + (on ? 'btn-primary' : 'btn-default')}
      style={{ flex: 1, justifyContent: 'center' }}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  )
}

function IconeCirculo({ tipo, children }: { tipo: 'ok' | 'erro'; children: React.ReactNode }) {
  const cor =
    tipo === 'ok'
      ? { bg: 'var(--color-sage-soft)', fg: 'var(--color-sage)' }
      : { bg: 'var(--status-rejected-bg)', fg: 'var(--status-rejected-fg)' }
  return (
    <div style={{ width: 52, height: 52, borderRadius: '50%', background: cor.bg, color: cor.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto', fontSize: 22, fontWeight: 700 }}>
      {children}
    </div>
  )
}
