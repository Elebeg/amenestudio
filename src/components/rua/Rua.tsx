'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLenis } from '@/components/providers/SmoothScroll'
import { criaMotor, type LenisMin, type Motor, type MotorVisivel } from './motor'
import type { GeralRua, ItemRua, ProjetoRua } from './itens'
import { criaExplorador, type Explorador, type ExploradorVisivel } from './transicoes'
import { entradasDaRua, proximaEntrada } from './passeio'
import { Galeria } from './Galeria'
import type { FilmeApi } from '@/components/project/FilmeProjeto'
import s from './rua.module.css'

type Props = {
  itens: ItemRua[]
  geral: GeralRua
  /** entrar no projeto (pelo slug); sempre sai também o evento DOM `rua:entrar` na seção */
  onEntrar?: (slug: string) => void
}

const andar = (p: ProjetoRua) => `${p.andar}º andar`

/**
 * 01 · A rua. A primeira dobra: a rua de prédios na hora azul, presa na tela enquanto a rolagem anda de prédio em
 * prédio (só os que têm projeto). O motor (motor.ts) cuida do palco; aqui ficam a marcação, o texto e a régua.
 */
export function Rua({ itens, geral, onEntrar }: Props) {
  const N = itens.length
  // os projetos da rua (um por andar com projeto), na ordem do passeio
  const entradas = entradasDaRua(itens)
  const projetos = entradas.map((e) => itens[e.predio].projetos.find((p) => p.andar === e.andar)!)
  // a vista geral cobre a tela: em tela mais larga que ela, a largura da tela; senão, a altura vezes a proporção
  const proporcao = geral.width / geral.height
  const tamanhos = `(min-aspect-ratio: ${geral.width}/${geral.height}) 100vw, ${Math.ceil(proporcao * 100)}vh`
  const raiz = useRef<HTMLElement>(null)
  const palco = useRef<HTMLDivElement>(null)
  const geralImg = useRef<HTMLImageElement>(null)
  const frentes = useRef<HTMLDivElement>(null)
  const pintura = useRef<HTMLCanvasElement>(null)
  const convite = useRef<HTMLCanvasElement>(null)
  const luz = useRef<HTMLCanvasElement>(null)
  const contorno = useRef<SVGPathElement>(null)
  const fio = useRef<SVGGElement>(null)
  const fioLinha = useRef<SVGPathElement>(null)
  const fioPonto = useRef<SVGCircleElement>(null)
  const alvos = useRef<(HTMLButtonElement | null)[]>([])
  const cards = useRef<(HTMLDivElement | null)[]>([])
  const texto = useRef<HTMLDivElement>(null)
  const dica = useRef<HTMLParagraphElement>(null)
  const motor = useRef<Motor | null>(null)
  const explorador = useRef<Explorador | null>(null)
  const camGaleria = useRef<HTMLDivElement>(null)
  const filme = useRef<FilmeApi | null>(null)
  const [exp, setExp] = useState<ExploradorVisivel>({ estado: 'rua', ocupado: false, projeto: null })
  // as fotos do filme só entram no DOM quando a rua para num prédio com projeto (a home não baixa as fotos à toa)
  const [carregar, setCarregar] = useState(false)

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
    // os projetos vêm dos mesmos `itens` que o motor recebe
    const lista = entradasDaRua(itens)
    const projetoDaRua = (k: number) => itens[lista[k].predio].projetos.find((p) => p.andar === lista[k].andar)!
    const m = criaMotor(
      {
        raiz: raiz.current!,
        palco: palco.current!,
        geral: geralImg.current!,
        frentes: frentes.current!,
        pintura: pintura.current!,
        convite: convite.current!,
        luz: luz.current!,
        contorno: contorno.current!,
        fio: fio.current!,
        fioLinha: fioLinha.current!,
        fioPonto: fioPonto.current!,
        alvos: alvos.current.filter((a): a is HTMLButtonElement => !!a),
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
          // o prédio parou na tela: as imagens de perto dos projetos dele já podem vir
          if (v.foco !== null && !v.animando) {
            explorador.current?.prepara(v.foco)
            // as fotos do filme só começam a vir num prédio que tem andar com projeto
            if (itens[v.foco]?.projetos.length) setCarregar(true)
          }
        },
        aoEntrar: (k) => {
          setCarregar(true)
          const slug = projetoDaRua(k).slug
          raiz.current?.dispatchEvent(new CustomEvent('rua:entrar', { detail: { projeto: slug }, bubbles: true }))
          entrarRef.current?.(slug)
          explorador.current?.entrar(k)
        },
      },
    )
    motor.current = m
    const ex = criaExplorador({ raiz: raiz.current!, galeria: camGaleria.current!, filme: () => filme.current }, { motor: m, itens, reduzido, aoMudar: setExp })
    explorador.current = ex
    return () => {
      ex.destroi()
      m.destroi()
      explorador.current = null
      motor.current = null
    }
  }, [itens, geral])

  // "Ver na rua" (ambientes da página): `rua:ir` com { projeto (slug), entrar? } sobe até o prédio do projeto e, com
  // `entrar`, abre o explorador nele
  useEffect(() => {
    const lista = entradasDaRua(itens)
    const ir = (e: Event) => {
      const d = (e as CustomEvent<{ projeto?: string; entrar?: boolean }>).detail
      const k = lista.findIndex((x) => itens[x.predio].projetos.some((p) => p.andar === x.andar && p.slug === d?.projeto))
      const m = motor.current
      if (k < 0 || !m) return
      const i = lista[k].predio
      // explorador aberto (ou no meio de uma transição): volta à rua já, sem animação, e então viaja
      const ex = explorador.current
      if (ex && (ex.estado.estado !== 'rua' || ex.estado.ocupado || m.aberto)) ex.fechaJa()
      const foi = m.levaPara(i, () => {
        if (d?.entrar) motor.current?.entrar(k)
        else {
          const el = alvos.current[k]
          const est = explorador.current?.estado
          // o explorador acabou de fechar (fechaJa): o alvo deixa de ser inerte já, sem esperar o render do React
          // (que confirma o mesmo valor); senão o foco não pega e cai no body
          if (!est || (est.estado === 'rua' && !est.ocupado)) el?.removeAttribute('inert')
          el?.focus({ preventScroll: true })
        }
      })
      // atendido: quem disparou não segue a âncora de reserva
      if (foi) e.preventDefault()
    }
    addEventListener('rua:ir', ir)
    return () => removeEventListener('rua:ir', ir)
  }, [itens])

  const foco = vis.foco
  const aberto = exp.estado !== 'rua' || exp.ocupado
  const kAberto = exp.projeto ?? (projetos.length ? 0 : null)
  const pjAberto = kAberto === null ? null : projetos[kAberto]
  const temProximo = kAberto !== null && proximaEntrada(entradas, kAberto) !== null
  const emFoco = foco === null ? null : itens[foco]
  const anterior = () => motor.current?.despacha({ tipo: 'anterior' })
  const proximo = () => motor.current?.despacha({ tipo: 'proximo' })
  const semAnterior = foco === null
  const noUltimo = foco === N - 1
  const anuncio =
    vis.animando || foco === null
      ? vis.animando
        ? ''
        : 'Vista geral da rua'
      : `${emFoco!.rotulo}: ${emFoco!.projetos.map((p) => `${p.nome}, ${andar(p)}`).join('; ')}`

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
    >
      <div ref={palco} className={s.palco}>
        <picture>
          <source type="image/avif" srcSet={`${geral.src1280} 1280w, ${geral.src} 2560w`} sizes={tamanhos} />
          <source type="image/webp" srcSet={`${geral.src1280Webp} 1280w, ${geral.srcWebp} 2560w`} sizes={tamanhos} />
          {/* <picture> AVIF/WebP à mão: o canvas da caminhada pinta esta mesma imagem */}
          <img
            ref={geralImg}
            className={s.geral}
            data-rua-geral
            src={geral.src1280Webp}
            width={geral.width}
            height={geral.height}
            alt="Uma rua na hora azul com cinco prédios residenciais lado a lado, de 15, 10, 22, 15 e 9 andares, com as janelas apagadas"
            fetchPriority="high"
            draggable={false}
          />
        </picture>
        <div ref={frentes} className={s.frentes} />
        <canvas ref={pintura} className={s.pintura} aria-hidden="true" />
        <canvas ref={convite} className={s.luz} aria-hidden="true" data-convite />
        <canvas ref={luz} className={s.luz} aria-hidden="true" data-luz />
        <div className={s.veu} aria-hidden="true" />
        <svg className={s.desenho} aria-hidden="true">
          <path ref={contorno} className={s.contorno} d="" />
          <g ref={fio} className={s.fio}>
            <path ref={fioLinha} className={s.fioLinha} d="" />
            <circle ref={fioPonto} className={s.fioPonto} r="2.5" />
          </g>
        </svg>

        {/* o alvo do teclado de cada andar com projeto: um botão sobre o andar (o motor o posiciona e o mostra) */}
        {projetos.map((p, k) => (
          <button
            key={p.slug}
            ref={(el) => {
              alvos.current[k] = el
            }}
            type="button"
            className={s.alvo}
            data-rua-alvo={p.slug}
            inert={aberto}
            hidden
            aria-label={`${p.nome}, ${andar(p)}: entrar no projeto`}
          />
        ))}

        {projetos.map((p, k) => (
          <div
            key={p.slug}
            ref={(el) => {
              cards.current[k] = el
            }}
            className={s.card}
            inert={aberto}
            data-rua-ui
            data-card={p.slug}
            data-andar={p.andar}
          >
            <p className={s.cardTopo}>
              <span className={s.cardNum}>{andar(p)}</span>
              <span>{p.tipo}</span>
            </p>
            <p className={s.cardNome}>{p.nome}</p>
            {p.detalhes.length > 0 && <p className={s.cardDetalhes}>{p.detalhes.join(' · ')}</p>}
            <button type="button" className={`${s.entrar} botao-fio`} data-entrar onClick={() => motor.current?.entrar(k)}>
              Entrar no projeto
            </button>
          </div>
        ))}

        <div ref={texto} className={s.texto}>
          <p className={s.sobre}>Amene · Arquitetura e interiores</p>
          <h1 id="rua-titulo" className={s.titulo}>
            <span className="sr-only">Amene, arquitetura e interiores: </span>
            Uma rua, <em>um projeto</em> em cada andar.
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
            aria-label={foco === 0 ? 'Anterior: voltar à vista geral' : 'Prédio anterior'}
          >
            Anterior
          </button>
          {/* com um prédio só no passeio, as marcas não dizem nada: ficam só "Anterior" e "Próximo" */}
          {N > 1 && (
            <ol className={s.marcas}>
              {itens.map((it, i) => (
                <li key={it.id}>
                  <button
                    type="button"
                    className={s.marca}
                    data-realce={vis.realce === i ? '' : undefined}
                    aria-current={foco === i ? 'step' : undefined}
                    aria-label={`${it.rotulo}: ${it.projetos.map((p) => p.nome).join(', ')}`}
                    onClick={() => motor.current?.despacha({ tipo: 'ir', indice: i })}
                  >
                    <span className={s.marcaNum}>{String(it.ordem).padStart(2, '0')}</span>
                    <span className={s.marcaRotulo}>{it.rotulo}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <button
            type="button"
            className={s.seta}
            onClick={proximo}
            aria-label={noUltimo ? 'Próximo: seguir para a página' : 'Próximo prédio'}
          >
            Próximo
          </button>
        </nav>

        <Galeria
          projeto={pjAberto}
          numero={pjAberto ? andar(pjAberto) : ''}
          temProximo={temProximo}
          ativo={exp.estado === 'galeria' && !exp.ocupado}
          carregar={carregar || aberto}
          camadaRef={camGaleria}
          filmeRef={filme}
          onProximo={() => explorador.current?.proximo()}
          onRua={() => explorador.current?.voltar()}
        />
      </div>

      <div className="sr-only">
        <h2>Projetos da rua</h2>
        <ul>
          {projetos.map((p, k) => (
            <li key={p.slug}>
              {p.nome}, {andar(p)} do {itens[entradas[k].predio].rotulo}: {[p.tipo, ...p.detalhes].join(', ')}
            </li>
          ))}
        </ul>
        <p aria-live="polite">{anuncio}</p>
      </div>
    </section>
  )
}
