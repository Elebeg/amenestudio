'use client'

import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { gsap } from 'gsap'
import { startIntroClock, type IntroClock } from '@/lib/introClock'
import { useLenis } from '@/components/providers/SmoothScroll'
import { introMode, introReducer, markIntroSeen, readIntroSeen, type IntroMode } from '@/lib/introMachine'
import { FallingLetters } from './FallingLetters'
import { INTRO_LAYER_ID, setIntroGone, setIntroPhase } from './introStore'
import s from './intro.module.css'

/** Quanto tempo o carregador espera a vista geral da rua e as fontes (s); depois a abertura segue mesmo assim. */
const MAX_HOLD = 6
/** Nenhuma abertura passa disto, aconteça o que acontecer (ms). */
const FAILSAFE_MS = 20_000
/** Saídas: tempo até desmontar a camada (ms), igual às transições do CSS. */
const EXIT_MS = { skip: 420, natural: 900, fade: 650 } as const

type Exit = keyof typeof EXIT_MS

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/** Primeiro elemento focável da página fora da abertura (o que viria depois do botão). */
function firstFocusableAfterIntro(): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE))
  return all.find((el) => !el.closest('[data-intro-root]') && el.offsetParent !== null) ?? null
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
 * deixa aparecer atrás das letras e o clarão a revela.
 */
export function Intro() {
  const pathname = usePathname()
  const [active] = useState(() => pathname === '/')
  useEffect(() => {
    if (!active) {
      setIntroPhase('done')
      setIntroGone()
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
  const [skipped, setSkipped] = useState(false)
  const [gone, setGone] = useState(false)
  const clock = useRef(0)
  const ready = useRef(false)
  const button = useRef<HTMLButtonElement>(null)
  const lenis = useLenis()
  const done = phase === 'done'
  const exit: Exit | null = !done || !mode ? null : skipped ? 'skip' : mode === 'reduced' ? 'fade' : 'natural'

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

  // relógio: avança com o tempo dos quadros, segura no carregador até a rua ficar pronta e para
  // sozinho em `done` (sai do gsap.ticker e cancela o tempo-limite)
  const clockApi = useRef<IntroClock | null>(null)
  useEffect(() => {
    if (!mode || !cfg) return
    const c = startIntroClock({
      mode,
      frozen: cfg.frozen,
      ticker: gsap.ticker,
      isReady: () => ready.current,
      onTick: (t) => {
        clock.current = t
        dispatch({ type: 'tick', t, mode })
      },
      onFallback: () => {},
      onFailsafe: () => dispatch({ type: 'skip' }),
      maxHold: MAX_HOLD,
      failsafeMs: FAILSAFE_MS,
    })
    clockApi.current = c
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

  // saída: pulo (fade rápido), clarão (a luz se dissolve sobre a rua) ou fade simples (reduced)
  useEffect(() => {
    if (!exit) return
    const id = window.setTimeout(() => setGone(true), EXIT_MS[exit])
    return () => window.clearTimeout(id)
  }, [exit])

  const lenisRef = useRef(lenis)
  useEffect(() => {
    lenisRef.current = lenis
  }, [lenis])
  const layer = useRef<HTMLDivElement>(null)

  const skip = useCallback((moveFocus: boolean) => {
    // destrava a rolagem já neste evento: a mesma roda/toque que pula também rola a página
    lenisRef.current?.start()
    layer.current?.setAttribute('data-active', 'false')
    clockApi.current?.stop()
    setSkipped(true)
    dispatch({ type: 'skip' })
    const a = document.activeElement
    if (moveFocus || a === button.current) firstFocusableAfterIntro()?.focus()
  }, [])

  // Esc, Tab, roda do mouse, arrastar no toque ou teclas de rolagem pulam a abertura
  useEffect(() => {
    if (done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') skip(false)
      else if (e.key === 'Tab') {
        e.preventDefault()
        skip(true)
      } else if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'End', 'Home'].includes(e.key)) skip(false)
      else if (e.key === ' ' && e.target === document.body) skip(false)
    }
    const onWheel = () => skip(false)
    const onTouch = () => skip(false)
    window.addEventListener('keydown', onKey)
    // captura: roda antes do Lenis, que cancelaria o evento enquanto está parado
    const opts = { passive: true, capture: true } as const
    window.addEventListener('wheel', onWheel, opts)
    window.addEventListener('touchmove', onTouch, opts)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', onWheel, opts)
      window.removeEventListener('touchmove', onTouch, opts)
    }
  }, [done, skip])

  // camada fora do DOM: quem espera a abertura sair de vez (useIntroGone) pode seguir
  useEffect(() => {
    if (gone) setIntroGone()
  }, [gone])

  if (gone) return null
  return (
    <div data-intro-root className={s.root}>
      <button
        ref={button}
        type="button"
        className={s.skip}
        data-intro-skip
        data-live={mode ? 'true' : undefined}
        data-phase={phase}
        onClick={() => skip(true)}
      >
        Pular abertura
      </button>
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
          <style>{`#${INTRO_LAYER_ID},[data-intro-skip]{display:none!important}html{overflow:visible!important}`}</style>
        </noscript>
        {/* a rua escurecida por trás das letras: um véu sobre a própria primeira dobra */}
        <div className={s.veil} />
        <div className={s.loader} data-intro-loader>
          <span className={s.loaderMark}>Amene</span>
          <span className={s.loaderLine}>
            <i />
          </span>
        </div>
        {mode && <FallingLetters mode={mode} clock={clock} />}
        <div className={s.flash} />
      </div>
    </div>
  )
}
