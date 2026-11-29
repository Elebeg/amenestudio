'use client'

import dynamic from 'next/dynamic'
import { useMemo, useRef, useState } from 'react'
import type { PoseApi } from '@/three/camera/PoseRig'
import { caixaNaTela, poseCorte, poseFrente, projeta } from '@/three/camera/cameraMath'
import { APARTMENT } from '@/three/apartment/layout'
import { ALTURA_PONTO, FUNDO_MAQUETE } from '@/components/rua/maquete'

const MaqueteScene = dynamic(() => import('@/three/camera/MaqueteScene'), { ssr: false })

// o quadro do corte fixo: 16:9, a maquete encaixada com folga (a reserva a enquadra pelo `foco`)
const W = 1600
const H = 900
const AREA = { x: 80, y: 70, w: W - 160, h: H - 140 }

export function MaqueteDev() {
  const params = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search)
  const vp = { w: W, h: H }
  const pose = useMemo(
    () => (params?.get('pose') === 'frente' ? poseFrente({ x: 200, y: 300, w: 1200, h: 300 }, vp) : poseCorte(AREA, vp)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const api = useRef<PoseApi | null>(null)
  const camada = useRef<HTMLDivElement>(null)
  const [pronto, setPronto] = useState(false)
  const luz = params?.get('luz') === 'manha' ? 'manha' : 'noite'

  const aoFicarPronto = () => {
    setPronto(true)
    const c = caixaNaTela(pose, vp)
    const pontos = Object.fromEntries(
      APARTMENT.rooms.map((r) => {
        const q = projeta(pose, [(r.rect.x0 + r.rect.x1) / 2, ALTURA_PONTO, (r.rect.z0 + r.rect.z1) / 2], vp)!
        return [r.id, [+(q[0] / W).toFixed(4), +(q[1] / H).toFixed(4)]]
      }),
    )
    ;(window as unknown as { __maquete: unknown }).__maquete = {
      w: W,
      h: H,
      foco: { x0: c.x0 / W, y0: c.y0 / H, x1: c.x1 / W, y1: c.y1 / H },
      pontos,
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#000' }}>
      <div data-maquete-dev data-pronto={pronto} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }}>
        <MaqueteScene
          inicial={pose}
          apiRef={api}
          labels={[]}
          labelLayer={camada}
          quality="high"
          lighting={luz}
          fundo={FUNDO_MAQUETE}
          captura
          onPick={() => {}}
          onReady={aoFicarPronto}
          onContextLost={() => {}}
        />
        <div ref={camada} />
      </div>
    </div>
  )
}
