'use client'

import { useEffect } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { registraMovimento } from './movimento'

/**
 * A volta do explorador da rua (fechar, Esc, voltar do navegador, fim de uma viagem do "Ver na rua"): enquanto o
 * explorador estava aberto a página ficou travada e as medidas das cenas presas podem ter mudado. Quando a rua volta
 * a "rua/livre", um único `ScrollTrigger.refresh()` no quadro seguinte refaz todas as cenas (mudanças seguidas dos dois
 * atributos caem num quadro só). Montado uma vez na página (RefreshNaVoltaDaRua), não por cena.
 */
export function useRefreshNaVoltaDaRua(): void {
  useEffect(() => {
    const rua = document.querySelector<HTMLElement>('[data-rua]')
    if (!rua) return
    registraMovimento()
    const livre = () => rua.dataset.explorador === 'rua' && rua.dataset.exploradorOcupado === 'false'
    let solto = true
    let quadro = 0
    const obs = new MutationObserver(() => {
      const agora = livre()
      if (agora && !solto) {
        cancelAnimationFrame(quadro)
        quadro = requestAnimationFrame(() => ScrollTrigger.refresh())
      }
      solto = agora
    })
    obs.observe(rua, { attributes: true, attributeFilter: ['data-explorador', 'data-explorador-ocupado'] })
    return () => {
      obs.disconnect()
      cancelAnimationFrame(quadro)
    }
  }, [])
}

/** o hook como componente, para a página (servidor) montar uma vez */
export function RefreshNaVoltaDaRua(): null {
  useRefreshNaVoltaDaRua()
  return null
}
