/**
 * Máquina da abertura (00 · Abertura, spec 2026-11-28 §5): funções puras, sem DOM.
 *
 * Todos os modos começam em `black`: a tela escura com "Amene" e a linha que corre (o carregador do Arbo).
 * O relógio segura no começo da fase seguinte até a vista geral da rua e as fontes chegarem (introClock).
 *
 *  full    → primeira visita da sessão: carregador, a rua escurecida aparece, as letras A·M·E·N·E caem
 *            sobre ela e se juntam no logo; o logo voa até o da barra do topo enquanto a rua sai do escuro (`voo`).
 *  short   → visitas seguintes na mesma sessão: carregador (curto, a imagem já está em cache), logo e um voo mais
 *            rápido.
 *  reduced → prefers-reduced-motion: carregador, logo com fade sobre a rua escurecida, fade de saída (sem voo).
 *
 * Tempos em segundos desde o início da abertura, sem contar a espera do carregador.
 */

export type IntroPhase = 'black' | 'letters' | 'logo' | 'voo' | 'done'
export type IntroMode = 'full' | 'short' | 'reduced'
export type IntroEvent = { type: 'tick'; t: number; mode: IntroMode } | { type: 'skip' }

export const PHASE_ORDER: readonly IntroPhase[] = ['black', 'letters', 'logo', 'voo', 'done']

const TIMELINES: Record<IntroMode, ReadonlyArray<{ phase: IntroPhase; at: number }>> = {
  full: [
    { phase: 'black', at: 0 },
    { phase: 'letters', at: 0.6 },
    { phase: 'logo', at: 4.0 },
    { phase: 'voo', at: 5.6 },
    { phase: 'done', at: 6.7 },
  ],
  short: [
    { phase: 'black', at: 0 },
    { phase: 'logo', at: 0.2 },
    { phase: 'voo', at: 1.1 },
    { phase: 'done', at: 1.85 },
  ],
  reduced: [
    { phase: 'black', at: 0 },
    { phase: 'logo', at: 0.2 },
    { phase: 'done', at: 1.4 },
  ],
}

/**
 * O voo do logo (fases `voo` → `done`): de onde até onde, em segundos da linha do tempo; `null` no modo sem voo.
 * O pouso é o próprio `done`: o logo chega, o do topo aparece e a camada sai no mesmo quadro.
 */
export function vooWindow(mode: IntroMode): { from: number; to: number } | null {
  const from = phaseStart(mode, 'voo')
  const to = phaseStart(mode, 'done')
  return from === undefined || to === undefined ? null : { from, to }
}

/** Atraso entre o fim do carregador e a primeira letra (a rua escurecida aparece antes). */
export const LETTERS_DELAY = 0.5

/** As letras do logo e o intervalo entre as quedas. */
export const INTRO_LETTERS = ['A', 'M', 'E', 'N', 'E'] as const
export const LETTER_INTERVAL = 0.35

/** Onde o relógio segura enquanto a rua e as fontes não chegaram: o começo da fase depois de `black`. */
export function holdPoint(mode: IntroMode): number {
  return TIMELINES[mode][1].at
}

/** reduced > short > full */
export function introMode(o: { seenThisSession: boolean; reducedMotion: boolean }): IntroMode {
  if (o.reducedMotion) return 'reduced'
  if (o.seenThisSession) return 'short'
  return 'full'
}

export function introTimeline(mode: IntroMode): Array<{ phase: IntroPhase; at: number }> {
  return TIMELINES[mode].map((s) => ({ ...s }))
}

/** Instante em que cada letra começa a cair (modo full). */
export function letterSchedule(): Array<{ letter: string; at: number }> {
  const start = TIMELINES.full.find((s) => s.phase === 'letters')!.at + LETTERS_DELAY
  return INTRO_LETTERS.map((letter, i) => ({ letter, at: start + i * LETTER_INTERVAL }))
}

/** Momento (s) em que a fase começa no modo dado; `undefined` se o modo não passa por ela. */
export function phaseStart(mode: IntroMode, phase: IntroPhase): number | undefined {
  return TIMELINES[mode].find((s) => s.phase === phase)?.at
}

/** Fase da linha do tempo no instante `t`. */
export function phaseAt(mode: IntroMode, t: number): IntroPhase {
  const tl = TIMELINES[mode]
  let phase = tl[0].phase
  // margem para o erro de ponto flutuante do relógio (ex.: 0,6 calculado como 0,5999…)
  for (const s of tl) if (t + 1e-9 >= s.at) phase = s.phase
  return phase
}

const rank = (p: IntroPhase) => PHASE_ORDER.indexOf(p)

/** `skip` leva qualquer fase a `done`; `tick` avança pela linha do tempo e nunca volta. */
export function introReducer(s: IntroPhase, e: IntroEvent): IntroPhase {
  if (e.type === 'skip') return 'done'
  const next = phaseAt(e.mode, e.t)
  return rank(next) > rank(s) ? next : s
}

// ── sessionStorage ───────────────────────────────────────────────────────

export const INTRO_SEEN_KEY = 'amene:intro-seen'
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

/** Já viu a abertura nesta sessão? Qualquer falha (modo privado, bloqueio) ⇒ não visto. */
export function readIntroSeen(storage: StorageLike | undefined | null): boolean {
  try {
    return storage?.getItem(INTRO_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

export function markIntroSeen(storage: StorageLike | undefined | null): void {
  try {
    storage?.setItem(INTRO_SEEN_KEY, '1')
  } catch {
    // armazenamento indisponível: a próxima visita só repete a versão completa
  }
}
