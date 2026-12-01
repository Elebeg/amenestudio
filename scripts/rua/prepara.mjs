// Prepara as imagens da rua de prédios para public/rua/.
//   ENTRADA=<pasta com os originais> npm run rua:prepara
// ATENÇÃO: os originais ficam fora do git (pasta entrada/ ou a apontada por ENTRADA, entregues pelo cliente). Faça
// backup deles ou peça de novo ao cliente: sem eles esta pipeline não regenera public/rua/.
// Entradas:
//   rua-geral.png             a vista geral com os 5 prédios (obrigatória). É menor que 2560 de largura: sobe com lanczos3.
//   frente-predio<N>.png      a frente de cada prédio com `frente` em dados.json (só os que têm projeto são publicados).
//   perto-<nome>.png          a imagem de perto de cada projeto com `perto` (o fim do zoom de entrada).
// Saídas em public/rua/:
//   vista-geral-{2560,1280}.{avif,webp}          a base do site: a versão APAGADA, gerada aqui (apaga())
//   vista-geral-acesa-{2560,1280}.webp           a original (as janelas vieram todas acesas)
//   frente-predio-<N>-... e frente-predio-<N>-acesa-...   o mesmo para a frente
//   perto-<nome>-{2560,1280}.{avif,webp}
// As dimensões vêm de src/content/rua/dados.json. A conferência dos andares é o npm run rua:conferencia.
import sharp from 'sharp'
import { readFile, writeFile, mkdir, access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const ENTRADA = process.env.ENTRADA ? path.resolve(process.env.ENTRADA) : path.join(raiz, 'entrada')
const SAIDA = path.join(raiz, 'public', 'rua')
const dados = JSON.parse(await readFile(path.join(raiz, 'src/content/rua/dados.json'), 'utf8'))

const existe = (p) => access(p).then(() => true, () => false)
async function arquivoDe(...bases) {
  for (const base of bases) {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
      const p = path.join(ENTRADA, `${base}.${ext}`)
      if (await existe(p)) return p
    }
  }
  return null
}

// ---------- versão apagada, em código ----------
// As imagens vieram com todas as janelas acesas. A base do site é a versão apagada: a luz quente das janelas e das
// lajes (quente e clara) é contida para um vidro escuro e frio, e a imagem inteira fica um pouco mais escura e fria.
// A contenção da luz só vale dentro dos prédios (`areas`, retângulos em px, com a borda macia): o brilho quente do
// horizonte não vira vidro. Do topo do térreo para baixo (`ate`, fração da altura) ela diminui: o saguão e a rua
// continuam acesos. A original entra por cima, recortada pelo andar com projeto (o andar "acende").
const passo = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const BORDA = 6 // px: a borda macia das áreas
const naArea = (areas, x, y) =>
  Math.max(
    0,
    ...areas.map((a) =>
      Math.min(passo(a.x - BORDA, a.x + BORDA, x), 1 - passo(a.x + a.w - BORDA, a.x + a.w + BORDA, x), passo(a.y - BORDA, a.y + BORDA, y)),
    ),
  )
async function apaga(buffer, ate, areas) {
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.alloc(data.length)
  const { width: w, height: h } = info
  for (let y = 0; y < h; y++) {
    // 1 nos andares; cai para 0,15 numa faixa logo abaixo do topo do térreo
    const forca = 1 - 0.85 * passo(ate - 0.005, ate + 0.035, y / h)
    for (let x = 0; x < w; x++) {
      const dentro = naArea(areas, x, y)
      const i = (y * w + x) * 3
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      // luz quente (mais vermelho que azul) e clara: janela acesa, laje iluminada
      const quente = passo(0.02, 0.16, (r - b) / 255)
      const luz = passo(0.22, 0.62, l) * quente * forca * dentro
      // o vidro apagado: escuro, um pouco azulado, guardando um resto da forma (l) para a fachada não virar chapada
      const vidro = [20 + 46 * l, 28 + 52 * l, 42 + 62 * l]
      // e a imagem toda: mais escura e mais fria (menos embaixo); igual dentro e fora das áreas, sem emenda no céu
      const f = forca
      const k = 1 - 0.16 * f
      const frio = [r * k * (1 - 0.08 * f), g * k * (1 - 0.03 * f), Math.min(255, b * k * (1 + 0.04 * f))]
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(frio[c] * (1 - 0.9 * luz) + vidro[c] * 0.9 * luz)
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()
}

async function grava(nome, img, formato) {
  const buf = await (formato === 'avif' ? img.avif({ quality: 52, effort: 6 }) : img.webp({ quality: 82 })).toBuffer()
  await writeFile(path.join(SAIDA, nome), buf)
  console.log(`  ${nome}  ${(buf.length / 1024).toFixed(0)} KB`)
}

/** base (AVIF e WebP) em 2560 e 1280 */
async function variantes(prefixo, buffer) {
  for (const largura of [2560, 1280]) {
    const img = sharp(buffer).resize({ width: largura, kernel: 'lanczos3' })
    for (const fmt of ['avif', 'webp']) await grava(`${prefixo}-${largura}.${fmt}`, img.clone(), fmt)
  }
}

/** a apagada como base e a original como acesa (WebP) */
async function apagadaEAcesa(prefixo, original, ate, areas) {
  await variantes(prefixo, await apaga(original, ate, areas))
  await grava(`${prefixo}-acesa-2560.webp`, sharp(original), 'webp')
  await grava(`${prefixo}-acesa-1280.webp`, sharp(original).resize({ width: 1280, kernel: 'lanczos3' }), 'webp')
}

/** o nome-base de uma imagem publicada: '/rua/perto-brava-2560.avif' -> 'perto-brava' */
const baseDe = (src) => path.basename(src).replace(/-2560\.avif$/, '')

await mkdir(SAIDA, { recursive: true })

// vista geral: o topo do térreo fica mais ou menos na mesma altura nos cinco prédios
const geral = await arquivoDe('rua-geral')
if (!geral) throw new Error(`Falta rua-geral.png em ${ENTRADA}.`)
const meta = await sharp(geral).metadata()
console.log(`vista geral: ${meta.width}x${meta.height} -> 2560 (lanczos3)`)
const geral2560 = await sharp(geral).removeAlpha().resize({ width: 2560, kernel: 'lanczos3' }).png().toBuffer()
const m2560 = await sharp(geral2560).metadata()
if (m2560.width !== dados.vistaGeral.width || m2560.height !== dados.vistaGeral.height) {
  throw new Error(`Vista geral ficou ${m2560.width}x${m2560.height}; dados.json espera ${dados.vistaGeral.width}x${dados.vistaGeral.height}.`)
}
await apagadaEAcesa('vista-geral', geral2560, dados.vistaGeral.terreo, dados.predios.map((p) => p.vistaGeral))

// frentes: só as dos prédios que têm `frente` (os do passeio)
for (const p of dados.predios) {
  if (!p.frente) continue
  const base = baseDe(p.frente.src)
  const arq = await arquivoDe(base, `frente-predio${p.ordem}`)
  if (!arq) throw new Error(`Falta ${base}.png (ou frente-predio${p.ordem}.png) em ${ENTRADA}`)
  console.log(`frente ${p.id}`)
  const buf = await sharp(arq).removeAlpha().resize(p.frente.width, p.frente.height, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer()
  // na frente, o próprio prédio e, nas bordas, o que aparece dos vizinhos (sem o céu entre eles)
  const W = p.frente.width
  const vizinhos = [{ x: 0, y: 0.62 * p.frente.height, w: 0.05 * W, h: p.frente.height }, { x: 0.955 * W, y: 0.62 * p.frente.height, w: 0.045 * W, h: p.frente.height }]
  await apagadaEAcesa(base, buf, p.frente.terreo, [p.frente.ret, ...vizinhos])

  // as imagens de perto dos projetos deste prédio (o fim do zoom de entrada)
  for (const pj of p.projetos) {
    if (!pj.perto) continue
    const nome = baseDe(pj.perto.src)
    const arqPerto = await arquivoDe(nome)
    if (!arqPerto) throw new Error(`Falta ${nome}.png em ${ENTRADA}`)
    console.log(`perto ${pj.slug}`)
    const bp = await sharp(arqPerto).removeAlpha().resize(2560, 1440, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer()
    await variantes(nome, bp)
  }
}

console.log('\nPronto.')
