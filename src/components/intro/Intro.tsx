'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { gsap } from 'gsap'
import { startIntroClock } from '@/lib/introClock'
import { useLenis } from '@/components/providers/SmoothScroll'
import { introMode, introReducer, markIntroSeen, readIntroSeen, vooWindow, type IntroMode } from '@/lib/introMachine'
import { mixRgba, parseRgba, rgbaCss, vooEase, vooTransform, type Caixa, type Rgba } from '@/lib/introVoo'
import { FallingLetters } from './FallingLetters'
import { INTRO_LAYER_ID, marcaIntro, setIntroGone, setIntroPhase } from './introStore'
import s from './intro.module.css'

/** Quanto tempo o carregador espera a vista geral da rua e as fontes (s); depois a abertura segue mesmo assim. */
const MAX_HOLD = 6
/** Nenhuma abertura passa disto, aconteça o que acontecer (ms). */
const FAILSAFE_MS = 20_000
/**
 * Saídas: tempo até desmontar a camada (ms). `voo`: no quadro do pouso a camada já ficou invisível; `fade` (movimento
 * reduzido ou o tempo-limite): igual à transição do CSS.
 */
const EXIT_MS = { voo: 0, fade: 650 } as const

type Exit = keyof typeof EXIT_MS

/** Parte do voo em que a régua e a legenda somem (do progresso linear). */
const LEGENDA_SAI = 0.35

function caixa(r: DOMRect): Caixa {
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

/**
 * `?abertura=3` congela a abertura completa em 3 s (revisão visual e capturas de tela).
 * Só fora de produção, ou com NEXT_PUBLIC_INTRO_DEBUG definido no build.
 */
const INTRO_DEBUG = process.env.NODE_ENV !== 'production' || !!process.env.NEXT_PUBLIC_INTRO_DEBUG
function frozenTime(): number | null {
  if (!INTRO_DEBUG) return null
  const v = new URLSearchParams(window.location.search).get('abertura')
  if (v === null) return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * A rua está pronta para aparecer: a vista geral (o <img> da primeira dobra, `data-rua-geral`) decodificada e as
 * fontes carregadas. Sem a rua no DOM, só as fontes.
 */
function waitStreet(signal: AbortSignal): Promise<void> {
  const img = document.querySelector<HTMLImageElement>('img[data-rua-geral]')
  let image: Promise<void> = Promise.resolve()
  if (img && img.complete && img.naturalWidth > 0) image = img.decode().catch(() => {})
  else if (img && !img.complete)
    image = new Promise<void>((res) => {
      img.addEventListener('load', () => void img.decode().catch(() => {}).then(() => res()), { once: true, signal })
      img.addEventListener('error', () => res(), { once: true, signal })
    })
  const fonts = document.fonts ? document.fonts.ready.then(() => {}) : Promise.resolve()
  return Promise.all([image, fonts]).then(() => {})
}

/**
 * 00 · Abertura. Camada por cima do site, que existe inteiro no HTML desde o primeiro byte.
 * Só na home e só na primeira carga do documento (navegar de volta para a home não repete).
 * Por baixo dela está a própria rua (a primeira dobra): o carregador a cobre por inteiro, depois um véu escuro a
 * deixa aparecer atrás das letras. No fim o logo voa até o logotipo da barra do topo enquanto o véu some.
 */
export function Intro() {
  const pathname = usePathname()
  const [active] = useState(() => pathname === '/')
  useEffect(() => {
    if (!active) {
      setIntroPhase('done')
      setIntroGone()
      marcaIntro('pronta')
    }
  }, [active])
  if (!active) return null
  return <IntroRun />
}

type IntroConfig = { mode: IntroMode; frozen: number | null }

function sessionStore(): Storage | undefined {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}

let config: IntroConfig | null = null
/** Modo: decidido uma vez por carga do documento, só no cliente. */
function readConfig(): IntroConfig {
  if (config) return config
  const frozen = frozenTime()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const mode = frozen !== null ? 'full' : introMode({ seenThisSession: readIntroSeen(sessionStore()), reducedMotion: reduced })
  return (config = { mode, frozen })
}
const noSubscribe = () => () => {}

function IntroRun() {
  // null no servidor e na hidratação: a camada nasce escura, com o carregador
  const cfg = useSyncExternalStore(noSubscribe, readConfig, () => null)
  const mode = cfg?.mode ?? null
  const [phase, dispatch] = useReducer(introReducer, 'black')
  const [streetReady, setStreetReady] = useState(false)
  const [pousou, setPousou] = useState(false)
  const [gone, setGone] = useState(false)
  const clock = useRef(0)
  const ready = useRef(false)
  const layer = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  /** o voo: `quadro` é chamado pelo relógio a cada tique; `pousa` encerra um voo começado (null sem voo) */
  const voo = useRef<{ quadro: (t: number) => void; pousa: () => void } | null>(null)
  const lenis = useLenis()
  const done = phase === 'done'
  const exit: Exit | null = !done || !mode ? null : pousou ? 'voo' : 'fade'

  // o logotipo do topo fica escondido (CSS do Header) até o pouso, ou até a abertura sair de qualquer jeito
  useEffect(() => {
    marcaIntro('abrindo')
    return () => marcaIntro('pronta')
  }, [])
  useEffect(() => {
    if (done) marcaIntro('pronta')
  }, [done])

  // a visita conta como vista assim que a abertura começa (recarregar → versão curta)
  useEffect(() => {
    if (cfg && cfg.frozen === null) markIntroSeen(sessionStore())
  }, [cfg])

  // a rua e as fontes: o carregador fica até elas chegarem
  useEffect(() => {
    if (!mode) return
    const ctl = new AbortController()
    void waitStreet(ctl.signal).then(() => {
      if (ctl.signal.aborted) return
      ready.current = true
      setStreetReady(true)
    })
    return () => ctl.abort()
  }, [mode])

  // o voo (FLIP): o logo do centro vai até a caixa do logotipo do topo, medida quando o voo começa (e de novo se a
  // janela mudar de tamanho ou as fontes trocarem); ao mesmo tempo o véu sobre a rua some. Posicionado pelo relógio,
  // como as letras: `?abertura=6.2` congela o meio do voo. No pouso, no mesmo quadro: o logo do centro some e o do
  // topo aparece (html[data-intro=pronta]). A cor (e a sombra) do logo também vai até a do topo: com a página rolada
  // a barra é de papel e o logo do topo é tinta, não creme.
  useEffect(() => {
    const janela = mode ? vooWindow(mode) : null
    const root = layer.current
    const v = veil.current
    const word = root?.querySelector<HTMLElement>('[data-logo-voo]')
    if (!janela || !root || !v || !word) return
    const legenda = root.querySelector<HTMLElement>('[data-legenda]')
    let de: Caixa | null = null
    let para: Caixa | null = null
    let corDe: Rgba | null = null
    let corPara: Rgba | null = null
    let sombraPara = 1
    let veuBase = 0
    let comecou = false
    let fim = false
    const mede = () => {
      const alvo = document.querySelector<HTMLElement>('[data-logo-topo]')
      const antes = word.style.transform
      word.style.transform = 'none'
      de = caixa(word.getBoundingClientRect())
      word.style.transform = antes
      para = alvo ? caixa(alvo.getBoundingClientRect()) : null
      if (!corDe) {
        const cor = word.style.color
        word.style.color = ''
        corDe = parseRgba(getComputedStyle(word).color)
        word.style.color = cor
      }
      const st = alvo ? getComputedStyle(alvo) : null
      corPara = st ? parseRgba(st.color) : null
      sombraPara = st && st.textShadow !== 'none' ? 1 : 0
    }
    const remede = () => {
      de = null
    }
    const quadro = (t: number) => {
      if (fim || t < janela.from) return
      if (!comecou) {
        comecou = true
        veuBase = parseFloat(getComputedStyle(v).opacity) || 0
        // o véu passa a ser do voo: sem a transição do CSS disputando com os quadros
        v.style.transition = 'none'
        word.style.willChange = 'transform'
        marcaIntro('voando')
        window.addEventListener('resize', remede)
        void document.fonts?.ready.then(remede)
      }
      if (!de) mede()
      const p = Math.min((t - janela.from) / (janela.to - janela.from), 1)
      const e = vooEase(p)
      if (de && para) {
        const { x, y, scale } = vooTransform(de, para, p)
        word.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
      }
      if (corDe && corPara) word.style.color = rgbaCss(mixRgba(corDe, corPara, e))
      word.style.setProperty('--sombra', String(1 + (sombraPara - 1) * e))
      v.style.opacity = String(veuBase * (1 - e))
      if (legenda) legenda.style.opacity = String(Math.max(0, 1 - p / LEGENDA_SAI))
      if (p >= 1) {
        fim = true
        word.style.opacity = '0'
        marcaIntro('pronta')
        setPousou(true)
      }
    }
    voo.current = {
      quadro,
      // o voo já começou e precisa acabar agora (tempo-limite): pousa direto, sem dois logos na tela
      pousa: () => {
        if (comecou && !fim) quadro(janela.to)
      },
    }
    return () => {
      voo.current = null
      window.removeEventListener('resize', remede)
      // os estilos do voo saem com ele (no Fast Refresh o efeito roda de novo sobre o mesmo DOM)
      if (!comecou) return
      v.style.transition = ''
      v.style.opacity = ''
      for (const prop of ['transform', 'opacity', 'will-change', 'color', '--sombra']) word.style.removeProperty(prop)
      legenda?.style.removeProperty('opacity')
    }
  }, [mode])

  // relógio: avança com o tempo dos quadros, segura no carregador até a rua ficar pronta e para
  // sozinho em `done` (sai do gsap.ticker e cancela o tempo-limite)
  useEffect(() => {
    if (!mode || !cfg) return
    const c = startIntroClock({
      mode,
      frozen: cfg.frozen,
      ticker: gsap.ticker,
      isReady: () => ready.current,
      onTick: (t) => {
        clock.current = t
        // o voo antes da fase: o pouso (logo trocado) e o `done` saem no mesmo tique
        voo.current?.quadro(t)
        dispatch({ type: 'tick', t, mode })
      },
      // tempo-limite: se o voo já começou, pousa primeiro; senão, o fade simples
      onFailsafe: () => {
        voo.current?.pousa()
        dispatch({ type: 'skip' })
      },
      maxHold: MAX_HOLD,
      failsafeMs: FAILSAFE_MS,
    })
    return () => c.stop()
  }, [mode, cfg])

  // fase compartilhada (o botão do WhatsApp espera por ela)
  useEffect(() => {
    setIntroPhase(phase)
  }, [phase])

  // rolagem parada durante a abertura
  useEffect(() => {
    if (!lenis) return
    if (done) lenis.start()
    else lenis.stop()
  }, [lenis, done])

  // saída: depois do pouso a camada sai do DOM; sem voo, depois do fade
  useEffect(() => {
    if (!exit) return
    const id = window.setTimeout(() => setGone(true), EXIT_MS[exit])
    return () => window.clearTimeout(id)
  }, [exit])

  // camada fora do DOM: quem espera a abertura sair de vez (useIntroGone) pode seguir
  useEffect(() => {
    if (gone) setIntroGone()
  }, [gone])

  if (gone) return null
  return (
    <div data-intro-root className={s.root}>
      <div
        id={INTRO_LAYER_ID}
        ref={layer}
        className={s.layer}
        aria-hidden="true"
        data-live={mode ? 'true' : undefined}
        data-active={done ? 'false' : 'true'}
        data-mode={mode ?? undefined}
        data-phase={phase}
        data-exit={exit ?? undefined}
        data-street-ready={streetReady}
      >
        <noscript>
          <style>{`#${INTRO_LAYER_ID}{display:none!important}html{overflow:visible!important}`}</style>
        </noscript>
        {/* a rua escurecida por trás das letras: um véu sobre a própria primeira dobra */}
        <div ref={veil} className={s.veil} />
        <div className={s.loader} data-intro-loader>
          <span className={s.loaderMark}>Amene</span>
          <span className={s.loaderLine}>
            <i />
          </span>
        </div>
        {mode && <FallingLetters mode={mode} clock={clock} />}
      </div>
    </div>
  )
}
