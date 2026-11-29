'use client'

import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site } from '@/config/site'
import { comDestaque } from '@/components/sections/destaque'
import {
  ATRASO,
  CURVAS,
  ESCALONA,
  QUEBRA,
  ehEntrada,
  entra,
  estadoInicial,
  mostraSeco,
  movimentoReduzido,
  registraMovimento,
} from '../movimento'
import { fontesProntas } from '../useEntradas'
import { ARCO, caminhoArco, type VersaoArco } from './arco'
import s from './semicirculo.module.css'

/** o marco do manifesto: a rolagem já andou isto (fração da tela) dentro da cena, e o arco está quase em cima */
const MARCO_MANIFESTO = 0.32
/** fração do curso da cena em que o arco termina de subir; o resto é o tempo de leitura */
const SUBIDA = 0.4

function Cupula({ v, versao, titulo }: { v: VersaoArco; versao: 'desk' | 'cel'; titulo: string }) {
  const id = `arco-titulo-${versao}`
  return (
    <svg className={`${s.cupula} ${s[versao]}`} viewBox={`0 0 ${v.largura} ${v.raio}`} aria-hidden="true" focusable="false">
      <path id={id} d={caminhoArco(v.largura, v.raio, v.titulo)} fill="none" />
      <text className={s.titulo} style={{ fontSize: v.fonte }} data-titulo={versao}>
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
          {titulo}
        </textPath>
      </text>
    </svg>
  )
}

/**
 * Cena 1 · O semicírculo. Um arco claro sobe por cima do fim da rua (a cena começa uma tela antes do fim da rua e
 * fica presa); o título corre pela borda e as palavras se afastam enquanto o arco atravessa (word-spacing de um só
 * <text>, em scrub); dentro, o manifesto entra (selo, fio descendo, parágrafo linha a linha) por marco e por tempo.
 * Só transform na subida. Sem JS ou com movimento reduzido, o arco fica parado no alto da seção (CSS).
 */
export function Semicirculo() {
  const raiz = useRef<HTMLElement>(null)
  const titulo = `Arquitetura e interiores · ${site.estudio.cidade}`

  useEffect(() => {
    const el = raiz.current
    if (!el) return
    const pecas = Array.from(el.querySelectorAll<HTMLElement>('[data-entrada]'))
    if (movimentoReduzido()) {
      pecas.forEach(mostraSeco)
      return
    }
    registraMovimento()
    let vivo = true
    const linhas = new Set<gsap.core.Timeline>()
    const ctx = gsap.context(() => {}, el)
    const mm = gsap.matchMedia()
    pecas.forEach((p) => ehEntrada(p.dataset.entrada) && estadoInicial(p, p.dataset.entrada))

    let entrou = false
    const manifesto = (seco: boolean) => {
      if (entrou) return
      entrou = true
      ctx.add(() => {
        pecas.forEach((p, i) => {
          if (seco || !ehEntrada(p.dataset.entrada)) return mostraSeco(p)
          const tl = entra(p, p.dataset.entrada, { atraso: ATRASO + i * ESCALONA })
          linhas.add(tl)
          tl.then(() => linhas.delete(tl))
        })
      })
    }

    const liga = () => {
      if (!vivo) return
      const arco = el.querySelector<HTMLElement>('[data-arco]')!
      const palco = el.querySelector<HTMLElement>('[data-palco]')!
      ctx.add(() => {
        mm.add({ desk: `(min-width: ${QUEBRA}px)`, cel: `(max-width: ${QUEBRA - 0.02}px)` }, (c) => {
          const desk = Boolean(c.conditions?.desk)
          const v = desk ? ARCO.desk : ARCO.cel
          const texto = el.querySelector<SVGTextElement>(`[data-titulo="${desk ? 'desk' : 'cel'}"]`)
          // onde o topo do arco para: um pouco abaixo do topo da tela
          const fim = () => palco.clientHeight * (desk ? 0.08 : 0.11)
          // o topo fixo passa ao vidro claro quando a cúpula está por trás dele (o motor da rua ainda diz "sobre a rua")
          const topoFixo = () => document.querySelector('header')?.getBoundingClientRect().bottom ?? 84
          const sobreArco = (sim: boolean) => document.documentElement.toggleAttribute('data-sobre-arco', sim)
          const tl = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: {
              trigger: el,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
              invalidateOnRefresh: true,
              onUpdate: (st) => sobreArco(st.isActive && palco.getBoundingClientRect().top + Number(gsap.getProperty(arco, 'y')) < topoFixo()),
              onLeaveBack: () => sobreArco(false),
            },
          })
          tl.fromTo(arco, { y: () => palco.clientHeight }, { y: fim, duration: SUBIDA, ease: CURVAS.out }, 0)
          // depois de chegar, o arco ainda anda um pouco (a cena não congela enquanto se lê)
          tl.to(arco, { y: () => fim() - palco.clientHeight * 0.05, duration: 1 - SUBIDA }, SUBIDA)
          // as palavras se afastam só durante a subida, em pixels inteiros (sem tremer o texto)
          if (texto) tl.fromTo(texto, { wordSpacing: 0 }, { wordSpacing: v.espaco, duration: SUBIDA, snap: { wordSpacing: 1 } }, 0)
          return () => sobreArco(false)
        })

        // a régua e o card da rua deslizam pela faixa transparente do topo enquanto a rua sai: somem (e deixam de
        // pegar cliques: autoAlpha põe visibility) no começo da cena e voltam ao rolar para cima. A régua vai de 1 a
        // 0; os cards, do valor que o motor da rua deixou no último passo (to: o início é lido na primeira vez, e é
        // sempre o do último passo, a única posição da rua em que esta faixa começa).
        const faixa = { trigger: el, start: 'top top', end: '+=20%', scrub: true }
        const regua = document.querySelectorAll('[data-rua] [data-rua-regua]')
        const outros = Array.from(document.querySelectorAll<HTMLElement>('[data-rua] [data-rua-ui]')).filter(
          (x) => !x.hasAttribute('data-rua-regua'),
        )
        if (regua.length) gsap.fromTo(regua, { autoAlpha: 1 }, { autoAlpha: 0, ease: 'none', immediateRender: false, scrollTrigger: faixa })
        if (outros.length) gsap.to(outros, { autoAlpha: 0, ease: 'none', immediateRender: false, scrollTrigger: { ...faixa } })

        const st = ScrollTrigger.create({
          trigger: el,
          start: () => `top ${-MARCO_MANIFESTO * 100}%`,
          once: true,
          onEnter: () => manifesto(false),
        })
        // rolagem restaurada ou âncora: o marco já passou ao ligar
        if (!entrou && (st.progress > 0 || st.scroll() >= st.start)) manifesto(el.getBoundingClientRect().bottom < 0)
      })
    }
    fontesProntas().then(liga)

    // a volta do explorador da rua (e o fim de uma viagem do "Ver na rua"): as medidas das cenas presas se refazem
    const rua = document.querySelector<HTMLElement>('[data-rua]')
    let solto = true
    let quadro = 0
    const obs = rua
      ? new MutationObserver(() => {
          const agora = rua.dataset.explorador === 'rua' && rua.dataset.exploradorOcupado === 'false'
          if (agora && !solto) {
            cancelAnimationFrame(quadro)
            quadro = requestAnimationFrame(() => ScrollTrigger.refresh())
          }
          solto = agora
        })
      : null
    obs?.observe(rua!, { attributes: true, attributeFilter: ['data-explorador', 'data-explorador-ocupado'] })

    return () => {
      vivo = false
      obs?.disconnect()
      cancelAnimationFrame(quadro)
      // matar uma linha no meio dispara o onInterrupt de entra(), que reverte a divisão do texto
      linhas.forEach((tl) => tl.kill())
      linhas.clear()
      mm.revert()
      ctx.revert()
    }
  }, [])

  return (
    <section id="manifesto" ref={raiz} className={s.cena} aria-labelledby="manifesto-titulo" data-cena="semicirculo">
      <div className={s.palco} data-palco>
        <div className={s.arco} data-arco>
          {/* a forma é uma caixa com border-radius (nunca repinta); só o título, numa camada própria, muda na rolagem */}
          <div className={s.forma} aria-hidden="true" />
          <Cupula v={ARCO.desk} versao="desk" titulo={titulo} />
          <Cupula v={ARCO.cel} versao="cel" titulo={titulo} />
          <div className={s.conteudo}>
            <h2 id="manifesto-titulo" className="sr-only">
              {titulo}
            </h2>
            <p className={s.selo} data-entrada="bloco">
              Manifesto
            </p>
            <span className={s.fio} data-entrada="fio" aria-hidden="true" />
            <p className={s.texto} data-entrada="p">
              {comDestaque(site.manifesto.texto, ['pedra, madeira e luz natural'])}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
