import { site, type SiteConfig } from '@/config/site'
import { getProjects } from '@/content/projetos'
import type { Projeto } from '@/content/projetos'

/**
 * Trava de publicação dos textos: lista tudo o que ainda está com `placeholder: true`.
 * Percorre todas as chaves de `site` (nada fica de fora por nome) e os projetos.
 * Vazio = textos prontos para publicar em main. As imagens da rua têm a sua lista em `provisorias()`.
 * Rode `npm run check:publicar` antes do merge em main (ver docs/publicar.md).
 */
export function textosProvisorios(s: SiteConfig = site, projetos: Projeto[] = getProjects()): string[] {
  const doSite = Object.entries(s)
    .filter(([, v]) => typeof v === 'object' && v !== null && (v as { placeholder?: unknown }).placeholder === true)
    .map(([k]) => `site.${k}`)
  const dosProjetos = projetos.filter((p) => p.placeholder).map((p) => `projeto.${p.slug}`)
  return [...doSite, ...dosProjetos]
}
