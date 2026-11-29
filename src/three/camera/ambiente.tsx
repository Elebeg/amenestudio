'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// Peças da cena da maquete que vinham da antiga seção #casa (HouseScene, removida na R4).

/** Reflexos suaves de interior (RoomEnvironment), criados uma vez. */
export function setupEnvironment({ gl, scene }: { gl: THREE.WebGLRenderer; scene: THREE.Scene }) {
  const pmrem = new THREE.PMREMGenerator(gl)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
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
