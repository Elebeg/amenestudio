'use client'

import Image from 'next/image'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { gsap } from 'gsap'
import type { RoomId } from '@/content/projetos'
import type { ProjetoRua } from '@/components/rua/itens'
import {
  alturaDoFilme,
  alvoParaFoto,
  deslocamentos,
  fimDaFaixa,
  fotoNaPosicao,
  larguras,
  limita,
  type FotoFilme,
} from './filme'
import f from './filme.module.css'

/**
 * O que o explorador (rua/transicoes.ts) usa do filme: pôr a faixa na primeira foto de um cômodo sem animação (a
 * entrada dissolve nela já no lugar), achar a foto mais central (a volta sai dela) e andar uma foto pelas setas.
 */
export type FilmeApi = {
  /** resolve quando a faixa já foi medida e as fotos estão no DOM (false se não ficou pronta a tempo) */
  pronto(): Promise<boolean>
  /** a faixa parada na primeira foto do cômodo c (sem animação); devolve a <figure> dela */
  poeNoComodo(c: RoomId): HTMLElement | null
  /** a <figure> mais perto do centro da tela (no celular, a que está na leitura) */
  fotoCentral(): HTMLElement | null
  /** tudo o que entra e sai em volta da foto dada: as outras fotos, a lâmina do texto e a linha de baixo */
  resto(el: HTMLElement | null): HTMLElement[]
  /** uma foto para a direita (1) ou para a esquerda (-1) */
  passo(d: 1 | -1): void
  /** para a inércia (as transições começam com a faixa quieta) */
  para(): void
}

type Props = {
  projeto: ProjetoRua | null
  /** onde ele fica: "12º andar" */
  numero: string
  temProximo: boolean
  /** as fotos entram no DOM (só depois de a rua parar num prédio com projeto: a home não baixa as 30 fotos) */
  carregar: boolean
  /** a galeria aberta e parada: a roda, o arrasto e o clique respondem */
  ativo: boolean
  apiRef: RefObject<FilmeApi | null>
  onRua: () => void
  onProximo: () => void
}

/** a medida vale para um projeto só: o slug e o número de fotos dele */
type Layout =
  | { modo: 'pilha'; vw: number; chave: string }
  | {
      modo: 'filme'
      vw: number
      chave: string
      altura: number
      larg: number[]
      desl: number[]
      topo: number
      lamina: number
      margem: number
    }

const MOVEL = '(max-width: 760px)'
const VAO = 12 // px entre as fotos
const DEPOIS_DA_LAMINA = 40 // px entre o texto e a primeira foto
const TAU = 0.16 // s: a inércia suave (o x persegue o alvo com esta constante de tempo)
const PERTO = 3 // fotos de cada lado da central que carregam já (as outras, loading="lazy")
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/**
 * O filme de fotos do projeto (spec 2026-12-01, "Tela do projeto"). No computador, uma faixa horizontal: todas as
 * fotos na mesma altura (~84% da altura útil), cada uma na proporção natural, a 12 px uma da outra; a primeira
 * "lâmina" é o texto do projeto. Ela anda só por `transform`, com inércia suave: roda (vertical e horizontal),
 * arrasto, setas do teclado (pelo transicoes.ts) e clique numa foto, que a centraliza. Embaixo, uma linha de texto:
 * o nome e os dados, o índice dos cômodos (o atual sublinhado) e "Voltar à rua" / "Próximo projeto".
 * No celular, as fotos empilham na largura toda, roladas dentro do explorador, com o nome e o índice presos no topo.
 */
export function Filme({ projeto, numero, temProximo, carregar, ativo, apiRef, onRua, onProximo }: Props) {
  const raiz = useRef<HTMLDivElement>(null)
  const janela = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const faixa = useRef<HTMLDivElement>(null)
  const linha = useRef<HTMLDivElement>(null)
  const indice = useRef<HTMLElement>(null)

  const fotos = useMemo<FotoFilme[]>(
    () =>
      projeto
        ? projeto.comodos.flatMap((c) =>
            c.fotos.map((ft, n) => ({
              ...ft,
              comodo: c.id,
              // o "foto 2 de 8" fica só para o leitor de tela (spec: sem contador visível)
              alt: `${c.nome}, ${projeto.nome}${c.fotos.length > 1 ? `, foto ${n + 1} de ${c.fotos.length}` : ''}`,
            })),
          )
        : [],
    [projeto],
  )
  const primeira = useMemo(() => {
    const m = new Map<RoomId, number>()
    fotos.forEach((ft, i) => {
      if (!m.has(ft.comodo)) m.set(ft.comodo, i)
    })
    return m
  }, [fotos])
  const inicial = projeto ? (primeira.get(projeto.comodoInicial) ?? 0) : 0
  const chave = `${projeto?.slug ?? ''}:${fotos.length}`

  const [lay, setLay] = useState<Layout | null>(null)
  const [central, setCentral] = useState(inicial)
  // um cômodo escolhido no índice fica marcado até a faixa andar de novo (nos extremos, a primeira foto dele pode
  // não chegar ao centro)
  const [fixo, setFixo] = useState<RoomId | null>(null)
  const atual: RoomId | null = fixo ?? fotos[central]?.comodo ?? projeto?.comodoInicial ?? null

  // o estado da faixa, fora do React (o relógio do gsap escreve o transform direto)
  const st = useRef({ x: 0, alvo: 0, central: inicial, slug: '' as string | undefined, ativo })
  // quem espera a faixa medida para um projeto (pronto()): chamados com a chave do cmd que ficou pronto
  const prontos = useRef<((chave: string) => void)[]>([])
  const cmd = useRef<{
    chave: string
    poe: (i: number) => void
    vaiPara: (i: number) => void
    central: () => number
    para: () => void
  } | null>(null)

  useEffect(() => {
    st.current.ativo = ativo
  }, [ativo])

  // ---------- medidas: a altura útil, a altura das fotos e onde cada uma fica ----------
  useEffect(() => {
    const j = janela.current
    const a = area.current
    if (!j || !a) return
    const mq = matchMedia(MOVEL)
    const mede = () => {
      const vw = j.clientWidth
      if (!vw) return
      if (mq.matches) {
        setLay((l) => (l?.modo === 'pilha' && l.vw === vw && l.chave === chave ? l : { modo: 'pilha', vw, chave }))
        return
      }
      const util = a.clientHeight
      const margem = Math.round(clamp(vw * 0.033, 16, 48))
      const altura = Math.max(120, Math.min(alturaDoFilme(util, vw, fotos), util - 24))
      const lamina = Math.round(clamp(vw * 0.22, 240, 360))
      const larg = larguras(fotos, altura)
      const desl = deslocamentos(larg, VAO, margem + lamina + DEPOIS_DA_LAMINA)
      setLay({ modo: 'filme', vw, chave, altura, larg, desl, topo: Math.round((util - altura) / 2), lamina, margem })
    }
    const ro = new ResizeObserver(() => mede())
    ro.observe(j)
    ro.observe(a)
    mq.addEventListener('change', mede)
    return () => {
      ro.disconnect()
      mq.removeEventListener('change', mede)
    }
  }, [fotos, chave])

  // ---------- o movimento ----------
  useEffect(() => {
    const j = janela.current
    const fx = faixa.current
    // a medida de outro projeto não serve: espera o ResizeObserver medir este (pronto() espera junto)
    if (!lay || !j || !fx || lay.chave !== chave) return
    const s = st.current
    const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches
    const ctl = new AbortController()
    const sinal = { signal: ctl.signal }
    // outro projeto: a faixa recomeça no cômodo inicial dele
    if (s.slug !== projeto?.slug) {
      s.slug = projeto?.slug
      s.central = inicial
    }
    const figura = (i: number) => fx.querySelector<HTMLElement>(`[data-filme-foto="${i}"]`)
    const marcaCentral = (i: number) => {
      if (i < 0 || i === s.central) return
      s.central = i
      setCentral(i)
    }
    const solta = () => setFixo(null)

    if (lay.modo === 'pilha') {
      fx.style.transform = ''
      const topoDaLeitura = () => (linha.current?.offsetHeight ?? 0) + 8
      /** a foto na altura de leitura (um terço abaixo do índice preso) */
      const naLeitura = () => {
        const r = j.getBoundingClientRect()
        const y = r.top + topoDaLeitura() + (r.height - topoDaLeitura()) / 3
        let melhor = 0
        let dist = Infinity
        fx.querySelectorAll<HTMLElement>('[data-filme-foto]').forEach((el, i) => {
          const b = el.getBoundingClientRect()
          const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0
          if (d < dist) {
            dist = d
            melhor = i
          }
        })
        return melhor
      }
      const rolaAte = (i: number, suave: boolean) => {
        const el = figura(i)
        if (!el) return
        const top = j.scrollTop + el.getBoundingClientRect().top - j.getBoundingClientRect().top - topoDaLeitura()
        j.scrollTo({ top, behavior: suave && !reduzido ? 'smooth' : ('instant' as ScrollBehavior) })
      }
      let quadro = 0
      // a rolagem que o índice pediu (suave) mantém o cômodo escolhido; qualquer outra (dedo, teclado, roda) o solta
      let pedida = 0
      j.addEventListener(
        'scroll',
        () => {
          cancelAnimationFrame(quadro)
          if (performance.now() - pedida > 1200) solta()
          quadro = requestAnimationFrame(() => marcaCentral(naLeitura()))
        },
        { passive: true, signal: ctl.signal },
      )
      // o dedo na pilha solta o cômodo escolhido no índice
      j.addEventListener('touchstart', (e) => !indice.current?.contains(e.target as Node) && solta(), { passive: true, signal: ctl.signal })
      j.addEventListener('wheel', solta, { passive: true, signal: ctl.signal })
      cmd.current = {
        chave,
        poe: (i) => {
          rolaAte(i, false)
          marcaCentral(i)
        },
        vaiPara: (i) => {
          pedida = performance.now()
          rolaAte(i, true)
        },
        central: naLeitura,
        para: () => j.scrollTo({ top: j.scrollTop, behavior: 'instant' as ScrollBehavior }),
      }
      for (const r of prontos.current.splice(0)) r(chave)
      return () => {
        ctl.abort()
        cancelAnimationFrame(quadro)
        cmd.current = null
      }
    }

    // --- o filme (computador e tablet) ---
    const { vw, desl, larg, margem } = lay
    j.scrollTop = 0
    const lim = (v: number) => limita(v, vw, desl, larg, margem)
    const aplica = () => {
      fx.style.transform = `translate3d(${s.x.toFixed(2)}px,0,0)`
      marcaCentral(fotoNaPosicao(s.x, vw, desl, larg))
    }
    let rodando = false
    const tick = (_t: number, dt: number) => {
      const k = 1 - Math.exp(-dt / 1000 / TAU)
      s.x += (s.alvo - s.x) * k
      if (Math.abs(s.alvo - s.x) < 0.25) {
        s.x = s.alvo
        gsap.ticker.remove(tick)
        rodando = false
      }
      aplica()
    }
    const anda = () => {
      if (reduzido) {
        // movimento reduzido: salto direto, sem deslizar
        s.x = s.alvo
        aplica()
        return
      }
      if (!rodando) {
        rodando = true
        gsap.ticker.add(tick)
      }
    }
    // arrasto (mouse, caneta e o dedo no tablet); um toque sem arrasto numa foto a centraliza
    let arrasto: {
      id: number
      x0: number
      alvo0: number
      moveu: boolean
      /** a faixa deslizava quando o dedo a pegou: o toque só a para (não centraliza uma foto) */
      andava: boolean
      hist: { t: number; x: number }[]
    } | null = null
    const soltaArrasto = () => {
      if (!arrasto) return
      if (j.hasPointerCapture(arrasto.id)) j.releasePointerCapture(arrasto.id)
      arrasto = null
      delete j.dataset.arrastando
    }
    /** a faixa quieta onde está: sem inércia e sem arrasto em curso (Esc, voltar do navegador, começo de transição) */
    const para = () => {
      gsap.ticker.remove(tick)
      rodando = false
      s.alvo = s.x
      soltaArrasto()
    }
    // a medida mudou (resize): a foto que estava no centro continua nele
    s.x = s.alvo = alvoParaFoto(clamp(s.central, 0, desl.length - 1), vw, desl, larg, margem)
    aplica()

    // roda: vertical e horizontal andam a faixa (na janela, em captura: o motor da rua barra a roda da página)
    addEventListener(
      'wheel',
      (e) => {
        // com o menu em tela cheia aberto a roda é dele (o painel rola); a faixa fica quieta por baixo
        if (!s.ativo || document.documentElement.hasAttribute('data-menu-aberto')) return
        const escala = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vw : 1
        const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * escala
        if (e.cancelable) e.preventDefault()
        if (!d) return
        solta()
        s.alvo = lim(s.alvo - d)
        anda()
      },
      { capture: true, passive: false, signal: ctl.signal },
    )

    j.addEventListener(
      'pointerdown',
      (e) => {
        // a lâmina do texto não arrasta: ali o gesto seleciona o texto (a roda e as setas andam a faixa)
        if (!s.ativo || e.button !== 0 || (e.target as Element).closest('button, a, [data-filme-lamina]')) return
        // pegar a faixa a para onde ela está: o arrasto parte daí, sem saltar de volta
        const andava = rodando
        para()
        arrasto = { id: e.pointerId, x0: e.clientX, alvo0: s.x, moveu: false, andava, hist: [{ t: e.timeStamp, x: e.clientX }] }
      },
      sinal,
    )
    j.addEventListener(
      'pointermove',
      (e) => {
        if (!arrasto || e.pointerId !== arrasto.id) return
        if (!s.ativo) return soltaArrasto()
        const dx = e.clientX - arrasto.x0
        if (!arrasto.moveu && Math.abs(dx) < 6) return
        if (!arrasto.moveu) {
          arrasto.moveu = true
          j.setPointerCapture(e.pointerId)
          j.dataset.arrastando = ''
          solta()
        }
        arrasto.hist.push({ t: e.timeStamp, x: e.clientX })
        if (arrasto.hist.length > 6) arrasto.hist.shift()
        // nos extremos, a faixa resiste (metade do gesto) em vez de abrir vazio
        const bruto = arrasto.alvo0 + dx
        const preso = lim(bruto)
        s.x = s.alvo = preso + (bruto - preso) * 0.35
        aplica()
      },
      sinal,
    )
    const fimArrasto = (e: PointerEvent) => {
      if (!arrasto || e.pointerId !== arrasto.id) return
      const a = arrasto
      soltaArrasto()
      if (!s.ativo) return
      if (!a.moveu) {
        // o toque que pegou a faixa deslizando só a parou
        if (e.type !== 'pointerup' || a.andava) return
        // clique numa foto: ela vai para o centro
        const el = (e.target as Element).closest<HTMLElement>('[data-filme-foto]')
        if (el) {
          solta()
          s.alvo = alvoParaFoto(Number(el.dataset.filmeFoto), vw, desl, larg, margem)
          anda()
        }
        return
      }
      // a inércia: a velocidade dos últimos ~100 ms, levada adiante
      const h = a.hist
      const p0 = h.find((p) => e.timeStamp - p.t < 100) ?? h[0]
      const dt = Math.max(16, e.timeStamp - p0.t)
      const v = (e.clientX - p0.x) / dt // px/ms
      s.alvo = lim(s.x + (reduzido ? 0 : v * 280))
      anda()
    }
    j.addEventListener('pointerup', fimArrasto, sinal)
    j.addEventListener('pointercancel', fimArrasto, sinal)

    cmd.current = {
      chave,
      poe: (i) => {
        para()
        s.x = s.alvo = alvoParaFoto(clamp(i, 0, desl.length - 1), vw, desl, larg, margem)
        aplica()
        marcaCentral(i)
      },
      vaiPara: (i) => {
        s.alvo = alvoParaFoto(clamp(i, 0, desl.length - 1), vw, desl, larg, margem)
        anda()
      },
      // pelo alvo (não pelo x): setas seguidas andam uma foto cada, mesmo no meio do deslize
      central: () => Math.max(0, fotoNaPosicao(s.alvo, vw, desl, larg)),
      para,
    }
    for (const r of prontos.current.splice(0)) r(chave)
    return () => {
      ctl.abort()
      gsap.ticker.remove(tick)
      delete j.dataset.arrastando
      cmd.current = null
    }
  }, [lay, projeto, inicial, chave])

  // ---------- a API do explorador ----------
  useEffect(() => {
    const fx = () => faixa.current
    const figura = (i: number) => fx()?.querySelector<HTMLElement>(`[data-filme-foto="${i}"]`) ?? null
    apiRef.current = {
      // pronta é a faixa medida para ESTE projeto (a chave), não a medida que sobrou do anterior
      pronto: () =>
        cmd.current?.chave === chave
          ? Promise.resolve(true)
          : Promise.race([
              new Promise<boolean>((r) => {
                const espera = (k: string) => (k === chave ? r(true) : prontos.current.push(espera))
                prontos.current.push(espera)
              }),
              new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
            ]),
      poeNoComodo: (c) => {
        const i = clamp(primeira.get(c) ?? 0, 0, Math.max(0, fotos.length - 1))
        setFixo(null)
        if (cmd.current?.chave === chave) cmd.current.poe(i)
        return figura(i)
      },
      fotoCentral: () => figura(cmd.current?.central() ?? st.current.central),
      resto: (el) => {
        const r = raiz.current
        if (!r) return []
        return [
          ...r.querySelectorAll<HTMLElement>('[data-filme-foto], [data-filme-lamina], [data-filme-linha]'),
        ].filter((x) => x !== el)
      },
      passo: (d) => {
        const c = cmd.current
        if (!c || !fotos.length) return
        setFixo(null)
        c.vaiPara(clamp(c.central() + d, 0, fotos.length - 1))
      },
      para: () => cmd.current?.para(),
    }
    return () => {
      apiRef.current = null
    }
  }, [apiRef, primeira, fotos, chave])

  // no celular, o cômodo atual fica à vista na linha do índice
  useEffect(() => {
    const nav = indice.current
    if (lay?.modo !== 'pilha' || !nav || !atual) return
    const b = nav.querySelector<HTMLElement>(`[data-comodo="${atual}"]`)
    if (!b) return
    const l = b.offsetLeft - 16
    const r = b.offsetLeft + b.offsetWidth + 16 - nav.clientWidth
    if (nav.scrollLeft > l) nav.scrollTo({ left: l })
    else if (nav.scrollLeft < r) nav.scrollTo({ left: r })
  }, [atual, lay])

  const vaiAoComodo = (c: RoomId) => {
    const i = primeira.get(c)
    if (i === undefined) return
    setFixo(c)
    cmd.current?.vaiPara(i)
  }

  const filme = lay?.modo === 'filme' ? lay : null
  const pilha = lay?.modo === 'pilha'
  const nomeAtual = projeto?.comodos.find((c) => c.id === atual)?.nome ?? ''
  const dados = [numero, ...(projeto?.detalhes ?? [])].filter(Boolean)

  return (
    <div ref={raiz} className={f.filme} data-filme data-modo={lay?.modo ?? 'medindo'} data-central={central} data-comodo-atual={atual ?? ''}>
      {/* no celular, esta é a coluna que rola (data-rola: o motor da rua a deixa rolar; data-lenis-prevent: o Lenis
          parado não engole o toque) */}
      <div ref={janela} className={f.janela} data-rola={pilha ? '' : undefined} data-lenis-prevent={pilha ? '' : undefined}>
        <div ref={area} className={f.area}>
          <div
            ref={faixa}
            className={f.faixa}
            style={filme ? { top: filme.topo, height: filme.altura, width: fimDaFaixa(filme.desl, filme.larg) + filme.margem } : undefined}
          >
            <div
              className={f.lamina}
              data-filme-lamina
              style={filme ? { left: filme.margem, width: filme.lamina, height: filme.altura } : undefined}
            >
              <p className={f.rotulo}>O projeto</p>
              <p className={f.conceito}>{projeto?.conceito}</p>
            </div>
            {fotos.map((ft, i) => {
              const perto = Math.abs(i - central) <= PERTO
              return (
                <figure
                  key={ft.src}
                  className={f.foto}
                  data-filme-foto={i}
                  data-comodo={ft.comodo}
                  style={
                    filme
                      ? { left: filme.desl[i], width: filme.larg[i], height: filme.altura }
                      : { aspectRatio: `${ft.width} / ${ft.height}` }
                  }
                >
                  {carregar && lay && (
                    <Image
                      className={f.img}
                      src={ft.src}
                      width={ft.width}
                      height={ft.height}
                      alt={ft.alt}
                      // a largura na tela sai da altura: é ela que escolhe a versão da foto
                      sizes={filme ? `${filme.larg[i]}px` : '100vw'}
                      loading={perto ? 'eager' : 'lazy'}
                      quality={75}
                      draggable={false}
                    />
                  )}
                </figure>
              )
            })}
          </div>
        </div>

        <div ref={linha} className={f.linha} data-filme-linha data-card-projeto>
          <div className={f.info}>
            <h3 id="projeto-titulo" className={f.nome} tabIndex={-1} data-card-titulo>
              {projeto?.nome}
            </h3>
            {dados.length > 0 && <p className={f.dados}>{dados.join(' · ')}</p>}
          </div>
          <nav ref={indice} className={f.indice} aria-label="Cômodos do projeto" data-abas data-rola data-lenis-prevent>
            {(projeto?.comodos ?? []).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`${f.item} link-fio`}
                data-comodo={c.id}
                aria-current={c.id === atual ? 'true' : undefined}
                onClick={() => vaiAoComodo(c.id)}
              >
                {c.nome}
              </button>
            ))}
          </nav>
          <div className={f.acoes}>
            <button type="button" className={`${f.acao} link-fio`} data-acao="rua" onClick={onRua}>
              Voltar à rua
            </button>
            {temProximo && (
              <button type="button" className={`${f.acao} link-fio`} data-acao="proximo" onClick={onProximo}>
                Próximo projeto
              </button>
            )}
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {nomeAtual}
      </p>
    </div>
  )
}
