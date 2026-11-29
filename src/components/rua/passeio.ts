// Máquina pura do passeio pela rua. A posição 0 é a vista geral; a construção i fica na posição i + 1.
// Enquanto uma transição roda (`animando`), toda navegação é descartada: nada entra numa fila, e quem
// termina a transição manda `fim-animacao` (Review Focus 1).

export type PasseioEstado = { foco: number | null /* null = vista geral */; animando: boolean }

export type PasseioEvento =
  | { tipo: 'proximo' }
  | { tipo: 'anterior' }
  | { tipo: 'ir'; indice: number }
  | { tipo: 'geral' }
  | { tipo: 'fim-animacao' }

export const ESTADO_INICIAL: PasseioEstado = { foco: null, animando: false }

const vai = (foco: number | null): PasseioEstado => ({ foco, animando: true })

export function passeioReducer(s: PasseioEstado, e: PasseioEvento, total: number): PasseioEstado {
  if (e.tipo === 'fim-animacao') return s.animando ? { foco: s.foco, animando: false } : s
  if (s.animando) return s
  switch (e.tipo) {
    case 'proximo':
      if (s.foco === null) return total > 0 ? vai(0) : s
      return s.foco < total - 1 ? vai(s.foco + 1) : s
    case 'anterior':
      if (s.foco === null) return s
      return s.foco === 0 ? vai(null) : vai(s.foco - 1)
    case 'ir':
      if (!Number.isInteger(e.indice) || e.indice < 0 || e.indice >= total || e.indice === s.foco) return s
      return vai(e.indice)
    case 'geral':
      return s.foco === null ? s : vai(null)
  }
}

/** vista geral = 0, construção i = i + 1 */
export const posicao = (foco: number | null): number => (foco === null ? 0 : foco + 1)

export const eventoDaPosicao = (p: number): PasseioEvento => (p <= 0 ? { tipo: 'geral' } : { tipo: 'ir', indice: p - 1 })

/**
 * A rolagem (seção presa) dá uma posição contínua `alvo` em 0..total. Só anda quando passa do limiar; a rolagem
 * gradual (roda, trackpad) cruza o limiar logo depois da posição atual e anda uma construção; um salto (âncora,
 * End, rolagem restaurada) vai direto à posição arredondada. Devolve a posição nova, ou null.
 */
export function destinoDaRolagem(atual: number, alvo: number, total: number, limiar = 0.15): number | null {
  if (alvo > atual + limiar) return Math.min(total, Math.max(atual + 1, Math.round(alvo)))
  if (alvo < atual - limiar) return Math.max(0, Math.min(atual - 1, Math.round(alvo)))
  return null
}

export type AcaoNoAlvo =
  | { tipo: 'ir'; indice: number }
  | { tipo: 'entrar'; indice: number }
  | { tipo: 'card'; indice: number }
  | { tipo: 'esconde' }
  | { tipo: 'nada' }

/**
 * O que um clique (mouse) ou toque faz. `alvo` é a construção sob o ponteiro (null = nenhuma), `card` a que está
 * com o card aberto. Na vista geral, a construção tocada vira o destino do passeio. Com uma construção em foco, só
 * ela responde: o mouse entra direto (o card já está aberto pelo hover); no toque, o 1º toque abre o card e o 2º
 * entra. "Em breve" nunca entra (Review Focus 2).
 */
export function acaoNoAlvo(a: {
  ponteiro: 'mouse' | 'toque'
  alvo: number | null
  foco: number | null
  card: number | null
  entravel: (indice: number) => boolean
}): AcaoNoAlvo {
  if (a.alvo === null) return a.ponteiro === 'toque' ? { tipo: 'esconde' } : { tipo: 'nada' }
  if (a.foco === null) return { tipo: 'ir', indice: a.alvo }
  if (a.alvo !== a.foco) return { tipo: 'nada' }
  if (a.ponteiro === 'toque' && a.card !== a.alvo) return { tipo: 'card', indice: a.alvo }
  return a.entravel(a.alvo) ? { tipo: 'entrar', indice: a.alvo } : { tipo: 'nada' }
}
