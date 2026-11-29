'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// Peças da cena da maquete que vinham da antiga seção #casa (HouseScene, removida na R4).

/**
 * Reflexos suaves de interior (RoomEnvironment), criados uma vez, sem travar a página: os materiais da sala compilam
 * antes, em paralelo (compileAsync, num alvo ligado como o do cubo do PMREM), e só então o PMREM desenha o cubo.
 */
export async function preparaAmbiente(gl: THREE.WebGLRenderer, scene: THREE.Scene, vivo: () => boolean) {
  const sala = new RoomEnvironment()
  const alvo = new THREE.WebGLRenderTarget(1, 1)
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100)
  try {
    const antes = gl.getRenderTarget()
    gl.setRenderTarget(alvo)
    const p = gl.compileAsync(sala, camera)
    gl.setRenderTarget(antes)
    await p
  } catch {
    // sem compilação prévia: o PMREM compila na hora
  }
  if (!vivo()) return alvo.dispose()
  const pmrem = new THREE.PMREMGenerator(gl)
  await precompilaPmrem(gl, pmrem, sala, alvo)
  alvo.dispose()
  if (!vivo()) return pmrem.dispose()
  scene.environment = pmrem.fromScene(sala, 0.04).texture
  scene.environmentIntensity = 0.45
  pmrem.dispose()
}

/**
 * Pronto = já houve quadros desenhados e as texturas (DefaultLoadingManager) terminaram de
 * carregar; com frameloop "demand" as texturas assíncronas não pedem quadro sozinhas, então
 * nos primeiros segundos invalidamos periodicamente. Tempo-limite de 6 s para não travar a capa.
 */
export function ReadySignal({ onReady }: { onReady: () => void }) {
  const invalidate = useThree((s) => s.invalidate)
  const frames = useRef(0)
  const done = useRef(false)
  useFrame(() => {
    frames.current++
  })
  useEffect(() => {
    const t0 = performance.now()
    let ticks = 0
    const id = window.setInterval(() => {
      invalidate()
      ticks++
      const loaded = !useProgress.getState().active
      if (!done.current && frames.current > 2 && (loaded || performance.now() - t0 > 6000)) {
        done.current = true
        onReady()
      }
      // continua alguns quadros depois de pronto (texturas reprocessadas em canvas)
      if (done.current && ticks > 24) window.clearInterval(id)
    }, 250)
    return () => window.clearInterval(id)
  }, [invalidate, onReady])
  return null
}

type PmremPorDentro = { _renderCube?: (alvo: unknown, lod: number, material: THREE.Material) => void; _boxMesh?: THREE.Mesh }

/**
 * Os shaders do próprio PMREM (o desfoque e a convolução GGX, o mais pesado de todos) só existem dentro do
 * fromScene(). Um ensaio com o desenho dos cubos desligado (_renderCube, interno do three 0.187) colhe esses
 * materiais, que então compilam em paralelo; o fromScene() de verdade vem depois, sem esperar o driver. Se a forma
 * interna mudar numa versão nova do three, o ensaio é pulado e o PMREM compila na hora, como antes.
 */
async function precompilaPmrem(gl: THREE.WebGLRenderer, pmrem: THREE.PMREMGenerator, sala: THREE.Scene, alvo: THREE.WebGLRenderTarget) {
  const p = pmrem as unknown as PmremPorDentro
  if (typeof p._renderCube !== 'function' || !p._boxMesh) return
  const colhidos = new Set<THREE.Material>()
  // guarda o original e o devolve por atribuição (funciona seja ele do protótipo ou da própria instância)
  const original = p._renderCube
  p._renderCube = (_a, _l, m) => void colhidos.add(m)
  try {
    pmrem.fromScene(sala, 0.04).dispose()
  } catch {
    // o ensaio falhou: segue sem ele
  } finally {
    p._renderCube = original
  }
  if (!colhidos.size) return
  const cena = new THREE.Scene()
  for (const m of colhidos) cena.add(new THREE.Mesh(p._boxMesh.geometry, m))
  const antes = gl.getRenderTarget()
  gl.setRenderTarget(alvo)
  const pronto = gl.compileAsync(cena, new THREE.PerspectiveCamera(90, 1, 0.1, 100))
  gl.setRenderTarget(antes)
  await pronto
}
