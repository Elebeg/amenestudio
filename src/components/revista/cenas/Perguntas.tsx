'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site } from '@/config/site'
import { useEntradas } from '../useEntradas'
import { teclaDaSanfona } from './sanfona'
import s from './perguntas.module.css'

/**
 * Cena 6 · Perguntas frequentes, em sanfona: um item aberto por vez (abrir um fecha o outro), o + gira até virar ×,
 * os outros apagam com o mouse por cima de um. A altura corre por `grid-template-rows` 0fr → 1fr (uma transição de
 * CSS, sem medir nada em JS); o texto sobe e acende por transform/opacity. Botões com aria-expanded/aria-controls;
 * o conteúdo fechado fica `inert`. ↑ ↓ Home End passam o foco entre as perguntas. Quando a altura assenta, as cenas
 * de baixo remedem (ScrollTrigger.refresh).
 */
export function Perguntas() {
  const { titulo, itens } = site.perguntas
  const raiz = useRef<HTMLElement>(null)
  const botoes = useRef<(HTMLButtonElement | null)[]>([])
  const [aberto, setAberto] = useState<number | null>(0)
  const base = useId()
  useEntradas(raiz)

  // a página mudou de altura: as cenas presas de baixo (o fecho) remedem quando a sanfona assenta
  const primeira = useRef(true)
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false
      return
    }
    const el = raiz.current
    if (!el) return
    let quadro = 0
    const refaz = () => {
      cancelAnimationFrame(quadro)
      quadro = requestAnimationFrame(() => ScrollTrigger.refresh())
    }
    // sem transição (movimento reduzido), a altura já mudou
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      refaz()
      return () => cancelAnimationFrame(quadro)
    }
    const fim = (e: TransitionEvent) => e.propertyName === 'grid-template-rows' && refaz()
    el.addEventListener('transitionend', fim)
    return () => {
      el.removeEventListener('transitionend', fim)
      cancelAnimationFrame(quadro)
    }
  }, [aberto])

  const teclas = (e: KeyboardEvent, i: number) => {
    const j = teclaDaSanfona(e.key, i, itens.length)
    if (j === null) return
    e.preventDefault()
    botoes.current[j]?.focus()
  }

  return (
    <section id="perguntas" ref={raiz} className={s.cena} aria-labelledby="perguntas-titulo" data-cena="perguntas">
      <p className={s.rotulo} data-entrada="bloco">
        Antes da primeira conversa
      </p>
      <span className={s.fio} data-entrada="fio" aria-hidden="true" />
      <h2 id="perguntas-titulo" className={s.titulo} data-entrada="h">
        {titulo}
      </h2>
      <ul className={s.lista} data-entrada-grupo>
        {itens.map((it, i) => {
          const sim = aberto === i
          const id = `${base}-${i}`
          return (
            <li key={it.pergunta} className={s.item} data-aberto={sim ? '' : undefined} data-entrada="bloco">
              <h3 className={s.pergunta}>
                <button
                  ref={(b) => {
                    botoes.current[i] = b
                  }}
                  type="button"
                  id={`${id}-botao`}
                  className={s.botao}
                  aria-expanded={sim}
                  aria-controls={`${id}-resposta`}
                  onClick={() => setAberto(sim ? null : i)}
                  onKeyDown={(e) => teclas(e, i)}
                  data-pergunta
                >
                  {/* o + vai junto da última palavra (quando a pergunta quebra, ele não foge para a borda) */}
                  {it.pergunta}
                  <span className={s.icone} aria-hidden="true" />
                </button>
              </h3>
              <div
                id={`${id}-resposta`}
                role="region"
                aria-labelledby={`${id}-botao`}
                className={s.conteudo}
                inert={!sim}
                data-resposta
              >
                <div className={s.dentro}>
                  <p>{it.resposta}</p>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
