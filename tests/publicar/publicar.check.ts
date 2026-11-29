// Rodado só por `npm run check:publicar` (vitest.publicar.config.ts), fora do `npm test`.
import { it, expect } from 'vitest'
import { textosProvisorios } from '@/lib/publicar'
import { provisorias } from '@/content/rua'

it('nada provisório antes de publicar em main', () => {
  const textos = textosProvisorios()
  const imagens = provisorias()
  const linhas = [
    `Textos provisórios (placeholder: true): ${textos.length ? textos.join(', ') : 'nenhum'}`,
    `Imagens provisórias da rua: ${imagens.length ? imagens.join(', ') : 'nenhuma'}`,
  ]
  console.log(`\n${linhas.join('\n')}\n`)
  expect({ textos, imagens }, 'Ainda há itens provisórios: veja docs/publicar.md').toEqual({ textos: [], imagens: [] })
})
