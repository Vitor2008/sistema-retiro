// Negrito nos textos do formulário público: o trecho fica salvo entre **asteriscos**.

interface Letra {
  ch: string
  negrito: boolean
  /** Posição no texto original (com os marcadores). */
  pos: number
}

function lerLetras(texto: string): Letra[] {
  const letras: Letra[] = []
  const add = (ini: number, fim: number, negrito: boolean) => {
    for (let i = ini; i < fim; i++) letras.push({ ch: texto[i], negrito, pos: i })
  }
  let ultimo = 0
  for (const m of texto.matchAll(/\*\*([\s\S]+?)\*\*/g)) {
    add(ultimo, m.index, false)
    add(m.index + 2, m.index + 2 + m[1].length, true)
    ultimo = m.index + m[0].length
  }
  add(ultimo, texto.length, false)
  return letras
}

/** Divide o texto em trechos normais e em negrito, já sem os marcadores. */
export function trechosNegrito(texto: string): { texto: string; negrito: boolean }[] {
  const trechos: { texto: string; negrito: boolean }[] = []
  for (const l of lerLetras(texto)) {
    const atual = trechos[trechos.length - 1]
    if (atual && atual.negrito === l.negrito) atual.texto += l.ch
    else trechos.push({ texto: l.ch, negrito: l.negrito })
  }
  return trechos
}

/** Liga/desliga o negrito na seleção [ini, fim) e devolve o novo texto com a
 *  seleção correspondente. Sem seleção, insere um trecho de exemplo. */
export function alternarNegrito(texto: string, ini: number, fim: number) {
  if (ini === fim) {
    const exemplo = 'texto em negrito'
    return {
      texto: texto.slice(0, ini) + '**' + exemplo + '**' + texto.slice(fim),
      ini: ini + 2,
      fim: ini + 2 + exemplo.length,
    }
  }
  const letras = lerLetras(texto)
  let sel = letras.filter((l) => l.pos >= ini && l.pos < fim)
  // Espaços nas pontas da seleção ficam fora do negrito.
  while (sel.length && !sel[0].ch.trim()) sel = sel.slice(1)
  while (sel.length && !sel[sel.length - 1].ch.trim()) sel = sel.slice(0, -1)
  if (!sel.length) return { texto, ini, fim }

  const ligar = sel.some((l) => !l.negrito)
  for (const l of sel) l.negrito = ligar

  let saida = ''
  let aberto = false
  let novoIni = 0
  let novoFim = 0
  for (const l of letras) {
    if (l.negrito !== aberto) {
      saida += '**'
      aberto = l.negrito
    }
    if (l === sel[0]) novoIni = saida.length
    saida += l.ch
    if (l === sel[sel.length - 1]) novoFim = saida.length
  }
  if (aberto) saida += '**'
  return { texto: saida, ini: novoIni, fim: novoFim }
}
