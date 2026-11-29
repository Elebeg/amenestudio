import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { getProject } from '../../src/content/projetos'

const ROOMS = getProject('apartamento-pedra')!.rooms

// Roda no projeto "no-webgl" (Chrome sem WebGL): a reserva do explorador tem de funcionar sozinha. A maquete é a
// imagem fixa do corte (gerada do próprio modelo 3D), inclinada em CSS 3D na entrada; a galeria funciona igual.

const rua = (page: Page) => page.locator('section[data-rua]')

async function entraNoPedra(page: Page) {
  await page.goto('/')
  await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
  await page.keyboard.press('ArrowRight')
  await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 10_000 })
  await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
  // pelo teclado: o alvo da construção em foco abre o card e Enter entra (o caminho do mouse está em rua-projeto.spec)
  // (primeiro teste do projeto, servidor frio: o foco pode chegar antes do alvo assentar; tenta de novo)
  await expect(async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await rua(page).locator('[data-rua-alvo]').focus()
    await expect(rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ })).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await page.keyboard.press('Enter')
  await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto', { timeout: 15_000 })
  await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
}

async function expectFallback(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await entraNoPedra(page)
  await expect(rua(page)).toHaveAttribute('data-maquete', 'imagem')
  await expect(page.locator('[data-maquete3d] canvas')).toHaveCount(0)
  const corte = page.locator('[data-corte-cena] img')
  await expect(corte).toBeVisible()
  await expect.poll(() => corte.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
  await expect(page.locator('[data-pontos-fixos] button')).toHaveCount(ROOMS.length)
  await page.getByRole('button', { name: 'Ver fotos: Living' }).click()
  await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
  await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
  await expect(page.locator('[data-galeria]').getByRole('heading', { level: 3, name: 'Living' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
  await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
}

test.describe('explorador sem 3D', () => {
  test('sem WebGL: a imagem fixa do corte com os pontos, a galeria abre e não há erro', async ({ page }) => {
    await expectFallback(page)
  })

  test('em 375px não há rolagem horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await expectFallback(page)
  })

  test('nenhum chunk do three é pedido sem WebGL, nem ao entrar', async ({ page }) => {
    const three: string[] = []
    page.on('response', async (res) => {
      if (!/\/_next\/static\/chunks\/.+\.js/.test(res.url())) return
      const body = await res.text().catch(() => '')
      if (body.includes('WebGLRenderer') && body.includes('webgl2')) three.push(res.url())
    })
    await entraNoPedra(page)
    await page.waitForTimeout(1000)
    expect(three).toEqual([])
  })
})
