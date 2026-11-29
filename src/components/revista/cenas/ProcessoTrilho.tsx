'use client'

import Image, { getImageProps } from 'next/image'
import { useEffect, useRef, type CSSProperties } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useIntroPhase } from '@/components/intro/introStore'
import {
  ATRASO,
  CURVAS,
  DUR,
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
import { MARCO, fontesProntas } from '../useEntradas'
import { precarregaNoTempoLivre } from '../precarga'
import { escolheDoSrcSet } from './troca'
import { comprimentoEm, ondaPelosPontos, pontaDaLinha, type Amostras } from './trilho'
import s from './processo.module.css'

export type EtapaTrilho = {
  titulo: string
  descricao: string
  foto?: { src: string; width: number; height: number; blurDataURL: string; alt: string }
}

/**
 * a largura desenhada da foto de uma etapa (vw): no trilho a caixa é estreita e alta (17vw × 66svh), e a foto em pé
 * que a cobre fica com ~26vw; a mesma conta vale para o `sizes` e para a pré-carga
 */
const VW_DESK = 0.26
const VW_CEL = 0.72
const TAMANHOS = `(min-width: ${QUEBRA}px) ${VW_DESK * 100}vw, ${VW_CEL * 100}vw`
/** o marco de uma etapa no trilho: a borda esquerda do painel passa este ponto da tela (horizontal) */
const MARCO_TRILHO = 'left 78%'
/** altura da barriga da onda, em fração da faixa da linha */
const ONDA = 0.3

const dois = (n: number) => String(n).padStart(2, '0')

/**
 * O trilho do processo. Computador (com movimento): a área fica presa e a faixa anda para a esquerda em scrub
 * (só transform); a linha do tempo, uma onda SVG que passa pelos quatro marcos, se desenha com a rolagem
 * (strokeDashoffset), com a ponta sempre entrando pela direita da tela, e cada marco acende quando a ponta passa
 * por ele. Os textos de cada painel entram por marco e por tempo (containerAnimation: o gatilho anda com a faixa).
 * Celular, movimento reduzido e sem JS: pilha sem prender; no celular a linha é vertical e se desenha por marco.
 */
export function ProcessoTrilho({ intro, etapas }: { intro: string; etapas: EtapaTrilho[] }) {
  const raiz = useRef<HTMLElement>(null)
  const fase = useIntroPhase()

  // pré-carga: com a pessoa na rua (abertura terminada), as fotos das etapas na largura certa desta tela
  useEffect(() => {
    if (fase !== 'done') return
    const px = innerWidth * (innerWidth >= QUEBRA ? VW_DESK : VW_CEL) * (devicePixelRatio || 1)
    const urls = etapas
      .flatMap((e) => (e.foto ? [e.foto] : []))
      .map((f) => escolheDoSrcSet(getImageProps({ ...f, sizes: TAMANHOS }).props.srcSet ?? '', px))
      .filter((u): u is string => !!u)
    return precarregaNoTempoLivre(urls)
  }, [fase, etapas])

  useEffect(() => {
    const el = raiz.current
    if (!el) return
    const pecas = Array.from(el.querySelectorAll<HTMLElement>('[data-entrada]'))
    const marcos = Array.from(el.querySelectorAll<HTMLElement>('[data-marco]'))
    const grupos = Array.from(el.querySelectorAll<HTMLElement>('[data-grupo]'))
    const area = el.querySelector<HTMLElement>('[data-area]')!
    const tela = el.querySelector<HTMLElement>('[data-tela]')!
    const faixa = el.querySelector<HTMLElement>('[data-faixa]')!
    const lista = el.querySelector<HTMLElement>('[data-etapas]')!
    const svg = el.querySelector<SVGSVGElement>('[data-linha]')!
    const trilha = svg.querySelector<SVGPathElement>('[data-trilha]')!
    const traco = svg.querySelector<SVGPathElement>('[data-traco]')!

    // o centro de um marco dentro da lista (offset* não vê transform: vale com a faixa em qualquer posição); um marco
    // oculto (display: none, computador sem trilho) não tem offsetParent
    const centroX = (m: HTMLElement) => {
      const pai = m.offsetParent as HTMLElement | null
      return pai ? pai.offsetLeft + m.offsetLeft + m.offsetWidth / 2 : 0
    }
    const centroY = (m: HTMLElement) => {
      const pai = m.offsetParent as HTMLElement | null
      return pai ? pai.offsetTop + m.offsetTop + m.offsetHeight / 2 : 0
    }
    const acende = (i: number, sim: boolean) => marcos[i]?.toggleAttribute('data-aceso', sim)
    const limpaLinha = () => {
      for (const p of [trilha, traco]) p.removeAttribute('d')
      traco.style.removeProperty('stroke-dasharray')
      traco.style.removeProperty('stroke-dashoffset')
      svg.removeAttribute('viewBox')
      marcos.forEach((_, i) => acende(i, false))
    }
    /** a linha vertical da pilha (celular): devolve o comprimento total e onde cada marco cai nela */
    const linhaVertical = () => {
      const H = lista.offsetHeight
      const ys = marcos.map(centroY)
      const y0 = ys[0] ?? 0
      svg.setAttribute('viewBox', `0 0 2 ${H}`)
      const d = `M1 ${y0}V${H}`
      trilha.setAttribute('d', d)
      traco.setAttribute('d', d)
      const L = Math.max(1, H - y0)
      traco.style.strokeDasharray = `${L} ${L + 1}`
      return { L, lens: ys.map((y) => y - y0) }
    }

    if (movimentoReduzido()) {
      pecas.forEach(mostraSeco)
      // a pilha com a linha inteira e todos os marcos acesos (no computador a linha vertical fica oculta pelo CSS)
      linhaVertical()
      traco.style.strokeDashoffset = '0'
      marcos.forEach((_, i) => acende(i, true))
      return () => limpaLinha()
    }

    registraMovimento()
    let vivo = true
    const agenda = novaAgenda()
    const ctx = gsap.context(() => {}, el)
    const mm = gsap.matchMedia()
    pecas.forEach((p) => ehEntrada(p.dataset.entrada) && estadoInicial(p, p.dataset.entrada))

    // cada grupo (a abertura e cada etapa) entra uma vez; `seco` mostra no estado final (já ficou para trás)
    const entrou = new Set<HTMLElement>()
    const entraGrupo = (g: HTMLElement, seco: boolean) => {
      if (entrou.has(g)) return
      entrou.add(g)
      // numa microtarefa: o gatilho pode disparar dentro do callback do matchMedia (gatilho já passado ao ser criado),
      // e um ctx.add dentro de outro contexto empurra ctx para dentro dele; como o matchMedia vive em ctx, os dois se
      // conteriam (recursão infinita no revert da troca de tamanho)
      queueMicrotask(() => {
        if (!vivo) return
        ctx.add(() => {
          // cada peça divide o texto no seu próprio momento do escalonamento (não todas no quadro do marco)
          g.querySelectorAll<HTMLElement>('[data-entrada]').forEach((p, i) => {
            if (seco || !ehEntrada(p.dataset.entrada)) return mostraSeco(p)
            agendaEntrada(p, p.dataset.entrada, ATRASO + i * ESCALONA, ctx, agenda)
          })
        })
      })
    }
    const todosSecos = () => grupos.forEach((g) => entraGrupo(g, true))

    /** computador: a faixa anda presa à rolagem e a linha se desenha junto */
    const trilho = () => {
      let am: Amostras = []
      let L = 0
      let lens: number[] = []
      const mede = () => {
        const W = lista.scrollWidth
        const H = svg.clientHeight || 48
        const xs = marcos.map(centroX)
        if (!xs.length) return
        const passo = xs.length > 1 ? xs[1] - xs[0] : W / 4
        const pontos = [Math.max(0, xs[0] - passo * 0.45), ...xs, W]
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
        const d = ondaPelosPontos(pontos, H / 2, H * ONDA)
        trilha.setAttribute('d', d)
        traco.setAttribute('d', d)
        L = traco.getTotalLength()
        // o x de cada cúbica anda linear com o parâmetro: x cresce ao longo do caminho, a tabela é monotônica
        am = []
        for (let k = 0; k <= 96; k++) {
          const len = (k / 96) * L
          am.push({ x: traco.getPointAtLength(len).x, len })
        }
        lens = xs.map((x) => comprimentoEm(am, x))
        traco.style.strokeDasharray = `${L} ${L + 1}`
      }
      // a lista começa depois da abertura: a ponta (em x da faixa) passa para x da lista
      const desenha = (p: number) => {
        const anda = faixa.scrollWidth - tela.clientWidth
        const ponta = pontaDaLinha(p, anda, tela.clientWidth) - lista.offsetLeft
        const feito = comprimentoEm(am, ponta)
        traco.style.strokeDashoffset = String(L - feito)
        lens.forEach((len, i) => acende(i, feito >= len - 0.5))
      }
      mede()
      ScrollTrigger.addEventListener('refreshInit', mede)

      const anda = gsap.to(faixa, {
        x: () => -(faixa.scrollWidth - tela.clientWidth),
        // containerAnimation pede curva linear; a rolagem suave (Lenis) já amacia
        ease: 'none',
        scrollTrigger: {
          trigger: area,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (st) => desenha(st.progress),
          onRefresh: (st) => desenha(st.progress),
          // passou da cena inteira (rolagem rápida, âncora abaixo): o que não entrou aparece seco
          onLeave: todosSecos,
        },
      })
      desenha(anda.scrollTrigger?.progress ?? 0)

      for (const g of grupos) {
        const abertura = g.dataset.grupo === 'abertura'
        const st = ScrollTrigger.create(
          abertura
            ? { trigger: area, start: 'top 60%', once: true, onEnter: () => entraGrupo(g, false) }
            : { trigger: g, containerAnimation: anda, start: MARCO_TRILHO, once: true, onEnter: () => entraGrupo(g, false) },
        )
        if (abertura && !entrou.has(g) && jaPassou(st)) entraGrupo(g, false)
      }
      if (anda.scrollTrigger && anda.scrollTrigger.progress >= 1) todosSecos()

      return () => {
        ScrollTrigger.removeEventListener('refreshInit', mede)
        limpaLinha()
      }
    }

    /** celular: a pilha não prende; cada etapa entra no marco e a linha vertical desce até a etapa seguinte */
    const pilha = () => {
      let medida = linhaVertical()
      let alvo = 0
      traco.style.strokeDashoffset = String(medida.L)
      const desce = (ate: number) => {
        alvo = Math.max(alvo, ate)
        gsap.to(traco, { strokeDashoffset: medida.L - alvo, duration: DUR.longa, ease: CURVAS.out, overwrite: true })
      }
      const remede = () => {
        medida = linhaVertical()
        gsap.killTweensOf(traco)
        alvo = Math.min(alvo, medida.L)
        traco.style.strokeDashoffset = String(medida.L - alvo)
      }
      ScrollTrigger.addEventListener('refresh', remede)
      const etapasG = grupos.filter((g) => g.dataset.grupo === 'etapa')
      for (const g of grupos) {
        const i = etapasG.indexOf(g)
        const chega = () => {
          entraGrupo(g, false)
          if (i < 0) return
          acende(i, true)
          desce(i + 1 < medida.lens.length ? medida.lens[i + 1] : medida.L)
        }
        const st = ScrollTrigger.create({ trigger: g, start: MARCO, once: true, onEnter: chega })
        if (jaPassou(st)) chega()
      }
      return () => {
        ScrollTrigger.removeEventListener('refresh', remede)
        gsap.killTweensOf(traco)
        limpaLinha()
      }
    }

    fontesProntas().then(() => {
      if (!vivo) return
      ctx.add(() => {
        mm.add({ desk: `(min-width: ${QUEBRA}px)`, cel: `(max-width: ${QUEBRA - 0.02}px)` }, (c) =>
          c.conditions?.desk ? trilho() : pilha(),
        )
      })
    })

    return () => {
      vivo = false
      // esperas canceladas; matar uma linha no meio dispara o onInterrupt de entra(), que reverte a divisão do texto
      encerraAgenda(agenda)
      mm.revert()
      ctx.revert()
      limpaLinha()
    }
  }, [])

  return (
    <section
      id="processo"
      ref={raiz}
      className={s.cena}
      aria-labelledby="processo-titulo"
      data-cena="processo"
      style={{ '--n': etapas.length } as CSSProperties}
    >
      <div className={s.area} data-area>
        <div className={s.tela} data-tela>
          <div className={s.faixa} data-faixa>
            <div className={s.abertura} data-grupo="abertura">
              <p className={s.selo} data-entrada="bloco">
                Processo
              </p>
              <h2 id="processo-titulo" className={s.titulo} data-entrada="h">
                Do briefing <em>à obra</em>
              </h2>
              <p className={s.lede} data-entrada="p">
                {intro}
              </p>
            </div>

            {/* a caixa posiciona a linha e as etapas (o <ol> não é posicionado: os offsets das etapas são da caixa) */}
            <div className={s.etapas} data-etapas>
              <svg className={s.linha} aria-hidden="true" focusable="false" data-linha>
                <path className={s.trilha} data-trilha />
                <path className={s.traco} data-traco />
              </svg>
              <ol className={s.lista}>
                {etapas.map((e, i) => (
                  <li key={e.titulo} className={s.etapa} data-grupo="etapa" data-foto={e.foto ? '' : undefined}>
                    <span className={s.marco} aria-hidden="true" data-marco>
                      <span className={s.ponto} />
                    </span>
                    <div className={s.texto}>
                      <p className={s.num} data-entrada="bloco" aria-hidden="true">
                        Etapa {dois(i + 1)}
                      </p>
                      <h3 className={s.etapaTitulo} data-entrada="h">
                        {e.titulo}
                      </h3>
                      <p className={s.descricao} data-entrada="p">
                        {e.descricao}
                      </p>
                    </div>
                    {e.foto && (
                      <figure className={s.foto} data-entrada="foto">
                        <Image
                          src={e.foto.src}
                          width={e.foto.width}
                          height={e.foto.height}
                          placeholder="blur"
                          blurDataURL={e.foto.blurDataURL}
                          alt={e.foto.alt}
                          sizes={TAMANHOS}
                        />
                      </figure>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
