import { useEffect, type RefObject } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ATRASO, ESCALONA, ehEntrada, type Entrada, entra, estadoInicial, mostraSeco, movimentoReduzido, registraMovimento } from './movimento'

/** o marco das entradas: o topo da peça (ou do grupo) passa 15% acima do pé da tela */
export const MARCO = 'top 85%'

/**
 * Liga as entradas de uma cena. Cada peça dentro de `raiz` marcada com `data-entrada="h|italico|p|bloco|fio|foto"`
 * espera invisível e entra uma vez (`once`, por tempo, nunca com scrub) quando cruza o marco.
 * - Peças dentro do mesmo `[data-entrada-grupo]` usam o grupo como gatilho e entram escalonadas, na ordem do HTML.
 * - `data-atraso="0.4"` troca o atraso de entrada da peça (segundos).
 * - Peça que o marco já deixou para trás (âncora, volta da rua) aparece seca, sem animar fora da tela.
 * - Movimento reduzido: nada é ligado, tudo fica visível como veio do servidor.
 * Na desmontagem, ScrollTriggers, linhas e divisões de texto são desfeitos.
 */
export function useEntradas(raiz: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = raiz.current
    if (!el || movimentoReduzido()) return
    registraMovimento()
    const linhas = new Set<gsap.core.Timeline>()
    // o contexto nasce vazio e recebe as peças depois: um gatilho já passado (rolagem restaurada, âncora) chama o
    // onEnter dentro do próprio ScrollTrigger.create, e ele precisa do ctx já pronto
    const ctx = gsap.context(() => {}, el)
    ctx.add(() => {
      const grupos = new Map<Element, HTMLElement[]>()
      el.querySelectorAll<HTMLElement>('[data-entrada]').forEach((peca) => {
        if (!ehEntrada(peca.dataset.entrada)) return
        const g = peca.closest('[data-entrada-grupo]') ?? peca
        if (!el.contains(g)) return
        if (!grupos.has(g)) grupos.set(g, [])
        grupos.get(g)!.push(peca)
      })
      grupos.forEach((pecas, gatilho) => {
        pecas.forEach((p) => estadoInicial(p, p.dataset.entrada as Entrada))
        ScrollTrigger.create({
          trigger: gatilho,
          start: MARCO,
          once: true,
          onEnter: (st) => {
            const passou = st.progress >= 1 // rolou além da peça inteira de uma vez
            ctx.add(() => {
              pecas.forEach((p, i) => {
                if (passou) return mostraSeco(p)
                const proprio = parseFloat(p.dataset.atraso ?? '')
                const atraso = (Number.isFinite(proprio) ? proprio : ATRASO) + i * ESCALONA
                linhas.add(entra(p, p.dataset.entrada as Entrada, { atraso }))
              })
            })
          },
        })
      })
    })
    return () => {
      // matar uma linha no meio dispara o onInterrupt de entra(), que reverte a divisão do texto
      linhas.forEach((tl) => tl.progress() < 1 && tl.kill())
      linhas.clear()
      ctx.revert()
    }
  }, [raiz])
}
