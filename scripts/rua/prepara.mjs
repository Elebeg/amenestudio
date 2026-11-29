// Prepara as imagens da rua para public/rua/.
//   npm run rua:prepara
// ATENÇÃO: os originais ficam em entrada/ (ignorada pelo git, entregues pelo cliente). Faça backup deles ou
// peça de novo ao cliente: sem eles esta pipeline não regenera public/rua/.
// Entradas (pasta entrada/, ignorada pelo git):
//   entrada/rua-geral.png            vista geral real (obrigatória). É menor que 2560 de largura: sobe com lanczos3.
//   entrada/perto-pedra.png          close-up da varanda do Pedra (opcional) -> perto-predio-{2560,1280}
//   entrada/frente-<id>.(png|jpg)    frente nítida de cada construção (obrigatória; ids em dados.json).
// Saídas em public/rua/: vista-geral-{2560,1280}.{avif,webp}, vista-geral-acesa-{2560,1280}.webp,
//   frente-<id>-{2560,1280}.{avif,webp}, frente-<id>-acesa-{2560,1280}.webp e ids.bin (o mapa de ids que o navegador lê).
// Saídas de conferência em scripts/rua/out/ (não publicadas, fora do git): mascara-<id>.png (sem antisserrilhado) e
//   ids.png (R = índice + 1). As dimensões e o contorno vêm de src/content/rua/dados.json.
import sharp from 'sharp'
import { readFile, writeFile, mkdir, access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { rasteriza, mapaDeIds, mapaDeIdsBin } from './mascaras.mjs'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const ENTRADA = path.join(raiz, 'entrada')
const SAIDA = path.join(raiz, 'public', 'rua')
const CONFERENCIA = path.join(raiz, 'scripts', 'rua', 'out')
const dados = JSON.parse(await readFile(path.join(raiz, 'src/content/rua/dados.json'), 'utf8'))

const existe = (p) => access(p).then(() => true, () => false)
const arquivoDe = async (base) => {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
    const p = path.join(ENTRADA, `${base}.${ext}`)
    if (await existe(p)) return p
  }
  return null
}

// ---------- versão acesa, em código ----------
// Janelas e luzes (luminância alta) ganham tint quente #f3c98b com exposição; o resto escurece um pouco, para o
// contraste entre apagado e aceso aparecer. O site mostra a acesa por cima, dentro da máscara de cada construção.
const TINT = [0xf3, 0xc9, 0x8b]
const passo = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
async function acende(buffer) {
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.alloc(data.length)
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    // luz quente de fato (mais vermelho que azul) e clara
    const quente = passo(-0.02, 0.12, (r - b) / 255)
    const azul = passo(0, 0.08, (b - r) / 255) // céu e reflexos azuis ficam de fora
    const w = passo(0.42, 0.72, l) * (0.55 + 0.45 * quente) * (1 - 0.95 * azul)
    const boost = 1 + 0.35 * w
    for (let c = 0; c < 3; c++) {
      const v = [r, g, b][c]
      const tintada = Math.min(255, (v * 0.45 + TINT[c] * 0.55 * (0.6 + l)) * boost)
      out[i + c] = Math.round(v * (1 - w) + tintada * w)
    }
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } })
}

async function grava(nome, img, formato, pasta = SAIDA) {
  const arq = path.join(pasta, nome)
  const buf = await (formato === 'avif' ? img.avif({ quality: 52, effort: 6 }) : formato === 'png' ? img.png() : img.webp({ quality: 82 })).toBuffer()
  await writeFile(arq, buf)
  console.log(`  ${nome}  ${(buf.length / 1024).toFixed(0)} KB`)
}

async function variantes(prefixo, bufferBase, larguraAlvo, comAcesa) {
  for (const largura of [2560, 1280]) {
    const img = sharp(bufferBase).resize({ width: largura, kernel: 'lanczos3', withoutEnlargement: false })
    for (const fmt of ['avif', 'webp']) await grava(`${prefixo}-${largura}.${fmt}`, img.clone(), fmt)
  }
  if (comAcesa) {
    const base2560 = await sharp(bufferBase).resize({ width: larguraAlvo, kernel: 'lanczos3' }).png().toBuffer()
    const acesa = await (await acende(base2560)).png().toBuffer()
    await grava(`${prefixo}-acesa-2560.webp`, sharp(acesa), 'webp')
    await grava(`${prefixo}-acesa-1280.webp`, sharp(acesa).resize({ width: 1280, kernel: 'lanczos3' }), 'webp')
  }
}

await mkdir(SAIDA, { recursive: true })
await mkdir(CONFERENCIA, { recursive: true })

// vista geral real
const geral = await arquivoDe('rua-geral')
if (!geral) throw new Error('Falta entrada/rua-geral.png (vista geral entregue pelo cliente).')
const geralBuf = await sharp(geral).removeAlpha().toBuffer()
const meta = await sharp(geralBuf).metadata()
console.log(`vista geral: ${meta.width}x${meta.height} -> 2560 (lanczos3)`)
const geral2560 = await sharp(geralBuf).resize({ width: 2560, kernel: 'lanczos3' }).png().toBuffer()
const m2560 = await sharp(geral2560).metadata()
if (m2560.width !== dados.vistaGeral.width || m2560.height !== dados.vistaGeral.height) {
  throw new Error(`Vista geral ficou ${m2560.width}x${m2560.height}; dados.json espera ${dados.vistaGeral.width}x${dados.vistaGeral.height}.`)
}
await variantes('vista-geral', geral2560, 2560, true)

// frentes (todas entregues pelo cliente)
for (const c of dados.construcoes) {
  if (!c.frente) continue
  const arq = await arquivoDe(`frente-${c.id}`)
  if (!arq) throw new Error(`Falta entrada/frente-${c.id}.png`)
  console.log(`frente ${c.id}`)
  const buf = await sharp(arq).removeAlpha().resize(2560, 1440, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer()
  await variantes(`frente-${c.id}`, buf, 2560, true)
}

// perto do Pedra (zoom de entrada na janela do 4o andar), opcional
const perto = await arquivoDe('perto-pedra')
if (perto) {
  console.log('perto-predio')
  const buf = await sharp(perto).removeAlpha().resize(2560, 1440, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer()
  await variantes('perto-predio', buf, 2560, false)
}

// máscaras
const { width: W, height: H } = dados.vistaGeral
console.log('máscaras')
for (const c of dados.construcoes) {
  const m = rasteriza(c.mascara.poligono, W, H)
  await grava(`mascara-${c.id}.png`, sharp(Buffer.from(m), { raw: { width: W, height: H, channels: 1 } }), 'png', CONFERENCIA)
}
const ids = mapaDeIds(dados.construcoes.map((c) => c.mascara.poligono), W, H)
await grava('ids.png', sharp(Buffer.from(ids), { raw: { width: W, height: H, channels: 3 } }), 'png', CONFERENCIA)
// o que o navegador lê: um canal, metade da resolução, sem decodificar imagem (npm run rua:ids refaz só este)
await writeFile(path.join(SAIDA, 'ids.bin'), mapaDeIdsBin(dados.construcoes.map((c) => c.mascara.poligono), W, H, 2))

console.log('\nPronto.')
