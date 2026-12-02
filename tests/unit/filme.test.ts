import { describe, it, expect } from 'vitest'
import {
  alturaDoFilme,
  alvoParaFoto,
  comodoNaPosicao,
  deslocamentos,
  fotoNaPosicao,
  fotosPerto,
  larguras,
  limita,
  type FotoFilme,
} from '@/components/project/filme'

const foto = (width: number, height: number, comodo: FotoFilme['comodo']): FotoFilme => ({
  src: `/x-${width}x${height}.webp`,
  width,
  height,
  alt: '',
  comodo,
})

// deitada 3:2, em pé 2:3, deitada, em pé
const FOTOS = [foto(2400, 1600, 'cozinha'), foto(1600, 2400, 'cozinha'), foto(2400, 1600, 'living'), foto(1600, 2400, 'suite-casal')]

describe('filme de fotos: larguras', () => {
  it('respeitam a proporção natural de cada foto na mesma altura', () => {
    expect(larguras(FOTOS, 600)).toEqual([900, 400, 900, 400])
    const l = larguras([foto(1509, 2400, 'living')], 600)
    expect(l[0]).toBe(Math.round((600 * 1509) / 2400))
  })
})

describe('filme de fotos: deslocamentos', () => {
  it('somam a largura e o vão, a partir da folga inicial', () => {
    const d = deslocamentos([900, 400, 900, 400], 12, 500)
    expect(d).toEqual([500, 500 + 900 + 12, 500 + 900 + 12 + 400 + 12, 500 + 900 + 12 + 400 + 12 + 900 + 12])
    expect(deslocamentos([], 12, 40)).toEqual([])
  })
})

describe('filme de fotos: o cômodo na posição', () => {
  const larg = larguras(FOTOS, 600)
  const desl = deslocamentos(larg, 12, 500)
  const V = 1400
  it('devolve o cômodo da foto mais perto do centro da tela', () => {
    // a faixa no começo: o centro da tela (700) cai na primeira foto (500..1400)
    expect(comodoNaPosicao(0, V, FOTOS, desl, larg)).toBe('cozinha')
    // centrando a terceira foto (living)
    const x = V / 2 - desl[2] - larg[2] / 2
    expect(fotoNaPosicao(x, V, desl, larg)).toBe(2)
    expect(comodoNaPosicao(x, V, FOTOS, desl, larg)).toBe('living')
    // um pouco antes do meio entre a terceira e a quarta, ainda a terceira; um pouco depois, a quarta
    const meio = (desl[2] + larg[2] / 2 + desl[3] + larg[3] / 2) / 2
    expect(comodoNaPosicao(V / 2 - (meio - 5), V, FOTOS, desl, larg)).toBe('living')
    expect(comodoNaPosicao(V / 2 - (meio + 5), V, FOTOS, desl, larg)).toBe('suite-casal')
  })
})

describe('filme de fotos: o alvo para centralizar uma foto', () => {
  const larg = larguras(FOTOS, 600)
  const desl = deslocamentos(larg, 12, 500)
  const V = 1400
  it('centraliza a foto quando há faixa dos dois lados', () => {
    const x = alvoParaFoto(2, V, desl, larg)
    expect(desl[2] + larg[2] / 2 + x).toBe(V / 2)
  })
  it('limita aos extremos: nunca antes do começo nem depois da última foto', () => {
    // a primeira foto não pode ir ao centro sem abrir um vazio antes da lâmina: fica no começo
    const curto = deslocamentos(larg, 12, 100)
    expect(alvoParaFoto(0, V, curto, larg)).toBe(0)
    // a última encosta na borda direita (mais a margem pedida)
    const fim = desl[3] + larg[3]
    expect(alvoParaFoto(3, V, desl, larg)).toBe(V - fim)
    expect(alvoParaFoto(3, V, desl, larg, 48)).toBe(V - fim - 48)
    expect(limita(500, V, desl, larg)).toBe(0)
    expect(limita(-1e6, V, desl, larg)).toBe(V - fim)
  })
  it('uma faixa menor que a tela fica parada no começo', () => {
    const l = larguras([foto(2400, 1600, 'living')], 300)
    const d = deslocamentos(l, 12, 100)
    expect(alvoParaFoto(0, 1400, d, l)).toBe(0)
  })
})

describe('filme de fotos: carga e altura', () => {
  it('só as fotos perto da tela entram na carga imediata', () => {
    const larg = new Array(20).fill(1000)
    const desl = deslocamentos(larg, 0, 0)
    expect(fotosPerto(-5000, 1000, desl, larg, 1)).toEqual([4, 5, 6])
  })
  it('a altura fica em ~76% da altura útil, sem foto deitada mais larga que a tela', () => {
    expect(alturaDoFilme(768, 1456, FOTOS)).toBe(Math.round(768 * 0.76))
    // tela estreita e alta: a foto deitada limita a altura
    expect(alturaDoFilme(1100, 820, FOTOS)).toBe(Math.round((820 * 0.86) / 1.5))
  })
})
