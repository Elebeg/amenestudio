// Peças puras da sanfona das perguntas (cena 6), separadas do componente para os testes.

/** para onde vai o foco com a tecla: ↑ ↓ dão a volta, Home e End vão às pontas; outra tecla, null */
export function teclaDaSanfona(tecla: string, atual: number, n: number): number | null {
  if (n <= 0) return null
  switch (tecla) {
    case 'ArrowDown':
      return (atual + 1) % n
    case 'ArrowUp':
      return (atual - 1 + n) % n
    case 'Home':
      return 0
    case 'End':
      return n - 1
    default:
      return null
  }
}
