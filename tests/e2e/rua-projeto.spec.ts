import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { getProject } from '../../src/content/projetos'

// R3 · Os estados `projeto` e `galeria` do explorador: entrar no Pedra, abrir cômodos, voltar, "Próximo projeto"
// parando no "Em breve" (Review Focus 2), âncora da nav e voltar do navegador fechando o explorador (Review Focus 3),
// entradas rápidas durante a transição (Review Focus 1), imagem de perto ausente (Review Focus 5) e celular.
// Este projeto (chromium headless, sem GPU) não tem WebGL utilizável: a planta é a imagem fixa do corte.

const PEDRA = getProject('apartamento-pedra')!
const rua = (page: Page) => page.locator('section[data-rua]')

async function parado(page: Page, foco: number | 'geral') {
  await expect(rua(page)).toHaveAttribute('data-foco', String(foco), { timeout: 10_000 })
  await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
}

async function noEstado(page: Page, estado: 'rua' | 'projeto' | 'galeria') {
  await expect(rua(page)).toHaveAttribute('data-explorador', estado, { timeout: 15_000 })
  await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })
}

/** anda até o Pedra e entra pelo botão do card */
async function entraNoPedra(page: Page) {
  await page.goto('/')
  await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
  await parado(page, 'geral')
  await page.keyboard.press('ArrowRight')
  await parado(page, 0)
  // o Tab leva ao alvo da construção, que abre o card com "Entrar no projeto"
  await rua(page).locator('[data-rua-alvo]').focus()
  const entrar = rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ })
  await expect(entrar).toBeVisible()
  await entrar.click()
  await noEstado(page, 'projeto')
}

const card = (page: Page) => page.locator('[data-card-projeto]')

test.describe('explorador: projeto e galeria', () => {
  test('entrar no Pedra: card com nome, texto, os 7 cômodos e as ações; foco no título; página travada', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await entraNoPedra(page)
    const titulo = card(page).getByRole('heading', { level: 3, name: PEDRA.nome })
    await expect(titulo).toBeVisible()
    await expect(titulo).toBeFocused()
    await expect(card(page)).toContainText(PEDRA.conceito)
    await expect(card(page).locator('ol button')).toHaveCount(PEDRA.rooms.length)
    // sem nulos e sem "A definir" (local a definir, metragem e ano nulos nos dados)
    await expect(card(page)).not.toContainText(/a definir|null/i)
    for (const nome of ['Ver fotos', 'Voltar à rua', 'Próximo projeto']) await expect(card(page).getByRole('button', { name: nome })).toBeVisible()
    // sem WebGL: a imagem fixa do corte, com um ponto por cômodo
    await expect(rua(page)).toHaveAttribute('data-maquete', 'imagem')
    await expect(page.locator('[data-corte-cena] img')).toBeVisible()
    await expect(page.locator('[data-pontos-fixos] button')).toHaveCount(PEDRA.rooms.length)
    await expect(page.locator('html')).toHaveClass(/travado/)
    // a rua fica inerte por baixo
    await expect(page.locator('[data-rua-regua]')).toHaveAttribute('inert', '')
    expect(erros).toEqual([])
  })

  test('abrir dois cômodos, trocar de foto, voltar à maquete e à rua (foco devolvido a "Entrar no projeto")', async ({ page }) => {
    await entraNoPedra(page)
    await card(page).getByRole('button', { name: 'Ver fotos', exact: true }).click()
    await noEstado(page, 'galeria')
    const galeria = page.locator('[data-galeria]')
    await expect(galeria.getByRole('heading', { level: 3, name: 'Living' })).toBeVisible()
    const living = galeria.getByRole('navigation', { name: 'Cômodos do projeto' }).getByRole('button', { name: 'Living' })
    await expect(living).toHaveAttribute('aria-current', 'true')
    await expect(living).toBeFocused()
    const foto = galeria.locator('[data-foto]:not([style*="hidden"]) [data-foto-img]').first()
    await expect(galeria.locator('[data-foto-img][alt^="Living"]')).toHaveCount(1)
    await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)

    // seta para a direita: a próxima foto do living (dissolve entre as duas <figure>)
    await page.keyboard.press('ArrowRight')
    await expect(galeria).toContainText(`2 / ${PEDRA.rooms.find((r) => r.id === 'living')!.fotos.length}`)

    // segundo cômodo pela aba
    await galeria.getByRole('button', { name: 'Lavabo' }).click()
    await expect(galeria.getByRole('heading', { level: 3, name: 'Lavabo' })).toBeVisible()
    await expect(galeria.getByRole('button', { name: 'Lavabo' })).toHaveAttribute('aria-current', 'true')
    await expect(galeria.locator('[data-foto-img][alt^="Lavabo"]')).toHaveCount(1)

    // Esc volta um nível: à maquete
    await page.keyboard.press('Escape')
    await noEstado(page, 'projeto')
    await expect(card(page).locator('[data-comodo="lavabo"]')).toBeFocused()

    // um cômodo pela lista do card, e "← Voltar à maquete"
    await card(page).getByRole('button', { name: /Suíte casal/ }).click()
    await noEstado(page, 'galeria')
    await expect(galeria.getByRole('heading', { level: 3, name: 'Suíte casal' })).toBeVisible()
    await galeria.getByRole('button', { name: /Voltar à maquete/ }).click()
    await noEstado(page, 'projeto')

    // "Voltar à rua": o palco volta à frente do Pedra, com o card e o foco em "Entrar no projeto"
    await card(page).getByRole('button', { name: 'Voltar à rua' }).click()
    await noEstado(page, 'rua')
    await parado(page, 0)
    await expect(rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ })).toBeFocused()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // a página volta a andar pela rua
    await page.keyboard.press('ArrowRight')
    await parado(page, 1)
  })

  test('"Próximo projeto" anda pela rua e para em frente ao "Em breve", sem abrir nada (Review Focus 2)', async ({ page }) => {
    await entraNoPedra(page)
    await card(page).getByRole('button', { name: 'Próximo projeto' }).click()
    await parado(page, 1)
    await noEstado(page, 'rua')
    const emBreve = rua(page).locator('[data-card="casa-terrea"]')
    await expect(emBreve).toBeVisible()
    await expect(emBreve).toContainText('Em breve')
    await expect(emBreve.getByRole('button')).toHaveCount(0)
    await expect(rua(page).locator('[data-rua-alvo]')).toBeFocused()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // e o clique nela não abre nada
    await rua(page).locator('[data-rua-alvo]').click({ force: true })
    await page.waitForTimeout(400)
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua')
  })

  test('âncora da nav com o explorador aberto fecha o explorador antes de rolar (Review Focus 3)', async ({ page }) => {
    await entraNoPedra(page)
    await card(page).getByRole('button', { name: 'Ver fotos', exact: true }).click()
    await noEstado(page, 'galeria')
    await page.locator('[data-site-header]').getByRole('link', { name: 'Processo' }).click()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua')
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    await expect.poll(() => page.evaluate(() => document.querySelector('#processo')!.getBoundingClientRect().top), { timeout: 10_000 }).toBeLessThan(200)
    await expect(page.locator('[data-galeria]')).toBeHidden()
  })

  test('voltar do navegador com o explorador aberto volta à rua, sem sair da página (Review Focus 3)', async ({ page }) => {
    await entraNoPedra(page)
    const url = page.url()
    await page.goBack()
    await noEstado(page, 'rua')
    expect(page.url()).toBe(url)
    await parado(page, 0)
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // e de novo: entra outra vez sem empilhar entradas extras
    await rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ }).click()
    await noEstado(page, 'projeto')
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
    // a âncora atravessa a rua até o fim: o estado salta para a última construção, cuja frente só então começa a
    // chegar (até lá o repouso mostra o recorte da vista geral, com a rua já fora da tela). Sob carga isso leva
    // alguns segundos (no máximo 5 s): espera a pintura oculta ou fora da tela e, depois, não pode mudar.
    const foraOuOculta = async () => {
      const p = await pintura()
      return p.vis === 'hidden' || p.fora
    }
    await expect.poll(foraOuOculta, { timeout: 5_000 }).toBe(true)
    await page.waitForTimeout(500)
    expect(await foraOuOculta()).toBe(true)
    await expect(page.locator('[data-projeto]')).toBeHidden()
    await expect(page.locator('[data-galeria]')).toBeHidden()
  }

  /**
   * "Fora da tela" não basta (passaria sem checar nada): com a rua de volta à vista, a pintura precisa estar oculta
   * ou transparente de verdade, sem restos da entrada por cima. Rola a rua para a vista, então vai por último.
   */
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
      await page.route(/perto-predio/, async (r) => {
        await new Promise((res) => setTimeout(res, 1500))
        await r.continue().catch(() => {})
      })
      await page.goto('/')
      await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
      await page.keyboard.press('ArrowRight')
      await parado(page, 0)
      await rua(page).locator('[data-rua-alvo]').focus()
      await rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ }).click()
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

  test('fechar durante a caminhada do "Próximo projeto": a âncora rola e a página não fica travada', async ({ page }) => {
    await entraNoPedra(page)
    await card(page).getByRole('button', { name: 'Próximo projeto' }).click()
    // espera a caminhada começar (o explorador já fechou a maquete)
    await expect(rua(page)).toHaveAttribute('data-animando', 'true', { timeout: 10_000 })
    await page.locator('[data-site-header]').getByRole('link', { name: 'Processo' }).click()
    await expect.poll(() => page.evaluate(() => document.querySelector('#processo')!.getBoundingClientRect().top), { timeout: 10_000 }).toBeLessThan(200)
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    await expect(rua(page)).toHaveAttribute('data-explorador', 'rua')
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false')
    // o "Em breve" não toma o foco depois
    await page.waitForTimeout(800)
    await expect(rua(page).locator('[data-rua-alvo]')).not.toBeFocused()
  })

  test('voltar do navegador na galeria: fade até a rua, com o foco em "Entrar no projeto"', async ({ page }) => {
    await entraNoPedra(page)
    await card(page).getByRole('button', { name: 'Ver fotos', exact: true }).click()
    await noEstado(page, 'galeria')
    await page.goBack()
    // não é um corte: a galeria ainda está saindo logo depois do voltar
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'true')
    await noEstado(page, 'rua')
    await parado(page, 0)
    await expect(rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ })).toBeFocused()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
  })

  test('cliques repetidos e Esc durante a entrada não quebram nada (Review Focus 1)', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await page.keyboard.press('ArrowRight')
    await parado(page, 0)
    await rua(page).locator('[data-rua-alvo]').focus()
    const entrar = rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ })
    await entrar.dblclick()
    await entrar.click({ force: true }).catch(() => {})
    for (let k = 0; k < 3; k++) await page.keyboard.press('Escape')
    await page.keyboard.press('ArrowRight')
    await noEstado(page, 'projeto')
    await expect(rua(page)).toHaveAttribute('data-foco', '0')
    // uma única entrada na história: um voltar já fecha o explorador
    await page.goBack()
    await noEstado(page, 'rua')
  })

  test('sem a imagem de perto, o zoom é suave sobre a frente e a entrada funciona (Review Focus 5)', async ({ page }) => {
    await page.route(/perto-predio/, (r) => r.abort())
    await entraNoPedra(page)
    await expect(card(page).getByRole('heading', { level: 3, name: PEDRA.nome })).toBeVisible()
  })

  test.describe('movimento reduzido', () => {
    test.use({ reducedMotion: 'reduce' })
    test('só fades: a maquete é a imagem fixa e a galeria abre', async ({ page }) => {
      await entraNoPedra(page)
      await expect(rua(page)).toHaveAttribute('data-maquete', 'imagem')
      // o canvas da pintura nunca aparece
      await expect(page.locator('section[data-rua] canvas').first()).toBeHidden()
      await card(page).getByRole('button', { name: 'Ver fotos', exact: true }).click()
      await noEstado(page, 'galeria')
      await page.keyboard.press('Escape')
      await noEstado(page, 'projeto')
      await page.keyboard.press('Escape')
      await noEstado(page, 'rua')
    })
  })

  test.describe('celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    test('1º toque mostra o card, 2º entra; card embaixo, sem rolagem horizontal; galeria com abas', async ({ page }) => {
      await page.goto('/')
      await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
      await page.getByRole('button', { name: 'Próxima construção' }).tap()
      await parado(page, 0)
      const entrar = rua(page).locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ })
      await rua(page).locator('[data-rua-alvo]').focus()
      await entrar.tap()
      await noEstado(page, 'projeto')
      const box = (await card(page).boundingBox())!
      expect(box.y).toBeGreaterThan(844 * 0.3)
      await expect(card(page).getByRole('button', { name: 'Ver fotos', exact: true })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await card(page).getByRole('button', { name: 'Ver fotos', exact: true }).tap()
      await noEstado(page, 'galeria')
      await expect(page.locator('[data-abas] button')).toHaveCount(PEDRA.rooms.length)
      await page.locator('[data-abas]').getByRole('button', { name: 'Cozinha e jantar' }).tap()
      await expect(page.locator('[data-galeria]').getByRole('heading', { level: 3, name: 'Cozinha e jantar' })).toBeVisible()
    })
  })
})
