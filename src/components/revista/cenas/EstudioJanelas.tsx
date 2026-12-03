'use client'

import Image, { getImageProps } from 'next/image'
import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useIntroPhase } from '@/components/intro/introStore'
import {
  ATRASO,
  CURVAS,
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
import { fontesProntas, soFontes } from '../useEntradas'
import { precarregaNoTempoLivre } from '../precarga'
import { escolheDoSrcSet } from './troca'
import { JANELAS, ajustaNaLargura } from './janelas'
import s from './estudio.module.css'

export type FotoEstudio = { src: string; width: number; height: number; blurDataURL: string; alt: string }

/** a moldura é montada no tamanho final (cobre a tela com sobra): a imagem nunca é ampliada além do que baixou */
const SIZES_MOLDURA = '107vw'
/** celular: a foto cobre um bloco de 125svh de altura (foto deitada: a largura segue a altura) */
const SIZES_CEL = '(min-width: 992px) 100vw, 200vh'

/**
 * Cena 5 · O estúdio. Computador, com JS e movimento: a seção sobe em arco por cima dos ambientes e a tela fica presa.
 * Duas janelas cortadas no linho, em alturas diferentes, sobem e se alinham; a da direita troca de foto e as duas se
 * encostam (viram uma janela só); a moldura cresce 1,9× até a foto tomar a tela (ela é ~14% mais alta que a tela:
 * nenhuma faixa de fundo no topo). Então "Amene" entra ocupando a largura e, depois, o texto, a ficha e o botão.
 * Tudo em scrub de transform/opacity: a moldura nasce em 1/1,9 e cresce até 1 (a imagem é sempre reduzida, nunca
 * ampliada: fica nítida); cada janela é uma caixa com overflow:hidden que anda, e a imagem dentro anda ao contrário
 * pela metade (a janela "passa" pela foto). Celular, movimento reduzido ou sem JS: a foto com o texto, sem janelas.
 */
export function EstudioJanelas({
  fica,
  some,
  titulo,
  texto,
  cidade,
}: {
  fica: FotoEstudio
  some: FotoEstudio
  titulo: string
  texto: string[]
  cidade: string
}) {
  const raiz = useRef<HTMLElement>(null)
  const fase = useIntroPhase()

  // pré-carga: com a pessoa na rua, as fotos desta cena na largura que esta tela vai pedir
  useEffect(() => {
    if (fase !== 'done') return
    const dpr = devicePixelRatio || 1
    const desk = innerWidth >= QUEBRA
    const url = (f: FotoEstudio, sizes: string, px: number) => escolheDoSrcSet(getImageProps({ ...f, sizes }).props.srcSet ?? '', px * dpr)
    const urls = desk
      ? [url(fica, SIZES_MOLDURA, innerWidth * 1.07), url(some, SIZES_MOLDURA, innerWidth * 1.07)]
      : [url(fica, SIZES_CEL, innerHeight * 2)]
    return precarregaNoTempoLivre(urls.filter((u): u is string => !!u))
  }, [fase, fica, some])

  useEffect(() => {
    const el = raiz.current
    if (!el) return
    const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)
    const nome = q<HTMLElement>('[data-ajusta]')
    const tela = q<HTMLElement>('[data-tela]')!
    // "Amene" ocupa a largura: mede com a fonte carregada e de novo a cada mudança de largura
    let larguraVista = 0
    let refaz = 0
    let esperaTrava = 0
    // refresh no quadro seguinte; com a página travada (explorador da rua aberto), espera ela destravar
    const refresca = () => {
      cancelAnimationFrame(refaz)
      window.clearTimeout(esperaTrava)
      refaz = requestAnimationFrame(() => {
        if (document.documentElement.classList.contains('travado')) esperaTrava = window.setTimeout(refresca, 300)
        else ScrollTrigger.refresh()
      })
    }
    const ajusta = () => {
      if (!nome || tela.clientWidth === larguraVista) return
      const primeira = larguraVista === 0
      larguraVista = tela.clientWidth
      ajustaNaLargura(nome, tela.clientWidth * (innerWidth >= QUEBRA ? 0.96 : 0.9))
      // no celular a cena não fica presa: a altura nova do nome empurra as cenas de baixo (marcos e scrubs). Na
      // primeira medida os gatilhos desta cena ainda nem existem e os de baixo medem depois: sem refresh a mais
      if (innerWidth < QUEBRA && !primeira) refresca()
    }
    let esperaAjuste = 0
    const aoMudar = () => {
      window.clearTimeout(esperaAjuste)
      esperaAjuste = window.setTimeout(ajusta, 80)
    }
    const olhoLargura = new ResizeObserver(aoMudar)
    olhoLargura.observe(tela)

    const topo = Array.from(el.querySelectorAll<HTMLElement>('[data-grupo-estudio="topo"] [data-entrada]'))
    const pe = Array.from(el.querySelectorAll<HTMLElement>('[data-grupo-estudio="pe"] [data-entrada]'))
    const reduzido = movimentoReduzido()
    let vivo = true
    soFontes().then(() => vivo && ajusta())
    if (reduzido) {
      ;[...topo, ...pe].forEach(mostraSeco)
      return () => {
        vivo = false
        olhoLargura.disconnect()
        window.clearTimeout(esperaAjuste)
        cancelAnimationFrame(refaz)
        window.clearTimeout(esperaTrava)
      }
    }

    registraMovimento()
    const ctx = gsap.context(() => {}, el)
    const agenda = novaAgenda()
    const mm = gsap.matchMedia()
    ;[...topo, ...pe].forEach((p) => ehEntrada(p.dataset.entrada) && estadoInicial(p, p.dataset.entrada))

    // as entradas de texto: por marco e por tempo, uma vez; cada peça divide no seu momento do escalonamento
    const grupo = (pecas: HTMLElement[]) => {
      let feito = false
      return (seco: boolean) => {
        if (feito) return
        feito = true
        ctx.add(() =>
          pecas.forEach((p, i) => {
            if (seco || !ehEntrada(p.dataset.entrada)) return mostraSeco(p)
            agendaEntrada(p, p.dataset.entrada, ATRASO + i * ESCALONA, ctx, agenda)
          }),
        )
      }
    }
    const entraTopo = grupo(topo)
    const entraPe = grupo(pe)
    // marco já ultrapassado ao ligar (rolagem restaurada, âncora): entra na hora, ou seco se a cena já saiu da tela
    // os marcos de cada ramo do matchMedia: saem com o ramo (trocar de 992 px não deixa marcos do outro lado)
    const marco = (meus: ScrollTrigger[], start: string | (() => string), entra: (seco: boolean) => void, gatilho: HTMLElement = el) => {
      const st = ScrollTrigger.create({ trigger: gatilho, start, once: true, onEnter: () => entra(false) })
      meus.push(st)
      if (jaPassou(st)) entra(el.getBoundingClientRect().bottom < 0)
    }

    const liga = () => {
      if (!vivo) return
      // as entradas rodam fora do callback do matchMedia (o ctx.add aninhado faria os contextos se conterem)
      ctx.add(() => {
        mm.add({ desk: `(min-width: ${QUEBRA}px)`, cel: `(max-width: ${QUEBRA - 0.02}px)` }, (c) => {
          const meus: ScrollTrigger[] = []
          let ramoVivo = true
          const depois = (fn: () => void) => queueMicrotask(() => vivo && ramoVivo && ctx.add(fn))
          const solta = () => {
            ramoVivo = false
            meus.forEach((st) => st.kill())
            meus.length = 0
          }
          if (!c.conditions?.desk) {
            // celular: a foto com o texto; o nome e o texto entram quando a foto aparece
            depois(() => {
              marco(meus, 'top 60%', entraTopo, tela)
              marco(meus, 'center 75%', entraPe, q<HTMLElement>('[data-grupo-estudio="pe"]') ?? tela)
            })
            return solta
          }
          const { DESNIVEL, FRESTA, CRESCE, AMPLIA, AMPLIA_MEIO, FIM_SUBIDA, FIM_FUNDE, ROLAGEM, MARCO_NOME, MARCO_PE } = JANELAS
          const moldura = q('[data-moldura]')
          const je = q('[data-janela="e"]')
          const jd = q('[data-janela="d"]')
          const ie = q('[data-img="e"]')
          const id = q('[data-img="d"]')
          const ib = q('[data-img="some"]')
          const veu = q('[data-veu]')
          const tl = gsap.timeline({
            defaults: { ease: 'none' },
            // gatilho na seção (a área), nunca na tela presa: medido com a tela grudada, a posição sairia errada
            scrollTrigger: { trigger: el, start: 'top bottom', end: `top -${ROLAGEM * 100}%`, scrub: true, invalidateOnRefresh: true },
          })
          const sobe = FIM_SUBIDA
          const funde = FIM_FUNDE - FIM_SUBIDA
          const cresce = 1 - FIM_FUNDE
          // 1 · as janelas (em alturas diferentes) sobem e se alinham; a imagem de dentro anda ao contrário pela
          // metade e desinfla um pouco (cobre a janela o tempo todo)
          tl.fromTo(je, { yPercent: DESNIVEL, xPercent: -FRESTA }, { yPercent: 0, duration: sobe }, 0)
          tl.fromTo(jd, { yPercent: -DESNIVEL, xPercent: FRESTA }, { yPercent: 0, duration: sobe }, 0)
          tl.fromTo(ie, { yPercent: -DESNIVEL / 2, xPercent: FRESTA / 2, scale: AMPLIA }, { yPercent: 0, scale: AMPLIA_MEIO, duration: sobe }, 0)
          tl.fromTo([id, ib], { yPercent: DESNIVEL / 2, xPercent: -FRESTA / 2, scale: AMPLIA }, { yPercent: 0, scale: AMPLIA_MEIO, duration: sobe }, 0)
          // 2 · elas se encostam no meio e a foto da direita passa à mesma da esquerda: uma janela só
          tl.to([je, jd], { xPercent: 0, duration: funde }, FIM_SUBIDA)
          tl.to([ie, id, ib], { xPercent: 0, duration: funde }, FIM_SUBIDA)
          tl.fromTo(ib, { opacity: 1 }, { opacity: 0, duration: funde }, FIM_SUBIDA)
          // 3 · a moldura cresce até a foto tomar a tela; a imagem termina de assentar; o véu do texto acende no fim
          tl.fromTo(moldura, { scale: 1 / CRESCE }, { scale: 1, duration: cresce, ease: CURVAS.io }, FIM_FUNDE)
          tl.to([ie, id], { scale: 1, duration: cresce, ease: CURVAS.io }, FIM_FUNDE)
          tl.fromTo(veu, { opacity: 0 }, { opacity: 1, duration: cresce * 0.45 }, 1 - cresce * 0.45)
          depois(() => {
            marco(meus, `top -${MARCO_NOME * 100}%`, entraTopo)
            marco(meus, `top -${MARCO_PE * 100}%`, entraPe)
          })
          return solta
        })
      })
    }
    fontesProntas().then(liga)

    return () => {
      vivo = false
      olhoLargura.disconnect()
      window.clearTimeout(esperaAjuste)
      cancelAnimationFrame(refaz)
      window.clearTimeout(esperaTrava)
      encerraAgenda(agenda)
      mm.revert()
      ctx.revert()
    }
  }, [])

  const imagem = (f: FotoEstudio, sizes: string) => (
    <Image src={f.src} width={f.width} height={f.height} placeholder="blur" blurDataURL={f.blurDataURL} alt={f.alt} sizes={sizes} />
  )

  return (
    <section id="estudio" ref={raiz} className={s.cena} aria-labelledby="estudio-titulo" data-cena="estudio" data-arco-seguinte>
      <div className={s.tela} data-tela>
        {/* celular, movimento reduzido e sem JS: uma foto só, com o texto por cima */}
        <div className={s.fotoCel}>{imagem(fica, SIZES_CEL)}</div>

        {/* computador com movimento: a moldura com as duas janelas (montada no tamanho final, nasce em 1/1,9) */}
        <div className={s.moldura} data-moldura>
          <div className={`${s.janela} ${s.esq}`} data-janela="e">
            <div className={s.img} data-img="e">
              {imagem(fica, SIZES_MOLDURA)}
            </div>
          </div>
          <div className={`${s.janela} ${s.dir}`} data-janela="d" aria-hidden="true">
            <div className={s.img} data-img="d">
              {imagem(fica, SIZES_MOLDURA)}
            </div>
            <div className={s.img} data-img="some">
              {imagem(some, SIZES_MOLDURA)}
            </div>
          </div>
        </div>
        <span className={s.veu} data-veu aria-hidden="true" />

        <div className={s.textos}>
          <div className={s.topo} data-grupo-estudio="topo">
            <h2 id="estudio-titulo" className={s.nome} data-ajusta data-entrada="h">
              Amene
            </h2>
            <p className={s.sub} data-entrada="italico">
              {titulo}
            </p>
          </div>
          <div className={s.pe} data-grupo-estudio="pe">
            <div className={s.corpo}>
              {texto.map((t) => (
                <p key={t} data-entrada="p">
                  {t}
                </p>
              ))}
            </div>
            <dl className={s.ficha} data-entrada="bloco">
              <div>
                <dt>Atuação</dt>
                <dd>{cidade}</dd>
              </div>
              <div>
                <dt>Escopo</dt>
                <dd>Arquitetura e interiores</dd>
              </div>
              <div>
                <dt>Ritmo</dt>
                <dd>Poucos projetos por vez</dd>
              </div>
            </dl>
            <a href="#contato" className={`${s.botao} botao-fio`} data-entrada="bloco">
              Conversar com o estúdio
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
