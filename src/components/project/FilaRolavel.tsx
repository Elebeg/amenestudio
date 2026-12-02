'use client'

import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { MOVEL_PX } from './fila'

const FILA = `(min-width: ${MOVEL_PX + 1}px)`
const assina = (avisa: () => void) => {
  const mq = matchMedia(FILA)
  mq.addEventListener('change', avisa)
  return () => mq.removeEventListener('change', avisa)
}
const ehFila = () => matchMedia(FILA).matches

/**
 * O contêiner das fotos de um cômodo. Só a fila do computador rola de lado; é só nela que ele vira uma região com
 * nome e uma parada do Tab (as setas a rolam). Na pilha do celular nada rola por dentro, e uma parada de foco por
 * cômodo seria inútil. No servidor e na hidratação ele nasce sem foco; o matchMedia decide logo depois.
 */
export function FilaRolavel({
  nome,
  rola,
  className,
  style,
  children,
}: {
  nome: string
  /** mais de uma foto: a fila pode rolar */
  rola: boolean
  className: string
  style: CSSProperties
  children: ReactNode
}) {
  const fila = useSyncExternalStore(assina, ehFila, () => false)
  const foco = rola && fila
  return (
    <div
      className={className}
      style={style}
      data-fila
      role={foco ? 'region' : undefined}
      aria-label={foco ? `Fotos: ${nome}` : undefined}
      tabIndex={foco ? 0 : undefined}
    >
      {children}
    </div>
  )
}
