import { describe, it, expect } from 'vitest'
import { site } from '@/config/site'
import { getPhoto } from '@/content/projetos'
import { AUTO_S, escolheDoSrcSet, passo } from '@/components/revista/cenas/troca'
import { ARCO, caminhoArco } from '@/components/revista/cenas/arco'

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
