import { describe, it, expect } from 'vitest'
import {
  passeioReducer,
  ESTADO_INICIAL,
  posicao,
  eventoDaPosicao,
  destinoDaRolagem,
  acaoNoAlvo,
  entradasDaRua,
  proximaEntrada,
  soltaNoFim,
  rodaNoPortao,
  PORTAO_ABERTO,
  type PasseioEstado,
  type PortaoRolagem,
} from '@/components/rua/passeio'

describe('portão da roda (inércia do trackpad não anda duas vezes)', () => {
  /** simula a trava: o portão fecha com a página travada */
  const roda = (p: PortaoRolagem, eventos: [number, number][], travado: boolean) =>
    eventos.reduce((q, [t, d]) => rodaNoPortao(q, t, d, travado), p)

  it('aberto antes de qualquer transição', () => {
    expect(rodaNoPortao(PORTAO_ABERTO, 0, 40, false).fechado).toBe(false)
  })

  it('fecha durante a trava e segue fechado enquanto a inércia decai depois dela', () => {
    let p = roda(PORTAO_ABERTO, [[0, 80], [16, 70], [32, 60]], true)
    expect(p.fechado).toBe(true)
    // destravou: a inércia continua, cada vez mais fraca, sem pausa
    p = roda(p, [[48, 50], [64, 40], [80, 30], [96, 20], [112, 10]], false)
    expect(p.fechado).toBe(true)
  })

  it('reabre quando a roda fica quieta pelo tempo do portão', () => {
    let p = roda(PORTAO_ABERTO, [[0, 80], [16, 60]], true)
    p = roda(p, [[32, 40]], false)
    expect(p.fechado).toBe(true)
    expect(rodaNoPortao(p, 32 + 179, 4, false).fechado).toBe(true)
    expect(rodaNoPortao(p, 32 + 180, 4, false).fechado).toBe(false)
  })

  it('reabre num gesto novo: a força volta a subir em vez de decair', () => {
    let p = roda(PORTAO_ABERTO, [[0, 80]], true)
    p = roda(p, [[16, 20], [32, 12]], false)
    expect(p.fechado).toBe(true)
    expect(rodaNoPortao(p, 48, 60, false).fechado).toBe(false)
  })

  it('não reabre enquanto a página está travada, nem num gesto novo', () => {
    const p = roda(PORTAO_ABERTO, [[0, 5], [500, 120]], true)
    expect(p.fechado).toBe(true)
  })
})
import {
  enquadrar,
  cobre,
  quadroFrente,
  alinhaGeral,
  frenteNaGeral,
  retNaTela,
  interpola,
} from '@/components/rua/palco'
import { frenteParaGeral, geralParaFrente, retEm, retNaGeral } from '@/components/rua/hover'
import { itensDaRua } from '@/components/rua/itens'
import { prediosDoPasseio } from '@/content/rua'

const N = 5
const e = (foco: number | null, animando = false): PasseioEstado => ({ foco, animando })

describe('passeioReducer', () => {
  it('começa na vista geral, parado', () => {
    expect(ESTADO_INICIAL).toEqual({ foco: null, animando: false })
  })

  it('proximo: da vista geral vai à primeira construção e anda até a última, sem passar', () => {
    let s = ESTADO_INICIAL
    const visitados: (number | null)[] = []
    for (let k = 0; k < 8; k++) {
      s = passeioReducer(s, { tipo: 'proximo' }, N)
      s = passeioReducer(s, { tipo: 'fim-animacao' }, N)
      visitados.push(s.foco)
    }
    expect(visitados).toEqual([0, 1, 2, 3, 4, 4, 4, 4])
  })

  it('anterior: volta construção a construção e, da primeira, à vista geral; não passa dela', () => {
    let s = e(3)
    const visitados: (number | null)[] = []
    for (let k = 0; k < 6; k++) {
      s = passeioReducer(s, { tipo: 'anterior' }, N)
      s = passeioReducer(s, { tipo: 'fim-animacao' }, N)
      visitados.push(s.foco)
    }
    expect(visitados).toEqual([2, 1, 0, null, null, null])
  })

  it('uma mudança de foco liga `animando`; no limite o estado é o mesmo objeto (nada anima)', () => {
    expect(passeioReducer(e(1), { tipo: 'proximo' }, N)).toEqual(e(2, true))
    const fim = e(4)
    expect(passeioReducer(fim, { tipo: 'proximo' }, N)).toBe(fim)
    const geral = e(null)
    expect(passeioReducer(geral, { tipo: 'anterior' }, N)).toBe(geral)
    expect(passeioReducer(geral, { tipo: 'geral' }, N)).toBe(geral)
  })

  it('ignora qualquer evento de navegação durante a animação (Review Focus 1)', () => {
    const s = e(2, true)
    for (const ev of [{ tipo: 'proximo' }, { tipo: 'anterior' }, { tipo: 'geral' }, { tipo: 'ir', indice: 0 }] as const) {
      expect(passeioReducer(s, ev, N)).toBe(s)
    }
    expect(passeioReducer(s, { tipo: 'fim-animacao' }, N)).toEqual(e(2, false))
  })

  it('setas repetidas sem fim-animacao não pulam construções', () => {
    let s = ESTADO_INICIAL
    for (let k = 0; k < 10; k++) s = passeioReducer(s, { tipo: 'proximo' }, N)
    expect(s).toEqual(e(0, true))
  })

  it('ir: vai direto a um índice válido; fora de 0..total-1 ou o mesmo foco não muda nada', () => {
    expect(passeioReducer(e(null), { tipo: 'ir', indice: 3 }, N)).toEqual(e(3, true))
    expect(passeioReducer(e(0), { tipo: 'ir', indice: 4 }, N)).toEqual(e(4, true))
    const s = e(2)
    expect(passeioReducer(s, { tipo: 'ir', indice: 2 }, N)).toBe(s)
    expect(passeioReducer(s, { tipo: 'ir', indice: -1 }, N)).toBe(s)
    expect(passeioReducer(s, { tipo: 'ir', indice: 5 }, N)).toBe(s)
    expect(passeioReducer(s, { tipo: 'ir', indice: 1.5 }, N)).toBe(s)
  })

  it('geral: volta à vista geral de qualquer construção', () => {
    expect(passeioReducer(e(4), { tipo: 'geral' }, N)).toEqual(e(null, true))
  })
})

describe('rolagem → passeio', () => {
  it('posição: vista geral = 0, construção i = i + 1; e o evento de volta', () => {
    expect(posicao(null)).toBe(0)
    expect(posicao(0)).toBe(1)
    expect(posicao(4)).toBe(5)
    expect(eventoDaPosicao(0)).toEqual({ tipo: 'geral' })
    expect(eventoDaPosicao(3)).toEqual({ tipo: 'ir', indice: 2 })
  })

  it('rolagem gradual anda uma construção por vez; dentro do limiar não faz nada', () => {
    expect(destinoDaRolagem(1, 1.1, N)).toBeNull()
    expect(destinoDaRolagem(1, 0.9, N)).toBeNull()
    expect(destinoDaRolagem(1, 1.2, N)).toBe(2)
    expect(destinoDaRolagem(1, 0.8, N)).toBe(0)
  })

  it('um salto (âncora, tecla End) vai direto à posição arredondada, dentro de 0..total', () => {
    expect(destinoDaRolagem(0, 3.9, N)).toBe(4)
    expect(destinoDaRolagem(5, 0, N)).toBe(0)
    expect(destinoDaRolagem(2, 9, N)).toBe(5)
    expect(destinoDaRolagem(5, 5, N)).toBeNull()
  })
})

describe('"próximo" no último prédio solta a rua', () => {
  it('com um prédio só no passeio (total 1): da vista geral anda até ele; nele, "próximo" leva ao fim e solta', () => {
    const total = 1
    let s0 = passeioReducer(ESTADO_INICIAL, { tipo: 'proximo' }, total)
    expect(soltaNoFim(ESTADO_INICIAL, { tipo: 'proximo' }, total)).toBe(false)
    expect(s0).toEqual(e(0, true))
    s0 = passeioReducer(s0, { tipo: 'fim-animacao' }, total)
    // parado no último: o passeio não anda (o estado é o mesmo) e a rua solta
    expect(passeioReducer(s0, { tipo: 'proximo' }, total)).toBe(s0)
    expect(soltaNoFim(s0, { tipo: 'proximo' }, total)).toBe(true)
    // no meio da transição, não solta; e as outras setas não soltam
    expect(soltaNoFim(e(0, true), { tipo: 'proximo' }, total)).toBe(false)
    expect(soltaNoFim(s0, { tipo: 'anterior' }, total)).toBe(false)
    // e "anterior" volta à vista geral
    expect(passeioReducer(s0, { tipo: 'anterior' }, total)).toEqual(e(null, true))
  })

  it('com vários prédios, só o último solta', () => {
    expect(soltaNoFim(e(2), { tipo: 'proximo' }, N)).toBe(false)
    expect(soltaNoFim(e(N - 1), { tipo: 'proximo' }, N)).toBe(true)
    expect(soltaNoFim(e(null), { tipo: 'proximo' }, 0)).toBe(true)
  })
})

describe('acaoNoAlvo (mouse e toque)', () => {
  it('na vista geral, tocar ou clicar num prédio do passeio anda até ele; fora de um, nada (o toque esconde)', () => {
    expect(acaoNoAlvo({ ponteiro: 'mouse', foco: null, predio: 2, projeto: null, card: null })).toEqual({ tipo: 'ir', indice: 2 })
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: null, predio: 0, projeto: null, card: null })).toEqual({ tipo: 'ir', indice: 0 })
    expect(acaoNoAlvo({ ponteiro: 'mouse', foco: null, predio: null, projeto: null, card: null })).toEqual({ tipo: 'nada' })
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: null, predio: null, projeto: null, card: null })).toEqual({ tipo: 'esconde' })
  })

  it('mouse no andar com projeto do prédio em foco: entra', () => {
    expect(acaoNoAlvo({ ponteiro: 'mouse', foco: 0, predio: 0, projeto: 3, card: 3 })).toEqual({ tipo: 'entrar', projeto: 3 })
  })

  it('andar sem projeto não responde: o mouse não faz nada, o toque esconde o card', () => {
    expect(acaoNoAlvo({ ponteiro: 'mouse', foco: 0, predio: 0, projeto: null, card: null })).toEqual({ tipo: 'nada' })
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: 0, predio: 0, projeto: null, card: 1 })).toEqual({ tipo: 'esconde' })
  })

  it('toque: o 1º toque mostra o card, o 2º entra (Review Focus 4)', () => {
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: 0, predio: 0, projeto: 1, card: null })).toEqual({ tipo: 'card', projeto: 1 })
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: 0, predio: 0, projeto: 1, card: 1 })).toEqual({ tipo: 'entrar', projeto: 1 })
    // com o card de outro andar aberto, o toque num andar novo mostra o card dele
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: 0, predio: 0, projeto: 2, card: 1 })).toEqual({ tipo: 'card', projeto: 2 })
  })

  it('fora do prédio em foco: o toque esconde o card; o mouse não faz nada', () => {
    expect(acaoNoAlvo({ ponteiro: 'toque', foco: 0, predio: null, projeto: null, card: 0 })).toEqual({ tipo: 'esconde' })
    expect(acaoNoAlvo({ ponteiro: 'mouse', foco: 0, predio: null, projeto: null, card: null })).toEqual({ tipo: 'nada' })
    expect(acaoNoAlvo({ ponteiro: 'mouse', foco: 0, predio: 1, projeto: 4, card: null })).toEqual({ tipo: 'nada' })
  })
})

describe('projetos da rua e "Próximo projeto"', () => {
  it('na ordem do passeio e, no prédio, de baixo para cima', () => {
    const ps = [{ projetos: [{ andar: 12 }, { andar: 3 }] }, { projetos: [] }, { projetos: [{ andar: 7 }] }]
    expect(entradasDaRua(ps)).toEqual([
      { predio: 0, andar: 3 },
      { predio: 0, andar: 12 },
      { predio: 2, andar: 7 },
    ])
  })

  it('o próximo é o andar seguinte no mesmo prédio ou o primeiro do próximo prédio; no último, nenhum', () => {
    const es = entradasDaRua([{ projetos: [{ andar: 3 }, { andar: 12 }] }, { projetos: [{ andar: 7 }] }])
    expect(proximaEntrada(es, 0)).toBe(1)
    expect(proximaEntrada(es, 1)).toBe(2)
    expect(proximaEntrada(es, 2)).toBeNull()
  })

  it('com o Brava sozinho, não há próximo projeto', () => {
    const es = entradasDaRua(itensDaRua())
    expect(es).toEqual([{ predio: 0, andar: 12 }])
    expect(proximaEntrada(es, 0)).toBeNull()
  })
})

describe('enquadrar', () => {
  const vp = { w: 1456, h: 840 }
  it('centra o retângulo no viewport e o faz caber com a margem', () => {
    const ret = { x: 100, y: 200, w: 400, h: 800 }
    const t = enquadrar(ret, vp, 40)
    const r = retNaTela(t, ret)
    expect(r.x + r.w / 2).toBeCloseTo(vp.w / 2)
    expect(r.y + r.h / 2).toBeCloseTo(vp.h / 2)
    expect(r.w).toBeLessThanOrEqual(vp.w - 80 + 1e-9)
    expect(r.h).toBeLessThanOrEqual(vp.h - 80 + 1e-9)
    // o lado que manda encosta na margem
    expect(r.h).toBeCloseTo(vp.h - 80)
  })

  it('s diminui quando o retângulo cresce (monotônico)', () => {
    let anterior = Infinity
    for (const k of [50, 100, 200, 400, 800, 1600]) {
      const { s } = enquadrar({ x: 0, y: 0, w: k, h: k * 0.6 }, vp, 24)
      expect(s).toBeLessThan(anterior)
      anterior = s
    }
  })
})

describe('cobre (object-fit: cover com object-position)', () => {
  it('cobre a tela sem borda e respeita a posição', () => {
    const t = cobre(2560, 1280, { w: 390, h: 844 }, 0.5, 0.5)
    expect(t.s).toBeCloseTo(844 / 1280)
    expect(t.y).toBeCloseTo(0)
    expect(t.x).toBeCloseTo((390 - 2560 * t.s) / 2)
  })
})

describe('frente ↔ vista geral (o dissolve casa a construção no mesmo lugar)', () => {
  const vp = { w: 1456, h: 840 }
  const margens = { topo: 90, base: 120, lado: 48 }
  for (const c of prediosDoPasseio()) {
    it(`${c.id}: o quadro da frente cobre a tela e a vista geral alinhada põe o prédio no mesmo retângulo`, () => {
      const f = c.frente!
      const tf = quadroFrente(f.ret, f.width, f.height, vp, margens)
      // cobre: sem borda à mostra
      expect(tf.x).toBeLessThanOrEqual(1e-6)
      expect(tf.y).toBeLessThanOrEqual(1e-6)
      expect(tf.x + f.width * tf.s).toBeGreaterThanOrEqual(vp.w - 1e-6)
      expect(tf.y + f.height * tf.s).toBeGreaterThanOrEqual(vp.h - 1e-6)
      const tg = alinhaGeral(c.vistaGeral, f.ret, tf)
      const rf = retNaTela(tf, f.ret)
      const rg = retNaTela(tg, c.vistaGeral)
      // mesmo centro e mesma área na tela
      expect(rg.x + rg.w / 2).toBeCloseTo(rf.x + rf.w / 2, 6)
      expect(rg.y + rg.h / 2).toBeCloseTo(rf.y + rf.h / 2, 6)
      expect(rg.w * rg.h).toBeCloseTo(rf.w * rf.h, 3)
      // ida e volta
      const volta = frenteNaGeral(c.vistaGeral, f.ret, tg)
      expect(volta.x).toBeCloseTo(tf.x, 6)
      expect(volta.y).toBeCloseTo(tf.y, 6)
      expect(volta.s).toBeCloseTo(tf.s, 9)
    })
  }

  it('interpola: começa e termina exatamente nos quadros dados', () => {
    const a = { x: -100, y: 0, s: 0.6 }
    const b = { x: -900, y: -300, s: 1.4 }
    expect(interpola(a, b, 0, vp)).toEqual(expect.objectContaining({ x: expect.closeTo(a.x, 6), y: expect.closeTo(a.y, 6), s: expect.closeTo(a.s, 9) }))
    expect(interpola(a, b, 1, vp, 0.5)).toEqual(expect.objectContaining({ x: expect.closeTo(b.x, 6), y: expect.closeTo(b.y, 6), s: expect.closeTo(b.s, 9) }))
    // com teto (o "passo" entre duas casas), a câmera recua no meio até a escala do teto
    expect(interpola(a, b, 0.5, vp, 0.5).s).toBeCloseTo(0.5, 9)
    expect(interpola(a, b, 0.25, vp, 0.5).s).toBeLessThan(interpola(a, b, 0.25, vp).s)
    // teto acima do caminho não muda nada
    expect(interpola(a, b, 0.5, vp, 99).s).toBeCloseTo(interpola(a, b, 0.5, vp).s, 9)
  })
})

describe('hover: retângulos', () => {
  it('retEm acha o retângulo sob o ponto e tolera alguns px de folga', () => {
    const rs = [
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 20, y: 0, w: 10, h: 10 },
    ]
    expect(retEm(rs, 5, 5)).toBe(0)
    expect(retEm(rs, 25, 9.9)).toBe(1)
    expect(retEm(rs, 15, 5)).toBeNull()
    expect(retEm(rs, 11, 5, 2)).toBe(0)
    expect(retEm(rs, 18.5, 5, 2)).toBe(1)
    expect(retEm(rs, 5, 30, 2)).toBeNull()
  })

  it('frenteParaGeral leva o retângulo da frente no da vista geral, e geralParaFrente volta', () => {
    const vg = { x: 100, y: 200, w: 50, h: 100 }
    const ret = { x: 1000, y: 100, w: 500, h: 1000 }
    expect(frenteParaGeral(vg, ret, 1000, 100)).toEqual([100, 200])
    expect(frenteParaGeral(vg, ret, 1500, 1100)).toEqual([150, 300])
    expect(frenteParaGeral(vg, ret, 1250, 600)).toEqual([125, 250])
    expect(geralParaFrente(vg, ret, 125, 250)).toEqual([1250, 600])
    expect(retNaGeral(vg, ret, { x: 1000, y: 600, w: 500, h: 100 })).toEqual({ x: 100, y: 250, w: 50, h: 10 })
  })
})

describe('itens da rua (os prédios do passeio)', () => {
  const itens = itensDaRua()
  it('um item por prédio do passeio: hoje, só o prédio 3', () => {
    expect(itens.map((i) => i.id)).toEqual(['predio-3'])
    expect(itens[0].rotulo).toBe('Prédio 3')
  })

  it('22 andares na frente; só o 12º tem projeto, o Brava, com tipo, nome e detalhes sem nulos nem "A definir"', () => {
    const it = itens[0]
    expect(it.andares).toHaveLength(22)
    expect(it.andares.filter((a) => a.projeto).map((a) => a.numero)).toEqual([12])
    expect(it.projetos).toHaveLength(1)
    const p = it.projetos[0]
    expect(p.andar).toBe(12)
    expect(p.tipo).toBe('Apartamento')
    expect(p.nome).toBe('Apartamento Brava')
    for (const d of p.detalhes) {
      expect(d).not.toMatch(/null|undefined|A definir/i)
      expect(d.trim()).not.toBe('')
    }
  })

  it('o 12º andar fica acima do 11º e abaixo do 13º, e o alvo do zoom fica dentro dele', () => {
    const as = itens[0].andares
    const a = (n: number) => as.find((x) => x.numero === n)!.ret
    expect(a(12).y + a(12).h).toBeCloseTo(a(11).y, 9)
    expect(a(13).y + a(13).h).toBeCloseTo(a(12).y, 9)
    const p = itens[0].projetos[0]
    expect(p.ret).toEqual(a(12))
    expect(p.alvo.y).toBe(p.ret.y)
    expect(p.alvo.h).toBe(p.ret.h)
    expect(p.alvo.x).toBeGreaterThanOrEqual(p.ret.x - 1e-6)
    expect(p.alvo.x + p.alvo.w).toBeLessThanOrEqual(p.ret.x + p.ret.w + 1e-6)
  })
})
