// Peças da cena do convite (cena 7), separadas do componente para os testes.

/**
 * O recolher do convite: o recorte encolhe para `sx` × `sy` (a moldura final: 52% × 82% no computador, como um
 * corte de 24% de cada lado e 9% em cima e embaixo) e a foto dentro desencolhe 1/sx × 1/sy. O rodapé cresce de
 * `rodapeDe` a 1 e acende, do momento em que entra pelo pé da tela até chegar a `fim` do alto.
 */
export const FECHO = {
  desk: { sx: 0.52, sy: 0.82 },
  cel: { sx: 0.64, sy: 0.9 },
  rodapeDe: 0.9,
  fim: 0.2,
} as const

/** a escala vista da foto (recorte × foto dentro) em cada eixo: 1 quer dizer parada e sem deformar */
export const escalaVista = (recorte: number, dentro: number) => recorte * dentro
