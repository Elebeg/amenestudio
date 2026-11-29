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
