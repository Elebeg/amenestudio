'use client'

import type { RefObject } from 'react'
import type { RoomId } from '@/content/projetos'
import type { ItemRua } from './itens'
import s from './explorador.module.css'

type Props = {
  item: ItemRua | null
  ativo: boolean
  comodo: RoomId | null
  foto: number
  camadaRef: RefObject<HTMLDivElement | null>
  onComodo: (c: RoomId) => void
  onPasso: (d: 1 | -1) => void
  onVoltar: () => void
}

/**
 * Estado `galeria`: a foto real do cômodo em tela cheia (duas <figure> que se alternam para o dissolve; quem
 * troca as imagens é o transicoes.ts), legenda em serifa, abas dos cômodos e "← Voltar à maquete".
 */
export function Galeria({ item, ativo, comodo, foto, camadaRef, onComodo, onPasso, onVoltar }: Props) {
  const pj = item?.projeto ?? null
  const atual = pj?.comodos.find((c) => c.id === comodo) ?? null
  const total = atual?.fotos.length ?? 0
  return (
    <div ref={camadaRef} className={s.galeria} data-galeria inert={!ativo}>
      <div className={s.fotos}>
        {[0, 1].map((k) => (
          <figure key={k} className={s.foto} data-foto>
            {/* fundo das fotos em pé numa tela deitada: a própria foto, ampliada e escurecida (desfoque estático) */}
            <div className={s.fotoFundo} data-foto-fundo aria-hidden="true" />
            {/* eslint-disable-next-line @next/next/no-img-element -- o transicoes.ts troca srcset/src para o dissolve */}
            <img className={s.fotoImg} data-foto-img alt={`Foto do ${pj?.nome ?? 'projeto'}`} />
          </figure>
        ))}
      </div>
      <div className={s.galeriaVeu} aria-hidden="true" />
      <div className={s.legenda} data-legenda>
        <p className={s.onde}>
          {pj?.nome}
          {total > 1 && (
            <span className={s.contador} aria-live="polite">
              {' '}
              · {foto + 1} / {total}
            </span>
          )}
        </p>
        <h3 className={s.galeriaNome} data-galeria-nome>
          {atual?.nome}
        </h3>
        <div className={s.galeriaNav}>
          <button type="button" className={`${s.botao} ${s.botaoVidro}`} data-galeria-voltar onClick={onVoltar}>
            <span aria-hidden="true">←</span> Voltar à maquete
          </button>
          <button type="button" className={s.setaFoto} aria-label="Foto anterior" onClick={() => onPasso(-1)}>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" className={s.setaFoto} aria-label="Próxima foto" onClick={() => onPasso(1)}>
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>
      <nav className={s.abas} data-abas data-rola aria-label="Cômodos do projeto">
        {(pj?.comodos ?? []).map((c) => (
          <button
            key={c.id}
            type="button"
            data-comodo={c.id}
            aria-current={c.id === comodo ? 'true' : undefined}
            onClick={() => onComodo(c.id)}
          >
            {c.nome}
          </button>
        ))}
      </nav>
    </div>
  )
}
