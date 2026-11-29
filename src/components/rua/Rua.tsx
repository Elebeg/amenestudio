'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLenis } from '@/components/providers/SmoothScroll'
import { detectTierInBrowser } from '@/lib/quality'
import type { PoseApi } from '@/three/camera/PoseRig'
import { poseCorte, type Pose } from '@/three/camera/cameraMath'
import corteFixo from '@/content/rua/maquete-corte.json'
import { criaMotor, type LenisMin, type Motor, type MotorVisivel } from './motor'
import type { GeralRua, ItemRua } from './itens'
import { criaExplorador, criaPonte, type CorteFixo, type Explorador, type ExploradorVisivel, type Ponte } from './transicoes'
import { Projeto } from './Projeto'
import { Galeria } from './Galeria'
import s from './rua.module.css'

const CORTE = corteFixo as CorteFixo

// O chunk da maquete (three, R3F, pós) fica fora da carga inicial. Ele é pedido quando a pessoa fica parada numa
// construção com projeto (PRECARGA_MS, no tempo livre e com a rua parada: a avaliação do módulo é uma tarefa longa e
// não pode cair no meio de uma caminhada), ou já ao apontar/focar "Entrar no projeto".
const PRECARGA_MS = 1200
let maquetePedida = false
/**
 * `parada()`: true = pode ir agora; false = espere (a rua anda); null = desista (a rua saiu: desmontada). O `sinal`
 * do efeito cancela o tempo livre e o reagendamento pendentes na desmontagem.
 */
function precarregaMaquete(pode3d: () => boolean, parada: () => boolean | null, sinal: AbortSignal) {
  if (maquetePedida || sinal.aborted) return
  let idle = 0
  let espera = 0
  const cancela = () => {
    if (idle && 'cancelIdleCallback' in window) cancelIdleCallback(idle)
    window.clearTimeout(espera)
  }
  // um ouvinte por chamada, que sai quando ela termina: cada nova tentativa traz o seu
  sinal.addEventListener('abort', cancela, { once: true })
  const solta = () => sinal.removeEventListener('abort', cancela)
  const vai = () => {
    if (maquetePedida || sinal.aborted) return solta()
    const p = parada()
    if (p === null) return solta()
    if (!p) {
      espera = window.setTimeout(() => {
        solta()
        precarregaMaquete(pode3d, parada, sinal)
      }, 400)
      return
    }
    solta()
    maquetePedida = true
    if (pode3d()) void import('@/three/camera/MaqueteScene').catch(() => (maquetePedida = false))
  }
  if ('requestIdleCallback' in window) idle = requestIdleCallback(vai, { timeout: 2500 })
  else espera = globalThis.setTimeout(vai, 200) as unknown as number
}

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
  const explorador = useRef<Explorador | null>(null)
  const ponte = useRef<Ponte | null>(null)
  const camProjeto = useRef<HTMLDivElement>(null)
  const camGaleria = useRef<HTMLDivElement>(null)
  const apiMaquete = useRef<PoseApi | null>(null)
  const [exp, setExp] = useState<ExploradorVisivel>({ estado: 'rua', ocupado: false, indice: null, comodo: null, foto: 0, modo: 'imagem' })
  const [com3d, setCom3d] = useState<{ inicial: Pose; quality: 'high' | 'low' } | null>(null)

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
    // a maquete 3D: WebGL utilizável (tier ≠ none) e sem movimento reduzido; senão a imagem fixa do corte. A sonda
    // (um contexto WebGL) roda só na primeira pergunta da ponte, quando a rua para no Pedra: fora da carga
    const pt = criaPonte(
      () => !reduzido && detectTierInBrowser() !== 'none',
      () => {
        const tier = detectTierInBrowser()
        const quality = matchMedia('(pointer: coarse)').matches || tier === 'low' ? 'low' : 'high'
        const vp = { w: palco.current!.clientWidth, h: palco.current!.clientHeight }
        setCom3d({ inicial: poseCorte({ x: 0, y: 0, w: vp.w, h: vp.h }, vp), quality })
      },
    )
    ponte.current = pt
    const pode3d = () => !!ponte.current?.pode3d
    const fim = new AbortController()
    const parada = () => {
      const r = raiz.current
      if (!r || fim.signal.aborted) return null
      return r.dataset.animando !== 'true' && r.dataset.exploradorOcupado !== 'true'
    }
    let demora = 0
    // apontar ou focar "Entrar no projeto": o pedido sai na hora (no tempo livre seguinte)
    const naIntencao = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('[data-entrar]')) precarregaMaquete(pode3d, () => (raiz.current ? true : null), fim.signal)
    }
    raiz.current!.addEventListener('pointerover', naIntencao)
    raiz.current!.addEventListener('focusin', naIntencao)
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
        aoMudar: (v) => {
          setVis(v)
          // a construção com projeto parou na tela: a imagem de perto já pode vir
          window.clearTimeout(demora)
          if (v.foco !== null && !v.animando && itens[v.foco].entravel) {
            explorador.current?.prepara(v.foco)
            demora = window.setTimeout(() => precarregaMaquete(pode3d, parada, fim.signal), PRECARGA_MS)
          }
        },
        aoEntrar: (i) => {
          const id = itens[i].id
          raiz.current?.dispatchEvent(new CustomEvent('rua:entrar', { detail: { construcaoId: id }, bubbles: true }))
          entrarRef.current?.(id)
          explorador.current?.entrar(i)
        },
      },
    )
    motor.current = m
    const ex = criaExplorador(
      { raiz: raiz.current!, palco: palco.current!, projeto: camProjeto.current!, galeria: camGaleria.current! },
      { motor: m, itens, corte: CORTE, ponte: pt, reduzido, aoMudar: setExp },
    )
    explorador.current = ex
    const el = raiz.current!
    return () => {
      window.clearTimeout(demora)
      fim.abort()
      el.removeEventListener('pointerover', naIntencao)
      el.removeEventListener('focusin', naIntencao)
      ex.destroi()
      m.destroi()
      explorador.current = null
      motor.current = null
      ponte.current = null
    }
  }, [itens, geral])

  // "Ver na rua" (lista de projetos da página): `rua:ir` com { construcaoId, entrar? } sobe até a construção e,
  // se ela tiver projeto e `entrar` vier, abre o explorador nela
  useEffect(() => {
    const ir = (e: Event) => {
      const d = (e as CustomEvent<{ construcaoId?: string; entrar?: boolean }>).detail
      const i = itens.findIndex((it) => it.id === d?.construcaoId)
      const m = motor.current
      if (i < 0 || !m) return
      // explorador aberto (ou no meio de uma transição): volta à rua já, sem animação, e então viaja
      const ex = explorador.current
      if (ex && (ex.estado.estado !== 'rua' || ex.estado.ocupado || m.aberto)) ex.fechaJa()
      const entrar = !!d?.entrar && itens[i].entravel
      const foi = m.levaPara(i, () => {
        if (entrar) motor.current?.entrar(i)
        else alvo.current?.focus({ preventScroll: true })
      })
      // atendido: quem disparou não segue a âncora de reserva
      if (foi) e.preventDefault()
    }
    addEventListener('rua:ir', ir)
    return () => removeEventListener('rua:ir', ir)
  }, [itens])

  const foco = vis.foco
  const aberto = exp.estado !== 'rua' || exp.ocupado
  const itemAberto = exp.indice === null ? (itens.find((it) => it.entravel) ?? null) : itens[exp.indice]
  const numAberto = itemAberto ? itemAberto.numero : ''
  const idxAberto = itemAberto ? itens.indexOf(itemAberto) : -1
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
      className={s.rua}
      style={{ '--passos': N } as CSSProperties}
      aria-labelledby="rua-titulo"
      data-rua
      data-foco={foco ?? 'geral'}
      data-animando={vis.animando ? 'true' : 'false'}
      data-explorador={exp.estado}
      data-explorador-ocupado={exp.ocupado ? 'true' : 'false'}
      data-maquete={exp.modo}
    >
      <div ref={palco} className={s.palco}>
        <picture>
          <source type="image/avif" srcSet={`${geral.src1280} 1280w, ${geral.src} 2560w`} sizes={TAMANHOS} />
          <source type="image/webp" srcSet={`${geral.src1280Webp} 1280w, ${geral.srcWebp} 2560w`} sizes={TAMANHOS} />
          {/* <picture> AVIF/WebP à mão: o canvas da caminhada pinta esta mesma imagem */}
          <img
            ref={geralImg}
            className={s.geral}
            data-rua-geral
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
          data-rua-alvo
          inert={aberto}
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
            inert={aberto}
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
              <button type="button" className={s.entrar} data-entrar onClick={() => motor.current?.entrar(i)}>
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

        <nav className={s.regua} aria-label="Caminhar pela rua" data-rua-ui data-rua-regua inert={aberto}>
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

        <Projeto
          item={itemAberto}
          numero={numAberto}
          temProximo={idxAberto >= 0 && idxAberto < N - 1}
          ativo={exp.estado === 'projeto' && !exp.ocupado}
          corte={CORTE}
          com3d={!!com3d}
          quality={com3d?.quality ?? 'high'}
          inicial={com3d?.inicial ?? null}
          apiRef={apiMaquete}
          camadaRef={camProjeto}
          onPronta={() => apiMaquete.current && ponte.current?.pronta(apiMaquete.current)}
          onFalha={() => ponte.current?.falha()}
          onFotos={(c) => explorador.current?.fotos(c)}
          onProximo={() => explorador.current?.proximo()}
          onRua={() => explorador.current?.voltar()}
        />
        <Galeria
          item={itemAberto}
          ativo={exp.estado === 'galeria' && !exp.ocupado}
          comodo={exp.comodo}
          foto={exp.foto}
          camadaRef={camGaleria}
          onComodo={(c) => explorador.current?.trocaComodo(c)}
          onPasso={(d) => explorador.current?.passo(d)}
          onVoltar={() => explorador.current?.voltar()}
        />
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
