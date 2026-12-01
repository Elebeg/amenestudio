import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'

// As últimas cenas: o estúdio (janelas que se fundem), as perguntas (sanfona) e o convite com o rodapé.

const topoDe = (page: Page, sel: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top + scrollY, sel)
/** rola em passos (os gatilhos `once` do caminho disparam como numa rolagem de verdade) */
async function rola(page: Page, y: number) {
  const de = await page.evaluate(() => scrollY)
  const n = Math.max(1, Math.ceil(Math.abs(y - de) / 500))
  for (let i = 1; i <= n; i++) {
    await page.evaluate((v) => window.scrollTo(0, v), de + ((y - de) * i) / n)
    await page.waitForTimeout(20)
  }
}
const caixa = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect()
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }
  }, sel)

test.describe('cena 5 · estúdio', () => {
  test('computador: as janelas sobem em alturas diferentes, se fundem e a foto toma a tela; depois "Amene" e o texto', async ({ page }) => {
    await page.goto('/')
    const H = await page.evaluate(() => innerHeight)
    const W = await page.evaluate(() => innerWidth)
    const est = await topoDe(page, '#estudio')
    const titulo = page.locator('#estudio h2')

    // subindo: as duas janelas em alturas diferentes, separadas por uma fresta; o texto ainda não aparece
    await rola(page, est - H * 0.4)
    await expect.poll(async () => Math.abs((await caixa(page, '[data-janela="e"]')).top - (await caixa(page, '[data-janela="d"]')).top)).toBeGreaterThan(80)
    const [e0, d0] = [await caixa(page, '[data-janela="e"]'), await caixa(page, '[data-janela="d"]')]
    expect(d0.left - e0.right).toBeGreaterThan(4)
    expect(await titulo.evaluate((el) => getComputedStyle(el).opacity)).toBe('0')
    // a tela do estúdio é presa, o gatilho é a seção
    expect(await page.locator('#estudio [data-tela]').evaluate((el) => getComputedStyle(el).position)).toBe('sticky')

    // fundidas: mesma altura e encostadas (uma janela só), a foto da direita já é a da esquerda
    await rola(page, est + H * 0.55)
    await expect.poll(async () => Math.abs((await caixa(page, '[data-janela="e"]')).top - (await caixa(page, '[data-janela="d"]')).top)).toBeLessThan(2)
    const [e1, d1] = [await caixa(page, '[data-janela="e"]'), await caixa(page, '[data-janela="d"]')]
    expect(Math.abs(d1.left - e1.right)).toBeLessThan(2)
    expect(Number(await page.locator('[data-img="some"]').evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(0.05)

    // a foto toma a tela inteira (e passa dela em cima: nenhuma faixa de fundo no topo)
    await rola(page, est + H * 1.85)
    await expect.poll(async () => (await caixa(page, '[data-moldura]')).width).toBeGreaterThan(W * 1.02)
    const m = await caixa(page, '[data-moldura]')
    expect(m.top).toBeLessThan(0)
    expect(m.bottom).toBeGreaterThan(H)
    expect(m.left).toBeLessThanOrEqual(0)
    expect(m.right).toBeGreaterThanOrEqual(W)
    expect(m.height).toBeGreaterThan(H * 1.1)
    // "Amene" ocupa a largura e entra inteiro (divisão desfeita); depois o texto, a ficha e o botão
    await expect.poll(() => titulo.evaluate((el) => getComputedStyle(el).opacity), { timeout: 5_000 }).toBe('1')
    expect((await caixa(page, '#estudio h2')).width).toBeGreaterThan(W * 0.85)
    const botao = page.getByRole('link', { name: 'Conversar com o estúdio' })
    await expect(botao).toHaveAttribute('href', '#contato')
    await expect.poll(() => botao.evaluate((el) => getComputedStyle(el).opacity), { timeout: 5_000 }).toBe('1')
    await expect.poll(() => page.locator('#estudio .rv-letra, #estudio .rv-linha').count(), { timeout: 5_000 }).toBe(0)
    await expect(page.locator('#estudio dl')).toContainText('Santa Catarina')
  })

  test('movimento reduzido: a foto com o texto, sem janelas e sem prender, tudo visível', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    await page.locator('#estudio').scrollIntoViewIfNeeded()
    expect(await page.locator('#estudio [data-tela]').evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky')
    expect(await page.locator('[data-moldura]').evaluate((el) => getComputedStyle(el).display)).toBe('none')
    for (const o of await page.locator('#estudio [data-entrada]').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))) expect(o).toBe('1')
    await ctx.close()
  })
})

test.describe('cena 6 · perguntas', () => {
  test('sanfona: um aberto por vez, + vira ×, teclado', async ({ page }) => {
    await page.goto('/')
    const cena = page.locator('#perguntas')
    const botoes = cena.locator('[data-pergunta]')
    expect(await botoes.count()).toBeGreaterThanOrEqual(4)
    await cena.scrollIntoViewIfNeeded()
    // o primeiro começa aberto; os outros fechados (e o conteúdo fechado fora do foco e da árvore de acessibilidade)
    await expect(botoes.nth(0)).toHaveAttribute('aria-expanded', 'true')
    await expect(botoes.nth(1)).toHaveAttribute('aria-expanded', 'false')
    const id1 = await botoes.nth(1).getAttribute('aria-controls')
    await expect(page.locator(`[id="${id1}"]`)).toHaveAttribute('inert', '')
    // abrir o segundo fecha o primeiro
    await botoes.nth(1).click()
    await expect(botoes.nth(1)).toHaveAttribute('aria-expanded', 'true')
    await expect(botoes.nth(0)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator(`[id="${id1}"]`)).not.toHaveAttribute('inert', '')
    await expect.poll(() => page.locator(`[id="${id1}"]`).evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(40)
    // o + gira 45° (vira ×)
    await expect
      .poll(() => botoes.nth(1).locator('span').evaluate((el) => Math.round((Math.atan2(new DOMMatrix(getComputedStyle(el).transform).b, new DOMMatrix(getComputedStyle(el).transform).a) * 180) / Math.PI)))
      .toBe(45)
    // clicar de novo fecha (nenhum aberto)
    await botoes.nth(1).click()
    await expect(cena.locator('[aria-expanded="true"]')).toHaveCount(0)
    // teclado: ↓ passa o foco, Enter abre, End vai ao último, ↓ dá a volta
    await botoes.nth(0).focus()
    await page.keyboard.press('ArrowDown')
    await expect(botoes.nth(1)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(botoes.nth(1)).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('End')
    const n = await botoes.count()
    await expect(botoes.nth(n - 1)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(botoes.nth(0)).toBeFocused()
    await page.keyboard.press('Space')
    await expect(botoes.nth(0)).toHaveAttribute('aria-expanded', 'true')
    await expect(botoes.nth(1)).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('cena 7 · convite e rodapé', () => {
  test('o convite se recolhe numa moldura enquanto o rodapé sobe; formulário, Instagram e "Voltar ao topo"', async ({ page }) => {
    await page.goto('/')
    const H = await page.evaluate(() => innerHeight)
    const rod = await topoDe(page, 'footer')
    const escala = () => page.locator('[data-fecho-recorte]').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)
    await rola(page, rod - H * 1.1)
    await expect.poll(escala).toBeGreaterThan(0.98)
    await rola(page, rod - H * 0.1)
    await expect.poll(escala).toBeLessThan(0.6)
    // a foto dentro desencolhe na mesma proporção: fica parada e sem deformar
    const vista = await page.evaluate(() => {
      const a = new DOMMatrix(getComputedStyle(document.querySelector('[data-fecho-recorte]')!).transform)
      const b = new DOMMatrix(getComputedStyle(document.querySelector('[data-fecho-foto]')!).transform)
      return { x: a.a * b.a, y: a.d * b.d }
    })
    expect(vista.x).toBeCloseTo(1, 2)
    expect(vista.y).toBeCloseTo(1, 2)
    // o rodapé acendeu
    await expect.poll(() => page.locator('[data-rodape-corpo]').evaluate((el) => getComputedStyle(el).opacity)).toBe('1')

    const contato = page.locator('footer #contato')
    await expect(contato.locator('form')).toHaveCount(1)
    await expect(contato.getByLabel('Nome')).toBeVisible()
    await expect(contato.getByRole('link', { name: /Instagram/ })).toHaveAttribute('href', /instagram\.com\/amenestudio/)
    await expect(page.locator('footer')).toContainText('Imagens meramente ilustrativas')
    await expect(contato.locator('h2')).toHaveText('Conte um pouco da sua casa')
    await expect.poll(() => contato.locator('h2').evaluate((el) => getComputedStyle(el).opacity), { timeout: 5_000 }).toBe('1')

    // "Voltar ao topo" volta ao começo
    await rola(page, await page.evaluate(() => document.documentElement.scrollHeight))
    await page.getByRole('link', { name: 'Voltar ao topo' }).click()
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5_000 }).toBeLessThan(5)
  })

  test('fora da home o rodapé não sobe por baixo de nada (a home guardada pelo Next não conta)', async ({ page }) => {
    await page.goto('/')
    expect(await page.locator('footer').evaluate((el) => getComputedStyle(el).marginTop)).not.toBe('0px')
    await page.locator('footer a[href="/projetos/apartamento-brava"]').click()
    await expect(page).toHaveURL(/projetos\/apartamento-brava/)
    await expect.poll(() => page.locator('footer').evaluate((el) => getComputedStyle(el).marginTop)).toBe('0px')
    await expect(page.locator('footer #contato form')).toHaveCount(1)
    expect(await page.locator('[data-rodape-corpo]').evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  })

  test('a âncora "Contato" do topo leva ao formulário já aceso', async ({ page }) => {
    await page.goto('/')
    await page.locator('header').getByRole('link', { name: 'Contato', exact: true }).first().click()
    await expect(page.locator('#lead-nome')).toBeInViewport()
    await expect.poll(() => page.locator('[data-rodape-corpo]').evaluate((el) => getComputedStyle(el).opacity), { timeout: 5_000 }).toBe('1')
  })
})

for (const vp of [
  { width: 375, height: 553 },
  { width: 390, height: 844 },
]) {
  test(`celular ${vp.width}x${vp.height}: estúdio sem janelas, perguntas e rodapé sem rolagem lateral`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    expect(await page.locator('[data-moldura]').evaluate((el) => getComputedStyle(el).display)).toBe('none')
    expect(await page.locator('#estudio [data-tela]').evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky')
    const de = (await topoDe(page, '#estudio')) - vp.height
    const ate = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let y = de; y <= ate; y += 300) {
      await page.evaluate((v) => window.scrollTo(0, v), y)
      await page.waitForTimeout(60)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `y=${y}`).toBeLessThanOrEqual(0)
    }
    // o texto do estúdio entrou (parágrafo como bloco no celular: sem divisão em linhas)
    await expect.poll(() => page.locator('#estudio p[data-entrada="p"]').first().evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await expect(page.locator('#estudio .rv-linha')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Voltar ao topo' })).toBeVisible()
    await ctx.close()
  })
}
