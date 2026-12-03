import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'

// "Ver na rua" (nos ambientes, cena 4): a página sobe até o prédio do Brava (o palco troca enquanto a rua está fora
// da tela, sem corte) e o explorador abre no 12º andar, direto nas fotos.

const rua = (page: Page) => page.locator('section[data-rua]')
/** o link fica na tela presa dos ambientes: rola até o começo da cena (antes de o estúdio subir por cima) */
const verNaRua = async (page: Page) => {
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#ambientes')!.getBoundingClientRect().top + scrollY + 20))
  const ver = page.locator('#ambientes').getByRole('link', { name: /Ver na rua/ })
  await expect(ver).toBeVisible()
  return ver
}

test.describe('ver na rua', () => {
  test('dos ambientes, sobe e abre o explorador no Apartamento Brava', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
    const ver = await verNaRua(page)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000)
    // o palco já está no prédio antes de a rua voltar à tela
    await ver.click()
    await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 2_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    // a página parou dentro da rua, na posição do passo do Brava
    const r = await rua(page).evaluate((el) => el.getBoundingClientRect().top)
    expect(r).toBeLessThanOrEqual(1)
    await expect(page.locator('[data-card-projeto]')).toBeVisible()
    // e volta à rua normalmente
    await page.keyboard.press('Escape')
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua', { timeout: 15_000 })
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // de volta às cenas (medidas refeitas depois de a rua soltar): o trilho prende e anda, a cena dos ambientes prende
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    await page.evaluate(() => {
      const a = document.querySelector<HTMLElement>('#processo [data-area]')!
      window.scrollTo(0, a.getBoundingClientRect().top + scrollY + (a.offsetHeight - innerHeight) * 0.5)
    })
    await expect.poll(() => page.locator('#processo [data-tela]').evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(0)
    await expect
      .poll(() => page.locator('#processo [data-faixa]').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41))
      .toBeLessThan(-300)
    await verNaRua(page)
    await expect.poll(() => page.locator('#ambientes [data-tela]').evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(0)
  })

  test('redimensionar no meio da viagem não congela a rua: chega e o passeio segue com as setas', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
    const ver = await verNaRua(page)
    await ver.click()
    await page.waitForTimeout(350)
    await page.setViewportSize({ width: 1100, height: 700 })
    await page.waitForTimeout(150)
    await page.setViewportSize({ width: 1280, height: 720 })
    // chega (pelo fim da viagem ou pelo tempo-limite) e abre o Brava
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    await page.keyboard.press('Escape')
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
    // a rua não ficou presa na viagem: a seta anda (de volta à vista geral)
    await page.keyboard.press('ArrowLeft')
    await expect(rua(page)).toHaveAttribute('data-foco', 'geral', { timeout: 10_000 })
    await expect(page.locator('html')).not.toHaveClass(/travado/)
  })

  test('com o explorador aberto, "Ver na rua" fecha e para em frente ao prédio (nunca um clique sem efeito)', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
    // o explorador abre pelo próprio "Ver na rua"; o pedido seguinte chega com ele aberto
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('rua:ir', { detail: { projeto: 'apartamento-brava', entrar: true }, cancelable: true })))
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    const atendido = await page.evaluate(
      () => !window.dispatchEvent(new CustomEvent('rua:ir', { detail: { projeto: 'apartamento-brava' }, cancelable: true })),
    )
    expect(atendido).toBe(true)
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // sem `entrar`, o foco vai para o alvo do andar (o card do Brava abre)
    await expect(rua(page).locator('[data-rua-alvo="apartamento-brava"]')).toBeFocused()
    await expect(rua(page).locator('[data-card="apartamento-brava"]')).toBeVisible()
  })

  test('no meio da rolagem do menu, "Ver na rua" interrompe a rolagem e abre o Brava', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
    await expect(rua(page)).toHaveAttribute('data-foco', 'geral')
    // o pedido do "Ver na rua" sai no primeiro quadro da rolagem automática, com a rua ainda na tela
    await page.evaluate(() => {
      const w = window as unknown as { __pedido: { naTela: boolean; atendido: boolean } | null }
      w.__pedido = null
      const sec = document.querySelector('section[data-rua]')!
      const aoRolar = () => {
        if (!document.documentElement.hasAttribute('data-rolagem-auto') || scrollY < 1) return
        removeEventListener('scroll', aoRolar)
        const r = sec.getBoundingClientRect()
        const pedido = new CustomEvent('rua:ir', { detail: { projeto: 'apartamento-brava', entrar: true }, cancelable: true })
        const atendido = !dispatchEvent(pedido)
        w.__pedido = { naTela: r.bottom > 0 && r.top < innerHeight, atendido }
      }
      addEventListener('scroll', aoRolar)
    })
    // "Contato" do topo: a rolagem automática passa pela rua
    await page.locator('[data-site-header] nav > ul').getByRole('link', { name: 'Contato' }).click()
    const lePedido = () => page.evaluate(() => (window as unknown as { __pedido: { naTela: boolean; atendido: boolean } | null }).__pedido)
    await expect.poll(lePedido).not.toBeNull()
    expect(await lePedido()).toEqual({ naTela: true, atendido: true })
    // a rolagem do menu acabou ali e a viagem levou ao Brava, com o explorador aberto
    await expect(page.locator('html')).not.toHaveAttribute('data-rolagem-auto')
    await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 10_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    // a página parou dentro da rua, não no rodapé
    const r = await rua(page).evaluate((el) => {
      const b = el.getBoundingClientRect()
      return { top: b.top, bottom: b.bottom }
    })
    expect(r.top).toBeLessThanOrEqual(1)
    expect(r.bottom).toBeGreaterThan(0)
    await expect(page.locator('[data-card-projeto]')).toBeVisible()
  })

  test('com movimento reduzido vai direto (sem viagem longa) e também abre', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const ver = await verNaRua(page)
    await ver.click()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await ctx.close()
  })

  test('sem JavaScript é uma âncora para a rua', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false })
    const page = await ctx.newPage()
    await page.goto('/')
    await expect(page.locator('#ambientes').getByRole('link', { name: /Ver na rua/ })).toHaveAttribute('href', '/#casa')
    await ctx.close()
  })
})
