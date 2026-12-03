import { type Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { site } from '../../src/config/site'

// Navegação no cliente (Link do Next): o layout persiste entre as páginas, então o que ele monta
// uma vez (abertura, cabeçalho, botão do WhatsApp, entradas das seções) tem de acompanhar o <main> novo.

const PROJECT = '/projetos/apartamento-brava'

/** Rola a janela até a fração `f` da altura rolável. */
const scrollToFraction = (page: Page, f: number) =>
  page.evaluate((frac) => {
    const max = document.documentElement.scrollHeight - window.innerHeight
    window.scrollTo(0, Math.round(max * frac))
  }, f)

test('a home volta inteira depois de entrar por um projeto e clicar no logo (reveal das seções no <main> novo)', async ({ page }) => {
  await page.goto(PROJECT)
  await scrollToFraction(page, 1)

  await page.getByRole('link', { name: 'Amene, página inicial' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('main #casa')).toBeVisible()

  // as entradas aparecem ao rolar até elas: um gatilho preso ao <main> antigo as deixaria invisíveis (o título das
  // perguntas, no <main> novo, e o do contato, no rodapé, que é do layout e continua montado)
  await page.locator('#perguntas').scrollIntoViewIfNeeded()
  await expect.poll(() => page.locator('#perguntas h2').evaluate((el) => getComputedStyle(el).opacity), { timeout: 10_000 }).toBe('1')
  await page.locator('#contato').scrollIntoViewIfNeeded()
  await expect.poll(() => page.locator('#contato h2').evaluate((el) => getComputedStyle(el).opacity), { timeout: 10_000 }).toBe('1')
  // a página do projeto continua no DOM, escondida pelo <Activity> do Next: só um <main> visível
  await expect(page.locator('main:visible')).toHaveCount(1)
})

test('home → projeto → home: a abertura não repete, cabeçalho e botão do WhatsApp continuam certos', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.goto('/')
  await page.locator(`main a[href="${PROJECT}"]`).first().click()
  await expect(page).toHaveURL(new RegExp(`${PROJECT}$`))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.getByRole('link', { name: 'Amene, página inicial' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('main #casa')).toBeVisible()

  // a abertura é só da primeira carga do documento
  await expect(page.locator('[data-intro-root]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pular abertura' })).toHaveCount(0)

  // cabeçalho fixo e navegável
  const header = page.locator('header').first()
  await expect(header).toBeVisible()
  await expect(header.getByRole('navigation', { name: 'Principal' }).getByRole('link')).toHaveCount(6)

  // botão do WhatsApp: visível quando há número; sem número (placeholder) não existe
  const fab = page.getByRole('link', { name: 'Conversar pelo WhatsApp' })
  if (site.whatsapp.number) await expect(fab).toBeVisible()
  else await expect(fab).toHaveCount(0)

  expect(errors).toEqual([])
})

test('a barra do topo marca a seção na tela com aria-current; só ela leva o fio', async ({ page }) => {
  await page.setViewportSize({ width: 1456, height: 840 })
  await page.goto('/')
  const links = page.locator('[data-site-header] nav > ul')
  const atual = links.locator('a[aria-current="true"]')
  // no topo, a rua
  await expect(atual).toHaveCount(1)
  await expect(atual).toHaveText('Rua')
  // sobre a rua a faixa é transparente e o texto claro
  await expect(page.locator('html')).toHaveAttribute('data-sobre-rua', '')
  await expect(page.locator('[data-site-header]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  for (const [id, nome] of [
    ['processo', 'Processo'],
    ['estudio', 'Estúdio'],
  ] as const) {
    await page.evaluate((id) => {
      const el = document.getElementById(id)!
      scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * 0.2, behavior: 'instant' })
    }, id)
    await expect(atual).toHaveText(nome, { timeout: 5_000 })
    await expect(atual).toHaveCount(1)
    await expect.poll(() => atual.evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('1')
    // os outros links ficam sem fio em repouso
    const outros = await links.locator('a:not([aria-current])').evaluateAll((els) => els.map((el) => getComputedStyle(el, '::after').opacity))
    expect(outros).toHaveLength(5)
    for (const o of outros) expect(o).toBe('0')
  }
  // sobre a página clara: papel, tinta e o fio de baixo (a página rolou)
  const header = page.locator('[data-site-header]')
  await expect(page.locator('html')).not.toHaveAttribute('data-sobre-rua')
  await expect(header).toHaveCSS('background-color', 'rgb(247, 244, 239)')
  await expect(header).toHaveCSS('color', 'rgb(28, 25, 22)')
  await expect.poll(() => header.evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('1')
  // o hover acende o fio de um link que não é o atual
  const rua = links.getByRole('link', { name: 'Rua' })
  await rua.hover()
  await expect.poll(() => rua.evaluate((el) => getComputedStyle(el, '::after').opacity)).toBe('1')
  // numa página sem as seções, nenhum link é o atual; nem com o rodapé (#contato, do layout) na tela
  await page.goto('/projetos/apartamento-brava')
  await expect(page.locator('h1')).toBeVisible()
  await expect(atual).toHaveCount(0)
  await page.locator('#contato').scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await expect(atual).toHaveCount(0)
})

test('ao recarregar a home no topo, a barra já nasce sobre a rua (sem a faixa de papel piscando)', async ({ page }) => {
  await page.setViewportSize({ width: 1456, height: 840 })
  await page.addInitScript(() => {
    const w = window as unknown as { __barra: { sobreRua: boolean; fundo: string } | null }
    w.__barra = null
    document.addEventListener('DOMContentLoaded', () => {
      const h = document.querySelector('[data-site-header]')
      w.__barra = {
        sobreRua: document.documentElement.hasAttribute('data-sobre-rua'),
        fundo: h ? getComputedStyle(h).backgroundColor : '',
      }
    })
  })
  await page.goto('/')
  const barra = await page.evaluate(() => (window as unknown as { __barra: { sobreRua: boolean; fundo: string } }).__barra)
  expect(barra).toEqual({ sobreRua: true, fundo: 'rgba(0, 0, 0, 0)' })
  // o motor da rua confere e mantém
  await expect(page.locator('html')).toHaveAttribute('data-sobre-rua', '')
})

test.describe('cabeçalhos de cache', () => {
  test('a página do projeto não herda o cache longo das fotos; a foto herda', async ({ request }) => {
    const doc = await request.get(PROJECT)
    expect(doc.status()).toBe(200)
    expect(doc.headers()['cache-control'] ?? '').not.toContain('max-age=86400')

    const photo = await request.get(`${PROJECT}/IMG_4736.webp`)
    expect(photo.status()).toBe(200)
    expect(photo.headers()['cache-control'] ?? '').toContain('max-age=86400')
  })

  test('o payload RSC do projeto e o 404 de projeto também ficam fora', async ({ request }) => {
    const rsc = await request.get(PROJECT, { headers: { RSC: '1' } })
    expect(rsc.headers()['cache-control'] ?? '').not.toContain('max-age=86400')
    const missing = await request.get('/projetos/nao-existe')
    expect(missing.status()).toBe(404)
    expect(missing.headers()['cache-control'] ?? '').not.toContain('max-age=86400')
  })
})

test('o endereço antigo (apartamento-pedra) redireciona de forma permanente para o Brava', async ({ page, request }) => {
  const res = await request.get('/projetos/apartamento-pedra', { maxRedirects: 0 })
  expect(res.status()).toBe(308)
  expect(res.headers()['location']).toMatch(/\/projetos\/apartamento-brava$/)
  await page.goto('/projetos/apartamento-pedra')
  await expect(page).toHaveURL(/\/projetos\/apartamento-brava$/)
  await expect(page.locator('h1')).toHaveText('Apartamento Brava')
})

test('as fotos do endereço antigo (apartamento-pedra) redirecionam de forma permanente para as do Brava', async ({ request }) => {
  const res = await request.get('/projetos/apartamento-pedra/IMG_4736.webp', { maxRedirects: 0 })
  expect(res.status()).toBe(308)
  expect(res.headers()['location']).toMatch(/\/projetos\/apartamento-brava\/IMG_4736\.webp$/)
  const foto = await request.get('/projetos/apartamento-pedra/IMG_4736.webp')
  expect(foto.status()).toBe(200)
  expect(foto.headers()['content-type']).toContain('image/webp')
})

// Menu e âncoras rolam até a seção (rolaAte, pelo Lenis) e a rua não anda no caminho: nada de passeio nem de troca
// de prédio por causa da rolagem automática (Review Focus 2). Com movimento reduzido, o salto é direto.
test.describe('menu e âncoras rolam até a seção', () => {
  const rua = (page: Page) => page.locator('section[data-rua]')
  const contatoNoTopo = (page: Page) => page.locator('[data-site-header] nav > ul').getByRole('link', { name: 'Contato' })

  type Quadro = { t: number; y: number; explorador: string | null }
  type Mudanca = { t: number; y: number; nome: string; valor: string | null }
  type Registro = { y0: number; t0: number; amostras: number[]; quadros: Quadro[]; mudancas: Mudanca[]; focoInicial: string | null }

  /** grava a rolagem a partir do próximo clique: amostras aos 100, 200 e 300 ms, cada quadro e cada mudança da rua */
  const gravaRolagem = (page: Page, amostrasMs = [100, 200, 300]) =>
    page.evaluate((amostrasMs) => {
      const sec = document.querySelector('section[data-rua]')!
      const reg: Registro = { y0: scrollY, t0: 0, amostras: [], quadros: [], mudancas: [], focoInicial: sec.getAttribute('data-foco') }
      ;(window as unknown as { __rolagem: Registro }).__rolagem = reg
      addEventListener(
        'click',
        () => {
          reg.t0 = performance.now()
          for (const ms of amostrasMs) setTimeout(() => reg.amostras.push(scrollY), ms)
        },
        { capture: true, once: true },
      )
      new MutationObserver((ms) => {
        for (const m of ms)
          reg.mudancas.push({ t: performance.now(), y: scrollY, nome: m.attributeName!, valor: sec.getAttribute(m.attributeName!) })
      }).observe(sec, { attributes: true, attributeFilter: ['data-animando', 'data-foco'] })
      const quadro = () => {
        reg.quadros.push({ t: performance.now(), y: scrollY, explorador: sec.getAttribute('data-explorador') })
        if (reg.quadros.length < 1500) requestAnimationFrame(quadro)
      }
      requestAnimationFrame(quadro)
    }, amostrasMs)
  const registro = (page: Page) => page.evaluate(() => (window as unknown as { __rolagem: Registro }).__rolagem)

  const contatoNaTela = (page: Page) =>
    page.evaluate(() => {
      const r = document.querySelector('#contato')!.getBoundingClientRect()
      return r.top < innerHeight && r.bottom > 0
    })

  /** espera a rolagem assentar (o mesmo scrollY por 400 ms) e devolve onde ela parou */
  async function assentada(page: Page) {
    let antes = -1
    await expect
      .poll(
        async () => {
          const y = await page.evaluate(() => scrollY)
          const igual = y === antes
          antes = y
          return igual
        },
        { timeout: 10_000, intervals: [400] },
      )
      .toBe(true)
    return antes
  }

  test('do topo, "Contato" rola pela rua até o rodapé sem a rua andar; o foco vai para a seção', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await expect(rua(page)).toHaveAttribute('data-foco', 'geral')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await gravaRolagem(page)
    await contatoNoTopo(page).click()
    const yFinal = await assentada(page)
    const reg = await registro(page)

    // rolou de verdade: as três amostras ficam no meio do caminho (pelo menos 300 ms de rolagem)
    expect(reg.amostras).toHaveLength(3)
    for (const y of reg.amostras) {
      expect(y).toBeGreaterThan(reg.y0 + 1)
      expect(y).toBeLessThan(yFinal - 1)
    }
    // a rua não andou: nenhum passo e nenhuma troca de prédio antes de a rolagem chegar
    expect(reg.mudancas.filter((m) => m.nome === 'data-animando' && m.valor === 'true')).toEqual([])
    expect(reg.mudancas.filter((m) => m.nome === 'data-foco' && Math.abs(m.y - yFinal) > 2)).toEqual([])
    await expect(rua(page)).toHaveAttribute('data-animando', 'false')

    expect(await contatoNaTela(page)).toBe(true)
    await expect(page.locator('#contato')).toBeFocused()
    await expect(page.locator('#contato')).toHaveAttribute('tabindex', '-1')
    await expect(page.locator('html')).not.toHaveAttribute('data-rolagem-auto')
    await expect(page.locator('html')).not.toHaveClass(/travado/)
    expect(page.url()).toMatch(/#contato$/)
  })

  test('com movimento reduzido, "Contato" salta direto', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await gravaRolagem(page, [60])
    await contatoNoTopo(page).click()
    const yFinal = await assentada(page)
    const reg = await registro(page)
    // aos 60 ms do clique a página já está no destino
    expect(Math.abs(reg.amostras[0] - yFinal)).toBeLessThanOrEqual(2)
    expect(await contatoNaTela(page)).toBe(true)
    await expect(page.locator('#contato')).toBeFocused()
    expect(reg.mudancas.filter((m) => m.nome === 'data-animando' && m.valor === 'true')).toEqual([])
  })

  test('com o explorador aberto, a âncora fecha o explorador antes de rolar', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await page.keyboard.press('ArrowRight')
    await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 10_000 })
    await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
    await rua(page).locator('[data-rua-alvo]').focus()
    const entrar = rua(page).locator('[data-card="apartamento-brava"]').getByRole('button', { name: /Entrar no projeto/ })
    await entrar.click()
    await expect(rua(page)).toHaveAttribute('data-explorador', 'galeria', { timeout: 15_000 })
    await expect(rua(page)).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 15_000 })

    await gravaRolagem(page)
    await contatoNoTopo(page).click()
    await assentada(page)
    const reg = await registro(page)
    // o primeiro quadro em que a página saiu do lugar já tem o explorador fechado
    const saiu = reg.quadros.find((q) => q.t >= reg.t0 && Math.abs(q.y - reg.y0) > 2)
    expect(saiu, 'a página rolou').toBeTruthy()
    expect(saiu!.explorador).toBe('rua')
    // e ela rolou (não saltou): houve quadros no meio do caminho
    const yFinal = reg.quadros[reg.quadros.length - 1].y
    expect(reg.quadros.filter((q) => q.y > reg.y0 + 2 && q.y < yFinal - 2).length).toBeGreaterThan(5)
    expect(reg.mudancas.filter((m) => m.nome === 'data-animando' && m.valor === 'true')).toEqual([])
    expect(await contatoNaTela(page)).toBe(true)
    await expect(page.locator('[data-galeria]')).toBeHidden()
    await expect(page.locator('html')).not.toHaveClass(/travado/)
  })

  /** grava cada troca de `data-foco`, com o `data-animando` da hora e se a rua estava na tela */
  const gravaTrocas = (page: Page) =>
    page.evaluate(() => {
      const sec = document.querySelector('section[data-rua]')!
      const trocas: { foco: string | null; animando: string | null; naTela: boolean }[] = []
      const animou: boolean[] = []
      ;(window as unknown as { __trocas: typeof trocas; __animou: boolean[] }).__trocas = trocas
      ;(window as unknown as { __animou: boolean[] }).__animou = animou
      new MutationObserver((ms) => {
        for (const m of ms) {
          if (m.attributeName === 'data-animando' && sec.getAttribute('data-animando') === 'true') animou.push(true)
          if (m.attributeName !== 'data-foco') continue
          const r = sec.getBoundingClientRect()
          trocas.push({ foco: sec.getAttribute('data-foco'), animando: sec.getAttribute('data-animando'), naTela: r.bottom > 0 && r.top < innerHeight })
        }
      }).observe(sec, { attributes: true, attributeFilter: ['data-animando', 'data-foco'] })
    })

  // o rodapé não tem mais "Voltar ao topo" (spec 2026-12-01): o caminho real de volta é "Caminhar pela rua" (/#casa)
  test('do rodapé, "Caminhar pela rua" chega à rua no prédio 3 e ela volta à vista geral pelo passo, sem corte', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    // à mão até o fim da página: a rua, já fora da tela, fica no prédio 3
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await expect(rua(page)).toHaveAttribute('data-foco', '0', { timeout: 10_000 })
    await assentada(page)
    await gravaTrocas(page)
    await page.locator('footer').getByRole('link', { name: 'Caminhar pela rua' }).click()
    await expect(rua(page)).toHaveAttribute('data-foco', 'geral', { timeout: 10_000 })
    await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
    const { trocas, animou } = await page.evaluate(() => {
      const w = window as unknown as { __trocas: { foco: string | null; animando: string | null; naTela: boolean }[]; __animou: boolean[] }
      return { trocas: w.__trocas, animou: w.__animou }
    })
    // a volta à vista geral foi um passo (com a transição), não uma troca seca com a rua na tela
    expect(animou.length).toBeGreaterThan(0)
    expect(trocas.filter((t) => t.naTela && t.animando !== 'true')).toEqual([])
    expect(await assentada(page)).toBe(0)
    await expect(page.locator('html')).not.toHaveClass(/travado/)
  })

  test('uma roda de 30 px para baixo no meio da rua, durante a rolagem automática, não devolve a página ao topo', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    // a roda sai no primeiro quadro em que a página já rolou e a rua ainda cobre a tela (a viagem curta, até
    // "Princípios", logo depois da rua, passa por ela devagar o bastante para um quadro cair lá dentro)
    await page.evaluate(() => {
      const sec = document.querySelector<HTMLElement>('section[data-rua]')!
      const w = window as unknown as { __roda: { y: number } | null; __depois: number[] }
      w.__roda = null
      w.__depois = []
      const quadro = () => {
        if (!w.__roda && scrollY > 2 && sec.getBoundingClientRect().bottom > innerHeight + 10) {
          w.__roda = { y: scrollY }
          sec.dispatchEvent(new WheelEvent('wheel', { deltaY: 30, deltaMode: 0, bubbles: true, cancelable: true }))
        } else if (w.__roda) w.__depois.push(scrollY)
        if (w.__depois.length < 400) requestAnimationFrame(quadro)
      }
      requestAnimationFrame(quadro)
    })
    await page.locator('[data-site-header] nav > ul').getByRole('link', { name: 'Princípios' }).click()
    await expect.poll(() => page.evaluate(() => !!(window as unknown as { __roda: unknown }).__roda), { timeout: 5_000 }).toBe(true)
    await expect(rua(page)).toHaveAttribute('data-animando', 'false', { timeout: 10_000 })
    const yFinal = await assentada(page)
    const { roda, depois } = await page.evaluate(() => {
      const w = window as unknown as { __roda: { y: number }; __depois: number[] }
      return { roda: w.__roda, depois: w.__depois }
    })
    expect(roda.y).toBeGreaterThan(2)
    // nunca de volta ao topo: a página segue para baixo (o passeio leva ao prédio 3, ou a rolagem continua)
    expect(Math.min(...depois)).toBeGreaterThan(10)
    expect(yFinal).toBeGreaterThan(10)
    await expect(page.locator('html')).not.toHaveAttribute('data-rolagem-auto')
  })

  test('uma roda que o Lenis ignora (horizontal) não interrompe: a rua fica quieta e o foco chega a #contato', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    await gravaRolagem(page)
    await page.evaluate(() => {
      addEventListener(
        'click',
        () =>
          setTimeout(
            () => document.querySelector('main')!.dispatchEvent(new WheelEvent('wheel', { deltaX: 60, deltaY: 0, bubbles: true, cancelable: true })),
            150,
          ),
        { capture: true, once: true },
      )
    })
    await contatoNoTopo(page).click()
    const yFinal = await assentada(page)
    const reg = await registro(page)
    expect(reg.mudancas.filter((m) => m.nome === 'data-animando' && m.valor === 'true')).toEqual([])
    expect(reg.mudancas.filter((m) => m.nome === 'data-foco' && Math.abs(m.y - yFinal) > 2)).toEqual([])
    expect(await contatoNaTela(page)).toBe(true)
    await expect(page.locator('#contato')).toBeFocused()
  })

  test('um link para outra rota no meio da rolagem automática: a página nova abre no topo', async ({ page }) => {
    await page.goto('/')
    await expect(rua(page)).toHaveAttribute('data-hover', 'pronto', { timeout: 10_000 })
    // aos 400 ms da viagem até o contato, o clique em "Privacidade" (rodapé, Link do Next)
    await page.evaluate(() => {
      addEventListener(
        'click',
        () => setTimeout(() => document.querySelector<HTMLAnchorElement>('footer a[href="/privacidade"]')!.click(), 400),
        { capture: true, once: true },
      )
    })
    await contatoNoTopo(page).click()
    await expect(page).toHaveURL(/\/privacidade$/, { timeout: 10_000 })
    await expect(page.locator('main:visible h1')).toBeVisible()
    expect(await assentada(page)).toBe(0)
    await expect(page.locator('html')).not.toHaveAttribute('data-rolagem-auto')
  })
})
