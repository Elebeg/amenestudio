// O movimento da página depois da rua: três durações, um escalonamento, um atraso de entrada e cinco curvas, e as
// seis entradas que todas as cenas usam. Nenhuma cena inventa curva ou tempo novo: é isso que dá a assinatura única.
// Só transform e opacity são animados (nada de filter ou clip-path): as máscaras das linhas são caixas com
// overflow:hidden criadas pelo SplitText, e a foto entra pela diagonal com translação e escala.
import { gsap } from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

export const DUR = { curta: 0.45, media: 0.85, longa: 1.3 } as const
/** escalonamento entre peças (letras, linhas, peças de um grupo) */
export const ESCALONA = 0.09
/** atraso de entrada quando a peça cruza o marco */
export const ATRASO = 0.25

/** curvas cúbicas (x1,y1,x2,y2) registradas uma vez com CustomEase */
const BEZIER = {
  io: '0.76,0,0.24,1', // vai e volta (quart in-out): troca de estado, fotos
  out: '0.25,1,0.5,1', // saída longa (quart out): tudo que entra
  in: '0.5,0,0.75,0', // entrada (quart in): tudo que sai
  lateral: '0.37,0,0.63,1', // deslocamento lateral (sine in-out): trilho
  mergulho: '0.64,0,0.06,1', // mergulho numa foto
} as const

export type Curva = keyof typeof BEZIER
export const CURVAS: Record<Curva, string> = {
  io: 'amene-io',
  out: 'amene-out',
  in: 'amene-in',
  lateral: 'amene-lateral',
  mergulho: 'amene-mergulho',
}

export const ENTRADAS = ['h', 'italico', 'p', 'bloco', 'fio', 'foto'] as const
export type Entrada = (typeof ENTRADAS)[number]
export const ehEntrada = (v: unknown): v is Entrada => (ENTRADAS as readonly unknown[]).includes(v)

/** abaixo disso, o layout do celular */
export const QUEBRA = 992

let registrado = false
/** registra os plugins e as curvas uma vez, só no navegador */
export function registraMovimento() {
  if (registrado || typeof window === 'undefined') return
  gsap.registerPlugin(CustomEase, ScrollTrigger, SplitText)
  for (const [k, v] of Object.entries(BEZIER)) CustomEase.create(CURVAS[k as Curva], v)
  registrado = true
}

export const movimentoReduzido = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------------------------------------------------------------------------------------------------------------
// As seis entradas
//   h        títulos: cada letra nasce quase de perfil (rotationY 80°), 40% abaixo, e vira de frente subindo
//   italico  a frase em itálico: cada letra nasce deitada (rotationX 80°, presa pelo pé) um pouco à direita
//   p        parágrafos: cada linha sobe de dentro da própria máscara (overflow:hidden)
//   bloco    botões, listas, cartões: sobem um pouco e acendem
//   fio      fios verticais: crescem de cima para baixo (scaleY)
//   foto     fotos: chegam pela diagonal (xPercent/yPercent), a imagem de dentro desinflando
// ---------------------------------------------------------------------------------------------------------------

const CLASSES = { charsClass: 'rv-letra', wordsClass: 'rv-palavra', linesClass: 'rv-linha', tag: 'span', aria: 'auto' as const }
const CORTE: Partial<Record<Entrada, SplitText.Vars>> = {
  h: { type: 'words,chars', smartWrap: true },
  italico: { type: 'words,chars', smartWrap: true },
  p: { type: 'lines', mask: 'lines' },
}

type Alvo = HTMLElement | SVGElement
const PROPS_LIMPAS = 'opacity,visibility,transform,transformOrigin'

/** o que cada entrada anima: os pedaços (letras/linhas) ou a própria peça */
function inicioDe(tipo: Entrada): gsap.TweenVars {
  switch (tipo) {
    case 'h':
      return { opacity: 0, yPercent: 40, rotationY: 80, transformPerspective: 600 }
    case 'italico':
      return { opacity: 0, rotationX: 80, x: '0.6em', transformOrigin: '50% 100%', transformPerspective: 600 }
    case 'p':
      return { yPercent: 112 }
    case 'bloco':
      return { opacity: 0, y: typeof window !== 'undefined' && window.innerWidth >= QUEBRA ? '3vw' : '8vw' }
    case 'fio':
      return { scaleY: 0, transformOrigin: '50% 0%' }
    case 'foto':
      return { opacity: 0, xPercent: 14, yPercent: 10 }
  }
}

const FIM_TEXTO: Record<'h' | 'italico' | 'p', gsap.TweenVars> = {
  h: { opacity: 1, yPercent: 0, rotationY: 0 },
  italico: { opacity: 1, rotationX: 0, x: 0 },
  p: { yPercent: 0 },
}

const temTexto = (el: Element) => Boolean(el.textContent?.trim())

/**
 * Estado de espera, antes do marco: a peça fica invisível (só opacity, sem dividir nada; o texto segue na árvore de
 * acessibilidade). Fio e foto já nascem na posição de partida, que não depende de divisão.
 */
export function estadoInicial(el: Element, tipo: Entrada): void {
  registraMovimento()
  if (tipo === 'fio') gsap.set(el, inicioDe('fio'))
  else if (tipo === 'foto') {
    gsap.set(el, inicioDe('foto'))
    if (el.firstElementChild) gsap.set(el.firstElementChild, { scale: 1.25 })
  } else gsap.set(el, { opacity: 0 })
}

/** mostra a peça já no estado final, sem movimento (reduced motion, ou peça que o marco já deixou para trás) */
export function mostraSeco(el: Element): void {
  gsap.set(el, { clearProps: PROPS_LIMPAS })
  if (el.firstElementChild) gsap.set(el.firstElementChild, { clearProps: 'transform' })
}

/** entradas em andamento com o texto dividido: um resize no meio as encerra (as linhas antigas não valem mais) */
const divididas = new Map<gsap.core.Timeline, SplitText>()
let ouvindoResize = false
let larguraVista = 0
function ouveResize() {
  if (ouvindoResize || typeof window === 'undefined') return
  ouvindoResize = true
  larguraVista = window.innerWidth
  let espera = 0
  window.addEventListener('resize', () => {
    window.clearTimeout(espera)
    espera = window.setTimeout(() => {
      if (window.innerWidth === larguraVista) return // a barra do celular não conta
      larguraVista = window.innerWidth
      // progress(1) dispara o onComplete, que reverte a divisão: o texto volta a ser corrido, na quebra nova
      for (const tl of [...divididas.keys()]) tl.progress(1)
    }, 120)
  })
}

/**
 * Anima a entrada de uma peça (uma vez). Divide o texto agora (no marco), anima e, no fim, reverte a divisão e
 * limpa os estilos: o DOM volta a ser o do servidor. Sob movimento reduzido, mostra seco e devolve uma linha vazia.
 */
export function entra(el: Element, tipo: Entrada, opts: { atraso?: number } = {}): gsap.core.Timeline {
  registraMovimento()
  const atraso = opts.atraso ?? ATRASO
  const tl = gsap.timeline({ delay: atraso })
  const alvo = el as Alvo
  if (movimentoReduzido()) {
    mostraSeco(alvo)
    return tl
  }

  const corte = CORTE[tipo]
  if (corte) {
    if (!temTexto(alvo)) {
      mostraSeco(alvo)
      return tl
    }
    ouveResize()
    const sp = SplitText.create(alvo, { ...corte, ...CLASSES })
    const pedacos = tipo === 'p' ? sp.lines : sp.chars
    divididas.set(tl, sp)
    const fim = () => {
      divididas.delete(tl)
      sp.revert()
      mostraSeco(alvo)
    }
    gsap.set(alvo, { opacity: 1 })
    const passo = tipo === 'p' ? ESCALONA : ESCALONA * 0.55
    tl.fromTo(
      pedacos,
      inicioDe(tipo),
      { ...FIM_TEXTO[tipo as 'h' | 'italico' | 'p'], duration: DUR.longa, stagger: passo, ease: CURVAS.out },
    )
    tl.eventCallback('onComplete', fim)
    // se a linha for morta antes do fim (desmontagem), a divisão também se desfaz
    tl.eventCallback('onInterrupt', fim)
    return tl
  }

  if (tipo === 'bloco') {
    tl.fromTo(alvo, inicioDe('bloco'), { opacity: 1, y: 0, duration: DUR.longa, ease: CURVAS.out, clearProps: PROPS_LIMPAS })
  } else if (tipo === 'fio') {
    tl.fromTo(alvo, inicioDe('fio'), { scaleY: 1, duration: DUR.longa, ease: CURVAS.out, clearProps: PROPS_LIMPAS })
  } else {
    const dentro = alvo.firstElementChild
    tl.fromTo(alvo, inicioDe('foto'), { opacity: 1, xPercent: 0, yPercent: 0, duration: DUR.longa, ease: CURVAS.io, clearProps: PROPS_LIMPAS })
    if (dentro) tl.fromTo(dentro, { scale: 1.25 }, { scale: 1, duration: DUR.longa, ease: CURVAS.io, clearProps: 'transform' }, 0)
  }
  return tl
}
