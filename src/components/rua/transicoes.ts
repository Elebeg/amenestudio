// O explorador da rua (R3): os estados `projeto` e `galeria` no mesmo palco da rua, e as transições entre eles.
// Porte do index.js / zoom.js / planta.js / galeria.js do Arbo.
//
// Entrar (o "mergulho"):
//   1. a frente aproxima, pintada no canvas da caminhada quadro a quadro, até a janela do apartamento; o resto
//      escurece, um contorno fino marca a varanda, e a imagem de perto dissolve no mesmo lugar (alinhada a ela);
//   2. a imagem de perto desfoca (um desfoque estático, pré-assado; nada de animar `filter`) e fica transparente
//      sobre a maquete, que está por baixo, de frente, na mesma área;
//   3. a câmera sobe até a vista do corte e o card entra pela direita. Parada, a maquete gira com o arrasto.
// Ver fotos: a câmera mergulha no cômodo (viewFor) e a foto real dissolve por cima. Voltar faz o caminho inverso.
// Próximo projeto: volta à frente e anda pela rua (a caminhada da R2) até a próxima construção; com projeto,
// entra; "Em breve", para em frente a ela.
// Reserva (sem WebGL, tier none, movimento reduzido ou o modelo ainda carregando): a imagem fixa do corte,
// inclinada em CSS 3D (só fades no movimento reduzido). Se o modelo chega depois, entra por dissolve.
import { gsap } from 'gsap'
import { getImageProps } from 'next/image'
import type { Pose } from '@/three/camera/cameraMath'
import { interpolaPose, poseComodo, poseCorte, poseFrente } from '@/three/camera/cameraMath'
import type { PoseApi } from '@/three/camera/PoseRig'
import type { RoomId } from '@/content/projetos'
import type { ItemRua, FotoRua } from './itens'
import type { Motor } from './motor'
import { alinhaGeral, cobre, frenteNaGeral, interpola, rapido, retNaTela, type Quadro, type Ret, type Vista } from './palco'
import { frenteParaGeral } from './hover'

// ---------------------------------------------------------------- máquina pura

export type EstadoExplorador = 'rua' | 'projeto' | 'galeria'
export type ExploradorEstado = { estado: EstadoExplorador; ocupado: boolean }
export type ExploradorEvento =
  { tipo: 'entrar' } | { tipo: 'fotos' } | { tipo: 'voltar' } | { tipo: 'voltar-tudo' } | { tipo: 'proximo' } | { tipo: 'fim' } | { tipo: 'fecha' }
export type Transicao = 'entrar' | 'fotos' | 'voltar-maquete' | 'voltar-rua' | 'sair' | 'proximo' | 'fecha'

export const EXPLORADOR_INICIAL: ExploradorEstado = {
  estado: 'rua',
  ocupado: false,
}

/**
 * Cada transição tem tempo fixo; enquanto ela roda (`ocupado`), toda entrada é descartada (sem fila: clique duplo,
 * Esc repetido). Só `fecha` (âncora da nav, voltar do navegador no meio de uma transição) interrompe: volta à rua
 * na hora. `voltar` sobe um nível (Esc, "← Voltar à maquete", "Voltar à rua").
 */
export function exploradorReducer(
  s: ExploradorEstado,
  e: ExploradorEvento,
): { estado: ExploradorEstado; transicao: Transicao | null } {
  const nada = { estado: s, transicao: null }
  if (e.tipo === 'fim')
    return {
      estado: s.ocupado ? { estado: s.estado, ocupado: false } : s,
      transicao: null,
    }
  if (e.tipo === 'fecha') return s.estado === 'rua' && !s.ocupado ? nada : { estado: EXPLORADOR_INICIAL, transicao: 'fecha' }
  if (s.ocupado) return nada
  const vai = (estado: EstadoExplorador, transicao: Transicao) => ({
    estado: { estado, ocupado: true },
    transicao,
  })
  switch (e.tipo) {
    case 'entrar':
      return s.estado === 'rua' ? vai('projeto', 'entrar') : nada
    case 'fotos':
      return s.estado === 'projeto' ? vai('galeria', 'fotos') : nada
    case 'proximo':
      return s.estado === 'projeto' ? vai('rua', 'proximo') : nada
    case 'voltar':
      if (s.estado === 'galeria') return vai('projeto', 'voltar-maquete')
      if (s.estado === 'projeto') return vai('rua', 'voltar-rua')
      return nada
    case 'voltar-tudo':
      // voltar do navegador: do projeto, o caminho inverso da entrada; da galeria, um fade curto até a rua
      if (s.estado === 'galeria') return vai('rua', 'sair')
      if (s.estado === 'projeto') return vai('rua', 'voltar-rua')
      return nada
  }
}

// ---------------------------------------------------------------- enquadramentos puros

/**
 * Onde a varanda da janela aparece na imagem de perto (fração da imagem): de uma laje à outra, da ponta da laje
 * até o ripado. É o que casa com o retângulo `janela` da frente no dissolve.
 */
export const PERTO_JANELA = { x: 0.027, y: 0.18, w: 0.84, h: 0.64 }

const pertoPx = (pw: number, ph: number): Ret => ({
  x: PERTO_JANELA.x * pw,
  y: PERTO_JANELA.y * ph,
  w: PERTO_JANELA.w * pw,
  h: PERTO_JANELA.h * ph,
})

/** a imagem de perto parada: cobre a tela (centrada) */
export const quadroPerto = (pw: number, ph: number, vp: Vista): Quadro => cobre(pw, ph, vp, 0.5, 0.5)

/** fim do zoom: a frente no quadro em que a janela coincide com a varanda da imagem de perto (centro e área) */
export const quadroJanela = (janela: Ret, pw: number, ph: number, vp: Vista): Quadro =>
  alinhaGeral(janela, pertoPx(pw, ph), quadroPerto(pw, ph, vp))

/** a imagem de perto acompanhando a frente no quadro `qf` (pintadas juntas, quadro a quadro) */
export const pertoNaFrente = (janela: Ret, pw: number, ph: number, qf: Quadro): Quadro =>
  frenteNaGeral(janela, pertoPx(pw, ph), qf)

/** a varanda da imagem de perto, na tela: onde a maquete entra de frente */
export const retPertoNaTela = (pw: number, ph: number, vp: Vista): Ret => retNaTela(quadroPerto(pw, ph, vp), pertoPx(pw, ph))

/** sem a imagem de perto (Review Focus 5): a janela centrada, ocupando `frac` da largura (o zoom é suave sobre a frente) */
export function quadroJanelaSemPerto(janela: Ret, vp: Vista, frac: number): Quadro {
  const s = Math.min((frac * vp.w) / janela.w, (0.6 * vp.h) / janela.h)
  return {
    x: vp.w / 2 - (janela.x + janela.w / 2) * s,
    y: vp.h / 2 - (janela.y + janela.h / 2) * s,
    s,
  }
}

/** a janela (px da frente) levada à vista geral, pelo mesmo afim do hover (frente.ret → vistaGeral) */
export function janelaNaGeral(vg: Ret, ret: Ret, janela: Ret): Ret {
  const [x0, y0] = frenteParaGeral(vg, ret, janela.x, janela.y)
  const [x1, y1] = frenteParaGeral(vg, ret, janela.x + janela.w, janela.y + janela.h)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

// ---------------------------------------------------------------- a imagem fixa do corte

export type CorteFixo = {
  largura: number
  altura: number
  fundo: string
  foco: { x0: number; y0: number; x1: number; y1: number }
  pontos: Partial<Record<RoomId, [number, number]>>
}

/** encaixa o retângulo `foco` (fração da imagem) na área, centrado */
export function encaixaCorte(c: CorteFixo, area: Ret): Quadro {
  const fw = (c.foco.x1 - c.foco.x0) * c.largura
  const fh = (c.foco.y1 - c.foco.y0) * c.altura
  const s = Math.min(area.w / fw, area.h / fh)
  const cx = ((c.foco.x0 + c.foco.x1) / 2) * c.largura
  const cy = ((c.foco.y0 + c.foco.y1) / 2) * c.altura
  return {
    x: area.x + area.w / 2 - cx * s,
    y: area.y + area.h / 2 - cy * s,
    s,
  }
}

// ---------------------------------------------------------------- a ponte com a maquete 3D (React)

/** O componente Projeto monta a cena 3D quando pedido e avisa quando ela fica pronta (ou falha). */
export type PonteMaquete = {
  /** a maquete 3D pode existir aqui (WebGL utilizável, tier ≠ none, sem movimento reduzido) */
  pode3d: boolean
  /** monta a cena (o three é importado aqui, ao entrar num projeto) */
  pede(): void
  /** a api da câmera, quando a cena está pronta */
  api(): PoseApi | null
  /** espera a cena por no máximo `ms` */
  espera(ms: number): Promise<PoseApi | null>
  /** chamado quando a cena fica pronta depois de uma espera vencida */
  aoChegar(f: (() => void) | null): void
  /** chamado quando a cena cai (contexto WebGL perdido, erro do R3F) */
  aoFalhar(f: (() => void) | null): void
}

/** `pode3d` pode ser uma função: a sonda de WebGL (um contexto novo, ~80 ms num aparelho comum) só roda na primeira
 * pergunta, fora da carga */
export function criaPonte(pode3d: boolean | (() => boolean), montar: () => void) {
  let api: PoseApi | null = null
  let sondado = typeof pode3d === 'boolean'
  let falhouJa = typeof pode3d === 'boolean' ? !pode3d : false
  const fn = typeof pode3d === 'function' ? pode3d : null
  const falhouAgora = () => {
    if (!sondado && fn) {
      sondado = true
      falhouJa = falhouJa || !fn()
    }
    return falhouJa
  }
  let pedido = false
  const esperando = new Set<(a: PoseApi | null) => void>()
  let chegou: (() => void) | null = null
  let caiu: (() => void) | null = null
  const avisa = () => {
    for (const r of esperando) r(api)
    esperando.clear()
  }
  const ponte: PonteMaquete & { pronta(a: PoseApi): void; falha(): void } = {
    get pode3d() {
      return !falhouAgora()
    },
    pede() {
      if (pedido || falhouAgora()) return
      pedido = true
      montar()
    },
    api: () => (falhouAgora() ? null : api),
    espera(ms) {
      if (falhouAgora()) return Promise.resolve(null)
      if (api) return Promise.resolve(api)
      return new Promise((res) => {
        esperando.add(res)
        setTimeout(() => {
          if (esperando.delete(res)) res(null)
        }, ms)
      })
    },
    aoChegar(f) {
      chegou = f
    },
    aoFalhar(f) {
      caiu = f
    },
    pronta(a) {
      if (falhouAgora()) return
      api = a
      avisa()
      chegou?.()
    },
    falha() {
      sondado = true
      falhouJa = true
      api = null
      avisa()
      caiu?.()
    },
  }
  return ponte
}
export type Ponte = ReturnType<typeof criaPonte>

// ---------------------------------------------------------------- o explorador (imperativo)

export type ExploradorVisivel = {
  estado: EstadoExplorador
  ocupado: boolean
  /** construção aberta (índice nos itens) */
  indice: number | null
  /** cômodo e foto na galeria */
  comodo: RoomId | null
  foto: number
  /** a planta está na maquete 3D ou na imagem fixa */
  modo: '3d' | 'imagem'
}

export type ExploradorRefs = {
  raiz: HTMLElement
  palco: HTMLElement
  projeto: HTMLElement
  galeria: HTMLElement
}

type Opcoes = {
  motor: Motor
  itens: ItemRua[]
  corte: CorteFixo
  ponte: PonteMaquete
  reduzido: boolean
  aoMudar: (v: ExploradorVisivel) => void
}

const NOITE = '#0f1620'
const MARCA_HIST = 'amene-explorador'
const INCLINA = 55 // graus do corte na reserva em CSS 3D
const ESPERA_FOTO = 2500 // ms
const ZOOM_FIXO = 2.4 // mergulho no cômodo sem 3D (a imagem fixa aproxima do ponto do cômodo)
const MOVEL = '(max-width: 760px)'

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const tl = (t: gsap.core.Timeline) => t.then() as Promise<unknown>

/**
 * Desfoque estático: a imagem reduzida pela metade várias vezes e ampliada de volta em passos (pré-assado uma vez;
 * sem `filter`, que o Safari não tem no canvas, e nada de animar desfoque).
 */
function desfocada(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  let src: CanvasImageSource = img
  let sw = w
  let sh = h
  const passo = (nw: number, nh: number) => {
    const c = document.createElement('canvas')
    c.width = Math.max(2, Math.round(nw))
    c.height = Math.max(2, Math.round(nh))
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height)
    src = c
    sw = c.width
    sh = c.height
    return c
  }
  let c = passo(w / 2, h / 2)
  while (sw > w / 24) c = passo(sw / 2, sh / 2)
  while (sw < w / 3) c = passo(sw * 2, sh * 2)
  return c
}

/** a imagem com as bordas esfumadas (rampas de alfa): pintada alinhada à frente, sem emenda dura na tela */
function esfumada(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(w / 2)
  c.height = Math.round(h / 2)
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-in'
  const rampa = (gr: CanvasGradient, f: number) => {
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(f, 'rgba(0,0,0,1)')
    gr.addColorStop(1 - f, 'rgba(0,0,0,1)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, c.width, c.height)
  }
  rampa(g.createLinearGradient(0, 0, c.width, 0), 0.08)
  rampa(g.createLinearGradient(0, 0, 0, c.height), 0.12)
  return c
}

export function criaExplorador(refs: ExploradorRefs, op: Opcoes) {
  const { motor, itens, corte, ponte, reduzido } = op
  const { projeto: camProjeto, galeria: camGaleria } = refs
  const html = document.documentElement
  const mqMovel = matchMedia(MOVEL)
  const movel = () => mqMovel.matches
  const pintura = motor.pintor.canvas
  const ctx = motor.pintor.ctx

  const q = <T extends Element = HTMLElement>(raiz: Element, sel: string) => raiz.querySelector<T>(sel)!
  const card = q(camProjeto, '[data-card-projeto]')
  const titulo = q(camProjeto, '[data-card-titulo]')
  const host3d = q(camProjeto, '[data-maquete3d]')
  const pontos3d = q(camProjeto, '[data-pontos3d]')
  const vista = q(camProjeto, '[data-corte-vista]')
  const zoomCorte = q(camProjeto, '[data-corte-zoom]')
  const cenaCorte = q(camProjeto, '[data-corte-cena]')
  const pontosFixos = q(camProjeto, '[data-pontos-fixos]')
  const fotos = [...camGaleria.querySelectorAll<HTMLElement>('[data-foto]')]
  const legenda = q(camGaleria, '[data-legenda]')
  const abas = q(camGaleria, '[data-abas]')
  const uiRua = () => [...refs.raiz.querySelectorAll<HTMLElement>('[data-rua-regua]')]

  let st: ExploradorEstado = EXPLORADOR_INICIAL
  let indice: number | null = null
  let comodo: RoomId | null = null
  let foto = 0
  let modo3d = false
  let vivo = true
  let tlAtual: gsap.core.Timeline[] = []
  const ctl = new AbortController()
  const sinal = { signal: ctl.signal }

  const notifica = () => {
    // o cursor de espera (rua.module.css) responde já, sem esperar o React aplicar o estado
    refs.raiz.dataset.exploradorOcupado = st.ocupado ? 'true' : 'false'
    op.aoMudar({
      estado: st.estado,
      ocupado: st.ocupado,
      indice,
      comodo,
      foto,
      modo: modo3d ? '3d' : 'imagem',
    })
  }
  const W = () => motor.vp().w
  const H = () => motor.vp().h
  const vp = () => motor.vp()
  const registra = (t: gsap.core.Timeline) => {
    tlAtual.push(t)
    return t
  }

  gsap.set([camProjeto, camGaleria], { autoAlpha: 0 })
  gsap.set(zoomCorte, { transformOrigin: '0 0' })

  // ---------- área livre da maquete (ao lado do card; no celular, a faixa de cima) ----------
  const cabecalho = () => parseFloat(getComputedStyle(html).getPropertyValue('--header-h')) * 16 || 72
  function area(): Ret {
    const w = W()
    const h = H()
    const nav = cabecalho()
    if (movel()) {
      const faixa = Math.min(nav + w * 0.62 + 12, h * 0.48)
      return { x: 6, y: nav + 4, w: w - 12, h: faixa - nav - 10 }
    }
    const m = Math.min(48, Math.max(16, w * 0.033))
    const cw = card.offsetWidth || 380
    return {
      x: m,
      y: nav + 16,
      w: w - cw - m * 3.2,
      h: h - nav - m * 1.6 - 16,
    }
  }
  const poseDoCorte = () => poseCorte(area(), vp())

  // ---------- a imagem fixa do corte ----------
  let tCorte: Quadro = { x: 0, y: 0, s: 1 }
  function ajustaCorte() {
    tCorte = encaixaCorte(corte, area())
    gsap.set(cenaCorte, {
      x: tCorte.x,
      y: tCorte.y,
      scale: tCorte.s,
      transformOrigin: '0 0',
    })
    cenaCorte.style.setProperty('--inv', String(1 / tCorte.s))
  }
  const focoCorteTela = () => {
    const f = corte.foco
    const fx = tCorte.x + ((f.x0 + f.x1) / 2) * corte.largura * tCorte.s
    const fy = tCorte.y + ((f.y0 + f.y1) / 2) * corte.altura * tCorte.s
    return { fx, fy, mw: (f.x1 - f.x0) * corte.largura * tCorte.s }
  }
  /** o corte inclinado (quase de frente), com o centro da maquete sobre a varanda */
  function inclinado(alvo: Ret) {
    const { fx, fy, mw } = focoCorteTela()
    return {
      origem: `${fx}px ${fy}px`,
      inclinado: {
        rotationX: INCLINA,
        x: alvo.x + alvo.w / 2 - fx,
        y: alvo.y + alvo.h / 2 - fy,
        scale: alvo.w / mw,
      },
      deitado: { rotationX: 0, x: 0, y: 0, scale: 1 },
    }
  }
  function preparaInclinacao(origem: string) {
    vista.style.overflow = 'visible'
    gsap.set(zoomCorte, {
      transformOrigin: origem,
      transformPerspective: Math.max(W(), H()) * 0.85,
    })
  }
  function soltaInclinacao() {
    vista.style.overflow = ''
    gsap.set(zoomCorte, { clearProps: 'transform,transformOrigin' })
    gsap.set(zoomCorte, { x: 0, y: 0, scale: 1, transformOrigin: '0 0' })
  }
  const pontoFixo = (id: RoomId): [number, number] => {
    const p = corte.pontos[id]
    if (!p) return [W() / 2, H() / 2]
    return [tCorte.x + p[0] * corte.largura * tCorte.s, tCorte.y + p[1] * corte.altura * tCorte.s]
  }

  function modoMaquete(sim: boolean) {
    modo3d = sim
    camProjeto.dataset.modo = sim ? '3d' : 'imagem'
    host3d.style.visibility = sim ? 'visible' : 'hidden'
    host3d.style.opacity = sim ? '1' : '0'
  }
  modoMaquete(false)

  // ---------- a imagem de perto ----------
  type Perto = {
    img: HTMLImageElement
    borrada: HTMLCanvasElement
    suave: HTMLCanvasElement
  }
  const perto = new Map<number, Promise<Perto | null>>()
  function carregaPerto(i: number) {
    const p = itens[i]?.projeto?.janela?.perto
    if (!p) return Promise.resolve(null)
    let pr = perto.get(i)
    if (!pr) {
      const img = new Image()
      img.decoding = 'async'
      img.src = motor.url(p)
      pr = img.decode().then(
        () => ({
          img,
          borrada: desfocada(img, img.naturalWidth, img.naturalHeight),
          suave: esfumada(img, img.naturalWidth, img.naturalHeight),
        }),
        () => null,
      )
      perto.set(i, pr)
    }
    return pr
  }

  // ---------- pintura do zoom (no canvas da caminhada) ----------
  type Fonte = {
    img: CanvasImageSource
    w: number
    h: number
    q0: Quadro
    janela: Ret
  }
  function fonteDe(i: number): Fonte | null {
    const it = itens[i]
    const j = it.projeto?.janela?.ret
    if (!j) return null
    const fr = motor.frente(i)
    if (fr)
      return {
        img: fr.img,
        w: fr.f.width,
        h: fr.f.height,
        q0: fr.q,
        janela: j,
      }
    // sem a frente: o recorte da vista geral, com a janela levada a ela
    const pa = motor.parada(i)
    return {
      img: pa.img,
      w: pa.w,
      h: pa.h,
      q0: pa.q,
      janela: janelaNaGeral(it.vistaGeral, it.frente!.ret, j),
    }
  }

  type Z = {
    u: number
    escurece: number
    mira: number
    aPerto: number
    borra: number
  }
  function pintaZoom(f: Fonte, pt: Perto | null, q1: Quadro, z: Z) {
    // no meio do zoom, menos pixels (o canvas é esticado pelo CSS); parado na varanda ou na fachada, resolução cheia
    const d = motor.pintor.mede(rapido(z.u))
    const qf = interpola(f.q0, q1, z.u, vp())
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.fillStyle = NOITE
    ctx.fillRect(0, 0, pintura.width, pintura.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    if (z.aPerto < 1) {
      ctx.setTransform(d * qf.s, 0, 0, d * qf.s, d * qf.x, d * qf.y)
      ctx.drawImage(f.img, 0, 0, f.w, f.h)
      const r = retNaTela(qf, f.janela)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (z.escurece > 0) {
        // o resto da fachada escurece; a varanda continua acesa
        ctx.fillStyle = `rgba(4,7,12,${z.escurece})`
        ctx.beginPath()
        ctx.rect(0, 0, pintura.width, pintura.height)
        ctx.rect(r.x * d, r.y * d, r.w * d, r.h * d)
        ctx.fill('evenodd')
      }
      if (z.mira > 0) {
        ctx.globalAlpha = z.mira * (1 - z.aPerto)
        ctx.strokeStyle = 'rgba(239,235,229,0.92)'
        ctx.lineWidth = 1 * d
        ctx.strokeRect(Math.round(r.x * d) + 0.5, Math.round(r.y * d) + 0.5, Math.round(r.w * d), Math.round(r.h * d))
        ctx.globalAlpha = 1
      }
    }
    if (pt && z.aPerto > 0) {
      const pw = pt.img.naturalWidth
      const ph = pt.img.naturalHeight
      const qp = pertoNaFrente(f.janela, pw, ph, qf)
      ctx.setTransform(d * qp.s, 0, 0, d * qp.s, d * qp.x, d * qp.y)
      // no meio do dissolve, a versão de bordas macias (a imagem ainda não cobre a tela); no fim, a inteira
      const k = z.aPerto >= 1 ? 1 : Math.max(0, (z.aPerto - 0.7) / 0.3) ** 2
      if (k < 1) {
        ctx.globalAlpha = z.aPerto
        ctx.drawImage(pt.suave, 0, 0, pw, ph)
      }
      if (k > 0) {
        ctx.globalAlpha = z.aPerto * k
        ctx.drawImage(pt.img, 0, 0, pw, ph)
      }
      if (z.borra > 0) {
        ctx.globalAlpha = z.aPerto * z.borra
        ctx.drawImage(pt.borrada, 0, 0, pw, ph)
      }
    } else if (z.borra > 0) {
      // sem a imagem de perto: o desfoque é o da própria fachada
      ctx.setTransform(d * qf.s, 0, 0, d * qf.s, d * qf.x, d * qf.y)
      ctx.globalAlpha = z.borra
      ctx.drawImage(fonteBorrada(f), 0, 0, f.w, f.h)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
  }
  const borradas = new WeakMap<object, HTMLCanvasElement>()
  function fonteBorrada(f: Fonte) {
    let b = borradas.get(f.img as object)
    if (!b) {
      b = desfocada(f.img, f.w, f.h)
      borradas.set(f.img as object, b)
    }
    return b
  }

  // geração da transição em curso: todo passo assíncrono confere, depois de cada await, se ainda é a vez dele
  let geracao = 0
  const vale = (g: number) => vivo && g === geracao
  /** um passo velho (o explorador foi fechado ou outra transição começou) sai sem deixar a pintura por cima */
  function abandona(g: number) {
    if (pintandoG === g) pintaNoRelogio(null)
    if (!st.ocupado && st.estado === 'rua') pintura.style.zIndex = ''
  }
  let pintandoG = -1
  let pintando: (() => void) | null = null
  function pintaNoRelogio(fn: (() => void) | null) {
    pintandoG = fn ? geracao : -1
    if (pintando) gsap.ticker.remove(pintando)
    pintando = fn
    if (fn) gsap.ticker.add(fn)
  }

  /** o quadro final do zoom e onde a maquete entra de frente */
  function alvosDoZoom(i: number, f: Fonte, pt: { img: HTMLImageElement } | null) {
    if (pt) {
      const pw = pt.img.naturalWidth
      const ph = pt.img.naturalHeight
      return {
        q1: quadroJanela(f.janela, pw, ph, vp()),
        alvo: retPertoNaTela(pw, ph, vp()),
      }
    }
    const q1 = quadroJanelaSemPerto(f.janela, vp(), movel() ? 0.92 : 0.72)
    return { q1, alvo: retNaTela(q1, f.janela) }
  }

  // ---------- card e pontos ----------
  function entradaCard() {
    const t = gsap.timeline()
    t.fromTo(
      card,
      { autoAlpha: 0, x: movel() ? 0 : 56, y: movel() ? 24 : 0 },
      { autoAlpha: 1, x: 0, y: 0, duration: 0.55, ease: 'power3.out' },
      0,
    )
    t.fromTo([pontos3d, pontosFixos], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, ease: 'power1.out' }, 0.1)
    return t
  }
  const saidaCard = () =>
    gsap
      .timeline()
      .to(card, { autoAlpha: 0, x: movel() ? 0 : 32, duration: 0.3, ease: 'power2.in' }, 0)
      .to([pontos3d, pontosFixos], { autoAlpha: 0, duration: 0.25 }, 0)

  // ---------- a maquete 3D ----------
  function api() {
    return modo3d ? ponte.api() : null
  }
  function arcoPose(a: PoseApi, A: Pose, B: Pose, dur: number, ease = 'power2.inOut') {
    const p = { u: 0 }
    return gsap.to(p, {
      u: 1,
      duration: dur,
      ease,
      onUpdate: () => a.set(interpolaPose(A, B, p.u)),
    })
  }
  /** o modelo chegou depois da transição: dissolve sobre a imagem fixa, já na pose do corte */
  function assenta3d() {
    const a = ponte.api()
    if (!a || modo3d || st.ocupado || st.estado !== 'projeto') return
    const pc = poseDoCorte()
    a.set(pc)
    a.arrasto(pc)
    modo3d = true
    camProjeto.dataset.modo = '3d'
    host3d.style.visibility = 'visible'
    gsap.fromTo(host3d, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.inOut', onComplete: notifica })
    gsap.to(pontosFixos, { autoAlpha: 0, duration: 0.3 })
    gsap.to(pontos3d, { autoAlpha: 1, duration: 0.45, delay: 0.2 })
  }
  ponte.aoChegar(() => queueMicrotask(assenta3d))
  // o canvas caiu (contexto WebGL perdido): a planta volta à imagem fixa, com os pontos dela
  ponte.aoFalhar(() => {
    if (!modo3d) return
    modoMaquete(false)
    soltaInclinacao()
    ajustaCorte()
    gsap.set(pontos3d, { autoAlpha: 0 })
    if (st.estado === 'projeto' && !st.ocupado) gsap.set(pontosFixos, { autoAlpha: 1 })
    notifica()
  })

  // ---------- história e âncoras (Review Focus 3) ----------
  let empurrado = false
  let focoNaRua: string | null = null
  let ignoraPop = 0
  function empurra() {
    if (empurrado) return
    history.pushState({ ...(history.state ?? {}), [MARCA_HIST]: true }, '')
    empurrado = true
  }
  /** desfaz a entrada da história do explorador; resolve quando o navegador terminou */
  function desempilha(): Promise<void> {
    if (!empurrado) return Promise.resolve()
    empurrado = false
    if (!history.state?.[MARCA_HIST]) return Promise.resolve()
    ignoraPop++
    return new Promise((res) => {
      const fim = () => {
        removeEventListener('popstate', fim)
        clearTimeout(t)
        res()
      }
      const t = setTimeout(fim, 500)
      addEventListener('popstate', fim)
      history.back()
    })
  }
  function aoPop() {
    if (ignoraPop > 0) {
      ignoraPop--
      return
    }
    if (!empurrado) return
    // o voltar do navegador com o explorador aberto: volta à rua (na hora, se uma transição estiver rodando)
    empurrado = false
    if (st.ocupado) fechaJa()
    else if (st.estado !== 'rua') void executa({ tipo: 'voltar-tudo' })
  }

  let repassando = false
  function aoClicarLink(e: MouseEvent) {
    if (
      repassando ||
      (st.estado === 'rua' && !st.ocupado) ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey
    )
      return
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
    if (!a) return
    const u = new URL(a.href, location.href)
    if (u.origin !== location.origin || u.pathname !== location.pathname || !u.hash) return
    // âncora da página com o explorador aberto: fecha o explorador antes de rolar
    e.preventDefault()
    e.stopPropagation()
    fechaJa()
    // depois do popstate o navegador ainda restaura a rolagem da entrada; a âncora vai depois disso
    void desempilha()
      .then(() => new Promise((r) => setTimeout(r, 80)))
      .then(() => {
        repassando = true
        try {
          a.click()
        } finally {
          repassando = false
        }
      })
  }

  // ---------- transições ----------
  async function executa(ev: ExploradorEvento, arg?: { indice?: number; comodo?: RoomId }) {
    if (!vivo) return
    const r = exploradorReducer(st, ev)
    if (!r.transicao) return
    if (r.transicao === 'fecha') {
      fechaJa()
      return
    }
    // cada transição tem a sua geração: fechaJa (ou outra transição) invalida os passos assíncronos pendentes
    const g = ++geracao
    st = r.estado
    notifica()
    try {
      switch (r.transicao) {
        case 'entrar':
          await entrar(arg?.indice ?? 0)
          break
        case 'fotos':
          await irGaleria(arg?.comodo ?? comodoInicial())
          break
        case 'voltar-maquete':
          await voltarMaquete()
          break
        case 'voltar-rua':
          await voltarRua(true)
          break
        case 'sair':
          await sair()
          break
        case 'proximo':
          await proximo()
          break
      }
    } catch (err) {
      if (vivo && g === geracao) {
        console.warn('Transição do explorador interrompida; voltando à rua.', err)
        fechaJa()
        void desempilha()
      }
      return
    } finally {
      if (g === geracao) tlAtual = []
    }
    if (!vale(g) || st !== r.estado) return // fechado no meio (fechaJa) ou substituído
    st = exploradorReducer(st, { tipo: 'fim' }).estado
    notifica()
    depois(r.transicao)
  }

  /** o foco depois de cada transição */
  function depois(t: Transicao) {
    // a camada ativa deixa de ser inerte já (o React confirma o mesmo valor no próximo render)
    const ativa = st.estado === 'projeto' ? camProjeto : st.estado === 'galeria' ? camGaleria : null
    if (ativa) ativa.inert = false
    // o modelo chegou durante a transição: entra agora, por dissolve sobre a imagem fixa
    if (st.estado === 'projeto' && !modo3d && ponte.api()) queueMicrotask(assenta3d)
    if (focoNaRua) {
      const el = refs.raiz.querySelector<HTMLElement>(focoNaRua)
      focoNaRua = null
      if (el) {
        // o card e o alvo da rua deixam de ser inertes já (o React confirma no próximo render)
        el.closest<HTMLElement>('[inert]')?.removeAttribute('inert')
        el.removeAttribute('inert')
        // o card entra por fade (visibility: hidden no primeiro quadro): o foco vai depois de dois quadros
        requestAnimationFrame(() => requestAnimationFrame(() => el.focus({ preventScroll: true })))
      }
      return
    }
    if (t === 'entrar' || t === 'voltar-maquete') {
      if (t === 'entrar') titulo.focus({ preventScroll: true })
      else card.querySelector<HTMLElement>(`[data-comodo="${comodo}"]`)?.focus({ preventScroll: true })
    } else if (t === 'fotos') {
      abas.querySelector<HTMLElement>('[aria-current="true"]')?.focus({ preventScroll: true })
    }
  }

  // -- entrar --
  async function entrar(i: number) {
    const g = geracao
    indice = i
    comodo = null
    notifica()
    motor.abreExplorador()
    empurra()
    if (ponte.pode3d) ponte.pede()
    const pPerto = carregaPerto(i)
    gsap.set([card, pontos3d, pontosFixos], { autoAlpha: 0 })
    gsap.set(zoomCorte, { x: 0, y: 0, scale: 1 })
    modoMaquete(false)
    // a régua sai; o título e a dica já estão escondidos na frente
    gsap.to(uiRua(), { autoAlpha: 0, duration: 0.25, ease: 'power2.out' })
    await espera(0) // o React aplica o estado (o card do projeto certo) antes de medir
    if (!vale(g)) return abandona(g)
    ajustaCorte()

    // sem a janela ou a frente (dados incompletos), a entrada é o fade no lugar, como no movimento reduzido
    const f = fonteDe(i)
    if (reduzido || !f) {
      gsap.set(camProjeto, { autoAlpha: 0 })
      gsap.set([card, pontosFixos], { autoAlpha: 1 })
      await tl(
        registra(
          gsap.timeline().to(camProjeto, {
            autoAlpha: 1,
            duration: 0.45,
            ease: 'power1.inOut',
          }),
        ),
      )
      if (!vale(g)) return abandona(g)
      motor.poeFrente(i, 0)
      return
    }

    // a imagem de perto não segura o zoom: se não chegou em ~0,7 s, o zoom é suave sobre a frente
    const pt = await Promise.race([pPerto, espera(700).then(() => null)])
    if (!vale(g)) return abandona(g)
    const { q1, alvo } = alvosDoZoom(i, f, pt)
    const z: Z = { u: 0, escurece: 0, mira: 0, aPerto: 0, borra: 0 }
    const pinta = () => pintaZoom(f, pt, q1, z)
    pinta()
    pintura.style.zIndex = '7'
    motor.pintor.mostra(true)
    motor.poeFrente(i, 0)
    pintaNoRelogio(pinta)

    // 1. a mira: a fachada aproxima até a varanda, o resto escurece; a imagem de perto dissolve no fim
    const D = pt ? 1.25 : 0.9
    const t1 = registra(gsap.timeline())
    t1.to(z, { u: 1, duration: D, ease: 'power3.inOut' }, 0)
      .to(z, { escurece: 0.45, duration: 0.45, ease: 'power1.out' }, 0.06)
      .to(z, { mira: 1, duration: 0.25, ease: 'power1.out' }, 0.18)
    if (pt) t1.to(z, { aPerto: 1, duration: D * 0.36, ease: 'power1.inOut' }, D * 0.6)
    await tl(t1)
    if (!vale(g)) return abandona(g)

    // a maquete pode ter chegado durante o zoom; senão, a imagem fixa (e a 3D entra depois, por dissolve)
    const a = ponte.pode3d ? await ponte.espera(pt ? 450 : 300) : null
    if (!vale(g)) return abandona(g)
    const ci = inclinado(alvo)
    let A: Pose | null = null
    let B: Pose | null = null
    if (a) {
      A = poseFrente(alvo, vp())
      B = poseDoCorte()
      a.arrasto(null)
      a.set(A)
      modoMaquete(true)
    } else {
      preparaInclinacao(ci.origem)
      gsap.set(zoomCorte, ci.inclinado)
    }
    gsap.set(camProjeto, { autoAlpha: 1 })

    // 2. a imagem de perto desfoca e fica transparente sobre a maquete
    const t2 = registra(gsap.timeline())
    t2.to(z, { borra: 1, duration: 0.42, ease: 'power2.in' }, 0).to(pintura, { opacity: 0, duration: 0.42, ease: 'power2.in' }, 0)
    // 3. a câmera sobe até a vista do corte; o card entra
    const t3 = registra(gsap.timeline({ delay: 0.1 }))
    if (a && A && B) t3.add(arcoPose(a, A, B, 1.3), 0).add(entradaCard(), 0.8)
    else t3.to(zoomCorte, { ...ci.deitado, duration: 1.1, ease: 'power2.inOut' }, 0).add(entradaCard(), 0.7)
    await tl(t2)
    if (!vale(g)) return abandona(g)
    pintaNoRelogio(null)
    motor.pintor.mostra(false)
    pintura.style.zIndex = ''
    await tl(t3)
    if (!vale(g)) return abandona(g)
    if (a && B) a.arrasto(B)
    else soltaInclinacao()
  }

  // -- voltar à rua (e o começo do "Próximo projeto") --
  async function fechaMaquete(i: number) {
    const g = geracao
    const f = fonteDe(i)
    const pt = f ? await Promise.race([carregaPerto(i), espera(300).then(() => null)]) : null
    if (!vale(g)) return abandona(g)
    if (reduzido || !f) {
      motor.repouso(i)
      await tl(
        registra(
          gsap
            .timeline()
            .to(camProjeto, {
              autoAlpha: 0,
              duration: 0.45,
              ease: 'power1.inOut',
            })
            .to(uiRua(), { autoAlpha: 1, duration: 0.45 }, 0),
        ),
      )
      return
    }
    const { q1, alvo } = alvosDoZoom(i, f, pt)
    const ci = inclinado(alvo)
    registra(saidaCard())
    // 1. a câmera desce do corte até a varanda, de frente
    const a = api()
    if (a) {
      a.arrasto(null)
      registra(gsap.timeline().add(arcoPose(a, a.get(), poseFrente(alvo, vp()), 1.05)))
    } else {
      ajustaCorte()
      preparaInclinacao(ci.origem)
      gsap.set(zoomCorte, ci.deitado)
      registra(
        gsap.timeline().to(zoomCorte, {
          ...ci.inclinado,
          duration: 0.9,
          ease: 'power2.inOut',
          delay: 0.05,
        }),
      )
    }
    await espera(900)
    if (!vale(g)) return abandona(g)

    // 2. a imagem de perto volta por cima, do desfoque ao nítido; 3. a fachada recua até o repouso
    const z: Z = {
      u: 1,
      escurece: 0.45,
      mira: 0,
      aPerto: pt ? 1 : 0,
      borra: 1,
    }
    const pinta = () => pintaZoom(f, pt, q1, z)
    pinta()
    pintura.style.zIndex = '7'
    motor.pintor.mostra(true)
    gsap.set(pintura, { opacity: 0 })
    pintaNoRelogio(pinta)
    const t = registra(gsap.timeline())
    t.to(pintura, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0)
      .to(z, { borra: 0, duration: 0.4, ease: 'power2.out' }, 0.04)
      .call(
        () => {
          gsap.set(camProjeto, { autoAlpha: 0 })
          if (!modo3d) soltaInclinacao()
          pintura.style.zIndex = ''
        },
        undefined,
        0.42,
      )
      .to(z, { u: 0, duration: 0.95, ease: 'power3.inOut' }, 0.4)
      .to(z, { aPerto: 0, duration: 0.35, ease: 'power1.inOut' }, 0.45)
      .to(z, { escurece: 0, duration: 0.5, ease: 'power1.inOut' }, 0.6)
      .to(uiRua(), { autoAlpha: 1, duration: 0.45, ease: 'power2.out' }, 0.95)
    await tl(t)
    if (!vale(g)) return abandona(g)
    pintaNoRelogio(null)
  }

  async function voltarRua(comCard: boolean) {
    const g = geracao
    const i = indice!
    const voltaHist = desempilha()
    await fechaMaquete(i)
    if (!vale(g)) return abandona(g)
    await voltaHist
    if (!vale(g)) return abandona(g)
    a3dSolto()
    motor.fechaExplorador()
    indice = null
    if (comCard) {
      motor.mostraCard(i)
      // o foco volta a "Entrar no projeto" (no fim da transição, em depois())
      focoNaRua = `[data-card="${itens[i].id}"] button`
    }
  }
  /** da galeria direto à rua (voltar do navegador): fade curto no lugar, com a frente já no repouso por baixo */
  async function sair() {
    const g = geracao
    const i = indice!
    a3dSolto()
    motor.repouso(i)
    const t = registra(
      gsap
        .timeline()
        .to([camGaleria, camProjeto], { autoAlpha: 0, duration: 0.45, ease: 'power1.inOut' }, 0)
        .to(uiRua(), { autoAlpha: 1, duration: 0.45, ease: 'power2.out' }, 0.1),
    )
    await tl(t)
    if (!vale(g)) return abandona(g)
    soltaInclinacao()
    motor.fechaExplorador()
    indice = null
    comodo = null
    motor.mostraCard(i)
    focoNaRua = `[data-card="${itens[i].id}"] button`
  }

  function a3dSolto() {
    ponte.api()?.arrasto(null)
  }

  async function proximo() {
    const g = geracao
    const i = indice!
    const prox = i + 1
    await voltarRua(false)
    if (!vale(g) || prox >= itens.length) return
    await motor.caminhaAte(prox)
    // fechado durante a caminhada (âncora da nav, voltar do navegador): não abre nem foca nada
    if (!vale(g)) return
    if (itens[prox].entravel) {
      // a próxima tem projeto: entra (a fila é esta mesma transição, não um clique guardado)
      st = { estado: 'rua', ocupado: false }
      queueMicrotask(() => void executa({ tipo: 'entrar' }, { indice: prox }))
      return
    }
    // "Em breve": para em frente a ela, com o card (sem botão) e o foco no alvo da construção
    motor.mostraCard(prox)
    focoNaRua = '[data-rua-alvo]'
  }

  // -- galeria --
  /** "Ver fotos" abre pelo living (o cômodo da imagem de perto), como a galeria do Arbo */
  const comodoInicial = (): RoomId => {
    const cs = itens[indice!].projeto!.comodos
    return (cs.find((c) => c.id === 'living') ?? cs[0]).id
  }
  const projetoAtual = () => itens[indice!].projeto!
  const fotosDe = (c: RoomId): FotoRua[] => projetoAtual().comodos.find((x) => x.id === c)?.fotos ?? []
  let fotoAtual = 0 // qual dos dois <figure> está visível
  let trocando = false

  function poeFoto(el: HTMLElement, f: FotoRua, alt: string) {
    const img = el.querySelector<HTMLImageElement>('[data-foto-img]')!
    const fundo = el.querySelector<HTMLElement>('[data-foto-fundo]')!
    const { props } = getImageProps({
      src: f.src,
      width: f.width,
      height: f.height,
      alt,
      sizes: '100vw',
      quality: 75,
    })
    const retrato = f.height > f.width
    el.toggleAttribute('data-retrato', retrato)
    img.alt = alt
    img.sizes = props.sizes ?? '100vw'
    img.srcset = props.srcSet ?? ''
    img.src = props.src
    // o fundo desfocado só precisa de uma versão pequena da foto
    if (retrato) {
      const peq = getImageProps({
        src: f.src,
        width: 640,
        height: Math.round((640 * f.height) / f.width),
        alt: '',
        quality: 75,
      }).props
      fundo.style.backgroundImage = `url("${peq.src}")`
    } else fundo.style.backgroundImage = ''
    // a transição não espera a rede além disso: a foto aparece quando chegar (otimizador frio, rede lenta)
    return Promise.race([img.decode().catch(() => {}), espera(ESPERA_FOTO)])
  }
  const altDe = (c: RoomId, n: number) => {
    const nome = projetoAtual().comodos.find((x) => x.id === c)?.nome ?? ''
    const tot = fotosDe(c).length
    return `${nome}, ${projetoAtual().nome}${tot > 1 ? `, foto ${n + 1} de ${tot}` : ''}`
  }

  async function abreFoto(c: RoomId, n: number) {
    const el = fotos[fotoAtual]
    await poeFoto(el, fotosDe(c)[n], altDe(c, n))
    gsap.set(el, { autoAlpha: 1, scale: 1, zIndex: 2 })
    gsap.set(fotos[1 - fotoAtual], { autoAlpha: 0, zIndex: 1 })
    comodo = c
    foto = n
    notifica()
    // as outras fotos do cômodo já começam a chegar
    for (const f of fotosDe(c)) {
      const { props } = getImageProps({
        src: f.src,
        width: f.width,
        height: f.height,
        alt: '',
        sizes: '100vw',
        quality: 75,
      })
      const im = new Image()
      im.sizes = props.sizes ?? '100vw'
      im.srcset = props.srcSet ?? ''
      im.src = props.src
    }
  }

  /** troca de foto (ou de cômodo) por dissolve, as duas <figure> se alternando */
  let pendente: { c: RoomId; n: number } | null = null
  async function trocaFoto(c: RoomId, n: number) {
    if (st.estado !== 'galeria' || st.ocupado) return
    // no meio de um dissolve, fica só o último pedido (sem fila): ele roda quando o atual termina
    if (trocando) {
      pendente = { c, n }
      return
    }
    if (c === comodo && n === foto) return
    trocando = true
    try {
      const prox = fotos[1 - fotoAtual]
      const ant = fotos[fotoAtual]
      await poeFoto(prox, fotosDe(c)[n], altDe(c, n))
      if (!vivo || st.estado !== 'galeria') return
      fotoAtual = 1 - fotoAtual
      comodo = c
      foto = n
      notifica()
      gsap.set(prox, { zIndex: 2 })
      gsap.set(ant, { zIndex: 1 })
      const t = gsap.timeline()
      if (reduzido) t.fromTo(prox, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
      else t.fromTo(prox, { autoAlpha: 0, scale: 1.04 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'power2.out' })
      await tl(t)
      gsap.set(ant, { autoAlpha: 0 })
    } finally {
      trocando = false
    }
    const p = pendente
    pendente = null
    if (p && vivo) void trocaFoto(p.c, p.n)
  }
  function passo(d: 1 | -1) {
    if (!comodo) return
    const cs = projetoAtual().comodos
    let ci = cs.findIndex((x) => x.id === comodo)
    let n = foto + d
    if (n >= cs[ci].fotos.length) {
      ci = (ci + 1) % cs.length
      n = 0
    } else if (n < 0) {
      ci = (ci - 1 + cs.length) % cs.length
      n = cs[ci].fotos.length - 1
    }
    void trocaFoto(cs[ci].id, n)
  }

  async function irGaleria(c: RoomId) {
    const g = geracao
    fotoAtual = 0
    await abreFoto(c, 0)
    if (!vale(g)) return
    const el = fotos[fotoAtual]
    gsap.set(camGaleria, { autoAlpha: 0 })
    gsap.set([legenda, abas], { autoAlpha: 0 })
    const t = registra(gsap.timeline())
    const a = api()
    if (reduzido) {
      t.to(camGaleria, { autoAlpha: 1, duration: 0.45 }).set([legenda, abas], {
        autoAlpha: 1,
      })
    } else if (a) {
      // a câmera entra pelo vão sem teto até o enquadramento do cômodo; a foto dissolve quando os quadros coincidem
      a.arrasto(null)
      gsap.set(el, { scale: 1.04, transformOrigin: '50% 50%' })
      t.add(saidaCard(), 0)
        .add(arcoPose(a, a.get(), poseComodo(c, vp()), 1.7), 0)
        .to(camGaleria, { autoAlpha: 1, duration: 0.5, ease: 'power1.inOut' }, 1.2)
        .to(el, { scale: 1, duration: 1.1, ease: 'power3.out' }, 1.2)
        .fromTo(
          [legenda, abas],
          { autoAlpha: 0, y: 14 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            stagger: 0.08,
            ease: 'power3.out',
          },
          1.5,
        )
    } else {
      const [hx, hy] = pontoFixo(c)
      gsap.set(el, { scale: 1.08, transformOrigin: '50% 50%' })
      t.add(saidaCard(), 0)
        .to(
          zoomCorte,
          {
            x: W() / 2 - hx * ZOOM_FIXO,
            y: H() / 2 - hy * ZOOM_FIXO,
            scale: ZOOM_FIXO,
            duration: 1.0,
            ease: 'power2.inOut',
          },
          0,
        )
        .to(camGaleria, { autoAlpha: 1, duration: 0.55, ease: 'power1.inOut' }, 0.5)
        .to(el, { scale: 1, duration: 1.2, ease: 'power3.out' }, 0.5)
        .fromTo(
          [legenda, abas],
          { autoAlpha: 0, y: 14 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            stagger: 0.08,
            ease: 'power3.out',
          },
          0.95,
        )
    }
    await tl(t)
  }

  async function voltarMaquete() {
    const el = fotos[fotoAtual]
    const t = registra(gsap.timeline())
    const a = api()
    gsap.set(card, { autoAlpha: 0 })
    if (reduzido) {
      gsap.set(zoomCorte, { x: 0, y: 0, scale: 1 })
      t.to(camGaleria, { autoAlpha: 0, duration: 0.45 }).set([card, pontosFixos], { autoAlpha: 1 })
      await tl(t)
      return
    }
    if (a) {
      // o cômodo pode ter mudado nas abas: a volta parte do enquadramento do cômodo que está na tela
      const A = poseComodo(comodo!, vp())
      const B = poseDoCorte()
      a.set(A)
      t.to([legenda, abas], { autoAlpha: 0, duration: 0.25 }, 0)
        .to(camGaleria, { autoAlpha: 0, duration: 0.45, ease: 'power1.inOut' }, 0.05)
        .add(arcoPose(a, A, B, 1.6), 0.1)
        .add(entradaCard(), 1.1)
      await tl(t)
      a.arrasto(B)
    } else {
      ajustaCorte()
      const [hx, hy] = pontoFixo(comodo!)
      gsap.set(zoomCorte, {
        x: W() / 2 - hx * ZOOM_FIXO,
        y: H() / 2 - hy * ZOOM_FIXO,
        scale: ZOOM_FIXO,
      })
      t.to([legenda, abas], { autoAlpha: 0, duration: 0.25 }, 0)
        .to(el, { scale: 1.08, duration: 0.7, ease: 'power2.in' }, 0)
        .to(camGaleria, { autoAlpha: 0, duration: 0.5, ease: 'power1.inOut' }, 0.25)
        .to(zoomCorte, { x: 0, y: 0, scale: 1, duration: 1.05, ease: 'power3.out' }, 0.25)
        .add(entradaCard(), 0.7)
      await tl(t)
    }
    gsap.set(el, { scale: 1 })
  }

  /** volta à rua sem animação (âncora da nav, voltar do navegador no meio de uma transição) */
  function fechaJa() {
    geracao++ // os passos assíncronos da transição que estava rodando saem no próximo await
    for (const t of tlAtual) t.kill()
    tlAtual = []
    pintaNoRelogio(null)
    pintura.style.zIndex = ''
    // a caminhada do "Próximo projeto" termina já (a âncora repassada não pode encontrar a página travada)
    motor.terminaPasso()
    gsap.killTweensOf([
      camProjeto,
      camGaleria,
      card,
      pontos3d,
      pontosFixos,
      zoomCorte,
      legenda,
      abas,
      pintura,
      host3d,
      ...fotos,
      ...uiRua(),
    ])
    gsap.set([camProjeto, camGaleria], { autoAlpha: 0 })
    gsap.set(uiRua(), { autoAlpha: 1 })
    gsap.set(pintura, { opacity: 1 })
    soltaInclinacao()
    a3dSolto()
    modoMaquete(false)
    const tinha = indice !== null || st.estado !== 'rua' || st.ocupado
    st = EXPLORADOR_INICIAL
    indice = null
    comodo = null
    trocando = false
    pendente = null
    if (tinha) motor.fechaExplorador()
    notifica()
  }

  // ---------- teclado ----------
  function aoTeclar(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    if (st.estado === 'rua') return
    if (e.key === 'Escape') {
      e.preventDefault()
      void executa({ tipo: 'voltar' })
    } else if (st.estado === 'galeria' && !st.ocupado && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault()
      passo(e.key === 'ArrowRight' ? 1 : -1)
    }
  }

  // ---------- redimensionar ----------
  let rz = 0
  function aoRedimensionar() {
    cancelAnimationFrame(rz)
    rz = requestAnimationFrame(() => {
      if (st.ocupado || st.estado === 'rua') return
      ajustaCorte()
      const a = api()
      if (a && st.estado === 'projeto') {
        const pc = poseDoCorte()
        a.set(pc)
        a.arrasto(pc)
      } else if (a && st.estado === 'galeria' && comodo) a.set(poseComodo(comodo, vp()))
    })
  }

  addEventListener('keydown', aoTeclar, sinal)
  addEventListener('popstate', aoPop, sinal)
  addEventListener('resize', aoRedimensionar, sinal)
  document.addEventListener('click', aoClicarLink, {
    capture: true,
    signal: ctl.signal,
  })
  notifica()

  return {
    entrar: (i: number) => {
      if (!itens[i]?.entravel || motor.estado.animando) return
      void executa({ tipo: 'entrar' }, { indice: i })
    },
    fotos: (c?: RoomId) => void executa({ tipo: 'fotos' }, { comodo: c }),
    voltar: () => void executa({ tipo: 'voltar' }),
    proximo: () => void executa({ tipo: 'proximo' }),
    trocaComodo: (c: RoomId) => void trocaFoto(c, 0),
    passo,
    /** a imagem de perto do projeto em foco já pode vir (a construção parou na tela) */
    prepara: (i: number) => void carregaPerto(i),
    fechaJa,
    get estado() {
      return st
    },
    destroi() {
      vivo = false
      ctl.abort()
      for (const t of tlAtual) t.kill()
      pintaNoRelogio(null)
      ponte.aoChegar(null)
      ponte.aoFalhar(null)
      cancelAnimationFrame(rz)
      gsap.killTweensOf([camProjeto, camGaleria, card, pontos3d, pontosFixos, zoomCorte, legenda, abas, host3d, ...fotos])
    },
  }
}

export type Explorador = ReturnType<typeof criaExplorador>
