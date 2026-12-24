// ============================================================================
// DTOs do domínio (espelham src/types.ts do frontend). Mantidos manualmente em
// sincronia; um pacote compartilhado poderia ser extraído no futuro.
// ============================================================================

export interface Pagamento {
  valor: number
  oferta: number
  forma: string
  obs: string
  data: string
  usuario: string
  dataPrevista?: string | null
}

/** Pergunta extra (select) do formulário de inscrição, definida por evento. */
export interface CampoExtra {
  id: string
  pergunta: string
  /** Como o inscrito responde. Ausente = 'select' (perguntas antigas). */
  tipo?: 'select' | 'texto'
  /** Vazio quando a resposta é em texto. */
  opcoes: string[]
  obrigatorio: boolean
  /** Lista cujas opções definem o valor da inscrição (ex.: dias do evento).
   *  No máximo uma por evento; é sempre obrigatória. */
  defineValor?: boolean
  /** Preço de cada opção ({ [opção]: valor }), quando defineValor. */
  valores?: Record<string, number>
  /** Link de pagamento (cartão) de cada opção ({ [opção]: url }), quando
   *  defineValor. Opção sem link usa o link de pagamento do evento. */
  links?: Record<string, string>
}

/** Resposta a uma pergunta extra. Guarda o texto da pergunta para continuar
 *  legível se ela for removida do evento. */
export interface RespostaExtra {
  id: string
  pergunta: string
  resposta: string
}

export interface Inscrito {
  id: string
  nome: string
  genero: 'M' | 'F'
  tipo: 'Encontrista' | 'Servo'
  idade: number | null
  dataNascimento: string
  /** Valor da inscrição travado no momento em que a pessoa se inscreveu
   *  (preços por lote). Null em inscrições antigas → usa o valor atual do evento. */
  valor?: number | null
  vez: string
  /** Para servos: vai dormir na chácara? ('Sim' | 'Não' | ''). */
  dormeChacara?: string
  lider: string
  predio: string
  conducao: string
  forma: string
  tel: string
  statusInscricao: 'pendente' | 'confirmada' | 'cancelada'
  cancelInfo: string
  comprovante: boolean
  comprovanteId: string | null
  quarto: string | null
  criadoEm: string
  /** Cortesia definida pelo ADM no check-in (inscrição vale R$ 0). */
  cortesia?: boolean
  cortesiaMotivo?: string
  /** Presença no evento — independente do status da inscrição. */
  presente?: boolean
  /** Respostas às perguntas extras do evento. */
  respostasExtras?: RespostaExtra[]
  pagamentos: Pagamento[]
}

export interface Quarto {
  id: string
  nome: string
  genero: 'M' | 'F'
  cap: number
  lideres: string[]
}

/** Área de coordenação do catálogo global (nome + obrigações institucionais). */
export interface CoordenacaoArea {
  id: number
  nome: string
  obrigacoes: string
  ordem: number
}

/** Coordenador de uma área de serviço do evento. */
export interface Coordenacao {
  id: string
  area: string
  servoId: string | null
  obrigacoes: string
}

export interface Produto {
  id: string
  nome: string
  valor: number
  estoque: number
  /** Vínculo com o catálogo global (null = produto só deste evento). */
  catalogoId?: number | null
  /** Ativo neste evento. */
  ativo?: boolean
}

/** Item do catálogo global de produtos da cantina. */
export interface CantinaCatalogoItem {
  id: number
  nome: string
  valor: number
}

export interface ItemVenda {
  id: string
  nome: string
  valor: number
  qtd: number
}

export interface Venda {
  id: string
  tipo: 'avulsa' | 'anotada'
  cliente: string
  forma: string
  status: 'pago' | 'pendente'
  data: string
  itens: ItemVenda[]
}

export interface Despesa {
  id: string
  categoria: string
  descricao: string
  valor: number
  anexo: string
  anexoId: string
}

export interface Retiro {
  id: string
  nome: string
  inicio: string
  fim: string
  valor: number
  max: number
  oferta: number
  local: string
  saida: string
  tipo: string
  descricao: string
  linkPagamento: string
  /** PIX próprio do evento. false = usa a chave e o QR Code padrão do app. */
  pixProprio: boolean
  pixChave: string
  /** Identificação do recebedor exibida junto da chave (ex.: "CPF · Nubank"). */
  pixInfo: string
  /** id do arquivo com a imagem do QR Code. */
  pixQrId: string | null
  /** Grupo do WhatsApp exibido ao finalizar a inscrição (botão com o link). */
  whatsappAtivo: boolean
  whatsappLink: string
  /** WhatsApp de quem recebe os comprovantes (número com DDD ou link). */
  comprovanteWhatsAtivo: boolean
  comprovanteWhats: string
  /** Perguntas extras (selects) do formulário de inscrição. */
  camposExtras: CampoExtra[]
  /** Textos do template do retiro no formulário (vazio = texto padrão). */
  formTitulo: string
  formDescricao: string
  formVersiculo: string
  formVersiculoRef: string
  mostrarLider: boolean
  mostrarPredio: boolean
  mostrarConducao: boolean
  /** Só para eventos avulsos (no retiro são sempre exibidos). */
  mostrarIdade: boolean
  mostrarGenero: boolean
  mostrarTelefone: boolean
  mostrarNascimento: boolean
  aberto: boolean
  slug: string
  bannerId: string | null
  criadoEm: string
}

/** Líder de um retiro, vinculado a um prédio (nome). */
export interface Lider {
  nome: string
  predio: string
}

/** Prédio persistente (edifício/igreja) e o retiro em que participa. */
export interface Predio {
  id: number
  nome: string
  retiroId: string | null
}

export type Escala = Record<string, unknown> | null

/** Produto da loja (por evento). */
export interface LojaProduto {
  id: string
  retiroId: string | null
  categoria: 'vestimenta' | 'outros'
  nome: string
  descricao: string
  valor: number
  /** 'imel' (conta padrão da igreja) ou 'outra' (recebedor externo). */
  conta: 'imel' | 'outra'
  /** Chave PIX do recebedor externo (quando conta = 'outra'). */
  pixChave: string
  /** Nome e banco do recebedor externo (quando conta = 'outra'). */
  pixNome: string
  pixBanco: string
  linkPagamento: string
  fotos: string[]
  ativo: boolean
  /** Link de pedidos aberto (false = encerrado no formulário público). */
  pedidosAbertos: boolean
  criadoEm: string
}

/** Lançamento de pagamento de um pedido da loja (parcial ou total). */
export interface PagamentoPedido {
  valor: number
  obs: string
  data: string
  dataPrevista: string | null
  /** Quem registrou o pagamento (usuário logado). */
  usuario: string
}

/** Pedido da loja (feito pelo público). */
export interface LojaPedido {
  id: string
  retiroId: string | null
  produtoId: string | null
  produtoNome: string
  categoria: 'vestimenta' | 'outros'
  nome: string
  genero: string
  tipoCamiseta: string
  tamanho: string
  quantidade: number
  valorUnit: number
  valorTotal: number
  forma: string
  comprovante: boolean
  comprovanteId: string | null
  status: string
  pagamentos: PagamentoPedido[]
  criadoEm: string
}

/** Snapshot de UM retiro — payload de sincronização com o frontend.
 *  `predios` é apenas leitura (nomes participando); prédios são gerenciados
 *  por endpoints próprios, não pelo replace-all do snapshot. */
export interface DomainSnapshot {
  retiro: Retiro
  lideres: Lider[]
  categorias: string[]
  predios: string[]
  conducoes: string[]
  inscritos: Inscrito[]
  quartos: Quarto[]
  coordenacoes: Coordenacao[]
  produtos: Produto[]
  vendas: Venda[]
  despesas: Despesa[]
  escala: Escala
}
