import { describe, it, expect } from 'vitest'
import {
  EXPLORADOR_INICIAL,
  exploradorReducer,
  FOLGA_REPOUSO,
  LIMITE_AMPLIACAO,
  mergulha,
  pertoNaFrente,
  progressoDoDissolve,
  tempoDaCurva,
  quadroJanela,
  quadroJanelaSemPerto,
  type ExploradorEstado,
} from '@/components/rua/transicoes'
import { cobre, retNaTela } from '@/components/rua/palco'
import { itensDaRua } from '@/components/rua/itens'
import { retNaGeral } from '@/components/rua/hover'

const rua: ExploradorEstado = EXPLORADOR_INICIAL
const galeria: ExploradorEstado = { estado: 'galeria', ocupado: false }

describe('exploradorReducer', () => {
  it('entra só a partir da rua, direto na galeria, e fica ocupado até o fim da transição', () => {
    const r = exploradorReducer(rua, { tipo: 'entrar' })
    expect(r.transicao).toBe('entrar')
    expect(r.estado).toEqual({ estado: 'galeria', ocupado: true })
    expect(exploradorReducer(galeria, { tipo: 'entrar' }).transicao).toBeNull()
  })

  it('ocupado: tudo é descartado (clique duplo, Esc repetido), menos o fim e o fechamento imediato', () => {
    const ocupado = { estado: 'galeria', ocupado: true } as const
    for (const tipo of ['entrar', 'voltar', 'voltar-tudo', 'proximo'] as const) {
      const r = exploradorReducer(ocupado, { tipo })
      expect(r.transicao).toBeNull()
      expect(r.estado).toBe(ocupado)
    }
    expect(exploradorReducer(ocupado, { tipo: 'fim' }).estado).toEqual({ estado: 'galeria', ocupado: false })
    const f = exploradorReducer(ocupado, { tipo: 'fecha' })
    expect(f.transicao).toBe('fecha')
    expect(f.estado).toEqual(rua)
  })

  it('voltar (Esc, "Voltar à rua"): da galeria, o caminho inverso até a frente; na rua não faz nada', () => {
    expect(exploradorReducer(galeria, { tipo: 'voltar' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'voltar-rua' })
    expect(exploradorReducer(rua, { tipo: 'voltar' }).transicao).toBeNull()
  })

  it('próximo projeto só a partir da galeria', () => {
    expect(exploradorReducer(galeria, { tipo: 'proximo' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'proximo' })
    expect(exploradorReducer(rua, { tipo: 'proximo' }).transicao).toBeNull()
  })

  it('voltar do navegador (voltar-tudo): da galeria, o mesmo caminho inverso', () => {
    expect(exploradorReducer(galeria, { tipo: 'voltar-tudo' })).toEqual({ estado: { estado: 'rua', ocupado: true }, transicao: 'voltar-rua' })
    expect(exploradorReducer(rua, { tipo: 'voltar-tudo' }).transicao).toBeNull()
    expect(exploradorReducer({ estado: 'galeria', ocupado: true }, { tipo: 'voltar-tudo' }).transicao).toBeNull()
  })

  it('fechar na rua parada não faz nada', () => {
    expect(exploradorReducer(rua, { tipo: 'fecha' }).transicao).toBeNull()
  })
})

const vp = { w: 1456, h: 840 }
const predio = itensDaRua()[0]
const brava = predio.projetos[0]
const janela = brava.alvo
const recorte = brava.perto!.recorte
const PW = 2560
const PH = 1440
const pertoPx = { x: recorte.x * PW, y: recorte.y * PH, w: recorte.w * PW, h: recorte.h * PH }

describe('zoom até o andar', () => {
  it('no fim do zoom a frente e a imagem de perto põem o andar no mesmo lugar (mesmo centro e mesma área)', () => {
    const qf = quadroJanela(janela, recorte, PW, PH, vp)
    const qp = cobre(PW, PH, vp)
    const a = retNaTela(qf, janela)
    const b = retNaTela(qp, pertoPx)
    expect(a.x + a.w / 2).toBeCloseTo(b.x + b.w / 2, 6)
    expect(a.y + a.h / 2).toBeCloseTo(b.y + b.h / 2, 6)
    expect(a.w * a.h).toBeCloseTo(b.w * b.h, 3)
  })

  it('pertoNaFrente acompanha a frente em qualquer quadro e, no fim, é o "cobre" da imagem de perto', () => {
    const qf = quadroJanela(janela, recorte, PW, PH, vp)
    const qp = pertoNaFrente(janela, recorte, PW, PH, qf)
    const c = cobre(PW, PH, vp)
    expect(qp.x).toBeCloseTo(c.x, 6)
    expect(qp.y).toBeCloseTo(c.y, 6)
    expect(qp.s).toBeCloseTo(c.s, 9)
  })

  it('o andar na imagem de perto e na frente têm proporções parecidas (o dissolve não estica demais)', () => {
    const razao = janela.w / janela.h / (pertoPx.w / pertoPx.h)
    expect(razao).toBeGreaterThan(1 / 2)
    expect(razao).toBeLessThan(2)
  })

  it('sem a imagem de perto: o andar fica centrado, ocupando a fração da largura pedida', () => {
    const q = quadroJanelaSemPerto(janela, vp, 0.72)
    const r = retNaTela(q, janela)
    expect(r.x + r.w / 2).toBeCloseTo(vp.w / 2, 6)
    expect(r.y + r.h / 2).toBeCloseTo(vp.h / 2, 6)
    expect(r.w).toBeLessThanOrEqual(0.72 * vp.w + 1e-6)
  })

  it('mergulha aproxima o quadro em torno do centro da tela: o ponto do centro não sai do lugar', () => {
    const q = quadroJanela(janela, recorte, PW, PH, vp)
    expect(mergulha(q, 1, vp)).toBe(q)
    const m = mergulha(q, 1.12, vp)
    expect(m.s).toBeCloseTo(q.s * 1.12, 9)
    const px = (vp.w / 2 - q.x) / q.s
    const py = (vp.h / 2 - q.y) / q.s
    expect(m.x + px * m.s).toBeCloseTo(vp.w / 2, 6)
    expect(m.y + py * m.s).toBeCloseTo(vp.h / 2, 6)
  })

  it('o andar levado à vista geral fica dentro do retângulo do prédio', () => {
    const j = retNaGeral(predio.vistaGeral, predio.frente!.ret, brava.ret)
    const vg = predio.vistaGeral
    expect(j.x).toBeGreaterThanOrEqual(vg.x)
    expect(j.y).toBeGreaterThanOrEqual(vg.y)
    expect(j.x + j.w).toBeLessThanOrEqual(vg.x + vg.w)
    expect(j.y + j.h).toBeLessThanOrEqual(vg.y + vg.h)
  })
})

describe('dados do projeto na rua', () => {
  it('o Brava leva nome, conceito, os 7 cômodos com fotos, a imagem de perto e abre no living', () => {
    expect(brava.nome).toBe('Apartamento Brava')
    expect(brava.conceito.length).toBeGreaterThan(20)
    expect(brava.comodos).toHaveLength(7)
    expect(brava.comodos.reduce((n, c) => n + c.fotos.length, 0)).toBe(30)
    expect(brava.perto?.src).toMatch(/perto-brava/)
    // a imagem de perto mostra a sala: a galeria abre nela, não no primeiro cômodo
    expect(brava.comodoInicial).toBe('living')
    expect(brava.comodos[0].id).not.toBe('living')
    // sem nulos e sem "A definir"
    expect(brava.detalhes.every((d) => d && !/a definir/i.test(d))).toBe(true)
  })
})

describe('progressoDoDissolve: a troca da fachada pela imagem de perto antes de ela serrilhar', () => {
  // a largura desenhada em u, com a escala interpolada em log (palco.ts: interpola)
  const largura = (w0: number, w1: number, u: number) => w0 * (w1 / w0) ** u

  it('devolve o progresso em que a fachada chega ao limite (LIMITE_AMPLIACAO px do dispositivo por px do original)', () => {
    // a frente de 2560 (original de 1672) desenhada de ~1180 px CSS até ~11600 px CSS, numa tela de densidade 1
    const u = progressoDoDissolve(1672, 1180, 11600, 1)
    expect(u).toBeGreaterThan(0)
    expect(u).toBeLessThan(0.5)
    expect((largura(1180, 11600, u) * 1) / 1672).toBeCloseTo(LIMITE_AMPLIACAO, 6)
  })

  it('numa tela de densidade 2 a troca vem antes', () => {
    const u1 = progressoDoDissolve(1672, 600, 11600, 1)
    const u2 = progressoDoDissolve(1672, 600, 11600, 2)
    expect(u2).toBeLessThan(u1)
    expect((largura(600, 11600, u2) * 2) / 1672).toBeCloseTo(LIMITE_AMPLIACAO, 6)
  })

  it('densidade 2, a fachada já parada além do limite: a troca ainda tem uma janela (folga sobre o repouso)', () => {
    // 1456x840 a densidade 2: a frente de 1672 repousa a ~1500 px CSS = 3000 px do dispositivo (1,8x, acima de 1,6)
    const u = progressoDoDissolve(1672, 1500, 11600, 2)
    expect(u).toBeGreaterThan(0)
    expect(largura(1500, 11600, u)).toBeCloseTo(1500 * FOLGA_REPOUSO, 6)
    // e o celular de 390x844 com a frente de 1280
    const um = progressoDoDissolve(1280, 1500, 13000, 2)
    expect(um).toBeGreaterThan(0)
    expect(largura(1500, 13000, um)).toBeCloseTo(1500 * FOLGA_REPOUSO, 6)
  })

  it('sem folga, já além do limite no começo: 0; nunca chega a ele: 1; dados inválidos: 1', () => {
    expect(progressoDoDissolve(1672, 3000, 11600, 1, LIMITE_AMPLIACAO, 1)).toBe(0)
    expect(progressoDoDissolve(1672, 400, 1800, 1)).toBe(1)
    expect(progressoDoDissolve(0, 400, 1800, 1)).toBe(1)
    expect(progressoDoDissolve(1672, 400, 1800, 0)).toBe(1)
  })

  it('o limite pode ser outro', () => {
    const u = progressoDoDissolve(1000, 500, 8000, 1, 2)
    expect(largura(500, 8000, u) / 1000).toBeCloseTo(2, 6)
  })

  it('tempoDaCurva inverte uma curva crescente', () => {
    const quad = (t: number) => t * t
    expect(tempoDaCurva(quad, 0.25)).toBeCloseTo(0.5, 6)
    const p3 = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
    expect(p3(tempoDaCurva(p3, 0.3))).toBeCloseTo(0.3, 6)
  })
})
