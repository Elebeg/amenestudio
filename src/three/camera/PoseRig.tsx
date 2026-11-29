'use client'

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { RoomId } from '@/content/projetos'
import { limitaArrasto, roomAtPoint, sphericalToPosition, type Pose } from './cameraMath'

/** O explorador da rua dirige a câmera por aqui (a cada tick das transições da GSAP). */
export type PoseApi = {
  /** pose imediata (pede um quadro) */
  set(p: Pose): void
  get(): Pose
  /** liga o arrasto em volta da pose base (a do corte), com limites; null desliga */
  arrasto(base: Pose | null): void
}

type Props = {
  inicial: Pose
  apiRef: RefObject<PoseApi | null>
  onPick: (room: RoomId) => void
}

const GIRO = 0.0055
const CLIQUE = 6

const copia = (p: Pose): Pose => ({ s: { ...p.s, target: [...p.s.target] as Pose['s']['target'] }, cx: p.cx, cy: p.cy })

/**
 * Câmera guiada do explorador (porte do maquete3d.js do Arbo para o R3F): a pose vem de fora,
 * o centro óptico vai para (cx, cy) com setViewOffset (a maquete cai no retângulo que a transição
 * pede, sem mexer no canvas, que cobre o palco). Parada no corte, a maquete gira com o arrasto,
 * com limites (limitaArrasto); um clique curto no piso escolhe o cômodo. Sem roda: a página está
 * travada no explorador e o zoom é o mergulho no cômodo.
 */
export function PoseRig({ inicial, apiRef, onPick }: Props) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const pose = useRef<Pose>(copia(inicial))
  const base = useRef<Pose | null>(null)
  const pos = useRef<[number, number, number]>([0, 0, 0])
  const pick = useRef(onPick)
  useLayoutEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    apiRef.current = {
      set(p) {
        pose.current = copia(p)
        invalidate()
      },
      get: () => copia(pose.current),
      arrasto(b) {
        base.current = b ? copia(b) : null
        gl.domElement.style.cursor = b ? 'grab' : ''
        gl.domElement.style.touchAction = b ? 'none' : ''
      },
    }
    return () => {
      apiRef.current = null
    }
  }, [apiRef, gl, invalidate])

  // arrasto com limites e clique no cômodo
  useEffect(() => {
    const el = gl.domElement
    let ativo: { id: number; x: number; y: number; t: number; movido: number } | null = null
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const piso = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const hit = new THREE.Vector3()

    const desce = (e: PointerEvent) => {
      if (!base.current || ativo || (e.pointerType === 'mouse' && e.button !== 0)) return
      ativo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), movido: 0 }
      el.setPointerCapture(e.pointerId)
      el.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      const b = base.current
      if (!ativo || !b || e.pointerId !== ativo.id) return
      const dx = e.clientX - ativo.x
      const dy = e.clientY - ativo.y
      ativo.x = e.clientX
      ativo.y = e.clientY
      ativo.movido += Math.abs(dx) + Math.abs(dy)
      const s = pose.current.s
      const l = limitaArrasto(b.s, s.theta - dx * GIRO, s.phi - dy * GIRO)
      s.theta = l.theta
      s.phi = l.phi
      invalidate()
    }
    const sobe = (e: PointerEvent, cancelou: boolean) => {
      if (!ativo || e.pointerId !== ativo.id) return
      const a = ativo
      ativo = null
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      el.style.cursor = base.current ? 'grab' : ''
      if (cancelou || !base.current || a.movido > CLIQUE || performance.now() - a.t > 450) return
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      if (raycaster.ray.intersectPlane(piso, hit)) {
        const room = roomAtPoint(hit.x, hit.z)
        if (room) pick.current(room)
      }
    }
    const up = (e: PointerEvent) => sobe(e, false)
    const cancel = (e: PointerEvent) => sobe(e, true)
    el.addEventListener('pointerdown', desce)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    return () => {
      el.removeEventListener('pointerdown', desce)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
    }
  }, [gl, camera, invalidate])

  useFrame(() => {
    const p = pose.current
    const w = size.width
    const h = size.height
    camera.setViewOffset(w, h, w / 2 - p.cx, h / 2 - p.cy, w, h)
    sphericalToPosition(p.s, pos.current)
    camera.position.set(pos.current[0], pos.current[1], pos.current[2])
    camera.lookAt(p.s.target[0], p.s.target[1], p.s.target[2])
  }, -1)

  return null
}
