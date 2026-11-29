import { useEffect, type RefObject } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  ATRASO,
  ESCALONA,
  ehEntrada,
  entra,
  estadoInicial,
  jaPassou,
  mostraSeco,
  movimentoReduzido,
  registraMovimento,
  type Entrada,
} from './movimento'

/** o marco das entradas: o topo da peça (ou do grupo) passa 15% acima do pé da tela */
export const MARCO = 'top 85%'
/** rede de segurança: peça na tela há tanto tempo sem ter entrado aparece seca */
export const ESPERA_MAX_MS = 4000

// O script do <head> (layout) liga `data-js` no <html> para o CSS esconder as peças antes da primeira pintura, e o
// desliga sozinho se este módulo não chegar a carregar (JS quebrado): nada fica escondido para sempre.
if (typeof window !== 'undefined') (window as Window & { __ameneEntradas?: boolean }).__ameneEntradas = true

/**
 * Liga as entradas de uma cena. Cada peça dentro de `raiz` marcada com `data-entrada="h|italico|p|bloco|fio|foto"`
 * espera invisível e entra uma vez (`once`, por tempo, nunca com scrub) quando cruza o marco.
 * - Peças dentro do mesmo `[data-entrada-grupo]` usam o grupo como gatilho e entram escalonadas, na ordem do HTML.
 * - `data-atraso="0.4"` troca o atraso de entrada da peça (segundos).
 * - Peça que o marco já deixou para trás (âncora, volta da rua, pé da página) aparece seca ou entra na hora.
 * - Rede de segurança: peça na tela há ESPERA_MAX_MS sem ter entrado, ou quando a página é escondida, aparece seca.
 * - Movimento reduzido: nada é ligado, tudo fica visível como veio do servidor.
 * - Espera `document.fonts.ready` antes de ligar os gatilhos (divisão com a fonte certa).
 * Na desmontagem, ScrollTriggers, linhas, divisões de texto e observadores são desfeitos.
 */
export function useEntradas(raiz: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = raiz.current
    if (!el || movimentoReduzido()) return
    registraMovimento()
    let vivo = true
    const linhas = new Set<gsap.core.Timeline>()
    const esperando = new Set<HTMLElement>() // peças ainda sem entrar
    const naTela = new Set<HTMLElement>()
    const relogios = new Map<HTMLElement, number>()
    // o contexto nasce vazio e recebe as peças depois: um gatilho já passado chama o onEnter dentro do próprio
    // ScrollTrigger.create, e ele precisa do ctx já pronto
    const ctx = gsap.context(() => {}, el)

    const pecasDaRaiz = () => {
      const grupos = new Map<Element, HTMLElement[]>()
      el.querySelectorAll<HTMLElement>('[data-entrada]:not([data-entrou])').forEach((peca) => {
        if (!ehEntrada(peca.dataset.entrada)) return
        const g = peca.closest('[data-entrada-grupo]') ?? peca
        if (!el.contains(g)) return
        if (!grupos.has(g)) grupos.set(g, [])
        grupos.get(g)!.push(peca)
      })
      return grupos
    }

    const seca = (p: HTMLElement) => {
      esperando.delete(p)
      window.clearTimeout(relogios.get(p))
      relogios.delete(p)
      mostraSeco(p)
    }
    const secaAsDaTela = () => naTela.forEach((p) => esperando.has(p) && seca(p))

    // rede de segurança: conta o tempo de cada peça na tela
    const olho =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((itens) => {
            for (const it of itens) {
              const p = it.target as HTMLElement
              if (it.isIntersecting) {
                naTela.add(p)
                if (!relogios.has(p) && esperando.has(p)) {
                  relogios.set(p, window.setTimeout(() => esperando.has(p) && seca(p), ESPERA_MAX_MS))
                }
              } else {
                naTela.delete(p)
                window.clearTimeout(relogios.get(p))
                relogios.delete(p)
              }
            }
          })
    const aoEsconder = () => document.visibilityState === 'hidden' && secaAsDaTela()

    const liga = () => {
      if (!vivo) return
      ctx.add(() => {
        pecasDaRaiz().forEach((pecas, gatilho) => {
          pecas.forEach((p) => {
            estadoInicial(p, p.dataset.entrada as Entrada)
            esperando.add(p)
            olho?.observe(p)
          })
          let feito = false
          const revela = (passou: boolean) => {
            if (feito) return
            feito = true
            ctx.add(() => {
              pecas.forEach((p, i) => {
                if (!esperando.has(p)) return
                if (passou) return seca(p)
                esperando.delete(p)
                const proprio = parseFloat(p.dataset.atraso ?? '')
                const atraso = (Number.isFinite(proprio) ? proprio : ATRASO) + i * ESCALONA
                const tl = entra(p, p.dataset.entrada as Entrada, { atraso })
                linhas.add(tl)
                tl.then(() => linhas.delete(tl))
              })
            })
          }
          const st = ScrollTrigger.create({
            trigger: gatilho,
            // clamp: peça perto do pé da página, cujo marco a rolagem nunca alcançaria, ainda dispara
            start: `clamp(${MARCO})`,
            once: true,
            onEnter: (s) => revela(s.progress >= 1), // rolou além da peça inteira de uma vez: seca
            onToggle: (s) => s.isActive || revela(true),
            onLeave: () => revela(true),
          })
          if (!feito && jaPassou(st)) revela(st.progress >= 1)
        })
      })
    }

    document.addEventListener('visibilitychange', aoEsconder)
    window.addEventListener('pagehide', secaAsDaTela)
    const fontes = document.fonts ? document.fonts.ready : Promise.resolve()
    fontes.then(liga, liga)

    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', aoEsconder)
      window.removeEventListener('pagehide', secaAsDaTela)
      olho?.disconnect()
      relogios.forEach((t) => window.clearTimeout(t))
      // matar uma linha no meio dispara o onInterrupt de entra(), que reverte a divisão do texto
      linhas.forEach((tl) => tl.kill())
      linhas.clear()
      ctx.revert()
    }
  }, [raiz])
}
