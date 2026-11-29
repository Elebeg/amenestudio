// Rasterização de polígonos SEM antisserrilhado: cada pixel é amostrado no centro (regra par-ímpar),
// então a máscara só tem 0 e 255 e o mapa de ids nunca mistura índices vizinhos.

function dentro(poligono, px, py) {
  let d = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i]
    const [xj, yj] = poligono[j]
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) d = !d
  }
  return d
}

function caixa(poligono, w, h) {
  const xs = poligono.map((p) => p[0])
  const ys = poligono.map((p) => p[1])
  return [
    Math.max(0, Math.floor(Math.min(...xs))),
    Math.max(0, Math.floor(Math.min(...ys))),
    Math.min(w - 1, Math.ceil(Math.max(...xs))),
    Math.min(h - 1, Math.ceil(Math.max(...ys))),
  ]
}

/** máscara de 1 canal (w*h): 255 dentro do polígono, 0 fora */
export function rasteriza(poligono, w, h) {
  const out = new Uint8Array(w * h)
  const [x0, y0, x1, y1] = caixa(poligono, w, h)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (dentro(poligono, x + 0.5, y + 0.5)) out[y * w + x] = 255
    }
  }
  return out
}

/** mapa RGB (w*h*3): R = índice do polígono + 1 (0 = nada); G e B zerados. Polígonos depois sobrepõem os anteriores. */
export function mapaDeIds(poligonos, w, h) {
  const out = new Uint8Array(w * h * 3)
  poligonos.forEach((poligono, i) => {
    const [x0, y0, x1, y1] = caixa(poligono, w, h)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (dentro(poligono, x + 0.5, y + 0.5)) out[(y * w + x) * 3] = i + 1
      }
    }
  })
  return out
}

/**
 * O mapa de ids do navegador (public/rua/ids.bin): índice + 1 por pixel (0 = nada), em 1/`fator` da resolução da
 * vista geral. Formato: cabeçalho de 4 bytes (largura e altura, Uint16 little-endian) e depois as corridas da
 * imagem achatada, cada uma com 3 bytes (valor Uint8, comprimento Uint16 LE, até 65535). As regiões são chapadas:
 * o arquivo fica com dezenas de KB e o navegador o lê com fetch().arrayBuffer() e fill(), sem decodificar imagem,
 * sem canvas e sem getImageData. Cada pixel é amostrado no centro do bloco da imagem de origem (sem antisserrilhado).
 */
export function mapaDeIdsBin(poligonos, w, h, fator = 2) {
  const mw = Math.round(w / fator)
  const mh = Math.round(h / fator)
  const px = new Uint8Array(mw * mh)
  poligonos.forEach((poligono, i) => {
    const [x0, y0, x1, y1] = caixa(poligono, w, h)
    for (let y = Math.floor(y0 / fator); y <= Math.min(mh - 1, Math.ceil(y1 / fator)); y++) {
      for (let x = Math.floor(x0 / fator); x <= Math.min(mw - 1, Math.ceil(x1 / fator)); x++) {
        if (dentro(poligono, (x + 0.5) * fator, (y + 0.5) * fator)) px[y * mw + x] = i + 1
      }
    }
  })
  const corridas = []
  for (let i = 0; i < px.length; ) {
    const v = px[i]
    let n = 1
    while (i + n < px.length && px[i + n] === v && n < 65535) n++
    corridas.push(v, n & 255, n >> 8)
    i += n
  }
  const out = new Uint8Array(4 + corridas.length)
  const dv = new DataView(out.buffer)
  dv.setUint16(0, mw, true)
  dv.setUint16(2, mh, true)
  out.set(corridas, 4)
  return out
}
