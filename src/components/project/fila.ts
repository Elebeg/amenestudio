// As contas puras das fotos de um cômodo na página do projeto (FotosDoComodo.tsx).

/** a altura máxima da fila no computador, em px: o CSS usa min(66svh, isto); o `sizes` parte dela */
export const ALTURA_MAX_PX = 640

/** a partir daqui as fotos empilham (a mesma quebra do filme do explorador) */
export const MOVEL_PX = 760

/**
 * o `sizes` de uma foto: no celular, a largura toda; no computador, a largura dela na altura máxima da fila
 * (px inteiros, na proporção natural), que é o maior tamanho em que ela aparece.
 * É um limite superior: em telas baixas, onde 66svh fica abaixo de 640 px, a foto aparece menor e o navegador
 * baixa uma versão um pouco maior que o necessário. É o lado seguro (nunca borrada), e o ganho de acertar a altura
 * exata (um `sizes` por faixa de altura de tela) não paga a complexidade.
 */
export function sizesDaFoto(foto: { width: number; height: number }): string {
  return `(max-width: ${MOVEL_PX}px) 100vw, ${Math.round((ALTURA_MAX_PX * foto.width) / foto.height)}px`
}
