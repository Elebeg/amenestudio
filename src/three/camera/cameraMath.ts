import type { RoomId } from '@/content/projetos'
import { APARTMENT, footprint, type Apartment, type Rect, type RoomLayout } from '@/three/apartment/layout'

/**
 * Matemática pura da câmera orbital da maquete (sem three/DOM, testável no Node).
 * Convenção esférica: posição = alvo + r · (sen φ · sen θ, cos φ, sen φ · cos θ),
 * com φ medido a partir da vertical e θ em torno do eixo Y (θ = 0 olha do sul).
 */

export type Spherical = { target: [number, number, number]; r: number; theta: number; phi: number }
export type ViewId = 'overview' | RoomId
export type HouseState = { view: ViewId; lighting: 'manha' | 'noite'; panelOpen: boolean }

export const PHI_MIN = 0.15
export const PHI_MAX = 1.45
export const R_MIN = 4
export const R_MAX = 55
/** Duração do voo até um cômodo (s). */
export const FLIGHT_SECONDS = 1.6
/** Auto-rotação na visão geral (rad/s) e espera sem interação antes de começar (ms). */
export const AUTO_ROTATE_SPEED = 0.06
export const AUTO_ROTATE_IDLE_MS = 7000

const TAU = Math.PI * 2

export const clampPhi = (phi: number) => Math.min(PHI_MAX, Math.max(PHI_MIN, phi))
export const clampRadius = (r: number) => Math.min(R_MAX, Math.max(R_MIN, r))

/** O ângulo equivalente a `to` (módulo 2π) mais próximo de `from`: o voo segue o caminho curto. */
export function shortestTheta(from: number, to: number): number {
  const d = (((to - from + Math.PI) % TAU) + TAU) % TAU - Math.PI
  return from + d
}

/** Interpolação com extremos exatos (k = 0 → a, k = 1 → b com θ pelo caminho curto). */
export function lerpSpherical(a: Spherical, b: Spherical, k: number): Spherical {
  return lerpSphericalInto({ target: [0, 0, 0], r: 0, theta: 0, phi: 0 }, a, b, k)
}

/** Mesma interpolação escrevendo em `out` (sem alocar: usada a cada quadro dos voos). */
export function lerpSphericalInto(out: Spherical, a: Spherical, b: Spherical, k: number): Spherical {
  const j = 1 - k
  out.target[0] = a.target[0] * j + b.target[0] * k
  out.target[1] = a.target[1] * j + b.target[1] * k
  out.target[2] = a.target[2] * j + b.target[2] * k
  out.r = a.r * j + b.r * k
  out.theta = a.theta * j + shortestTheta(a.theta, b.theta) * k
  out.phi = a.phi * j + b.phi * k
  return out
}

export function easeInOutCubic(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/** Parede externa voltada para a câmera (normal · direção > 0,3) cai para 15%. */
export function wallOpacity(normal: [number, number], camDirXZ: [number, number]): number {
  return normal[0] * camDirXZ[0] + normal[1] * camDirXZ[1] > 0.3 ? 0.15 : 1
}

/** Posição da câmera para um estado esférico (escreve em `out`, sem alocar). */
export function sphericalToPosition(s: Spherical, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const sp = Math.sin(s.phi)
  out[0] = s.target[0] + s.r * sp * Math.sin(s.theta)
  out[1] = s.target[1] + s.r * Math.cos(s.phi)
  out[2] = s.target[2] + s.r * sp * Math.cos(s.theta)
  return out
}

/** Cômodo cujo retângulo contém o ponto (x, z) do piso, ou null. */
export function roomAtPoint(x: number, z: number, rooms: readonly RoomLayout[] = APARTMENT.rooms): RoomId | null {
  for (const r of rooms) {
    if (x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1) return r.id
  }
  return null
}

// ── enquadramentos (derivados da planta, nunca de coordenadas fixas) ────────

/** O que os enquadramentos precisam da planta (a planta real ou uma sintética nos testes). */
export type PlanLike = {
  rooms: readonly RoomLayout[]
  areas: readonly { rect: Rect }[]
  varanda?: { rect: Rect }
}

const planFootprint = (a: PlanLike): Rect => footprint(a as unknown as Apartment)

/** Retângulo do "terreno" da maquete: a planta mais a varanda em balanço. */
export function siteBounds(a: PlanLike = APARTMENT): Rect {
  const f = planFootprint(a)
  const v = a.varanda?.rect
  if (!v) return f
  return { x0: Math.min(f.x0, v.x0), z0: Math.min(f.z0, v.z0), x1: Math.max(f.x1, v.x1), z1: Math.max(f.z1, v.z1) }
}

/** r 27 enquadrava a planta estimada de 17 × 10,4 m (diagonal ≈ 19,9 m): mantém a proporção. */
const OVERVIEW_R_PER_M = 27 / Math.hypot(17, 10.4)

/** Visão geral: de nordeste, centrada no terreno (planta + varanda), raio proporcional à diagonal. */
export function overviewView(a: PlanLike = APARTMENT): Spherical {
  const b = siteBounds(a)
  return {
    target: [(b.x0 + b.x1) / 2, 0.4, (b.z0 + b.z1) / 2],
    r: clampRadius(OVERVIEW_R_PER_M * Math.hypot(b.x1 - b.x0, b.z1 - b.z0)),
    theta: Math.PI - 0.62,
    phi: 0.95,
  }
}

/** Abaixo desta maior dimensão (m) o cômodo é visto bem mais de cima (paredes de 2,7 m escondem o piso). */
const SMALL_ROOM = 2.6
/** Inclinação lateral (em unidades da tangente) quando o cômodo toca uma única fachada. */
const SKEW = 0.46
const EDGE_EPS = 1e-4

/** Ajustes finos opcionais por cômodo (aplicados sobre o enquadramento derivado). */
export const VIEW_OVERRIDES: Partial<Record<RoomId, Partial<Omit<Spherical, 'target'>>>> = {}

/**
 * Enquadramento de um cômodo a partir do seu retângulo: alvo no centro, raio proporcional ao
 * tamanho, φ ≈ 0,68. A câmera fica do lado das fachadas que o retângulo REALMENTE toca (borda
 * igual à da planta), onde a parede externa some: num canto, na bissetriz; numa só fachada,
 * levemente inclinada para fora da planta. Cômodos internos (sem fachada) ou pequenos ganham
 * uma vista quase de cima.
 */
export function viewFor(room: RoomLayout, f: Rect = planFootprint(APARTMENT)): Spherical {
  const { x0, x1, z0, z1 } = room.rect
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const dim = Math.max(x1 - x0, z1 - z0)
  const on = (a: number, b: number) => Math.abs(a - b) < EDGE_EPS
  // soma das normais externas das fachadas tocadas (n = −z, s = +z, w = −x, e = +x)
  let dx = (on(x1, f.x1) ? 1 : 0) - (on(x0, f.x0) ? 1 : 0)
  let dz = (on(z1, f.z1) ? 1 : 0) - (on(z0, f.z0) ? 1 : 0)
  const exterior = dx !== 0 || dz !== 0
  if (exterior && (dx === 0 || dz === 0)) {
    // uma fachada só: inclina para o lado de fora da planta, ao longo da fachada
    if (dx === 0) dx = SKEW * (cx >= (f.x0 + f.x1) / 2 ? 1 : -1)
    else dz = SKEW * (cz >= (f.z0 + f.z1) / 2 ? 1 : -1)
  }
  const base: Spherical =
    !exterior || dim < SMALL_ROOM
      ? {
          target: [cx, 1.0, cz],
          r: clampRadius(6),
          theta: exterior ? Math.atan2(dx, dz) : Math.PI - 0.35,
          phi: 0.36,
        }
      : { target: [cx, 0.5, cz], r: clampRadius(Math.max(8.5, dim * 1.9)), theta: Math.atan2(dx, dz), phi: 0.68 }
  const o = VIEW_OVERRIDES[room.id]
  if (!o) return base
  return { ...base, ...o, r: clampRadius(o.r ?? base.r), phi: clampPhi(o.phi ?? base.phi) }
}

export function buildViews(a: PlanLike): Record<ViewId, Spherical> {
  const f = planFootprint(a)
  const views = { overview: overviewView(a) } as Record<ViewId, Spherical>
  for (const r of a.rooms) views[r.id] = viewFor(r, f)
  return views
}

export const VIEWS: Record<ViewId, Spherical> = buildViews(APARTMENT)

// ── poses do explorador da rua (câmera guiada, com o centro óptico em qualquer ponto da tela) ──

/** Campo de visão vertical da câmera da maquete (graus); o mesmo do Canvas. */
export const FOV = 35

/**
 * Pose da câmera no explorador: o estado esférico mais o ponto da tela (px do palco) em que o alvo
 * aparece. O canvas cobre o palco inteiro; (cx, cy) desloca o centro óptico (setViewOffset), como o
 * quadro virtual do maquete3d.js do Arbo: a maquete cai no retângulo que a transição pede.
 */
export type Pose = { s: Spherical; cx: number; cy: number }
export type Tela = { w: number; h: number }
export type Area = { x: number; y: number; w: number; h: number }
type P3 = readonly [number, number, number]

const focal = (vp: Tela) => vp.h / 2 / Math.tan((FOV * Math.PI) / 360)

/** Ponto 3D → px do palco (null atrás da câmera). Mesma convenção do lookAt do three (alto = +y). */
export function projeta(p: Pose, q: P3, vp: Tela): [number, number] | null {
  const [px, py, pz] = sphericalToPosition(p.s)
  const [tx, ty, tz] = p.s.target
  let fx = tx - px
  let fy = ty - py
  let fz = tz - pz
  const fl = Math.hypot(fx, fy, fz) || 1
  fx /= fl
  fy /= fl
  fz /= fl
  // direita = frente × alto; alto da câmera = direita × frente
  let rx = -fz
  let rz = fx
  const rl = Math.hypot(rx, rz) || 1
  rx /= rl
  rz /= rl
  const ux = -rz * fy
  const uy = rz * fx - rx * fz
  const uz = rx * fy
  const vx = q[0] - px
  const vy = q[1] - py
  const vz = q[2] - pz
  const z = vx * fx + vy * fy + vz * fz
  if (z <= 1e-6) return null
  const k = focal(vp) / z
  return [p.cx + (vx * rx + vz * rz) * k, p.cy - (vx * ux + vy * uy + vz * uz) * k]
}

/** Os 8 cantos da maquete (terreno com a varanda, do piso ao topo das paredes). */
export function cantosMaquete(a: PlanLike & { height?: number } = APARTMENT): P3[] {
  const b = siteBounds(a)
  const h = a.height ?? 2.7
  const out: P3[] = []
  for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) for (const y of [0, h]) out.push([x, y, z])
  return out
}

/** Caixa (px) dos pontos projetados. */
export function caixaNaTela(p: Pose, vp: Tela, pts: readonly P3[] = cantosMaquete()) {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const q of pts) {
    const s = projeta(p, q, vp)
    if (!s) continue
    x0 = Math.min(x0, s[0])
    x1 = Math.max(x1, s[0])
    y0 = Math.min(y0, s[1])
    y1 = Math.max(y1, s[1])
  }
  return { x0, y0, x1, y1 }
}

/**
 * Ajusta o raio e o centro óptico para os pontos caberem na área, centrados (a direção do olhar
 * fica a de `s`). Iterativo: em perspectiva o tamanho na tela não é exatamente 1/r.
 */
export function encaixaPose(s: Spherical, pts: readonly P3[], area: Area, vp: Tela): Pose {
  let p: Pose = { s: { ...s, target: [...s.target] as Spherical['target'] }, cx: area.x + area.w / 2, cy: area.y + area.h / 2 }
  for (let i = 0; i < 8; i++) {
    const c = caixaNaTela(p, vp, pts)
    const k = Math.max((c.x1 - c.x0) / area.w, (c.y1 - c.y0) / area.h)
    const dx = area.x + area.w / 2 - (c.x0 + c.x1) / 2
    const dy = area.y + area.h / 2 - (c.y0 + c.y1) / 2
    p = { s: { ...p.s, r: p.s.r * k }, cx: p.cx + dx, cy: p.cy + dy }
    if (Math.abs(k - 1) < 1e-4 && Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) break
  }
  return p
}

/** Elevação da câmera na pose de frente (rad acima da horizontal): quase o olhar da rua. */
const ELEVACAO_FRENTE = 0.07

/**
 * Pose "de frente": a câmera na rua, olhando a fachada norte, com a varanda (o trecho da fachada que a
 * imagem de perto mostra: living e jantar atrás do vidro) ocupando `ret.w` px e centrada em `ret`. É onde a
 * maquete dissolve sobre a imagem de perto. Sem varanda, a fachada inteira.
 */
export function poseFrente(ret: Area, vp: Tela, a: PlanLike & { height?: number } = APARTMENT): Pose {
  const f = planFootprint(a)
  const v = a.varanda?.rect
  const x0 = v ? v.x0 : f.x0
  const x1 = v ? v.x1 : f.x1
  const h = a.height ?? 2.7
  const phi = Math.PI / 2 - ELEVACAO_FRENTE
  // profundidade do alvo (= r) para a largura do trecho, na altura do alvo, valer `ret.w` px
  const d = ((x1 - x0) * focal(vp)) / ret.w
  return {
    s: { target: [(x0 + x1) / 2, h / 2, f.z0], r: d, theta: Math.PI, phi },
    cx: ret.x + ret.w / 2,
    cy: ret.y + ret.h / 2,
  }
}

/** A vista do corte: a vista geral da maquete encaixada na área livre (ao lado do card). */
export function poseCorte(area: Area, vp: Tela): Pose {
  return encaixaPose(VIEWS.overview, cantosMaquete(), area, vp)
}

/** O mergulho termina aqui: o enquadramento do cômodo (viewFor), centrado na tela, preenchendo-a. */
export function poseComodo(id: RoomId, vp: Tela, margem = 0.06): Pose {
  const room = APARTMENT.rooms.find((r) => r.id === id)
  const s = VIEWS[id] ?? VIEWS.overview
  if (!room) return poseCorte({ x: 0, y: 0, w: vp.w, h: vp.h }, vp)
  const { x0, x1, z0, z1 } = room.rect
  const pts: P3[] = [
    [x0, 0, z0],
    [x1, 0, z0],
    [x0, 0, z1],
    [x1, 0, z1],
  ]
  const mx = vp.w * margem
  const my = vp.h * margem
  const p = encaixaPose(s, pts, { x: mx, y: my, w: vp.w - 2 * mx, h: vp.h - 2 * my }, vp)
  // o centro do cômodo no centro da tela (o encaixe centra a caixa, não o alvo)
  return { s: p.s, cx: vp.w / 2, cy: vp.h / 2 }
}

/** Interpolação entre poses (θ pelo caminho curto); pontas exatas. */
export function interpolaPose(a: Pose, b: Pose, u: number): Pose {
  if (u <= 0) return a
  return { s: lerpSpherical(a.s, b.s, Math.min(1, u)), cx: a.cx + (b.cx - a.cx) * u, cy: a.cy + (b.cy - a.cy) * u }
}

/** Limites do arrasto em volta da pose do corte (rad). */
export const ARRASTO = { theta: 0.5, phiAcima: 0.35, phiAbaixo: 0.3, phiMax: 1.3 }

export function limitaArrasto(base: Spherical, theta: number, phi: number): { theta: number; phi: number } {
  const t = Math.min(base.theta + ARRASTO.theta, Math.max(base.theta - ARRASTO.theta, theta))
  const lo = Math.max(PHI_MIN, base.phi - ARRASTO.phiAcima)
  const hi = Math.min(ARRASTO.phiMax, base.phi + ARRASTO.phiAbaixo)
  return { theta: t, phi: Math.min(hi, Math.max(lo, phi)) }
}
