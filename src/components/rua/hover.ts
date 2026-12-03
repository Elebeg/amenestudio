// Hit-test da rua de prédios, só com retângulos: na vista geral, o retângulo de cada prédio; na frente, as faixas dos
// andares (iguais, dentro da fachada). Os prédios são retângulos e os andares são faixas horizontais, então os
// retângulos são exatos o bastante e não há mapa de ids para baixar (o antigo ids.bin saiu).
import type { Ret } from './palco'

/**
 * Ponto da imagem da frente → ponto da vista geral, levando o retângulo do prédio na frente (`ret`) no dele na
 * vista geral (`vg`). É o mesmo afim nos dois sentidos (geralParaFrente).
 */
export function frenteParaGeral(vg: Ret, ret: Ret, px: number, py: number): [number, number] {
  return [vg.x + ((px - ret.x) / ret.w) * vg.w, vg.y + ((py - ret.y) / ret.h) * vg.h]
}

/** a inversa de frenteParaGeral */
export function geralParaFrente(vg: Ret, ret: Ret, gx: number, gy: number): [number, number] {
  return [ret.x + ((gx - vg.x) / vg.w) * ret.w, ret.y + ((gy - vg.y) / vg.h) * ret.h]
}

/** um retângulo da frente levado à vista geral */
export function retNaGeral(vg: Ret, ret: Ret, r: Ret): Ret {
  const [x0, y0] = frenteParaGeral(vg, ret, r.x, r.y)
  const [x1, y1] = frenteParaGeral(vg, ret, r.x + r.w, r.y + r.h)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

const dentro = (r: Ret, x: number, y: number, tol = 0) => x >= r.x - tol && x < r.x + r.w + tol && y >= r.y - tol && y < r.y + r.h + tol

/** o índice do retângulo sob o ponto (com `tol` px de folga em volta), ou null */
export function retEm(rets: Ret[], x: number, y: number, tol = 0): number | null {
  const i = rets.findIndex((r) => dentro(r, x, y))
  if (i >= 0) return i
  if (tol <= 0) return null
  const j = rets.findIndex((r) => dentro(r, x, y, tol))
  return j >= 0 ? j : null
}
