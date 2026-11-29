// Peças puras do slider dos princípios (cena 2), separadas do componente para os testes.

/** troca sozinho a cada 6,5 s (com a barra enchendo), enquanto está na tela e sem hover/foco */
export const AUTO_S = 6.5

/** o índice depois de andar `d` (±1) num ciclo de `n` */
export const passo = (atual: number, d: number, n: number) => (((atual + d) % n) + n) % n

/**
 * A URL do `srcSet` (descritores `w`) que o navegador escolheria para `px` pixels de imagem na tela: a menor que
 * cobre, ou a maior de todas. É a que a pré-carga baixa enquanto a pessoa está na rua.
 */
export function escolheDoSrcSet(srcSet: string, px: number): string | null {
  const cands = srcSet
    .split(',')
    .map((c) => c.trim().split(/\s+/))
    .filter((c) => c.length === 2 && c[1].endsWith('w'))
    .map(([url, w]) => ({ url, w: parseInt(w, 10) }))
    .sort((a, b) => a.w - b.w)
  if (!cands.length) return null
  return (cands.find((c) => c.w >= px) ?? cands[cands.length - 1]).url
}
