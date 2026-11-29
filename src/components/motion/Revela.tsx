'use client'

import { useEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

/** `data-revela="y:24,dur:0.8,atraso:0.1"` → { y: 24, dur: 0.8, atraso: 0.1 } */
export function leRevela(txt: string | undefined): Record<string, number> {
  return Object.fromEntries(
    (txt || '')
      .split(',')
      .map((p) => p.split(':').map((x) => x.trim()))
      .filter(([k, v]) => k && v !== undefined && Number.isFinite(parseFloat(v)))
      .map(([k, v]) => [k, parseFloat(v)]),
  )
}

/**
 * Entrada única por bloco (o revela.js do Arbo): fade com deslocamento curto, uma vez, quando o bloco passa
 * 100 px da borda de baixo da tela. O bloco diz como entra no próprio HTML: `data-revela="y:24,atraso:0.1"`.
 * O HTML do servidor já vem visível (sem JS nada fica escondido); com movimento reduzido não há entrada nenhuma.
 * Montado pela página: em cada visita à home (inclusive pela navegação do cliente) liga os blocos do <main> novo.
 */
export function Revela() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('main [data-revela]').forEach((el) => {
        const o = leRevela(el.dataset.revela)
        gsap.from(el, {
          // só opacidade (sem visibility): o bloco segue no teclado e na árvore de acessibilidade; o foco que
          // chega nele rola a página até ele, e a entrada acontece
          opacity: 0,
          x: o.x ?? 0,
          y: o.y ?? 24,
          duration: o.dur ?? 0.8,
          delay: o.atraso ?? 0,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: el, start: 'top bottom-=100', once: true },
        })
      })
    })
    ScrollTrigger.refresh()
    return () => ctx.revert()
  }, [])
  return null
}
