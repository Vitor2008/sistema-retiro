// ============================================================================
// Topo do formulário público de inscrição (banner + apresentação do evento).
// Compartilhado entre o formulário público e a pré-visualização no modal de
// criar/editar evento, para os dois ficarem sempre iguais.
// ============================================================================

import type { ReactNode } from 'react'
import { appConfig } from '../config'
import { TextoNegrito } from './TextoNegrito'

/** Dados do evento usados no topo do formulário. Textos vazios = padrão. */
export interface EventoTopo {
  nome: string
  tipo: string
  descricao: string
  local: string
  saida: string
  formTitulo?: string
  formDescricao?: string
  formVersiculo?: string
  formVersiculoRef?: string
}

/** Banner com o nome do evento logo abaixo, para não cobrir a imagem. Sem
 *  banner, o nome fica sobre a capa colorida. */
export function Hero({ bannerUrl, igreja, nome }: { bannerUrl: string | null; igreja: string; nome?: string }) {
  const titulo = (
    <>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.1em', fontWeight: 700, opacity: 0.9 }}>
        {igreja}
      </div>
      <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.15, marginTop: 4, overflowWrap: 'anywhere' }}>
        {nome || 'Inscrição'}
      </div>
    </>
  )
  if (bannerUrl) {
    return (
      <div style={{ marginBottom: 16 }}>
        <img
          src={bannerUrl}
          alt={nome || 'Banner do evento'}
          style={{ display: 'block', width: '100%', height: 200, objectFit: 'cover', borderRadius: 16, boxShadow: 'var(--shadow-md)' }}
        />
        <div style={{ padding: '16px 4px 0', color: 'var(--fg-strong)' }}>{titulo}</div>
      </div>
    )
  }
  return (
    <div
      style={{
        borderRadius: 16,
        marginBottom: 16,
        minHeight: 150,
        padding: '20px 24px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        color: '#fff',
        background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-secondary) 100%)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {titulo}
    </div>
  )
}

export function Cartao({ children }: { children: ReactNode }) {
  return <div className="card" style={{ padding: '28px 28px 24px' }}>{children}</div>
}

export function InfoLinha({ emoji, texto }: { emoji: string; texto: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span>{emoji}</span>
      <span>{texto}</span>
    </div>
  )
}

/** Cartão de apresentação: template do retiro (ou descrição livre do avulso),
 *  data/local/saída/vagas e versículo. */
export function ConteudoEvento({
  evento,
  periodo,
  vagasRestantes,
}: {
  evento: EventoTopo
  periodo: string
  vagasRestantes: number
}) {
  const cfg = appConfig.formulario
  const avulso = evento.tipo === 'avulso'
  return (
    <Cartao>
      {avulso ? (
        // Evento avulso: descrição livre informada pelo organizador.
        evento.descricao ? <p style={{ whiteSpace: 'pre-wrap' }}><TextoNegrito texto={evento.descricao} /></p> : null
      ) : (
        // Retiro: template (título, descrição, o que inclui).
        <>
          <h2 style={{ textAlign: 'center' }}>{evento.formTitulo || cfg.subtitulo}</h2>
          <p style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}><TextoNegrito texto={evento.formDescricao || cfg.descricao} /></p>
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {cfg.incluidos.map((item) => (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <span style={{ color: 'var(--color-sage)' }}>✔️</span>
                {item}
              </div>
            ))}
          </div>
        </>
      )}

      <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
        <InfoLinha emoji="🗓" texto={<><b>Data:</b> {periodo}</>} />
        {evento.local && <InfoLinha emoji="📍" texto={<><b>Local:</b> <TextoNegrito texto={evento.local} /></>} />}
        {!avulso && evento.saida && <InfoLinha emoji="🚌" texto={<><b>Saída:</b> <TextoNegrito texto={evento.saida} /></>} />}
        <InfoLinha emoji="📌" texto={<><b>{vagasRestantes}</b> vagas restantes — garanta a sua!</>} />
      </div>

      {!avulso && (evento.formVersiculo || cfg.versiculo) && (
        <blockquote style={{ marginTop: 16, padding: '10px 14px', borderLeft: '3px solid var(--color-secondary)', background: 'var(--color-secondary-tint)', borderRadius: 6, fontStyle: 'italic', fontSize: 13 }}>
          “<TextoNegrito texto={evento.formVersiculo || cfg.versiculo} />”
          <div style={{ marginTop: 4, fontStyle: 'normal', fontWeight: 600, color: 'var(--color-secondary-hover)' }}>
            — {evento.formVersiculo ? evento.formVersiculoRef : cfg.versiculoRef}
          </div>
        </blockquote>
      )}
    </Cartao>
  )
}
