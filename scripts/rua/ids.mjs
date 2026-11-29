// Refaz só o mapa de ids do navegador (public/rua/ids.bin) a partir de src/content/rua/dados.json, sem as imagens
// originais da pasta entrada/.
//   npm run rua:ids
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mapaDeIdsBin } from './mascaras.mjs'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const dados = JSON.parse(await readFile(path.join(raiz, 'src/content/rua/dados.json'), 'utf8'))
const { width: W, height: H } = dados.vistaGeral
const bin = mapaDeIdsBin(dados.construcoes.map((c) => c.mascara.poligono), W, H, 2)
await writeFile(path.join(raiz, 'public/rua/ids.bin'), bin)
console.log(`ids.bin ${bin.length} bytes`)
