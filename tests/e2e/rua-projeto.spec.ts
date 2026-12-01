import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { getProject } from '../../src/content/projetos'

// O explorador sem a maquete: entrar no Brava (o 12º andar do prédio 3) vai do andar aceso até as fotos (a galeria,
// no cômodo que a imagem de perto mostra, o living), com o card do projeto ao lado; "Voltar à rua" faz o caminho
// inverso. Com o Brava sozinho na rua, não há "Próximo projeto". Âncora da nav e voltar do navegador fechando o
// explorador (Review Focus 3), entradas rápidas durante a transição (Review Focus 1), imagem de perto ausente
// (Review Focus 5), troca de foto atrasada depois do Esc, tablet em pé e celular.

const BRAVA = getProject('apartamento-brava')!
const INICIAL = BRAVA.rooms.find((r) => r.id === 'living')!
const rua = (page: Page) => page.locator('section[data-rua]')

async function parado(page: Page, foco: number | 'geral') {
  await expect(rua(page)).toHaveAttribute('data-foco', String(foco), { timeout: 10_000 })
  await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
}

async function noEstado(page: Page, estado: 'rua' | 'galeria') {
  await expect(rua(page)).toHaveAttribute('data-explorador', estado, { timeout: 15_000 })
  await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
}

const entrarNoBrava = (page: Page) => rua(page).locator('[data-card="apartamento-brava"]').getByRole('button', { name: /Entrar no projeto/ })

/** anda até o prédio 3 e entra pelo botão do card do 12º andar */
async function entraNoBrava(page: Page) {
  await page.goto('/')
  await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
  await parado(page, 'geral')
  await page.keyboard.press('ArrowRight')
  await parado(page, 0)
  // o card aparece sozinho, sem hover
  await expect(entrarNoBrava(page)).toBeVisible({ timeout: 3_000 })
  // e o alvo do andar (Tab) continua levando ao "Entrar no projeto"
  await rua(page).locator('[data-rua-alvo]').focus()
  await expect(entrarNoBrava(page)).toBeVisible()
  await entrarNoBrava(page).click()
  await noEstado(page, 'galeria')
}

const card = (page: Page) => page.locator('[data-card-projeto]')
const galeria = (page: Page) => page.locator('[data-galeria]')
const fotoVisivel = (page: Page) => galeria(page).locator('[data-foto]:not([style*="hidden"]) [data-foto-img]').first()

test.describe('explorador: do andar às fotos', () => {
  test('entrar no Brava: a galeria no living, com o card ao lado; sem "Próximo projeto"; foco no título; página travada', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await entraNoBrava(page)
    // a foto e o heading do cômodo que a imagem de perto mostra, na primeira foto
    await expect(galeria(page).getByRole('heading', { level: 3, name: INICIAL.nome })).toBeVisible()
    await expect(galeria(page).locator(`[data-foto-img][alt^="${INICIAL.nome}"]`)).toHaveCount(1)
    if (INICIAL.fotos.length > 1) await expect(galeria(page)).toContainText(`1 / ${INICIAL.fotos.length}`)
    await expect.poll(() => fotoVisivel(page).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
    const aba = galeria(page).getByRole('navigation', { name: 'Cômodos do projeto' }).getByRole('button', { name: INICIAL.nome })
    await expect(aba).toHaveAttribute('aria-current', 'true')
    // as abas têm 44 px de altura (alvo de toque)
    for (const b of await galeria(page).locator('[data-abas] button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // o card do projeto junto das fotos
    const titulo = card(page).getByRole('heading', { level: 3, name: BRAVA.nome })
    await expect(titulo).toBeVisible()
    await expect(titulo).toBeFocused()
    await expect(card(page)).toContainText('12º andar')
    await expect(card(page)).toContainText(BRAVA.conceito)
    await expect(card(page)).not.toContainText(/a definir|null/i)
    await expect(card(page).getByRole('button', { name: 'Voltar à rua' })).toBeVisible()
    // o Brava é o único projeto da rua: não há próximo
    await expect(card(page).getByRole('button', { name: /Próximo projeto/ })).toHaveCount(0)
    await expect(page.locator('html')).toHaveClass(/travado/)
    // a rua fica inerte por baixo
    await expect(page.locator('[data-rua-regua]')).toHaveAttribute('inert', '')
    expect(erros).toEqual([])
  })

  test('nenhum canvas WebGL: a página só tem os canvas 2D do palco, nem ao entrar', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __webgl: number }
      w.__webgl = 0
      const orig = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
        if (/webgl/i.test(tipo)) w.__webgl++
        return (orig as (...a: unknown[]) => unknown).call(this, tipo, ...resto)
      } as typeof orig
    })
    await entraNoBrava(page)
    const canvas = await page.evaluate(() =>
      [...document.querySelectorAll('canvas')].map((c) => ({
        noPalco: !!c.closest('section[data-rua]'),
        doisD: c.getContext('2d') !== null,
      })),
    )
    expect(canvas.length).toBeGreaterThan(0)
    for (const c of canvas) expect(c).toEqual({ noPalco: true, doisD: true })
    expect(await page.evaluate(() => (window as unknown as { __webgl: number }).__webgl)).toBe(0)
  })

  test('trocar de foto e de cômodo; "Voltar à rua" faz o caminho inverso (foco devolvido a "Entrar no projeto")', async ({ page }) => {
    await entraNoBrava(page)
    const g = galeria(page)
    // seta para a direita: a próxima foto (dissolve entre as duas <figure>)
    const antes = await fotoVisivel(page).getAttribute('alt')
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => fotoVisivel(page).getAttribute('alt')).not.toBe(antes)

    // outro cômodo pela aba
    await g.getByRole('button', { name: 'Lavabo' }).click()
    await expect(g.getByRole('heading', { level: 3, name: 'Lavabo' })).toBeVisible()
    await expect(g.getByRole('button', { name: 'Lavabo' })).toHaveAttribute('aria-current', 'true')
    await expect(g.locator('[data-foto-img][alt^="Lavabo"]')).toHaveCount(1)

    // "Voltar à rua": o palco volta à frente do prédio (não é um corte), com o card e o foco em "Entrar no projeto"
    await card(page).getByRole('button', { name: 'Voltar à rua' }).click()
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'true')
    await noEstado(page, 'rua')
    await parado(page, 0)
    await expect(entrarNoBrava(page)).toBeFocused()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // a página volta a andar pela rua
    await page.keyboard.press('ArrowLeft')
    await parado(page, 'geral')
  })

  test('Esc na galeria volta à rua', async ({ page }) => {
    await entraNoBrava(page)
    await page.keyboard.press('Escape')
    await noEstado(page, 'rua')
    await parado(page, 0)
    await expect(entrarNoBrava(page)).toBeFocused()
  })

  test('uma troca de foto que chega depois do Esc não muda a galeria da entrada seguinte', async ({ page }) => {
    await entraNoBrava(page)
    // daqui em diante as fotos demoram: a troca pedida fica esperando a imagem
    await page.route('**/_next/image**', async (r) => {
      await new Promise((ok) => setTimeout(ok, 6000))
      await r.continue().catch(() => {})
    })
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    await noEstado(page, 'rua')
    await entrarNoBrava(page).click()
    await noEstado(page, 'galeria')
    // a troca velha (6 s) já teve tempo de chegar, com a galeria aberta de novo: ela continua na primeira foto
    await page.waitForTimeout(4500)
    await expect(galeria(page).getByRole('heading', { level: 3, name: INICIAL.nome })).toBeVisible()
    await expect(fotoVisivel(page)).toHaveAttribute('alt', new RegExp(`^${INICIAL.nome}, ${BRAVA.nome}(, foto 1 de|$)`))
    if (INICIAL.fotos.length > 1) await expect(galeria(page)).toContainText(`1 / ${INICIAL.fotos.length}`)
    // e a galeria não ficou presa na troca velha: a seta ainda anda para a foto seguinte
    await page.unroute('**/_next/image**')
    await page.keyboard.press('ArrowRight')
    await expect(galeria(page)).toContainText(`2 / ${INICIAL.fotos.length}`)
  })

  test('âncora da nav com o explorador aberto fecha o explorador antes de rolar (Review Focus 3)', async ({ page }) => {
    await entraNoBrava(page)
    await page.locator('[data-site-header]').getByRole('link', { name: 'Processo' }).click()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua')
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    await expect.poll(() => page.evaluate(() => document.querySelector('#processo')!.getBoundingClientRect().top), { timeout: 10_000 }).toBeLessThan(200)
    await expect(galeria(page)).toBeHidden()
  })

  test('voltar do navegador com o explorador aberto volta à rua pelo caminho inverso, sem sair da página (Review Focus 3)', async ({ page }) => {
    await entraNoBrava(page)
    const url = page.url()
    await page.goBack()
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'true')
    await noEstado(page, 'rua')
    expect(page.url()).toBe(url)
    await parado(page, 0)
    await expect(entrarNoBrava(page)).toBeFocused()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // e de novo: entra outra vez sem empilhar entradas extras
    await entrarNoBrava(page).click()
    await noEstado(page, 'galeria')
  })

  /** a rua limpa: explorador fechado, nada da pintura por cima, página destravada */
  async function ruaLimpa(page: Page) {
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua')
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false')
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    const pintura = () =>
      page.locator('section[data-rua] canvas').first().evaluate((c: HTMLCanvasElement) => {
        const r = c.getBoundingClientRect()
        return {
          z: c.style.zIndex,
          vis: getComputedStyle(c).visibility,
          fora: r.bottom <= 0 || r.top >= innerHeight,
        }
      })
    expect((await pintura()).z).toBe('')
    const foraOuOculta = async () => {
      const p = await pintura()
      return p.vis === 'hidden' || p.fora
    }
    await expect.poll(foraOuOculta, { timeout: 5_000 }).toBe(true)
    await page.waitForTimeout(500)
    expect(await foraOuOculta()).toBe(true)
    await expect(galeria(page)).toBeHidden()
  }

  /** com a rua de volta à vista, a pintura precisa estar oculta ou transparente de verdade, sem restos da entrada */
  async function pinturaSemRestos(page: Page) {
    await page.evaluate(() => document.querySelector('#casa')!.scrollIntoView({ behavior: 'instant' }))
    await expect
      .poll(
        () =>
          page
            .locator('section[data-rua] canvas')
            .first()
            .evaluate((c: HTMLCanvasElement) => {
              const cs = getComputedStyle(c)
              return cs.visibility === 'hidden' || Number(cs.opacity) === 0
            }),
        { timeout: 5_000 },
      )
      .toBe(true)
  }

  for (const como of ['voltar do navegador', 'âncora da nav'] as const) {
    test(`${como} a ~300 ms da entrada, com a imagem de perto atrasada: a rua fica limpa e continua limpa`, async ({ page }) => {
      await page.route(/perto-brava/, async (r) => {
        await new Promise((res) => setTimeout(res, 1500))
        await r.continue().catch(() => {})
      })
      await page.goto('/')
      await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
      await page.keyboard.press('ArrowRight')
      await parado(page, 0)
      await rua(page).locator('[data-rua-alvo]').focus()
      await entrarNoBrava(page).click()
      await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'true')
      await page.waitForTimeout(300)
      if (como === 'voltar do navegador') await page.goBack()
      else await page.locator('[data-site-header]').getByRole('link', { name: 'Processo' }).click()
      await ruaLimpa(page)
      // os passos assíncronos da entrada (a imagem de perto chega aos 1,5 s) não voltam a pintar por cima
      await page.waitForTimeout(2000)
      await ruaLimpa(page)
      if (como === 'voltar do navegador') await parado(page, 0)
      else
        await expect
          .poll(() => page.evaluate(() => document.querySelector('#processo')!.getBoundingClientRect().top))
          .toBeLessThan(200)
      await pinturaSemRestos(page)
    })
  }

  test('cliques repetidos e Esc durante a entrada não quebram nada (Review Focus 1)', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await rua(page).locator('[data-rua-alvo]').focus()
    const entrar = entrarNoBrava(page)
    await entrar.dblclick()
    await entrar.click({ force: true }).catch(() => {})
    for (let k = 0; k < 3; k++) await page.keyboard.press('Escape')
    await noEstado(page, 'galeria')
    await expect(rua(page)).toHaveAttribute('data-foco', '0')
    // uma única entrada na história: um voltar já fecha o explorador
    await page.goBack()
    await noEstado(page, 'rua')
  })

  test('sem a imagem de perto, o zoom é suave sobre a frente e a entrada funciona (Review Focus 5)', async ({ page }) => {
    await page.route(/perto-brava/, (r) => r.abort())
    await entraNoBrava(page)
    await expect(card(page).getByRole('heading', { level: 3, name: BRAVA.nome })).toBeVisible()
    await expect(galeria(page).getByRole('heading', { level: 3, name: INICIAL.nome })).toBeVisible()
  })

  test.describe('movimento reduzido', () => {
    test.use({ reducedMotion: 'reduce' })
    test('só fades: a galeria abre direto, com o card, e o Esc volta à rua', async ({ page }) => {
      await entraNoBrava(page)
      await expect(page.locator('section[data-rua] canvas').first()).toBeHidden()
      await expect(galeria(page).getByRole('heading', { level: 3, name: INICIAL.nome })).toBeVisible()
      await expect(card(page).getByRole('heading', { level: 3, name: BRAVA.nome })).toBeVisible()
      await page.keyboard.press('Escape')
      await noEstado(page, 'rua')
      await expect(entrarNoBrava(page)).toBeFocused()
    })
  })

  test.describe('tablet em pé', () => {
    test.use({ viewport: { width: 820, height: 1180 } })
    test('o card entra por baixo (é uma faixa de ponta a ponta) e nunca passa da borda da tela', async ({ page }) => {
      await page.goto('/')
      await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
      await page.keyboard.press('ArrowRight')
      await parado(page, 0)
      // mede a borda direita do card a cada quadro, durante toda a entrada
      await page.evaluate(() => {
        const w = window as unknown as { __direita: number }
        w.__direita = 0
        const mede = () => {
          const c = document.querySelector<HTMLElement>('[data-card-projeto]')
          if (c && getComputedStyle(c).visibility !== 'hidden') w.__direita = Math.max(w.__direita, c.getBoundingClientRect().right)
          requestAnimationFrame(mede)
        }
        requestAnimationFrame(mede)
      })
      await rua(page).locator('[data-rua-alvo]').focus()
      await entrarNoBrava(page).click()
      await noEstado(page, 'galeria')
      await page.waitForTimeout(300)
      const direita = await page.evaluate(() => (window as unknown as { __direita: number }).__direita)
      expect(direita).toBeGreaterThan(0)
      expect(direita).toBeLessThanOrEqual(820 + 0.5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    })
  })

  test.describe('celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    test('entra pelo card; a foto e o card do projeto na tela, sem rolagem horizontal; abas', async ({ page }) => {
      await page.goto('/')
      await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
      await page.getByRole('button', { name: 'Próximo prédio' }).tap()
      await parado(page, 0)
      // o card aparece sozinho: um toque só entra
      await expect(entrarNoBrava(page)).toBeVisible({ timeout: 3_000 })
      await entrarNoBrava(page).tap()
      await noEstado(page, 'galeria')
      await expect(fotoVisivel(page)).toBeInViewport()
      await expect(card(page).getByRole('heading', { level: 3, name: BRAVA.nome })).toBeInViewport()
      await expect(card(page).getByRole('button', { name: 'Voltar à rua' })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await expect(page.locator('[data-abas] button')).toHaveCount(BRAVA.rooms.length)
      await page.locator('[data-abas]').getByRole('button', { name: 'Lavabo' }).tap()
      await expect(galeria(page).getByRole('heading', { level: 3, name: 'Lavabo' })).toBeVisible()
    })
  })
})
