import { describe, it, expect } from 'vitest'
import { ALTURA_MAX_PX, MOVEL_PX, sizesDaFoto } from '@/components/project/fila'

describe('sizesDaFoto', () => {
  it('no celular a foto ocupa a largura toda', () => {
    expect(sizesDaFoto({ width: 3000, height: 2000 }).startsWith(`(max-width: ${MOVEL_PX}px) 100vw, `)).toBe(true)
  })

  it('no computador é a largura na altura máxima da fila, na proporção natural', () => {
    expect(sizesDaFoto({ width: 3000, height: 2000 })).toBe(`(max-width: ${MOVEL_PX}px) 100vw, ${ALTURA_MAX_PX * 1.5}px`)
    expect(sizesDaFoto({ width: 2000, height: 3000 })).toBe(`(max-width: ${MOVEL_PX}px) 100vw, ${Math.round(ALTURA_MAX_PX / 1.5)}px`)
  })
})
