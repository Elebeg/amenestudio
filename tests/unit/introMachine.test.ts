import { describe, expect, it } from 'vitest'
import {
  INTRO_LETTERS,
  INTRO_SEEN_KEY,
  introMode,
  introReducer,
  holdPoint,
  introTimeline,
  letterSchedule,
  markIntroSeen,
  phaseAt,
  readIntroSeen,
  vooWindow,
} from '@/lib/introMachine'

describe('introMode', () => {
  it('reduced vence tudo', () => {
    expect(introMode({ seenThisSession: true, reducedMotion: true })).toBe('reduced')
    expect(introMode({ seenThisSession: false, reducedMotion: true })).toBe('reduced')
  })
  it('short quando já viu nesta sessão', () => {
    expect(introMode({ seenThisSession: true, reducedMotion: false })).toBe('short')
  })
  it('full na primeira visita', () => {
    expect(introMode({ seenThisSession: false, reducedMotion: false })).toBe('full')
  })
})

describe('introTimeline', () => {
  it('full: carregador 0 · letters .6 · logo 4.0 · voo 5.6 · done 6.7', () => {
    expect(introTimeline('full')).toEqual([
      { phase: 'black', at: 0 },
      { phase: 'letters', at: 0.6 },
      { phase: 'logo', at: 4.0 },
      { phase: 'voo', at: 5.6 },
      { phase: 'done', at: 6.7 },
    ])
  })
  it('short: carregador 0 · logo .2 · voo 1.1 · done 1.85', () => {
    expect(introTimeline('short')).toEqual([
      { phase: 'black', at: 0 },
      { phase: 'logo', at: 0.2 },
      { phase: 'voo', at: 1.1 },
      { phase: 'done', at: 1.85 },
    ])
  })
  it('reduced: carregador 0 · logo .2 · done 1.4 (sem voo)', () => {
    expect(introTimeline('reduced')).toEqual([
      { phase: 'black', at: 0 },
      { phase: 'logo', at: 0.2 },
      { phase: 'done', at: 1.4 },
    ])
  })
  it('todo modo começa no carregador e segura no marco seguinte', () => {
    for (const m of ['full', 'short', 'reduced'] as const) {
      expect(introTimeline(m)[0].phase).toBe('black')
      expect(holdPoint(m)).toBe(introTimeline(m)[1].at)
    }
  })
})

describe('vooWindow', () => {
  it('o voo dura de 0,9 a 1,2 s na primeira visita e é mais curto na volta; não há voo com movimento reduzido', () => {
    const full = vooWindow('full')!
    const short = vooWindow('short')!
    expect(full.to - full.from).toBeGreaterThanOrEqual(0.9)
    expect(full.to - full.from).toBeLessThanOrEqual(1.2)
    expect(short.to - short.from).toBeLessThan(full.to - full.from)
    expect(vooWindow('reduced')).toBeNull()
  })
})

describe('letterSchedule', () => {
  it('A, M, E, N, E a cada .35 s, meio segundo depois do carregador sair', () => {
    expect(INTRO_LETTERS).toEqual(['A', 'M', 'E', 'N', 'E'])
    const s = letterSchedule()
    expect(s.map((x) => x.letter)).toEqual(['A', 'M', 'E', 'N', 'E'])
    s.forEach((x, i) => expect(x.at).toBeCloseTo(1.1 + i * 0.35, 6))
    // a última letra pousa (queda de .82 s + quique) antes do logo
    expect(s.at(-1)!.at + 0.82 + 0.55).toBeLessThan(4.0)
  })
})

describe('introReducer', () => {
  it('skip de qualquer fase → done', () => {
    for (const p of ['black', 'letters', 'logo', 'voo', 'done'] as const) {
      expect(introReducer(p, { type: 'skip' })).toBe('done')
    }
  })
  it('tick segue a linha do tempo', () => {
    expect(introReducer('black', { type: 'tick', t: 2, mode: 'full' })).toBe('letters')
    expect(introReducer('black', { type: 'tick', t: 99, mode: 'full' })).toBe('done')
    expect(introReducer('black', { type: 'tick', t: 0.3, mode: 'full' })).toBe('black')
    expect(introReducer('black', { type: 'tick', t: 0.6, mode: 'full' })).toBe('letters')
    expect(introReducer('black', { type: 'tick', t: 1.2, mode: 'short' })).toBe('voo')
    expect(introReducer('black', { type: 'tick', t: 0, mode: 'reduced' })).toBe('black')
    expect(introReducer('black', { type: 'tick', t: 0.2, mode: 'reduced' })).toBe('logo')
    expect(introReducer('logo', { type: 'tick', t: 1.4, mode: 'reduced' })).toBe('done')
  })
  it('nunca volta para trás (done continua done)', () => {
    expect(introReducer('done', { type: 'tick', t: 1, mode: 'full' })).toBe('done')
    expect(introReducer('logo', { type: 'tick', t: 2, mode: 'full' })).toBe('logo')
  })
})

describe('phaseAt', () => {
  it('antes do primeiro marco fica na primeira fase', () => {
    expect(phaseAt('full', -1)).toBe('black')
  })
})

describe('sessionStorage', () => {
  const mem = () => {
    const m = new Map<string, string>()
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    }
  }
  const broken = {
    getItem: () => {
      throw new Error('SecurityError')
    },
    setItem: () => {
      throw new Error('QuotaExceededError')
    },
  }
  it('chave amene:intro-seen', () => expect(INTRO_SEEN_KEY).toBe('amene:intro-seen'))
  it('lê e grava', () => {
    const s = mem()
    expect(readIntroSeen(s)).toBe(false)
    markIntroSeen(s)
    expect(readIntroSeen(s)).toBe(true)
  })
  it('falha ⇒ tratar como não visto, sem lançar', () => {
    expect(readIntroSeen(broken)).toBe(false)
    expect(() => markIntroSeen(broken)).not.toThrow()
    expect(readIntroSeen(undefined)).toBe(false)
  })
})
