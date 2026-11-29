import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'

// R4 · "Ver na rua" na lista de projetos: a página sobe até a construção (o palco troca enquanto a rua está fora da
// tela, sem corte) e o explorador abre no Pedra. Sem WebGL utilizável aqui: a maquete é a imagem fixa do corte.

const rua = (page: Page) => page.locator('section[data-rua]')

test.describe('ver na rua', () => {
  test('da lista de projetos, sobe e abre o explorador no Apartamento Pedra', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    const ver = page.locator('#projetos').getByRole('link', { name: /Ver na rua/ })
    await ver.scrollIntoViewIfNeeded()
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000)
    // o palco já está na construção antes de a rua voltar à tela
    await ver.click()
    await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 2_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    // a página parou dentro da rua, na posição do passo do Pedra
    const r = await rua(page).evaluate((el) => el.getBoundingClientRect().top)
    expect(r).toBeLessThanOrEqual(1)
    await expect(page.locator('[data-card-projeto]')).toBeVisible()
    // e volta à rua normalmente
    await page.keyboard.press('Escape')
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua', { timeout: 15_000 })
    await expect(page.locator('html')).not.toHaveClass(/travado/)
  })

  test('com movimento reduzido vai direto (sem viagem longa) e também abre', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const ver = page.locator('#projetos').getByRole('link', { name: /Ver na rua/ })
    await ver.scrollIntoViewIfNeeded()
    await ver.click()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'projeto', { timeout: 15_000 })
    await ctx.close()
  })

  test('sem JavaScript é uma âncora para a rua', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false })
    const page = await ctx.newPage()
    await page.goto('/')
    await expect(page.locator('#projetos').getByRole('link', { name: /Ver na rua/ })).toHaveAttribute('href', '/#casa')
    await ctx.close()
  })
})
