// O palco da rua (estado `rua` do explorador): passeio, hover e card. Porta do explorador do Arbo (index.js,
// fachada.js, zoom.js) para a rua de prédios: o passeio para em cada prédio que tem projeto, e cada projeto é um
// andar, que acende.
//
// Camadas, de baixo para cima: a <img> da vista geral (LCP, object-fit: cover; a versão apagada), as frentes (um
// bloco do tamanho natural da imagem com um quadro {x, y, s}, criado sob demanda), o canvas da pintura (só durante
// as transições), o canvas do convite (os andares com projeto do prédio em foco, acesos de leve), o canvas da luz
// (o andar sob o ponteiro, aceso por inteiro), o véu, o desenho (contorno e fio) e a interface (cards, título, régua).
//
// Caminhar de A para B é uma transição com tempo fixo e a página travada (html.travado + Lenis parado; entradas
// durante ela são descartadas pela máquina do passeio). Ela é pintada no canvas quadro a quadro, como o zoom.js do
// Arbo (um bloco com will-change: transform ampliado por scale() fica borrado): a vista geral faz o pan/zoom e cada
// frente é pintada alinhada a ela (alinhaGeral / frenteNaGeral), por baixo; o dissolve é a vista geral ficando
// transparente sobre a frente, com o prédio no mesmo lugar da tela. Nada corta.
import { gsap } from 'gsap'
import type { GeralRua, ItemRua, ProjetoRua } from './itens'
import {
  alinhaGeral,
  clamp,
  cobre,
  frenteNaGeral,
  interpola,
  naImagem,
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
  entradasDaRua,
  eventoDaPosicao,
  PORTAO_ABERTO,
  PORTAO_QUIETO,
  rodaNoPortao,
  passeioReducer,
  posicao,
  soltaNoFim,
  type PasseioEstado,
  type PasseioEvento,
} from './passeio'
import { geralParaFrente, retEm, retNaGeral } from './hover'
import { ATRIBUTO_ROLAGEM, EVENTO_FIM, EVENTO_INICIO, interrompeRolagemAuto } from '@/components/motion/rolaAte'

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
  convite: HTMLCanvasElement
  luz: HTMLCanvasElement
  contorno: SVGPathElement
  fio: SVGGElement
  fioLinha: SVGPathElement
  fioPonto: SVGCircleElement
  /** um botão por projeto (o alvo do teclado, sobre o andar), na ordem de entradasDaRua */
  alvos: HTMLButtonElement[]
  /** um card por projeto, na mesma ordem */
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
  /** entrar no projeto k (índice em entradasDaRua) */
  aoEntrar: (projeto: number) => void
}

/** o que está aceso pelo ponteiro: o prédio (na vista geral) ou o andar com projeto `projeto` dele (na frente) */
type Realce = { predio: number; projeto: number | null }

const NOITE = '#0f1620'
const MOVEL = '(max-width: 760px)'
const DURACAO_PAN = 1.35 // s
const TETO_PASSO = 1.6 // no meio de um passo entre dois prédios, a escala máxima, em múltiplos da vista geral parada
const BORDA_GERAL = 96 // px (da imagem de 2560) da borda esfumada da vista geral na pintura
const ESPERA_FRENTE = 900 // ms: sem a frente até lá, o passeio para no recorte da vista geral (Review Focus 5)
const ESCALA_MOVENDO = 0.66 // fração da resolução do canvas no meio de um movimento (medeCanvas)
const CONVITE = 0.6 // a opacidade do convite: o andar com projeto aceso de leve, com o prédio em foco
const CONVITE_GERAL = 0.4 // na vista geral, os andares com projeto acesos bem de leve: a pista de onde há projeto
const ESPERA_CARD = 500 // ms: depois de a frente ficar nítida, o andar com projeto acende e o card aparece sozinho
const FOLGA_TOQUE = 8 // px da tela: um toque logo acima ou abaixo do andar ainda é nele (andares baixos no celular)
const DURACAO_SOLTA = 1.1 // s: o "próximo" no último prédio rola a página para depois da rua
const TECLAS_DE_ROLAGEM = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'])

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** no tempo livre do navegador (ou logo, sem requestIdleCallback) */
const ocioso = (f: () => void, teto = 2000) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: teto }) : window.setTimeout(f, 200)

export function criaMotor(refs: MotorRefs, op: MotorOpcoes) {
  const { raiz, palco, geral: geralImg, pintura, luz, convite } = refs
  const { itens, geral } = op
  const N = itens.length
  // os projetos da rua (k), cada um com o prédio (índice em itens) e o andar
  const entradas = entradasDaRua(itens)
  const projetoDe = (k: number): ProjetoRua => {
    const e = entradas[k]
    return itens[e.predio].projetos.find((p) => p.andar === e.andar)!
  }
  const predioDe = (k: number) => entradas[k].predio
  const projetosDo = (i: number) => entradas.flatMap((e, k) => (e.predio === i ? [k] : []))
  const html = document.documentElement
  /** o menu ou uma âncora rolando a página (rolaAte) */
  const rolagemAuto = () => html.hasAttribute(ATRIBUTO_ROLAGEM)
  const mqMovel = matchMedia(MOVEL)
  const movel = () => mqMovel.matches
  const GW = geral.width
  const GH = geral.height

  let estado: PasseioEstado = { foco: null, animando: false }
  let realce: Realce | null = null
  let cardDe: number | null = null // o projeto com o card aberto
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
    op.aoMudar({ ...estado, realce: realce?.predio ?? null })
  }

  // ---------- resolução e formato ----------
  const dpr = () => Math.min(devicePixelRatio || 1, 2)
  // 2560 quando a tela tem pixels para isso; 1280 no resto (a 1280 é a variante nítida, a 2560 é ampliada)
  // pelos pixels do dispositivo (a cobertura da tela vezes a densidade), no celular também: um celular de densidade 2
  // ou 3 recebe a de 2560 (a imagem de perto cobre a tela no fim do zoom e não pode chegar ampliada)
  const usa2560 = () => Math.max(W / 2560, H / 1440) * dpr() > 0.62
  // a <picture> da vista geral já testou o AVIF: se ela o escolheu, as frentes também vão em AVIF
  const avif = () => /\.avif(\?|$)/.test(geralImg.currentSrc)
  const urlFrente = (f: { src: string; srcWebp: string; src1280: string; src1280Webp: string }) =>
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
  /** sem a frente: o prédio no recorte da vista geral */
  const tParada = (i: number) => quadroFrente(itens[i].vistaGeral, GW, GH, vp(), margens())
  const tGeral = (i: number) => (usada[i] ? alinhaGeral(itens[i].vistaGeral, itens[i].frente!.ret, tFrente(i)) : tParada(i))
  /** onde o prédio i está na tela, no repouso */
  const retTela = (i: number): Ret => (usada[i] ? retNaTela(tFrente(i), itens[i].frente!.ret) : retNaTela(tParada(i), itens[i].vistaGeral))

  /**
   * O que está na tela agora para o prédio i, como uma imagem com quadro: a frente (no repouso com ela) ou a vista
   * geral (parada no recorte, ou inteira com nada em foco). `andar` leva um retângulo da frente para essa imagem.
   */
  function vista(i: number) {
    const it = itens[i]
    const f = estado.foco
    if (f !== null && f === i && usada[i]) {
      const fr = it.frente!
      return { naFrente: true, t: tFrente(i), w: fr.width, h: fr.height, andar: (r: Ret) => r }
    }
    const t = f === null ? t0() : tParada(f)
    return { naFrente: false, t, w: GW, h: GH, andar: (r: Ret) => (it.frente ? retNaGeral(it.vistaGeral, it.frente.ret, r) : r) }
  }
  /** o andar do projeto k na tela, como está agora */
  const andarNaTela = (k: number): Ret => {
    const v = vista(predioDe(k))
    return retNaTela(v.t, v.andar(projetoDe(k).ret))
  }

  // ---------- frentes, sob demanda ----------
  const frenteImg: (HTMLImageElement | null)[] = itens.map(() => null)
  const frenteBloco: (HTMLDivElement | null)[] = itens.map(() => null)
  const frenteP: (Promise<boolean> | undefined)[] = []
  // carregada (frenteOk) não é o mesmo que na tela (usada): a geometria do palco segue o que está na tela, e a
  // frente que chega depois da espera entra por dissolve no repouso (chegouTarde)
  const frenteOk: boolean[] = itens.map(() => false)
  const usada: boolean[] = itens.map(() => false)
  const frenteSuave: (HTMLCanvasElement | null)[] = itens.map(() => null)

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

  /** a frente chegou com o prédio já em foco, parado no recorte da vista geral: dissolve no lugar */
  function chegouTarde(i: number) {
    if (!vivo || estado.foco !== i || estado.animando || aberto || usada[i] || !frenteOk[i]) return
    usada[i] = true
    poeFrente(i, 1)
    const comCard = cardDe !== null
    const r = realce
    // o card que apareceu sozinho fica onde está durante o dissolve (o andar não sai do lugar): sem piscar
    const eraAuto = auto
    if (r !== null && !eraAuto) acende(null, true)
    escondeConvite()
    gsap.to(pintura, {
      opacity: 0,
      duration: 0.45,
      ease: 'power1.inOut',
      onComplete: () => {
        if (!vivo || estado.animando || aberto || estado.foco !== i) return
        repouso(i)
        // o modo auto ainda valendo (nada o cancelou: rolagem do menu, viagem, entrada): só repinta a luz na frente
        if (eraAuto && auto && realce !== null && podeAuto()) acende(realce, cardDe !== null, true)
        // um hover de verdade volta se ainda pode; em qualquer outro caso, o agendamento confere tudo de novo
        else if (!eraAuto && r !== null && podeAuto()) acende(r, comCard, true)
        else if (!auto) agendaAuto()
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

  // a vista geral com as bordas laterais esfumadas: num enquadramento que a desloca (prédio na ponta da rua),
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
    if (sim) {
      soltaViagem()
      cancelaAuto()
    }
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
      // com o menu em tela cheia aberto a página segue parada por baixo dele: quem religa é o Header, ao fechar
      if (!html.hasAttribute('data-menu-aberto')) l?.start()
    }
  }

  // Portão da roda: a inércia de um trackpad continua mandando eventos depois da transição; um único gesto não
  // pode andar dois prédios. Depois de destravar, a roda segue barrada até ficar quieta ou começar um gesto
  // novo (passeio.ts: rodaNoPortao).
  let portao = PORTAO_ABERTO
  function filtraRoda(e: WheelEvent) {
    portao = rodaNoPortao(portao, e.timeStamp, e.deltaY, travado)
    // com o menu em tela cheia aberto, a roda sobre o painel dele rola o painel (Header.tsx: data-lenis-prevent)
    if (html.hasAttribute('data-menu-aberto') && e.target instanceof Element && e.target.closest('[data-lenis-prevent]'))
      return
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

  // ---------- rolagem: a seção fica presa (sticky) e cada passo da rolagem é um prédio ----------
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
    const y = Math.round(l.topo + (posicao(estado.foco) / Math.max(1, N)) * l.curso)
    if (Math.abs(scrollY - y) > 1) rolaPara(y)
  }

  /** "próximo" no último prédio: a página rola até o fim da rua, e a rua solta (o que vem depois sobe) */
  function soltaRua() {
    const l = leitura()
    const y = Math.round(l.topo + l.r.height)
    if (scrollY >= y - 1) return
    cancelaAuto()
    acende(null, true)
    const len = op.reduzido ? undefined : op.lenis()
    if (len) len.scrollTo(y, { duration: DURACAO_SOLTA, easing: suave, force: true })
    else scrollTo({ top: y, behavior: 'instant' as ScrollBehavior })
  }

  function cabecalho() {
    const r = raiz.getBoundingClientRect()
    html.toggleAttribute('data-sobre-rua', r.top <= 1 && r.bottom > 80)
  }

  function aoRolar() {
    cabecalho()
    // a regra do card: só com a rua enchendo a tela. Qualquer rolagem que a tire dela (roda, fling, dedo, barra, para
    // baixo ou voltando de baixo) apaga o andar e o card com o fade de sempre, antes de qualquer outra coisa; ele volta
    // só pelo agendamento, quando a rolagem assenta de novo no prédio
    confereCard()
    // "Ver na rua" (levaPara): a página sobe até o prédio já posto no palco; nada anda no caminho
    if (levando) return
    // o menu ou uma âncora rolando a página (rolaAte): a rua não anda no caminho; acompanha no fim (aoFimDaRolagem)
    if (rolagemAuto()) return
    // explorador aberto: a página fica onde estava (a barra de rolagem do desktop não tira o palco do lugar)
    if (aberto) {
      if (Math.abs(scrollY - yAberto) > 1) scrollTo({ top: yAberto, behavior: 'instant' as ScrollBehavior })
      return
    }
    if (estado.animando || travado) return
    // a roda quieta há mais que o portão (rolagem por teclado ou barra) não espera um evento de roda para reabrir. O
    // card ainda pode voltar daqui: o último evento de rolagem da volta ao prédio pode cair dentro do portão (rolagem
    // nativa, movimento reduzido), e nenhum outro o reagendaria
    if (portao.fechado && performance.now() - portao.ultimo < PORTAO_QUIETO) {
      rearmaCard()
      return
    }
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
    // de volta ao prédio (depois de soltar a rua, por exemplo): o card volta quando a rolagem assentar nele
    else rearmaCard()
  }

  /** o card sumido e o prédio em foco: agenda a volta (o disparo confere a rua cheia e o resto) */
  function rearmaCard() {
    if (estado.foco !== null && !auto && cardDe === null) agendaAuto()
  }

  // ---------- a rolagem do menu e das âncoras (rolaAte) ----------
  /** antes de rolar: um passo em curso vai direto ao fim (a página travada não rola) e uma viagem sai */
  function aoInicioDaRolagem() {
    if (!vivo || aberto) return
    soltaViagem()
    terminaPasso()
    // nada de card no caminho: ele volta no fim, se a rolagem parar no prédio (aoFimDaRolagem)
    cancelaAuto()
    if (realce !== null) acende(null, true)
  }
  /**
   * No fim: a rua fica no estado da posição. Fora da tela, sem animar (ninguém vê). Na tela, nunca um corte: parada
   * dentro da rua, o passo normal (com a transição) leva ao prédio da posição; interrompida, o passeio decide a partir
   * dali como numa rolagem à mão; logo abaixo da rua (a faixa de baixo ainda sob o cabeçalho), o estado fica.
   */
  function aoFimDaRolagem(e: Event) {
    if (!vivo || aberto || levando || assumindo || estado.animando || travado) return
    cabecalho()
    const interrompida = (e as CustomEvent<{ interrompida?: boolean }>).detail?.interrompida === true
    const l = leitura()
    const p = Math.round(l.prog * N)
    const naTela = l.r.bottom > 0 && l.r.top < H
    if (!naTela) {
      if (p !== posicao(estado.foco)) salta(p === 0 ? null : p - 1)
      return
    }
    if (interrompida) {
      aoRolar()
      return
    }
    if (l.fora) return
    if (p !== posicao(estado.foco)) despacha(eventoDaPosicao(p))
    else {
      sincroniza()
      agendaAuto()
    }
  }

  // ---------- passeio ----------
  function despacha(ev: PasseioEvento) {
    // a rolagem do menu ou de uma âncora passando: a rua não anda (as setas da régua, o teclado e os cliques esperam)
    if (!vivo || aberto || levando || rolagemAuto()) return
    if (soltaNoFim(estado, ev, N)) {
      soltaRua()
      return
    }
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
    escondeConvite()
    escondeAlvos()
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
    posicionaAlvos()
    sincroniza()
    trava(false)
    notifica()
    void mostraConvite()
    agendaAuto()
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
      // entre dois prédios, a câmera recua até a escala "da calçada" (os vizinhos aparecem, a vista geral nítida)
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

  /** o palco parado no prédio (ou na vista geral): camadas de DOM, canvas escondido */
  function repouso(foco: number | null) {
    for (let i = 0; i < N; i++) poeFrente(i, i === foco && usada[i] ? 1 : 0)
    if (foco !== null && !usada[foco]) {
      pinta({ g: tParada(foco), aG: 1, camadas: [] })
      mostraPintura(true)
    } else mostraPintura(false)
    gsap.set(refs.textos, { opacity: foco === null ? 1 : 0 })
    posicionaAlvos()
    void mostraConvite()
  }

  /** o estado acompanha a rolagem sem animar (a rua está fora da tela) */
  function salta(foco: number | null) {
    estado = { foco, animando: false }
    cancelaAuto()
    acende(null, true)
    if (foco !== null) usada[foco] = frenteOk[foco]
    repouso(foco)
    notifica()
    if (foco !== null) carregaFrente(foco) // se chegar agora, chegouTarde() a dissolve no lugar
  }

  // ---------- os alvos do teclado: um botão sobre cada andar com projeto do prédio em foco ----------
  const escondeAlvos = () => {
    for (const a of refs.alvos) a.hidden = true
  }
  function posicionaAlvos() {
    const f = estado.foco
    entradas.forEach((e, k) => {
      const a = refs.alvos[k]
      if (!a) return
      // com a rua sem encher a tela, os alvos saem do Tab (nada de anel de foco sobre um andar sem card)
      if (f === null || e.predio !== f || estado.animando || aberto || levando || !ruaCheia()) {
        a.hidden = true
        return
      }
      const r = andarNaTela(k)
      const x = clamp(r.x, 0, W)
      const y = clamp(r.y, 0, H)
      a.style.cssText = `left:${x}px;top:${y}px;width:${clamp(r.x + r.w, 0, W) - x}px;height:${clamp(r.y + r.h, 0, H) - y}px`
      a.hidden = false
    })
  }

  // ---------- luz: a original (acesa) recortada pelos andares com projeto ----------
  // as versões acesas, carregadas no primeiro convite ou hover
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
  /** a versão acesa da imagem que está na tela para o prédio i (a frente, ou a vista geral) */
  const urlAcesa = (naFrente: boolean, i: number) => {
    const fonte = naFrente ? itens[i].frente! : geral
    return usa2560() ? fonte.acesa : fonte.acesa1280
  }

  /**
   * Pinta em `c` a versão acesa recortada pelos retângulos `rets` (da imagem em `v`): os andares que acendem. Cada
   * andar é um retângulo horizontal, então o recorte é um clip de retângulos (sem máscara, sem `filter`).
   */
  async function pintaAndares(c: HTMLCanvasElement, andares: { i: number; r: Ret }[], vez: () => boolean) {
    if (!andares.length) return false
    // todos na mesma imagem: os andares do prédio em foco, ou os de todos os prédios na vista geral
    const i = andares[0].i
    const v = vista(i)
    const img = await acesa(urlAcesa(v.naFrente, i))
    if (!img || !vez()) return false
    const g = c.getContext('2d')!
    const d = medeCanvas(c)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, c.width, c.height)
    g.imageSmoothingQuality = 'high'
    g.save()
    g.beginPath()
    for (const a of andares) {
      const t = retNaTela(v.t, vista(a.i).andar(a.r))
      g.rect(Math.round(t.x * d), Math.round(t.y * d), Math.round(t.w * d), Math.round(t.h * d))
    }
    g.clip()
    g.setTransform(d * v.t.s, 0, 0, d * v.t.s, d * v.t.x, d * v.t.y)
    g.drawImage(img, 0, 0, v.w, v.h)
    g.restore()
    return true
  }

  // o convite: com o prédio parado em foco, os andares com projeto dele acesos de leve; na vista geral (depois da
  // carga inicial, pistaPronta), os andares com projeto de todos os prédios, mais de leve ainda. Pintado uma vez no
  // repouso: parado, o canvas não custa nada por quadro
  let conviteVez = 0
  let pistaPronta = false
  function escondeConvite() {
    conviteVez++
    gsap.killTweensOf(convite)
    gsap.to(convite, { opacity: 0, duration: 0.2, ease: 'power2.out' })
  }
  async function mostraConvite() {
    const vez = ++conviteVez
    const f = estado.foco
    if ((f === null && !pistaPronta) || estado.animando || aberto || levando) {
      gsap.killTweensOf(convite)
      gsap.set(convite, { opacity: 0 })
      return
    }
    const andares = (f === null ? itens.map((_, i) => i) : [f]).flatMap((i) => itens[i].projetos.map((p) => ({ i, r: p.ret })))
    const ok = await pintaAndares(convite, andares, () => vez === conviteVez && estado.foco === f)
    if (!ok || vez !== conviteVez || estado.animando || aberto) return
    gsap.killTweensOf(convite)
    gsap.fromTo(
      convite,
      { opacity: 0 },
      { opacity: f === null ? CONVITE_GERAL : CONVITE, duration: op.reduzido ? 0.2 : 0.8, ease: 'power1.out' },
    )
  }

  // o realce (hover, toque, teclado ou o card que aparece sozinho): os andares com projeto do prédio acesos por
  // inteiro. Trocar o card entre dois andares do mesmo prédio não repinta (a chave é a mesma): a luz não pisca
  let luzVez = 0
  let luzChave = ''
  async function pintaLuz(r: Realce) {
    const chave = `${r.predio}|${estado.foco}|${usada[r.predio]}|${W}x${H}`
    if (chave === luzChave) return
    luzChave = chave
    const vez = ++luzVez
    const rets = itens[r.predio].projetos.map((p) => ({ i: r.predio, r: p.ret }))
    const ok = await pintaAndares(luz, rets, () => vez === luzVez && realce?.predio === r.predio && !estado.animando)
    if (!ok) {
      if (vez === luzVez) luzChave = ''
      return
    }
    gsap.killTweensOf(luz)
    // já acesa (a mesma luz repintada, por exemplo quando a frente chega): troca no lugar, sem piscar
    if (Number(gsap.getProperty(luz, 'opacity')) > 0.95) gsap.set(luz, { opacity: 1 })
    else gsap.fromTo(luz, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' })
  }

  function caminhoContorno(r: Realce): string {
    // na frente, o andar; na vista geral, o retângulo do prédio
    const t =
      r.projeto !== null ? andarNaTela(r.projeto) : retNaTela(estado.foco === null ? t0() : tParada(estado.foco), itens[r.predio].vistaGeral)
    const x0 = Math.round(t.x) + 0.5
    const y0 = Math.round(t.y) + 0.5
    const x1 = Math.round(t.x + t.w) - 0.5
    const y1 = Math.round(t.y + t.h) - 0.5
    return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`
  }

  const pos = { ax: 0, ay: 0, left: 0, top: 0, lado: 1 }
  /** onde o card do projeto k fica: ao lado do andar (no celular, embaixo, com o fio subindo até o andar) */
  function alvoCard(k: number) {
    const card = refs.cards[k]
    const r = andarNaTela(k)
    const m = margens()
    if (movel()) {
      card.style.width = `${W - 32}px`
      const ch = card.offsetHeight
      const top = H - ch - 84
      const ax = clamp(r.x + r.w / 2, 24, W - 24)
      const ay = Math.min(clamp(r.y + r.h / 2, m.topo, H), top - 28)
      return { ax, ay, left: 16, top, lado: 1 }
    }
    card.style.width = ''
    const cw = card.offsetWidth
    const ch = card.offsetHeight
    let ax = r.x + r.w + 4
    const ay = clamp(r.y + r.h / 2, m.topo + 20, H - m.base - 20)
    let left = ax + 72
    let lado = 1
    if (left + cw > W - m.lado) {
      ax = r.x - 4
      left = ax - 72 - cw
      lado = -1
    }
    if (left < m.lado) {
      // o prédio ocupa quase toda a largura: o card fica dentro dele, no canto direito
      left = W - m.lado - cw
      ax = left - 40
      lado = 1
    }
    const top = clamp(ay - ch / 2, m.topo, H - ch - m.base + 20)
    return { ax: clamp(ax, 0, W), ay, left, top, lado }
  }

  function desenhaFio(k: number) {
    const card = refs.cards[k]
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

  function mostraCard(k: number) {
    const outro = cardDe
    cardDe = k
    refs.cards.forEach((c, j) => {
      if (j !== k) gsap.set(c, { autoAlpha: 0 })
    })
    Object.assign(pos, alvoCard(k))
    desenhaFio(k)
    if (outro !== k) {
      // overwrite: um fade de saída ainda rodando não termina depois deste e deixa o card apagado (nem o contrário)
      gsap.fromTo(refs.cards[k], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power2.out', overwrite: 'auto' })
      gsap.fromTo(refs.fio, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, overwrite: 'auto' })
    }
  }

  function escondeCard(ja = false) {
    if (cardDe === null) return
    const c = refs.cards[cardDe]
    cardDe = null
    gsap.to([c, refs.fio], { autoAlpha: 0, duration: ja ? 0 : 0.25, ease: 'power2.out', overwrite: 'auto' })
  }

  const mesmo = (a: Realce | null, b: Realce | null) => a === b || (!!a && !!b && a.predio === b.predio && a.projeto === b.projeto)

  /** acende o prédio (vista geral) ou o andar com projeto (frente); `comCard` abre o card do andar */
  function acende(r: Realce | null, comCard: boolean, forca = false) {
    // um andar (e o card dele) só acende com a rua enchendo a tela: o hover que o Chrome refaz depois da rolagem, um
    // toque, o foco do teclado ou um agendamento velho não o trazem com a rua em parte na tela
    if (r !== null && r.projeto !== null && !ruaCheia()) r = null
    const k = r?.projeto ?? null
    if (!forca && mesmo(r, realce) && (r === null || (comCard && k !== null ? cardDe === k : cardDe === null))) return
    const mudou = !mesmo(r, realce) || forca
    realce = r
    if (r === null) {
      luzVez++
      luzChave = ''
      gsap.to(luz, { opacity: 0, duration: 0.25, ease: 'power2.out' })
      gsap.to(refs.contorno, { opacity: 0, duration: 0.2 })
      escondeCard()
      palco.style.cursor = ''
      notifica()
      return
    }
    if (mudou) {
      refs.contorno.setAttribute('d', caminhoContorno(r))
      refs.contorno.dataset.forma = k !== null ? 'andar' : 'predio'
      gsap.fromTo(refs.contorno, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power2.out' })
      void pintaLuz(r)
    }
    if (comCard && k !== null) mostraCard(k)
    else escondeCard()
    notifica()
  }

  // ---------- o card que aparece sozinho ----------
  // Parado num prédio com projeto, ~0,5 s depois de a frente ficar nítida, os andares com projeto acendem por inteiro
  // e o card do mais próximo do centro aparece, sem hover. Fica enquanto o prédio está em foco (`auto`): sair de um
  // andar com o mouse ou tocar fora devolve o card a esse andar. Cada agendamento tem a sua vez (autoVez): andar,
  // entrar, a viagem do "Ver na rua", a rolagem do menu e a abertura o invalidam, e na hora ele confere tudo de novo.
  let auto = false
  let autoT = 0
  let autoVez = 0
  /** a abertura já pousou (ou não houve abertura) */
  const introPronta = () => {
    const v = html.dataset.intro
    return v === undefined || v === 'pronta'
  }
  /** a rua cheia na tela, parada no passo dela (não saindo depois de soltar, nem entrando pela rolagem) */
  function ruaCheia() {
    const r = raiz.getBoundingClientRect()
    return r.top <= 2 && r.bottom >= H - 2
  }
  function podeAuto() {
    const f = estado.foco
    return (
      vivo &&
      f !== null &&
      !estado.animando &&
      !aberto &&
      !levando &&
      !travado &&
      !rolagemAuto() &&
      introPronta() &&
      projetosDo(f).length > 0 &&
      ruaCheia()
    )
  }
  /** o card fora da regra (a rua não enche mais a tela): some com o fade, e o modo auto desliga */
  let alvosFora = false
  function confereCard() {
    const cheia = ruaCheia()
    // os alvos do teclado acompanham a regra: fora do Tab com a rua parcial, de volta com ela cheia
    if (!cheia && !alvosFora) {
      alvosFora = true
      escondeAlvos()
    } else if (cheia) {
      // sempre que a rua está cheia (não só na volta marcada por alvosFora): os alvos podem ter sido escondidos por
      // posicionaAlvos() com a rua ainda parcial (fim de passo, "Ver na rua")
      alvosFora = false
      if (!estado.animando && !aberto && !levando) posicionaAlvos()
    }
    if (cheia || realce === null || realce.projeto === null) return
    cancelaAuto()
    acende(null, true)
  }
  /** o andar do card padrão: o andar com projeto do prédio em foco mais perto do meio da tela (só no modo auto) */
  function base(): Realce | null {
    const f = estado.foco
    if (!auto || f === null) return null
    let melhor: number | null = null
    let dist = Infinity
    for (const k of projetosDo(f)) {
      const r = andarNaTela(k)
      const d = Math.abs(r.y + r.h / 2 - H / 2)
      if (d < dist) {
        dist = d
        melhor = k
      }
    }
    return melhor === null ? null : { predio: f, projeto: melhor }
  }
  function cancelaAuto() {
    clearTimeout(autoT)
    autoVez++
    auto = false
  }
  function agendaAuto() {
    clearTimeout(autoT)
    const vez = ++autoVez
    if (!podeAuto()) return
    const f = estado.foco
    autoT = window.setTimeout(() => {
      if (vez !== autoVez || estado.foco !== f || !podeAuto() || !ruaCheia()) return
      auto = true
      // um andar já apontado (hover, toque, teclado) fica com o card dele
      if (realce === null || realce.projeto === null || cardDe === null) acende(base(), true)
    }, ESPERA_CARD)
  }
  // a abertura pousou com a rua parada num prédio: o card vem agora
  const introObs = new MutationObserver(() => {
    if (introPronta() && !auto) agendaAuto()
  })
  introObs.observe(html, { attributes: true, attributeFilter: ['data-intro'] })

  // ---------- ponteiro ----------
  /** o prédio e o andar com projeto sob o ponto da tela */
  function alvoEm(clientX: number, clientY: number): { predio: number | null; projeto: number | null } {
    const nada = { predio: null, projeto: null }
    if (estado.animando) return nada
    const r = palco.getBoundingClientRect()
    const sx = clientX - r.left
    const sy = clientY - r.top
    const f = estado.foco
    if (f === null) {
      const [gx, gy] = naImagem(t0(), sx, sy)
      // 3 px da tela de folga em volta do prédio
      return { predio: retEm(itens.map((it) => it.vistaGeral), gx, gy, 3 / t0().s), projeto: null }
    }
    const it = itens[f]
    if (!it.frente) return nada
    // o ponto na frente (direto, ou pela vista geral parada no recorte)
    const v = vista(f)
    const [ix, iy] = naImagem(v.t, sx, sy)
    const [fx, fy] = v.naFrente ? [ix, iy] : geralParaFrente(it.vistaGeral, it.frente.ret, ix, iy)
    const ret = it.frente.ret
    const noPredio = fx >= ret.x && fx < ret.x + ret.w && fy >= ret.y && fy < ret.y + ret.h
    const ks = projetosDo(f)
    // a folga do toque vem em px da tela e vai para os da frente
    const escala = v.t.s * (v.naFrente ? 1 : it.vistaGeral.h / ret.h)
    const j = retEm(
      ks.map((k) => projetoDe(k).ret),
      fx,
      fy,
      tipoPonteiro === 'toque' ? FOLGA_TOQUE / escala : 0,
    )
    return { predio: noPredio || j !== null ? f : null, projeto: j === null ? null : ks[j] }
  }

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
      const focoNoAlvo = !!a && refs.alvos.includes(a as HTMLButtonElement)
      // com o card que aparece sozinho, sair do andar devolve o card ao andar dele (não o esconde)
      if (!sobreCard && !focoNoAlvo && !focoNoCard) acende(base(), true)
    }, 220)
  }
  const naInterface = (el: EventTarget | null) => el instanceof Element && !!el.closest('[data-rua-ui]')

  function aoMover(e: PointerEvent) {
    if (aberto || levando || e.pointerType !== 'mouse' || estado.animando || naInterface(e.target)) return
    const a = alvoEm(e.clientX, e.clientY)
    const f = estado.foco
    // na vista geral responde o prédio; com um prédio em foco, só os andares com projeto
    // com um prédio em foco e a rua sem encher a tela, o andar não responde: nem luz, nem card, nem cursor de clique
    const r: Realce | null =
      f === null
        ? a.predio !== null
          ? { predio: a.predio, projeto: null }
          : null
        : a.projeto !== null && ruaCheia()
          ? { predio: f, projeto: a.projeto }
          : null
    palco.style.cursor = r ? 'pointer' : ''
    if (r) {
      cancelaSaida()
      acende(r, f !== null)
      // o mouse parou num prédio da vista geral: a frente dele já começa a chegar
      clearTimeout(parado)
      if (f === null) parado = window.setTimeout(() => carregaFrente(r.predio), 160)
    } else if (realce !== null) agendaSaida()
  }

  // deslize lateral no toque: anda pela rua (touch-action: pan-y no palco deixa o gesto horizontal para cá)
  let inicio: { x: number; y: number; id: number } | null = null
  let deslizou = false
  let cardNoToque: number | null = null
  function aoDescer(e: PointerEvent) {
    tipoPonteiro = e.pointerType === 'mouse' ? 'mouse' : 'toque'
    // o card que já estava na tela quando o dedo desceu: um card que aparece no meio do toque não faz o toque entrar
    cardNoToque = cardDe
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
    if (aberto || levando || deslizou || estado.animando || rolagemAuto() || naInterface(e.target)) return
    // um prédio em foco com a rua saindo da tela: o clique não entra num projeto cujo card nem está à vista
    if (estado.foco !== null && !ruaCheia()) return
    const alvo = alvoEm(e.clientX, e.clientY)
    const card = tipoPonteiro === 'toque' && cardNoToque !== cardDe ? null : cardDe
    const a = acaoNoAlvo({ ponteiro: tipoPonteiro, foco: estado.foco, predio: alvo.predio, projeto: alvo.projeto, card })
    if (a.tipo === 'ir') despacha({ tipo: 'ir', indice: a.indice })
    else if (a.tipo === 'entrar') entrar(a.projeto)
    else if (a.tipo === 'card') acende({ predio: predioDe(a.projeto), projeto: a.projeto }, true)
    else if (a.tipo === 'esconde') acende(base(), true)
  }

  function entrar(k: number) {
    if (!vivo || aberto || levando || estado.animando || rolagemAuto() || !entradas[k] || predioDe(k) !== estado.foco) return
    if (!ruaCheia()) return
    // um card atrasado nunca aparece depois de entrar
    cancelaAuto()
    op.aoEntrar(k)
  }

  // ---------- teclado ----------
  const campo = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
  function naTelaAgora() {
    const r = raiz.getBoundingClientRect()
    const l = leitura()
    return r.top <= 1 && -r.top <= l.curso + H * 0.4
  }
  function aoTeclar(e: KeyboardEvent) {
    if (aberto || rolagemAuto() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || campo(e.target)) return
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
      // no celular a barra do navegador some e volta ao rolar e dispara `resize` sem o palco (em svh) mudar: nada a
      // refazer (e, sobretudo, nada de puxar a página de volta à rua no meio da rolagem)
      const w = palco.clientWidth
      const h = palco.clientHeight
      const mudou = w !== W || h !== H
      W = w
      H = h
      if (!mudou) {
        confereCard()
        return
      }
      // durante o passo a pintura já recalcula os quadros a cada tick, e o fim do passo sincroniza a rolagem;
      // com o explorador aberto, quem cuida do palco é ele
      if (estado.animando || aberto) return
      repouso(estado.foco)
      // na viagem do "Ver na rua" a rolagem é dela: sincronizar agora a cancelaria (o fim da viagem sincroniza)
      // e na rolagem do menu ou de uma âncora também (o fim dela acerta a rua). O próprio sincroniza não puxa a
      // página com a rua já fora da tela; a janela encolhida ou o celular girado no último prédio voltam ao passo
      // e só com a página dentro da rua presa (o topo dela no topo da tela, e não além do guard do sincroniza): com o
      // visitante acima da rua ou já abaixo dela, o resize não puxa a página
      const l = leitura()
      const naRua = l.r.top <= 2 && -l.r.top <= l.curso + H
      if (!levando && !rolagemAuto() && naRua) sincroniza() // a altura da rua é em svh: a posição do passo muda com a tela
      // a regra do card depois do re-sync (não antes): a rua cheia de novo traz o card pelo agendamento
      confereCard()
      if (realce !== null) acende(realce, cardDe !== null, true)
      rearmaCard()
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
  refs.alvos.forEach((a, k) => {
    a.addEventListener(
      'focus',
      () => {
        if (estado.foco === predioDe(k) && !estado.animando && !levando) {
          cancelaSaida()
          acende({ predio: predioDe(k), projeto: k }, true)
        }
      },
      sinal,
    )
    a.addEventListener('blur', agendaSaida, sinal)
    a.addEventListener(
      'click',
      (e) => {
        e.stopPropagation()
        entrar(k)
      },
      sinal,
    )
  })
  addEventListener('wheel', filtraRoda, { capture: true, passive: false, signal: ctl.signal })
  addEventListener('keydown', aoTeclar, sinal)
  addEventListener('scroll', aoRolar, { passive: true, signal: ctl.signal })
  addEventListener(EVENTO_INICIO, aoInicioDaRolagem, sinal)
  addEventListener(EVENTO_FIM, aoFimDaRolagem, sinal)
  addEventListener('resize', aoRedimensionar, sinal)

  // ---------- "Ver na rua" (R4): da lista de projetos, a página sobe e para em frente ao prédio ----------
  // O palco troca de prédio enquanto a rua ainda está fora da tela (sem corte visível); a rolagem sobe até a
  // posição daquele passo com o passeio desligado e, ao chegar, o projeto pode abrir (entrar no projeto).
  let levando = false
  let viagem = 0 // geração da viagem: um onComplete/tempo-limite de uma viagem antiga não mexe na nova
  let limiteViagem = 0
  const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) // power3.inOut

  // ---------- explorador (R3): o palco cede a vez à galeria ----------
  // Enquanto aberto, a página fica travada (html.travado + Lenis parado) e o passeio, o hover e o teclado da rua
  // não respondem. As transições do explorador (transicoes.ts) pintam no mesmo canvas da caminhada.
  let aberto = false
  let yAberto = 0
  let pularPasso = false
  let esperaPasso: (() => void) | null = null

  // estado inicial: a página pode abrir com a rolagem restaurada no meio da rua
  cabecalho()
  {
    const l = leitura()
    const p = Math.round(l.prog * N)
    if (p > 0) {
      salta(p - 1)
      agendaAuto()
    } else repouso(null)
  }
  // o hover responde a retângulos (sem mapa para baixar): fica pronto no primeiro tempo livre, fora da carga
  ocioso(() => {
    if (vivo) raiz.dataset.hover = 'pronto'
  }, 1200)
  // a frente do primeiro prédio chega depois da carga inicial (não disputa o LCP)
  const ociosoId = window.setTimeout(() => {
    // a pista da vista geral (os andares com projeto de leve) também espera a carga inicial
    pistaPronta = true
    if (estado.foco === null && !estado.animando) void mostraConvite()
    carregaFrente(0)
    // a vista geral esfumada da caminhada também (desenhar a imagem de 2560 num canvas é uma tarefa longa)
    quandoParado(preparaGeralSuave)
  }, 1800)

  /** "Ver na rua" interrompendo uma rolagem do menu: o fim dela não move a rua (a viagem decide) */
  let assumindo = false

  /** encerra a viagem em curso sem chegar (o explorador abriu, a página travou) */
  function soltaViagem() {
    if (!levando) return
    levando = false
    viagem++
    clearTimeout(limiteViagem)
  }

  /** Pede a viagem até o prédio i. Devolve false só se não há como ir (índice inválido ou explorador aberto). */
  function levaPara(i: number, aoChegar?: () => void): boolean {
    if (!vivo || aberto || i < 0 || i >= N) return false
    if (rolagemAuto()) {
      // o menu ou uma âncora rolando a página: a viagem assume (a rolagem para onde está, sem a rua andar no fim dela)
      assumindo = true
      try {
        interrompeRolagemAuto()
      } finally {
        assumindo = false
      }
    }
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
        // a rua já está na tela: caminha até o prédio como no passeio e segue quando ele parar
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
      posicionaAlvos()
      void mostraConvite()
      agendaAuto()
      aoChegar?.()
    }
    levando = true
    // durante a viagem: sem alvo do teclado, sem realce e sem convite (o hover não responde)
    cancelaAuto()
    acende(null, true)
    escondeAlvos()
    escondeConvite()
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

  /** o explorador fechou no meio do "Próximo projeto": a caminhada vai direto ao fim (sem cortar a página travada) */
  function terminaPasso() {
    if (!estado.animando) return
    pularPasso = true
    tlAtual?.progress(1)
  }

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
    cancelaAuto()
    acende(null, true)
    escondeAlvos()
    escondeConvite()
    palco.style.cursor = ''
    trava(true)
  }

  /** devolve o palco à rua, parado no prédio em foco (a frente no DOM) */
  function fechaExplorador() {
    if (!aberto) return
    aberto = false
    gsap.killTweensOf(pintura)
    pintura.style.zIndex = ''
    repouso(estado.foco)
    trava(false)
    notifica()
    // de volta à frente do prédio: o card volta a ficar (voltarRua já o abre; o agendado só confirma o modo)
    agendaAuto()
  }

  /** "Próximo projeto" em outro prédio: anda pela rua até o prédio i (a mesma caminhada do passeio); resolve ao parar */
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
    url: urlFrente,
    /** a frente do prédio i como está na tela no repouso (null se ela não está em uso) */
    frente(i: number) {
      const img = frenteImg[i]
      if (!img || !usada[i]) return null
      return { img, q: tFrente(i), f: itens[i].frente! }
    },
    /** o recorte da vista geral do prédio i (sem a frente) */
    parada: (i: number) => ({ img: geralImg as CanvasImageSource, q: tParada(i), w: GW, h: GH }),
    /** a versão acesa da frente do prédio i (naFrente) ou da vista geral, para o andar aceso no zoom de entrada */
    acesa: (i: number, naFrente: boolean) => acesa(urlAcesa(naFrente, i)),
    retTela,
    poeFrente,
    repouso,
    /** acende o andar do projeto k com o card aberto (a volta do projeto) */
    mostraCard: (k: number) => {
      acende({ predio: predioDe(k), projeto: k }, true, true)
      // de volta da galeria, o card já é o do modo auto: sair do andar não o esconde (sem piscar até o agendado)
      if (podeAuto()) auto = true
    },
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
      cancelaAuto()
      introObs.disconnect()
      cancelAnimationFrame(rz)
      pintaNoRelogio(null)
      trava(false)
      html.removeAttribute('data-sobre-rua')
      gsap.killTweensOf([luz, convite, refs.contorno, refs.fio, pintura, ...refs.cards, ...refs.textos, ...frenteBloco.filter(Boolean)])
      for (const b of frenteBloco) b?.remove()
    },
  }
}

export type Motor = ReturnType<typeof criaMotor>
