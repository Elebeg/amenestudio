// A rolagem do menu e das âncoras internas: a página rola suavemente até o alvo, pelo Lenis, em vez de saltar.
//
// Durante a rolagem fica `html[data-rolagem-auto]`: a rua (motor.ts) o lê e não anda de prédio em prédio nem assenta
// a rolagem no caminho; ao terminar, o evento `rolagem-auto:fim` (na janela) a deixa no estado coerente com a posição.
// Antes de rolar, `rolagem-auto:inicio` pede à rua que termine um passo em curso (a página travada não rola).
// Com movimento reduzido (ou sem o Lenis), o salto é direto; o foco vai para o alvo nos dois casos.

/** o pedaço do Lenis que a rolagem usa */
type LenisRolagem = {
  scrollTo(
    alvo: number,
    opcoes?: { duration?: number; easing?: (t: number) => number; force?: boolean; onComplete?: () => void },
  ): void
}

export const ATRIBUTO_ROLAGEM = 'data-rolagem-auto'
export const EVENTO_INICIO = 'rolagem-auto:inicio'
export const EVENTO_FIM = 'rolagem-auto:fim'

const DURACAO_MIN = 0.6 // s
const DURACAO_MAX = 1.6 // s
const PX_POR_SEGUNDO = 2400
const ESPERA_TRAVA_MS = 2500 // teto da espera pelo fim de um passo da rua (html.travado)

/** easeOutCubic */
export const curvaRolagem = (t: number) => 1 - Math.pow(1 - t, 3)

/** a duração da rolagem para a distância (px): proporcional, entre 0,6 e 1,6 s */
export const duracaoRolagem = (distancia: number) =>
  Math.min(DURACAO_MAX, Math.max(DURACAO_MIN, Math.abs(distancia) / PX_POR_SEGUNDO))

// o Lenis da página (posto pelo SmoothScroll; undefined sob movimento reduzido, quando ele é destruído)
let lenisAtual: LenisRolagem | undefined
export function registraLenis(l: LenisRolagem | undefined) {
  lenisAtual = l
}

const reduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const quadro = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** onde a página para com o alvo no topo, descontando o cabeçalho (scroll-padding) e o scroll-margin do alvo */
function destino(el: HTMLElement): number {
  const html = document.documentElement
  const margem = parseFloat(getComputedStyle(el).scrollMarginTop) || 0
  const folga = parseFloat(getComputedStyle(html).scrollPaddingTop) || 0
  const max = Math.max(0, html.scrollHeight - innerHeight)
  return Math.round(Math.min(max, Math.max(0, el.getBoundingClientRect().top + scrollY - margem - folga)))
}

/** a rua no meio de um passo (html.travado): espera ele terminar, no máximo ESPERA_TRAVA_MS */
async function esperaDestravar() {
  const html = document.documentElement
  const ate = performance.now() + ESPERA_TRAVA_MS
  while (html.classList.contains('travado') && performance.now() < ate) await quadro()
}

function foca(el: HTMLElement) {
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
  el.focus({ preventScroll: true })
}

let geracao = 0
let encerraAtual: (() => void) | null = null

/**
 * Rola a página até `alvo` (o elemento, ou o seu id, com ou sem '#'; '#top' sem elemento é o topo). Resolve quando a
 * rolagem termina, é interrompida (a roda ou o dedo do usuário, ou outra rolagem) ou o alvo não existe.
 */
export async function rolaAte(alvo: HTMLElement | string, opts: { foco?: boolean } = {}): Promise<void> {
  const foco = opts.foco ?? true
  let el: HTMLElement | null
  if (typeof alvo === 'string') {
    const id = decodeURIComponent(alvo.replace(/^#/, ''))
    el = id ? document.getElementById(id) : null
    if (!el && id !== 'top' && id !== '') return
  } else el = alvo

  encerraAtual?.()
  const minha = ++geracao
  const html = document.documentElement
  dispatchEvent(new CustomEvent(EVENTO_INICIO))
  await esperaDestravar()
  if (minha !== geracao) return

  html.setAttribute(ATRIBUTO_ROLAGEM, '')
  const lenis = reduzido() ? undefined : lenisAtual
  const y = el ? destino(el) : 0

  await new Promise<void>((pronto) => {
    let feito = false
    const ctl = new AbortController()
    let limite = 0
    // `substituida`: outra rolaAte começou; ela segue com o atributo e avisa a rua no fim dela
    const fim = (interrompida: boolean, substituida = false) => {
      if (feito) return
      feito = true
      clearTimeout(limite)
      ctl.abort()
      if (encerraAtual === substitui) encerraAtual = null
      pronto()
      if (substituida) return
      html.removeAttribute(ATRIBUTO_ROLAGEM)
      // um ScrollTrigger refresh no caminho (a rua soltou a trava) pode ter mexido no destino: assenta nele
      if (!interrompida && el) {
        const y2 = destino(el)
        if (Math.abs(scrollY - y2) > 2) scrollTo({ top: y2, behavior: 'instant' as ScrollBehavior })
      }
      if (foco && el && !interrompida) foca(el)
      dispatchEvent(new CustomEvent(EVENTO_FIM, { detail: { interrompida } }))
    }
    const encerra = () => fim(true)
    const substitui = () => fim(true, true)
    encerraAtual = substitui

    if (!lenis || Math.abs(scrollY - y) <= 1) {
      // movimento reduzido (ou sem Lenis): o salto é direto; o evento de rolagem chega no quadro seguinte
      scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
      void quadro()
        .then(quadro)
        .then(() => fim(false))
      return
    }
    // o usuário retoma a rolagem (a roda ou o dedo, que o Lenis segue no lugar da viagem): a automática para onde
    // está e a rua volta a responder. A roda barrada pelo portão da rua não chega ao Lenis: a viagem continua.
    const sinal = { capture: true, passive: true, signal: ctl.signal }
    addEventListener('wheel', (e) => e.defaultPrevented || encerra(), sinal)
    addEventListener('touchmove', encerra, sinal)
    const dur = duracaoRolagem(y - scrollY)
    lenis.scrollTo(y, { duration: dur, easing: curvaRolagem, force: true, onComplete: () => fim(false) })
    // o Lenis não chama onComplete se a viagem for substituída ou parada: o tempo-limite encerra por ele
    limite = window.setTimeout(() => fim(false), dur * 1000 + 400)
  })
}

/**
 * Âncoras internas: o clique numa âncora desta página rola até a seção com rolaAte. Fica na janela, na fase de
 * borbulha: quem trata o clique antes (o explorador da rua aberto, que fecha e repassa o clique; "Ver na rua", que
 * o cancela) decide primeiro. Devolve a limpeza.
 */
export function instalaAncoras(): () => void {
  const aoClicar = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
    const u = new URL(a.href, location.href)
    if (u.origin !== location.origin || u.pathname !== location.pathname || u.search !== location.search || !u.hash) return
    const id = decodeURIComponent(u.hash.slice(1))
    const el = document.getElementById(id)
    if (!el && id !== 'top') return
    e.preventDefault()
    // a entrada no histórico, como a âncora nativa (a mesma âncora substitui, não empilha)
    if (location.hash === u.hash) history.replaceState(history.state, '', u.hash)
    else history.pushState(null, '', u.hash)
    void rolaAte(el ?? 'top')
  }
  addEventListener('click', aoClicar)
  return () => removeEventListener('click', aoClicar)
}
