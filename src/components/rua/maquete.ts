// A maquete do explorador: o fundo da cena 3D e a imagem fixa do corte (a reserva sem WebGL, com movimento
// reduzido ou enquanto o modelo carrega), gerada do mesmo modelo por scripts/rua/maquete-corte.mjs.

/** Fundo da cena 3D (antes do tone mapping ACES do pós-processamento): a noite azul do explorador. */
export const FUNDO_MAQUETE = '#1a2430'

/**
 * O mesmo fundo depois do tone mapping (#08121d, medido na imagem fixa): o nível `low` não tem pós-processamento
 * e o three não aplica tone mapping à cor de fundo, então ele recebe a cor final direto.
 */
export const FUNDO_MAQUETE_FINAL = '#08121d'

/** Altura (m) dos pontos dos cômodos sobre a maquete: no meio dos móveis, no centro do cômodo. */
export const ALTURA_PONTO = 0.9
