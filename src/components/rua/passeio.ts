// Máquina pura do passeio pela rua. A posição 0 é a vista geral; o prédio i do passeio (só os que têm projeto) fica
// na posição i + 1.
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

/**
 * "Próximo" parado no último prédio (ou sem prédio nenhum) não anda pela rua: solta a rua, e a página segue para
 * o que vem depois dela. O estado do passeio não muda.
 */
export function soltaNoFim(s: PasseioEstado, e: PasseioEvento, total: number): boolean {
  return e.tipo === 'proximo' && !s.animando && (total === 0 || s.foco === total - 1)
}

/** vista geral = 0, prédio i = i + 1 */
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

/**
 * Portão da roda. A inércia de um trackpad (ou de uma roda "livre") continua mandando eventos por um ou dois
 * segundos depois do gesto: sem o portão, o mesmo gesto andaria uma construção, esperaria a transição e andaria outra.
 * O portão fecha enquanto a página está travada e só reabre, já destravada, quando a roda fica quieta por `quieto` ms
 * ou quando começa um gesto novo (a força volta a subir em vez de decair).
 */
export type PortaoRolagem = { fechado: boolean; ultimo: number; mag: number }

export const PORTAO_ABERTO: PortaoRolagem = { fechado: false, ultimo: -Infinity, mag: 0 }

export const PORTAO_QUIETO = 180 // ms

/** cada evento de roda (`agora` em ms, `delta` da roda), com a página travada (`travado`) ou não */
export function rodaNoPortao(p: PortaoRolagem, agora: number, delta: number, travado: boolean, quieto = PORTAO_QUIETO): PortaoRolagem {
  const mag = Math.abs(delta)
  let fechado = p.fechado || travado
  if (fechado && !travado) {
    const descansou = agora - p.ultimo >= quieto
    const gestoNovo = mag > p.mag * 1.5 + 4 // a inércia só decai; subir de novo é outro gesto
    if (descansou || gestoNovo) fechado = false
  }
  return { fechado, ultimo: agora, mag }
}

export type AcaoNoAlvo =
  | { tipo: 'ir'; indice: number }
  | { tipo: 'entrar'; projeto: number }
  | { tipo: 'card'; projeto: number }
  | { tipo: 'esconde' }
  | { tipo: 'nada' }

/**
 * O que um clique (mouse) ou toque faz. `predio` é o prédio sob o ponteiro e `projeto` o andar com projeto sob ele
 * (índice na lista de projetos da rua; null = um andar sem projeto ou fora do prédio), `card` o projeto com o card
 * aberto. Na vista geral, o prédio tocado vira o destino do passeio. Com um prédio em foco, só os andares com
 * projeto respondem: o mouse entra direto (o card já está aberto pelo hover ou sozinho); no toque, um toque no andar
 * do card que já está na tela entra, e num andar sem o card, o 1º toque mostra o card dele e o 2º entra. Andar sem projeto não faz nada.
 */
export function acaoNoAlvo(a: {
  ponteiro: 'mouse' | 'toque'
  foco: number | null
  predio: number | null
  projeto: number | null
  card: number | null
}): AcaoNoAlvo {
  if (a.foco === null) {
    if (a.predio !== null) return { tipo: 'ir', indice: a.predio }
    return a.ponteiro === 'toque' ? { tipo: 'esconde' } : { tipo: 'nada' }
  }
  if (a.projeto === null || a.predio !== a.foco) return a.ponteiro === 'toque' ? { tipo: 'esconde' } : { tipo: 'nada' }
  if (a.ponteiro === 'toque' && a.card !== a.projeto) return { tipo: 'card', projeto: a.projeto }
  return { tipo: 'entrar', projeto: a.projeto }
}

/** um projeto da rua: o prédio do passeio (índice) e o andar */
export type EntradaRua = { predio: number; andar: number }

/** todos os projetos da rua, na ordem do passeio e, dentro do prédio, de baixo para cima */
export function entradasDaRua(predios: { projetos: { andar: number }[] }[]): EntradaRua[] {
  return predios.flatMap((p, predio) =>
    [...p.projetos].sort((a, b) => a.andar - b.andar).map((pj) => ({ predio, andar: pj.andar })),
  )
}

/**
 * "Próximo projeto": o próximo andar com projeto, no mesmo prédio ou no próximo prédio do passeio. Sem outro,
 * null (o botão some).
 */
export function proximaEntrada(entradas: EntradaRua[], atual: number): number | null {
  return atual >= 0 && atual + 1 < entradas.length ? atual + 1 : null
}
