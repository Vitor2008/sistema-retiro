/** Monta o link wa.me a partir do telefone digitado. Remove máscara e prefixa
 *  o DDI 55 (Brasil) quando o número vier só com DDD + número. Retorna '' se
 *  não houver dígitos suficientes para um número válido. */
export function whatsappHref(tel: string): string {
  const dig = (tel || '').replace(/\D/g, '')
  if (dig.length < 10) return ''
  const comDDI = dig.startsWith('55') && dig.length >= 12 ? dig : '55' + dig
  return 'https://wa.me/' + comDDI
}

/** Link para conversar no WhatsApp com quem recebe os comprovantes. Aceita um
 *  link pronto (https://…) ou o número com DDD; no número, já leva a mensagem
 *  inicial. Retorna '' se o valor não for um link nem um número válido. */
export function whatsappContatoHref(valor: string, mensagem = ''): string {
  const v = (valor || '').trim()
  if (/^https?:\/\/\S+$/i.test(v)) return v
  const base = whatsappHref(v)
  if (!base) return ''
  return mensagem ? base + '?text=' + encodeURIComponent(mensagem) : base
}
