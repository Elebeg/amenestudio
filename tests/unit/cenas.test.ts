import { describe, it, expect } from 'vitest'
import { site } from '@/config/site'
import { getPhoto } from '@/content/projetos'
import { AUTO_S, escolheDoSrcSet, passo } from '@/components/revista/cenas/troca'
import { ARCO, caminhoArco } from '@/components/revista/cenas/arco'
import {
  PONTA_INICIO,
  comprimentoEm,
  ondaPelosPontos,
  pontaDaLinha,
  pxCobre,
  tamanhoCobre,
  teclaDaAba,
} from '@/components/revista/cenas/trilho'
import { getProject } from '@/content/projetos'

describe('princípios (site.ts)', () => {
  it('três princípios provisórios, marcados, com foto do Pedra e alt', () => {
    const p = site.principios
    expect(p.placeholder).toBe(true)
    expect(p.itens.map((i) => i.titulo)).toEqual(['Luz natural primeiro', 'Materiais que envelhecem bem', 'Poucos projetos por vez'])
    for (const i of p.itens) {
      expect(() => getPhoto(i.foto)).not.toThrow()
      expect(i.alt.length).toBeGreaterThan(20)
      expect(i.texto.length).toBeGreaterThan(40)
      expect(`${i.titulo} ${i.texto}`).not.toMatch(/exclusiv|sofisticad/i)
    }
  })
})

describe('slider dos princípios', () => {
  it('troca a cada 6,5 s', () => expect(AUTO_S).toBe(6.5))
  it('passo dá a volta nas duas pontas', () => {
    expect(passo(0, 1, 3)).toBe(1)
    expect(passo(2, 1, 3)).toBe(0)
    expect(passo(0, -1, 3)).toBe(2)
  })
  it('escolhe do srcSet a menor largura que cobre a tela (ou a maior)', () => {
    const srcSet = '/a?w=640 640w, /a?w=1080 1080w, /a?w=1920 1920w'
    expect(escolheDoSrcSet(srcSet, 500)).toBe('/a?w=640')
    expect(escolheDoSrcSet(srcSet, 641)).toBe('/a?w=1080')
    expect(escolheDoSrcSet(srcSet, 5000)).toBe('/a?w=1920')
    expect(escolheDoSrcSet('', 500)).toBeNull()
  })
})

describe('semicírculo', () => {
  it('o arco do título fica dentro da borda, nas duas versões', () => {
    for (const v of [ARCO.desk, ARCO.cel]) {
      expect(v.titulo).toBeLessThan(v.raio)
      expect(caminhoArco(v.largura, v.raio, v.raio)).toBe(`M 0 ${v.raio} A ${v.raio} ${v.raio} 0 0 1 ${v.largura} ${v.raio}`)
    }
  })
})

describe('trilho do processo', () => {
  it('quatro etapas no site.ts', () => {
    expect(site.processo.etapas.map((e) => e.titulo)).toEqual(['Briefing', 'Estudo preliminar', 'Projeto executivo', 'Acompanhamento de obra'])
  })
  it('a onda passa por todos os pontos na mesma altura, alternando a barriga', () => {
    const d = ondaPelosPontos([0, 100, 250], 24, 8)
    expect(d).toBe('M0 24C33.3 16 66.7 16 100 24C150 32 200 32 250 24')
    expect(ondaPelosPontos([], 0, 0)).toBe('')
  })
  it('o comprimento em x é interpolado e preso às pontas', () => {
    const am = [
      { x: 0, len: 0 },
      { x: 10, len: 12 },
      { x: 20, len: 30 },
    ]
    expect(comprimentoEm(am, -5)).toBe(0)
    expect(comprimentoEm(am, 5)).toBe(6)
    expect(comprimentoEm(am, 15)).toBe(21)
    expect(comprimentoEm(am, 99)).toBe(30)
    expect(comprimentoEm([], 3)).toBe(0)
  })
  it('a ponta da linha vai de PONTA_INICIO da tela até a borda direita, acompanhando a faixa', () => {
    expect(pontaDaLinha(0, 2000, 1000)).toBeCloseTo(PONTA_INICIO * 1000)
    expect(pontaDaLinha(1, 2000, 1000)).toBe(3000)
    // na tela (x da faixa menos o quanto ela andou), a ponta só avança para a direita
    const naTela = (p: number) => pontaDaLinha(p, 2000, 1000) - p * 2000
    expect(naTela(0.5)).toBeGreaterThan(naTela(0.2))
    expect(pontaDaLinha(2, 2000, 1000)).toBe(3000)
  })
})

describe('abas dos ambientes', () => {
  it('sete cômodos do Pedra, cada um com nome, descrição e capa', () => {
    const rooms = getProject('apartamento-pedra')!.rooms
    expect(rooms).toHaveLength(7)
    for (const r of rooms) {
      expect(r.nome.length).toBeGreaterThan(2)
      expect(() => getPhoto(r.capa)).not.toThrow()
    }
  })
  it('as setas andam e dão a volta; Home/End vão às pontas; outras teclas não são das abas', () => {
    expect(teclaDaAba('ArrowDown', 0, 7)).toBe(1)
    expect(teclaDaAba('ArrowRight', 6, 7)).toBe(0)
    expect(teclaDaAba('ArrowUp', 0, 7)).toBe(6)
    expect(teclaDaAba('ArrowLeft', 3, 7)).toBe(2)
    expect(teclaDaAba('Home', 4, 7)).toBe(0)
    expect(teclaDaAba('End', 1, 7)).toBe(6)
    expect(teclaDaAba('Enter', 1, 7)).toBeNull()
  })
  it('sizes de foto que cobre: deitada pede pela altura, em pé pela coluna (computador); no celular, pela altura', () => {
    expect(tamanhoCobre(1.5, 52, 100, 992)).toBe('(min-width: 992px) 150vh, 150vh')
    expect(tamanhoCobre(0.667, 52, 100, 992)).toBe('(min-width: 992px) 52vw, 67vh')
    // a pré-carga pelo mesmo ramo do sizes: deitada pela altura, em pé pela coluna (computador); no celular, pela altura
    expect(pxCobre(1.5, 52, 100, 992, 1456, 840)).toBe(1260)
    expect(pxCobre(0.667, 52, 100, 992, 1456, 840)).toBeCloseTo(757.12)
    expect(pxCobre(0.667, 52, 100, 992, 390, 844)).toBeCloseTo(0.67 * 844)
    // tela mais quadrada que a típica: o sizes pede 52vw (0,8 < 0,52 × 1,7), e a pré-carga também (não o maior dos dois)
    expect(tamanhoCobre(0.8, 52, 100, 992)).toBe('(min-width: 992px) 52vw, 80vh')
    expect(pxCobre(0.8, 52, 100, 992, 1000, 1000)).toBe(520)
  })
})
