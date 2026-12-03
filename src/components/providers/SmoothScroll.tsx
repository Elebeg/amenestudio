'use client'

import { ReactLenis, useLenis } from 'lenis/react'
import type { LenisRef } from 'lenis/react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useEffect, useRef, type ReactNode } from 'react'
import { instalaAncoras, registraLenis } from '@/components/motion/rolaAte'

gsap.registerPlugin(ScrollTrigger)

export { useLenis }

/**
 * Árvore estável: ReactLenis é sempre renderizado (sem remontar filhos).
 * Sob prefers-reduced-motion o Lenis é destruído e a rolagem fica nativa.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const lenisRef = useRef<LenisRef>(null)

  // o Safari do iOS só aplica :active (o estado pressionado dos botões) se a página escuta touchstart
  useEffect(() => {
    const nada = () => {}
    document.addEventListener('touchstart', nada, { passive: true })
    return () => document.removeEventListener('touchstart', nada)
  }, [])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    let destroyed = false
    let lenis: LenisRef['lenis']
    let attached = false

    const onScroll = () => ScrollTrigger.update()
    // A instância pode ainda não existir neste effect: lê-se a cada tick.
    const tick = (time: number) => {
      lenis = lenisRef.current?.lenis
      if (!lenis || destroyed) return
      if (mq.matches) {
        lenis.destroy()
        destroyed = true
        registraLenis(undefined)
        return
      }
      if (!attached) {
        lenis.on('scroll', onScroll)
        attached = true
        // o menu e as âncoras rolam por ele (rolaAte)
        registraLenis(lenis)
      }
      lenis.raf(time * 1000)
    }
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      gsap.ticker.lagSmoothing(500, 33)
      lenis?.off('scroll', onScroll)
      registraLenis(undefined)
    }
  }, [])

  // menu e âncoras internas: a página rola até a seção em vez de saltar
  useEffect(() => instalaAncoras(), [])

  return (
    <ReactLenis root options={{ autoRaf: false }} ref={lenisRef}>
      {children}
    </ReactLenis>
  )
}
