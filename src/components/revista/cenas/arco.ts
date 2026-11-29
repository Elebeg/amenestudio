// A geometria do semicírculo (cena 1). Duas versões, cada uma com o seu viewBox: no computador um semicírculo de
// 1600 de largura; no celular um de 400 (mais alto em relação à tela, como um arco de porta). O título corre por um
// arco concêntrico, um pouco para dentro da borda.

export type VersaoArco = {
  /** largura do viewBox; a altura é o raio (o semicírculo inteiro) */
  largura: number
  raio: number
  /** raio do arco do título */
  titulo: number
  /** tamanho da letra do título, em unidades do viewBox */
  fonte: number
  /** espaço final entre as palavras (unidades do viewBox), quando o arco termina de subir */
  espaco: number
}

export const ARCO: { desk: VersaoArco; cel: VersaoArco } = {
  desk: { largura: 1600, raio: 800, titulo: 736, fonte: 38, espaco: 140 },
  cel: { largura: 400, raio: 200, titulo: 172, fonte: 19, espaco: 14 },
}

/** arco de raio `r`, centrado na largura, apoiado na linha `base` (da esquerda para a direita, por cima) */
export function caminhoArco(largura: number, base: number, r: number): string {
  const x0 = largura / 2 - r
  const x1 = largura / 2 + r
  return `M ${x0} ${base} A ${r} ${r} 0 0 1 ${x1} ${base}`
}
