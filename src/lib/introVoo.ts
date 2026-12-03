/**
 * O voo do logo da abertura até o logotipo da barra do topo (FLIP): funções puras, sem DOM.
 * O logo central é transformado a partir do canto superior esquerdo (`transform-origin: 0 0`).
 */

export type Caixa = { left: number; top: number; width: number; height: number }

/** Curva `cubic-bezier(x1, y1, x2, y2)` do CSS: recebe o progresso linear (0..1) e devolve o progresso da curva. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (p: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const x = (s: number) => ((ax * s + bx) * s + cx) * s
  const y = (s: number) => ((ay * s + by) * s + cy) * s
  const dx = (s: number) => (3 * ax * s + 2 * bx) * s + cx
  return (p) => {
    if (p <= 0) return 0
    if (p >= 1) return 1
    // Newton; se a derivada some, bissecção
    let s = p
    for (let i = 0; i < 8; i++) {
      const e = x(s) - p
      if (Math.abs(e) < 1e-7) return y(s)
      const d = dx(s)
      if (Math.abs(d) < 1e-6) break
      s -= e / d
    }
    let lo = 0
    let hi = 1
    s = p
    for (let i = 0; i < 40; i++) {
      const v = x(s)
      if (Math.abs(v - p) < 1e-7) break
      if (v < p) lo = s
      else hi = s
      s = (lo + hi) / 2
    }
    return y(s)
  }
}

/** A curva do voo (spec: suave, `cubic-bezier(0.65, 0, 0.35, 1)`). */
export const vooEase = cubicBezier(0.65, 0, 0.35, 1)

/**
 * Transformação do logo central no progresso linear `p` (0..1) do voo: de `de` (a caixa dele sem transformação)
 * até `para` (a caixa do logotipo do topo). Escala uniforme pela largura: os dois têm o mesmo desenho em `em`.
 */
export function vooTransform(de: Caixa, para: Caixa, p: number): { x: number; y: number; scale: number } {
  const e = vooEase(Math.min(Math.max(p, 0), 1))
  const alvo = de.width > 0 ? para.width / de.width : 1
  return {
    x: (para.left - de.left) * e,
    y: (para.top - de.top) * e,
    scale: 1 + (alvo - 1) * e,
  }
}

/** Cor RGBA, componentes 0..255 e alfa 0..1. */
export type Rgba = [number, number, number, number]

/** Lê `rgb(...)`/`rgba(...)` do getComputedStyle (com vírgulas ou espaços); `null` em outro formato. */
export function parseRgba(css: string): Rgba | null {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(css.trim())
  if (!m) return null
  const a = m[4] === undefined ? 1 : m[5] ? Number(m[4]) / 100 : Number(m[4])
  return [Number(m[1]), Number(m[2]), Number(m[3]), a]
}

/** Mistura linear de `a` para `b` em `e` (0..1). */
export function mixRgba(a: Rgba, b: Rgba, e: number): Rgba {
  return [0, 1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * e) as Rgba
}

export function rgbaCss(c: Rgba): string {
  const r = (v: number) => Math.round(v)
  return `rgba(${r(c[0])}, ${r(c[1])}, ${r(c[2])}, ${Math.round(c[3] * 1000) / 1000})`
}
