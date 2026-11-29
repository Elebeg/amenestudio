'use client'

import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useIntroPhase } from '@/components/intro/introStore'
import { VerNaRua } from '@/components/sections/VerNaRua'
import {
  ATRASO,
  CURVAS,
  DUR,
  ESCALONA,
  QUEBRA,
  agendaEntrada,
  ehEntrada,
  encerraAgenda,
  entra,
  estadoInicial,
  jaPassou,
  mostraSeco,
  movimentoReduzido,
  novaAgenda,
  registraMovimento,
} from '../movimento'
import { fontesProntas, soFontes } from '../useEntradas'
import { precarregaNoTempoLivre } from '../precarga'
import { escolheDoSrcSet } from './troca'
import { pxCobre, tamanhoCobre, teclaDaAba } from './trilho'
import s from './ambientes.module.css'

export type Comodo = {
  id: string
  nome: string
  descricao: string
  foto: { src: string; width: number; height: number; blurDataURL: string; alt: string }
}

/** a largura da coluna da foto (vw) no computador; no celular a foto cobre a tela */
const VW_DESK = 52
const VW_CEL = 100
/** quanto a foto cresce enquanto a cena seguinte sobe por cima */
const CRESCE = 1.95
/** fração da subida da cena seguinte em que o conteúdo termina de apagar */
const APAGA = 0.26

const dois = (n: number) => String(n).padStart(2, '0')
const proporcao = (c: Comodo) => c.foto.width / c.foto.height

/**
 * Os ambientes em abas. A área fica presa (sticky): as sete abas trocam a foto (a nova entra pela diagonal por
 * cima da velha, `foto`) e o texto (`h` e `p`); o fio de destaque desliza até a aba. Continuando a rolar, a foto
 * cresce até ~1,9× e o conteúdo apaga enquanto a cena seguinte (o estúdio, com a borda de cima em arco) sobe por
 * cima, pela própria rolagem. Abas acessíveis (tablist, setas, Home/End, aria-selected). Movimento reduzido: sem
 * prender, sem crescer, trocas secas.
 */
export function AmbientesAbas({
  projeto,
  comodos,
}: {
  projeto: { nome: string; href: string; construcaoId: string | null }
  comodos: Comodo[]
}) {
  const N = comodos.length
  const raiz = useRef<HTMLElement>(null)
  const abas = useRef<(HTMLButtonElement | null)[]>([])
  const vaiRef = useRef<(i: number) => void>(() => {})
  const [atual, setAtual] = useState(0)
  const fase = useIntroPhase()

  // pré-carga: com a pessoa na rua (abertura terminada), as sete capas na largura que o `sizes` pede nesta tela
  useEffect(() => {
    if (fase !== 'done') return
    const urls = comodos
      .map((c) => {
        const px = pxCobre(proporcao(c), VW_DESK, VW_CEL, QUEBRA, innerWidth, innerHeight) * (devicePixelRatio || 1)
        const sizes = tamanhoCobre(proporcao(c), VW_DESK, VW_CEL, QUEBRA)
        return escolheDoSrcSet(getImageProps({ ...c.foto, sizes }).props.srcSet ?? '', px)
      })
      .filter((u): u is string => !!u)
    return precarregaNoTempoLivre(urls)
  }, [fase, comodos])

  useEffect(() => {
    const el = raiz.current
    if (!el || !N) return
    const reduzido = movimentoReduzido()
    const fotos = Array.from(el.querySelectorAll<HTMLElement>('[data-foto]'))
    const textos = Array.from(el.querySelectorAll<HTMLElement>('[data-texto]'))
    const destaque = el.querySelector<HTMLElement>('[data-destaque]')
    const comuns = Array.from(el.querySelectorAll<HTMLElement>('[data-comum]'))
    const pecasDe = (i: number) => {
      const h = textos[i].querySelector<HTMLElement>('[data-s="h"]')!
      const p = textos[i].querySelector<HTMLElement>('[data-s="p"]')!
      return { foto: fotos[i], h, p }
    }
    registraMovimento()
    const ctx = gsap.context(() => {}, el)
    const agenda = novaAgenda()
    let vivo = true
    let idx = 0
    let troca: gsap.core.Timeline | null = null
    // a entrada pela rolagem (a primeira aba e as peças comuns): uma vez, e nunca depois de uma troca
    let entrou = false

    const primeiras = () => {
      const { foto, h, p } = pecasDe(0)
      return [comuns[0], comuns[1], foto, h, p, ...comuns.slice(2)].filter(Boolean) as HTMLElement[]
    }
    const todas = primeiras()

    // o fio de destaque: um traço de 1 px que desce até a aba e estica na altura dela (só transform)
    const moveDestaque = (i: number, anima: boolean) => {
      const a = abas.current[i]
      if (!destaque || !a) return
      const vars = { y: a.offsetTop, scaleY: a.offsetHeight }
      if (anima && !reduzido) gsap.to(destaque, { ...vars, duration: DUR.media, ease: CURVAS.io, overwrite: true })
      else gsap.set(destaque, vars)
    }
    moveDestaque(0, false)
    // a fonte do título muda a altura das abas: mede de novo com ela carregada
    soFontes().then(() => vivo && moveDestaque(idx, false))
    const aoRedimensionar = () => moveDestaque(idx, false)
    window.addEventListener('resize', aoRedimensionar)

    const entraPrimeira = (seco: boolean) => {
      if (entrou) return
      entrou = true
      ctx.add(() => {
        // cada peça divide o texto no seu próprio momento do escalonamento (não todas no quadro do marco)
        todas.forEach((p, i) => {
          if (seco || reduzido || !ehEntrada(p.dataset.entrada)) return mostraSeco(p)
          agendaEntrada(p, p.dataset.entrada, ATRASO + i * ESCALONA, ctx, agenda)
        })
      })
    }

    const vai = (para: number) => {
      if (para === idx) return
      // uma troca no meio termina na hora: o clique seguinte nunca fica sem efeito
      troca?.progress(1)
      const de = idx
      idx = para
      setAtual(para)
      moveDestaque(para, true)
      const novo = pecasDe(para)
      const velho = pecasDe(de)
      // a entrada pela rolagem, se ainda não aconteceu, não acontece mais: o que era dela fica no estado final
      // (e o que ainda esperava a vez ou estava entrando termina seco: um bloco morto no meio ficaria pela metade)
      if (!entrou || agenda.esperas.size || agenda.linhas.size) {
        entrou = true
        encerraAgenda(agenda)
        todas.forEach(mostraSeco)
      }
      if (reduzido) {
        ;[novo.foto, novo.h, novo.p].forEach(mostraSeco)
        return
      }
      const velhos = [velho.h, velho.p]
      velhos.forEach(mostraSeco)
      mostraSeco(velho.foto)
      fotos[de].setAttribute('data-saindo', '')
      textos[de].setAttribute('data-saindo', '')
      ctx.add(() => {
        estadoInicial(novo.foto, 'foto')
        estadoInicial(novo.h, 'h')
        estadoInicial(novo.p, 'p')
        const tl = gsap.timeline({
          onComplete: () => {
            fotos[de].removeAttribute('data-saindo')
            textos[de].removeAttribute('data-saindo')
            gsap.set(velhos, { clearProps: 'opacity' })
            if (troca === tl) troca = null
          },
        })
        tl.to(velhos, { opacity: 0, duration: DUR.curta, ease: CURVAS.in }, 0)
        tl.add(entra(novo.foto, 'foto', { atraso: 0 }), 0)
        tl.add(entra(novo.h, 'h', { atraso: 0 }), DUR.curta)
        tl.add(entra(novo.p, 'p', { atraso: 0 }), DUR.curta + ESCALONA)
        troca = tl
      })
    }
    vaiRef.current = vai

    if (reduzido) {
      todas.forEach(mostraSeco)
      entrou = true
    } else {
      todas.forEach((p) => ehEntrada(p.dataset.entrada) && estadoInicial(p, p.dataset.entrada))
      fontesProntas().then(() => {
        if (!vivo) return
        ctx.add(() => {
          const st = ScrollTrigger.create({ trigger: el, start: 'top 70%', once: true, onEnter: () => entraPrimeira(false) })
          if (!entrou && jaPassou(st)) entraPrimeira(el.getBoundingClientRect().bottom < 0)

          // a cena seguinte sobe por cima (pela rolagem, com a margem negativa dela): a foto cresce até cobrir a tela
          // logo que o arco entra (até ~36% da subida), e o conteúdo apaga antes (autoAlpha: no
          // fim, as abas cobertas saem do foco). Scrub linear: a rolagem já é a curva.
          // a seção em arco logo depois desta (o mesmo seletor que liga a margem negativa no CSS)
          const proxima = el.parentElement?.querySelector<HTMLElement>(':scope > [data-cena="ambientes"] + [data-arco-seguinte]') ?? null
          const conteudo = el.querySelector<HTMLElement>('[data-conteudo]')
          if (proxima) {
            gsap
              .timeline({
                defaults: { ease: 'none' },
                scrollTrigger: {
                  trigger: proxima,
                  start: 'top bottom',
                  endTrigger: el,
                  end: 'bottom bottom',
                  scrub: true,
                  invalidateOnRefresh: true,
                  // o foco do teclado não fica preso numa aba que apagou (autoAlpha 0, coberta pelo arco): vai para o
                  // título da cena seguinte
                  onUpdate: (st) => {
                    if (st.progress < APAGA || !conteudo?.contains(document.activeElement)) return
                    const titulo = proxima.querySelector<HTMLElement>('h2')
                    if (!titulo) return
                    if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1')
                    titulo.focus({ preventScroll: true })
                  },
                },
              })
              .fromTo(el.querySelector('[data-fotos]'), { scale: 1 }, { scale: CRESCE, duration: 0.36 }, 0)
              .fromTo(conteudo, { autoAlpha: 1 }, { autoAlpha: 0, duration: APAGA }, 0)
              .set({}, {}, 1)
          }
        })
      })
    }

    return () => {
      vivo = false
      window.removeEventListener('resize', aoRedimensionar)
      if (destaque) gsap.killTweensOf(destaque)
      troca?.progress(1)
      encerraAgenda(agenda)
      ctx.revert()
      fotos.forEach((f) => f.removeAttribute('data-saindo'))
      textos.forEach((t) => t.removeAttribute('data-saindo'))
      vaiRef.current = () => {}
    }
  }, [N])

  const teclas = (e: KeyboardEvent) => {
    const i = teclaDaAba(e.key, atual, N)
    if (i === null) return
    e.preventDefault()
    vaiRef.current(i)
    abas.current[i]?.focus()
  }

  return (
    <section id="ambientes" ref={raiz} className={s.cena} aria-labelledby="ambientes-titulo" data-cena="ambientes" data-atual={atual}>
      <div className={s.tela} data-tela>
        <div className={s.fotos} data-fotos>
          {comodos.map((c, i) => (
            <figure
              key={c.id}
              className={s.foto}
              data-foto
              data-entrada={i === 0 ? 'foto' : undefined}
              data-atual={i === atual ? '' : undefined}
              aria-hidden={i === atual ? undefined : true}
            >
              <Image
                src={c.foto.src}
                width={c.foto.width}
                height={c.foto.height}
                placeholder="blur"
                blurDataURL={c.foto.blurDataURL}
                alt={c.foto.alt}
                sizes={tamanhoCobre(proporcao(c), VW_DESK, VW_CEL, QUEBRA)}
              />
            </figure>
          ))}
          <span className={s.veu} aria-hidden="true" />
        </div>

        <div className={s.conteudo} data-conteudo>
          <h2 id="ambientes-titulo" className={s.selo} data-entrada="bloco" data-comum>
            Ambientes · {projeto.nome}
          </h2>

          <div
            className={s.abas}
            role="tablist"
            aria-label={`Ambientes do ${projeto.nome}`}
            aria-orientation="vertical"
            onKeyDown={teclas}
            data-entrada="bloco"
            data-comum
          >
            <span className={s.trilho} aria-hidden="true">
              <span className={s.destaque} data-destaque />
            </span>
            {comodos.map((c, i) => (
              <button
                key={c.id}
                ref={(b) => {
                  abas.current[i] = b
                }}
                type="button"
                role="tab"
                id={`aba-${c.id}`}
                className={s.aba}
                aria-selected={i === atual}
                aria-controls={`painel-${c.id}`}
                tabIndex={i === atual ? 0 : -1}
                onClick={() => vaiRef.current(i)}
                data-aba
              >
                {c.nome}
              </button>
            ))}
          </div>

          <div className={s.pe}>
            <div className={s.textos}>
              {comodos.map((c, i) => (
                <div
                  key={c.id}
                  role="tabpanel"
                  id={`painel-${c.id}`}
                  aria-labelledby={`aba-${c.id}`}
                  className={s.texto}
                  data-texto
                  data-atual={i === atual ? '' : undefined}
                  aria-hidden={i === atual ? undefined : true}
                  inert={i !== atual}
                  // o painel não tem nada focável dentro: entra na ordem do Tab (padrão de abas da APG)
                  tabIndex={i === atual ? 0 : undefined}
                >
                  <h3 className={s.nome} data-s="h" data-entrada={i === 0 ? 'h' : undefined}>
                    {c.nome}
                  </h3>
                  <p className={s.descricao} data-s="p" data-entrada={i === 0 ? 'p' : undefined}>
                    {c.descricao}
                  </p>
                </div>
              ))}
            </div>

            <p className={s.links} data-entrada="bloco" data-comum>
              <span className={s.contagem} aria-hidden="true">
                {dois(atual + 1)} / {dois(N)}
              </span>
              {projeto.construcaoId && (
                <VerNaRua construcaoId={projeto.construcaoId} entrar className={s.link}>
                  Ver na rua <span aria-hidden="true">↑</span>
                </VerNaRua>
              )}
              <Link href={projeto.href} className={s.link}>
                Ver projeto completo
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
