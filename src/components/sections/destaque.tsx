import { Fragment, type ReactNode } from 'react'

/**
 * O destaque do título: um trecho na itálica da Newsreader (<em>).
 * Destaca a primeira ocorrência de cada trecho; trecho ausente fica sem destaque (o texto sai inteiro).
 */
export function comDestaque(texto: string, trechos: string[]): ReactNode {
  const partes: ReactNode[] = []
  let resto = texto
  let k = 0
  for (const t of trechos) {
    const i = resto.indexOf(t)
    if (!t || i < 0) continue
    partes.push(<Fragment key={k++}>{resto.slice(0, i)}</Fragment>, <em key={k++}>{t}</em>)
    resto = resto.slice(i + t.length)
  }
  partes.push(<Fragment key={k++}>{resto}</Fragment>)
  return partes
}
