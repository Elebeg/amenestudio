'use client'

import type { ReactNode } from 'react'

const ANCORA = '/#casa'

/**
 * "Ver na rua": sobe até a construção na primeira dobra e, com `entrar`, abre o explorador nela (evento `rua:ir`,
 * ouvido por Rua.tsx). Sem JavaScript, ou sem a rua na página, é só a âncora para #casa.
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
        if (!document.querySelector('section[data-rua]') || e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('rua:ir', { detail: { construcaoId, entrar } }))
      }}
    >
      {children}
    </a>
  )
}
