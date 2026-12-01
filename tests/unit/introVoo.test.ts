import { describe, expect, it } from 'vitest'
import { cubicBezier, vooEase, vooTransform } from '@/lib/introVoo'

describe('cubicBezier', () => {
  it('começa em 0, termina em 1 e é simétrica na curva do voo', () => {
    expect(vooEase(0)).toBe(0)
    expect(vooEase(1)).toBe(1)
    expect(vooEase(0.5)).toBeCloseTo(0.5, 5)
    expect(vooEase(0.25) + vooEase(0.75)).toBeCloseTo(1, 5)
    // lenta nas pontas
    expect(vooEase(0.1)).toBeLessThan(0.05)
  })
  it('linear quando os pontos de controle estão na diagonal', () => {
    const lin = cubicBezier(0.25, 0.25, 0.75, 0.75)
    for (const p of [0.1, 0.3, 0.6, 0.9]) expect(lin(p)).toBeCloseTo(p, 5)
  })
})

describe('vooTransform', () => {
  const de = { left: 400, top: 300, width: 600, height: 120 }
  const para = { left: 40, top: 29, width: 132, height: 26.4 }
  it('parte sem transformação', () => {
    const t = vooTransform(de, para, 0)
    expect(Math.abs(t.x) + Math.abs(t.y)).toBe(0)
    expect(t.scale).toBe(1)
  })
  it('pousa exatamente na caixa do topo (origem no canto superior esquerdo)', () => {
    const t = vooTransform(de, para, 1)
    expect(de.left + t.x).toBeCloseTo(para.left, 6)
    expect(de.top + t.y).toBeCloseTo(para.top, 6)
    expect(de.width * t.scale).toBeCloseTo(para.width, 6)
    expect(de.height * t.scale).toBeCloseTo(para.height, 6)
  })
  it('progresso fora de 0..1 fica preso nas pontas', () => {
    expect(vooTransform(de, para, 1.4)).toEqual(vooTransform(de, para, 1))
    expect(vooTransform(de, para, -1)).toEqual(vooTransform(de, para, 0))
  })
})
