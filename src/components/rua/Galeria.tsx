'use client'

import type { RefObject } from 'react'
import { Filme, type FilmeApi } from '@/components/project/FilmeProjeto'
import type { ProjetoRua } from './itens'
import s from './explorador.module.css'

type Props = {
  projeto: ProjetoRua | null
  /** onde ele fica: "12º andar" */
  numero: string
  temProximo: boolean
  ativo: boolean
  /** as fotos entram no DOM (a rua já parou num prédio com projeto, ou o explorador abriu) */
  carregar: boolean
  camadaRef: RefObject<HTMLDivElement | null>
  filmeRef: RefObject<FilmeApi | null>
  onRua: () => void
  onProximo: () => void
}

/**
 * Estado `galeria` do explorador: a camada sobre o palco da rua com o filme de fotos do projeto (FilmeProjeto.tsx). Quem a
 * mostra e esconde, com o mergulho da entrada e o caminho inverso da volta, é o transicoes.ts.
 */
export function Galeria({ projeto, numero, temProximo, ativo, carregar, camadaRef, filmeRef, onRua, onProximo }: Props) {
  return (
    <div ref={camadaRef} className={s.galeria} data-galeria inert={!ativo}>
      <Filme
        projeto={projeto}
        numero={numero}
        temProximo={temProximo}
        carregar={carregar}
        ativo={ativo}
        apiRef={filmeRef}
        onRua={onRua}
        onProximo={onProximo}
      />
    </div>
  )
}
