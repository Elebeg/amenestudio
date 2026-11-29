// Contas de enquadramento do palco da rua (como o enquadra.js do Arbo). Cada imagem é um bloco do tamanho natural
// dela, posicionado com uma transformação única {x, y, s} (origem no canto superior esquerdo): o ponto (px, py) da
// imagem vai para (x + px·s, y + py·s) na tela. Tudo o que fica dentro do bloco (luz, contorno, alvo do hover)
// herda a mesma transformação.

export type Quadro = { x: number; y: number; s: number }
export type Ret = { x: number; y: number; w: number; h: number }
export type Vista = { w: number; h: number }
export type Margens = { topo: number; base: number; lado: number }

/** quanto da área livre a construção ocupa no repouso */
const AR = 0.84

export const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)

/** encaixa `ret` no viewport, centrado, com `margem` px de folga em volta */
export function enquadrar(ret: Ret, viewport: Vista, margem: number): Quadro {
  const s = Math.min((viewport.w - 2 * margem) / ret.w, (viewport.h - 2 * margem) / ret.h)
  return { x: viewport.w / 2 - (ret.x + ret.w / 2) * s, y: viewport.h / 2 - (ret.y + ret.h / 2) * s, s }
}

/** object-fit: cover com object-position (px, py): o mesmo quadro que o CSS dá à <img> da vista geral */
export function cobre(iw: number, ih: number, vp: Vista, px = 0.5, py = 0.5): Quadro {
  const s = Math.max(vp.w / iw, vp.h / ih)
  return { x: (vp.w - iw * s) * px, y: (vp.h - ih * s) * py, s }
}

/**
 * Quadro de repouso numa construção: o retângulo dela cabe na área livre (entre o cabeçalho e a régua), mas a
 * imagem sempre cobre a tela (sem borda); o retângulo fica o mais perto possível do centro da área.
 */
export function quadroFrente(ret: Ret, iw: number, ih: number, vp: Vista, m: Margens): Quadro {
  const area = { w: Math.max(1, vp.w - 2 * m.lado), h: Math.max(1, vp.h - m.topo - m.base) }
  // a construção ocupa ~84% da área livre: sobra rua dos dois lados
  const s = Math.max(enquadrar(ret, area, 0).s * AR, vp.w / iw, vp.h / ih)
  const cx = m.lado + area.w / 2
  const cy = m.topo + area.h / 2
  return {
    x: clamp(cx - (ret.x + ret.w / 2) * s, vp.w - iw * s, 0),
    y: clamp(cy - (ret.y + ret.h / 2) * s, vp.h - ih * s, 0),
    s,
  }
}

/** quantos px da vista geral valem um px da frente, para a construção (média geométrica dos dois lados) */
const razao = (vg: Ret, ret: Ret) => Math.sqrt((vg.w * vg.h) / (ret.w * ret.h))

/**
 * Quadro da vista geral que põe a construção (retângulo `vg` na vista geral) exatamente onde a frente dela (retângulo
 * `ret` na frente, quadro `tf`) a mostra: mesmo centro e mesma área na tela. É o que faz o dissolve não saltar.
 */
export function alinhaGeral(vg: Ret, ret: Ret, tf: Quadro): Quadro {
  const s = tf.s / razao(vg, ret)
  const cx = tf.x + (ret.x + ret.w / 2) * tf.s
  const cy = tf.y + (ret.y + ret.h / 2) * tf.s
  return { x: cx - (vg.x + vg.w / 2) * s, y: cy - (vg.y + vg.h / 2) * s, s }
}

/** a inversa: onde a frente fica para acompanhar a vista geral no quadro `tg` (pintada junto, quadro a quadro) */
export function frenteNaGeral(vg: Ret, ret: Ret, tg: Quadro): Quadro {
  const s = tg.s * razao(vg, ret)
  const cx = tg.x + (vg.x + vg.w / 2) * tg.s
  const cy = tg.y + (vg.y + vg.h / 2) * tg.s
  return { x: cx - (ret.x + ret.w / 2) * s, y: cy - (ret.y + ret.h / 2) * s, s }
}

export const retNaTela = (t: Quadro, r: Ret): Ret => ({ x: t.x + r.x * t.s, y: t.y + r.y * t.s, w: r.w * t.s, h: r.h * t.s })

export const naTela = (t: Quadro, px: number, py: number): [number, number] => [t.x + px * t.s, t.y + py * t.s]

/** ponto da tela → ponto da imagem */
export const naImagem = (t: Quadro, sx: number, sy: number): [number, number] => [(sx - t.x) / t.s, (sy - t.y) / t.s]

/**
 * Caminho da câmera entre dois quadros: o zoom anda em escala logarítmica (velocidade constante aos olhos) e o
 * ponto da imagem no centro da tela anda em linha reta. Com `teto`, a câmera recua no meio do caminho até no máximo
 * essa escala (o "passo" entre duas casas: a rua aparece com as vizinhas, num zoom em que a vista geral ainda é
 * nítida); nas pontas o quadro é exatamente `a` e `b`.
 */
export function interpola(a: Quadro, b: Quadro, u: number, vp: Vista, teto = Infinity): Quadro {
  const hx = vp.w / 2
  const hy = vp.h / 2
  const ax = (hx - a.x) / a.s
  const ay = (hy - a.y) / a.s
  const bx = (hx - b.x) / b.s
  const by = (hy - b.y) / b.s
  const ls = Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * u
  const f = Math.sin(Math.PI * clamp(u, 0, 1))
  const s = Math.exp(ls * (1 - f) + Math.min(ls, Math.log(teto)) * f)
  const cx = ax + (bx - ax) * u
  const cy = ay + (by - ay) * u
  return { x: hx - cx * s, y: hy - cy * s, s }
}

/**
 * Só a parte rápida da curva pinta com menos pixels: no começo e na cauda lenta (o olho já está na imagem quase
 * parada) a resolução é a cheia, sem "foco" no último quadro.
 */
export const rapido = (u: number) => u > 0.06 && u < 0.88
