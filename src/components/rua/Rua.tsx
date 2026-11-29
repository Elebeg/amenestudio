'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLenis } from '@/components/providers/SmoothScroll'
import { criaMotor, type LenisMin, type Motor, type MotorVisivel } from './motor'
import type { GeralRua, ItemRua } from './itens'
import { serifRua, sansRua } from './fontes'
import s from './rua.module.css'

// a vista geral cobre a tela (2:1): em tela mais larga que 2:1 ela tem a largura da tela, senão o dobro da altura
const TAMANHOS = '(min-aspect-ratio: 2/1) 100vw, 200vh'

type Props = {
  itens: ItemRua[]
  geral: GeralRua
  /** entrar no projeto (a R3 abre o explorador); sempre sai também o evento DOM `rua:entrar` na seção */
  onEntrar?: (construcaoId: string) => void
}

/**
 * 01 · A rua. A primeira dobra: a rua na hora azul, presa na tela enquanto a rolagem anda de construção em
 * construção. O motor (motor.ts) cuida do palco; aqui ficam a marcação, o texto e a régua.
 */
export function Rua({ itens, geral, onEntrar }: Props) {
  const N = itens.length
  const raiz = useRef<HTMLElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const geralImg = useRef<HTMLImageElement>(null)
  const frentes = useRef<HTMLDivElement>(null)
  const pintura = useRef<HTMLCanvasElement>(null)
  const luz = useRef<HTMLCanvasElement>(null)
  const contorno = useRef<SVGPathElement>(null)
  const fio = useRef<SVGGElement>(null)
  const fioLinha = useRef<SVGPathElement>(null)
  const fioPonto = useRef<SVGCircleElement>(null)
  const alvo = useRef<HTMLButtonElement>(null)
  const cards = useRef<(HTMLDivElement | null)[]>([])
  const texto = useRef<HTMLDivElement>(null)
  const dica = useRef<HTMLParagraphElement>(null)
  const motor = useRef<Motor | null>(null)

  const lenis = useLenis()
  const lenisRef = useRef<LenisMin | undefined>(undefined)
  const entrarRef = useRef(onEntrar)
  useEffect(() => {
    lenisRef.current = lenis as unknown as LenisMin | undefined
    entrarRef.current = onEntrar
  })

  const [vis, setVis] = useState<MotorVisivel>({ foco: null, animando: false, realce: null })

  useEffect(() => {
    const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches
    const m = criaMotor(
      {
        raiz: raiz.current!,
        palco: palco.current!,
        geral: geralImg.current!,
        frentes: frentes.current!,
        pintura: pintura.current!,
        luz: luz.current!,
        contorno: contorno.current!,
        fio: fio.current!,
        fioLinha: fioLinha.current!,
        fioPonto: fioPonto.current!,
        alvo: alvo.current!,
        cards: cards.current.filter((c): c is HTMLDivElement => !!c),
        textos: [texto.current!, dica.current!],
      },
      {
        itens,
        geral,
        reduzido,
        lenis: () => lenisRef.current,
        aoMudar: setVis,
        aoEntrar: (i) => {
          const id = itens[i].id
          raiz.current?.dispatchEvent(new CustomEvent('rua:entrar', { detail: { construcaoId: id }, bubbles: true }))
          entrarRef.current?.(id)
        },
      },
    )
    motor.current = m
    return () => {
      m.destroi()
      motor.current = null
    }
  }, [itens, geral])

  const foco = vis.foco
  const emFoco = foco === null ? null : itens[foco]
  const anterior = () => motor.current?.despacha({ tipo: 'anterior' })
  const proximo = () => motor.current?.despacha({ tipo: 'proximo' })
  const semAnterior = foco === null
  const semProximo = foco === N - 1
  const anuncio =
    vis.animando || foco === null
      ? vis.animando
        ? ''
        : 'Vista geral da rua'
      : `Construção ${foco + 1} de ${N}: ${itens[foco].rotulo}${itens[foco].entravel ? '' : ', em breve'}`

  return (
    <section
      id="casa"
      ref={raiz}
      className={`${s.rua} ${serifRua.variable} ${sansRua.variable}`}
      style={{ '--passos': N } as CSSProperties}
      aria-labelledby="rua-titulo"
      data-rua
      data-foco={foco ?? 'geral'}
      data-animando={vis.animando ? 'true' : 'false'}
    >
      <div ref={palco} className={s.palco}>
        <picture>
          <source type="image/avif" srcSet={`${geral.src1280} 1280w, ${geral.src} 2560w`} sizes={TAMANHOS} />
          <source type="image/webp" srcSet={`${geral.src1280Webp} 1280w, ${geral.srcWebp} 2560w`} sizes={TAMANHOS} />
          {/* <picture> AVIF/WebP à mão: o canvas da caminhada pinta esta mesma imagem */}
          <img
            ref={geralImg}
            className={s.geral}
            src={geral.src1280Webp}
            width={geral.width}
            height={geral.height}
            alt="Uma rua na hora azul com cinco construções lado a lado: um prédio residencial, uma casa térrea, um sobrado, um estúdio comercial e uma casa com pergolado"
            fetchPriority="high"
            draggable={false}
          />
        </picture>
        <div ref={frentes} className={s.frentes} />
        <canvas ref={pintura} className={s.pintura} aria-hidden="true" />
        <canvas ref={luz} className={s.luz} aria-hidden="true" />
        <div className={s.veu} aria-hidden="true" />
        <svg className={s.desenho} aria-hidden="true">
          <path ref={contorno} className={s.contorno} d="" />
          <g ref={fio} className={s.fio}>
            <path ref={fioLinha} className={s.fioLinha} d="" />
            <circle ref={fioPonto} className={s.fioPonto} r="2.5" />
          </g>
        </svg>

        <button
          ref={alvo}
          type="button"
          className={s.alvo}
          hidden
          aria-label={
            emFoco
              ? emFoco.entravel
                ? `${emFoco.rotulo}: entrar no projeto`
                : `${emFoco.rotulo}: em breve`
              : 'Construção em foco'
          }
          aria-disabled={emFoco ? !emFoco.entravel : true}
        />

        {itens.map((it, i) => (
          <div
            key={it.id}
            ref={(el) => {
              cards.current[i] = el
            }}
            className={s.card}
            data-rua-ui
            data-card={it.id}
            data-em-breve={it.entravel ? undefined : ''}
          >
            <p className={s.cardTopo}>
              <span className={s.cardNum}>{it.numero}</span>
              <span>{it.card.tipo}</span>
            </p>
            <p className={s.cardNome}>{it.card.nome}</p>
            {it.card.detalhes.length > 0 && <p className={s.cardDetalhes}>{it.card.detalhes.join(' · ')}</p>}
            {it.entravel && (
              <button type="button" className={s.entrar} onClick={() => motor.current?.entrar(i)}>
                Entrar no projeto <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        ))}

        <div ref={texto} className={s.texto}>
          <p className={s.sobre}>Amene · Arquitetura e interiores</p>
          <h1 id="rua-titulo" className={s.titulo}>
            <span className="sr-only">Amene, arquitetura e interiores: </span>
            Uma rua, <em>um projeto</em> em cada casa.
          </h1>
        </div>
        <p ref={dica} className={s.dica}>
          <i aria-hidden="true" />
          Role para caminhar
        </p>

        <nav className={s.regua} aria-label="Caminhar pela rua" data-rua-ui>
          <button
            type="button"
            className={s.seta}
            onClick={anterior}
            aria-disabled={semAnterior}
            aria-label={foco === 0 ? 'Voltar à vista geral' : 'Construção anterior'}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <ol className={s.marcas}>
            {itens.map((it, i) => (
              <li key={it.id}>
                <button
                  type="button"
                  className={s.marca}
                  data-realce={vis.realce === i ? '' : undefined}
                  aria-current={foco === i ? 'step' : undefined}
                  aria-label={`${it.numero}, ${it.rotulo}${it.entravel ? '' : ', em breve'}`}
                  onClick={() => motor.current?.despacha({ tipo: 'ir', indice: i })}
                >
                  <span className={s.marcaNum}>{it.numero}</span>
                  <span className={s.marcaRotulo}>{it.rotulo}</span>
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className={s.seta} onClick={proximo} aria-disabled={semProximo} aria-label="Próxima construção">
            <span aria-hidden="true">›</span>
          </button>
        </nav>
      </div>

      <div className="sr-only">
        <h2>Construções da rua</h2>
        <ul>
          {itens.map((it) => (
            <li key={it.id}>
              {it.numero}. {it.rotulo}: {it.entravel ? [it.card.tipo, ...it.card.detalhes].join(', ') : 'em breve'}
            </li>
          ))}
        </ul>
        <p aria-live="polite">{anuncio}</p>
      </div>
    </section>
  )
}
