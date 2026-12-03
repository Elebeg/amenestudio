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
    opcoes?: {
      duration?: number
      easing?: (t: number) => number
      force?: boolean
      onComplete?: () => void
      userData?: Record<string, unknown>
    },
  ): void
  on(evento: 'scroll', f: () => void): () => void
  stop(): void
  start(): void
  isScrolling: 'smooth' | 'native' | boolean
  userData: Record<string, unknown>
}

export const ATRIBUTO_ROLAGEM = 'data-rolagem-auto'
export const EVENTO_INICIO = 'rolagem-auto:inicio'
export const EVENTO_FIM = 'rolagem-auto:fim'

const DURACAO_MIN = 0.6 // s
const DURACAO_MAX = 1.6 // s
const PX_POR_SEGUNDO = 2400
const ESPERA_TRAVA_MS = 2500 // teto da espera pelo fim de um passo da rua (html.travado)

/** easeOutCubic */
const curvaRolagem = (t: number) => 1 - Math.pow(1 - t, 3)

/** a duração da rolagem para a distância (px): proporcional, entre 0,6 e 1,6 s */
const duracaoRolagem = (distancia: number) =>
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

const naTela = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.top < innerHeight && r.bottom > 0
}
const visivel = (el: Element) => (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0)

/**
 * Depois de uma interrupção: o foco vai para o alvo se a página parou nele; senão, se o foco se perdeu (o body, ou o
 * link do painel do menu, já escondido), para a seção no meio da tela. Um foco que ainda está num elemento visível fica.
 */
function focaDepoisDeInterromper(el: HTMLElement | null) {
  if (el && el.isConnected && naTela(el)) {
    foca(el)
    return
  }
  const ativo = document.activeElement
  if (ativo && ativo !== document.body && visivel(ativo)) return
  const meio = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
  const secao = meio?.closest<HTMLElement>('section[id], footer, main')
  if (secao) foca(secao)
}

/** as teclas que rolam a página: durante a rolagem automática, elas a interrompem (o usuário assume) */
const TECLAS_DE_ROLAGEM = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'])
const campo = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

let geracao = 0
let encerraAtual: (() => void) | null = null
/** para a rolagem em curso onde ela está (o Lenis solta a animação), como uma interrupção do usuário */
let interrompeAtual: (() => void) | null = null

/**
 * Outra viagem assume a página (o "Ver na rua" da rua): a rolagem automática em curso para onde está e termina como
 * interrompida (o atributo sai e `rolagem-auto:fim` é avisado já, de forma síncrona); uma que ainda espera a rua
 * destravar não começa.
 */
export function interrompeRolagemAuto() {
  geracao++
  interrompeAtual?.()
}

/**
 * Rola a página até `alvo` (o elemento, ou o seu id, com ou sem '#'). Resolve quando a
 * rolagem termina, é interrompida (a roda, o dedo ou uma tecla de rolagem do usuário, outra rolagem, uma troca de
 * rota) ou o alvo não existe.
 */
export async function rolaAte(alvo: HTMLElement | string, opts: { foco?: boolean } = {}): Promise<void> {
  const foco = opts.foco ?? true
  let el: HTMLElement
  if (typeof alvo === 'string') {
    const id = decodeURIComponent(alvo.replace(/^#/, ''))
    const achado = id ? document.getElementById(id) : null
    // sem o elemento, nada a fazer (o antigo "#top" saiu com o "Voltar ao topo" do rodapé)
    if (!achado) return
    el = achado
  } else el = alvo

  encerraAtual?.()
  const minha = ++geracao
  const html = document.documentElement
  dispatchEvent(new CustomEvent(EVENTO_INICIO))
  await esperaDestravar()
  if (minha !== geracao) return

  html.setAttribute(ATRIBUTO_ROLAGEM, '')
  const lenis = reduzido() ? undefined : lenisAtual
  const y = destino(el)

  const rota = location.pathname

  await new Promise<void>((pronto) => {
    let feito = false
    const ctl = new AbortController()
    let limite = 0
    let desliga = () => {}
    // `substituida`: outra rolaAte começou; ela segue com o atributo e avisa a rua no fim dela
    const fim = (interrompida: boolean, substituida = false) => {
      if (feito) return
      feito = true
      clearTimeout(limite)
      ctl.abort()
      desliga()
      if (encerraAtual === substitui) encerraAtual = null
      if (interrompeAtual === encerra || interrompeAtual === interrompe) interrompeAtual = null
      pronto()
      if (substituida) return
      html.removeAttribute(ATRIBUTO_ROLAGEM)
      const ficou = el.isConnected && location.pathname === rota ? el : null
      if (!interrompida && ficou) {
        // um ScrollTrigger refresh no caminho (a rua soltou a trava) pode ter mexido no destino: assenta nele, mas
        // nunca com a página travada (a rua andando: o fim do passo assenta a rolagem)
        const y2 = destino(ficou)
        if (Math.abs(scrollY - y2) > 2 && !html.classList.contains('travado'))
          scrollTo({ top: y2, behavior: 'instant' as ScrollBehavior })
      }
      if (foco && location.pathname === rota) {
        if (interrompida) focaDepoisDeInterromper(ficou)
        else if (ficou) foca(ficou)
      }
      dispatchEvent(new CustomEvent(EVENTO_FIM, { detail: { interrompida } }))
    }
    const encerra = () => fim(true)
    const substitui = () => fim(true, true)
    encerraAtual = substitui
    let interrompe = encerra
    interrompeAtual = encerra

    if (!lenis || Math.abs(scrollY - y) <= 1) {
      // movimento reduzido (ou sem Lenis): o salto é direto; o evento de rolagem chega no quadro seguinte
      scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
      void quadro()
        .then(quadro)
        .then(() => fim(false))
      return
    }
    const minhaViagem = { rolaAte: minha }
    const chegou = () => Math.abs(scrollY - y) <= 1
    /** o usuário assumiu: a viagem para onde está (o Lenis segue a partir dali) */
    interrompe = () => {
      encerra()
      // parar e soltar o Lenis zera a animação (reset) sem mexer na rolagem
      if (lenis.userData === minhaViagem && lenis.isScrolling === 'smooth') {
        lenis.stop()
        lenis.start()
      }
    }
    interrompeAtual = interrompe
    // O Lenis abandonou a viagem: a roda (ou o dedo) que ele segue troca a viagem por outra (userData novo) ou a
    // rolagem passa a nativa. Uma roda que ele ignora (pinça, gesto horizontal, data-lenis-prevent, portão da rua)
    // não muda nada disso: a viagem continua com a rua quieta.
    desliga = lenis.on('scroll', () => {
      if (feito) return
      if (location.pathname !== rota) interrompe()
      else if (lenis.isScrolling !== 'smooth' || lenis.userData !== minhaViagem) {
        if (chegou()) fim(false)
        else encerra()
      }
    })
    const sinal = { capture: true, signal: ctl.signal }
    addEventListener(
      'keydown',
      (e) => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || campo(e.target)) return
        // espaço num botão ou num link é clique, não rolagem
        if (e.key === ' ' && e.target instanceof Element && e.target.closest('button, a')) return
        if (TECLAS_DE_ROLAGEM.has(e.key)) interrompe()
      },
      sinal,
    )
    // troca de rota (voltar do navegador, saída da página): a viagem não continua na página nova
    addEventListener('popstate', interrompe, sinal)
    // um link para outra rota: a viagem para antes da navegação (senão o Lenis escreve mais um quadro dela depois de
    // o Next rolar a página nova ao topo)
    addEventListener(
      'click',
      (e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
        if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
        const u = new URL(a.href, location.href)
        if (u.origin === location.origin && u.pathname !== rota) interrompe()
      },
      sinal,
    )
    addEventListener('pagehide', interrompe, sinal)
    const dur = duracaoRolagem(y - scrollY)
    lenis.scrollTo(y, { duration: dur, easing: curvaRolagem, force: true, userData: minhaViagem, onComplete: () => fim(false) })
    // o Lenis não chama onComplete se a viagem for parada (a rua travou a página, lenis.stop): o tempo-limite encerra
    // por ele; fora do destino, como interrompida (sem saltar até lá)
    limite = window.setTimeout(() => fim(!chegou()), dur * 1000 + 400)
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
    if (!el) return
    e.preventDefault()
    // a entrada no histórico, como a âncora nativa (a mesma âncora substitui, não empilha)
    if (location.hash === u.hash) history.replaceState(history.state, '', u.hash)
    else history.pushState(null, '', u.hash)
    void rolaAte(el)
  }
  addEventListener('click', aoClicar)
  return () => removeEventListener('click', aoClicar)
}
