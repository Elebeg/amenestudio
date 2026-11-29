// A imagem fixa do corte: a reserva do explorador sem WebGL, com movimento reduzido ou enquanto o modelo
// carrega. É uma foto da própria maquete 3D (o mesmo modelo, a mesma luz e a mesma pose do corte), tirada
// num Chrome headless da página /dev/maquete, que só existe fora de produção.
//   npm run dev                      (em outro terminal)
//   npm run rua:maquete [-- http://localhost:3000]
// Saídas: public/rua/maquete-corte-{2400,1200}.webp e src/content/rua/maquete-corte.json (tamanho lógico, o
// retângulo da maquete na imagem, os pontos dos cômodos e a cor do fundo, para a reserva casar com a cena 3D).
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const base = process.argv[2] ?? 'http://localhost:3000'

const navegador = await chromium.launch({
  // WebGL por software no headless (o mesmo dos e2e): lento, mas o quadro sai igual
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const pagina = await navegador.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 })
  await pagina.goto(`${base}/dev/maquete`, { waitUntil: 'load', timeout: 180_000 })
  await pagina.waitForSelector('[data-maquete-dev][data-pronto="true"]', { timeout: 180_000 })
  // a luz e as paredes ainda assentam por alguns quadros depois de "pronto"
  await pagina.waitForTimeout(3000)
  const info = await pagina.evaluate(() => window.__maquete)
  // o próprio canvas (preserveDrawingBuffer na página de captura): sem depender do compositor do headless
  const url = await pagina.evaluate(() => document.querySelector('[data-maquete-dev] canvas').toDataURL('image/png'))
  const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')

  const { data } = await sharp(png).extract({ left: 4, top: 4, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
  const fundo = `#${[data[0], data[1], data[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`

  for (const w of [2400, 1200]) {
    const saida = path.join(raiz, 'public', 'rua', `maquete-corte-${w}.webp`)
    await sharp(png).resize(w).webp({ quality: 84, smartSubsample: true }).toFile(saida)
    console.log('ok', path.relative(raiz, saida))
  }
  const json = { largura: info.w, altura: info.h, fundo, foco: info.foco, pontos: info.pontos }
  await writeFile(path.join(raiz, 'src/content/rua/maquete-corte.json'), `${JSON.stringify(json, null, 2)}\n`)
  console.log('ok src/content/rua/maquete-corte.json', fundo)
} finally {
  await navegador.close()
}
