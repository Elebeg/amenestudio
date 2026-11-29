// A textura de pedra com a saturação reduzida (as pedras alaranjadas da borda, repetidas, formam colunas de manchas).
// Era feita no navegador ao abrir a maquete (canvas + getImageData, uma tarefa longa); agora sai pronta daqui.
// Mesma conta do antigo photoMuted (materials.ts): mantém 35% da cor e um leve tom quente.
import sharp from 'sharp'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'public/textures')
const keep = 0.35
const { data, info } = await sharp(path.join(dir, 'stone.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
for (let i = 0; i < data.length; i += 4) {
  const l = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
  data[i] = Math.min(255, l + (data[i] - l) * keep + 4)
  data[i + 1] = l + (data[i + 1] - l) * keep + 1
  data[i + 2] = Math.max(0, l + (data[i + 2] - l) * keep - 4)
}
await sharp(data, { raw: info }).removeAlpha().webp({ quality: 82 }).toFile(path.join(dir, 'stone-muted.webp'))
console.log('stone-muted ok')
