// O movimento da página depois da rua: três durações, um escalonamento, um atraso de entrada e cinco curvas, e as
// seis entradas que todas as cenas usam. Nenhuma cena inventa curva ou tempo novo: é isso que dá a assinatura única.
// Só transform e opacity são animados (nada de filter ou clip-path): as máscaras das linhas são caixas com
// overflow:hidden criadas pelo SplitText, e a foto entra pela diagonal por dentro da própria moldura.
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

/**
 * O tipo de entrada que vale nesta tela. Abaixo da QUEBRA (celular), o parágrafo entra como `bloco` (sobe e
 * acende, sem dividir em linhas): o SplitText por linha é o que mais pesa nos quadros de entrada num aparelho fraco,
 * e o celular pede o mais leve possível. Títulos e itálicos continuam por letra/palavra.
 */
export function entradaNaTela(tipo: Entrada, largura = typeof window === 'undefined' ? QUEBRA : window.innerWidth): Entrada {
  return tipo === 'p' && largura < QUEBRA ? 'bloco' : tipo
}

/** limite do escalonamento total de um título: um título comprido não fica entrando por segundos */
export const ESCALONA_MAX = 0.9
/** acima disso (letras, sem espaços), título e itálico entram por palavra: menos camadas para o navegador */
export const LETRAS_MAX = 40

/** escalonamento de `n` pedaços: `each` por pedaço, mas o total nunca passa de ESCALONA_MAX */
export function escalonamento(n: number, each: number): gsap.StaggerVars {
  return n * each > ESCALONA_MAX ? { amount: ESCALONA_MAX } : { each }
}

/** o gatilho já ficou para trás ao ser criado (rolagem restaurada, âncora, peça no pé da página) */
export function jaPassou(st: { progress: number; start: number; scroll(): number }): boolean {
  return st.progress > 0 || st.scroll() >= st.start
}

// ---------------------------------------------------------------------------------------------------------------
// As seis entradas
//   h        títulos: cada letra nasce quase de perfil (rotationY 80°), 40% abaixo, e vira de frente subindo
//   italico  a frase em itálico: cada letra nasce deitada (rotationX 80°, presa pelo pé) um pouco à direita
//   p        parágrafos: cada linha sobe de dentro da própria máscara (overflow:hidden)
//   bloco    botões, listas, cartões: sobem um pouco e acendem
//   fio      fios verticais: crescem de cima para baixo (scaleY)
//   foto     fotos: a moldura fica parada (e corta); a imagem de dentro chega pela diagonal desinflando
// Títulos e itálicos com mais de LETRAS_MAX letras entram por palavra.
// Marcação: a peça ganha `data-entrou` quando começa a entrar (ou aparece seca). O CSS global esconde as peças sem
// `data-entrou` antes da primeira pintura (só com JS e sem movimento reduzido), para não piscar na hidratação.
// ---------------------------------------------------------------------------------------------------------------

const CLASSES = { charsClass: 'rv-letra', wordsClass: 'rv-palavra', linesClass: 'rv-linha', tag: 'span', aria: 'auto' as const }

type Alvo = HTMLElement | SVGElement
const PROPS_LIMPAS = 'opacity,visibility,transform,transformOrigin'
/** a moldura da foto não cortava: o overflow foi posto por nós e sai no fim */
const CORTE_POSTO = 'data-entrada-corta'
/** a peça está nas mãos do JS (ver globals.css: a revelação de reserva só vale sem este atributo) */
export const SOB_JS = 'data-entrada-js'

const FIM_TEXTO: Record<'h' | 'italico' | 'p', gsap.TweenVars> = {
  h: { opacity: 1, yPercent: 0, rotationY: 0 },
  italico: { opacity: 1, rotationX: 0, x: 0 },
  p: { yPercent: 0 },
}

/** o que cada entrada anima: os pedaços (letras/palavras/linhas) ou a própria peça */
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
      return { opacity: 0 }
  }
}
/** a imagem de dentro da foto: deslocada na diagonal e ampliada o bastante para cobrir a moldura o tempo todo */
const FOTO_DENTRO = { xPercent: 14, yPercent: 10, scale: 1.35 }

const temTexto = (el: Element) => Boolean(el.textContent?.trim())
const letras = (el: Element) => (el.textContent ?? '').replace(/\s+/g, '').length
const marcaEntrou = (el: Element) => el.setAttribute('data-entrou', '')

function garanteCorte(el: Alvo) {
  if (el.hasAttribute(CORTE_POSTO)) return
  const cs = getComputedStyle(el)
  const corta = (v: string) => v === 'hidden' || v === 'clip'
  if (corta(cs.overflowX) && corta(cs.overflowY)) return
  if (process.env.NODE_ENV !== 'production') {
    console.warn('[entradas] data-entrada="foto" pede uma moldura que corta (overflow: hidden/clip); posto durante a entrada.', el)
  }
  el.setAttribute(CORTE_POSTO, '')
  el.style.overflow = 'hidden'
}
function tiraCorte(el: Alvo) {
  if (!el.hasAttribute(CORTE_POSTO)) return
  el.removeAttribute(CORTE_POSTO)
  el.style.removeProperty('overflow')
}

const cssEsconde = (el: Element) =>
  typeof document !== 'undefined' &&
  document.documentElement.hasAttribute('data-js') &&
  el.hasAttribute('data-entrada') &&
  !el.hasAttribute('data-entrou')

/**
 * Estado de espera, antes do marco: a peça fica invisível (só opacity, sem dividir nada; o texto segue na árvore de
 * acessibilidade). O fio nasce encolhido; a foto nasce com a imagem de dentro na diagonal, dentro da moldura.
 */
export function estadoInicial(el: Element, tipo: Entrada): void {
  registraMovimento()
  const alvo = el as Alvo
  // o JS assumiu a peça: o CSS desliga a revelação de reserva (animation: none), para ela não brigar com a entrada
  alvo.setAttribute(SOB_JS, '')
  // Peça que o CSS já esconde (globals.css: html[data-js] [data-entrada]:not([data-entrou]) { opacity: 0 }): nada
  // de gsap.set na montagem. Cada entrada parte do seu próprio início (fromTo), e a moldura da foto ganha o corte
  // no momento de entrar. Só a peça fora dessa regra (o rodapé, com data-r; uma peça que já entrou e vai entrar de
  // novo, como a troca do slider e das abas) recebe o estado inicial em linha.
  if (cssEsconde(alvo)) return
  if (tipo === 'fio') gsap.set(alvo, inicioDe('fio'))
  else if (tipo === 'foto') {
    garanteCorte(alvo)
    gsap.set(alvo, inicioDe('foto'))
    if (alvo.firstElementChild) gsap.set(alvo.firstElementChild, FOTO_DENTRO)
    else if (process.env.NODE_ENV !== 'production') console.warn('[entradas] data-entrada="foto" sem imagem dentro', el)
  } else gsap.set(alvo, { opacity: 0 })
}

/** mostra a peça já no estado final, sem movimento (reduced motion, rede de segurança, peça já ultrapassada) */
export function mostraSeco(el: Element): void {
  marcaEntrou(el)
  gsap.set(el, { clearProps: PROPS_LIMPAS })
  if (el.firstElementChild && (el as HTMLElement).dataset?.entrada === 'foto') {
    gsap.set(el.firstElementChild, { clearProps: 'transform' })
  }
  tiraCorte(el as Alvo)
}

// Entradas em andamento com o texto dividido: um resize no meio as encerra (as linhas antigas não valem mais).
// O listener só existe enquanto houver alguma; some quando a última termina (e não sobra nada num HMR).
const divididas = new Map<gsap.core.Timeline, SplitText>()
let larguraVista = 0
let esperaResize = 0
function aoRedimensionar() {
  window.clearTimeout(esperaResize)
  esperaResize = window.setTimeout(() => {
    if (window.innerWidth === larguraVista) return // a barra do celular não conta
    larguraVista = window.innerWidth
    // progress(1) dispara o onComplete, que reverte a divisão: o texto volta a ser corrido, na quebra nova
    for (const tl of [...divididas.keys()]) tl.progress(1)
  }, 120)
}
function guardaDividida(tl: gsap.core.Timeline, sp: SplitText) {
  if (!divididas.size) {
    larguraVista = window.innerWidth
    window.addEventListener('resize', aoRedimensionar)
  }
  divididas.set(tl, sp)
}
function soltaDividida(tl: gsap.core.Timeline) {
  if (!divididas.delete(tl) || divididas.size) return
  window.removeEventListener('resize', aoRedimensionar)
  window.clearTimeout(esperaResize)
}

/** quantas entradas de texto estão divididas agora (para os testes e o diagnóstico) */
export const divididasAgora = () => divididas.size

/**
 * Anima a entrada de uma peça (uma vez). Divide o texto agora (no marco), anima e, no fim, reverte a divisão e
 * limpa os estilos: o DOM volta a ser o do servidor. Sob movimento reduzido, mostra seco e devolve uma linha vazia.
 * Quem chama à mão deve esperar `document.fonts.ready` antes (o useEntradas já espera): dividir com a fonte reserva
 * dá linhas erradas. Não sobrescreva o onComplete da linha devolvida (é ele que reverte); encadeie com `tl.add`.
 */
export function entra(el: Element, tipoPedido: Entrada, opts: { atraso?: number } = {}): gsap.core.Timeline {
  registraMovimento()
  const tipo = entradaNaTela(tipoPedido)
  const atraso = opts.atraso ?? ATRASO
  const tl = gsap.timeline({ delay: atraso })
  const alvo = el as Alvo
  if (movimentoReduzido()) {
    mostraSeco(alvo)
    return tl
  }
  marcaEntrou(alvo)

  if (tipo === 'h' || tipo === 'italico' || tipo === 'p') {
    if (!temTexto(alvo)) {
      mostraSeco(alvo)
      return tl
    }
    const porPalavra = tipo !== 'p' && letras(alvo) > LETRAS_MAX
    const corte: SplitText.Vars =
      tipo === 'p' ? { type: 'lines', mask: 'lines' } : porPalavra ? { type: 'words' } : { type: 'words,chars', smartWrap: true }
    const sp = SplitText.create(alvo, { ...corte, ...CLASSES })
    const pedacos = tipo === 'p' ? sp.lines : porPalavra ? sp.words : sp.chars
    guardaDividida(tl, sp)
    let feito = false
    const fim = () => {
      if (feito) return
      feito = true
      soltaDividida(tl)
      sp.revert()
      mostraSeco(alvo)
    }
    gsap.set(alvo, { opacity: 1 })
    const passo = tipo === 'p' ? ESCALONA : ESCALONA * 0.55
    tl.fromTo(pedacos, inicioDe(tipo), {
      ...FIM_TEXTO[tipo],
      duration: DUR.longa,
      stagger: escalonamento(pedacos.length, passo),
      ease: CURVAS.out,
    })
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
    // a moldura não se move (nada vaza para o lado no celular): só acende; a imagem de dentro faz a diagonal
    garanteCorte(alvo)
    const dentro = alvo.firstElementChild
    tl.fromTo(alvo, inicioDe('foto'), { opacity: 1, duration: DUR.media, ease: CURVAS.out, clearProps: 'opacity' })
    if (dentro) {
      tl.fromTo(dentro, FOTO_DENTRO, { xPercent: 0, yPercent: 0, scale: 1, duration: DUR.longa, ease: CURVAS.io, clearProps: 'transform' }, 0)
    }
    tl.eventCallback('onComplete', () => tiraCorte(alvo))
    tl.eventCallback('onInterrupt', () => mostraSeco(alvo))
  }
  return tl
}

/** as entradas agendadas e as linhas em andamento de uma cena (para matar tudo na desmontagem) */
export type Agenda = { linhas: Set<gsap.core.Timeline>; esperas: Set<gsap.core.Tween> }
export const novaAgenda = (): Agenda => ({ linhas: new Set(), esperas: new Set() })

/**
 * Agenda a entrada de uma peça para daqui a `atraso` s. A divisão do texto (SplitText) acontece no momento de cada
 * peça, e não a de todas no quadro do marco: o custo se espalha pelos quadros do escalonamento. O tempo visual é o
 * mesmo de `entra(el, tipo, { atraso })`. A linha nasce dentro de `ctx` (desfeita no revert) e fica em `agenda`.
 */
export function agendaEntrada(el: Element, tipo: Entrada, atraso: number, ctx: gsap.Context, agenda: Agenda): void {
  const espera = gsap.delayedCall(atraso, () => {
    agenda.esperas.delete(espera)
    ctx.add(() => {
      const tl = entra(el, tipo, { atraso: 0 })
      agenda.linhas.add(tl)
      tl.then(() => agenda.linhas.delete(tl))
    })
  })
  agenda.esperas.add(espera)
}

/** esperas canceladas e linhas mortas (o onInterrupt das entradas de texto reverte a divisão) */
export function encerraAgenda(agenda: Agenda): void {
  agenda.esperas.forEach((espera) => espera.kill())
  agenda.esperas.clear()
  agenda.linhas.forEach((tl) => tl.kill())
  agenda.linhas.clear()
}
