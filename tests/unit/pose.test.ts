import { describe, it, expect } from 'vitest'
import {
  FOV,
  VIEWS,
  caixaNaTela,
  encaixaPose,
  interpolaPose,
  limitaArrasto,
  poseComodo,
  poseCorte,
  poseFrente,
  projeta,
  siteBounds,
  type Pose,
} from '@/three/camera/cameraMath'
import { APARTMENT, footprint } from '@/three/apartment/layout'

const vp = { w: 1456, h: 840 }
const f = footprint(APARTMENT)

describe('projeta', () => {
  it('o alvo cai exatamente no centro óptico (cx, cy)', () => {
    const p: Pose = { s: VIEWS.overview, cx: 400, cy: 300 }
    const [x, y] = projeta(p, VIEWS.overview.target, vp)!
    expect(x).toBeCloseTo(400, 6)
    expect(y).toBeCloseTo(300, 6)
  })

  it('de frente (θ = π, φ = π/2), um metro na fachada vale H / (2 d tan(fov/2)) px', () => {
    const d = 20
    const p: Pose = { s: { target: [0, 1, f.z0], r: d, theta: Math.PI, phi: Math.PI / 2 }, cx: 700, cy: 400 }
    const [xa] = projeta(p, [0, 1, f.z0], vp)!
    const [xb] = projeta(p, [1, 1, f.z0], vp)!
    const esperado = vp.h / (2 * d * Math.tan((FOV * Math.PI) / 360))
    // olhando do norte (−z) para o sul, +x (leste) fica à ESQUERDA da tela
    expect(Math.abs(xb - xa)).toBeCloseTo(esperado, 6)
    expect(xb).toBeLessThan(xa)
  })

  it('ponto atrás da câmera: null', () => {
    const p: Pose = { s: { target: [0, 0, 0], r: 5, theta: 0, phi: Math.PI / 2 }, cx: 0, cy: 0 }
    expect(projeta(p, [0, 0, 20], vp)).toBeNull()
  })
})

describe('poseFrente', () => {
  it('a varanda (o trecho da imagem de perto) ocupa a largura do retângulo, centrada nele', () => {
    const ret = { x: 300, y: 200, w: 800, h: 300 }
    const p = poseFrente(ret, vp)
    const y = APARTMENT.height / 2
    const v = APARTMENT.varanda.rect
    const [xe] = projeta(p, [v.x0, y, f.z0], vp)!
    const [xd] = projeta(p, [v.x1, y, f.z0], vp)!
    expect(Math.abs(xd - xe)).toBeCloseTo(ret.w, 0)
    expect((xd + xe) / 2).toBeCloseTo(ret.x + ret.w / 2, 0)
    expect(p.cy).toBeCloseTo(ret.y + ret.h / 2, 6)
    // olha da rua (norte, −z), quase na horizontal
    expect(p.s.theta).toBeCloseTo(Math.PI, 6)
    expect(p.s.phi).toBeGreaterThan(1.35)
  })
})

describe('encaixaPose / poseCorte', () => {
  const area = { x: 48, y: 110, w: 900, h: 640 }

  it('a caixa da maquete cabe na área, centrada, ocupando pelo menos um lado quase inteiro', () => {
    const p = poseCorte(area, vp)
    const c = caixaNaTela(p, vp)
    expect(c.x0).toBeGreaterThanOrEqual(area.x - 1)
    expect(c.x1).toBeLessThanOrEqual(area.x + area.w + 1)
    expect(c.y0).toBeGreaterThanOrEqual(area.y - 1)
    expect(c.y1).toBeLessThanOrEqual(area.y + area.h + 1)
    const cheio = Math.max((c.x1 - c.x0) / area.w, (c.y1 - c.y0) / area.h)
    expect(cheio).toBeGreaterThan(0.95)
    expect((c.x0 + c.x1) / 2).toBeCloseTo(area.x + area.w / 2, 0)
    expect((c.y0 + c.y1) / 2).toBeCloseTo(area.y + area.h / 2, 0)
  })

  it('o corte é a vista geral da maquete (mesmo θ e φ)', () => {
    const p = poseCorte(area, vp)
    expect(p.s.theta).toBeCloseTo(VIEWS.overview.theta, 6)
    expect(p.s.phi).toBeCloseTo(VIEWS.overview.phi, 6)
  })

  it('área menor = câmera mais longe', () => {
    const grande = poseCorte(area, vp)
    const pequena = poseCorte({ ...area, w: area.w / 2, h: area.h / 2 }, vp)
    expect(pequena.s.r).toBeGreaterThan(grande.s.r * 1.5)
  })

  it('encaixa qualquer conjunto de pontos', () => {
    const b = siteBounds()
    const pts: [number, number, number][] = [
      [b.x0, 0, b.z0],
      [b.x1, 0, b.z1],
    ]
    const p = encaixaPose(VIEWS.overview, pts, { x: 0, y: 0, w: 600, h: 400 }, vp)
    for (const q of pts) {
      const [x, y] = projeta(p, q, vp)!
      expect(x).toBeGreaterThanOrEqual(-1)
      expect(x).toBeLessThanOrEqual(601)
      expect(y).toBeGreaterThanOrEqual(-1)
      expect(y).toBeLessThanOrEqual(401)
    }
  })
})

describe('poseComodo', () => {
  it('olha para o centro do cômodo, centrado na tela', () => {
    const living = APARTMENT.rooms.find((r) => r.id === 'living')!
    const p = poseComodo('living', vp)
    const cx = (living.rect.x0 + living.rect.x1) / 2
    const cz = (living.rect.z0 + living.rect.z1) / 2
    expect(p.s.target[0]).toBeCloseTo(cx, 6)
    expect(p.s.target[2]).toBeCloseTo(cz, 6)
    const [x, y] = projeta(p, [cx, p.s.target[1], cz], vp)!
    expect(x).toBeCloseTo(vp.w / 2, 0)
    expect(y).toBeCloseTo(vp.h / 2, 0)
    // bem mais perto que a vista do corte
    expect(p.s.r).toBeLessThan(poseCorte({ x: 0, y: 0, w: vp.w, h: vp.h }, vp).s.r)
  })
})

describe('interpolaPose', () => {
  const a: Pose = { s: { target: [0, 0, 0], r: 30, theta: 3, phi: 1.5 }, cx: 100, cy: 100 }
  const b: Pose = { s: { target: [2, 1, 2], r: 10, theta: -3, phi: 0.9 }, cx: 500, cy: 300 }
  it('pontas exatas', () => {
    expect(interpolaPose(a, b, 0)).toEqual(a)
    const fim = interpolaPose(a, b, 1)
    expect(fim.cx).toBe(500)
    expect(fim.s.r).toBeCloseTo(10, 9)
    expect(fim.s.phi).toBeCloseTo(0.9, 9)
  })
  it('θ pelo caminho curto (3 → −3 passa por π)', () => {
    const m = interpolaPose(a, b, 0.5)
    expect(Math.abs(Math.cos(m.s.theta) - Math.cos(Math.PI))).toBeLessThan(0.01)
  })
})

describe('limitaArrasto', () => {
  const base = VIEWS.overview
  it('o giro fica no limite em volta da pose do corte', () => {
    const l = limitaArrasto(base, base.theta + 5, base.phi - 5)
    expect(l.theta).toBeCloseTo(base.theta + 0.5, 6)
    expect(l.phi).toBeGreaterThanOrEqual(0.15)
    expect(l.phi).toBeCloseTo(Math.max(0.15, base.phi - 0.35), 6)
    const m = limitaArrasto(base, base.theta - 5, base.phi + 5)
    expect(m.theta).toBeCloseTo(base.theta - 0.5, 6)
    expect(m.phi).toBeLessThanOrEqual(1.3)
  })
  it('dentro do limite, não mexe', () => {
    const l = limitaArrasto(base, base.theta + 0.1, base.phi + 0.1)
    expect(l.theta).toBeCloseTo(base.theta + 0.1, 9)
    expect(l.phi).toBeCloseTo(base.phi + 0.1, 9)
  })
})
