// Peças da cena do estúdio (cena 5), separadas do componente para os testes.

/**
 * A coreografia das janelas, em frações da rolagem da cena (de "o topo da seção no pé da tela" até ROLAGEM telas
 * depois de o topo passar do alto da tela). A moldura é montada no tamanho final (106,4vw × 114svh, centrada) e nasce
 * em 1/CRESCE: assim, vista, cada janela tem 28vw × 60svh e as duas juntas, 56vw × 60svh no meio da tela.
 */
export const JANELAS = {
  /** desnível inicial de cada janela (yPercent da própria altura: 23,3% de 60svh ≈ 14svh), uma para cada lado */
  DESNIVEL: 23.3,
  /** a fresta entre as janelas antes de se encostarem (xPercent da largura de uma janela: ≈ 0,75vw de cada lado) */
  FRESTA: 2.7,
  /** quanto a moldura cresce (de 1/CRESCE a 1) */
  CRESCE: 1.9,
  /** a imagem de dentro nasce ampliada e desinfla: cobre a janela mesmo andando ao contrário pela metade */
  AMPLIA: 1.25,
  AMPLIA_MEIO: 1.08,
  /** fim da subida e do alinhamento; fim da fusão; o resto é a moldura crescendo */
  FIM_SUBIDA: 0.43,
  FIM_FUNDE: 0.54,
  /** telas de rolagem depois de o topo da seção chegar ao alto da tela, até a foto tomar a tela */
  ROLAGEM: 1.8,
  /** marcos (telas depois de o topo chegar ao alto): "Amene" entra com a foto crescendo; o texto, quase no fim */
  MARCO_NOME: 1.15,
  MARCO_PE: 1.65,
} as const

/**
 * Cobertura: com a imagem ampliada `escala` vezes (no centro) e deslocada `desvio` (fração da altura) dentro de uma
 * janela da mesma altura, a imagem ainda cobre a janela? (sem faixa de fundo aparecendo dentro da janela)
 */
export const cobre = (escala: number, desvio: number) => escala - 1 >= 2 * Math.abs(desvio) - 1e-9

/** o tamanho de fonte (px) que faz um texto de largura `largura` (medido em `fonte` px) ocupar `alvo` px */
export const fonteQueOcupa = (fonte: number, largura: number, alvo: number) => (largura > 0 && fonte > 0 ? (fonte * alvo) / largura : fonte)

/** ajusta a fonte de `el` (uma linha, sem quebra) para ele ocupar `alvo` px de largura */
export function ajustaNaLargura(el: HTMLElement, alvo: number): void {
  el.style.fontSize = ''
  const antes = el.style.width
  el.style.width = 'max-content'
  const fonte = parseFloat(getComputedStyle(el).fontSize)
  const largura = el.offsetWidth
  el.style.width = antes
  if (largura > 0) el.style.fontSize = `${fonteQueOcupa(fonte, largura, alvo).toFixed(2)}px`
}
