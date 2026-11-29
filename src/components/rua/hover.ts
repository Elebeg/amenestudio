// Hit-test por máscara, como o fachada.js do Arbo: o mapa de ids (public/rua/ids.bin, um byte por pixel = índice + 1,
// sem antisserrilhado, em metade da resolução da vista geral) é lido uma vez num Uint8Array; achar a construção sob
// o cursor é um acesso direto a esse array, com o cursor levado às coordenadas da imagem pela inversa do quadro.
import type { Ret } from './palco'

export type MapaIds = { dados: Uint8Array; w: number; h: number }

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

/**
 * Lê o ids.bin (scripts/rua/mascaras.mjs, mapaDeIdsBin): cabeçalho de 4 bytes (largura e altura, Uint16 LE) e
 * corridas de 3 bytes (valor, comprimento Uint16 LE).
 */
export function mapaDoBin(buf: ArrayBuffer): MapaIds {
  const b = new Uint8Array(buf)
  const v = new DataView(buf)
  const w = v.getUint16(0, true)
  const h = v.getUint16(2, true)
  const dados = new Uint8Array(w * h)
  let p = 0
  for (let i = 4; i + 2 < b.length; i += 3) {
    const n = b[i + 1] | (b[i + 2] << 8)
    if (b[i]) dados.fill(b[i], p, p + n)
    p += n
  }
  if (p !== w * h) throw new Error(`ids.bin: ${p} pixels para ${w}x${h}`)
  return { dados, w, h }
}

/** carrega o mapa binário (scripts/rua/ids.mjs): sem decodificar imagem, sem canvas, sem getImageData */
export async function carregaMapaBin(url: string): Promise<MapaIds> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  return mapaDoBin(await r.arrayBuffer())
}
