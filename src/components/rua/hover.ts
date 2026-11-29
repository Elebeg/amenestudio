// Hit-test por máscara, como o fachada.js do Arbo: o mapa de ids (public/rua/ids.png, R = índice + 1, sem
// antisserrilhado) é lido uma vez num canvas e vira um Uint8Array do tamanho da vista geral; achar a construção sob
// o cursor é um acesso direto a esse array, com o cursor levado às coordenadas da imagem pela inversa do quadro.
import type { Ret } from './palco'

export type MapaIds = { dados: Uint8Array; w: number; h: number }

/** canal R de um RGBA (ImageData.data) → um byte por pixel */
export function mapaDeIdsRGBA(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const m = new Uint8Array(w * h)
  for (let i = 0, j = 0; i < m.length; i++, j += 4) m[i] = rgba[j]
  return m
}

/**
 * Valor do mapa no ponto (x, y) da imagem (0 = nenhuma construção). Com `tol` > 0, procura em anéis de até `tol`
 * pixels em volta: o cursor não "cai" na fresta entre o contorno e o fundo.
 */
export function idEm(mapa: Uint8Array, w: number, h: number, x: number, y: number, tol = 3): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const le = (px: number, py: number) => (px >= 0 && py >= 0 && px < w && py < h ? mapa[py * w + px] : 0)
  const v = le(ix, iy)
  if (v) return v
  for (let k = 1; k <= tol; k++) {
    for (let dy = -k; dy <= k; dy++) {
      for (let dx = -k; dx <= k; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== k) continue
        const u = le(ix + dx, iy + dy)
        if (u) return u
      }
    }
  }
  return 0
}

/**
 * Ponto da imagem da frente → ponto da vista geral, levando o retângulo da construção na frente (`ret`) no dela na
 * vista geral (`vg`). É assim que o mapa de ids (que só existe na vista geral) responde também com a frente na tela.
 */
export function frenteParaGeral(vg: Ret, ret: Ret, px: number, py: number): [number, number] {
  return [vg.x + ((px - ret.x) / ret.w) * vg.w, vg.y + ((py - ret.y) / ret.h) * vg.h]
}

/** carrega o mapa sem conversão de cor (o R tem de chegar intacto) */
export async function carregaMapa(url: string): Promise<MapaIds> {
  const blob = await fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    return r.blob()
  })
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(bmp, 0, 0)
  const d = g.getImageData(0, 0, bmp.width, bmp.height).data
  bmp.close?.()
  return { dados: mapaDeIdsRGBA(d, c.width, c.height), w: c.width, h: c.height }
}
