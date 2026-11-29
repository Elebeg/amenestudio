import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'

// As cenas depois da rua: o semicírculo (cena 1) e os princípios (cena 2).

/** topo da seção no documento */
const topoDe = (page: Page, sel: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top + scrollY, sel)
const rola = (page: Page, y: number) => page.evaluate((y) => window.scrollTo(0, y), y)
const arcoTopo = (page: Page) => page.evaluate(() => document.querySelector('[data-arco]')!.getBoundingClientRect().top)

test.describe('cena 1 · semicírculo', () => {
  test('o arco sobe por cima do fim da rua e o manifesto entra', async ({ page }) => {
    await page.goto('/')
    const topo = await topoDe(page, '#manifesto')
    const H = await page.evaluate(() => innerHeight)
    // a cena começa uma tela antes do fim da rua: o topo dela fica sobre a rua
    const fimRua = await page.evaluate(() => {
      const r = document.querySelector('[data-rua]')!.getBoundingClientRect()
      return r.bottom + scrollY
    })
    expect(Math.abs(fimRua - H - topo)).toBeLessThanOrEqual(2)

    // logo depois de a rua soltar, o arco ainda está embaixo
    await rola(page, topo + 0.02 * H)
    await expect.poll(() => arcoTopo(page)).toBeGreaterThan(H * 0.8)

    // no meio da subida, o arco já cobre parte da tela, e a rua ainda aparece em volta dele
    await rola(page, topo + 0.2 * H)
    await expect.poll(() => arcoTopo(page)).toBeLessThan(H * 0.6)
    expect(await page.evaluate(() => document.querySelector('[data-rua]')!.getBoundingClientRect().bottom)).toBeGreaterThan(0)

    // o palco fica preso e o arco chega ao alto; o manifesto aparece
    await rola(page, topo + 0.8 * H)
    await expect.poll(() => arcoTopo(page)).toBeLessThan(H * 0.15)
    expect(await page.evaluate(() => document.querySelector('[data-palco]')!.getBoundingClientRect().top)).toBeCloseTo(0, 0)
    const texto = page.locator('#manifesto p[data-entrada="p"]')
    await expect.poll(() => texto.evaluate((e) => getComputedStyle(e).opacity), { timeout: 5_000 }).toBe('1')
    // e a divisão em linhas é desfeita depois da entrada
    await expect.poll(() => texto.locator('.rv-linha').count(), { timeout: 5_000 }).toBe(0)
  })

  test('a régua da rua some (e não pega clique) na faixa de cima durante a cena e volta ao rolar para cima', async ({ page }) => {
    await page.goto('/')
    const topo = await topoDe(page, '#manifesto')
    const H = await page.evaluate(() => innerHeight)
    const regua = page.locator('[data-rua-regua]')
    // fim da subida: a borda de baixo da rua (com a régua) passa pela faixa transparente do topo
    await rola(page, topo + 0.6 * H)
    await expect(regua).toBeHidden()
    // o clique no lugar de um botão da régua não chega a ela
    const naRegua = await page.evaluate(() => {
      const b = document.querySelector('[data-rua-regua] button')!.getBoundingClientRect()
      const x = b.left + b.width / 2
      const y = b.top + b.height / 2
      if (y < 0 || y > innerHeight) return false
      return !!document.elementFromPoint(x, y)?.closest('[data-rua-regua]')
    })
    expect(naRegua).toBe(false)
    // de volta ao começo da cena: a régua reaparece
    await rola(page, topo + 0.01 * H)
    await expect(regua).toBeVisible()
  })

  test('o título corre pela borda: as palavras se afastam com a rolagem', async ({ page }) => {
    await page.goto('/')
    const topo = await topoDe(page, '#manifesto')
    const H = await page.evaluate(() => innerHeight)
    const espaco = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-titulo="desk"]')!).wordSpacing) || 0)
    await rola(page, topo + 0.05 * H)
    await page.waitForTimeout(300)
    const antes = await espaco()
    await rola(page, topo + 1.2 * H)
    await expect.poll(espaco).toBeGreaterThan(antes + 40)
  })

  test('movimento reduzido: o arco fica parado no alto da seção, com o manifesto visível', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const cena = page.locator('#manifesto')
    await cena.scrollIntoViewIfNeeded()
    const pos = await page.evaluate(() => {
      const s = document.querySelector('#manifesto')!.getBoundingClientRect()
      const a = document.querySelector('[data-arco]')!.getBoundingClientRect()
      return { dif: a.top - s.top, transform: getComputedStyle(document.querySelector('[data-arco]')!).transform }
    })
    expect(pos.dif).toBe(0)
    expect(pos.transform).toBe('none')
    for (const o of await cena.locator('[data-entrada]').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))) {
      expect(o).toBe('1')
    }
    await ctx.close()
  })
})

test.describe('cena 2 · princípios', () => {
  const cena = (page: Page) => page.locator('#principios')

  test('as setas trocam o slide e a troca é anunciada', async ({ page }) => {
    await page.goto('/')
    await rola(page, await topoDe(page, '#principios'))
    await expect(cena(page)).toHaveAttribute('data-atual', '0')
    await cena(page).getByRole('button', { name: 'Próximo princípio' }).click()
    await expect(cena(page)).toHaveAttribute('data-atual', '1')
    await expect(cena(page).locator('[aria-live="polite"]')).toHaveText('Princípio 2 de 3: Materiais que envelhecem bem')
    // o clique do mouse numa seta não pausa a troca automática (só o foco pelo teclado pausa)
    await page.mouse.move(2, 2)
    await expect(cena(page)).toHaveAttribute('data-auto', 'rodando')
    await expect(cena(page).locator('[data-slide-cabeca]:not([inert]) h3')).toHaveText('Materiais que envelhecem bem')
    // a troca termina e só o slide atual fica visível
    await expect.poll(() => cena(page).locator('[data-slide-cabeca][data-saindo]').count()).toBe(0)
    await cena(page).getByRole('button', { name: 'Princípio anterior' }).click()
    await cena(page).getByRole('button', { name: 'Princípio anterior' }).click()
    await expect(cena(page)).toHaveAttribute('data-atual', '2')
    // o título do slide termina inteiro (a divisão em letras é desfeita)
    await expect.poll(() => cena(page).locator('[data-slide-cabeca][data-atual] .rv-letra').count(), { timeout: 5_000 }).toBe(0)
  })

  test('teclado: ← e → com o foco no slider', async ({ page }) => {
    await page.goto('/')
    await rola(page, await topoDe(page, '#principios'))
    await cena(page).getByRole('button', { name: 'Próximo princípio' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(cena(page)).toHaveAttribute('data-atual', '1')
    await page.keyboard.press('ArrowLeft')
    await expect(cena(page)).toHaveAttribute('data-atual', '0')
  })

  test('troca sozinho a cada 6,5 s na tela; pausa com o mouse na foto e fora da tela', async ({ page }) => {
    await page.goto('/')
    await page.mouse.move(2, 2)
    await rola(page, await topoDe(page, '#principios'))
    await expect(cena(page)).toHaveAttribute('data-auto', 'rodando', { timeout: 5_000 })
    await expect(cena(page)).toHaveAttribute('data-atual', '1', { timeout: 9_000 })
    // mouse na foto: pausa
    const caixa = (await cena(page).locator('[data-slide-cabeca][data-atual] figure').boundingBox())!
    await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2)
    await expect(cena(page)).toHaveAttribute('data-auto', 'parado')
    await page.mouse.move(2, 2)
    await expect(cena(page)).toHaveAttribute('data-auto', 'rodando')
    // a troca automática não vai para a região aria-live
    await expect(cena(page).locator('[aria-live="polite"]')).toHaveText('')
    // o botão pausa e retoma
    const pausa = cena(page).getByRole('button', { name: 'Pausar a troca automática' })
    await pausa.click()
    await page.mouse.move(2, 2)
    await expect(cena(page)).toHaveAttribute('data-auto', 'parado')
    await expect(cena(page).getByRole('button', { name: 'Retomar a troca automática' })).toHaveAttribute('aria-pressed', 'true')
    await cena(page).getByRole('button', { name: 'Retomar a troca automática' }).click()
    await page.mouse.move(2, 2)
    await expect(cena(page)).toHaveAttribute('data-auto', 'rodando')
    // fora da tela: pausa
    await rola(page, 0)
    await expect(cena(page)).toHaveAttribute('data-auto', 'parado')
  })

  test('movimento reduzido: não troca sozinho', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    await page.locator('#principios').scrollIntoViewIfNeeded()
    await page.waitForTimeout(7_500)
    await expect(page.locator('#principios')).toHaveAttribute('data-atual', '0')
    await expect(page.locator('#principios')).toHaveAttribute('data-auto', 'parado')
    await ctx.close()
  })
})

test('celular 390 px: nenhuma das duas cenas rola para o lado', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
  await page.goto('/')
  await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
  const topo = await topoDe(page, '#manifesto')
  const fim = (await topoDe(page, '#principios')) + 844
  for (let y = topo; y <= fim; y += 300) {
    await rola(page, y)
    await page.waitForTimeout(120)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `y=${y}`).toBeLessThanOrEqual(0)
  }
  await ctx.close()
})
