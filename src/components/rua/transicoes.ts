// O explorador da rua: o estado `galeria` (as fotos do projeto, com o card ao lado) no mesmo palco da rua, e as
// transições entre a rua e ele. Porte do index.js / zoom.js / galeria.js do Arbo.
//
// Entrar (o "mergulho"):
//   1. a frente aproxima, pintada no canvas da caminhada quadro a quadro, até o andar do projeto, que fica aceso
//      (a versão acesa recortada por ele); o resto escurece, um contorno fino marca a varanda, e a imagem de perto
//      dissolve no mesmo lugar (alinhada a ela);
//   2. a imagem de perto (ou a frente, sem ela) aproxima mais um pouco e desfoca (um desfoque estático, pré-assado;
//      nada de animar `filter`), e a primeira foto do cômodo inicial dissolve por cima; o card entra ao lado.
// Voltar à rua faz o caminho inverso até a frente. Próximo projeto: volta à frente e entra no próximo andar com
// projeto (no mesmo prédio, direto; em outro prédio, depois de andar pela rua até ele).
// Movimento reduzido (ou dados incompletos): só fades.
import { gsap } from 'gsap'
import { getImageProps } from 'next/image'
import type { RoomId } from '@/content/projetos'
import type { ItemRua, FotoRua, ProjetoRua } from './itens'
import type { Motor } from './motor'
import { alinhaGeral, clamp, cobre, frenteNaGeral, interpola, retNaTela, type Quadro, type Ret, type Vista } from './palco'
import { retNaGeral } from './hover'
import { entradasDaRua, proximaEntrada } from './passeio'

// ---------------------------------------------------------------- máquina pura

export type EstadoExplorador = 'rua' | 'galeria'
export type ExploradorEstado = { estado: EstadoExplorador; ocupado: boolean }
export type ExploradorEvento =
  { tipo: 'entrar' } | { tipo: 'voltar' } | { tipo: 'voltar-tudo' } | { tipo: 'proximo' } | { tipo: 'fim' } | { tipo: 'fecha' }
export type Transicao = 'entrar' | 'voltar-rua' | 'proximo' | 'fecha'

export const EXPLORADOR_INICIAL: ExploradorEstado = {
  estado: 'rua',
  ocupado: false,
}

/**
 * Cada transição tem tempo fixo; enquanto ela roda (`ocupado`), toda entrada é descartada (sem fila: clique duplo,
 * Esc repetido). Só `fecha` (âncora da nav, voltar do navegador no meio de uma transição) interrompe: volta à rua
 * na hora. `voltar` (Esc, "Voltar à rua") e `voltar-tudo` (voltar do navegador) fazem o caminho inverso da entrada.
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
      return s.estado === 'rua' ? vai('galeria', 'entrar') : nada
    case 'proximo':
      return s.estado === 'galeria' ? vai('rua', 'proximo') : nada
    case 'voltar':
    case 'voltar-tudo':
      return s.estado === 'galeria' ? vai('rua', 'voltar-rua') : nada
  }
}

// ---------------------------------------------------------------- enquadramentos puros

/** o andar na imagem de perto (o `recorte`, em fração) em px dela */
const pertoPx = (recorte: Ret, pw: number, ph: number): Ret => ({
  x: recorte.x * pw,
  y: recorte.y * ph,
  w: recorte.w * pw,
  h: recorte.h * ph,
})

/** a imagem de perto parada: cobre a tela (centrada) */
const quadroPerto = (pw: number, ph: number, vp: Vista): Quadro => cobre(pw, ph, vp, 0.5, 0.5)

/**
 * Fim do zoom: a frente no quadro em que o alvo (o andar, px da frente) coincide com o mesmo andar na imagem de
 * perto (`recorte`, fração dela): mesmo centro e mesma área.
 */
export const quadroJanela = (alvo: Ret, recorte: Ret, pw: number, ph: number, vp: Vista): Quadro =>
  alinhaGeral(alvo, pertoPx(recorte, pw, ph), quadroPerto(pw, ph, vp))

/** a imagem de perto acompanhando a frente no quadro `qf` (pintadas juntas, quadro a quadro) */
export const pertoNaFrente = (alvo: Ret, recorte: Ret, pw: number, ph: number, qf: Quadro): Quadro =>
  frenteNaGeral(alvo, pertoPx(recorte, pw, ph), qf)

/** sem a imagem de perto (Review Focus 5): o alvo centrado, ocupando `frac` da largura (o zoom é suave sobre a frente) */
export function quadroJanelaSemPerto(alvo: Ret, vp: Vista, frac: number): Quadro {
  const s = Math.min((frac * vp.w) / alvo.w, (0.6 * vp.h) / alvo.h)
  return {
    x: vp.w / 2 - (alvo.x + alvo.w / 2) * s,
    y: vp.h / 2 - (alvo.y + alvo.h / 2) * s,
    s,
  }
}

/** o quadro `q` aproximado `k` vezes em torno do centro da tela (o mergulho, depois do zoom até a varanda) */
export function mergulha(q: Quadro, k: number, vp: Vista): Quadro {
  if (k === 1) return q
  const cx = vp.w / 2
  const cy = vp.h / 2
  return { x: cx - (cx - q.x) * k, y: cy - (cy - q.y) * k, s: q.s * k }
}

/** a ampliação máxima da fachada no zoom: pixels do dispositivo por pixel do original (acima disso, ela serrilha) */
export const LIMITE_AMPLIACAO = 1.6

/** a troca nunca vem antes de a fachada aproximar ao menos isto além do repouso (com densidade 2 ela já repousa além) */
export const FOLGA_REPOUSO = 1.1

/**
 * Até onde a fachada aguenta o zoom: o progresso `u` (0..1) do zoom em que ela chega a `limite` pixels do
 * dispositivo por pixel do original. `natural` é a largura (px) do original, `largura0` e `largura1` a largura com
 * que a imagem inteira é desenhada na tela (px CSS) no começo e no fim do zoom, e `dpr` a densidade do canvas. A
 * escala do zoom é interpolada em log (palco.ts: interpola), então a largura em `u` é largura0 * (largura1 /
 * largura0)^u. A imagem de perto tem de estar inteira por cima até esse ponto. 1 = a fachada aguenta o zoom todo.
 *
 * O limite é medido também contra o repouso: numa tela de densidade 2 a fachada parada já passa de `limite`, e a
 * troca então vem quando ela tiver aproximado `folga` vezes além do repouso (nunca em tempo zero, no primeiro quadro).
 */
export function progressoDoDissolve(
  natural: number,
  largura0: number,
  largura1: number,
  dpr: number,
  limite = LIMITE_AMPLIACAO,
  folga = FOLGA_REPOUSO,
): number {
  if (!(natural > 0 && largura0 > 0 && largura1 > 0 && dpr > 0)) return 1
  // a largura desenhada (px CSS) em que a troca tem de estar feita
  const alvo = Math.max((limite * natural) / dpr, largura0 * folga)
  if (largura1 <= alvo) return 1
  if (largura0 >= alvo) return 0
  return clamp(Math.log(alvo / largura0) / Math.log(largura1 / largura0), 0, 1)
}

/** o tempo (0..1) em que uma curva crescente `ease` chega a `v` (bissecção) */
export function tempoDaCurva(ease: (t: number) => number, v: number): number {
  let a = 0
  let b = 1
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2
    if (ease(m) < v) a = m
    else b = m
  }
  return (a + b) / 2
}

// ---------------------------------------------------------------- o explorador (imperativo)

export type ExploradorVisivel = {
  estado: EstadoExplorador
  ocupado: boolean
  /** o projeto aberto (índice em entradasDaRua) */
  projeto: number | null
  /** cômodo e foto na galeria */
  comodo: RoomId | null
  foto: number
}

export type ExploradorRefs = {
  raiz: HTMLElement
  galeria: HTMLElement
}

type Opcoes = {
  motor: Motor
  itens: ItemRua[]
  reduzido: boolean
  aoMudar: (v: ExploradorVisivel) => void
}

const NOITE = '#0f1620'
const MARCA_HIST = 'amene-explorador'
const ESPERA_FOTO = 2500 // ms
const MERGULHO = 1.12 // quanto a imagem de perto ainda aproxima enquanto a foto dissolve por cima
const CURVA_ZOOM = 'power3.inOut'
const DISSOLVE_PERTO = 0.45 // s: a fachada dissolvendo na imagem de perto (no máximo)
const TROCA_MIN = 0.35 // s: a troca (o dissolve e o desfoque do entorno) nunca é mais curta que isto
const DESFOCA_FACHADA = 0.35 // s: a fachada em volta da imagem de perto passa para a versão desfocada, até o limite
// o quadro final passa um pouco da tela: as bordas macias da imagem de perto saem dela antes de o zoom parar, e a
// versão inteira só entra quando as bordas já estão fora (nunca uma quina dura na tela)
const SOBRA_FINAL = 1.03
const MOVEL = '(max-width: 760px)'
// tela em pé (o tablet em retrato também): o card é uma faixa de ponta a ponta embaixo da foto (explorador.module.css)
const EM_PE = '(max-aspect-ratio: 1/1)'

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const tl = (t: gsap.core.Timeline) => t.then() as Promise<unknown>

/**
 * Desfoque estático: a imagem reduzida pela metade várias vezes e ampliada de volta em passos (pré-assado uma vez;
 * sem `filter`, que o Safari não tem no canvas, e nada de animar desfoque). `w` e `h` são o tamanho NATURAL da imagem
 * (o retângulo de origem do primeiro passo); `fundo` é quanto ela encolhe (o desfoque) e `topo` até onde volta.
 */
function desfocada(img: CanvasImageSource, w: number, h: number, fundo = 24, topo = 3): HTMLCanvasElement {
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
  while (sw > w / fundo) c = passo(sw / 2, sh / 2)
  while (sw < w / topo) c = passo(sw * 2, sh * 2)
  return c
}

/** a borda macia da imagem de perto: a fração da largura e da altura em que o alfa vai de 0 a 1 */
const BORDA_PERTO = 0.18

/**
 * A imagem com as bordas esfumadas, em resolução cheia: uma máscara de alfa estática (pré-assada uma vez num canvas
 * fora da tela), com a queda suave (smoothstep) em BORDA_PERTO de cada lado. Pintada alinhada à frente, ela se funde
 * no entorno sem quina dura.
 */
function esfumada(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-in'
  const rampa = (gr: CanvasGradient, f: number) => {
    // smoothstep em passos: a borda não tem degrau nem "joelho" visível
    const N = 8
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const a = t * t * (3 - 2 * t)
      gr.addColorStop(t * f, `rgba(0,0,0,${a})`)
      gr.addColorStop(1 - t * f, `rgba(0,0,0,${a})`)
    }
    g.fillStyle = gr
    g.fillRect(0, 0, c.width, c.height)
  }
  rampa(g.createLinearGradient(0, 0, c.width, 0), BORDA_PERTO)
  rampa(g.createLinearGradient(0, 0, 0, c.height), BORDA_PERTO)
  g.globalCompositeOperation = 'source-over'
  return c
}

/** quanto o entorno (a fachada desfocada, depois da troca) escurece, no máximo */
const ESCURECE_ENTORNO = 0.1

export function criaExplorador(refs: ExploradorRefs, op: Opcoes) {
  const { motor, itens, reduzido } = op
  const { galeria: camGaleria } = refs
  const mqMovel = matchMedia(MOVEL)
  const movel = () => mqMovel.matches
  const mqEmPe = matchMedia(EM_PE)
  /** o card entra por baixo (faixa embaixo da foto: celular e qualquer tela em pé) em vez de pela direita */
  const cardEmbaixo = () => movel() || mqEmPe.matches
  const pintura = motor.pintor.canvas
  const ctx = motor.pintor.ctx
  const entradas = entradasDaRua(itens)
  const projetoDe = (k: number): ProjetoRua => {
    const e = entradas[k]
    return itens[e.predio].projetos.find((p) => p.andar === e.andar)!
  }
  const predioDe = (k: number) => entradas[k].predio

  const q = <T extends Element = HTMLElement>(raiz: Element, sel: string) => raiz.querySelector<T>(sel)!
  const card = q(camGaleria, '[data-card-projeto]')
  const titulo = q(camGaleria, '[data-card-titulo]')
  const fotos = [...camGaleria.querySelectorAll<HTMLElement>('[data-foto]')]
  const legenda = q(camGaleria, '[data-legenda]')
  const abas = q(camGaleria, '[data-abas]')
  const uiRua = () => [...refs.raiz.querySelectorAll<HTMLElement>('[data-rua-regua]')]

  let st: ExploradorEstado = EXPLORADOR_INICIAL
  let projeto: number | null = null
  let comodo: RoomId | null = null
  let foto = 0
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
      projeto,
      comodo,
      foto,
    })
  }
  const vp = () => motor.vp()
  const registra = (t: gsap.core.Timeline) => {
    tlAtual.push(t)
    return t
  }

  gsap.set(camGaleria, { autoAlpha: 0 })

  // ---------- a imagem de perto ----------
  // as versões desfocada e de bordas macias são canvases fora da tela do tamanho da imagem (até 2560x1440, ~15 MB
  // cada): feitas na entrada, antes do primeiro quadro, e soltas (width = 0) quando a galeria abre e quando a rua
  // volta (liberaCanvases)
  type Perto = {
    img: HTMLImageElement
    borrada: HTMLCanvasElement | null
    suave: HTMLCanvasElement | null
    recorte: Ret
  }
  const pertos = new Set<Perto>()
  const borradaDe = (pt: Perto) => (pt.borrada ??= desfocada(pt.img, pt.img.naturalWidth, pt.img.naturalHeight))
  const suaveDe = (pt: Perto) => (pt.suave ??= esfumada(pt.img, pt.img.naturalWidth, pt.img.naturalHeight))
  const solta = (c: HTMLCanvasElement | null) => {
    if (c) c.width = c.height = 0
  }
  function liberaCanvases() {
    for (const pt of pertos) {
      solta(pt.borrada)
      solta(pt.suave)
      pt.borrada = null
      pt.suave = null
    }
    for (const c of borradas.values()) solta(c)
    for (const c of entornos.values()) solta(c)
    borradas.clear()
    entornos.clear()
  }
  const perto = new Map<number, Promise<Perto | null>>()
  function carregaPerto(k: number) {
    const p = entradas[k] ? projetoDe(k).perto : null
    if (!p) return Promise.resolve(null)
    let pr = perto.get(k)
    if (!pr) {
      const img = new Image()
      img.decoding = 'async'
      img.src = motor.url(p)
      pr = img.decode().then(
        () => {
          const pt: Perto = { img, borrada: null, suave: null, recorte: p.recorte }
          pertos.add(pt)
          return pt
        },
        () => null,
      )
      perto.set(k, pr)
    }
    return pr
  }

  // ---------- pintura do zoom (no canvas da caminhada) ----------
  type Fonte = {
    img: CanvasImageSource
    /** a versão acesa da mesma imagem: o andar do projeto fica aceso durante o zoom */
    acesa: CanvasImageSource | null
    w: number
    h: number
    q0: Quadro
    /** o alvo do zoom e o andar inteiro, nos px da imagem */
    janela: Ret
    andar: Ret
    /** quantos pixels de detalhe a imagem tem na largura (a carregada, ou o original de onde ela saiu, o menor) */
    natural: number
  }
  /** a imagem do prédio na tela (a frente, ou o recorte da vista geral sem ela) e o andar do projeto k nela */
  function fonteDe(k: number, acesa: HTMLImageElement | null): Fonte | null {
    const i = predioDe(k)
    const it = itens[i]
    const pj = projetoDe(k)
    const fr = motor.frente(i)
    if (fr) {
      const natural = Math.min(fr.img.naturalWidth || fr.f.width, fr.f.origem ?? Infinity)
      return { img: fr.img, acesa, w: fr.f.width, h: fr.f.height, q0: fr.q, janela: pj.alvo, andar: pj.ret, natural }
    }
    if (!it.frente) return null
    // sem a frente: o recorte da vista geral, com o andar levado a ela
    const pa = motor.parada(i)
    const gi = pa.img as HTMLImageElement
    return {
      natural: gi.naturalWidth || pa.w,
      img: pa.img,
      acesa,
      w: pa.w,
      h: pa.h,
      q0: pa.q,
      janela: retNaGeral(it.vistaGeral, it.frente.ret, pj.alvo),
      andar: retNaGeral(it.vistaGeral, it.frente.ret, pj.ret),
    }
  }
  /** a versão acesa da imagem que fonteDe usa (já carregada pelo convite; não segura a entrada) */
  const acesaDe = (k: number) =>
    Promise.race([motor.acesa(predioDe(k), !!motor.frente(predioDe(k))), espera(250).then(() => null)])

  type Z = {
    u: number
    escurece: number
    mira: number
    aPerto: number
    borra: number
    /** o mergulho: aproximação extra em torno do centro da tela, depois do zoom */
    k: number
    /** a fachada em volta da imagem de perto, passada à versão desfocada (além do limite de ampliação dela) */
    desfoca: number
  }

  /**
   * A troca da fachada pela imagem de perto no zoom de entrada (e, ao contrário, na volta): o progresso `u` em que a
   * fachada chega ao limite de ampliação (progressoDoDissolve, com a escala desenhada de verdade e a densidade do
   * canvas) e o tempo disso numa tl de duração D com a curva do zoom.
   */
  function troca(f: Fonte, q1: Quadro, D: number) {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const u = progressoDoDissolve(f.natural, f.w * f.q0.s, f.w * q1.s, dpr)
    const t = D * tempoDaCurva(gsap.parseEase(CURVA_ZOOM), u)
    const dur = clamp(t, TROCA_MIN, DISSOLVE_PERTO)
    return { u, t, dur, lnR: Math.log(q1.s / f.q0.s) }
  }

  /**
   * Na volta, o instante (s, na tl da volta) em que a fachada desce ao limite: o recuo (u de 1 a 0 em DV a partir de
   * 0,8 s) e o mergulho que ainda desfaz (k de MERGULHO a 1, de 0,3 a 1,2 s) somam na escala. Amostrado a 240 Hz.
   */
  function instanteDaVolta(uL: number, lnR: number, DV: number) {
    const e3 = gsap.parseEase(CURVA_ZOOM)
    const e2 = gsap.parseEase('power2.out')
    for (let t = 0.8; t <= 0.8 + DV; t += 1 / 240) {
      const u = 1 - e3(clamp((t - 0.8) / DV, 0, 1))
      const k = MERGULHO + (1 - MERGULHO) * e2(clamp((t - 0.3) / 0.9, 0, 1))
      if (u * lnR + Math.log(k) <= uL * lnR) return t
    }
    return 0.8 + DV
  }

  function pintaZoom(f: Fonte, pt: Perto | null, q1: Quadro, z: Z) {
    // resolução cheia o zoom todo (nada de canvas reduzido aqui: a fachada e a imagem de perto têm de ficar nítidas)
    const d = motor.pintor.mede(false)
    const V = vp()
    const qf = mergulha(interpola(f.q0, q1, z.u, V), z.k, V)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.fillStyle = NOITE
    ctx.fillRect(0, 0, pintura.width, pintura.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    // a imagem de perto, alinhada à fachada: quanto ela passa da tela decide se as bordas macias ainda aparecem
    let qp: Quadro | null = null
    let duro = 0 // 0 = a versão de bordas macias; 1 = a inteira (as bordas já saíram da tela)
    if (pt) {
      const pw = pt.img.naturalWidth
      const ph = pt.img.naturalHeight
      qp = pertoNaFrente(f.janela, pt.recorte, pw, ph, qf)
      const x1 = qp.x + pw * qp.s
      const y1 = qp.y + ph * qp.s
      // a versão inteira só entra com as quatro bordas já fora da tela (pela sobra do quadro final)
      const fora = Math.min(-qp.x, x1 - V.w, -qp.y, y1 - V.h)
      duro = clamp(fora / (((SOBRA_FINAL - 1) / 2.5) * Math.min(V.w, V.h)), 0, 1)
    }
    const desfoca = pt ? z.desfoca : 0
    // a imagem de perto inteira cobrindo a tela: a fachada nem é pintada
    const fachada = !(pt && z.aPerto >= 1 && duro >= 1)
    if (fachada) {
      if (desfoca < 1) {
        ctx.setTransform(d * qf.s, 0, 0, d * qf.s, d * qf.x, d * qf.y)
        ctx.drawImage(f.img, 0, 0, f.w, f.h)
      }
      if (f.acesa && desfoca < 1) {
        // o andar do projeto aceso (a original recortada por ele)
        const a = retNaTela(qf, f.andar)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.save()
        ctx.beginPath()
        ctx.rect(Math.round(a.x * d), Math.round(a.y * d), Math.round(a.w * d), Math.round(a.h * d))
        ctx.clip()
        ctx.setTransform(d * qf.s, 0, 0, d * qf.s, d * qf.x, d * qf.y)
        ctx.drawImage(f.acesa, 0, 0, f.w, f.h)
        ctx.restore()
      }
      if (desfoca > 0) {
        // além do limite, a fachada em volta da imagem de perto fica fora de foco (pré-assada; nada serrilha)
        ctx.setTransform(d * qf.s, 0, 0, d * qf.s, d * qf.x, d * qf.y)
        ctx.globalAlpha = desfoca
        ctx.drawImage(fonteEntorno(f), 0, 0, f.w, f.h)
        ctx.globalAlpha = 1
      }
      const r = retNaTela(qf, f.janela)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      // o resto da fachada escurece e a varanda continua acesa; depois da troca, o entorno inteiro fica quase com o
      // brilho da fachada (ESCURECE_ENTORNO, por igual: a imagem de perto é quem mostra a varanda)
      const fora = z.escurece * (1 - desfoca) + ESCURECE_ENTORNO * desfoca
      const dentro = ESCURECE_ENTORNO * desfoca
      if (fora > 0) {
        ctx.fillStyle = `rgba(4,7,12,${fora})`
        ctx.beginPath()
        ctx.rect(0, 0, pintura.width, pintura.height)
        ctx.rect(r.x * d, r.y * d, r.w * d, r.h * d)
        ctx.fill('evenodd')
      }
      if (dentro > 0) {
        ctx.fillStyle = `rgba(4,7,12,${dentro})`
        ctx.fillRect(r.x * d, r.y * d, r.w * d, r.h * d)
      }
      if (z.mira > 0) {
        ctx.globalAlpha = z.mira * (1 - z.aPerto)
        ctx.strokeStyle = 'rgba(239,235,229,0.92)'
        ctx.lineWidth = 1 * d
        ctx.strokeRect(Math.round(r.x * d) + 0.5, Math.round(r.y * d) + 0.5, Math.round(r.w * d), Math.round(r.h * d))
        ctx.globalAlpha = 1
      }
    }
    if (pt && qp && z.aPerto > 0) {
      const pw = pt.img.naturalWidth
      const ph = pt.img.naturalHeight
      ctx.setTransform(d * qp.s, 0, 0, d * qp.s, d * qp.x, d * qp.y)
      // enquanto as bordas dela estão na tela, a versão de bordas macias; quando passam da tela, a inteira
      const k = duro
      if (k < 1) {
        ctx.globalAlpha = z.aPerto
        ctx.drawImage(suaveDe(pt), 0, 0, pw, ph)
      }
      if (k > 0) {
        ctx.globalAlpha = z.aPerto * k
        ctx.drawImage(pt.img, 0, 0, pw, ph)
      }
      if (z.borra > 0) {
        ctx.globalAlpha = z.aPerto * z.borra
        ctx.drawImage(borradaDe(pt), 0, 0, pw, ph)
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
  const borradas = new Map<object, HTMLCanvasElement>()
  /**
   * A fachada desfocada. O desfoque parte do tamanho NATURAL da imagem: a carregada pode ser a de 1280 desenhada nos
   * 2560 px da frente (passar f.w como origem recortava só um quarto dela, ampliado, e o resto da tela ficava preto).
   */
  function fonteBorrada(f: Fonte) {
    let b = borradas.get(f.img as object)
    if (!b) {
      const el = f.img as HTMLImageElement
      b = desfocada(f.img, el.naturalWidth || f.w, el.naturalHeight || f.h)
      borradas.set(f.img as object, b)
    }
    return b
  }
  /** o entorno da imagem de perto depois da troca: a fachada só levemente fora de foco (sem lama nem breu) */
  const entornos = new Map<object, HTMLCanvasElement>()
  function fonteEntorno(f: Fonte) {
    let b = entornos.get(f.img as object)
    if (!b) {
      const el = f.img as HTMLImageElement
      b = desfocada(f.img, el.naturalWidth || f.w, el.naturalHeight || f.h, 8, 2)
      entornos.set(f.img as object, b)
    }
    return b
  }

  // geração da transição em curso: todo passo assíncrono confere, depois de cada await, se ainda é a vez dele
  let geracao = 0
  const vale = (g: number) => vivo && g === geracao
  /** um passo velho (o explorador foi fechado ou outra transição começou) sai sem deixar a pintura por cima */
  function abandona(g: number) {
    if (pintandoG === g) pintaNoRelogio(null)
    if (!st.ocupado && st.estado === 'rua') {
      pintura.style.zIndex = ''
      camGaleria.style.zIndex = ''
    }
  }
  let pintandoG = -1
  let pintando: (() => void) | null = null
  function pintaNoRelogio(fn: (() => void) | null) {
    pintandoG = fn ? geracao : -1
    if (pintando) gsap.ticker.remove(pintando)
    pintando = fn
    if (fn) gsap.ticker.add(fn)
  }

  /** o quadro final do zoom: o andar alinhado à imagem de perto, ou centrado na tela sem ela */
  function quadroFinal(f: Fonte, pt: Perto | null): Quadro {
    if (pt) return mergulha(quadroJanela(f.janela, pt.recorte, pt.img.naturalWidth, pt.img.naturalHeight, vp()), SOBRA_FINAL, vp())
    return quadroJanelaSemPerto(f.janela, vp(), movel() ? 0.92 : 0.72)
  }

  // ---------- card e legenda ----------
  // ao lado da foto o card entra pela direita; embaixo dela (celular, tela em pé), de baixo: nunca passa da tela
  function entradaCard() {
    const t = gsap.timeline()
    const embaixo = cardEmbaixo()
    t.fromTo(
      card,
      { autoAlpha: 0, x: embaixo ? 0 : 56, y: embaixo ? 24 : 0 },
      { autoAlpha: 1, x: 0, y: 0, duration: 0.55, ease: 'power3.out' },
      0,
    )
    return t
  }
  const saidaCard = () =>
    gsap.timeline().to(card, { autoAlpha: 0, x: cardEmbaixo() ? 0 : 32, duration: 0.3, ease: 'power2.in' }, 0)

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
  async function executa(ev: ExploradorEvento, arg?: { projeto?: number }) {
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
          await entrar(arg?.projeto ?? 0)
          break
        case 'voltar-rua':
          await voltarRua(true)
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
    // a galeria deixa de ser inerte já (o React confirma o mesmo valor no próximo render)
    if (st.estado === 'galeria') camGaleria.inert = false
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
    if (t === 'entrar') titulo.focus({ preventScroll: true })
  }

  // -- entrar --
  async function entrar(k: number) {
    const g = geracao
    const i = predioDe(k)
    zeraTroca()
    projeto = k
    comodo = null
    foto = 0
    notifica()
    motor.abreExplorador()
    empurra()
    const pPerto = carregaPerto(k)
    gsap.set([card, legenda, abas], { autoAlpha: 0 })
    // a régua sai; o título e a dica já estão escondidos na frente
    gsap.to(uiRua(), { autoAlpha: 0, duration: 0.25, ease: 'power2.out' })
    await espera(0) // o React aplica o estado (o card e as abas do projeto certo) antes de medir
    if (!vale(g)) return abandona(g)
    // a primeira foto do cômodo inicial já começa a chegar, durante o zoom
    fotoAtual = 0
    const pFoto = abreFoto(comodoInicial(), 0, g)
    const el = fotos[fotoAtual]

    // sem a frente (dados incompletos), a entrada é o fade no lugar, como no movimento reduzido
    const ac = reduzido ? null : await acesaDe(k)
    if (!vale(g)) return abandona(g)
    const f = fonteDe(k, ac)
    if (reduzido || !f) {
      await pFoto
      if (!vale(g)) return abandona(g)
      gsap.set([card, legenda, abas], { autoAlpha: 1 })
      gsap.set(el, { scale: 1 })
      await tl(registra(gsap.timeline().to(camGaleria, { autoAlpha: 1, duration: 0.45, ease: 'power1.inOut' })))
      if (!vale(g)) return abandona(g)
      motor.poeFrente(i, 0)
      return
    }

    // a imagem de perto não segura o zoom: se não chegou em ~0,7 s, o zoom é suave sobre a frente
    const pt = await Promise.race([pPerto, espera(700).then(() => null)])
    if (!vale(g)) return abandona(g)
    const q1 = quadroFinal(f, pt)
    const D = pt ? 1.25 : 0.9
    // a troca pela imagem de perto acontece antes de a fachada passar do limite de ampliação (e a desfocada que a
    // substitui em volta já fica pronta aqui, fora do zoom)
    const tr = pt ? troca(f, q1, D) : null
    if (tr && tr.u < 1) fonteEntorno(f)
    if (pt) {
      suaveDe(pt)
      borradaDe(pt)
    } else fonteBorrada(f)
    const z: Z = { u: 0, escurece: 0, mira: 0, aPerto: 0, borra: 0, k: 1, desfoca: 0 }
    const pinta = () => pintaZoom(f, pt, q1, z)
    pinta()
    pintura.style.zIndex = '7'
    motor.pintor.mostra(true)
    motor.poeFrente(i, 0)
    pintaNoRelogio(pinta)

    // 1. a mira: a fachada aproxima até o andar, o resto escurece; a imagem de perto dissolve por cima, inteira
    //    antes de a fachada passar do limite de ampliação, e o zoom segue nela (a fachada em volta, desfocada)
    const t1 = registra(gsap.timeline())
    t1.to(z, { u: 1, duration: D, ease: CURVA_ZOOM }, 0)
      .to(z, { escurece: 0.45, duration: 0.45, ease: 'power1.out' }, 0.06)
      .to(z, { mira: 1, duration: 0.25, ease: 'power1.out' }, 0.18)
    if (tr) {
      // a troca nunca em tempo zero: começa no primeiro quadro, no mais cedo, e dura ao menos TROCA_MIN
      t1.to(z, { aPerto: 1, duration: tr.dur, ease: 'power1.inOut' }, Math.min(D * 0.6, Math.max(0, tr.t - tr.dur)))
      if (tr.u < 1) {
        const ini = Math.max(0, tr.t - DESFOCA_FACHADA)
        t1.to(z, { desfoca: 1, duration: Math.max(TROCA_MIN, tr.t - ini), ease: 'power1.inOut' }, ini)
      }
    }
    await tl(t1)
    if (!vale(g)) return abandona(g)

    // a foto não segura a entrada além de ESPERA_FOTO (poeFoto): aparece quando chegar
    await pFoto
    if (!vale(g)) return abandona(g)

    // 2. o mergulho: a imagem de perto aproxima mais um pouco e desfoca; a foto dissolve por cima (a galeria fica
    //    acima da pintura até cobri-la), a legenda e as abas sobem e o card entra
    camGaleria.style.zIndex = '8'
    gsap.set(el, { scale: 1.08, transformOrigin: '50% 50%' })
    const t2 = registra(gsap.timeline())
    t2.to(z, { k: MERGULHO, duration: 1.0, ease: 'power2.in' }, 0)
      .to(z, { borra: 1, duration: 0.6, ease: 'power2.in' }, 0.1)
      .to(camGaleria, { autoAlpha: 1, duration: 0.55, ease: 'power1.inOut' }, 0.45)
      .to(el, { scale: 1, duration: 1.2, ease: 'power3.out' }, 0.45)
      .fromTo([legenda, abas], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out' }, 0.9)
      .add(entradaCard(), 1.0)
      .call(
        () => {
          // a galeria cobre a tela: a pintura sai de baixo dela (e os canvases fora da tela são soltos)
          pintaNoRelogio(null)
          motor.pintor.mostra(false)
          pintura.style.zIndex = ''
          camGaleria.style.zIndex = ''
          liberaCanvases()
        },
        undefined,
        1.0,
      )
    await tl(t2)
    if (!vale(g)) return abandona(g)
  }

  // -- voltar à rua (e o começo do "Próximo projeto") --
  async function fechaGaleria(k: number) {
    const g = geracao
    zeraTroca()
    const i = predioDe(k)
    const ac = reduzido ? null : await acesaDe(k)
    if (!vale(g)) return abandona(g)
    const f = fonteDe(k, ac)
    const pt = f ? await Promise.race([carregaPerto(k), espera(300).then(() => null)]) : null
    if (!vale(g)) return abandona(g)
    if (reduzido || !f) {
      motor.repouso(i)
      await tl(
        registra(
          gsap
            .timeline()
            .to(camGaleria, { autoAlpha: 0, duration: 0.45, ease: 'power1.inOut' })
            .to(uiRua(), { autoAlpha: 1, duration: 0.45 }, 0),
        ),
      )
      return
    }
    const el = fotos[fotoAtual]
    const q1 = quadroFinal(f, pt)
    // o caminho inverso: a pintura volta por baixo da galeria, no ponto em que a entrada a deixou
    // a mesma troca da entrada, ao contrário: a fachada só volta nítida quando o recuo a traz ao limite de ampliação
    const DV = 0.95
    const tr = pt ? troca(f, q1, DV) : null
    if (tr && tr.u < 1) fonteEntorno(f)
    if (pt) {
      suaveDe(pt)
      borradaDe(pt)
    }
    // a fachada volta nítida quando desce ao limite (com o mergulho ainda desfazendo), e sempre antes de a câmera parar
    const fimVolta = 0.8 + DV
    const tVolta = tr ? Math.min(instanteDaVolta(tr.u, tr.lnR, DV), fimVolta - DESFOCA_FACHADA) : 0.85
    const z: Z = { u: 1, escurece: 0.45, mira: 0, aPerto: pt ? 1 : 0, borra: 1, k: MERGULHO, desfoca: tr && tr.u < 1 ? 1 : 0 }
    const pinta = () => pintaZoom(f, pt, q1, z)
    pinta()
    camGaleria.style.zIndex = '8'
    pintura.style.zIndex = '7'
    motor.pintor.mostra(true)
    pintaNoRelogio(pinta)

    // 1. a foto dissolve, recuando, sobre a imagem de perto desfocada; 2. ela fica nítida e volta ao enquadramento
    //    da varanda; 3. a fachada recua até o repouso
    const t = registra(gsap.timeline())
    t.add(saidaCard(), 0)
      .to([legenda, abas], { autoAlpha: 0, duration: 0.25 }, 0)
      .to(el, { scale: 1.06, duration: 0.7, ease: 'power2.in' }, 0.1)
      .to(camGaleria, { autoAlpha: 0, duration: 0.5, ease: 'power1.inOut' }, 0.25)
      .to(z, { k: 1, duration: 0.9, ease: 'power2.out' }, 0.3)
      .to(z, { borra: 0, duration: 0.45, ease: 'power2.out' }, 0.4)
      .call(
        () => {
          camGaleria.style.zIndex = ''
          pintura.style.zIndex = ''
        },
        undefined,
        0.8,
      )
      .to(z, { u: 0, duration: DV, ease: CURVA_ZOOM }, 0.8)
      .to(z, { aPerto: 0, duration: tr ? tr.dur : 0.35, ease: 'power1.inOut' }, Math.min(Math.max(0.85, tVolta), fimVolta - (tr ? tr.dur : 0.35)))
      .to(z, { desfoca: 0, duration: DESFOCA_FACHADA, ease: 'power1.inOut' }, tVolta)
      .to(z, { escurece: 0, duration: 0.5, ease: 'power1.inOut' }, 1.0)
      .to(uiRua(), { autoAlpha: 1, duration: 0.45, ease: 'power2.out' }, 1.35)
    await tl(t)
    if (!vale(g)) return abandona(g)
    pintaNoRelogio(null)
    gsap.set(el, { scale: 1 })
    // de volta à rua: os canvases fora da tela são soltos (a próxima entrada os refaz)
    liberaCanvases()
  }

  async function voltarRua(comCard: boolean) {
    const g = geracao
    const k = projeto!
    const voltaHist = desempilha()
    await fechaGaleria(k)
    if (!vale(g)) return abandona(g)
    await voltaHist
    if (!vale(g)) return abandona(g)
    motor.fechaExplorador()
    projeto = null
    comodo = null
    if (comCard) {
      motor.mostraCard(k)
      // o foco volta a "Entrar no projeto" (no fim da transição, em depois())
      focoNaRua = `[data-card="${projetoDe(k).slug}"] button`
    }
  }

  /** "Próximo projeto": o próximo andar com projeto, no mesmo prédio ou no próximo prédio do passeio */
  async function proximo() {
    const g = geracao
    const k = projeto!
    const prox = proximaEntrada(entradas, k)
    await voltarRua(false)
    if (!vale(g) || prox === null) return
    // em outro prédio, anda pela rua até ele; no mesmo, entra direto
    if (predioDe(prox) !== predioDe(k)) await motor.caminhaAte(predioDe(prox))
    // fechado durante a caminhada (âncora da nav, voltar do navegador): não abre nem foca nada
    if (!vale(g)) return
    // a fila é esta mesma transição, não um clique guardado
    st = { estado: 'rua', ocupado: false }
    queueMicrotask(() => void executa({ tipo: 'entrar' }, { projeto: prox }))
  }

  // -- galeria --
  const projetoAtual = () => projetoDe(projeto!)
  /** a galeria abre no cômodo que a imagem de perto mostra, na primeira foto */
  const comodoInicial = (): RoomId => projetoAtual().comodoInicial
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

  /** a foto `n` do cômodo `c` no <figure> visível, sem animação (a entrada é que a dissolve) */
  async function abreFoto(c: RoomId, n: number, g: number) {
    const el = fotos[fotoAtual]
    await poeFoto(el, fotosDe(c)[n], altDe(c, n))
    if (!vale(g)) return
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
  /**
   * Toda transição (entrar, voltar, fechar) começa sem troca de foto em curso: a troca que estava esperando a foto
   * sai pela geração (vale(g)) e não pode deixar `trocando` preso, senão as setas e as abas param nas visitas
   * seguintes à galeria.
   */
  function zeraTroca() {
    trocando = false
    pendente = null
  }
  async function trocaFoto(c: RoomId, n: number) {
    if (st.estado !== 'galeria' || st.ocupado) return
    // no meio de um dissolve, fica só o último pedido (sem fila): ele roda quando o atual termina
    if (trocando) {
      pendente = { c, n }
      return
    }
    if (c === comodo && n === foto) return
    // a geração da galeria: um Esc (ou um fechamento) durante a espera da foto invalida a troca, que então não
    // mexe em nada (nem na galeria de uma entrada nova)
    const g = geracao
    trocando = true
    try {
      const prox = fotos[1 - fotoAtual]
      const ant = fotos[fotoAtual]
      await poeFoto(prox, fotosDe(c)[n], altDe(c, n))
      if (!vale(g) || st.estado !== 'galeria' || st.ocupado) return
      fotoAtual = 1 - fotoAtual
      comodo = c
      foto = n
      notifica()
      gsap.set(prox, { zIndex: 2 })
      gsap.set(ant, { zIndex: 1 })
      const t = registra(gsap.timeline())
      if (reduzido) t.fromTo(prox, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
      else t.fromTo(prox, { autoAlpha: 0, scale: 1.04 }, { autoAlpha: 1, scale: 1, duration: 0.8, ease: 'power2.out' })
      await tl(t)
      if (!vale(g)) return
      gsap.set(ant, { autoAlpha: 0 })
    } finally {
      if (g === geracao) trocando = false
    }
    const p = pendente
    pendente = null
    if (p && vale(g)) void trocaFoto(p.c, p.n)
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

  /** volta à rua sem animação (âncora da nav, voltar do navegador no meio de uma transição) */
  function fechaJa() {
    geracao++ // os passos assíncronos da transição que estava rodando saem no próximo await
    for (const t of tlAtual) t.kill()
    tlAtual = []
    pintaNoRelogio(null)
    pintura.style.zIndex = ''
    camGaleria.style.zIndex = ''
    // a caminhada do "Próximo projeto" termina já (a âncora repassada não pode encontrar a página travada)
    motor.terminaPasso()
    gsap.killTweensOf([camGaleria, card, legenda, abas, pintura, ...fotos, ...uiRua()])
    gsap.set(camGaleria, { autoAlpha: 0 })
    gsap.set(uiRua(), { autoAlpha: 1 })
    gsap.set(pintura, { opacity: 1 })
    const tinha = projeto !== null || st.estado !== 'rua' || st.ocupado
    st = EXPLORADOR_INICIAL
    projeto = null
    comodo = null
    zeraTroca()
    liberaCanvases()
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

  addEventListener('keydown', aoTeclar, sinal)
  addEventListener('popstate', aoPop, sinal)
  document.addEventListener('click', aoClicarLink, {
    capture: true,
    signal: ctl.signal,
  })
  notifica()

  return {
    /** entra no projeto k (índice em entradasDaRua) */
    entrar: (k: number) => {
      if (!entradas[k] || motor.estado.animando) return
      void executa({ tipo: 'entrar' }, { projeto: k })
    },
    voltar: () => void executa({ tipo: 'voltar' }),
    proximo: () => void executa({ tipo: 'proximo' }),
    trocaComodo: (c: RoomId) => void trocaFoto(c, 0),
    passo,
    /** as imagens de perto dos projetos do prédio i já podem vir (o prédio parou na tela) */
    prepara: (i: number) => entradas.forEach((e, k) => e.predio === i && void carregaPerto(k)),
    fechaJa,
    get estado() {
      return st
    },
    destroi() {
      vivo = false
      ctl.abort()
      for (const t of tlAtual) t.kill()
      pintaNoRelogio(null)
      gsap.killTweensOf([camGaleria, card, legenda, abas, ...fotos])
    },
  }
}

export type Explorador = ReturnType<typeof criaExplorador>
