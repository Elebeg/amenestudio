import { holdPoint, introReducer, type IntroMode, type IntroPhase } from './introMachine'

/** O que o relógio precisa de um "ticker" (gsap.ticker na página; falso nos testes). */
export type Ticker = {
  add: (cb: (time: number, deltaMs: number) => void) => void
  remove: (cb: (time: number, deltaMs: number) => void) => void
}

export type IntroClockOptions = {
  mode: IntroMode
  /** tempo congelado (revisão visual) ou null */
  frozen: number | null
  ticker: Ticker
  /** a vista geral da rua e as fontes já chegaram? */
  isReady: () => boolean
  onTick: (t: number, phase: IntroPhase) => void
  /** a rua não chegou dentro do tempo de espera: a abertura segue mesmo assim */
  onFallback: () => void
  /** tempo-limite absoluto (ms) atingido: encerrar a abertura */
  onFailsafe: () => void
  maxHold?: number
  failsafeMs?: number
  setTimer?: (cb: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
}

export type IntroClock = { stop: () => void; isRunning: () => boolean }

/**
 * Relógio da abertura: avança com o tempo dos quadros (passo limitado a 0,1 s, então uma aba em
 * segundo plano pausa a abertura), segura no carregador até a rua ficar pronta (no máximo `maxHold`)
 * e para sozinho, tirando-se do ticker e cancelando o tempo-limite, assim que chega a `done`.
 */
export function startIntroClock(o: IntroClockOptions): IntroClock {
  const maxHold = o.maxHold ?? 6
  const failsafeMs = o.failsafeMs ?? 20_000
  const setTimer = o.setTimer ?? ((cb: () => void, ms: number) => setTimeout(cb, ms))
  const clearTimer = o.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>))
  const holdAt = holdPoint(o.mode)
  let t = o.frozen ?? 0
  let hold = 0
  let fellBack = false
  let phase: IntroPhase = 'black'
  let running = true
  let timer: unknown = null

  const stop = () => {
    if (!running) return
    running = false
    o.ticker.remove(tick)
    if (timer !== null) clearTimer(timer)
    timer = null
  }

  function tick(_time: number, deltaMs: number) {
    if (!running) return
    if (o.frozen === null) {
      const dt = Math.min(Math.max(deltaMs, 0) / 1000, 0.1)
      if (t + dt >= holdAt && !o.isReady() && hold < maxHold) {
        hold += dt
        t = Math.max(t, holdAt - 1e-6) // para logo antes do marco: o carregador continua na tela
      } else t += dt
      if (hold >= maxHold && !o.isReady() && !fellBack) {
        fellBack = true
        o.onFallback()
      }
    }
    phase = introReducer(phase, { type: 'tick', t, mode: o.mode })
    o.onTick(t, phase)
    if (phase === 'done') stop()
  }

  tick(0, 0)
  if (running) {
    o.ticker.add(tick)
    if (o.frozen === null)
      timer = setTimer(() => {
        if (!running) return
        stop()
        o.onFailsafe()
      }, failsafeMs)
  }
  return { stop, isRunning: () => running }
}
