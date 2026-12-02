import { type Page, type Browser } from '@playwright/test'
import { test, expect } from './fixtures'
import { prediosDoPasseio } from '../../src/content/rua'

// 01 · A rua de prédios: o passeio (setas, botões, rolagem, deslize) só para nos prédios com projeto (hoje, o prédio
// do meio); na frente dele, só o andar com projeto (o 12º, o Apartamento Brava) acende e mostra o card; os outros
// andares não reagem. Parado no prédio, o andar acende e o card aparece sozinho, sem hover (adendo de 2026-12-01).
// "Próximo" no último prédio solta a rua.

const PASSEIO = prediosDoPasseio()
const N = PASSEIO.length
const SLUG = 'apartamento-brava'

const rua = (page: Page) => page.locator('section[data-rua]')
const card = (page: Page) => rua(page).locator(`[data-card="${SLUG}"]`)
const alvo = (page: Page) => rua(page).locator(`[data-rua-alvo="${SLUG}"]`)

/** espera o passeio parar com o foco dado ('geral' ou o índice) */
async function parado(page: Page, foco: number | 'geral') {
  await expect(rua(page)).toHaveAttribute('data-foco', String(foco), { timeout: 10_000 })
  await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
}

async function pronta(page: Page) {
  await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
  await parado(page, 'geral')
}

/** conta os eventos `rua:entrar` (o explorador abre neles) */
async function escutaEntrar(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __entrou: string[] }
    w.__entrou = []
    document.addEventListener('rua:entrar', (e) => w.__entrou.push((e as CustomEvent).detail.projeto))
  })
  return () => page.evaluate(() => (window as unknown as { __entrou: string[] }).__entrou)
}

/**
 * Onde fica um andar na tela, a partir do alvo do 12º (o botão do teclado cobre exatamente a faixa dele): os
 * andares são faixas iguais, o 1 embaixo.
 */
async function andar(page: Page, n: number) {
  const box = (await alvo(page).boundingBox())!
  return { x: box.x + box.width * 0.3, y: box.y + box.height / 2 + (12 - n) * box.height }
}

/** o topo e a base da seção da rua na tela */
const bordas = (page: Page) => rua(page).evaluate((el) => ({ top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom }))

test.describe('home: a rua de prédios', () => {
  test('título no h1, "Role para caminhar" e, com um prédio só no passeio, a régua só com as setas', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('h1')).toContainText('Uma rua, um projeto em cada andar.')
    await expect(page.locator('h1 em')).toHaveText('um projeto')
    await expect(rua(page).getByText('Role para caminhar')).toBeVisible()
    await expect(rua(page).locator('img').first()).toHaveAttribute('fetchpriority', 'high')
    const regua = page.getByRole('navigation', { name: 'Caminhar pela rua' })
    await expect(regua.locator('ol')).toHaveCount(N > 1 ? 1 : 0)
    await expect(regua.getByRole('button', { name: 'Próximo prédio' })).toBeVisible()
    // nada de "Em breve" em lugar nenhum
    await expect(rua(page)).not.toContainText(/em breve/i)
  })

  test('a seta para a direita leva ao prédio 3; outra seta solta a rua e a página segue para as cenas', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    // a esquerda volta à vista geral, e a direita de novo ao prédio
    await page.keyboard.press('ArrowLeft')
    await parado(page, 'geral')
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    // no último prédio do passeio: a rua solta (a página rola até o fim dela)
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await bordas(page)).bottom, { timeout: 10_000 }).toBeLessThanOrEqual(2)
    await expect(rua(page)).toHaveAttribute('data-foco', '0')
    await expect(page.locator('html')).not.toHaveClass(/travado/)
  })

  test('os botões ‹ › andam pela rua', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    await page.getByRole('button', { name: 'Próximo prédio' }).click()
    await parado(page, 0)
    await expect(page.getByRole('button', { name: 'Seguir para a página' })).toBeVisible()
    await page.getByRole('button', { name: 'Voltar à vista geral' }).click()
    await parado(page, 'geral')
  })

  test('rolar anda pela rua; rolagem forte durante a transição não pula nada (Review Focus 1)', async ({ page }) => {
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
    // o ponteiro fora do prédio do passeio (o hover na vista geral também atualiza a seção)
    await page.mouse.move(40, 300)
    await page.mouse.wheel(0, 160)
    await expect(rua(page)).toHaveAttribute('data-animando', 'true', { timeout: 5_000 })
    await expect(rua(page)).toHaveAttribute('data-foco', '0')
    // a transição está rodando: tudo isto tem de ser descartado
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
    // a primeira transição terminou no prédio, sem ser desviada pelas entradas do meio
    expect(p.find((x) => x.endsWith(':false'))).toBe('0:false')
    const focos = p.map((x) => x.split(':')[0]).map((f) => (f === 'geral' ? -1 : Number(f)))
    for (let k = 1; k < focos.length; k++) expect(Math.abs(focos[k] - focos[k - 1])).toBeLessThanOrEqual(1)
    // e rolar de volta leva à vista geral
    await page.mouse.wheel(0, -160)
    await parado(page, 'geral')
  })

  test('inércia do trackpad: um gesto só anda um passo, mesmo com a inércia passando do fim da transição', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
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

  test('sem hover: parado no prédio 3, o 12º andar acende e o card aparece sozinho; seguir adiante o esconde', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    // na vista geral: a pista, o andar com projeto levemente aceso; e nenhum card
    await expect
      .poll(() => rua(page).locator('[data-convite]').evaluate((c) => Number(getComputedStyle(c).opacity)), { timeout: 8_000 })
      .toBeGreaterThan(0.2)
    await expect(card(page)).toBeHidden()
    // o ponteiro longe do prédio: nada de hover
    await page.mouse.move(20, 400)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await expect(card(page)).toBeVisible({ timeout: 3_000 })
    await expect(card(page)).toContainText('12º andar')
    await expect(card(page)).toContainText('Apartamento Brava')
    // a luz do andar, por inteiro
    await expect.poll(() => rua(page).locator('[data-luz]').evaluate((c) => Number(getComputedStyle(c).opacity))).toBe(1)
    // o card não rouba o foco do teclado
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-card]'))).toBe(false)
    // o mouse passa por outro andar e sai: o card continua
    const quinto = await andar(page, 5)
    await page.mouse.move(quinto.x, quinto.y)
    await page.mouse.move(20, 400)
    await page.waitForTimeout(600)
    await expect(card(page)).toBeVisible()
    // seguir adiante (a rua solta): o card some
    await page.keyboard.press('ArrowRight')
    await expect(card(page)).toBeHidden({ timeout: 3_000 })
    await page.waitForTimeout(1500)
    await expect(card(page)).toBeHidden()
  })

  test('hover: o 12º andar com o card do Apartamento Brava; os outros andares não reagem; o clique entra', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    const entrou = await escutaEntrar(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    // o convite: o andar com projeto aceso de leve, antes do card
    await expect
      .poll(() => rua(page).locator('[data-convite]').evaluate((c) => Number(getComputedStyle(c).opacity)), { timeout: 5_000 })
      .toBeGreaterThan(0.3)
    // o card já está na tela, sozinho
    await expect(card(page)).toBeVisible()
    // outro andar do mesmo prédio: o clique não entra, e o card fica no 12º
    const quinto = await andar(page, 5)
    await page.mouse.move(quinto.x, quinto.y)
    await page.mouse.click(quinto.x, quinto.y)
    await page.waitForTimeout(300)
    expect(await entrou()).toEqual([])
    await expect(card(page)).toBeVisible()
    // os vizinhos do 12º (11º e 13º) e o céu ao lado do prédio: sem cursor de clique
    const cursor = () => rua(page).evaluate((el) => getComputedStyle(el.firstElementChild as HTMLElement).cursor)
    const box12 = (await alvo(page).boundingBox())!
    const ceu = { x: Math.min(box12.x + box12.width + 160, (page.viewportSize()?.width ?? 1280) - 20), y: box12.y - 3 * box12.height }
    for (const ponto of [await andar(page, 11), await andar(page, 13), ceu]) {
      await page.mouse.move(ponto.x, ponto.y)
      await page.waitForTimeout(400)
      expect(await cursor()).not.toBe('pointer')
    }
    // o 12º: o card com tipo, nome e "Entrar no projeto"
    const doze = await andar(page, 12)
    await page.mouse.move(doze.x, doze.y)
    await expect(card(page)).toBeVisible()
    await expect(card(page)).toContainText('12º andar')
    await expect(card(page)).toContainText('Apartamento')
    await expect(card(page)).toContainText('Apartamento Brava')
    await expect(card(page).getByRole('button', { name: /Entrar no projeto/ })).toBeVisible()
    await page.mouse.click(doze.x, doze.y)
    await expect.poll(entrou).toEqual([SLUG])
    // entrar leva à galeria; Esc volta à rua com o card aberto
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    await page.keyboard.press('Escape')
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
    // o botão do card também entra
    await card(page).getByRole('button', { name: /Entrar no projeto/ }).click()
    await expect.poll(entrou).toEqual([SLUG, SLUG])
  })

  test('teclado: o Tab chega ao andar com projeto, mostra o card e Enter entra', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    const entrou = await escutaEntrar(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await expect(alvo(page)).toHaveAccessibleName(/Apartamento Brava, 12º andar: entrar no projeto/)
    await alvo(page).focus()
    await expect(card(page)).toBeVisible()
    await page.keyboard.press('Enter')
    await expect.poll(entrou).toEqual([SLUG])
  })

  test('teclado: Tab do alvo ao "Entrar no projeto" mantém o card aberto e o foco no botão', async ({ page }) => {
    await page.goto('/')
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await alvo(page).focus()
    await expect(card(page)).toBeVisible()
    await page.keyboard.press('Tab')
    const botao = card(page).getByRole('button', { name: /Entrar no projeto/ })
    await expect(botao).toBeFocused()
    await page.waitForTimeout(500)
    await expect(botao).toBeVisible()
    await expect(botao).toBeFocused()
  })

  test('sem a frente, o passeio para no recorte da vista geral e o andar ainda responde (Review Focus 5)', async ({ page }) => {
    await page.route('**/rua/frente-predio-3-*', (r) => r.abort())
    await page.goto('/')
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    // a pintura (canvas) segura o recorte da vista geral no lugar da frente
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'visible')
    const doze = await andar(page, 12)
    await page.mouse.move(doze.x, doze.y)
    await expect(card(page)).toBeVisible()
    // e volta à vista geral
    await page.keyboard.press('ArrowLeft')
    await parado(page, 'geral')
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'hidden')
  })

  test('a frente que chega depois da espera entra por dissolve no repouso', async ({ page }) => {
    await page.route('**/rua/frente-predio-3-*', async (r) => {
      await new Promise((ok) => setTimeout(ok, 2500))
      await r.continue()
    })
    await page.goto('/')
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'visible')
    await expect(rua(page).locator('canvas').first()).toHaveCSS('visibility', 'hidden', { timeout: 8_000 })
    await expect(rua(page).locator('img[alt="Fachada: Prédio 3"]')).toBeVisible()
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
    await page.keyboard.press('Escape')
    await parado(page, 'geral')
    // e a rua solta direto, sem viagem
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await bordas(page)).bottom, { timeout: 5_000 }).toBeLessThanOrEqual(2)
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

/** o card do Brava oculto de verdade: visibility hidden ou opacity ~0 */
const cardOculto = (page: Page) =>
  card(page).evaluate((el) => {
    const cs = getComputedStyle(el)
    return cs.visibility === 'hidden' || Number(cs.opacity) < 0.05
  })

/** confere, por `ms`, que o card não reaparece (amostras a cada 100 ms) */
async function segueOculto(page: Page, ms = 1200) {
  const fim = Date.now() + ms
  while (Date.now() < fim) {
    expect(await cardOculto(page)).toBe(true)
    await page.waitForTimeout(100)
  }
}

/** a rua só em parte na tela: nem cheia, nem fora */
const ruaParcial = async (page: Page) => {
  const b = await bordas(page)
  const H = page.viewportSize()!.height
  return b.bottom > H * 0.2 && b.bottom < H * 0.8
}

test.describe('home: o card do projeto ao sair e voltar à rua (C1)', () => {
  /** chega ao prédio 3 com o card na tela e o mouse parado sobre o 12º andar (o hover do Chrome depois da rolagem) */
  async function noBrava(page: Page) {
    await page.goto('/')
    await pronta(page)
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await expect(card(page)).toBeVisible({ timeout: 3_000 })
    const doze = await andar(page, 12)
    await page.mouse.move(doze.x, doze.y)
  }
  const principiosNaTela = (page: Page) =>
    page.evaluate(() => {
      const r = document.querySelector('#principios')!.getBoundingClientRect()
      return r.top < innerHeight && r.bottom > 0
    })

  test('roda: descer até a página clara esconde o card; subir até a rua em parte não o traz; assentar no prédio traz', async ({ page }) => {
    await noBrava(page)
    // desce com a roda, aos poucos, até a página clara
    for (let k = 0; k < 60 && !(await principiosNaTela(page)); k++) {
      await page.mouse.wheel(0, 200)
      await page.waitForTimeout(120)
    }
    expect(await principiosNaTela(page)).toBe(true)
    await page.waitForTimeout(400)
    await segueOculto(page)
    // sobe até a rua ficar só em parte na tela
    for (let k = 0; k < 80 && !(await ruaParcial(page)); k++) {
      await page.mouse.wheel(0, -60)
      await page.waitForTimeout(150)
      expect(await cardOculto(page)).toBe(true)
    }
    expect(await ruaParcial(page)).toBe(true)
    await page.waitForTimeout(300)
    await segueOculto(page)
    // sobe devagar até a rua encher a tela, parada no prédio: o card volta
    const H = page.viewportSize()!.height
    for (let k = 0; k < 80 && (await bordas(page)).bottom < H - 2; k++) {
      await page.mouse.wheel(0, -30)
      await page.waitForTimeout(200)
    }
    await parado(page, 0)
    await expect(card(page)).toBeVisible({ timeout: 3_000 })
  })

  test('fling: rodas rápidas para baixo e para cima não deixam o card na tela fora do prédio', async ({ page }) => {
    await noBrava(page)
    // fling para baixo: a rua sai da tela de uma vez (até a página clara)
    for (let k = 0; k < 8; k++) await page.mouse.wheel(0, 400)
    await expect.poll(async () => (await bordas(page)).bottom, { timeout: 5_000 }).toBeLessThanOrEqual(0)
    await page.waitForTimeout(800)
    await segueOculto(page)
    // fling curto para cima, parando com a rua em parte na tela
    const H = page.viewportSize()!.height
    for (let k = 0; k < 40 && (await bordas(page)).bottom < H * 0.2; k++) {
      for (let j = 0; j < 3; j++) await page.mouse.wheel(0, -120)
      await page.waitForTimeout(150)
    }
    await page.waitForTimeout(800)
    // acerta, com passos curtos, até a rua ficar em parte na tela (o fling pode parar antes ou passar)
    for (let k = 0; k < 40 && !(await ruaParcial(page)); k++) {
      await page.mouse.wheel(0, (await bordas(page)).bottom < H * 0.2 ? -40 : 40)
      await page.waitForTimeout(150)
      expect(await cardOculto(page)).toBe(true)
    }
    expect(await ruaParcial(page)).toBe(true)
    await segueOculto(page)
  })

  test('a cena do manifesto (scrub) não devolve o card: descer pela faixa do scrub com o card na tela e voltar para dentro dela', async ({ page }) => {
    await noBrava(page)
    await page.mouse.move(20, 400)
    expect(await cardOculto(page)).toBe(false)
    // a faixa do scrub da cena seguinte começa no passo do prédio (o topo dela no topo da tela) e vai até +20% da tela.
    // Salto direto para além dela com o card na tela: um tween sobre o card gravaria aqui a opacidade 1 como início
    const y0 = await page.evaluate(() => scrollY)
    const H = page.viewportSize()!.height
    await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }), Math.round(y0 + H * 0.3))
    await page.waitForTimeout(600)
    await segueOculto(page, 600)
    // volta para dentro da faixa (a rua quase cheia, mas não): o scrub devolveria ~75% da opacidade gravada
    await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }), Math.round(y0 + H * 0.05))
    await page.waitForTimeout(300)
    const b = (await bordas(page)).bottom
    expect(b).toBeLessThan(H - 2)
    expect(b).toBeGreaterThan(H * 0.85)
    await segueOculto(page)
  })

  test('resize de verdade: no prédio, a rua volta ao passo e o card volta; na página clara, o resize não puxa a página', async ({ page }) => {
    await page.setViewportSize({ width: 1456, height: 840 })
    await noBrava(page)
    await page.mouse.move(20, 400)
    await page.setViewportSize({ width: 1100, height: 800 })
    await parado(page, 0)
    // a rua cheia de novo, parada no prédio, e o card de volta
    await expect.poll(async () => {
      const b = await bordas(page)
      return b.top <= 2 && b.bottom >= 800 - 2
    }, { timeout: 5_000 }).toBe(true)
    await expect(card(page)).toBeVisible({ timeout: 3_000 })
    // controle: na página clara, o mesmo resize (de volta) deixa a rolagem onde estava, sem puxar a página à rua
    await page.evaluate(() => {
      const p = document.querySelector<HTMLElement>('#principios')!
      scrollTo({ top: Math.round(p.getBoundingClientRect().top + scrollY), behavior: 'instant' as ScrollBehavior })
    })
    await page.waitForTimeout(600)
    expect((await bordas(page)).bottom).toBeLessThanOrEqual(0)
    const antes = await page.evaluate(() => scrollY)
    await page.setViewportSize({ width: 1456, height: 840 })
    await page.waitForTimeout(800)
    const depois = await page.evaluate(() => scrollY)
    // reflow da página pode mexer um pouco; puxar à rua seria um salto de milhares de px
    expect(Math.abs(depois - antes)).toBeLessThan(1500)
    expect((await bordas(page)).bottom).toBeLessThanOrEqual(0)
    await segueOculto(page, 600)
  })

  test('com a rua parcial, o andar não é clicável (nem cursor de clique, nem entrar) e os alvos do teclado saem do Tab', async ({ page }) => {
    await noBrava(page)
    const entrou = await escutaEntrar(page)
    const doze = await andar(page, 12)
    const fundo0 = (await bordas(page)).bottom
    const H0 = page.viewportSize()!.height
    for (let k = 0; k < 60 && (await bordas(page)).bottom > H0 * 0.9; k++) {
      await page.mouse.wheel(0, 30)
      await page.waitForTimeout(150)
    }
    await page.waitForTimeout(400)
    const y = doze.y - (fundo0 - (await bordas(page)).bottom)
    expect(y).toBeGreaterThan(80)
    await page.mouse.move(doze.x, y + 4)
    await page.mouse.move(doze.x + 4, y)
    const cursor = await rua(page).evaluate((el) => getComputedStyle(el.firstElementChild as HTMLElement).cursor)
    expect(cursor).not.toBe('pointer')
    await page.mouse.click(doze.x + 4, y)
    await page.waitForTimeout(400)
    expect(await entrou()).toEqual([])
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua')
    await expect(alvo(page)).toBeHidden()
  })

  test('parar no meio: a rua saindo pela metade esconde o card (nem o hover o traz), e ele volta quando a rolagem assenta de novo no prédio', async ({ page }) => {
    await noBrava(page)
    const doze = await andar(page, 12)
    const fundo0 = (await bordas(page)).bottom
    const H0 = page.viewportSize()!.height
    // a rua sai só um pouco (uns 10 a 25% da tela): o 12º andar continua à vista
    for (let k = 0; k < 60 && (await bordas(page)).bottom > H0 * 0.9; k++) {
      await page.mouse.wheel(0, 30)
      await page.waitForTimeout(150)
    }
    const b = (await bordas(page)).bottom
    expect(b).toBeLessThan(H0 - 2)
    expect(b).toBeGreaterThan(H0 * 0.5)
    await page.waitForTimeout(300)
    await segueOculto(page)
    // o 12º andar ainda na tela (a rua subiu junto): o mouse sobre ele não traz o card de volta
    const y = doze.y - (fundo0 - (await bordas(page)).bottom)
    expect(y).toBeGreaterThan(80)
    {
      await page.mouse.move(doze.x, y + 6)
      await page.mouse.move(doze.x + 4, y)
      await segueOculto(page)
    }
    // o `resize` do celular (a barra do navegador sumindo ao rolar) não puxa a página de volta à rua
    const antes = await page.evaluate(() => scrollY)
    await page.evaluate(() => dispatchEvent(new Event('resize')))
    await page.waitForTimeout(400)
    expect(Math.abs((await page.evaluate(() => scrollY)) - antes)).toBeLessThanOrEqual(2)
    await segueOculto(page)
    const H = page.viewportSize()!.height
    for (let k = 0; k < 80 && (await bordas(page)).bottom < H - 2; k++) {
      await page.mouse.wheel(0, -30)
      await page.waitForTimeout(200)
    }
    await parado(page, 0)
    await expect(card(page)).toBeVisible({ timeout: 3_000 })
  })
})

test.describe('home: a rua no celular', () => {
  test('390px sem rolagem horizontal, na vista geral e no prédio', async ({ browser }) => {
    const { ctx, page } = await contextoDeToque(browser)
    await abre(page)
    const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(await sobra()).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Próximo prédio' }).tap()
    await parado(page, 0)
    expect(await sobra()).toBeLessThanOrEqual(0)
    await ctx.close()
  })

  test('o card aparece sozinho; um toque no 12º andar entra; o toque em outro andar não faz nada (Review Focus 4)', async ({ browser }) => {
    const { ctx, page } = await contextoDeToque(browser)
    await abre(page)
    const entrou = await escutaEntrar(page)
    await page.getByRole('button', { name: 'Próximo prédio' }).tap()
    await parado(page, 0)
    await expect(card(page)).toBeVisible({ timeout: 3_000 })
    const quinto = await andar(page, 5)
    await page.touchscreen.tap(quinto.x, quinto.y)
    await page.waitForTimeout(400)
    expect(await entrou()).toEqual([])
    // o card continua no 12º
    await expect(card(page)).toBeVisible()
    const doze = await andar(page, 12)
    await page.touchscreen.tap(doze.x, doze.y)
    await expect.poll(entrou).toEqual([SLUG])
    await ctx.close()
  })

  test('um toque só em "Entrar no projeto" entra', async ({ browser }) => {
    const { ctx, page } = await contextoDeToque(browser)
    await abre(page)
    await page.getByRole('button', { name: 'Próximo prédio' }).tap()
    await parado(page, 0)
    const botao = card(page).getByRole('button', { name: /Entrar no projeto/ })
    await expect(botao).toBeVisible({ timeout: 3_000 })
    await botao.tap()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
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
    await desliza(160)
    await parado(page, 'geral')
    // a rolagem só assenta no passo do prédio (não sai da rua)
    const depois = await page.evaluate(() => window.scrollY)
    const curso = await rua(page).evaluate((el) => el.getBoundingClientRect().height - window.innerHeight)
    expect(depois - antes).toBeLessThan(curso)
    await ctx.close()
  })
})
