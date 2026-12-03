'use client'

import Image, { getImageProps } from 'next/image'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useIntroPhase } from '@/components/intro/introStore'
import {
  ATRASO,
  ESCALONA,
  QUEBRA,
  agendaEntrada,
  ehEntrada,
  encerraAgenda,
  estadoInicial,
  jaPassou,
  mostraSeco,
  movimentoReduzido,
  novaAgenda,
  registraMovimento,
} from '../movimento'
import { fontesProntas, useEntradas } from '../useEntradas'
import { precarregaNoTempoLivre } from '../precarga'
import { escolheDoSrcSet } from './troca'
import { FECHO } from './fecho'
import s from './contato.module.css'

type Foto = { src: string; width: number; height: number; blurDataURL: string; alt: string }

/** a foto cobre o recorte (125svh no computador, 110svh no celular; foto deitada: a largura segue a altura) */
const SIZES = '(min-width: 992px) max(100vw, 198vh), 174vh'

/**
 * Cena 7 · O convite. A foto com "Vamos conversar sobre a sua casa" ocupa a tela; quando o rodapé escuro (global,
 * Footer.tsx, com o formulário em #contato) sobe por baixo, a foto se recolhe numa moldura e o rodapé cresce de 0,9
 * e acende; os textos do rodapé entram por tempo, uma vez. O recolher é só transform: o recorte encolhe (scaleX/Y) e a
 * foto dentro desencolhe na mesma proporção (fica parada, sem deformar), como um corte que fecha. Sem clip-path.
 * Movimento reduzido: nada encolhe, tudo visível.
 */
export function ContatoFecho({ foto }: { foto: Foto }) {
  const raiz = useRef<HTMLElement>(null)
  const fase = useIntroPhase()
  useEntradas(raiz)

  // o rodapé (do layout) só começa por baixo do convite enquanto esta cena está montada e ativa: um seletor como
  // `main:has([data-fecho])` também pegaria a home guardada (escondida pelo <Activity>) numa página de projeto
  useLayoutEffect(() => {
    const html = document.documentElement
    html.setAttribute('data-fecho', '')
    return () => html.removeAttribute('data-fecho')
  }, [])

  useEffect(() => {
    if (fase !== 'done') return
    const alto = innerHeight * (innerWidth >= QUEBRA ? 1.25 : 1.1)
    const px = Math.max(innerWidth, alto * (foto.width / foto.height)) * (devicePixelRatio || 1)
    const url = escolheDoSrcSet(getImageProps({ ...foto, sizes: SIZES }).props.srcSet ?? '', px)
    return url ? precarregaNoTempoLivre([url]) : undefined
  }, [fase, foto])

  useEffect(() => {
    const el = raiz.current
    const rodape = document.querySelector<HTMLElement>('[data-rodape]')
    if (!el || !rodape || movimentoReduzido()) return
    registraMovimento()
    const recorte = el.querySelector<HTMLElement>('[data-fecho-recorte]')
    const dentro = el.querySelector<HTMLElement>('[data-fecho-foto]')
    const convite = el.querySelector<HTMLElement>('[data-fecho-corpo]')
    const corpo = rodape.querySelector<HTMLElement>('[data-rodape-corpo]')
    const pecas = Array.from(rodape.querySelectorAll<HTMLElement>('[data-r]'))
    let vivo = true
    const ctx = gsap.context(() => {}, el)
    const agenda = novaAgenda()
    const mm = gsap.matchMedia()
    ctx.add(() => pecas.forEach((p) => ehEntrada(p.dataset.r) && estadoInicial(p, p.dataset.r)))

    let entrou = false
    const entraRodape = (seco: boolean) => {
      if (entrou) return
      entrou = true
      ctx.add(() =>
        pecas.forEach((p, i) => {
          if (seco || !ehEntrada(p.dataset.r)) return mostraSeco(p)
          agendaEntrada(p, p.dataset.r, ATRASO * 0.4 + i * ESCALONA, ctx, agenda)
        }),
      )
    }

    const liga = () => {
      if (!vivo) return
      ctx.add(() => {
        mm.add({ desk: `(min-width: ${QUEBRA}px)`, cel: `(max-width: ${QUEBRA - 0.02}px)` }, (c) => {
          const { sx, sy } = c.conditions?.desk ? FECHO.desk : FECHO.cel
          const tl = gsap.timeline({
            defaults: { ease: 'none' },
            // do rodapé entrando pelo pé da tela até ele chegar a 20% do alto (uma âncora para #contato cai já no fim)
            scrollTrigger: { trigger: rodape, start: 'top bottom', end: `top ${FECHO.fim * 100}%`, scrub: true, invalidateOnRefresh: true },
          })
          tl.fromTo(recorte, { scaleX: 1, scaleY: 1 }, { scaleX: sx, scaleY: sy }, 0)
          tl.fromTo(dentro, { scaleX: 1, scaleY: 1 }, { scaleX: 1 / sx, scaleY: 1 / sy }, 0)
          tl.fromTo(convite, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.4 }, 0)
          // só opacity (não autoAlpha): o formulário continua focável e no Tab mesmo antes de o rodapé subir (o foco o
          // traz para a tela, e a rolagem o acende)
          if (corpo) tl.fromTo(corpo, { opacity: 0, scale: FECHO.rodapeDe }, { opacity: 1, scale: 1 }, 0)
        })
        // os textos do rodapé entram por tempo quando ele começa a subir (uma vez)
        const st = ScrollTrigger.create({ trigger: rodape, start: 'top 70%', once: true, onEnter: () => entraRodape(false) })
        if (!entrou && jaPassou(st)) entraRodape(false)
      })
    }
    fontesProntas().then(liga)

    return () => {
      vivo = false
      encerraAgenda(agenda)
      mm.revert()
      ctx.revert()
      // o rodapé é do layout (continua montado em outra rota): nada dele fica escondido
      pecas.forEach(mostraSeco)
      if (corpo) gsap.set(corpo, { clearProps: 'opacity,visibility,transform' })
    }
  }, [])

  return (
    <section ref={raiz} className={s.fecho} aria-labelledby="convite-titulo" data-cena="contato" data-fecho>
      <div className={s.recorte} data-fecho-recorte>
        <div className={s.foto} data-fecho-foto>
          <Image src={foto.src} width={foto.width} height={foto.height} placeholder="blur" blurDataURL={foto.blurDataURL} alt={foto.alt} sizes={SIZES} />
          <span className={s.veu} aria-hidden="true" />
        </div>
        <div className={s.corpo} data-fecho-corpo>
          <p className={s.desc} data-entrada="p">
            Uma conversa curta já mostra o caminho do seu projeto: reforma, interiores ou a casa inteira.
          </p>
          <div className={s.meio}>
            <h2 id="convite-titulo" className={s.titulo} data-entrada="h">
              Vamos conversar
            </h2>
            <p className={s.sub} data-entrada="italico">
              sobre a sua casa
            </p>
            <a href="#contato" className={`${s.botao} botao-fio`} data-entrada="bloco">
              Escrever para o estúdio
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
