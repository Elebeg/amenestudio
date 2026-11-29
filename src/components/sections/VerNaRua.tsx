'use client'

import type { ReactNode } from 'react'

const ANCORA = '/#casa'

/**
 * "Ver na rua": sobe até a construção na primeira dobra e, com `entrar`, abre o explorador nela (evento `rua:ir`,
 * ouvido por Rua.tsx, que o cancela ao atender). Sem JavaScript, ou sem ninguém atender, é só a âncora para #casa.
 */
export function VerNaRua({
  construcaoId,
  entrar = false,
  className,
  children,
}: {
  construcaoId: string
  entrar?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <a
      href={ANCORA}
      className={className}
      data-ver-na-rua={construcaoId}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        // a rua atende cancelando o evento; se ninguém atender, a âncora de reserva segue normalmente
        const pedido = new CustomEvent('rua:ir', { detail: { construcaoId, entrar }, cancelable: true })
        if (!window.dispatchEvent(pedido)) e.preventDefault()
      }}
    >
      {children}
    </a>
  )
}
