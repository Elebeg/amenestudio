// O palco da rua (estado `rua` do explorador): passeio, hover e card. Porta do explorador do Arbo (index.js,
// fachada.js, zoom.js) para as imagens da Vizinhança.
//
// Camadas, de baixo para cima: a <img> da vista geral (LCP, object-fit: cover), as frentes (um bloco do tamanho
// natural da imagem com um quadro {x, y, s}, criado sob demanda), o canvas da pintura (só durante as transições), o
// canvas da luz (hover), o véu, o desenho (contorno e fio) e a interface (card, título, régua).
//
// Caminhar de A para B é uma transição com tempo fixo e a página travada (html.travado + Lenis parado; entradas
// durante ela são descartadas pela máquina do passeio). Ela é pintada no canvas quadro a quadro, como o zoom.js do
// Arbo (um bloco com will-change: transform ampliado por scale() fica borrado): a vista geral faz o pan/zoom e cada
// frente é pintada alinhada a ela (alinhaGeral / frenteNaGeral), por baixo; o dissolve é a vista geral ficando
// transparente sobre a frente, com a construção no mesmo lugar da tela. Nada corta.
import { gsap } from 'gsap'
import type { GeralRua, ItemRua } from './itens'
import {
  alinhaGeral,
  clamp,
  cobre,
  frenteNaGeral,
  interpola,
  naImagem,
  naTela,
  quadroFrente,
  rapido,
  retNaTela,
  type Margens,
  type Quadro,
  type Ret,
} from './palco'
import {
  acaoNoAlvo,
  destinoDaRolagem,
  eventoDaPosicao,
  PORTAO_ABERTO,
  PORTAO_QUIETO,
  rodaNoPortao,
  passeioReducer,
  posicao,
  type PasseioEstado,
  type PasseioEvento,
} from './passeio'
import { carregaMapaBin, frenteParaGeral, idEm, type MapaIds } from './hover'

export type LenisMin = {
  stop(): void
  start(): void
  scrollTo(
    alvo: number,
    opcoes?: {
      immediate?: boolean
      force?: boolean
      lock?: boolean
      duration?: number
      easing?: (t: number) => number
      onComplete?: () => void
    },
  ): void
}

export type MotorRefs = {
  raiz: HTMLElement
  palco: HTMLElement
  geral: HTMLImageElement
  frentes: HTMLElement
  pintura: HTMLCanvasElement
  luz: HTMLCanvasElement
  contorno: SVGPathElement
  fio: SVGGElement
  fioLinha: SVGPathElement
  fioPonto: SVGCircleElement
  alvo: HTMLButtonElement
  cards: HTMLElement[]
  /** título e dica: somem quando a câmera sai da vista geral */
  textos: HTMLElement[]
}

export type MotorVisivel = PasseioEstado & { realce: number | null }

export type MotorOpcoes = {
  itens: ItemRua[]
  geral: GeralRua
  reduzido: boolean
  lenis: () => LenisMin | undefined
  aoMudar: (v: MotorVisivel) => void
  aoEntrar: (indice: number) => void
}

const NOITE = '#0f1620'
const MOVEL = '(max-width: 760px)'
const DURACAO_PAN = 1.35 // s
const TETO_PASSO = 1.6 // no meio de um passo entre duas construções, a escala máxima, em múltiplos da vista geral parada
const BORDA_GERAL = 96 // px (da imagem de 2560) da borda esfumada da vista geral na pintura
const ESPERA_FRENTE = 900 // ms: sem a frente até lá, o passeio para no recorte da vista geral (Review Focus 5)
const ESCALA_MOVENDO = 0.66 // fração da resolução do canvas no meio de um movimento (medeCanvas)
const TECLAS_DE_ROLAGEM = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'])

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** no tempo livre do navegador (ou logo, sem requestIdleCallback) */
const ocioso = (f: () => void, teto = 2000) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: teto }) : window.setTimeout(f, 200)

export function criaMotor(refs: MotorRefs, op: MotorOpcoes) {
  const { raiz, palco, geral: geralImg, pintura, luz } = refs
  const { itens, geral } = op
  const N = itens.length
  const html = document.documentElement
  const mqMovel = matchMedia(MOVEL)
  const movel = () => mqMovel.matches
  const GW = geral.width
  const GH = geral.height

  let estado: PasseioEstado = { foco: null, animando: false }
  let realce: number | null = null // construção acesa (hover/foco do teclado)
  let cardDe: number | null = null
  let W = palco.clientWidth
  let H = palco.clientHeight
  let vivo = true
  // todos os listeners saem juntos no destroi()
  const ctl = new AbortController()
  const sinal = { signal: ctl.signal }
  // a transição que está rodando (o destroi() a mata)
  let tlAtual: gsap.core.Timeline | null = null

  /** no tempo livre e com a rua parada (nunca no meio de uma caminhada ou de uma transição do explorador) */
  const quandoParado = (f: () => void) =>
    ocioso(() => {
      if (!vivo) return
      if (estado.animando || travado || aberto) window.setTimeout(() => quandoParado(f), 400)
      else f()
    })

  const notifica = () => {
    // o cursor de espera (rua.module.css) responde já, sem esperar o React aplicar o estado
    raiz.dataset.animando = estado.animando ? 'true' : 'false'
    op.aoMudar({ ...estado, realce })
  }

  // ---------- resolução e formato ----------
  const dpr = () => Math.min(devicePixelRatio || 1, 2)
  // 2560 quando a tela tem pixels para isso; 1280 no resto (a 1280 é a variante nítida, a 2560 é ampliada)
  // no celular sempre 1280 (memória e banda; a 2560 é ampliada da mesma fonte)
  const usa2560 = () => !movel() && Math.max(W / 2560, H / 1440) * dpr() > 0.62
  // a <picture> da vista geral já testou o AVIF: se ela o escolheu, as frentes também vão em AVIF
  const avif = () => /\.avif(\?|$)/.test(geralImg.currentSrc)
  const urlFrente = (f: NonNullable<ItemRua['frente']>) =>
    avif() ? (usa2560() ? f.src : f.src1280) : usa2560() ? f.srcWebp : f.src1280Webp

  // ---------- margens e quadros ----------
  const margens = (): Margens => {
    const cab = parseFloat(getComputedStyle(html).getPropertyValue('--header-h')) * 16 || 72
    return movel() ? { topo: cab + 40, base: 150, lado: 16 } : { topo: cab + 20, base: 120, lado: 48 }
  }
  const vp = () => ({ w: W, h: H })
  /** a vista geral parada: o mesmo quadro que o CSS dá à <img> (object-fit: cover, 50% 50%) */
  const t0 = () => cobre(GW, GH, vp(), 0.5, 0.5)
  const tFrente = (i: number) => {
    const f = itens[i].frente!
    return quadroFrente(f.ret, f.width, f.height, vp(), margens())
  }
  /** sem a frente: a construção no recorte da vista geral */
  const tParada = (i: number) => quadroFrente(itens[i].vistaGeral, GW, GH, vp(), margens())
  const tGeral = (i: number) => (usada[i] ? alinhaGeral(itens[i].vistaGeral, itens[i].frente!.ret, tFrente(i)) : tParada(i))
  /** onde a construção i está na tela, no repouso */
  const retTela = (i: number): Ret => (usada[i] ? retNaTela(tFrente(i), itens[i].frente!.ret) : retNaTela(tParada(i), itens[i].vistaGeral))

  // ---------- frentes, sob demanda ----------
  const frenteImg: (HTMLImageElement | null)[] = itens.map(() => null)
  const frenteBloco: (HTMLDivElement | null)[] = itens.map(() => null)
  const frenteP: (Promise<boolean> | undefined)[] = []
  // carregada (frenteOk) não é o mesmo que na tela (usada): a geometria do palco segue o que está na tela, e a
  // frente que chega depois da espera entra por dissolve no repouso (chegouTarde)
  const frenteOk: boolean[] = itens.map(() => false)
  const usada: boolean[] = itens.map(() => false)
  const frenteSuave: (HTMLCanvasElement | null)[] = itens.map(() => null)
  const mascaraLuz: (HTMLCanvasElement | null)[] = itens.map(() => null)

  function carregaFrente(i: number): Promise<boolean> {
    const f = itens[i]?.frente
    if (!f) return Promise.resolve(false)
    if (frenteP[i]) return frenteP[i]
    const img = new Image()
    img.alt = `Fachada: ${itens[i].rotulo}`
    img.decoding = 'async'
    img.src = urlFrente(f)
    frenteP[i] = img
      .decode()
      .then(() => {
        if (!vivo) return false
        const bloco = document.createElement('div')
        bloco.style.cssText = `position:absolute;left:0;top:0;width:${f.width}px;height:${f.height}px;transform-origin:0 0;opacity:0;visibility:hidden`
        img.style.cssText = 'display:block;width:100%;height:100%;max-width:none'
        bloco.append(img)
        refs.frentes.append(bloco)
        frenteImg[i] = img
        frenteBloco[i] = bloco
        frenteOk[i] = true
        queueMicrotask(() => chegouTarde(i))
        // a versão esfumada (pintada por baixo da vista geral na caminhada) já fica pronta, fora do primeiro passo
        quandoParado(() => suaveDe(i))
        return true
      })
      .catch(() => {
        frenteP[i] = Promise.resolve(false) // imagem ausente: o passeio para no recorte da vista geral
        return false
      })
    return frenteP[i]
  }
  const esperaFrente = (i: number, ms: number) => Promise.race([carregaFrente(i), espera(ms).then(() => false)])

  /** a frente chegou com a construção já em foco, parada no recorte da vista geral: dissolve no lugar */
  function chegouTarde(i: number) {
    if (!vivo || estado.foco !== i || estado.animando || usada[i] || !frenteOk[i]) return
    usada[i] = true
    poeFrente(i, 1)
    const comCard = cardDe !== null
    const r = realce
    if (r !== null) acende(null, true)
    gsap.to(pintura, {
      opacity: 0,
      duration: 0.45,
      ease: 'power1.inOut',
      onComplete: () => {
        if (!vivo || estado.animando || estado.foco !== i) return
        repouso(i)
        if (r !== null) acende(r, comCard, true)
      },
    })
  }

  /** a frente com as bordas esfumadas (pré-assada uma vez): por baixo da vista geral, sem emenda dura no céu */
  function suaveDe(i: number): HTMLCanvasElement | null {
    if (frenteSuave[i]) return frenteSuave[i]
    const img = frenteImg[i]
    if (!img) return null
    // em meia resolução: ela só aparece misturada sob a vista geral, no meio da caminhada (e custa um quarto)
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth / 2)
    c.height = Math.round(img.naturalHeight / 2)
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, 0, 0, c.width, c.height)
    const b = (BORDA_GERAL / 2560) * c.width
    esfuma(g, c.width, c.height, b, b)
    frenteSuave[i] = c
    return c
  }

  function poeFrente(i: number, opacidade: number) {
    const b = frenteBloco[i]
    if (!b) return
    const t = tFrente(i)
    b.style.transform = `translate(${t.x}px, ${t.y}px) scale(${t.s})`
    b.style.opacity = String(opacidade)
    b.style.visibility = opacidade > 0 ? 'visible' : 'hidden'
  }

  // ---------- pintura (só nas transições, e no repouso sem a frente) ----------
  const ctx = pintura.getContext('2d', { alpha: false })!
  /**
   * `movendo`: no meio de um movimento (caminhada, zoom) o canvas pinta com menos pixels (o CSS o estica até a tela):
   * a imagem anda rápido demais para a diferença aparecer, e cada quadro custa bem menos. Parado, a resolução cheia.
   */
  function medeCanvas(c: HTMLCanvasElement, movendo = false) {
    const d = dpr() * (movendo ? ESCALA_MOVENDO : 1)
    const w = Math.round(W * d)
    const h = Math.round(H * d)
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    return d
  }

  /** apaga as bordas do que já está no canvas com rampas de alfa (gradientes; sem `filter`, que o Safari não tem) */
  function esfuma(g: CanvasRenderingContext2D, w: number, h: number, bx: number, by: number) {
    g.globalCompositeOperation = 'destination-in'
    const rampa = (gr: CanvasGradient, f: number) => {
      gr.addColorStop(0, 'rgba(0,0,0,0)')
      gr.addColorStop(f, 'rgba(0,0,0,1)')
      gr.addColorStop(1 - f, 'rgba(0,0,0,1)')
      gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, w, h)
    }
    if (bx > 0) rampa(g.createLinearGradient(0, 0, w, 0), Math.min(0.49, bx / w))
    if (by > 0) rampa(g.createLinearGradient(0, 0, 0, h), Math.min(0.49, by / h))
    g.globalCompositeOperation = 'source-over'
  }

  // a vista geral com as bordas laterais esfumadas: num enquadramento que a desloca (construção na ponta da rua),
  // a frente pintada por baixo aparece sem emenda dura
  let geralSuave: HTMLCanvasElement | null = null
  function preparaGeralSuave() {
    if (geralSuave || !geralImg.naturalWidth) return
    const w = geralImg.naturalWidth
    const h = geralImg.naturalHeight
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')!
    g.drawImage(geralImg, 0, 0, w, h)
    esfuma(g, w, h, (BORDA_GERAL / GW) * w, 0)
    geralSuave = c
  }

  type Quadro2 = { g: Quadro; aG: number; camadas: { i: number; a: number }[] }
  function pinta(q: Quadro2, movendo = false) {
    const d = medeCanvas(pintura, movendo)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.fillStyle = NOITE
    ctx.fillRect(0, 0, pintura.width, pintura.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    for (const { i, a } of q.camadas) {
      const img = frenteImg[i]
      if (a <= 0 || !img || !usada[i]) continue
      const f = itens[i].frente!
      const t = frenteNaGeral(itens[i].vistaGeral, f.ret, q.g)
      ctx.setTransform(d * t.s, 0, 0, d * t.s, d * t.x, d * t.y)
      // sob a vista geral, a versão esfumada (sem emenda); sozinha na tela, a frente inteira (igual à do DOM)
      const suave = q.aG > 0 ? suaveDe(i) : null
      if (suave) {
        ctx.globalAlpha = a
        ctx.drawImage(suave, 0, 0, f.width, f.height)
      }
      const inteira = suave ? a * (1 - q.aG) : a
      if (inteira > 0) {
        ctx.globalAlpha = inteira
        ctx.drawImage(img, 0, 0, f.width, f.height)
      }
    }
    if (q.aG > 0) {
      ctx.globalAlpha = q.aG
      ctx.setTransform(d * q.g.s, 0, 0, d * q.g.s, d * q.g.x, d * q.g.y)
      ctx.drawImage(geralSuave ?? geralImg, 0, 0, GW, GH)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
  }
  const mostraPintura = (sim: boolean) => {
    gsap.killTweensOf(pintura)
    pintura.style.visibility = sim ? 'visible' : 'hidden'
    pintura.style.opacity = '1'
  }

  // ---------- trava ----------
  let travado = false
  const bloqueia = (e: Event) => {
    // o que rola por dentro do explorador (o card no celular, as abas da galeria) continua rolando
    if (e.target instanceof Element && e.target.closest('[data-rola]')) return
    if (e.cancelable) e.preventDefault()
  }
  const bloqueiaTecla = (e: KeyboardEvent) => {
    // espaço num botão é clique, não rolagem
    if (e.target instanceof Element && e.target.closest('button, a, [data-rola]')) return
    if (TECLAS_DE_ROLAGEM.has(e.key) && !campo(e.target)) e.preventDefault()
  }
  function trava(sim: boolean) {
    if (sim === travado) return
    travado = sim
    if (sim) soltaViagem()
    html.classList.toggle('travado', sim)
    const l = op.reduzido ? undefined : op.lenis()
    if (sim) {
      l?.stop()
      // a roda é barrada pelo portão (filtraRoda), que segue fechado depois da trava até a inércia acabar
      portao = { ...portao, fechado: true }
      addEventListener('touchmove', bloqueia, { passive: false, signal: ctl.signal })
      addEventListener('keydown', bloqueiaTecla, { capture: true, signal: ctl.signal })
    } else {
      removeEventListener('touchmove', bloqueia)
      removeEventListener('keydown', bloqueiaTecla, true)
      l?.start()
    }
  }

  // Portão da roda: a inércia de um trackpad continua mandando eventos depois da transição; um único gesto não
  // pode andar duas construções. Depois de destravar, a roda segue barrada até ficar quieta ou começar um gesto
  // novo (passeio.ts: rodaNoPortao).
  let portao = PORTAO_ABERTO
  function filtraRoda(e: WheelEvent) {
    portao = rodaNoPortao(portao, e.timeStamp, e.deltaY, travado)
    // com o explorador aberto, a roda sobre o card rola o card (e só ele, enquanto houver o que rolar)
    if (aberto && rolaPorDentro(e.target, e.deltaY)) {
      e.stopPropagation()
      return
    }
    if (travado || portao.fechado) {
      if (e.cancelable) e.preventDefault()
      e.stopPropagation() // na captura da janela: o Lenis nem vê o evento
    }
  }

  // ---------- rolagem: a seção fica presa (sticky) e cada passo da rolagem é uma construção ----------
  function leitura() {
    const r = raiz.getBoundingClientRect()
    const curso = Math.max(1, r.height - H)
    return { prog: clamp(-r.top / curso, 0, 1), fora: -r.top > curso + 2, topo: scrollY + r.top, curso, r }
  }

  function rolaPara(y: number) {
    const l = op.reduzido ? undefined : op.lenis()
    if (l) l.scrollTo(y, { immediate: true, force: true })
    else scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
  }

  /** depois de cada passo, a rolagem assenta na posição dele: o que se rolou durante a transição é descartado */
  function sincroniza() {
    const l = leitura()
    if (-l.r.top > l.curso + H) return // a rua já saiu da tela: não puxa a página de volta
    const y = Math.round(l.topo + (posicao(estado.foco) / N) * l.curso)
    if (Math.abs(scrollY - y) > 1) rolaPara(y)
  }

  function cabecalho() {
    const r = raiz.getBoundingClientRect()
    html.toggleAttribute('data-sobre-rua', r.top <= 1 && r.bottom > 80)
  }

  function aoRolar() {
    cabecalho()
    // "Ver na rua" (levaPara): a página sobe até a construção já posta no palco; nada anda no caminho
    if (levando) return
    // explorador aberto: a página fica onde estava (a barra de rolagem do desktop não tira o palco do lugar)
    if (aberto) {
      if (Math.abs(scrollY - yAberto) > 1) scrollTo({ top: yAberto, behavior: 'instant' as ScrollBehavior })
      return
    }
    // a roda quieta há mais que o portão (rolagem por teclado ou barra) não espera um evento de roda para reabrir
    if (estado.animando || travado || (portao.fechado && performance.now() - portao.ultimo < PORTAO_QUIETO)) return
    const l = leitura()
    const alvo = l.prog * N
    const atual = posicao(estado.foco)
    if (l.fora) {
      // pulou a rua inteira (âncora da nav, rolagem restaurada): o estado acompanha sem animar
      const p = Math.round(alvo)
      if (p !== atual) salta(p === 0 ? null : p - 1)
      return
    }
    const d = destinoDaRolagem(atual, alvo, N)
    if (d !== null) despacha(eventoDaPosicao(d))
  }

  // ---------- passeio ----------
  function despacha(ev: PasseioEvento) {
    if (!vivo || aberto || levando) return
    const antes = estado
    const depois = passeioReducer(antes, ev, N)
    if (depois === antes) return
    estado = depois
    notifica()
    if (depois.animando && !antes.animando) void anda(antes.foco, depois.foco)
  }

  async function anda(de: number | null, para: number | null) {
    trava(true)
    acende(null, true)
    refs.alvo.hidden = true
    try {
      if (para !== null) await esperaFrente(para, ESPERA_FRENTE)
      if (!vivo) return
      // daqui em diante a geometria segue o que vai para a tela
      if (para !== null) usada[para] = frenteOk[para]
      if (op.reduzido) await dissolveSo(de, para)
      else await caminha(de, para)
      if (!vivo) return
      repouso(para)
    } finally {
      if (vivo) fimDoPasso(para)
    }
  }

  function fimDoPasso(para: number | null) {
    pularPasso = false
    estado = passeioReducer(estado, { tipo: 'fim-animacao' }, N)
    posicionaAlvo()
    sincroniza()
    trava(false)
    notifica()
    const p = esperaPasso
    esperaPasso = null
    p?.()
    if (para !== null) {
      // a frente pode ter chegado depois da espera, durante o passo
      chegouTarde(para)
      carregaFrente(para + 1)
      carregaFrente(para - 1)
    }
  }

  let pintando: (() => void) | null = null
  function pintaNoRelogio(f: (() => void) | null) {
    if (pintando) gsap.ticker.remove(pintando)
    pintando = f
    if (f) gsap.ticker.add(f)
  }

  /** a caminhada: pan/zoom da vista geral pintado no canvas, com as frentes alinhadas a ela por baixo */
  async function caminha(de: number | null, para: number | null) {
    preparaGeralSuave()
    const comFrenteDe = de !== null && usada[de]
    const comFrentePara = para !== null && usada[para]
    const e = { u: 0, aG: comFrenteDe ? 0 : 1, aDe: 1, aPara: 0 }
    // os quadros saem da tela de agora a cada tick: redimensionar no meio do passo não desalinha nada
    const quadro = () => {
      const gA = de === null ? t0() : tGeral(de)
      const gB = para === null ? t0() : tGeral(para)
      // entre duas construções, a câmera recua até a escala "da calçada" (as vizinhas aparecem, a vista geral nítida)
      const teto = de !== null && para !== null ? t0().s * TETO_PASSO : Infinity
      const camadas = []
      if (para !== null) camadas.push({ i: para, a: e.aPara })
      if (de !== null) camadas.push({ i: de, a: e.aDe })
      pinta({ g: interpola(gA, gB, e.u, vp(), teto), aG: e.aG, camadas }, rapido(e.u))
    }
    // a pilha de camadas passa para o canvas no mesmo quadro: sem salto
    quadro()
    mostraPintura(true)
    for (let i = 0; i < N; i++) poeFrente(i, 0)
    pintaNoRelogio(quadro)

    const D = DURACAO_PAN
    const tl = (tlAtual = gsap.timeline())
    tl.to(e, { u: 1, duration: D, ease: 'power2.inOut' }, 0)
    // a frente de partida dissolve na vista geral enquanto a câmera recua (as duas alinhadas, no mesmo lugar)
    if (comFrenteDe) tl.to(e, { aG: 1, duration: 0.5, ease: 'power1.inOut' }, 0.04)
    if (de !== null) tl.to(e, { aDe: 0, duration: D * 0.25, ease: 'none' }, D * 0.4)
    if (comFrentePara) {
      tl.to(e, { aPara: 1, duration: D * 0.25, ease: 'none' }, D * 0.35)
      // e a vista geral dissolve na frente de chegada enquanto a câmera desacelera
      tl.to(e, { aG: 0, duration: 0.55, ease: 'power1.inOut' }, D * 0.62)
    }
    if (de === null) tl.to(refs.textos, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 0)
    if (para === null) tl.to(refs.textos, { opacity: 1, duration: 0.5, ease: 'power2.out' }, D * 0.7)
    if (pularPasso) tl.progress(1)
    try {
      await tl.then()
    } finally {
      pintaNoRelogio(null)
      tlAtual = null
    }
    if (vivo) quadro() // o último quadro, exato
  }

  /** movimento reduzido: só fades, no lugar (sem pan) */
  async function dissolveSo(de: number | null, para: number | null) {
    const tl = (tlAtual = gsap.timeline())
    const dur = 0.45
    if (para !== null) {
      if (usada[para]) {
        poeFrente(para, 0)
        tl.to(frenteBloco[para], { opacity: 1, duration: dur, ease: 'power1.inOut' }, 0)
      } else {
        pinta({ g: tParada(para), aG: 1, camadas: [] })
        mostraPintura(true)
        tl.fromTo(pintura, { opacity: 0 }, { opacity: 1, duration: dur, ease: 'power1.inOut' }, 0)
      }
    }
    if (de !== null) {
      if (usada[de]) tl.to(frenteBloco[de], { opacity: 0, duration: dur, ease: 'power1.inOut' }, 0)
      else if (para === null || usada[para]) tl.to(pintura, { opacity: 0, duration: dur, ease: 'power1.inOut' }, 0)
    }
    tl.to(refs.textos, { opacity: para === null ? 1 : 0, duration: dur }, 0)
    if (pularPasso) tl.progress(1)
    await tl.then()
    tlAtual = null
  }

  /** o palco parado na construção (ou na vista geral): camadas de DOM, canvas escondido */
  function repouso(foco: number | null) {
    for (let i = 0; i < N; i++) poeFrente(i, i === foco && usada[i] ? 1 : 0)
    if (foco !== null && !usada[foco]) {
      pinta({ g: tParada(foco), aG: 1, camadas: [] })
      mostraPintura(true)
    } else mostraPintura(false)
    gsap.set(refs.textos, { opacity: foco === null ? 1 : 0 })
    posicionaAlvo()
  }

  /** o estado acompanha a rolagem sem animar (a rua está fora da tela) */
  function salta(foco: number | null) {
    estado = { foco, animando: false }
    acende(null, true)
    if (foco !== null) usada[foco] = frenteOk[foco]
    repouso(foco)
    notifica()
    if (foco !== null) carregaFrente(foco) // se chegar agora, chegouTarde() a dissolve no lugar
  }

  // ---------- o alvo do teclado: um botão sobre a construção em foco ----------
  function posicionaAlvo() {
    const f = estado.foco
    if (f === null || estado.animando) {
      refs.alvo.hidden = true
      return
    }
    const r = retTela(f)
    const x = clamp(r.x, 0, W)
    const y = clamp(r.y, 0, H)
    refs.alvo.style.cssText = `left:${x}px;top:${y}px;width:${clamp(r.x + r.w, 0, W) - x}px;height:${clamp(r.y + r.h, 0, H) - y}px`
    refs.alvo.hidden = false
  }

  // ---------- hover: mapa de ids, luz recortada, contorno e card com fio ----------
  let mapa: MapaIds | null = null
  // o mapa (fetch, decodificação e leitura dos pixels) espera o tempo livre: fora da tarefa da carga
  const mapaP = new Promise<void>((ok) =>
    typeof requestIdleCallback === 'function' ? requestIdleCallback(() => ok(), { timeout: 1200 }) : setTimeout(ok, 300),
  )
    .then(() => (vivo ? carregaMapaBin('/rua/ids.bin') : Promise.reject(new Error('desmontado'))))
    .then((m) => {
      mapa = m
      if (vivo) raiz.dataset.hover = 'pronto'
      return m
    })
    .catch(() => null)

  function construcaoEm(clientX: number, clientY: number): number | null {
    if (!mapa || estado.animando) return null
    const r = palco.getBoundingClientRect()
    const sx = clientX - r.left
    const sy = clientY - r.top
    const k = mapa.w / GW
    // a tolerância vem em pixels da vista geral (2560) e vai para os do mapa (metade)
    const le = (gx: number, gy: number, tol: number) => idEm(mapa!.dados, mapa!.w, mapa!.h, gx * k, gy * k, Math.max(1, Math.round(tol * k)))
    const f = estado.foco
    if (f === null) {
      const [gx, gy] = naImagem(t0(), sx, sy)
      const v = le(gx, gy, 3)
      return v ? v - 1 : null
    }
    const it = itens[f]
    if (usada[f]) {
      const ret = it.frente!.ret
      const [fx, fy] = naImagem(tFrente(f), sx, sy)
      const folga = 0.02
      if (fx < ret.x - ret.w * folga || fx > ret.x + ret.w * (1 + folga) || fy < ret.y - ret.h * folga || fy > ret.y + ret.h * (1 + folga)) return null
      const [gx, gy] = frenteParaGeral(it.vistaGeral, ret, clamp(fx, ret.x, ret.x + ret.w - 1), clamp(fy, ret.y, ret.y + ret.h - 1))
      return le(gx, gy, 8) === f + 1 ? f : null
    }
    const [gx, gy] = naImagem(tParada(f), sx, sy)
    return le(gx, gy, 3) === f + 1 ? f : null
  }

  // as versões acesas, carregadas no primeiro hover
  const acesas = new Map<string, Promise<HTMLImageElement | null>>()
  function acesa(url: string) {
    let p = acesas.get(url)
    if (!p) {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      p = img.decode().then(
        () => img,
        () => null,
      )
      acesas.set(url, p)
    }
    return p
  }

  const gl = luz.getContext('2d')!

  /** máscara macia no retângulo da construção (frente.ret), pré-assada com gradientes (o Safari não tem `filter` no canvas) */
  function mascaraDe(i: number): HTMLCanvasElement {
    const pronta = mascaraLuz[i]
    if (pronta) return pronta
    const ret = itens[i].frente!.ret
    const k = 0.25 // a rampa é lisa: um quarto da resolução basta
    const w = Math.max(8, Math.round(ret.w * k))
    const h = Math.max(8, Math.round(ret.h * k))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')!
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    const m = Math.max(2, Math.min(w, h) * 0.07)
    esfuma(g, w, h, m, m)
    mascaraLuz[i] = c
    return c
  }
  let luzVez = 0
  async function pintaLuz(i: number) {
    const vez = ++luzVez
    const f = estado.foco
    const naFrente = f !== null && usada[f]
    const url = naFrente ? (usa2560() ? itens[i].frente!.acesa : itens[i].frente!.acesa1280) : usa2560() ? geral.acesa : geral.acesa1280
    const img = await acesa(url)
    if (!img || vez !== luzVez || realce !== i || estado.animando) return
    const d = medeCanvas(luz)
    gl.setTransform(1, 0, 0, 1, 0, 0)
    gl.globalCompositeOperation = 'source-over'
    gl.clearRect(0, 0, luz.width, luz.height)
    gl.imageSmoothingQuality = 'high'
    if (naFrente) {
      // a luz da frente, recortada por uma máscara de bordas macias no retângulo da construção (frente.ret):
      // as máscaras exatas existem só na vista geral; ver o relatório da R2
      const fr = itens[i].frente!
      const t = tFrente(i)
      gl.setTransform(d * t.s, 0, 0, d * t.s, d * t.x, d * t.y)
      gl.drawImage(img, 0, 0, fr.width, fr.height)
      gl.setTransform(1, 0, 0, 1, 0, 0)
      const r = retNaTela(t, fr.ret)
      // a máscara macia (gradientes pré-assados) no retângulo; fora dele, nada
      gl.globalCompositeOperation = 'destination-in'
      gl.drawImage(mascaraDe(i), r.x * d, r.y * d, r.w * d, r.h * d)
      gl.globalCompositeOperation = 'destination-out'
      gl.fillStyle = '#000'
      gl.fillRect(0, 0, luz.width, Math.max(0, r.y * d))
      gl.fillRect(0, (r.y + r.h) * d, luz.width, luz.height)
      gl.fillRect(0, 0, Math.max(0, r.x * d), luz.height)
      gl.fillRect((r.x + r.w) * d, 0, luz.width, luz.height)
      gl.globalCompositeOperation = 'source-over'
    } else {
      // a luz da vista geral, recortada pelo polígono exato da construção
      const t = f === null ? t0() : tParada(f)
      gl.save()
      gl.beginPath()
      itens[i].poligono.forEach(([x, y], k) => {
        const [px, py] = naTela(t, x, y)
        if (k) gl.lineTo(px * d, py * d)
        else gl.moveTo(px * d, py * d)
      })
      gl.closePath()
      gl.clip()
      gl.setTransform(d * t.s, 0, 0, d * t.s, d * t.x, d * t.y)
      gl.drawImage(img, 0, 0, GW, GH)
      gl.restore()
    }
    gsap.killTweensOf(luz)
    gsap.fromTo(luz, { opacity: 0 }, { opacity: itens[i].entravel ? 1 : 0.5, duration: 0.3, ease: 'power2.out' })
  }

  function caminhoContorno(i: number): string {
    const f = estado.foco
    if (f !== null && usada[f]) {
      const r = retNaTela(tFrente(i), itens[i].frente!.ret)
      const x0 = Math.round(r.x) + 0.5
      const y0 = Math.round(r.y) + 0.5
      const x1 = Math.round(r.x + r.w) - 0.5
      const y1 = Math.round(r.y + r.h) - 0.5
      return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`
    }
    const t = f === null ? t0() : tParada(f)
    return (
      itens[i].poligono
        .map(([x, y], k) => {
          const [px, py] = naTela(t, x, y)
          return `${k ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`
        })
        .join('') + 'Z'
    )
  }

  /** onde o fio toca a construção, para o card ficar ao lado dela */
  function ancora(i: number) {
    const f = estado.foco
    if (f !== null) return retTela(i)
    return retNaTela(t0(), itens[i].vistaGeral)
  }

  const pos = { ax: 0, ay: 0, left: 0, top: 0, lado: 1 }
  function alvoCard(i: number) {
    const card = refs.cards[i]
    const r = ancora(i)
    const m = margens()
    if (movel()) {
      card.style.width = `${W - 32}px`
      const ch = card.offsetHeight
      const top = H - ch - 84
      const ax = clamp(r.x + r.w / 2, 24, W - 24)
      const ay = Math.min(clamp(r.y + r.h * 0.45, m.topo, H), top - 28)
      return { ax, ay, left: 16, top, lado: 1 }
    }
    card.style.width = ''
    const cw = card.offsetWidth
    const ch = card.offsetHeight
    let ax = r.x + r.w + 4
    const ay = clamp(r.y + r.h * 0.42, m.topo + 20, H - m.base - 20)
    let left = ax + 72
    let lado = 1
    if (left + cw > W - m.lado) {
      ax = r.x - 4
      left = ax - 72 - cw
      lado = -1
    }
    if (left < m.lado) {
      // a construção ocupa quase toda a largura: o card fica dentro dela, no canto direito
      left = W - m.lado - cw
      ax = left - 40
      lado = 1
    }
    const top = clamp(ay - ch / 2, m.topo, H - ch - m.base + 20)
    return { ax: clamp(ax, 0, W), ay, left, top, lado }
  }

  function desenhaFio(i: number) {
    const card = refs.cards[i]
    gsap.set(card, { x: pos.left, y: pos.top })
    const cw = card.offsetWidth
    const ch = card.offsetHeight
    let d: string
    if (movel()) d = `M${pos.ax} ${pos.ay}V${pos.top}`
    else {
      const xs = pos.ax + 26 * pos.lado
      const xc = pos.lado > 0 ? pos.left : pos.left + cw
      const yc = clamp(pos.ay, pos.top + 18, pos.top + ch - 18)
      d = `M${pos.ax} ${pos.ay}H${xs}L${xc} ${yc}`
    }
    refs.fioLinha.setAttribute('d', d)
    refs.fioPonto.setAttribute('cx', String(pos.ax))
    refs.fioPonto.setAttribute('cy', String(pos.ay))
  }

  function mostraCard(i: number) {
    const outro = cardDe
    cardDe = i
    refs.cards.forEach((c, k) => {
      if (k !== i) gsap.set(c, { autoAlpha: 0 })
    })
    Object.assign(pos, alvoCard(i))
    desenhaFio(i)
    if (outro !== i) {
      gsap.fromTo(refs.cards[i], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power2.out' })
      gsap.fromTo(refs.fio, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
    }
  }

  function escondeCard(ja = false) {
    if (cardDe === null) return
    const c = refs.cards[cardDe]
    cardDe = null
    gsap.to([c, refs.fio], { autoAlpha: 0, duration: ja ? 0 : 0.25, ease: 'power2.out' })
  }

  function acende(i: number | null, comCard: boolean, forca = false) {
    if (!forca && i === realce && (i === null || (comCard ? cardDe === i : cardDe === null))) return
    const mudou = i !== realce || forca
    realce = i
    if (i === null) {
      luzVez++
      gsap.to(luz, { opacity: 0, duration: 0.25, ease: 'power2.out' })
      gsap.to(refs.contorno, { opacity: 0, duration: 0.2 })
      escondeCard()
      palco.style.cursor = ''
      notifica()
      return
    }
    if (mudou) {
      refs.contorno.setAttribute('d', caminhoContorno(i))
      // na frente o contorno é o retângulo da construção (mais discreto); na vista geral, o polígono exato
      refs.contorno.dataset.forma = estado.foco !== null && usada[estado.foco] ? 'ret' : 'poligono'
      gsap.fromTo(refs.contorno, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power2.out' })
      void pintaLuz(i)
    }
    if (comCard) mostraCard(i)
    else escondeCard()
    notifica()
  }

  // ---------- ponteiro ----------
  let tipoPonteiro: 'mouse' | 'toque' = 'mouse'
  let sobreCard = false
  let saida = 0
  let parado = 0
  const cancelaSaida = () => clearTimeout(saida)
  const agendaSaida = () => {
    cancelaSaida()
    saida = window.setTimeout(() => {
      const a = document.activeElement
      const focoNoCard = !!a && refs.cards.some((c) => c.contains(a))
      if (!sobreCard && a !== refs.alvo && !focoNoCard) acende(null, true)
    }, 220)
  }
  const naInterface = (el: EventTarget | null) => el instanceof Element && !!el.closest('[data-rua-ui]')

  function aoMover(e: PointerEvent) {
    if (aberto || levando || e.pointerType !== 'mouse' || estado.animando || naInterface(e.target)) return
    const i = construcaoEm(e.clientX, e.clientY)
    const f = estado.foco
    palco.style.cursor = i !== null && (f === null || itens[i].entravel) ? 'pointer' : ''
    if (i !== null) {
      cancelaSaida()
      acende(i, f !== null)
      // o mouse parou numa construção da vista geral: a frente dela já começa a chegar
      clearTimeout(parado)
      if (f === null) parado = window.setTimeout(() => carregaFrente(i), 160)
    } else if (realce !== null) agendaSaida()
  }

  // deslize lateral no toque: anda pela rua (touch-action: pan-y no palco deixa o gesto horizontal para cá)
  let inicio: { x: number; y: number; id: number } | null = null
  let deslizou = false
  function aoDescer(e: PointerEvent) {
    tipoPonteiro = e.pointerType === 'mouse' ? 'mouse' : 'toque'
    if (aberto) return
    if (e.pointerType !== 'mouse' && !naInterface(e.target)) inicio = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  function aoSubir(e: PointerEvent) {
    if (!inicio || e.pointerId !== inicio.id) return
    const dx = e.clientX - inicio.x
    const dy = e.clientY - inicio.y
    inicio = null
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
      deslizou = true
      setTimeout(() => (deslizou = false), 0)
      despacha({ tipo: dx < 0 ? 'proximo' : 'anterior' })
    }
  }
  const aoCancelar = () => (inicio = null)

  function aoClicar(e: MouseEvent) {
    if (aberto || levando || deslizou || estado.animando || naInterface(e.target)) return
    const alvo = construcaoEm(e.clientX, e.clientY)
    const a = acaoNoAlvo({ ponteiro: tipoPonteiro, alvo, foco: estado.foco, card: cardDe, entravel: (i) => itens[i].entravel })
    if (a.tipo === 'ir') despacha({ tipo: 'ir', indice: a.indice })
    else if (a.tipo === 'entrar') entrar(a.indice)
    else if (a.tipo === 'card') {
      acende(a.indice, true)
      carregaFrente(a.indice + 1)
    } else if (a.tipo === 'esconde') acende(null, true)
  }

  function entrar(i: number) {
    if (!vivo || aberto || levando || estado.animando || !itens[i]?.entravel) return // "Em breve" nunca entra
    op.aoEntrar(i)
  }

  // ---------- teclado ----------
  const campo = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
  function naTelaAgora() {
    const r = raiz.getBoundingClientRect()
    const l = leitura()
    return r.top <= 1 && -r.top <= l.curso + H * 0.4
  }
  function aoTeclar(e: KeyboardEvent) {
    if (aberto || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || campo(e.target)) return
    if (!naTelaAgora()) return
    if (e.key === 'ArrowRight') despacha({ tipo: 'proximo' })
    else if (e.key === 'ArrowLeft') despacha({ tipo: 'anterior' })
    else if (e.key === 'Escape' && estado.foco !== null) despacha({ tipo: 'geral' })
    else return
    e.preventDefault()
  }

  // ---------- redimensionar ----------
  let rz = 0
  function aoRedimensionar() {
    cancelAnimationFrame(rz)
    rz = requestAnimationFrame(() => {
      W = palco.clientWidth
      H = palco.clientHeight
      // durante o passo a pintura já recalcula os quadros a cada tick, e o fim do passo sincroniza a rolagem;
      // com o explorador aberto, quem cuida do palco é ele
      if (estado.animando || aberto) return
      repouso(estado.foco)
      // na viagem do "Ver na rua" a rolagem é dela: sincronizar agora a cancelaria (o fim da viagem sincroniza)
      if (!levando) sincroniza() // a altura da rua é em svh: a posição do passo muda com a tela
      if (realce !== null) acende(realce, cardDe !== null, true)
    })
  }

  // ---------- ligar ----------
  palco.addEventListener('pointermove', aoMover, sinal)
  palco.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && realce !== null && agendaSaida(), sinal)
  palco.addEventListener('pointerdown', aoDescer, sinal)
  palco.addEventListener('pointerup', aoSubir, sinal)
  palco.addEventListener('pointercancel', aoCancelar, sinal)
  palco.addEventListener('click', aoClicar, sinal)
  for (const c of refs.cards) {
    const entra = () => {
      sobreCard = true
      cancelaSaida()
    }
    const sai = () => {
      sobreCard = false
      agendaSaida()
    }
    c.addEventListener('pointerenter', entra, sinal)
    c.addEventListener('pointerleave', sai, sinal)
    // o foco do teclado dentro do card (o botão "Entrar no projeto") o mantém aberto
    c.addEventListener('focusin', cancelaSaida, sinal)
    c.addEventListener('focusout', agendaSaida, sinal)
  }
  const focaAlvo = () => {
    if (estado.foco !== null && !estado.animando && !levando) {
      cancelaSaida()
      acende(estado.foco, true)
    }
  }
  const clicaAlvo = (e: MouseEvent) => {
    e.stopPropagation()
    if (estado.foco !== null) entrar(estado.foco)
  }
  refs.alvo.addEventListener('focus', focaAlvo, sinal)
  refs.alvo.addEventListener('blur', agendaSaida, sinal)
  refs.alvo.addEventListener('click', clicaAlvo, sinal)
  addEventListener('wheel', filtraRoda, { capture: true, passive: false, signal: ctl.signal })
  addEventListener('keydown', aoTeclar, sinal)
  addEventListener('scroll', aoRolar, { passive: true, signal: ctl.signal })
  addEventListener('resize', aoRedimensionar, sinal)

  // estado inicial: a página pode abrir com a rolagem restaurada no meio da rua
  cabecalho()
  {
    const l = leitura()
    const p = Math.round(l.prog * N)
    if (p > 0) salta(p - 1)
    else repouso(null)
  }
  // a frente do primeiro projeto chega depois da carga inicial (não disputa o LCP)
  const ociosoId = window.setTimeout(() => {
    carregaFrente(0)
    // a vista geral esfumada da caminhada também (desenhar a imagem de 2560 num canvas é uma tarefa longa)
    quandoParado(preparaGeralSuave)
  }, 1800)

  // ---------- "Ver na rua" (R4): da lista de projetos, a página sobe e para em frente à construção ----------
  // O palco troca de construção enquanto a rua ainda está fora da tela (sem corte visível); a rolagem sobe até a
  // posição daquele passo com o passeio desligado e, ao chegar, a construção pode abrir (entrar no projeto).
  let levando = false
  let viagem = 0 // geração da viagem: um onComplete/tempo-limite de uma viagem antiga não mexe na nova
  let limiteViagem = 0
  const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) // power3.inOut

  /** encerra a viagem em curso sem chegar (o explorador abriu, a página travou) */
  function soltaViagem() {
    if (!levando) return
    levando = false
    viagem++
    clearTimeout(limiteViagem)
  }

  /** Pede a viagem até a construção i. Devolve false só se não há como ir (índice inválido ou explorador aberto). */
  function levaPara(i: number, aoChegar?: () => void): boolean {
    if (!vivo || aberto || i < 0 || i >= N) return false
    if (levando) {
      // uma viagem nova substitui a anterior (o onComplete dela é ignorado pela geração)
      soltaViagem()
    }
    if (estado.animando) {
      // no meio de um passo: a viagem sai quando ele parar (nunca um clique sem efeito)
      const antes = esperaPasso
      esperaPasso = () => {
        antes?.()
        levaPara(i, aoChegar)
      }
      return true
    }
    const l0 = leitura()
    const naTela = l0.r.bottom > 0 && l0.r.top < H
    if (estado.foco !== i) {
      if (!naTela) salta(i)
      else {
        // a rua já está na tela: caminha até a construção como no passeio e segue quando ela parar
        despacha({ tipo: 'ir', indice: i })
        if (estado.animando) {
          esperaPasso = () => levaPara(i, aoChegar)
          return true
        }
      }
    }
    const l = leitura()
    const y = Math.round(l.topo + (posicao(i) / N) * l.curso)
    const minha = ++viagem
    const chega = () => {
      if (!vivo || minha !== viagem || !levando) return
      levando = false
      clearTimeout(limiteViagem)
      cabecalho()
      sincroniza()
      posicionaAlvo()
      aoChegar?.()
    }
    levando = true
    // durante a viagem: sem alvo do teclado e sem realce (o hover não responde)
    acende(null, true)
    refs.alvo.hidden = true
    palco.style.cursor = ''
    const len = op.reduzido ? undefined : op.lenis()
    if (len && Math.abs(scrollY - y) > 1) {
      const dist = Math.abs(scrollY - y) / Math.max(1, H)
      const dur = Math.min(2.2, 1 + dist * 0.18)
      len.scrollTo(y, { duration: dur, easing: suave, lock: true, force: true, onComplete: chega })
      // o Lenis cancela a viagem sem chamar onComplete (stop, reset, outro scrollTo): o tempo-limite chega por ele
      limiteViagem = window.setTimeout(chega, dur * 1000 + 500)
    } else {
      // movimento reduzido (ou sem Lenis): sem viagem longa, a página vai direto
      scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
      requestAnimationFrame(chega)
    }
    return true
  }

  // ---------- explorador (R3): o palco cede a vez aos estados `projeto` e `galeria` ----------
  // Enquanto aberto, a página fica travada (html.travado + Lenis parado) e o passeio, o hover e o teclado da rua
  // não respondem. As transições do explorador (transicoes.ts) pintam no mesmo canvas da caminhada.
  let aberto = false
  let yAberto = 0
  let pularPasso = false

  /** o explorador fechou no meio do "Próximo projeto": a caminhada vai direto ao fim (sem cortar a página travada) */
  function terminaPasso() {
    if (!estado.animando) return
    pularPasso = true
    tlAtual?.progress(1)
  }
  let esperaPasso: (() => void) | null = null

  function rolaPorDentro(alvo: EventTarget | null, dy: number) {
    const el = alvo instanceof Element ? alvo.closest<HTMLElement>('[data-rola]') : null
    if (!el) return false
    const max = el.scrollHeight - el.clientHeight
    if (max <= 1) return false
    return dy > 0 ? el.scrollTop < max - 1 : el.scrollTop > 0
  }

  function abreExplorador() {
    if (aberto) return
    soltaViagem()
    aberto = true
    yAberto = scrollY
    clearTimeout(saida)
    clearTimeout(parado)
    acende(null, true)
    refs.alvo.hidden = true
    palco.style.cursor = ''
    trava(true)
  }

  /** devolve o palco à rua, parado na construção em foco (a frente no DOM) */
  function fechaExplorador() {
    if (!aberto) return
    aberto = false
    gsap.killTweensOf(pintura)
    pintura.style.zIndex = ''
    repouso(estado.foco)
    trava(false)
    notifica()
  }

  /** "Próximo projeto": anda pela rua até a construção i (a mesma caminhada do passeio); resolve ao parar */
  function caminhaAte(i: number): Promise<void> {
    aberto = false
    pintura.style.zIndex = ''
    return new Promise((res) => {
      esperaPasso = res
      const antes = estado
      despacha({ tipo: 'ir', indice: i })
      if (estado === antes) {
        esperaPasso = null
        repouso(estado.foco)
        trava(false)
        res()
      }
    })
  }

  return {
    despacha,
    entrar,
    levaPara,
    mapa: mapaP,
    abreExplorador,
    fechaExplorador,
    terminaPasso,
    caminhaAte,
    /** a pintura do canvas da caminhada, para o zoom da entrada */
    pintor: {
      canvas: pintura,
      ctx,
      mede: (movendo = false) => medeCanvas(pintura, movendo),
      mostra: mostraPintura,
    },
    vp,
    movel,
    url: (f: { src: string; srcWebp: string; src1280: string; src1280Webp: string }) => urlFrente(f as NonNullable<ItemRua['frente']>),
    /** a frente da construção i como está na tela no repouso (null se ela não está em uso) */
    frente(i: number) {
      const img = frenteImg[i]
      if (!img || !usada[i]) return null
      return { img, q: tFrente(i), f: itens[i].frente! }
    },
    /** o recorte da vista geral da construção i (sem a frente) */
    parada: (i: number) => ({ img: geralImg as CanvasImageSource, q: tParada(i), w: GW, h: GH }),
    retTela,
    poeFrente,
    repouso,
    /** acende a construção com o card aberto (a volta do projeto) */
    mostraCard: (i: number) => acende(i, true, true),
    get aberto() {
      return aberto
    },
    get estado() {
      return estado
    },
    destroi() {
      vivo = false
      ctl.abort()
      tlAtual?.kill()
      tlAtual = null
      clearTimeout(ociosoId)
      clearTimeout(limiteViagem)
      clearTimeout(saida)
      clearTimeout(parado)
      cancelAnimationFrame(rz)
      pintaNoRelogio(null)
      trava(false)
      html.removeAttribute('data-sobre-rua')
      gsap.killTweensOf([luz, refs.contorno, refs.fio, pintura, ...refs.cards, ...refs.textos, ...frenteBloco.filter(Boolean)])
      for (const b of frenteBloco) b?.remove()
    },
  }
}

export type Motor = ReturnType<typeof criaMotor>
