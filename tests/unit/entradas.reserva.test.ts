// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ESPERA_FONTES_MS, fontesProntas } from '@/components/revista/useEntradas'
import { estadoInicial, SOB_JS } from '@/components/revista/movimento'

describe('espera das fontes com teto', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('document.fonts.ready que nunca assenta: libera no teto', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise(() => {}) } })
    let livre = false
    fontesProntas().then(() => {
      livre = true
    })
    await vi.advanceTimersByTimeAsync(ESPERA_FONTES_MS - 10)
    expect(livre).toBe(false)
    await vi.advanceTimersByTimeAsync(20)
    expect(livre).toBe(true)
    expect(ESPERA_FONTES_MS).toBeLessThanOrEqual(1500)
  })

  it('fontes prontas antes: libera na hora', async () => {
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } })
    await expect(fontesProntas(60_000)).resolves.toBeUndefined()
  })

  it('fonts.ready rejeitado: libera mesmo assim', async () => {
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.reject(new Error('x')) } })
    await expect(fontesProntas(60_000)).resolves.toBeUndefined()
  })
})

describe('reserva só de CSS', () => {
  const css = readFileSync(path.resolve(__dirname, '../../src/app/globals.css'), 'utf8').replace(/\r\n/g, '\n')
  const bloco = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference) {\n  html[data-js] [data-entrada]'))

  it('a regra que esconde também revela em 6 s por animação', () => {
    expect(css).toMatch(/@keyframes entrada-revela\s*\{\s*to\s*\{\s*opacity:\s*1;?\s*\}\s*\}/)
    expect(bloco).toMatch(
      /html\[data-js\] \[data-entrada\]:not\(\[data-entrou\]\)\s*\{\s*opacity:\s*0;\s*animation:\s*entrada-revela 0s 6s forwards;/,
    )
  })

  it('peça assumida pelo JS desliga a reserva', () => {
    expect(bloco).toMatch(/\[data-entrada\]\[data-entrada-js\]:not\(\[data-entrou\]\)\s*\{\s*animation:\s*none;/)
  })

  it('estadoInicial marca a peça como assumida', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
    document.body.innerHTML = '<p data-entrada="p">texto</p>'
    const p = document.querySelector('p')!
    estadoInicial(p, 'p')
    expect(SOB_JS).toBe('data-entrada-js')
    expect(p.hasAttribute(SOB_JS)).toBe(true)
  })
})
