// O filme de fotos (spec 2026-12-01, "Tela do projeto"): as fotos do projeto lado a lado, todas na mesma altura e
// cada uma na sua proporção natural. Aqui ficam as contas puras da faixa; quem anda com ela é o Filme.tsx.
//
// Convenção: a faixa anda por `translateX` (x <= 0). A foto i fica, na faixa, de desl[i] a desl[i] + larg[i]; na
// tela, de desl[i] + x a desl[i] + larg[i] + x.
import type { RoomId } from '@/content/projetos'

export type FotoFilme = { src: string; width: number; height: number; alt: string; comodo: RoomId }

/** a largura de cada foto na altura dada, na proporção natural dela (px inteiros: nada de meio pixel na borda) */
export function larguras(fotos: FotoFilme[], altura: number): number[] {
  return fotos.map((f) => Math.round((altura * f.width) / f.height))
}

/** o x de cada foto na faixa: a primeira depois da folga inicial (a lâmina do texto), as outras separadas pelo vão */
export function deslocamentos(larguras: number[], vao: number, folgaInicial: number): number[] {
  const out: number[] = []
  let x = folgaInicial
  for (const w of larguras) {
    out.push(x)
    x += w + vao
  }
  return out
}

/** o fim da faixa: a borda direita da última foto (ou a folga inicial, sem fotos) */
export const fimDaFaixa = (desl: number[], larg: number[]) => (desl.length ? desl[desl.length - 1] + larg[larg.length - 1] : 0)

/** o translateX mais à esquerda: a última foto encostada na margem direita (nunca passa do começo) */
export const limiteDaFaixa = (viewport: number, desl: number[], larg: number[], margem = 0) =>
  Math.min(0, viewport - fimDaFaixa(desl, larg) - margem)

/** limita o translateX aos extremos da faixa */
export const limita = (x: number, viewport: number, desl: number[], larg: number[], margem = 0) =>
  Math.max(limiteDaFaixa(viewport, desl, larg, margem), Math.min(0, x))

/** a foto cujo centro está mais perto do centro da tela, com a faixa em `x` (-1 sem fotos) */
export function fotoNaPosicao(x: number, viewport: number, desl: number[], larg: number[]): number {
  const centro = viewport / 2 - x
  let melhor = -1
  let dist = Infinity
  for (let i = 0; i < desl.length; i++) {
    const d = Math.abs(desl[i] + larg[i] / 2 - centro)
    if (d < dist) {
      dist = d
      melhor = i
    }
  }
  return melhor
}

/** o cômodo da foto mais perto do centro da tela */
export function comodoNaPosicao(x: number, viewport: number, fotos: FotoFilme[], desl: number[], larg: number[]): RoomId {
  const i = fotoNaPosicao(x, viewport, desl, larg)
  return fotos[Math.max(0, i)].comodo
}

/** o translateX que centraliza a foto i, limitado aos extremos da faixa (`margem`: a folga depois da última) */
export function alvoParaFoto(i: number, viewport: number, desl: number[], larg: number[], margem = 0): number {
  return limita(viewport / 2 - desl[i] - larg[i] / 2, viewport, desl, larg, margem)
}

/** as fotos que tocam a tela, com `folga` telas de sobra para cada lado (as que carregam já, sem esperar) */
export function fotosPerto(x: number, viewport: number, desl: number[], larg: number[], folga = 1): number[] {
  const a = -x - folga * viewport
  const b = -x + viewport * (1 + folga)
  const out: number[] = []
  for (let i = 0; i < desl.length; i++) if (desl[i] + larg[i] > a && desl[i] < b) out.push(i)
  return out
}

/** a altura das fotos: ~84% da altura útil (decisão do construtor, revisão C4), sem deixar uma foto deitada mais larga que a tela */
export function alturaDoFilme(util: number, viewport: number, fotos: Pick<FotoFilme, 'width' | 'height'>[], frac = 0.84, lado = 0.86) {
  const maisLarga = fotos.reduce((m, f) => Math.max(m, f.width / f.height), 1)
  return Math.max(120, Math.round(Math.min(util * frac, (viewport * lado) / maisLarga)))
}
