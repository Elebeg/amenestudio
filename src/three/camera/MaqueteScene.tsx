'use client'

import type { RefObject } from 'react'
import { Canvas } from '@react-three/fiber'
import type { RoomId } from '@/content/projetos'
import type { Lighting as LightingMode } from '@/three/apartment/materials'
import { ApartmentModel } from '@/three/apartment/ApartmentModel'
import { Lighting } from './Lighting'
import { PoseRig, type PoseApi } from './PoseRig'
import { RoomLabels, type RoomLabel } from './RoomLabels'
import { WallFader } from './WallFader'
import { ReadySignal, setupEnvironment } from './HouseScene'
import { FOV, sphericalToPosition, type Pose } from './cameraMath'

export type MaqueteSceneProps = {
  /** pose do primeiro quadro (a transição assume logo depois) */
  inicial: Pose
  apiRef: RefObject<PoseApi | null>
  labels: RoomLabel[]
  labelLayer: RefObject<HTMLDivElement | null>
  quality: 'high' | 'low'
  lighting: LightingMode
  /** cor do fundo da cena (a noite do explorador) */
  fundo: string
  /** guarda o último quadro (só o script do corte fixo, fora de produção) */
  captura?: boolean
  onPick: (room: RoomId) => void
  onReady: () => void
  onContextLost: () => void
}

/**
 * A maquete dentro do explorador da rua (estado `projeto`): o mesmo modelo, luz e esmaecimento de
 * paredes da antiga seção #casa (HouseScene), com a câmera guiada pelas transições (PoseRig) no
 * lugar da órbita livre. Importado sob demanda: o three só chega quando se entra num projeto.
 */
export default function MaqueteScene(p: MaqueteSceneProps) {
  return (
    <Canvas
      shadows="percentage"
      frameloop="demand"
      dpr={p.quality === 'high' ? [1, 2] : [1, 1.5]}
      camera={{ position: sphericalToPosition(p.inicial.s), fov: FOV, near: 0.1, far: 400 }}
      gl={{ antialias: p.quality === 'low', powerPreference: 'high-performance', preserveDrawingBuffer: !!p.captura }}
      onCreated={(st) => {
        setupEnvironment(st)
        st.gl.domElement.addEventListener(
          'webglcontextlost',
          (e) => {
            e.preventDefault()
            p.onContextLost()
          },
          { once: true },
        )
      }}
    >
      <Lighting lighting={p.lighting} reducedMotion quality={p.quality} fundo={p.fundo} />
      <ApartmentModel source={{ kind: 'procedural' }} lighting={p.lighting} />
      <PoseRig inicial={p.inicial} apiRef={p.apiRef} onPick={p.onPick} />
      <WallFader />
      <RoomLabels labels={p.labels} layer={p.labelLayer} />
      <ReadySignal onReady={p.onReady} />
    </Canvas>
  )
}
