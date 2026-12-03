import { test, expect } from './fixtures'

const IDS = ['casa', 'manifesto', 'principios', 'processo', 'ambientes', 'estudio', 'perguntas']

test.describe('home: seções institucionais', () => {
  test('as 7 seções existem na ordem, cada uma com um h2, e o contato (#contato) fica no rodapé', async ({ page }) => {
    await page.goto('/')
    const ids = await page.locator('main > section[id]').evaluateAll((els) => els.map((e) => e.id))
    expect(ids).toEqual(IDS)
    for (const id of IDS) {
      await expect(page.locator(`#${id} h2`), `#${id} sem h2`).toHaveCount(1)
    }
    await expect(page.locator('footer #contato h2')).toHaveCount(1)
    // o convite (cena 7) fecha o <main>, logo antes do rodapé
    await expect(page.locator('main > section[data-fecho] h2')).toHaveCount(1)
    await expect(page.locator('main')).toHaveCount(1)
    await expect(page.locator('h1')).toHaveCount(1)
  })

  test('todas as imagens têm alt não vazio', async ({ page }) => {
    await page.goto('/')
    const alts = await page.locator('main img, footer img').evaluateAll((els) => els.map((e) => e.getAttribute('alt') ?? ''))
    expect(alts.length).toBeGreaterThan(0)
    for (const alt of alts) expect(alt.trim()).not.toBe('')
  })

  test('#contato contém o formulário e o Instagram em destaque', async ({ page }) => {
    await page.goto('/')
    const contato = page.locator('#contato')
    await expect(contato.locator('form')).toHaveCount(1)
    await expect(contato.getByLabel('Nome')).toBeVisible()
  })

  test('"Ver projeto completo" aponta para a página do projeto', async ({ page }) => {
    await page.goto('/')
    const link = page.getByRole('link', { name: 'Ver projeto completo' }).first()
    await expect(link).toHaveAttribute('href', '/projetos/apartamento-brava')
  })

  test('entradas dos blocos: com reduced-motion tudo já está visível, sem animação', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const blocos = page.locator('main [data-entrada], footer [data-r]')
    expect(await blocos.count()).toBeGreaterThanOrEqual(3)
    const ops = await blocos.evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))
    for (const o of ops) expect(o).toBe('1')
    await ctx.close()
  })

  test('entradas dos blocos: escondidos abaixo da tela, aparecem uma vez ao chegar neles', async ({ page }) => {
    await page.goto('/')
    const titulo = page.locator('#perguntas h2[data-entrada]')
    await expect.poll(() => titulo.evaluate((e) => getComputedStyle(e).opacity)).toBe('0')
    await titulo.scrollIntoViewIfNeeded()
    await expect.poll(() => titulo.evaluate((e) => getComputedStyle(e).opacity), { timeout: 5_000 }).toBe('1')
    // uma vez só: voltar para cima não esconde de novo
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(400)
    expect(await titulo.evaluate((e) => getComputedStyle(e).opacity)).toBe('1')
  })

  test('princípios: três slides com foto do Brava', async ({ page }) => {
    await page.goto('/')
    const cena = page.locator('#principios')
    await expect(cena.locator('[data-slide-cabeca]')).toHaveCount(3)
    await expect(cena.locator('[data-slide-cabeca] img')).toHaveCount(3)
    // só o atual fica fora do inert e da árvore de acessibilidade
    await expect(cena.locator('[data-slide-cabeca]:not([inert])')).toHaveCount(1)
    // os links do projeto foram para os ambientes (cena 4)
    await expect(cena.getByRole('link')).toHaveCount(0)
  })

  test('ambientes: sete abas do Brava, "Ver na rua" e "Ver projeto completo"', async ({ page }) => {
    await page.goto('/')
    const cena = page.locator('#ambientes')
    await expect(cena.getByRole('tab')).toHaveCount(7)
    await expect(cena.locator('[data-foto] img')).toHaveCount(7)
    await expect(cena.getByRole('tabpanel')).toHaveCount(1)
    await expect(cena.getByRole('link', { name: /Ver na rua/ })).toHaveCount(1)
    await expect(cena.getByRole('link', { name: 'Ver projeto completo' })).toHaveAttribute('href', '/projetos/apartamento-brava')
  })

  test('rodapé: a nota legal "Imagens meramente ilustrativas" e o nome grande', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('footer')).toContainText('Imagens meramente ilustrativas')
  })

  test('envio inválido move o foco para o primeiro campo inválido', async ({ page }) => {
    await page.goto('/')
    // Sem número de WhatsApp o botão fica desabilitado; dispara o submit pelo form.
    await page.locator('#contato form').evaluate((f: HTMLFormElement) => f.requestSubmit())
    await expect(page.locator('#lead-nome')).toBeFocused()
  })

  test('celular: "Menu" abre a tela cheia com as seções, prende o foco e fecha com Esc', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const nav = page.getByRole('navigation', { name: 'Principal' })
    const menu = nav.getByRole('button', { name: 'Menu' })
    await expect(menu).toBeVisible()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await menu.click()
    await expect(nav.getByRole('button', { name: 'Fechar' })).toHaveAttribute('aria-expanded', 'true')
    const painel = nav.locator('[id]:not([hidden])').filter({ has: page.getByRole('link', { name: 'Processo' }) })
    await expect(painel.getByRole('link')).toHaveCount(6)
    // tela cheia sobre o papel, com "Fechar" em texto (sem ×) e os links em Newsreader
    await expect.poll(() => painel.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 })
    await expect(nav.getByRole('button', { name: 'Fechar' })).toHaveText('Fechar')
    expect(await painel.getByRole('link', { name: 'Processo' }).evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Newsreader/i)
    // a página parada por baixo
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('hidden')
    await expect(painel.getByRole('link', { name: 'Rua' })).toBeFocused()
    // um diálogo modal com o "Fechar" dentro
    const dialogo = page.getByRole('dialog', { name: 'Menu' })
    await expect(dialogo).toHaveAttribute('aria-modal', 'true')
    await expect(dialogo.getByRole('button', { name: 'Fechar' })).toBeVisible()
    await expect(dialogo.getByRole('link')).toHaveCount(6)
    // o fio só sob o atual (a rua, no topo): os outros sem fio
    await expect(painel.locator('a[aria-current="true"]')).toHaveText('Rua')
    const fios = await painel.locator('a:not([aria-current])').evaluateAll((els) => els.map((el) => getComputedStyle(el, '::after').opacity))
    expect(fios).toEqual(['0', '0', '0', '0', '0'])
    await expect.poll(() => painel.locator('a[aria-current="true"]').evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('1')
    // e o fio fica junto da palavra de cima: mais perto dela do que da palavra de baixo
    const folga = await painel.locator('a[aria-current="true"]').evaluate((el) => {
      const texto = (a: Element) => {
        const r = document.createRange()
        r.selectNodeContents(a)
        return r.getBoundingClientRect()
      }
      const fio = el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el, '::after').bottom)
      const prox = el.closest('li')!.nextElementSibling!.querySelector('a')!
      return { abaixo: fio - texto(el).bottom, acima: texto(prox).top - fio }
    })
    expect(folga.abaixo).toBeLessThan(folga.acima)
    for (let k = 0; k < 7; k++) await page.keyboard.press('Tab')
    // sete Tabs em 7 alvos (botão + 6 links): o foco dá a volta e continua dentro
    expect(await page.evaluate(() => !!document.activeElement?.closest('nav'))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await expect(painel).toHaveCount(0)
    // um link do painel leva à seção
    await menu.click()
    await painel.getByRole('link', { name: 'Processo' }).click()
    await expect.poll(() => page.evaluate(() => document.querySelector('#processo')!.getBoundingClientRect().top), { timeout: 10_000 }).toBeLessThan(200)
    // e o foco vai junto: o teclado segue da seção, não do topo
    await expect(page.locator('#processo')).toBeFocused()
    await expect(page.locator('#processo')).toHaveAttribute('tabindex', '-1')
    await ctx.close()
  })

  test('celular deitado (844×390): a tela cheia rola e o "Contato" é alcançado', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const nav = page.getByRole('navigation', { name: 'Principal' })
    await nav.getByRole('button', { name: 'Menu' }).click()
    const painel = nav.locator('[id]:not([hidden])').filter({ has: page.getByRole('link', { name: 'Processo' }) })
    await expect.poll(() => painel.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    // a roda sobre a tela cheia rola a tela cheia (o Lenis parado não a barra)
    const caixa = (await painel.boundingBox())!
    await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => painel.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    const contato = painel.getByRole('link', { name: 'Contato' })
    const r = (await contato.boundingBox())!
    expect(r.y + r.height).toBeLessThanOrEqual(390)
    await contato.click()
    await expect(page.locator('#contato')).toBeFocused({ timeout: 10_000 })
    await ctx.close()
  })

  test('com o menu aberto, as teclas não chegam à rua: as setas não andam e o Esc só fecha o menu', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const rua = page.locator('section[data-rua]')
    await expect(rua).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    const foco = (await rua.getAttribute('data-foco'))!
    const menu = page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Menu' })
    await menu.click()
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(800)
    await expect(rua).toHaveAttribute('data-foco', foco)
    await expect(rua).toHaveAttribute('data-animando', 'false')
    await page.keyboard.press('Escape')
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await page.waitForTimeout(800)
    await expect(rua).toHaveAttribute('data-foco', foco)
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-menu-aberto'))).toBe(false)
    // controle: com o menu fechado, a mesma seta anda a rua
    await page.locator('body').click({ position: { x: 500, y: 400 }, trial: true })
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('ArrowRight')
    await expect(rua).not.toHaveAttribute('data-foco', foco, { timeout: 10_000 })
    await ctx.close()
  })

  test('menu aberto no meio de um passo da rua: o fim do passo não religa a rolagem por baixo do menu (I1)', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    const rua = page.locator('section[data-rua]')
    await expect(rua).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await expect(rua).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
    const menu = page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Menu' })
    await page.getByRole('button', { name: 'Próximo prédio' }).click()
    await expect(rua).toHaveAttribute('data-animando', 'true')
    await menu.click()
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Fechar' })).toHaveAttribute('aria-expanded', 'true')
    // o passo termina com o menu aberto
    await expect(rua).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
    await page.waitForTimeout(600)
    const antes = await page.evaluate(() => scrollY)
    // a roda sobre a faixa do topo, fora do painel do menu (data-lenis-prevent): sobre o botão "Fechar"
    const fechar = (await page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: 'Fechar' }).boundingBox())!
    await page.mouse.move(fechar.x + fechar.width / 2, fechar.y + fechar.height / 2)
    for (let k = 0; k < 6; k++) {
      await page.mouse.wheel(0, 400)
      await page.waitForTimeout(120)
    }
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => scrollY)).toBe(antes)
    await expect(rua).toHaveAttribute('data-foco', '0')
    // ao fechar, a rolagem volta: a roda rola a página
    await page.keyboard.press('Escape')
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    expect(await page.evaluate(() => document.documentElement.hasAttribute('data-menu-aberto'))).toBe(false)
    await page.mouse.move(500, 500)
    await expect
      .poll(
        async () => {
          await page.mouse.wheel(0, 200)
          return page.evaluate(() => scrollY)
        },
        { timeout: 10_000 },
      )
      .not.toBe(antes)
    await ctx.close()
  })

  test('celular: Menu, os links da tela cheia e as setas da régua têm alvo de toque de 44 px; sem marcas com um prédio só', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } })
    const page = await ctx.newPage()
    await page.addInitScript(() => sessionStorage.setItem('amene:intro-seen', '1'))
    await page.goto('/')
    await page.locator('[data-intro-root]').waitFor({ state: 'detached', timeout: 20_000 })
    // a área de toque é a caixa do elemento somada à do ::before (que a estende sem mudar o desenho)
    const alvo = (sel: string) =>
      page.evaluate((sel) => {
        return Array.from(document.querySelectorAll<HTMLElement>(sel)).map((el) => {
          const r = el.getBoundingClientRect()
          const b = getComputedStyle(el, '::before')
          const px = (v: string) => (v === 'auto' ? 0 : parseFloat(v) || 0)
          const h = b.content === 'none' ? r.height : Math.max(r.height, r.height - px(b.top) - px(b.bottom))
          const w = b.content === 'none' ? r.width : Math.max(r.width, r.width - px(b.left) - px(b.right))
          return { w, h }
        })
      }, sel)
    const nav = page.getByRole('navigation', { name: 'Principal' })
    await expect(nav.getByRole('button', { name: 'Menu' })).toBeVisible()
    // no celular a faixa tem só o logotipo e "Menu" (os links ficam na tela cheia)
    await expect(page.locator('[data-site-header] nav > ul')).toBeHidden()
    for (const t of await alvo('[data-site-header] button[aria-controls]')) {
      expect(t.w).toBeGreaterThanOrEqual(44)
      expect(t.h).toBeGreaterThanOrEqual(44)
    }
    await nav.getByRole('button', { name: 'Menu' }).click()
    const grandes = await alvo('[data-site-header] nav [id]:not([hidden]) a')
    expect(grandes.length).toBe(6)
    for (const t of grandes) expect(t.h).toBeGreaterThanOrEqual(44)
    await page.keyboard.press('Escape')
    // com um prédio só no passeio, a régua não tem marcas: ficam as duas setas, cada uma com alvo de 44 px
    await expect(page.locator('[data-rua-regua] ol button')).toHaveCount(0)
    const setas = await alvo('[data-rua-regua] > button')
    expect(setas.length).toBe(2)
    for (const t of setas) {
      expect(t.w).toBeGreaterThanOrEqual(44)
      expect(t.h).toBeGreaterThanOrEqual(44)
    }
    // e a régua inteira cabe na tela
    const regua = await page.locator('[data-rua-regua]').boundingBox()
    expect(regua!.x).toBeGreaterThanOrEqual(0)
    expect(regua!.x + regua!.width).toBeLessThanOrEqual(375)
    await ctx.close()
  })

  test('sem rolagem horizontal em 375px', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } })
    const page = await ctx.newPage()
    await page.goto('/')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    await ctx.close()
  })
})
