import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { RUA, andaresDe, getPredio, predioDoProjeto, prediosDoPasseio, provisorias } from '@/content/rua'
import { ruaSchema } from '@/content/rua/schema'
import dados from '@/content/rua/dados.json'
import { getProject } from '@/content/projetos'

const { width: W, height: H } = RUA.vistaGeral
const predio3 = getPredio('predio-3')!

describe('rua de prédios: dados', () => {
  it('5 prédios na ordem, com 15, 10, 22, 15 e 9 andares', () => {
    expect(RUA.predios.map((p) => p.ordem)).toEqual([1, 2, 3, 4, 5])
    expect(RUA.predios.map((p) => p.id)).toEqual(['predio-1', 'predio-2', 'predio-3', 'predio-4', 'predio-5'])
    expect(RUA.predios.map((p) => p.andares)).toEqual([15, 10, 22, 15, 9])
  })

  it('o Apartamento Brava fica no 12º andar do prédio do meio (o 3º)', () => {
    const r = predioDoProjeto('apartamento-brava')!
    expect(r.predio.id).toBe('predio-3')
    expect(r.andar).toBe(12)
    expect(predioDoProjeto('nao-existe')).toBeUndefined()
    expect(getPredio('nada')).toBeUndefined()
  })

  it('andaresDe(prédio 3): 22 faixas sem sobreposição que cobrem a fachada, o 1 embaixo', () => {
    const f = predio3.frente!.fachada
    const as = andaresDe(predio3)
    expect(as).toHaveLength(22)
    expect(as.map((a) => a.numero)).toEqual(Array.from({ length: 22 }, (_, k) => k + 1))
    // de baixo para cima: o 1 encosta no topo do térreo (fim da fachada), o 22 no topo dela
    expect(as[0].ret.y + as[0].ret.h).toBeCloseTo(f.y + f.h, 12)
    expect(as[21].ret.y).toBeCloseTo(f.y, 12)
    for (let k = 1; k < as.length; k++) {
      // o de cima começa exatamente onde o de baixo termina: nem fresta, nem sobreposição
      expect(as[k].ret.y + as[k].ret.h).toBeCloseTo(as[k - 1].ret.y, 12)
      expect(as[k].ret.y).toBeLessThan(as[k - 1].ret.y)
    }
    const soma = as.reduce((t, a) => t + a.ret.h, 0)
    expect(soma).toBeCloseTo(f.h, 12)
    for (const a of as) {
      expect(a.ret.x).toBe(f.x)
      expect(a.ret.w).toBe(f.w)
      // faixas iguais
      expect(a.ret.h).toBeCloseTo(f.h / 22, 12)
    }
  })

  it('o passeio para só nos prédios com projeto: hoje, só o prédio 3', () => {
    expect(prediosDoPasseio().map((p) => p.id)).toEqual(['predio-3'])
  })

  it('todo slug dos projetos existe; todo andar com projeto fica entre 1 e o último andar', () => {
    for (const p of RUA.predios) {
      for (const pj of p.projetos) {
        expect(getProject(pj.slug), pj.slug).toBeDefined()
        expect(pj.andar).toBeGreaterThanOrEqual(1)
        expect(pj.andar).toBeLessThanOrEqual(p.andares)
      }
    }
  })

  it('um prédio com projeto tem frente, com o prédio (ret) e a fachada dentro dela', () => {
    for (const p of RUA.predios.filter((q) => q.projetos.length > 0)) {
      const f = p.frente!
      expect(f).toBeDefined()
      expect(f.ret.x).toBeGreaterThanOrEqual(0)
      expect(f.ret.y).toBeGreaterThanOrEqual(0)
      expect(f.ret.x + f.ret.w).toBeLessThanOrEqual(f.width)
      expect(f.ret.y + f.ret.h).toBeLessThanOrEqual(f.height)
      // a fachada (em px) fica dentro do prédio, na largura, e acima do chão
      const fx = f.fachada.x * f.width
      expect(fx).toBeGreaterThanOrEqual(f.ret.x - 1)
      expect(fx + f.fachada.w * f.width).toBeLessThanOrEqual(f.ret.x + f.ret.w + 1)
      expect((f.fachada.y + f.fachada.h) * f.height).toBeLessThan(f.ret.y + f.ret.h)
    }
  })

  it('a imagem de perto: o trecho dela fica dentro da fachada', () => {
    for (const p of RUA.predios) {
      for (const pj of p.projetos.filter((q) => q.perto)) {
        const t = pj.perto!.trecho
        const f = p.frente!.fachada
        expect(t.x).toBeGreaterThanOrEqual(f.x - 1e-9)
        expect(t.x + t.w).toBeLessThanOrEqual(f.x + f.w + 1e-9)
      }
    }
  })

  it('os retângulos dos prédios ficam dentro da vista geral e não se sobrepõem', () => {
    for (const p of RUA.predios) {
      const r = p.vistaGeral
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(W)
      expect(r.y + r.h).toBeLessThanOrEqual(H)
    }
    const ps = RUA.predios
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i].vistaGeral
        const b = ps[j].vistaGeral
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x, `${ps[i].id} x ${ps[j].id}`).toBe(true)
      }
    }
    // da esquerda para a direita, na ordem
    expect(ps.map((p) => p.vistaGeral.x)).toEqual([...ps.map((p) => p.vistaGeral.x)].sort((a, b) => a - b))
  })

  it('a vista geral é a de 1914x822 ampliada para 2560 de largura', () => {
    expect(W).toBe(2560)
    expect(W / H).toBeCloseTo(1914 / 822, 2)
  })

  it('guarda de publicação: provisorias() lista as imagens marcadas provisórias; hoje, nenhuma', () => {
    const marcadas = [...(RUA.vistaGeral.provisoria ? ['vista-geral'] : []), ...RUA.predios.filter((p) => p.provisoria).map((p) => p.id)]
    expect(provisorias()).toEqual(marcadas)
    expect(provisorias()).toEqual([])
  })

  it('schema: andar com projeto acima do último andar não passa', () => {
    const base = structuredClone(dados) as unknown as { predios: { andares: number; projetos: { andar: number }[] }[] }
    base.predios[2].projetos[0].andar = 23
    expect(ruaSchema.safeParse(base).success).toBe(false)
  })

  it('schema: prédio com projeto sem frente não passa', () => {
    const base = structuredClone(dados) as unknown as { predios: { frente?: unknown }[] }
    delete base.predios[2].frente
    expect(ruaSchema.safeParse(base).success).toBe(false)
  })

  it('schema: recorte da imagem de perto fora de [0,1] não passa', () => {
    const base = structuredClone(dados) as unknown as { predios: { projetos: { perto?: { recorte: { x: number; w: number } } }[] }[] }
    const r = base.predios[2].projetos[0].perto!.recorte
    r.x = 0.9
    r.w = 0.3
    expect(ruaSchema.safeParse(base).success).toBe(false)
  })
})

describe('rua de prédios: arquivos', () => {
  it('as imagens referenciadas existem em public/', () => {
    type Img = { src: string; srcWebp: string; src1280: string; src1280Webp: string; acesa?: string; acesa1280?: string }
    const vars = (i: Img) => [i.src, i.srcWebp, i.src1280, i.src1280Webp, i.acesa, i.acesa1280]
    const srcs = [
      ...vars(RUA.vistaGeral),
      ...RUA.predios.flatMap((p) => [...(p.frente ? vars(p.frente) : []), ...p.projetos.flatMap((pj) => (pj.perto ? vars(pj.perto) : []))]),
    ].filter(Boolean) as string[]
    expect(srcs.length).toBeGreaterThan(10)
    for (const s of srcs) expect(existsSync(join(process.cwd(), 'public', s)), s).toBe(true)
  })

  it('as imagens da rua de casas e o mapa de ids saíram', () => {
    for (const velho of ['frente-casa-terrea-2560.avif', 'frente-sobrado-2560.avif', 'frente-predio-2560.avif', 'perto-predio-2560.avif', 'ids.bin']) {
      expect(existsSync(join(process.cwd(), 'public/rua', velho)), velho).toBe(false)
    }
  })
})
