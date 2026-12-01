import { type Page, type Browser } from '@playwright/test'
import { test, expect } from './fixtures'
import { RUA } from '../../src/content/rua'

// 01 · A rua: o passeio (setas, botões, rolagem, deslize), o hover com card e as entradas rápidas durante a
// transição (Review Focus 1, 2 e 4).

const IDS = RUA.construcoes.map((c) => c.id)
const N = IDS.length

const rua = (page: Page) => page.locator('section[data-rua]')

/** espera o passeio parar com o foco dado ('geral' ou o índice) */
async function parado(page: Page, foco: number | 'geral') {
  await expect(rua(page)).toHaveAttribute('data-foco', String(foco), { timeout: 10_000 })
  await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
}

async function pronta(page: Page) {
  await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
  await parado(page, 'geral')
}

/** conta os eventos `rua:entrar` (a R3 abre o explorador neles) */
async function escutaEntrar(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __entrou: string[] }
    w.__entrou = []
    document.addEventListener('rua:entrar', (e) => w.__entrou.push((e as CustomEvent).detail.construcaoId))
  })
  return () => page.evaluate(() => (window as unknown as { __entrou: string[] }).__entrou)
}

/** centro da construção em foco na tela (o alvo do teclado cobre o retângulo dela) */
async function centroDoFoco(page: Page) {
  const box = (await rua(page).locator('button[aria-label$="entrar no projeto"], button[aria-label$="em breve"]').first().boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.55 }
}

test.describe('home: a rua', () => {
  test('título real no h1, régua com as 5 construções e "Role para caminhar"', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('h1')).toContainText('Uma rua, um projeto em cada casa.')
    const regua = page.getByRole('navigation', { name: 'Caminhar pela rua' })
    await expect(regua.locator('ol button')).toHaveCount(N)
    await expect(rua(page).getByText('Role para caminhar')).toBeVisible()
    await expect(rua(page).locator('img').first()).toHaveAttribute('fetchpriority', 'high')
  })

  test('setas do teclado andam da 1ª à 5ª construção e voltam à vista geral', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    for (let i = 0; i < N; i++) {
      await page.keyboard.press('ArrowRight')
      await parado(page, i)
      await expect(page.getByRole('navigation', { name: 'Caminhar pela rua' }).locator('ol button').nth(i)).toHaveAttribute('aria-current', 'step')
    }
    // na última, seguir não faz nada
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(200)
    await parado(page, N - 1)
    for (let i = N - 2; i >= 0; i--) {
      await page.keyboard.press('ArrowLeft')
      await parado(page, i)
    }
    await page.keyboard.press('ArrowLeft')
    await parado(page, 'geral')
  })

  test('os botões ‹ › e a régua andam pela rua', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    await page.getByRole('button', { name: 'Próxima construção' }).click()
    await parado(page, 0)
    await page.getByRole('navigation', { name: 'Caminhar pela rua' }).locator('ol button').nth(3).click()
    await parado(page, 3)
    await page.getByRole('button', { name: 'Construção anterior' }).click()
    await parado(page, 2)
  })

  test('rolar anda pela rua; rolagem forte durante a transição não pula construções (Review Focus 1)', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    // registra cada mudança de (foco, animando) da seção
    await rua(page).evaluate((el) => {
      const w = window as unknown as { __passos: string[] }
      w.__passos = []
      new MutationObserver(() => w.__passos.push(`${el.dataset.foco}:${el.dataset.animando}`)).observe(el, {
        attributes: true,
        attributeFilter: ['data-foco', 'data-animando'],
      })
    })
    const passos = () => page.evaluate(() => (window as unknown as { __passos: string[] }).__passos)
    const box = (await rua(page).boundingBox())!
    await page.mouse.move(box.width / 2, 300)
    await page.mouse.wheel(0, 160)
    await expect(rua(page)).toHaveAttribute('data-animando', 'true', { timeout: 5_000 })
    await expect(rua(page)).toHaveAttribute('data-foco', '0')
    // a transição está rodando: tudo isto tem de ser descartado
    // (só no começo dela: uma seta ou um entalhe de roda depois do fim, com a roda quieta, é um gesto novo e anda)
    const inicio = Date.now()
    for (let k = 0; k < 4; k++) {
      if (Date.now() - inicio > 600 || (await rua(page).getAttribute('data-animando')) !== 'true') break
      await page.mouse.wheel(0, 2000)
      if ((await rua(page).getAttribute('data-animando')) !== 'true') break
      await page.keyboard.press('ArrowRight')
    }
    await parado(page, 0)
    await page.waitForTimeout(600)
    const p = await passos()
    // a primeira transição terminou na 1ª construção, sem ser desviada pelas entradas do meio
    expect(p.find((x) => x.endsWith(':false'))).toBe('0:false')
    // e nenhuma construção foi pulada: o foco só muda de uma em uma
    const focos = p.map((x) => x.split(':')[0]).map((f) => (f === 'geral' ? -1 : Number(f)))
    for (let k = 1; k < focos.length; k++) expect(Math.abs(focos[k] - focos[k - 1])).toBeLessThanOrEqual(1)
    await parado(page, 0)
    // e rolar de volta, da primeira, leva à vista geral
    await page.mouse.wheel(0, -160)
    await parado(page, 'geral')
  })

  test('inércia do trackpad: um gesto só anda uma construção, mesmo com a inércia passando do fim da transição', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    // um gesto de trackpad: começa forte e decai por ~2,6 s (passa do fim da transição), sem pausa entre eventos
    await page.evaluate(
      () =>
        new Promise<void>((fim) => {
          let d = 60
          const id = setInterval(() => {
            document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true, cancelable: true }))
            d *= 0.985
            if (d < 1) {
              clearInterval(id)
              fim()
            }
          }, 16)
        }),
    )
    await parado(page, 0)
    await page.waitForTimeout(400)
    await parado(page, 0)
  })

  test('hover na construção em foco: luz, contorno e card com "Entrar no projeto"; o clique entra', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    const entrou = await escutaEntrar(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    const c = await centroDoFoco(page)
    await page.mouse.move(c.x, c.y)
    const card = rua(page).locator(`[data-card="${IDS[0]}"]`)
    await expect(card).toBeVisible()
    await expect(card).toContainText('Apartamento')
    await expect(card).toContainText('Apartamento Pedra')
    await expect(card.getByRole('button', { name: /Entrar no projeto/ })).toBeVisible()
    await page.mouse.click(c.x, c.y)
    await expect.poll(entrou).toEqual([IDS[0]])
    // o explorador abre (R3); Esc volta à rua com o card aberto e o foco em "Entrar no projeto"
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    await page.keyboard.press('Escape')
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    // o botão do card também entra
    await card.getByRole('button', { name: /Entrar no projeto/ }).click()
    await expect.poll(entrou).toEqual([IDS[0], IDS[0]])
  })

  test('"Em breve": card sem botão e o clique não abre nada (Review Focus 2)', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    const entrou = await escutaEntrar(page)
    await page.getByRole('navigation', { name: 'Caminhar pela rua' }).locator('ol button').nth(2).click()
    await parado(page, 2)
    const c = await centroDoFoco(page)
    await page.mouse.move(c.x, c.y)
    const card = rua(page).locator(`[data-card="${IDS[2]}"]`)
    await expect(card).toBeVisible()
    await expect(card).toContainText('Em breve')
    await expect(card.getByRole('button')).toHaveCount(0)
    const url = page.url()
    await page.mouse.click(c.x, c.y)
    await page.waitForTimeout(400)
    expect(await entrou()).toEqual([])
    expect(page.url()).toBe(url)
    await parado(page, 2)
  })

  test('teclado: Tab chega à construção em foco, mostra o card e Enter entra', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    const entrou = await escutaEntrar(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    const alvo = rua(page).getByRole('button', { name: /entrar no projeto$/ })
    await alvo.focus()
    await expect(rua(page).locator(`[data-card="${IDS[0]}"]`)).toBeVisible()
    await page.keyboard.press('Enter')
    await expect.poll(entrou).toEqual([IDS[0]])
  })

  test('teclado: Tab do alvo ao "Entrar no projeto" mantém o card aberto e o foco no botão', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await rua(page).getByRole('button', { name: /entrar no projeto$/ }).focus()
    const card = rua(page).locator(`[data-card="${IDS[0]}"]`)
    await expect(card).toBeVisible()
    await page.keyboard.press('Tab')
    const botao = card.getByRole('button', { name: /Entrar no projeto/ })
    await expect(botao).toBeFocused()
    await page.waitForTimeout(500)
    await expect(botao).toBeVisible()
    await expect(botao).toBeFocused()
  })

  test('sem a frente de uma construção, o passeio para no recorte da vista geral (Review Focus 5)', async ({ page }) => {
    await page.route('**/rua/frente-sobrado-*', (r) => r.abort())
    await page.goto('/')
    await pronta(page)
    await page.getByRole('navigation', { name: 'Caminhar pela rua' }).locator('ol button').nth(2).click()
    await parado(page, 2)
    // a pintura (canvas) segura o recorte da vista geral no lugar da frente
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'visible')
    const c = await centroDoFoco(page)
    await page.mouse.move(c.x, c.y)
    await expect(rua(page).locator(`[data-card="${IDS[2]}"]`)).toBeVisible()
    // e segue andando
    await page.keyboard.press('ArrowRight')
    await parado(page, 3)
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'hidden')
  })

  test('a frente que chega depois da espera entra por dissolve no repouso', async ({ page }) => {
    await page.route('**/rua/frente-sobrado-*', async (r) => {
      await new Promise((ok) => setTimeout(ok, 2500))
      await r.continue()
    })
    await page.goto('/')
    await pronta(page)
    await page.getByRole('navigation', { name: 'Caminhar pela rua' }).locator('ol button').nth(2).click()
    await parado(page, 2)
    // parou no recorte da vista geral (canvas) e, quando a frente chega, ela toma o lugar
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'visible')
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'hidden', { timeout: 8_000 })
    await expect(rua(page).locator('img[alt="Fachada: Sobrado"]')).toBeVisible()
  })

  test('movimento reduzido: só fades, e o passeio funciona igual', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1456, height: 840 } })
    await ctx.addInitScript(() => {
      try {
        window.sessionStorage.setItem('amene:intro-seen', '1')
      } catch {}
    })
    const page = await ctx.newPage()
    await page.goto(`http://localhost:${process.env.E2E_PORT ?? '3000'}/`)
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    // nenhum quadro pintado no canvas: a frente entrou por fade, no lugar
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'hidden')
    await page.keyboard.press('ArrowRight')
    await parado(page, 1)
    await page.keyboard.press('Escape')
    await parado(page, 'geral')
    await ctx.close()
  })
})

async function contextoDeToque(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await ctx.addInitScript(() => {
    try {
      window.sessionStorage.setItem('amene:intro-seen', '1')
    } catch {}
  })
  const page = await ctx.newPage()
  return { ctx, page }
}

async function abre(page: Page) {
  await page.goto(`http://localhost:${process.env.E2E_PORT ?? '3000'}/`)
  await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
  await pronta(page)
}

test.describe('home: a rua no celular', () => {
  test('390px sem rolagem horizontal, na vista geral e numa construção', async ({ browser }) => {
    const { ctx, page } = await contextoDeToque(browser)
    await abre(page)
    const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(await sobra()).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Próxima construção' }).tap()
    await parado(page, 0)
    expect(await sobra()).toBeLessThanOrEqual(0)
    await ctx.close()
  })

  test('1º toque mostra o card, o 2º entra (Review Focus 4)', async ({ browser }) => {
    const { ctx, page } = await contextoDeToque(browser)
    await abre(page)
    const entrou = await escutaEntrar(page)
    await page.getByRole('button', { name: 'Próxima construção' }).tap()
    await parado(page, 0)
    const c = await centroDoFoco(page)
    const card = rua(page).locator(`[data-card="${IDS[0]}"]`)
    await page.touchscreen.tap(c.x, c.y)
    await expect(card).toBeVisible()
    expect(await entrou()).toEqual([])
    await page.touchscreen.tap(c.x, c.y)
    await expect.poll(entrou).toEqual([IDS[0]])
    await ctx.close()
  })

  test('deslize lateral anda pela rua sem rolar a página', async ({ browser }) => {
    const { ctx, page } = await contextoDeToque(browser)
    await abre(page)
    const antes = await page.evaluate(() => window.scrollY)
    const desliza = (dx: number) =>
      rua(page).evaluate((el, d) => {
        const palco = el.firstElementChild as HTMLElement
        const base = { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true }
        palco.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: 300, clientY: 420 }))
        palco.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: 300 + d, clientY: 426 }))
      }, dx)
    await desliza(-160)
    await parado(page, 0)
    await desliza(-160)
    await parado(page, 1)
    await desliza(160)
    await parado(page, 0)
    // a rolagem só assenta no passo da construção (não sai da rua)
    const depois = await page.evaluate(() => window.scrollY)
    const curso = await rua(page).evaluate((el) => el.getBoundingClientRect().height - window.innerHeight)
    expect(depois - antes).toBeLessThan(curso)
    await ctx.close()
  })
})
