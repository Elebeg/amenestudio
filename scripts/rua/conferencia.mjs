// Conferência visual: contornos e números das construções sobre a vista geral.
//   npm run rua:conferencia   ->   scripts/rua/out/conferencia.jpg  (não é servida pelo site)
import sharp from 'sharp'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const dados = JSON.parse(await readFile(path.join(raiz, 'src/content/rua/dados.json'), 'utf8'))
const { width: W, height: H } = dados.vistaGeral

const base = path.join(raiz, 'public/rua/vista-geral-2560.webp')
const cores = ['#ff3b30', '#34c759', '#0a84ff', '#ffd60a', '#ff2d92']
const formas = dados.construcoes
  .map((c, i) => {
    const pts = c.mascara.poligono.map((p) => p.join(',')).join(' ')
    const r = c.vistaGeral
    const cor = cores[i % cores.length]
    return (
      `<polygon points="${pts}" fill="${cor}" fill-opacity="0.12" stroke="${cor}" stroke-width="3"/>` +
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="${cor}" stroke-width="1.5" stroke-dasharray="10 8"/>` +
      `<circle cx="${r.x + 34}" cy="${r.y + 34}" r="26" fill="${cor}"/>` +
      `<text x="${r.x + 34}" y="${r.y + 46}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="#000">${c.ordem}</text>`
    )
  })
  .join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${formas}</svg>`

await mkdir(path.join(raiz, 'scripts/rua/out'), { recursive: true })
const destino = path.join(raiz, 'scripts/rua/out/conferencia.jpg')
await sharp(await readFile(base)).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 88 }).toFile(destino)
console.log(`Conferência: ${destino}`)
