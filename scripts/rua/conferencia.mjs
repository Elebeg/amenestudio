// Conferência visual da rua de prédios (não é servida pelo site):
//   npm run rua:conferencia
// - conferencia-frente-<id>.jpg: os andares numerados (1 embaixo) sobre a frente original de cada prédio com frente,
//   o andar com projeto em destaque e, tracejado, o alvo do zoom de entrada (o trecho que a imagem de perto mostra);
// - conferencia-perto-<slug>.jpg: o mesmo andar na imagem de perto (`recorte`), para comparar as duas;
// - conferencia-vista-geral.jpg: o retângulo de cada prédio sobre a vista geral, e os andares com projeto.
// Saída em .superpowers/sdd/2026-11-30-predios/shots/ (ou em DESTINO). Os andares seguem andaresDe() de
// src/content/rua/index.ts: faixas iguais dentro de `fachada`.
import sharp from 'sharp'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const dados = JSON.parse(await readFile(path.join(raiz, 'src/content/rua/dados.json'), 'utf8'))
const DESTINO = process.env.DESTINO ? path.resolve(process.env.DESTINO) : path.join(raiz, '.superpowers/sdd/2026-11-30-predios/shots')
await mkdir(DESTINO, { recursive: true })

const publica = (src) => path.join(raiz, 'public', src)
const LETRA = 'font-family="Arial, Helvetica, sans-serif" font-weight="700"'

/** os andares em px da frente: faixas iguais dentro da fachada, o 1 embaixo (como andaresDe) */
function andares(p) {
  const { width: W, height: H, fachada: f } = p.frente
  const limite = (k) => (f.y + f.h * (1 - k / p.andares)) * H
  return Array.from({ length: p.andares }, (_, k) => ({
    numero: k + 1,
    x: f.x * W,
    y: limite(k + 1),
    w: f.w * W,
    h: limite(k) - limite(k + 1),
  }))
}

async function grava(nome, base, svg) {
  const destino = path.join(DESTINO, nome)
  await sharp(base).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 86 }).toFile(destino)
  console.log(`Conferência: ${destino}`)
}

for (const p of dados.predios.filter((q) => q.frente)) {
  const { width: W, height: H } = p.frente
  const comProjeto = new Map(p.projetos.map((pj) => [pj.andar, pj]))
  const formas = andares(p)
    .map((a) => {
      const pj = comProjeto.get(a.numero)
      const cor = pj ? '#ffd60a' : a.numero % 2 ? '#0a84ff' : '#34c759'
      let s =
        `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" fill="${cor}" fill-opacity="${pj ? 0.18 : 0.08}" stroke="${cor}" stroke-width="${pj ? 3 : 1.5}"/>` +
        `<text x="${a.x - 14}" y="${a.y + a.h / 2 + 9}" text-anchor="end" ${LETRA} font-size="26" fill="${cor}" stroke="#000" stroke-width="0.8">${a.numero}</text>`
      if (pj) {
        s += `<text x="${a.x + a.w + 16}" y="${a.y + a.h / 2 + 10}" ${LETRA} font-size="28" fill="#ffd60a" stroke="#000" stroke-width="0.8">${a.numero}º andar: ${pj.slug}</text>`
        if (pj.perto) {
          const t = pj.perto.trecho
          s += `<rect x="${t.x * W}" y="${a.y - 3}" width="${t.w * W}" height="${a.h + 6}" fill="none" stroke="#ff2d92" stroke-width="2" stroke-dasharray="8 6"/>`
        }
      }
      return s
    })
    .join('')
  const r = p.frente.ret
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
    `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="#ff3b30" stroke-width="2" stroke-dasharray="12 8"/>` +
    formas +
    `</svg>`
  await grava(`conferencia-frente-${p.id}.jpg`, publica(p.frente.acesa), svg)

  for (const pj of p.projetos.filter((q) => q.perto)) {
    const c = pj.perto.recorte
    const PW = 2560
    const PH = 1440
    const svgPerto =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}">` +
      `<rect x="${c.x * PW}" y="${c.y * PH}" width="${c.w * PW}" height="${c.h * PH}" fill="#ffd60a" fill-opacity="0.1" stroke="#ffd60a" stroke-width="4"/>` +
      `<text x="${c.x * PW + 20}" y="${c.y * PH + 56}" ${LETRA} font-size="44" fill="#ffd60a" stroke="#000" stroke-width="1">${pj.andar}º andar (${pj.slug})</text>` +
      `</svg>`
    await grava(`conferencia-perto-${pj.slug}.jpg`, publica(pj.perto.src.replace(/\.avif$/, '.webp')), svgPerto)
  }
}

// vista geral: o retângulo de cada prédio e, nos que têm frente, os andares com projeto levados até ela
const { width: GW, height: GH } = dados.vistaGeral
const cores = ['#ff3b30', '#34c759', '#0a84ff', '#ffd60a', '#ff2d92']
const formas = dados.predios
  .map((p, i) => {
    const r = p.vistaGeral
    const cor = cores[i % cores.length]
    let s =
      `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${cor}" fill-opacity="0.08" stroke="${cor}" stroke-width="3"/>` +
      `<circle cx="${r.x + r.w / 2}" cy="${Math.max(26, r.y - 30)}" r="24" fill="${cor}"/>` +
      `<text x="${r.x + r.w / 2}" y="${Math.max(26, r.y - 30) + 11}" text-anchor="middle" ${LETRA} font-size="30" fill="#000">${p.ordem}</text>` +
      `<text x="${r.x + r.w / 2}" y="${r.y + r.h + 40}" text-anchor="middle" ${LETRA} font-size="26" fill="${cor}" stroke="#000" stroke-width="0.6">${p.andares} andares</text>`
    if (p.frente) {
      const f = p.frente.ret
      for (const a of andares(p).filter((x) => p.projetos.some((pj) => pj.andar === x.numero))) {
        // o mesmo afim do site (frenteParaGeral): o retângulo do prédio na frente vai no da vista geral
        const gx = (x) => r.x + ((x - f.x) / f.w) * r.w
        const gy = (y) => r.y + ((y - f.y) / f.h) * r.h
        s += `<rect x="${gx(a.x)}" y="${gy(a.y)}" width="${gx(a.x + a.w) - gx(a.x)}" height="${gy(a.y + a.h) - gy(a.y)}" fill="#ffd60a" fill-opacity="0.35" stroke="#ffd60a" stroke-width="2"/>`
      }
    }
    return s
  })
  .join('')
await grava(
  'conferencia-vista-geral.jpg',
  publica(dados.vistaGeral.acesa),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${GW}" height="${GH}">${formas}</svg>`,
)
