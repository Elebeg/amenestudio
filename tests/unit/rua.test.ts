import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { RUA, getConstrucao, construcaoDoProjeto, provisorias } from '@/content/rua'
import { ruaSchema } from '@/content/rua/schema'
import dados from '@/content/rua/dados.json'
import { getProject } from '@/content/projetos'
import { rasteriza, mapaDeIds, mapaDeIdsBin } from '../../scripts/rua/mascaras.mjs'
import { mapaDoBin, idEm } from '@/components/rua/hover'

const { width: W, height: H } = RUA.vistaGeral

describe('rua: dados', () => {
  it('tem 5 construções na ordem do projeto', () => {
    expect(RUA.construcoes.map((c) => c.tipo)).toEqual([
      'predio-residencial',
      'casa-terrea',
      'sobrado',
      'comercial',
      'casa-pergolado',
    ])
    expect(RUA.construcoes.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5])
  })

  it('exatamente uma construção é projeto: apartamento-pedra, que existe', () => {
    const projetos = RUA.construcoes.filter((c) => c.status === 'projeto')
    expect(projetos).toHaveLength(1)
    expect(projetos[0].projetoSlug).toBe('apartamento-pedra')
    expect(projetos[0].ordem).toBe(1)
    expect(getProject('apartamento-pedra')).toBeDefined()
    expect(construcaoDoProjeto('apartamento-pedra')?.id).toBe(projetos[0].id)
    expect(construcaoDoProjeto('nao-existe')).toBeUndefined()
    expect(getConstrucao(projetos[0].id)).toBe(projetos[0])
    expect(getConstrucao('nada')).toBeUndefined()
  })

  it('retângulos ficam dentro da vista geral e não se sobrepõem', () => {
    for (const c of RUA.construcoes) {
      const r = c.vistaGeral
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(W)
      expect(r.y + r.h).toBeLessThanOrEqual(H)
    }
    const cs = RUA.construcoes
    for (let i = 0; i < cs.length; i++) {
      for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i].vistaGeral
        const b = cs[j].vistaGeral
        const separados = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
        expect(separados, `${cs[i].id} x ${cs[j].id}`).toBe(true)
      }
    }
  })

  it('o polígono de cada máscara fica dentro do seu retângulo', () => {
    for (const c of RUA.construcoes) {
      const r = c.vistaGeral
      expect(c.mascara.poligono.length).toBeGreaterThanOrEqual(3)
      for (const [x, y] of c.mascara.poligono) {
        expect(x).toBeGreaterThanOrEqual(r.x)
        expect(x).toBeLessThanOrEqual(r.x + r.w)
        expect(y).toBeGreaterThanOrEqual(r.y)
        expect(y).toBeLessThanOrEqual(r.y + r.h)
      }
    }
  })

  it('em-breve não tem projetoSlug nem janela; projeto tem janela', () => {
    for (const c of RUA.construcoes) {
      if (c.status === 'em-breve') {
        expect(c.projetoSlug).toBeUndefined()
        expect(c.janela).toBeUndefined()
      } else {
        expect(c.janela).toBeDefined()
      }
    }
  })

  it('guarda de publicação: provisorias() lista exatamente as imagens marcadas provisórias', () => {
    const marcadas = [
      ...(RUA.vistaGeral.provisoria ? ['vista-geral'] : []),
      ...RUA.construcoes.filter((c) => c.provisoria).map((c) => c.id),
    ]
    expect(provisorias()).toEqual(marcadas)
  })

  it('estado atual dos dados: todas as imagens são reais (nenhuma provisória)', () => {
    expect(provisorias()).toEqual([])
    expect(RUA.vistaGeral.width / RUA.vistaGeral.height).toBeCloseTo(2, 1)
  })

  it('frente.ret existe e fica dentro da frente', () => {
    for (const c of RUA.construcoes) {
      const f = c.frente!
      expect(f.ret).toBeDefined()
      expect(f.ret.x).toBeGreaterThanOrEqual(0)
      expect(f.ret.y).toBeGreaterThanOrEqual(0)
      expect(f.ret.x + f.ret.w).toBeLessThanOrEqual(f.width)
      expect(f.ret.y + f.ret.h).toBeLessThanOrEqual(f.height)
    }
  })

  it('janela: fração em [0,1], cabe na frente e cai dentro de frente.ret', () => {
    for (const c of RUA.construcoes.filter((k) => k.janela)) {
      const j = c.janela!
      const f = c.frente!
      for (const v of [j.x, j.y, j.w, j.h]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
      expect(j.x + j.w).toBeLessThanOrEqual(1)
      expect(j.y + j.h).toBeLessThanOrEqual(1)
      // em px da frente, dentro da construção
      const px = { x: j.x * f.width, y: j.y * f.height, w: j.w * f.width, h: j.h * f.height }
      expect(px.x).toBeGreaterThanOrEqual(f.ret.x)
      expect(px.y).toBeGreaterThanOrEqual(f.ret.y)
      expect(px.x + px.w).toBeLessThanOrEqual(f.ret.x + f.ret.w)
      expect(px.y + px.h).toBeLessThanOrEqual(f.ret.y + f.ret.h)
    }
  })

  it('schema rejeita janela fora de [0,1]', () => {
    const base = structuredClone(dados) as typeof dados
    const j = base.construcoes[0].janela as { x: number; w: number }
    j.x = 0.9
    j.w = 0.3
    expect(ruaSchema.safeParse(base).success).toBe(false)
  })

  it('schema exige frente.ret quando há frente', () => {
    const base = structuredClone(dados) as typeof dados
    delete (base.construcoes[1].frente as { ret?: unknown }).ret
    expect(ruaSchema.safeParse(base).success).toBe(false)
  })
})

describe('rua: arquivos', () => {
  it('as imagens referenciadas existem em public/', async () => {
    const { existsSync } = await import('node:fs')
    const { join } = await import('node:path')
    const vars = (i: { src: string; srcWebp: string; src1280: string; src1280Webp: string; acesa: string; acesa1280: string }) => [
      i.src, i.srcWebp, i.src1280, i.src1280Webp, i.acesa, i.acesa1280,
    ]
    const srcs = [
      ...vars(RUA.vistaGeral),
      ...RUA.construcoes.flatMap((c) => [
        ...vars(c.frente!),
        c.janela?.perto, c.janela?.pertoWebp, c.janela?.perto1280, c.janela?.perto1280Webp,
      ]),
    ].filter(Boolean) as string[]
    for (const s of srcs) expect(existsSync(join(process.cwd(), 'public', s)), s).toBe(true)
  })
})

describe('rua: máscaras', () => {
  it('rasteriza sem antisserrilhado (só 0 e 255)', () => {
    const m = rasteriza(
      [
        [1, 1],
        [9, 2],
        [4, 8],
      ],
      12,
      10,
    )
    expect(m.length).toBe(120)
    expect(new Set(m)).toEqual(new Set([0, 255]))
    expect(m[5 * 12 + 4]).toBe(255)
    expect(m[0]).toBe(0)
  })

  it('mapa de ids: R = índice + 1, fundo 0', () => {
    const ids = mapaDeIds(
      [
        [[0, 0], [4, 0], [4, 4], [0, 4]],
        [[5, 5], [9, 5], [9, 9], [5, 9]],
      ],
      10,
      10,
    )
    expect(ids[(2 * 10 + 2) * 3]).toBe(1)
    expect(ids[(7 * 10 + 7) * 3]).toBe(2)
    expect(ids[(4 * 10 + 9) * 3]).toBe(0)
  })

  it('ids.bin (metade da resolução, corridas): lido de volta, acerta as mesmas construções do mapa cheio longe das bordas', () => {
    const W = RUA.vistaGeral.width
    const H = RUA.vistaGeral.height
    const polis = RUA.construcoes.map((c) => c.mascara.poligono)
    const cheio = mapaDeIds(polis, W, H)
    const bin = mapaDeIdsBin(polis, W, H, 2)
    const m = mapaDoBin(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer)
    expect([m.w, m.h]).toEqual([W / 2, H / 2])
    expect(bin.byteLength).toBeLessThan(64 * 1024)
    const em = (x: number, y: number) => cheio[(y * W + x) * 3]
    let conferidos = 0
    for (let y = 4; y < H - 4; y += 7) {
      for (let x = 4; x < W - 4; x += 7) {
        const v = em(x, y)
        // só onde a vizinhança de 3 px é uniforme (na borda a metade da resolução pode cair do outro lado)
        if (em(x - 3, y) !== v || em(x + 3, y) !== v || em(x, y - 3) !== v || em(x, y + 3) !== v) continue
        expect(idEm(m.dados, m.w, m.h, x / 2, y / 2, 0)).toBe(v)
        conferidos++
      }
    }
    expect(conferidos).toBeGreaterThan(10000)
    // o arquivo publicado é este mesmo (npm run rua:ids)
    expect(Buffer.from(readFileSync('public/rua/ids.bin')).equals(Buffer.from(bin))).toBe(true)
  })
})
