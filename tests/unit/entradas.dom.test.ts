// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { divididasAgora, entra, estadoInicial, LETRAS_MAX } from '@/components/revista/movimento'

function reduzido(sim: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (q: string) => ({ matches: sim && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }),
  )
}

function monta(html: string) {
  document.body.innerHTML = html
  return document.body.firstElementChild as HTMLElement
}

describe('entra / estadoInicial (jsdom)', () => {
  beforeEach(() => reduzido(false))
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('movimento reduzido: não divide, mostra seco e marca data-entrou', () => {
    reduzido(true)
    const h = monta('<h2 data-entrada="h">Casas que respiram</h2>')
    estadoInicial(h, 'h')
    expect(h.style.opacity).toBe('0')
    const tl = entra(h, 'h')
    expect(h.innerHTML).toBe('Casas que respiram')
    expect(h.style.opacity).toBe('')
    expect(h.hasAttribute('data-entrou')).toBe(true)
    expect(tl.getChildren()).toHaveLength(0)
  })

  it('título: divide em letras no marco e reverte no fim', () => {
    const h = monta('<h2 data-entrada="h">Casa clara</h2>')
    estadoInicial(h, 'h')
    const tl = entra(h, 'h')
    expect(h.querySelectorAll('.rv-letra')).toHaveLength(9)
    expect(h.hasAttribute('data-entrou')).toBe(true)
    expect(divididasAgora()).toBe(1)
    tl.progress(1)
    expect(h.innerHTML).toBe('Casa clara')
    expect(h.getAttribute('style') ?? '').toBe('')
    expect(divididasAgora()).toBe(0)
  })

  it('título longo entra por palavra', () => {
    const texto = 'Uma casa pensada para durar gerações inteiras sem perder a calma'
    expect(texto.replace(/\s/g, '').length).toBeGreaterThan(LETRAS_MAX)
    const h = monta(`<h2 data-entrada="h">${texto}</h2>`)
    const tl = entra(h, 'h')
    expect(h.querySelectorAll('.rv-letra')).toHaveLength(0)
    expect(h.querySelectorAll('.rv-palavra').length).toBe(texto.split(' ').length)
    tl.kill() // morta no meio (desmontagem): a divisão também se desfaz
    expect(h.innerHTML).toBe(texto)
    expect(divididasAgora()).toBe(0)
  })

  it('foto: a moldura não se move, a imagem de dentro sim; corte posto e tirado', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = monta('<figure data-entrada="foto"><img alt=""></figure>')
    estadoInicial(f, 'foto')
    expect(warn).toHaveBeenCalled() // a moldura não cortava
    expect(f.style.overflow).toBe('hidden')
    expect(f.style.transform).toBe('')
    expect((f.firstElementChild as HTMLElement).style.transform).not.toBe('')
    entra(f, 'foto').progress(1)
    expect(f.style.overflow).toBe('')
    expect(f.style.opacity).toBe('')
    expect((f.firstElementChild as HTMLElement).style.transform).toBe('')
    warn.mockRestore()
  })
})
