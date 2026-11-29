import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { getProject } from '../../src/content/projetos'

const ROOMS = getProject('apartamento-pedra')!.rooms

// A maquete 3D dentro do explorador da rua (estado `projeto`). Roda no projeto "webgl" (playwright.config):
// chromium com SwiftShader para o canvas renderizar; `?maquete=1` força o 3D (o SwiftShader contaria como
// aparelho fraco). O movimento reduzido do projeto é desligado aqui: com ele a maquete é a imagem fixa.

const rua = (page: Page) => page.locator('section[data-rua]')

async function entraNoPedra(page: Page) {
  await page.goto('/?maquete=1')
  await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
  await page.keyboard.press('ArrowRight')
  await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 20_000 })
  await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 20_000 })
  await rua(page).locator('[data-rua-alvo]').focus()
  await rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ }).click()
  // SwiftShader: compilar os shaders da maquete prende a página por vários segundos no meio da entrada
  await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto', { timeout: 90_000 })
  await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 90_000 })
}

// WebGL por software (SwiftShader) é pesado: com vários workers a entrada passa dos 90 s. Os testes deste arquivo
// rodam um após o outro (serial); em máquina carregada, rode o arquivo com --workers=1.
test.describe.configure({ mode: 'serial' })

test.describe('explorador: maquete 3D', () => {
  test.use({ reducedMotion: 'no-preference' })
  // um canvas por vez: WebGL por software é pesado
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(240_000)

  test('a maquete 3D entra (por dissolve, se chegar depois) e cada cômodo tem um ponto que abre a galeria', async ({ page }) => {
    await entraNoPedra(page)
    await expect(rua(page)).toHaveAttribute('data-maquete', '3d', { timeout: 90_000 })
    await expect(page.locator('[data-maquete3d] canvas')).toBeVisible()
    await expect(page.locator('button[data-room-label]')).toHaveCount(ROOMS.length)
    await page.locator('button[data-room-label="living"]').click()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 60_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 60_000 })
    await expect(page.locator('[data-galeria]').getByRole('heading', { level: 3, name: 'Living' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 60_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto')
    await expect(page.locator('[data-card-projeto] [data-comodo="living"]')).toBeFocused()
  })

  test('arrastar a maquete gira sem rolar a página; a roda não tira o palco do lugar', async ({ page }) => {
    await entraNoPedra(page)
    await expect(rua(page)).toHaveAttribute('data-maquete', '3d', { timeout: 90_000 })
    const canvas = page.locator('[data-maquete3d] canvas')
    const box = (await canvas.boundingBox())!
    const y0 = await page.evaluate(() => scrollY)
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.55, { steps: 6 })
    await page.mouse.up()
    await page.mouse.wheel(0, 800)
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => scrollY)).toBe(y0)
    await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto')
  })
})
