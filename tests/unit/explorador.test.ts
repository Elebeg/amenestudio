import { describe, it, expect } from 'vitest'
import {
  EXPLORADOR_INICIAL,
  PERTO_JANELA,
  exploradorReducer,
  janelaNaGeral,
  pertoNaFrente,
  quadroJanela,
  quadroJanelaSemPerto,
  retPertoNaTela,
  type ExploradorEstado,
} from '@/components/rua/transicoes'
import { cobre, retNaTela } from '@/components/rua/palco'
import { itensDaRua } from '@/components/rua/itens'

const rua: ExploradorEstado = EXPLORADOR_INICIAL
const projeto: ExploradorEstado = { estado: 'projeto', ocupado: false }
const galeria: ExploradorEstado = { estado: 'galeria', ocupado: false }

describe('exploradorReducer', () => {
  it('entra só a partir da rua e fica ocupado até o fim da transição', () => {
    const r = exploradorReducer(rua, { tipo: 'entrar' })
    expect(r.transicao).toBe('entrar')
    expect(r.estado).toEqual({ estado: 'projeto', ocupado: true })
    expect(exploradorReducer(projeto, { tipo: 'entrar' }).transicao).toBeNull()
    expect(exploradorReducer(galeria, { tipo: 'entrar' }).transicao).toBeNull()
  })

  it('ocupado: tudo é descartado (clique duplo, Esc repetido), menos o fim e o fechamento imediato', () => {
    const ocupado = { estado: 'projeto', ocupado: true } as const
    for (const tipo of ['entrar', 'fotos', 'voltar', 'voltar-tudo', 'proximo'] as const) {
      const r = exploradorReducer(ocupado, { tipo })
      expect(r.transicao).toBeNull()
      expect(r.estado).toBe(ocupado)
    }
    expect(exploradorReducer(ocupado, { tipo: 'fim' }).estado).toEqual({ estado: 'projeto', ocupado: false })
    const f = exploradorReducer(ocupado, { tipo: 'fecha' })
    expect(f.transicao).toBe('fecha')
    expect(f.estado).toEqual(rua)
  })

  it('voltar sobe um nível: galeria → projeto → rua; na rua não faz nada', () => {
    expect(exploradorReducer(galeria, { tipo: 'voltar' })).toEqual({ estado: { estado: 'projeto', ocupado: true }, transicao: 'voltar-maquete' })
    expect(exploradorReducer(projeto, { tipo: 'voltar' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'voltar-rua' })
    expect(exploradorReducer(rua, { tipo: 'voltar' }).transicao).toBeNull()
  })

  it('fotos e próximo projeto só a partir do projeto', () => {
    expect(exploradorReducer(projeto, { tipo: 'fotos' }).transicao).toBe('fotos')
    expect(exploradorReducer(galeria, { tipo: 'fotos' }).transicao).toBeNull()
    expect(exploradorReducer(projeto, { tipo: 'proximo' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'proximo' })
    expect(exploradorReducer(rua, { tipo: 'proximo' }).transicao).toBeNull()
  })

  it('voltar do navegador (voltar-tudo): do projeto, o caminho inverso; da galeria, o fade direto à rua', () => {
    expect(exploradorReducer(projeto, { tipo: 'voltar-tudo' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'voltar-rua' })
    expect(exploradorReducer(galeria, { tipo: 'voltar-tudo' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'sair' })
    expect(exploradorReducer(rua, { tipo: 'voltar-tudo' }).transicao).toBeNull()
    expect(exploradorReducer({ estado: 'galeria', ocupado: true }, { tipo: 'voltar-tudo' }).transicao).toBeNull()
  })

  it('fechar na rua parada não faz nada', () => {
    expect(exploradorReducer(rua, { tipo: 'fecha' }).transicao).toBeNull()
  })
})

const vp = { w: 1456, h: 840 }
const pedra = itensDaRua().find((i) => i.entravel)!
const janela = pedra.projeto!.janela!.ret
const PW = 2560
const PH = 1440
const pertoPx = { x: PERTO_JANELA.x * PW, y: PERTO_JANELA.y * PH, w: PERTO_JANELA.w * PW, h: PERTO_JANELA.h * PH }

describe('zoom até a janela', () => {
  it('no fim do zoom a frente e a imagem de perto põem a varanda no mesmo lugar (mesmo centro e mesma área)', () => {
    const qf = quadroJanela(janela, PW, PH, vp)
    const qp = cobre(PW, PH, vp)
    const a = retNaTela(qf, janela)
    const b = retNaTela(qp, pertoPx)
    expect(a.x + a.w / 2).toBeCloseTo(b.x + b.w / 2, 6)
    expect(a.y + a.h / 2).toBeCloseTo(b.y + b.h / 2, 6)
    expect(a.w * a.h).toBeCloseTo(b.w * b.h, 3)
  })

  it('pertoNaFrente acompanha a frente em qualquer quadro e, no fim, é o "cobre" da imagem de perto', () => {
    const qf = quadroJanela(janela, PW, PH, vp)
    const qp = pertoNaFrente(janela, PW, PH, qf)
    const c = cobre(PW, PH, vp)
    expect(qp.x).toBeCloseTo(c.x, 6)
    expect(qp.y).toBeCloseTo(c.y, 6)
    expect(qp.s).toBeCloseTo(c.s, 9)
  })

  it('retPertoNaTela: a varanda da imagem de perto, na tela (onde a maquete entra de frente)', () => {
    const r = retPertoNaTela(PW, PH, vp)
    const esperado = retNaTela(cobre(PW, PH, vp), pertoPx)
    expect(r).toEqual(esperado)
  })

  it('sem a imagem de perto: a janela fica centrada, ocupando a fração da largura pedida', () => {
    const q = quadroJanelaSemPerto(janela, vp, 0.72)
    const r = retNaTela(q, janela)
    expect(r.x + r.w / 2).toBeCloseTo(vp.w / 2, 6)
    expect(r.y + r.h / 2).toBeCloseTo(vp.h / 2, 6)
    expect(r.w).toBeLessThanOrEqual(0.72 * vp.w + 1e-6)
  })

  it('janelaNaGeral leva a janela da frente para a vista geral, dentro do retângulo da construção', () => {
    const j = janelaNaGeral(pedra.vistaGeral, pedra.frente!.ret, janela)
    const vg = pedra.vistaGeral
    expect(j.x).toBeGreaterThanOrEqual(vg.x)
    expect(j.y).toBeGreaterThanOrEqual(vg.y)
    expect(j.x + j.w).toBeLessThanOrEqual(vg.x + vg.w)
    expect(j.y + j.h).toBeLessThanOrEqual(vg.y + vg.h)
  })
})

describe('dados do projeto na rua', () => {
  it('o Pedra leva nome, conceito, os 7 cômodos com fotos e a janela com a imagem de perto; "Em breve" não leva projeto', () => {
    const p = pedra.projeto!
    expect(p.nome).toBe('Apartamento Pedra')
    expect(p.conceito.length).toBeGreaterThan(20)
    expect(p.comodos).toHaveLength(7)
    expect(p.comodos.reduce((n, c) => n + c.fotos.length, 0)).toBe(30)
    expect(p.janela?.perto?.src).toMatch(/perto-predio/)
    // sem nulos e sem "A definir"
    expect(p.detalhes.every((d) => d && !/a definir/i.test(d))).toBe(true)
    for (const it of itensDaRua().filter((i) => !i.entravel)) expect(it.projeto).toBeNull()
  })
})
