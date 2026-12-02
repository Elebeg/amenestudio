// As contas puras das fotos de um cômodo na página do projeto (FotosDoComodo.tsx).

/** a altura máxima da fila no computador, em px: o CSS usa min(66svh, isto); o `sizes` parte dela */
export const ALTURA_MAX_PX = 640

/** a partir daqui as fotos empilham (a mesma quebra do filme do explorador) */
export const MOVEL_PX = 760

/**
 * o `sizes` de uma foto: no celular, a largura toda; no computador, a largura dela na altura máxima da fila
 * (px inteiros, na proporção natural), que é o maior tamanho em que ela aparece
 */
export function sizesDaFoto(foto: { width: number; height: number }): string {
  return `(max-width: ${MOVEL_PX}px) 100vw, ${Math.round((ALTURA_MAX_PX * foto.width) / foto.height)}px`
}
