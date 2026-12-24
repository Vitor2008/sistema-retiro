// ============================================================================
// Rotas PÚBLICAS (sem autenticação) para o formulário de inscrição.
//
// Montadas ANTES do requireAuth. Expõem apenas o mínimo necessário para uma
// pessoa anônima: ver os dados públicos do retiro, ver o banner, enviar uma
// inscrição e (opcionalmente) anexar o comprovante. Tudo é validado contra o
// slug do retiro atual e só funciona com o link de inscrição aberto.
// ============================================================================

import express, { Router } from 'express'
import sharp from 'sharp'
import { arquivoService } from '../services/arquivoService.js'
import { inscritoRepository } from '../repositories/inscritoRepository.js'
import { conducaoRepository, lideresRepository } from '../repositories/listaRepository.js'
import { lojaRepository } from '../repositories/lojaRepository.js'
import { retiroRepository } from '../repositories/retiroRepository.js'
import { inscritoService } from '../services/inscritoService.js'
import { validarRespostasExtras, valorPelaOpcao } from '../services/camposExtras.js'
import type { Inscrito, LojaPedido, RespostaExtra } from '../types.js'

export const publicRoutes = Router()

function uid(prefix: string): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

/** Conta inscrições que ocupam vaga (todas menos as canceladas) no retiro. */
async function ocupadas(retiroId: string): Promise<number> {
  const lista = await inscritoRepository.list(retiroId)
  return lista.filter((i) => i.statusInscricao !== 'cancelada').length
}

/** Carrega o retiro pelo slug (multi-retiro). */
async function retiroPorSlug(slug: string) {
  return retiroRepository.getBySlug(slug)
}

// ---- Dados públicos do retiro (por slug) -----------------------------------
publicRoutes.get('/retiro/:slug', async (req, res, next) => {
  try {
    const r = await retiroPorSlug(req.params.slug)
    if (!r) return res.status(404).json({ error: 'Formulário não encontrado.' })
    const vagasRestantes = Math.max(0, r.max - (await ocupadas(r.id)))
    const [lideres, predios, conducoes] = await Promise.all([
      lideresRepository.list(r.id),
      retiroRepository.getPredios(r.id),
      conducaoRepository.list(r.id),
    ])
    // Nunca devolvemos dados sensíveis — só o que a landing precisa exibir.
    res.json({
      nome: r.nome,
      inicio: r.inicio,
      fim: r.fim,
      valor: r.valor,
      max: r.max,
      local: r.local,
      saida: r.saida,
      tipo: r.tipo,
      descricao: r.descricao,
      linkPagamento: r.linkPagamento,
      // null = o formulário usa o PIX padrão do app.
      pix: r.pixProprio && r.pixChave ? { chave: r.pixChave, info: r.pixInfo, qrId: r.pixQrId } : null,
      // null = sem botão do grupo do WhatsApp na tela de inscrição finalizada.
      whatsappLink: r.whatsappAtivo && r.whatsappLink ? r.whatsappLink : null,
      // null = sem botão "Enviar comprovante no WhatsApp".
      comprovanteWhats: r.comprovanteWhatsAtivo && r.comprovanteWhats ? r.comprovanteWhats : null,
      camposExtras: r.camposExtras,
      formTitulo: r.formTitulo,
      formDescricao: r.formDescricao,
      formVersiculo: r.formVersiculo,
      formVersiculoRef: r.formVersiculoRef,
      mostrarLider: r.mostrarLider,
      mostrarPredio: r.mostrarPredio,
      mostrarConducao: r.mostrarConducao,
      mostrarIdade: r.mostrarIdade,
      mostrarGenero: r.mostrarGenero,
      mostrarTelefone: r.mostrarTelefone,
      mostrarNascimento: r.mostrarNascimento,
      slug: r.slug,
      bannerId: r.bannerId,
      lideres,
      predios,
      conducoes,
      // "aberto" efetivo: flag do admin E ainda há vaga.
      aberto: r.aberto && vagasRestantes > 0,
      vagasRestantes,
    })
  } catch (e) {
    next(e)
  }
})

// ---- Loja: detalhes públicos de um produto (por id) ------------------------
publicRoutes.get('/loja/:id', async (req, res, next) => {
  try {
    const p = await lojaRepository.getProduto(req.params.id)
    if (!p || !p.ativo) return res.status(404).json({ error: 'Produto não encontrado.' })
    const evento = p.retiroId ? await retiroRepository.get(p.retiroId) : null
    const contaOutra = p.conta === 'outra'
    res.json({
      id: p.id,
      categoria: p.categoria,
      nome: p.nome,
      descricao: p.descricao,
      valor: p.valor,
      fotos: p.fotos,
      conta: p.conta,
      // Dados do recebedor só quando a conta é externa.
      pixChave: contaOutra ? p.pixChave : '',
      pixNome: contaOutra ? p.pixNome : '',
      pixBanco: contaOutra ? p.pixBanco : '',
      // Conta externa usa só o link do produto; conta IMEL faz fallback p/ o evento.
      linkPagamento: contaOutra ? p.linkPagamento : p.linkPagamento || evento?.linkPagamento || '',
      eventoNome: evento?.nome ?? '',
      bannerId: evento?.bannerId ?? null,
      aberto: p.pedidosAbertos,
    })
  } catch (e) {
    next(e)
  }
})

// ---- Loja: upload de comprovante do pedido ---------------------------------
publicRoutes.post(
  '/loja/:id/arquivo',
  express.raw({ type: () => true, limit: '15mb' }),
  async (req, res, next) => {
    try {
      const p = await lojaRepository.getProduto(req.params.id)
      if (!p || !p.ativo) return res.status(404).json({ error: 'Produto não encontrado.' })
      const nome = decodeURIComponent(String(req.header('x-file-name') || 'comprovante'))
      const mime = req.header('content-type') || 'application/octet-stream'
      const dados = req.body as Buffer
      const meta = await arquivoService.upload({ nome, mime, dados })
      res.status(201).json(meta)
    } catch (e) {
      next(e)
    }
  },
)

// ---- Loja: envio do pedido -------------------------------------------------
publicRoutes.post('/loja/:id/pedido', async (req, res, next) => {
  try {
    const p = await lojaRepository.getProduto(req.params.id)
    if (!p || !p.ativo) return res.status(404).json({ error: 'Produto não encontrado.' })
    if (!p.pedidosAbertos) return res.status(409).json({ error: 'Os pedidos deste produto foram encerrados.' })

    const b = req.body ?? {}
    const quantidade = Math.max(1, Math.floor(Number(b.quantidade) || 0))
    const forma = String(b.forma || '').trim()
    const comprovanteId = b.comprovanteId ? String(b.comprovanteId) : null
    const vestimenta = p.categoria === 'vestimenta'
    const nome = String(b.nome || '').trim()
    const genero = b.genero === 'M' || b.genero === 'F' ? b.genero : ''
    const tipoCamiseta = String(b.tipoCamiseta || '').trim()
    const tamanho = String(b.tamanho || '').trim()

    if (!(quantidade >= 1)) return res.status(400).json({ error: 'Informe a quantidade.' })
    if (!forma) return res.status(400).json({ error: 'Selecione a forma de pagamento.' })
    if (vestimenta) {
      if (nome.split(/\s+/).length < 2) return res.status(400).json({ error: 'Informe o nome completo.' })
      if (!genero) return res.status(400).json({ error: 'Selecione o gênero.' })
      if (!tipoCamiseta) return res.status(400).json({ error: 'Selecione o tipo de camiseta.' })
      if (!tamanho) return res.status(400).json({ error: 'Selecione o tamanho.' })
    }

    const pedido: LojaPedido = {
      id: uid('lo'),
      retiroId: p.retiroId,
      produtoId: p.id,
      produtoNome: p.nome,
      categoria: p.categoria,
      nome: vestimenta ? nome : '',
      genero: vestimenta ? genero : '',
      tipoCamiseta: vestimenta ? tipoCamiseta : '',
      tamanho: vestimenta ? tamanho : '',
      quantidade,
      valorUnit: p.valor,
      valorTotal: p.valor * quantidade,
      forma,
      comprovante: !!comprovanteId,
      comprovanteId,
      status: 'pendente',
      pagamentos: [],
      criadoEm: new Date().toISOString(),
    }
    await lojaRepository.createPedido(pedido)
    res.status(201).json({ ok: true, produto: p.nome, total: pedido.valorTotal })
  } catch (e) {
    next(e)
  }
})

// ---- Banner do formulário (imagem pública) ---------------------------------
publicRoutes.get('/banner/:id', async (req, res, next) => {
  try {
    const a = await arquivoService.get(req.params.id)
    if (!a) return res.status(404).json({ error: 'Imagem não encontrada.' })
    res.setHeader('Content-Type', a.mime)
    res.setHeader('Cache-Control', 'public, max-age=3600')
    res.send(a.dados)
  } catch (e) {
    next(e)
  }
})

// ---- Capa do link (Open Graph) ---------------------------------------------
// Versão leve do banner para a pré-visualização no WhatsApp/redes: JPEG de
// até 1200×630. O WhatsApp descarta capas pesadas
// (~600 KB+), e banners enviados costumam ter alguns MB. Cache em memória.
const capasOg = new Map<string, Buffer>()

publicRoutes.get('/banner/:id/og', async (req, res, next) => {
  try {
    let capa = capasOg.get(req.params.id)
    if (!capa) {
      const a = await arquivoService.get(req.params.id)
      if (!a || !a.mime.startsWith('image/')) return res.status(404).json({ error: 'Imagem não encontrada.' })
      capa = await sharp(a.dados)
        // Reduz sem cortar (o banner inteiro aparece) e sem ampliar.
        .resize(1200, 630, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer()
      if (capasOg.size >= 30) capasOg.delete(capasOg.keys().next().value!)
      capasOg.set(req.params.id, capa)
    }
    res.setHeader('Content-Type', 'image/jpeg')
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.send(capa)
  } catch (e) {
    next(e)
  }
})

// ---- Upload de comprovante pelo inscrito (só com o link aberto) ------------
publicRoutes.post(
  '/arquivo/:slug',
  express.raw({ type: () => true, limit: '15mb' }),
  async (req, res, next) => {
    try {
      const r = await retiroPorSlug(req.params.slug)
      if (!r || !r.aberto)
        return res.status(403).json({ error: 'Inscrições encerradas.' })
      const nome = decodeURIComponent(String(req.header('x-file-name') || 'comprovante'))
      const mime = req.header('content-type') || 'application/octet-stream'
      const dados = req.body as Buffer
      const meta = await arquivoService.upload({ nome, mime, dados })
      res.status(201).json(meta)
    } catch (e) {
      next(e)
    }
  },
)

// ---- Envio da inscrição -----------------------------------------------------
publicRoutes.post('/inscricao/:slug', async (req, res, next) => {
  try {
    const r = await retiroPorSlug(req.params.slug)
    if (!r) return res.status(404).json({ error: 'Formulário não encontrado.' })

    const vagasRestantes = Math.max(0, r.max - (await ocupadas(r.id)))
    if (!r.aberto || vagasRestantes <= 0)
      return res.status(409).json({ error: 'Inscrições encerradas.' })

    const b = req.body ?? {}
    const nome = String(b.nome || '').trim()
    const tel = String(b.tel || '').trim()
    const genero = b.genero === 'M' || b.genero === 'F' ? b.genero : null
    const tipo = b.tipo === 'Servo' ? 'Servo' : 'Encontrista'
    const idade = Number(b.idade) > 0 ? Math.floor(Number(b.idade)) : null
    const dataNascimento = String(b.dataNascimento || '').trim()
    // "Vez" só se aplica a convidados (Encontrista).
    const vez = tipo === 'Encontrista' ? String(b.vez || '').trim() : ''
    // "Vai dormir na chácara?" só se aplica a servos de retiro.
    const dormeChacara = r.tipo !== 'avulso' && tipo === 'Servo' && (b.dormeChacara === 'Sim' || b.dormeChacara === 'Não') ? b.dormeChacara : ''
    const lider = String(b.lider || '').trim()
    const predio = String(b.predio || '').trim()
    const conducao = String(b.conducao || '').trim()
    const forma = String(b.forma || '').trim()
    const comprovanteId = b.comprovanteId ? String(b.comprovanteId) : null

    // Validações espelham as do formulário (nome com 2+ palavras, etc.).
    if (nome.split(/\s+/).length < 2) return res.status(400).json({ error: 'Informe o nome completo.' })
    // Idade, gênero, telefone e nascimento podem ser ocultados em evento avulso.
    const exibe = (flag: boolean) => r.tipo !== 'avulso' || flag
    if (exibe(r.mostrarIdade) && !idade) return res.status(400).json({ error: 'Informe a idade.' })
    if (exibe(r.mostrarGenero) && !genero) return res.status(400).json({ error: 'Selecione o gênero.' })
    if (exibe(r.mostrarTelefone) && !tel) return res.status(400).json({ error: 'Informe o telefone.' })
    if (exibe(r.mostrarNascimento) && !dataNascimento) return res.status(400).json({ error: 'Informe a data de nascimento.' })
    if (r.tipo !== 'avulso' && tipo === 'Encontrista' && !vez) return res.status(400).json({ error: 'Selecione se é a 1ª, 2ª ou mais vezes.' })
    if (r.tipo !== 'avulso' && tipo === 'Servo' && !dormeChacara) return res.status(400).json({ error: 'Informe se vai dormir na chácara.' })
    // Campos condicionais: só são obrigatórios se o evento os exibe.
    if (r.mostrarLider && !lider) return res.status(400).json({ error: 'Informe quem convidou.' })
    if (r.mostrarPredio && !predio) return res.status(400).json({ error: 'Selecione o prédio.' })
    if (r.mostrarConducao && !conducao) return res.status(400).json({ error: 'Selecione a condução.' })
    if (!forma) return res.status(400).json({ error: 'Selecione a forma de pagamento.' })
    let respostasExtras: RespostaExtra[]
    try {
      respostasExtras = validarRespostasExtras(r.camposExtras, b.respostasExtras)
    } catch (e) {
      return res.status(400).json({ error: (e as Error).message })
    }

    const inscrito: Inscrito = {
      id: 'p' + Date.now() + Math.floor(Math.random() * 1000),
      nome,
      // Gênero oculto no formulário (evento avulso) fica vazio.
      genero: (genero ?? '') as Inscrito['genero'],
      tipo,
      idade,
      dataNascimento,
      // Evento com valor por opção (ex.: dias): vale o preço da opção escolhida,
      // calculado aqui (o formulário não envia o valor).
      valor: valorPelaOpcao(r.camposExtras, respostasExtras) ?? r.valor,
      vez,
      dormeChacara,
      lider,
      predio,
      conducao,
      forma,
      tel,
      statusInscricao: 'pendente',
      cancelInfo: '',
      comprovante: !!comprovanteId,
      comprovanteId,
      quarto: null,
      criadoEm: new Date().toISOString(),
      respostasExtras,
      pagamentos: [],
    }
    await inscritoService.create(inscrito, r.id)
    res.status(201).json({ ok: true, nome: inscrito.nome })
  } catch (e) {
    next(e)
  }
})
