import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  ATRASO,
  ESCALONA,
  agendaEntrada,
  ehEntrada,
  encerraAgenda,
  estadoInicial,
  jaPassou,
  mostraSeco,
  movimentoReduzido,
  novaAgenda,
  registraMovimento,
  SOB_JS,
  type Entrada,
} from './movimento'

/** o marco das entradas: o topo da peça (ou do grupo) passa 15% acima do pé da tela */
export const MARCO = 'top 85%'
/** rede de segurança: peça na tela há tanto tempo sem ter entrado aparece seca */
export const ESPERA_MAX_MS = 4000

/** teto da espera pelas fontes: se `document.fonts.ready` não assentar, as entradas ligam assim mesmo */
export const ESPERA_FONTES_MS = 1500

/** `document.fonts.ready`, ou o teto, o que vier primeiro; nunca rejeita. Para medidas (não passa pela fila). */
export function soFontes(ms = ESPERA_FONTES_MS): Promise<void> {
  const pronto = typeof document !== 'undefined' && document.fonts ? document.fonts.ready.then(() => {}, () => {}) : Promise.resolve()
  return Promise.race([pronto, new Promise<void>((ok) => setTimeout(ok, ms))])
}

/**
 * As fontes e depois a vez desta cena na fila do tempo livre; nunca rejeita. Só para ligar entradas: sem a fila, as
 * cenas ligavam todas na mesma tarefa logo depois das fontes (uma tarefa longa na carga); com ela, cada chamada liga
 * na sua própria tarefa, quando o navegador está livre (no máximo ESPERA_VEZ_MS cada). Um prazo total (PRAZO_FILA_MS
 * desde a primeira vez) liga o que ainda estiver na fila de uma vez: tudo fica ligado bem antes da rede de 6 s do CSS.
 */
export function fontesProntas(ms = ESPERA_FONTES_MS): Promise<void> {
  return soFontes(ms).then(suaVez)
}

/** teto da espera de cada vez na fila do tempo livre */
export const ESPERA_VEZ_MS = 150
/** prazo total da fila, desde a primeira vez pedida */
export const PRAZO_FILA_MS = 3000
const fila: (() => void)[] = []
let bombeando = false
let prazo = 0
const proxima = (fn: () => void) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: ESPERA_VEZ_MS }) : setTimeout(fn, 0)
function bombeia() {
  const vez = fila.shift()
  if (!vez) {
    bombeando = false
    prazo = 0 // fila vazia: a próxima leva (outra visita à home) ganha prazo novo
    return
  }
  vez() // a continuação de quem esperava roda nesta mesma tarefa (microtarefa); a próxima vez fica para outra
  if (prazo && performance.now() > prazo) {
    // passou do prazo: o resto liga já, nesta tarefa
    while (fila.length) fila.shift()!()
    bombeando = false
    prazo = 0
    return
  }
  proxima(bombeia)
}
/** uma vez por tarefa, na ordem de chegada */
function suaVez(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (!prazo) prazo = performance.now() + PRAZO_FILA_MS
  return new Promise((ok) => {
    fila.push(ok)
    if (!bombeando) {
      bombeando = true
      proxima(bombeia)
    }
  })
}

// O script do <head> (layout) liga `data-js` no <html> para o CSS esconder as peças antes da primeira pintura, e o
// tira em 6 s se nenhuma cena tiver ligado as entradas (`__ameneEntradas`). Além disso, o próprio CSS revela as
// peças em 6 s por animação, a menos que o JS as tenha assumido (`data-entrada-js`): nada fica escondido para sempre.
type JanelaAmene = Window & { __ameneEntradas?: boolean }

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
  // navegação pelo cliente: numa página que chega depois (o script do <head> já tirou o data-js), religa antes da
  // pintura para as peças novas não aparecerem e sumirem
  useLayoutEffect(() => {
    if (!movimentoReduzido()) document.documentElement.setAttribute('data-js', '')
  }, [])

  useEffect(() => {
    const el = raiz.current
    if (!el || movimentoReduzido()) return
    registraMovimento()
    let vivo = true
    // cada peça divide o texto no seu momento do escalonamento (não todas no quadro do marco)
    const agenda = novaAgenda()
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
                agendaEntrada(p, p.dataset.entrada as Entrada, atraso, ctx, agenda)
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
      ;(window as JanelaAmene).__ameneEntradas = true
    }

    document.addEventListener('visibilitychange', aoEsconder)
    window.addEventListener('pagehide', secaAsDaTela)
    fontesProntas().then(liga)

    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', aoEsconder)
      window.removeEventListener('pagehide', secaAsDaTela)
      olho?.disconnect()
      relogios.forEach((t) => window.clearTimeout(t))
      // esperas canceladas; matar uma linha no meio dispara o onInterrupt de entra(), que reverte a divisão do texto
      encerraAgenda(agenda)
      ctx.revert()
      // as que ainda esperavam voltam à revelação de reserva do CSS (se a cena remontar, o JS as assume de novo)
      esperando.forEach((p) => p.removeAttribute(SOB_JS))
    }
  }, [raiz])
}
