'use client'

import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { gsap } from 'gsap'
import { useIntroPhase } from '@/components/intro/introStore'
import { VerNaRua } from '@/components/sections/VerNaRua'
import { CURVAS, DUR, ESCALONA, QUEBRA, entra, estadoInicial, mostraSeco, movimentoReduzido } from '../movimento'
import { useEntradas } from '../useEntradas'
import { precarregaNoTempoLivre } from '../precarga'
import { AUTO_S, escolheDoSrcSet, passo } from './troca'
import s from './principios.module.css'

export type SlidePrincipio = {
  titulo: string
  texto: string
  alt: string
  foto: { src: string; width: number; height: number; blurDataURL: string }
}

/** a largura da foto na tela (vw): a mesma conta do `sizes` e da pré-carga */
const VW_DESK = 0.3
const VW_CEL = 0.88
const TAMANHOS = `(min-width: ${QUEBRA}px) ${VW_DESK * 100}vw, ${VW_CEL * 100}vw`

const dois = (n: number) => String(n).padStart(2, '0')

/**
 * O slider dos princípios. Troca sozinho a cada 6,5 s com a barra enchendo (scaleX), só enquanto está na tela, sem
 * o mouse sobre a foto ou a paginação, sem foco dentro e com a aba visível; setas e ← → voltam e avançam (e reiniciam a contagem). Numa troca, os
 * textos velhos se apagam, a foto nova entra pela diagonal por cima da velha (`foto`), e o título (`h`) e o texto
 * (`p`) novos entram. O primeiro slide entra pela rolagem (useEntradas). Movimento reduzido: sem troca automática,
 * trocas secas. Os slides inativos ficam `inert` e `aria-hidden`; a troca é anunciada numa região `polite`.
 */
export function PrincipiosSlider({
  titulo,
  slides,
  projeto,
}: {
  titulo: string
  slides: SlidePrincipio[]
  projeto: { construcaoId: string; href: string; nome: string } | null
}) {
  const N = slides.length
  const raiz = useRef<HTMLElement>(null)
  const barra = useRef<HTMLSpanElement>(null)
  const vaiRef = useRef<(d: number) => void>(() => {})
  const alternaRef = useRef<() => void>(() => {})
  const [atual, setAtual] = useState(0)
  const [anuncio, setAnuncio] = useState('')
  const [auto, setAuto] = useState(false)
  // a pessoa pausou a troca automática pelo botão (WCAG 2.2.2)
  const [pausado, setPausado] = useState(false)
  const fase = useIntroPhase()

  useEntradas(raiz)

  // pré-carga: com a abertura terminada (a pessoa está na rua), as fotos da cena na largura certa para esta tela
  useEffect(() => {
    if (fase !== 'done') return
    const vw = innerWidth >= QUEBRA ? VW_DESK : VW_CEL
    const px = innerWidth * vw * (devicePixelRatio || 1)
    const urls = slides
      .map((sl) => escolheDoSrcSet(getImageProps({ ...sl.foto, alt: '', sizes: TAMANHOS }).props.srcSet ?? '', px))
      .filter((u): u is string => !!u)
    return precarregaNoTempoLivre(urls)
  }, [fase, slides])

  useEffect(() => {
    const el = raiz.current
    if (!el || N < 2) return
    const reduzido = movimentoReduzido()
    const cabecas = Array.from(el.querySelectorAll<HTMLElement>('[data-slide-cabeca]'))
    const pes = Array.from(el.querySelectorAll<HTMLElement>('[data-slide-pe]'))
    const ctx = gsap.context(() => {}, el)
    let idx = 0
    let troca: gsap.core.Timeline | null = null

    const marca = (i: number, ativo: boolean) => {
      for (const parte of [cabecas[i], pes[i]]) {
        parte.toggleAttribute('data-atual', ativo)
        parte.toggleAttribute('inert', !ativo)
        if (ativo) parte.removeAttribute('aria-hidden')
        else parte.setAttribute('aria-hidden', 'true')
      }
    }
    const saindo = (i: number, sim: boolean) => {
      cabecas[i].toggleAttribute('data-saindo', sim)
      pes[i].toggleAttribute('data-saindo', sim)
    }

    /** `anuncia`: só as trocas pedidas pela pessoa vão para a região aria-live (a automática não interrompe o leitor) */
    const vai = (d: number, anuncia: boolean) => {
      // uma troca no meio termina na hora: o clique seguinte nunca fica sem efeito
      troca?.progress(1)
      const de = idx
      const para = passo(idx, d, N)
      idx = para
      setAtual(para)
      setAnuncio(anuncia ? `Princípio ${para + 1} de ${N}: ${slides[para].titulo}` : '')
      const h = cabecas[para].querySelector<HTMLElement>('[data-s="h"]')!
      const foto = cabecas[para].querySelector<HTMLElement>('[data-s="foto"]')!
      const p = pes[para].querySelector<HTMLElement>('[data-s="p"]')!
      const velhos = [cabecas[de].querySelector('[data-s="h"]'), pes[de].querySelector('[data-s="p"]')].filter(Boolean) as HTMLElement[]
      marca(de, false)
      marca(para, true)
      if (reduzido) {
        ;[h, foto, p].forEach(mostraSeco)
        return
      }
      // a peça velha (o primeiro slide, que pode nem ter entrado pela rolagem) fica no estado final
      velhos.forEach(mostraSeco)
      saindo(de, true)
      ctx.add(() => {
        estadoInicial(h, 'h')
        estadoInicial(foto, 'foto')
        estadoInicial(p, 'p')
        const tl = gsap.timeline({
          onComplete: () => {
            saindo(de, false)
            gsap.set(velhos, { clearProps: 'opacity' })
            if (troca === tl) troca = null
          },
        })
        tl.to(velhos, { opacity: 0, duration: DUR.curta, ease: CURVAS.in }, 0)
        tl.add(entra(foto, 'foto', { atraso: 0 }), 0)
        tl.add(entra(h, 'h', { atraso: 0 }), DUR.curta)
        tl.add(entra(p, 'p', { atraso: 0 }), DUR.curta + ESCALONA)
        troca = tl
      })
    }

    // a contagem: a barra enche em AUTO_S e, cheia, avança; pausa por qualquer motivo da lista
    const motivos = new Set<string>(['fora'])
    const enche = reduzido
      ? null
      : gsap.fromTo(
          barra.current,
          { scaleX: 0 },
          { scaleX: 1, duration: AUTO_S, ease: 'none', paused: true, onComplete: () => (vai(1, false), recomeca()) },
        )
    const atualiza = () => {
      if (!enche) return
      if (motivos.size) enche.pause()
      else enche.play()
      setAuto(!motivos.size)
    }
    const recomeca = () => {
      enche?.pause(0)
      atualiza()
    }
    const pausa = (m: string, sim: boolean) => {
      if (sim) motivos.add(m)
      else motivos.delete(m)
      atualiza()
    }

    vaiRef.current = (d) => {
      vai(d, true)
      recomeca()
    }
    alternaRef.current = () => {
      const sim = !motivos.has('pessoa')
      setPausado(sim)
      pausa('pessoa', sim)
    }

    const olho = new IntersectionObserver(([e]) => pausa('fora', !e.isIntersecting), { threshold: 0.5 })
    olho.observe(el.querySelector('[data-slides]')!)
    const aba = () => pausa('aba', document.hidden)
    const entraMouse = (e: PointerEvent) => e.pointerType === 'mouse' && pausa('hover', true)
    const saiMouse = (e: PointerEvent) => e.pointerType === 'mouse' && pausa('hover', false)
    // foco pelo teclado (:focus-visible) pausa; o clique do mouse numa seta não (senão a troca pararia de vez)
    const foco = (e: FocusEvent) => pausa('foco', e.target instanceof Element && e.target.matches(':focus-visible'))
    const semFoco = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) pausa('foco', false)
    }
    document.addEventListener('visibilitychange', aba)
    // hover: sobre as fotos ou a paginação (a seção ocupa a tela toda; o mouse parado nela não pode travar a troca)
    const alvosHover = Array.from(el.querySelectorAll<HTMLElement>('[data-s="foto"], [data-pager]'))
    alvosHover.forEach((a) => {
      a.addEventListener('pointerenter', entraMouse)
      a.addEventListener('pointerleave', saiMouse)
    })
    el.addEventListener('focusin', foco)
    el.addEventListener('focusout', semFoco)

    return () => {
      olho.disconnect()
      document.removeEventListener('visibilitychange', aba)
      alvosHover.forEach((a) => {
        a.removeEventListener('pointerenter', entraMouse)
        a.removeEventListener('pointerleave', saiMouse)
      })
      el.removeEventListener('focusin', foco)
      el.removeEventListener('focusout', semFoco)
      troca?.progress(1)
      enche?.kill()
      ctx.revert()
      vaiRef.current = () => {}
      alternaRef.current = () => {}
    }
  }, [N, slides])

  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') vaiRef.current(1)
    else if (e.key === 'ArrowLeft') vaiRef.current(-1)
    else return
    e.preventDefault()
  }

  return (
    <section
      id="principios"
      ref={raiz}
      className={s.cena}
      aria-labelledby="principios-titulo"
      aria-roledescription="carrossel"
      onKeyDown={teclas}
      data-cena="principios"
      data-atual={atual}
      data-auto={auto ? 'rodando' : 'parado'}
    >
      <h2 id="principios-titulo" className={s.selo} data-entrada="bloco">
        {titulo}
      </h2>

      <div className={s.cabecas} id="principios-slides" data-slides>
        {slides.map((sl, i) => (
          <div
            key={sl.titulo}
            className={s.cabeca}
            data-slide-cabeca
            data-atual={i === 0 ? '' : undefined}
            aria-hidden={i === 0 ? undefined : true}
            inert={i !== 0}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} de ${N}`}
          >
            <div className={s.tituloCaixa}>
              <h3 className={s.titulo} data-s="h" data-entrada={i === 0 ? 'h' : undefined}>
                {sl.titulo}
              </h3>
            </div>
            <figure className={s.foto} data-s="foto" data-entrada={i === 0 ? 'foto' : undefined}>
              <Image
                src={sl.foto.src}
                width={sl.foto.width}
                height={sl.foto.height}
                placeholder="blur"
                blurDataURL={sl.foto.blurDataURL}
                alt={sl.alt}
                sizes={TAMANHOS}
              />
            </figure>
          </div>
        ))}
      </div>

      {/* a paginação, o texto e a legenda entram juntos (escalonados) quando a paginação cruza o marco */}
      <div className={s.base} data-entrada-grupo>
        <div className={s.pager} data-entrada="bloco" data-pager>
          <button type="button" className={s.seta} aria-label="Princípio anterior" aria-controls="principios-slides" onClick={() => vaiRef.current(-1)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M10 3 5 8l5 5" />
            </svg>
          </button>
          <span className={s.num} aria-hidden="true">
            {dois(atual + 1)}
          </span>
          <span className={s.trilho} aria-hidden="true">
            <span ref={barra} className={s.cheio} data-barra />
          </span>
          <span className={s.num} aria-hidden="true">
            {dois(passo(atual, 1, N) + 1)}
          </span>
          <button type="button" className={s.seta} aria-label="Próximo princípio" aria-controls="principios-slides" onClick={() => vaiRef.current(1)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="m6 3 5 5-5 5" />
            </svg>
          </button>
          <button
            type="button"
            className={s.pausa}
            aria-label={pausado ? 'Retomar a troca automática' : 'Pausar a troca automática'}
            aria-pressed={pausado}
            onClick={() => alternaRef.current()}
            data-pausa
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              {pausado ? <path d="M5 3.5v9l7-4.5z" /> : <path d="M5.5 3.5v9M10.5 3.5v9" />}
            </svg>
          </button>
        </div>

        <div className={s.pes}>
          {slides.map((sl, i) => (
            <div
              key={sl.titulo}
              className={s.pe}
              data-slide-pe
              data-atual={i === 0 ? '' : undefined}
              aria-hidden={i === 0 ? undefined : true}
              inert={i !== 0}
            >
              <p className={s.texto} data-s="p" data-entrada={i === 0 ? 'p' : undefined}>
                {sl.texto}
              </p>
            </div>
          ))}
        </div>

        {projeto && (
          <p className={s.legenda} data-entrada="bloco">
            <span>Fotos: {projeto.nome}</span>
            <VerNaRua construcaoId={projeto.construcaoId} entrar className={s.link}>
              Ver na rua <span aria-hidden="true">↑</span>
            </VerNaRua>
            <Link href={projeto.href} className={s.link}>
              Ver projeto completo
            </Link>
          </p>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>
    </section>
  )
}
