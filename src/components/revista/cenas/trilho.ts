// Peças puras das cenas 3 (o trilho do processo) e 4 (as abas dos ambientes), separadas dos componentes para os
// testes.

/**
 * A linha do tempo: uma onda suave que passa por todos os pontos `xs` na altura `y` (os marcos ficam sempre sobre
 * ela). Entre dois pontos, uma curva cúbica faz uma barriga de altura `amp`, alternando para cima e para baixo.
 */
export function ondaPelosPontos(xs: number[], y: number, amp: number): string {
  if (!xs.length) return ''
  const r = (n: number) => Math.round(n * 10) / 10
  let d = `M${r(xs[0])} ${r(y)}`
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1]
    const b = xs[i]
    const terco = (b - a) / 3
    const cy = y + (i % 2 ? -amp : amp)
    d += `C${r(a + terco)} ${r(cy)} ${r(b - terco)} ${r(cy)} ${r(b)} ${r(y)}`
  }
  return d
}

/** amostras (x → comprimento do caminho até ali), em x crescente */
export type Amostras = { x: number; len: number }[]

/** o comprimento do caminho no ponto horizontal `x`, interpolado das amostras (preso às pontas) */
export function comprimentoEm(am: Amostras, x: number): number {
  if (!am.length) return 0
  if (x <= am[0].x) return am[0].len
  const ult = am[am.length - 1]
  if (x >= ult.x) return ult.len
  let a = 0
  let b = am.length - 1
  while (b - a > 1) {
    const m = (a + b) >> 1
    if (am[m].x <= x) a = m
    else b = m
  }
  const t = (x - am[a].x) / (am[b].x - am[a].x || 1)
  return am[a].len + t * (am[b].len - am[a].len)
}

/** onde a ponta da linha fica na tela no começo do trilho (fração da largura); no fim, ela chega à borda direita */
export const PONTA_INICIO = 0.55

/**
 * A ponta da linha, em x da faixa, com o trilho em `p` (0..1) de um percurso de `anda` px numa tela de `largura` px:
 * na tela, a ponta vai de PONTA_INICIO da largura até a borda direita, enquanto a faixa anda para a esquerda.
 */
export function pontaDaLinha(p: number, anda: number, largura: number): number {
  const q = Math.min(1, Math.max(0, p))
  return q * anda + (PONTA_INICIO + (1 - PONTA_INICIO) * q) * largura
}

/**
 * Teclado numa lista de abas (vertical no computador, em grade no celular: as quatro setas valem): o índice da aba
 * seguinte, ou `null` se a tecla não é das abas. Dá a volta nas pontas; Home/End vão à primeira e à última.
 */
export function teclaDaAba(tecla: string, atual: number, n: number): number | null {
  switch (tecla) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (atual + 1) % n
    case 'ArrowUp':
    case 'ArrowLeft':
      return (atual - 1 + n) % n
    case 'Home':
      return 0
    case 'End':
      return n - 1
    default:
      return null
  }
}

/** proporção (largura/altura) típica da tela: notebook no computador, retrato no celular */
const TELA = { desk: 1.7, cel: 0.48 }

/**
 * O `sizes` de uma foto que cobre (object-fit: cover) uma caixa de `vwDesk`/`vwCel` da largura da tela e a altura
 * toda: a largura desenhada é a maior entre a da caixa e a altura vezes a proporção da foto. Como o `sizes` não
 * compara unidades, decide pela proporção típica da tela (a foto deitada numa caixa alta é pedida pela altura).
 */
export function tamanhoCobre(proporcao: number, vwDesk: number, vwCel: number, quebra: number): string {
  const lado = (vw: number, tela: number) => {
    const l = ladoCobre(proporcao, vw, tela)
    return `${l.valor}${l.unidade}`
  }
  return `(min-width: ${quebra}px) ${lado(vwDesk, TELA.desk)}, ${lado(vwCel, TELA.cel)}`
}

/** a decisão do `sizes`: pela altura (vh, a foto deitada numa caixa alta) ou pela largura da caixa (vw) */
function ladoCobre(proporcao: number, vw: number, tela: number): { unidade: 'vh' | 'vw'; valor: number } {
  return proporcao > (vw / 100) * tela ? { unidade: 'vh', valor: Math.ceil(proporcao * 100) } : { unidade: 'vw', valor: vw }
}

/**
 * A largura em px que `tamanhoCobre` pede nesta tela, pelo mesmo ramo (vh ou vw) que o `sizes` tomou: a pré-carga
 * escolhe do srcSet a mesma URL que a <img> vai pedir (sem baixar duas larguras da mesma foto).
 */
export function pxCobre(proporcao: number, vwDesk: number, vwCel: number, quebra: number, largura: number, altura: number): number {
  const desk = largura >= quebra
  const l = ladoCobre(proporcao, desk ? vwDesk : vwCel, desk ? TELA.desk : TELA.cel)
  return l.unidade === 'vh' ? (l.valor / 100) * altura : (l.valor / 100) * largura
}
