import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { getProject } from '../../src/content/projetos'

// O explorador sem a maquete: entrar no Brava (o 12º andar do prédio 3) vai do andar aceso até o filme de fotos do
// projeto, parado na primeira foto do cômodo que a imagem de perto mostra (o living), centralizada; "Voltar à rua"
// faz o caminho inverso a partir da foto mais central. Com o Brava sozinho na rua, não há "Próximo projeto". Âncora
// da nav e voltar do navegador fechando o explorador (Review Focus 3), entradas rápidas durante a transição (Review
// Focus 1), imagem de perto ausente (Review Focus 5), o filme quieto depois do Esc, tablet em pé e celular (pilha).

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
const filme = (page: Page) => page.locator('[data-filme]')
const indice = (page: Page) => galeria(page).getByRole('navigation', { name: 'Cômodos do projeto' })
/** a foto mais central do filme (o índice dela na faixa) */
const central = async (page: Page) => Number(await filme(page).getAttribute('data-central'))
/** o índice, na faixa, da primeira foto de um cômodo */
const primeiraDe = (id: string) => {
  let n = 0
  for (const r of BRAVA.rooms) {
    if (r.id === id) return n
    n += r.fotos.length
  }
  throw new Error(id)
}
/** quanto o centro da foto i está fora do centro da tela (px) */
const foraDoCentro = (page: Page, i: number) =>
  page.locator(`[data-filme-foto="${i}"]`).evaluate((el) => {
    const r = el.getBoundingClientRect()
    return Math.abs(r.left + r.width / 2 - innerWidth / 2)
  })
/** a faixa parada (a inércia acabou): o transform não muda entre dois quadros */
async function faixaParada(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((ok) => {
            const f = document.querySelector('[data-filme] [data-filme-foto]')!.parentElement!
            const a = f.style.transform
            requestAnimationFrame(() => requestAnimationFrame(() => ok(f.style.transform === a)))
          }),
      ),
    )
    .toBe(true)
}

test.describe('explorador: do andar às fotos', () => {
  test('entrar no Brava: o filme parado no living, centralizado, com o índice no Living; sem "Próximo projeto"; foco no nome; página travada', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await entraNoBrava(page)
    // o filme, no computador: a primeira foto do living no centro da tela
    await expect(filme(page)).toHaveAttribute('data-modo', 'filme')
    const i = primeiraDe(INICIAL.id)
    await expect(filme(page)).toHaveAttribute('data-central', String(i))
    expect(await foraDoCentro(page, i)).toBeLessThanOrEqual(2)
    const foto = page.locator(`[data-filme-foto="${i}"] img`)
    await expect(foto).toHaveAttribute('alt', new RegExp(`^${INICIAL.nome}, ${BRAVA.nome}`))
    await expect.poll(() => foto.evaluate((im: HTMLImageElement) => im.complete && im.naturalWidth > 0)).toBe(true)
    // todas as fotos na mesma altura, cada uma na proporção natural (nada cortado para caber)
    const medidas = await page.locator('[data-filme-foto]').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { w: r.width, h: r.height }
      }),
    )
    const fotos = BRAVA.rooms.flatMap((r) => r.fotos)
    expect(medidas).toHaveLength(fotos.length)
    for (const m of medidas) expect(Math.abs(m.h - medidas[0].h)).toBeLessThan(0.5)
    // a altura fica em ~84% da altura útil (entre a barra do topo e a linha de baixo)
    const util = await page.locator('[data-filme-foto]').first().evaluate((el) => el.parentElement!.parentElement!.clientHeight)
    expect(medidas[0].h / util).toBeGreaterThan(0.8)
    expect(medidas[0].h / util).toBeLessThan(0.88)
    // a lâmina do texto do projeto abre a faixa
    await expect(page.locator('[data-filme-lamina]')).toContainText(BRAVA.conceito)
    // o índice dos cômodos, com o atual marcado
    await expect(indice(page).getByRole('button', { name: INICIAL.nome, exact: true })).toHaveAttribute('aria-current', 'true')
    await expect(indice(page).locator('[aria-current]')).toHaveCount(1)
    // sem contador, sem setas desenhadas: só texto
    await expect(galeria(page)).not.toContainText(/\d+\s*\/\s*\d+|\d+ de \d+/)
    await expect(galeria(page).getByRole('button', { name: /Próxima foto|Foto anterior/ })).toHaveCount(0)
    // os itens do índice e as ações têm 44 px de altura (alvo de toque)
    for (const b of await galeria(page).locator('[data-filme-linha] button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    // a linha de baixo: o nome, o andar e "Voltar à rua"
    const titulo = card(page).getByRole('heading', { level: 3, name: BRAVA.nome })
    await expect(titulo).toBeVisible()
    await expect(titulo).toBeFocused()
    await expect(card(page)).toContainText('12º andar')
    await expect(card(page)).not.toContainText(/a definir|null/i)
    await expect(card(page).getByRole('button', { name: 'Voltar à rua' })).toBeVisible()
    // o Brava é o único projeto da rua: não há próximo
    await expect(card(page).getByRole('button', { name: /Próximo projeto/ })).toHaveCount(0)
    await expect(page.locator('html')).toHaveClass(/travado/)
    // a rua fica inerte por baixo
    await expect(page.locator('[data-rua-regua]')).toHaveAttribute('inert', '')
    // só as fotos perto da tela carregam já; as outras ficam para depois
    const cargas = await page.locator('[data-filme-foto] img').evaluateAll((ims) => ims.map((im) => (im as HTMLImageElement).loading))
    expect(cargas.filter((l) => l === 'lazy').length).toBeGreaterThan(fotos.length / 2)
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

  test('a seta, a roda, o clique numa foto e o índice andam a faixa; "Voltar à rua" faz o caminho inverso (foco devolvido a "Entrar no projeto")', async ({ page }) => {
    await entraNoBrava(page)
    const i = primeiraDe(INICIAL.id)
    // seta para a direita: uma foto para a direita, centralizada
    await page.keyboard.press('ArrowRight')
    await expect(filme(page)).toHaveAttribute('data-central', String(i + 1))
    await faixaParada(page)
    expect(await foraDoCentro(page, i + 1)).toBeLessThanOrEqual(2)
    // e para a esquerda, de volta
    await page.keyboard.press('ArrowLeft')
    await expect(filme(page)).toHaveAttribute('data-central', String(i))
    await faixaParada(page)

    // a roda (vertical) anda a faixa para a direita, sem rolar a página
    const y = await page.evaluate(() => scrollY)
    await page.mouse.move(700, 400)
    for (let k = 0; k < 4; k++) await page.mouse.wheel(0, 300)
    await expect.poll(() => central(page)).toBeGreaterThan(i + 1)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await faixaParada(page)

    // um clique numa foto à direita do centro a centraliza
    const alvo = (await central(page)) + 1
    await page.locator(`[data-filme-foto="${alvo}"]`).click({ position: { x: 20, y: 40 } })
    await expect(filme(page)).toHaveAttribute('data-central', String(alvo))
    await faixaParada(page)
    expect(await foraDoCentro(page, alvo)).toBeLessThanOrEqual(2)

    // o índice: "Suíte casal" leva à primeira foto da suíte e a marca como atual
    const suite = BRAVA.rooms.find((r) => r.id === 'suite-casal')!
    await indice(page).getByRole('button', { name: suite.nome, exact: true }).click()
    await expect(filme(page)).toHaveAttribute('data-central', String(primeiraDe('suite-casal')))
    await expect(indice(page).getByRole('button', { name: suite.nome, exact: true })).toHaveAttribute('aria-current', 'true')
    await expect(indice(page).locator('[aria-current]')).toHaveCount(1)
    await faixaParada(page)
    expect(await foraDoCentro(page, primeiraDe('suite-casal'))).toBeLessThanOrEqual(2)

    // arrastar para a esquerda anda para a direita
    const antes = await central(page)
    await page.mouse.move(1000, 400)
    await page.mouse.down()
    await page.mouse.move(800, 400, { steps: 6 })
    await page.mouse.move(400, 400, { steps: 6 })
    await page.mouse.up()
    await expect.poll(() => central(page)).toBeGreaterThan(antes)
    await faixaParada(page)

    // "Voltar à rua": sai da foto mais central (ela fica por último) e o palco volta à frente do prédio (não é um
    // corte), com o card e o foco em "Entrar no projeto"
    const saida = await central(page)
    await page.evaluate((n) => {
      const w = window as unknown as { __ultima: string }
      const fotos = [...document.querySelectorAll<HTMLElement>('[data-filme-foto]')]
      const le = () => {
        // a foto mais opaca enquanto a galeria some
        const vis = fotos.filter((f) => Number(getComputedStyle(f).opacity) > 0.5).map((f) => f.dataset.filmeFoto)
        if (vis.length === 1) w.__ultima = vis[0]!
        if (document.querySelector('section[data-rua]')!.getAttribute('data-explorador') !== 'rua' || !w.__ultima) requestAnimationFrame(le)
      }
      w.__ultima = ''
      void n
      requestAnimationFrame(le)
    }, saida)
    await card(page).getByRole('button', { name: 'Voltar à rua' }).click()
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'true')
    await expect.poll(() => page.evaluate(() => (window as unknown as { __ultima: string }).__ultima)).toBe(String(saida))
    await noEstado(page, 'rua')
    await parado(page, 0)
    await expect(entrarNoBrava(page)).toBeFocused()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    // a página volta a andar pela rua
    await page.keyboard.press('ArrowLeft')
    await parado(page, 'geral')
  })

  test('pegar a faixa deslizando só a para (sem salto nem foto centralizada); arrastar sobre o texto não a move', async ({ page }) => {
    await entraNoBrava(page)
    const tx = () =>
      page.evaluate(() => new DOMMatrix(document.querySelector('[data-filme] [data-filme-foto]')!.parentElement!.style.transform).m41)
    // um gesto longo de roda: a faixa desliza; um toque numa foto a pega onde está
    await page.mouse.move(700, 400)
    for (let k = 0; k < 4; k++) await page.mouse.wheel(0, 600)
    await page.waitForTimeout(60)
    await page.mouse.down()
    const pego = await tx()
    await page.mouse.up()
    await page.waitForTimeout(500)
    // parou ali (não voltou atrás, não seguiu deslizando, não foi centralizar a foto do toque)
    expect(Math.abs((await tx()) - pego)).toBeLessThanOrEqual(1)

    // arrastar sobre a lâmina do texto não anda a faixa (o gesto seleciona o texto)
    await indice(page).getByRole('button', { name: 'Cozinha e jantar', exact: true }).click()
    await faixaParada(page)
    const antes = await tx()
    const lamina = (await page.locator('[data-filme-lamina] p').last().boundingBox())!
    await page.mouse.move(lamina.x + 20, lamina.y + 10)
    await page.mouse.down()
    await page.mouse.move(lamina.x + 220, lamina.y + 40, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    expect(await tx()).toBe(antes)
    expect(await page.evaluate(() => getSelection()!.toString().length)).toBeGreaterThan(0)
  })

  test('Esc na galeria volta à rua', async ({ page }) => {
    await entraNoBrava(page)
    await page.keyboard.press('Escape')
    await noEstado(page, 'rua')
    await parado(page, 0)
    await expect(entrarNoBrava(page)).toBeFocused()
  })

  test('a faixa andando no Esc não mexe na entrada seguinte: ela abre de novo no living, centralizado', async ({ page }) => {
    await entraNoBrava(page)
    // um gesto longo (a inércia ainda corre) e o Esc logo em seguida
    await page.mouse.move(700, 400)
    for (let k = 0; k < 6; k++) await page.mouse.wheel(0, 500)
    await page.keyboard.press('Escape')
    await noEstado(page, 'rua')
    await entrarNoBrava(page).click()
    await noEstado(page, 'galeria')
    const i = primeiraDe(INICIAL.id)
    await expect(filme(page)).toHaveAttribute('data-central', String(i))
    await page.waitForTimeout(600)
    await expect(filme(page)).toHaveAttribute('data-central', String(i))
    expect(await foraDoCentro(page, i)).toBeLessThanOrEqual(2)
    await expect(indice(page).getByRole('button', { name: INICIAL.nome, exact: true })).toHaveAttribute('aria-current', 'true')
    // e o filme não ficou preso: a seta ainda anda
    await page.keyboard.press('ArrowRight')
    await expect(filme(page)).toHaveAttribute('data-central', String(i + 1))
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
    // o card fica inerte assim que a entrada começa: o clique extra só vale se ainda o pegar (sem esperar o teste todo)
    await entrar.click({ force: true, timeout: 400 }).catch(() => {})
    // os Esc têm de cair durante a entrada (se ela ficar curta demais, o teste avisa aqui)
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'true')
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
    await expect(filme(page)).toHaveAttribute('data-central', String(primeiraDe(INICIAL.id)))
  })

  test.describe('movimento reduzido', () => {
    test.use({ reducedMotion: 'reduce' })
    test('só fades e saltos: o filme abre direto no living, a seta salta sem deslizar, e o Esc volta à rua', async ({ page }) => {
      await entraNoBrava(page)
      await expect(page.locator('section[data-rua] canvas').first()).toBeHidden()
      const i = primeiraDe(INICIAL.id)
      await expect(filme(page)).toHaveAttribute('data-central', String(i))
      await expect(card(page).getByRole('heading', { level: 3, name: BRAVA.nome })).toBeVisible()
      // a seta salta direto para a foto seguinte (no mesmo quadro, sem inércia)
      await page.keyboard.press('ArrowRight')
      expect(await foraDoCentro(page, i + 1)).toBeLessThanOrEqual(2)
      await page.keyboard.press('Escape')
      await noEstado(page, 'rua')
      await expect(entrarNoBrava(page)).toBeFocused()
    })
  })

  test.describe('tablet em pé', () => {
    test.use({ viewport: { width: 820, height: 1180 } })
    test('o filme cabe na largura: nenhuma foto mais larga que a tela, a linha de baixo inteira na tela, sem rolagem horizontal', async ({ page }) => {
      await entraNoBrava(page)
      await expect(filme(page)).toHaveAttribute('data-modo', 'filme')
      const larguras = await page.locator('[data-filme-foto]').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width))
      for (const w of larguras) expect(w).toBeLessThanOrEqual(820)
      const linha = await page.locator('[data-filme-linha]').boundingBox()
      expect(linha!.x).toBeGreaterThanOrEqual(0)
      expect(linha!.x + linha!.width).toBeLessThanOrEqual(820 + 0.5)
      expect(linha!.y + linha!.height).toBeLessThanOrEqual(1180 + 0.5)
      await expect(card(page).getByRole('button', { name: 'Voltar à rua' })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    })
  })

  test.describe('tablet a 900 x 1100', () => {
    test.use({ viewport: { width: 900, height: 1100 } })
    test('com o menu aberto sobre o filme, a roda não anda a faixa (I2)', async ({ page }) => {
      await entraNoBrava(page)
      await expect(filme(page)).toHaveAttribute('data-modo', 'filme')
      await faixaParada(page)
      const faixa = page.locator('[data-filme] [data-filme-foto]').first().locator('..')
      const menu = page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Menu' })
      await menu.click()
      await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Fechar' })).toHaveAttribute('aria-expanded', 'true')
      const antes = await faixa.evaluate((el) => (el as HTMLElement).style.transform)
      // a roda sobre o painel do menu e sobre o botão "Fechar" (fora do painel)
      const fechar = (await page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Fechar' }).boundingBox())!
      for (const [x, y] of [
        [450, 600],
        [fechar.x + fechar.width / 2, fechar.y + fechar.height / 2],
      ]) {
        await page.mouse.move(x, y)
        for (let k = 0; k < 4; k++) {
          await page.mouse.wheel(0, 300)
          await page.waitForTimeout(100)
        }
      }
      await page.waitForTimeout(600)
      expect(await faixa.evaluate((el) => (el as HTMLElement).style.transform)).toBe(antes)
      // controle: com o menu fechado, a mesma roda anda a faixa
      await page.keyboard.press('Escape')
      await expect(menu).toHaveAttribute('aria-expanded', 'false')
      await page.mouse.move(450, 600)
      await page.mouse.wheel(0, 300)
      await expect.poll(() => faixa.evaluate((el) => (el as HTMLElement).style.transform)).not.toBe(antes)
    })
  })

  test.describe('celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    test('entra pelo card; as fotos empilhadas na largura toda, o nome e o índice presos no topo, sem rolagem horizontal', async ({ page }) => {
      await page.goto('/')
      await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
      await page.getByRole('button', { name: 'Próximo prédio' }).tap()
      await parado(page, 0)
      // o card aparece sozinho: um toque só entra
      await expect(entrarNoBrava(page)).toBeVisible({ timeout: 3_000 })
      await entrarNoBrava(page).tap()
      await noEstado(page, 'galeria')
      await expect(filme(page)).toHaveAttribute('data-modo', 'pilha')
      // a primeira foto do living na tela, logo abaixo do índice
      const i = primeiraDe(INICIAL.id)
      await expect(page.locator(`[data-filme-foto="${i}"]`)).toBeInViewport()
      await expect(indice(page).getByRole('button', { name: INICIAL.nome, exact: true })).toHaveAttribute('aria-current', 'true')
      // empilhadas: largura toda, uma embaixo da outra, na proporção natural
      const caixas = await page.locator('[data-filme-foto]').evaluateAll((els) =>
        els.slice(0, 6).map((el) => {
          const r = el.getBoundingClientRect()
          return { x: r.x, w: r.width, h: r.height, top: r.top, bottom: r.bottom }
        }),
      )
      const fotos = BRAVA.rooms.flatMap((r) => r.fotos)
      for (const c of caixas) {
        expect(c.x).toBe(0)
        expect(c.w).toBe(390)
      }
      for (let k = 1; k < caixas.length; k++) expect(caixas[k].top).toBeGreaterThanOrEqual(caixas[k - 1].bottom)
      expect(fotos.length).toBe(30)
      await expect(card(page).getByRole('heading', { level: 3, name: BRAVA.nome })).toBeInViewport()
      await expect(card(page).getByRole('button', { name: 'Voltar à rua' })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await expect(page.locator('[data-abas] button')).toHaveCount(BRAVA.rooms.length)
      // o índice leva ao cômodo e o marca
      await page.locator('[data-abas]').getByRole('button', { name: 'Lavabo' }).tap()
      await expect(page.locator(`[data-filme-foto="${primeiraDe('lavabo')}"]`)).toBeInViewport()
      await expect(indice(page).getByRole('button', { name: 'Lavabo', exact: true })).toHaveAttribute('aria-current', 'true')
      // o nome e o índice continuam presos no topo
      await expect(card(page).getByRole('heading', { level: 3, name: BRAVA.nome })).toBeInViewport()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      await card(page).getByRole('button', { name: 'Voltar à rua' }).tap()
      await noEstado(page, 'rua')
    })
  })
})
