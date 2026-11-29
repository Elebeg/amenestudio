import { afterEach, describe, expect, it, vi } from 'vitest'
import { ATRASO, CURVAS, DUR, ENTRADAS, ESCALONA } from '@/components/revista/movimento'
import { precarregaNoTempoLivre } from '@/components/revista/precarga'

describe('movimento: tempos da casa', () => {
  it('três durações, escalonamento e atraso exatos', () => {
    expect(DUR).toEqual({ curta: 0.45, media: 0.85, longa: 1.3 })
    expect(ESCALONA).toBe(0.09)
    expect(ATRASO).toBe(0.25)
  })

  it('cinco curvas nomeadas, todas definidas', () => {
    expect(Object.keys(CURVAS).sort()).toEqual(['in', 'io', 'lateral', 'mergulho', 'out'])
    for (const v of Object.values(CURVAS)) expect(v).toMatch(/\S/)
  })

  it('as seis entradas', () => {
    expect([...ENTRADAS]).toEqual(['h', 'italico', 'p', 'bloco', 'fio', 'foto'])
  })
})

/** Image e requestIdleCallback falsos: o teste dispara o tempo livre e as decodificações à mão. */
function ambiente() {
  const ociosos: Array<{ id: number; f: () => void }> = []
  let proximoId = 1
  const criadas: Array<{ src: string; resolve: () => void; reject: (e: unknown) => void }> = []
  class FakeImage {
    decoding = ''
    private _src = ''
    private ok!: () => void
    private falha!: (e: unknown) => void
    private promessa = new Promise<void>((ok, falha) => {
      this.ok = ok
      this.falha = falha
    })
    get src() {
      return this._src
    }
    set src(v: string) {
      this._src = v
      if (v) criadas.push({ src: v, resolve: this.ok, reject: this.falha })
    }
    decode() {
      return this.promessa
    }
  }
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('requestIdleCallback', (f: () => void) => {
    const id = proximoId++
    ociosos.push({ id, f })
    return id
  })
  vi.stubGlobal('cancelIdleCallback', (id: number) => {
    const i = ociosos.findIndex((o) => o.id === id)
    if (i >= 0) ociosos.splice(i, 1)
  })
  const tempoLivre = async () => {
    const o = ociosos.shift()
    o?.f()
    await Promise.resolve()
    return Boolean(o)
  }
  const assenta = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }
  return { ociosos, criadas, tempoLivre, assenta }
}

describe('precarregaNoTempoLivre', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('baixa e decodifica uma por vez, na ordem, só no tempo livre', async () => {
    const amb = ambiente()
    precarregaNoTempoLivre(['a.webp', 'b.webp', 'c.webp'])
    expect(amb.criadas).toHaveLength(0) // nada antes do tempo livre
    await amb.tempoLivre()
    expect(amb.criadas.map((c) => c.src)).toEqual(['a.webp'])
    expect(amb.ociosos).toHaveLength(0) // a próxima espera a decodificação desta
    amb.criadas[0].resolve()
    await amb.assenta()
    await amb.tempoLivre()
    amb.criadas[1].reject(new Error('rede')) // uma falha não para a fila
    await amb.assenta()
    await amb.tempoLivre()
    expect(amb.criadas.map((c) => c.src)).toEqual(['a.webp', 'b.webp', 'c.webp'])
    amb.criadas[2].resolve()
    await amb.assenta()
    expect(await amb.tempoLivre()).toBe(false) // fila vazia: nada agendado
  })

  it('ignora repetidas e vazias', async () => {
    const amb = ambiente()
    precarregaNoTempoLivre(['a.webp', '', 'a.webp', 'b.webp'])
    await amb.tempoLivre()
    amb.criadas[0].resolve()
    await amb.assenta()
    await amb.tempoLivre()
    amb.criadas[1].resolve()
    await amb.assenta()
    expect(await amb.tempoLivre()).toBe(false)
    expect(amb.criadas.map((c) => c.src)).toEqual(['a.webp', 'b.webp'])
  })

  it('para ao cancelar: cancela o tempo livre pendente e não pede a próxima', async () => {
    const amb = ambiente()
    const cancela = precarregaNoTempoLivre(['a.webp', 'b.webp'])
    await amb.tempoLivre()
    cancela()
    amb.criadas[0].resolve()
    await amb.assenta()
    expect(await amb.tempoLivre()).toBe(false)
    expect(amb.criadas.map((c) => c.src)).toEqual(['a.webp'])

    const cancela2 = precarregaNoTempoLivre(['x.webp'])
    expect(amb.ociosos).toHaveLength(1)
    cancela2()
    expect(amb.ociosos).toHaveLength(0)
    cancela2() // idempotente
  })

  it('sem requestIdleCallback usa setTimeout', async () => {
    vi.useFakeTimers()
    const amb = ambiente()
    vi.stubGlobal('requestIdleCallback', undefined)
    vi.stubGlobal('cancelIdleCallback', undefined)
    precarregaNoTempoLivre(['a.webp'])
    expect(amb.criadas).toHaveLength(0)
    vi.runOnlyPendingTimers()
    expect(amb.criadas.map((c) => c.src)).toEqual(['a.webp'])
    vi.useRealTimers()
  })

  it('com economia de dados não baixa nada', async () => {
    const amb = ambiente()
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    precarregaNoTempoLivre(['a.webp'])
    expect(await amb.tempoLivre()).toBe(false)
    expect(amb.criadas).toHaveLength(0)
  })
})
