'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import type { RoomId } from '@/content/projetos'
import type { Lighting as LightingMode } from '@/three/apartment/materials'
import { ApartmentModel } from '@/three/apartment/ApartmentModel'
import { Lighting } from './Lighting'
import { PoseRig, type PoseApi } from './PoseRig'
import { RoomLabels, type RoomLabel } from './RoomLabels'
import { WallFader } from './WallFader'
import { ReadySignal, preparaAmbiente } from './ambiente'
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
  // nenhum quadro antes de os shaders estarem prontos (Precompila): o primeiro render não trava a página
  const [compilada, setCompilada] = useState(false)
  const compositor = useRef<unknown>(null)
  return (
    <Canvas
      shadows="percentage"
      frameloop={compilada ? 'demand' : 'never'}
      // DPR até 1,5 (antes 2 no high): numa tela retina são ~44% menos pixels por quadro, quase sem perda visível
      dpr={[1, 1.5]}
      camera={{ position: sphericalToPosition(p.inicial.s), fov: FOV, near: 0.1, far: 400 }}
      gl={{ antialias: p.quality === 'low', powerPreference: 'high-performance', preserveDrawingBuffer: !!p.captura }}
      onCreated={(st) => {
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
      <Lighting lighting={p.lighting} reducedMotion quality={p.quality} fundo={p.fundo} compositorRef={compositor} />
      <ApartmentModel source={{ kind: 'procedural' }} lighting={p.lighting} />
      <PoseRig inicial={p.inicial} apiRef={p.apiRef} onPick={p.onPick} />
      <WallFader />
      <RoomLabels labels={p.labels} layer={p.labelLayer} />
      <ReadySignal onReady={p.onReady} />
      <Precompila comPos={p.quality === 'high'} compositor={compositor} onPronta={() => setCompilada(true)} />
    </Canvas>
  )
}

/**
 * Compila os programas da cena fora do quadro (compileAsync: com KHR_parallel_shader_compile o driver compila em
 * paralelo e nada bloqueia a página), inclusive a variante transparente das paredes que o WallFader esmaece (sem
 * isso, a primeira parede que esmaece recompila o shader no meio do movimento da câmera). Com o pós-processamento,
 * a cena desenha num render target (sem tone mapping, saída linear): compila com um alvo ligado para a chave do
 * programa ser a mesma do quadro de verdade. Até lá a transição mostra a imagem fixa do corte.
 */
function Precompila({ comPos, compositor, onPronta }: { comPos: boolean; compositor: RefObject<unknown>; onPronta: () => void }) {
  const get = useThree((s) => s.get)
  const pronta = useRef(onPronta)
  useEffect(() => {
    pronta.current = onPronta
  })
  useEffect(() => {
    // o renderer, a cena e a câmera vêm da store (são objetos do three, mudados aqui de propósito)
    const { gl, scene, camera } = get()
    const estado = { vivo: true }
    const paredes = new Set<THREE.Material>()
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material
      if (!m) return
      for (const x of Array.isArray(m) ? m : [m]) if (x.name.startsWith('wall-') && !x.transparent) paredes.add(x)
    })
    const vira = (t: boolean) =>
      paredes.forEach((m) => {
        m.transparent = t
        m.needsUpdate = true
      })
    const alvo = comPos ? new THREE.WebGLRenderTarget(1, 1) : null
    const compila = async (cena: THREE.Object3D = scene, rt = alvo) => {
      const antes = gl.getRenderTarget()
      gl.setRenderTarget(rt)
      const p = gl.compileAsync(cena, camera)
      gl.setRenderTarget(antes)
      await p
    }
    ;(async () => {
      try {
        // o ambiente entra antes: ele muda a chave dos programas da cena (envMap)
        await preparaAmbiente(gl, scene, () => estado.vivo)
        if (!estado.vivo) return
        await compila()
        if (paredes.size && estado.vivo) {
          vira(true)
          await compila()
          vira(false)
        }
        // os passes do pós-processamento (o N8AO é o mais pesado): os mesmos materiais, num triângulo de tela
        // cheia, compilados num alvo e direto na tela (o último passe desenha na tela)
        const mats = comPos && compositor.current ? materiaisDosPasses(compositor.current) : []
        if (mats.length && estado.vivo) {
          const tela = new THREE.Scene()
          const tri = new THREE.BufferGeometry()
          tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
          tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
          for (const m of mats) tela.add(new THREE.Mesh(tri, m))
          await Promise.all([compila(tela), compila(tela, null)])
          tri.dispose()
        }
        // as texturas já baixadas sobem para a GPU uma por tarefa (no primeiro quadro, subiriam todas juntas)
        for (const t of texturasDa(scene)) {
          if (!estado.vivo) break
          if (t.image && (t.image as { width?: number }).width) gl.initTexture(t)
          await new Promise((r) => setTimeout(r, 0))
        }
      } catch {
        // sem compilação prévia: o primeiro quadro compila, como antes
      }
      alvo?.dispose()
      if (!estado.vivo) return
      // a maquete é estática e a luz que projeta sombra não se move: o mapa de sombra é desenhado uma vez só (no
      // primeiro quadro), não a cada quadro do movimento da câmera
      gl.shadowMap.autoUpdate = false
      gl.shadowMap.needsUpdate = true
      pronta.current()
    })()
    return () => {
      estado.vivo = false
    }
  }, [get, comPos, compositor])
  return null
}

/** os ShaderMaterial pendurados nos passes do compositor (procura rasa nas propriedades, sem a cena) */
function materiaisDosPasses(compositor: unknown): THREE.ShaderMaterial[] {
  const achados = new Set<THREE.ShaderMaterial>()
  const vistos = new Set<unknown>()
  const visita = (x: unknown, prof: number) => {
    if (!x || typeof x !== 'object' || vistos.has(x) || prof > 5) return
    vistos.add(x)
    if (x instanceof THREE.ShaderMaterial) {
      achados.add(x)
      return
    }
    if (x instanceof THREE.Scene || x instanceof THREE.Camera || x instanceof THREE.Texture || x instanceof THREE.WebGLRenderTarget) return
    if (x instanceof THREE.WebGLRenderer || ArrayBuffer.isView(x)) return
    for (const v of Object.values(x as Record<string, unknown>)) visita(v, prof + 1)
  }
  visita(compositor, 0)
  return [...achados]
}

/** as texturas dos materiais da cena, sem repetir */
function texturasDa(scene: THREE.Scene): THREE.Texture[] {
  const ts = new Set<THREE.Texture>()
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material
    if (!m) return
    for (const x of Array.isArray(m) ? m : [m]) for (const v of Object.values(x)) if (v instanceof THREE.Texture) ts.add(v)
  })
  return [...ts]
}
