import { test, expect, type Page } from '@playwright/test'

// Abertura (00): sem a fixture compartilhada, cada teste entra como primeira visita da sessão.

const layer = '#amene-intro'
const topo = '[data-logo-topo]'

type Caixa = { left: number; top: number; width: number; height: number }
type Pouso = {
  voo: Caixa | null
  vooOpacidade: string | null
  vooCor: string | null
  topo: Caixa
  topoOpacidade: string
  topoCor: string
  scrollY: number
}

/**
 * Antes da página: registra a sequência de `html[data-intro]` e, no instante do pouso (o mesmo quadro em que o
 * atributo vira `pronta`, antes do React tirar a camada), as caixas do logotipo que voou e do logotipo do topo.
 */
async function observaPouso(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __intro: string[]; __pouso: unknown }
    w.__intro = []
    w.__pouso = null
    const caixa = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, width: r.width, height: r.height }
    }
    new MutationObserver(() => {
      const v = document.documentElement.getAttribute('data-intro')
      if (v === null || w.__intro.at(-1) === v) return
      w.__intro.push(v)
      if (v !== 'pronta') return
      const voo = document.querySelector('[data-logo-voo]')
      const t = document.querySelector('[data-logo-topo]')!
      w.__pouso = {
        voo: voo ? caixa(voo) : null,
        vooOpacidade: voo ? getComputedStyle(voo).opacity : null,
        vooCor: voo ? getComputedStyle(voo).color : null,
        topo: caixa(t),
        topoOpacidade: getComputedStyle(t).opacity,
        topoCor: getComputedStyle(t).color,
        scrollY: window.scrollY,
      }
      // o <html> ainda não existe quando o script roda: observa o documento todo
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-intro'] })
  })
}

const sequencia = (page: Page) => page.evaluate(() => (window as unknown as { __intro: string[] }).__intro)
const pouso = (page: Page) => page.evaluate(() => (window as unknown as { __pouso: Pouso | null }).__pouso)
const rgb = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)

async function confereVoo(page: Page) {
  await expect.poll(() => sequencia(page), { timeout: 20_000 }).toContain('pronta')
  expect(await sequencia(page)).toEqual(['abrindo', 'voando', 'pronta'])
  const p = (await pouso(page))!
  expect(p.voo).not.toBeNull()
  // no pouso, o que voou some quando o do topo aparece (sem transição). Sob carga o quadro registrado pode chegar um
  // tique antes do sumiço: um poll curto no logo que voou (se a camada já saiu do DOM, ele já sumiu)
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const v = document.querySelector('[data-logo-voo]')
          return v ? getComputedStyle(v).opacity : '0'
        }),
      { timeout: 500, intervals: [16, 32, 50] },
    )
    .toBe('0')
  expect(p.topoOpacidade).toBe('1')
  for (const k of ['left', 'top', 'width', 'height'] as const) expect(Math.abs(p.voo![k] - p.topo[k])).toBeLessThanOrEqual(2)
  // e a cor: o logo chega com a cor do topo (creme sobre a rua, tinta sobre a pílula clara), sem virar no pouso
  const [a, b] = [rgb(p.vooCor!), rgb(p.topoCor)]
  for (let i = 0; i < 3; i++) expect(Math.abs(a[i] - b[i])).toBeLessThanOrEqual(2)
  await expect(page.locator(layer)).toHaveCount(0, { timeout: 2000 })
  await expect(page.locator(topo)).toBeVisible()
  await expect(page.locator(topo)).toHaveCSS('opacity', '1')
}

test.describe('abertura', () => {
  test('primeira visita: sem "Pular", sem clarão; o AMENE voa até o logotipo do topo', async ({ page }) => {
    await observaPouso(page)
    await page.goto('/')
    await expect(page.locator(layer)).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'full')
    await expect(page.getByRole('button', { name: /pular/i })).toHaveCount(0)
    await expect(page.locator('[data-clarao]')).toHaveCount(0)
    // o logotipo do topo fica escondido enquanto a abertura toca
    await expect(page.locator(topo)).toHaveCSS('opacity', '0')
    await confereVoo(page)
    // a abertura não deixa inert em nada da página
    await expect(page.locator('[data-site-header][inert], main[inert], [data-rodape][inert]')).toHaveCount(0)
    await expect(page.locator('[data-clarao]')).toHaveCount(0)
    // a rolagem volta no fim, como antes
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe('hidden')
    await page.mouse.move(600, 400)
    await page.mouse.wheel(0, 600)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  })

  test('390×844: o voo também pousa no logotipo do topo', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await observaPouso(page)
    await page.goto('/')
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'full')
    await confereVoo(page)
  })

  test('durante a abertura o teclado não age por trás da camada (Tab, Enter, setas); no fim, volta', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'full')
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'abrindo')
    // sem inert na página: quem barra é o teclado em captura
    for (const sel of ['[data-site-header]', 'main', '[data-rodape]']) await expect(page.locator(sel)).not.toHaveAttribute('inert', /.*/)
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab')
      const foco = await page.evaluate(() => {
        const a = document.activeElement
        return a && a !== document.body ? `${a.tagName} ${a.textContent?.trim().slice(0, 30)}` : null
      })
      expect(foco).toBeNull()
    }
    // Enter não navega nem rola por trás da camada
    await page.keyboard.press('Enter')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect(new URL(page.url()).pathname).toBe('/')
    // a seta não anda a rua por baixo (nem devolve a rolagem ao Lenis)
    const rua = page.locator('[data-foco]').first()
    const focoAntes = await rua.getAttribute('data-foco')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(1200)
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'abrindo')
    expect(await rua.getAttribute('data-foco')).toBe(focoAntes)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await page.mouse.move(600, 400)
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'pronta', { timeout: 20_000 })
    await page.keyboard.press('Tab')
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
  })

  test('durante a abertura a camada barra o clique nos links por trás dela', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'full')
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'abrindo')
    const link = page.locator('[data-site-header] a[href]').first()
    const caixa = (await link.boundingBox())!
    const x = caixa.x + caixa.width / 2
    const y = caixa.y + caixa.height / 2
    // o ponto do link é da camada, não do link
    const dono = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('#amene-intro') !== null, [x, y])
    expect(dono).toBe(true)
    await page.mouse.click(x, y)
    await page.waitForTimeout(500)
    expect(new URL(page.url()).pathname).toBe('/')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('janela redimensionada no meio do voo (1456 → 390): o destino é refeito e o pouso bate', async ({ page }) => {
    await page.setViewportSize({ width: 1456, height: 840 })
    await observaPouso(page)
    await page.goto('/')
    const corpo = () => page.locator(topo).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'voando', { timeout: 20_000 })
    const mesa = await corpo()
    await page.setViewportSize({ width: 390, height: 844 })
    await confereVoo(page)
    // o pouso (dentro de 2 px, em confereVoo) é no logotipo do celular, de corpo menor que o da mesa: o destino foi
    // refeito. Pelo corpo da fonte, não pela largura: a medida não depende do desenho da fonte nem do tamanho exato
    expect(await corpo()).toBeLessThan(mesa)
  })

  test('recarregar com a página rolada: o logo chega com a cor do topo (tinta sobre a pílula clara)', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(layer)).toHaveCount(0, { timeout: 20_000 })
    await page.evaluate(() => window.scrollTo(0, 4000))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(3000)
    await page.waitForTimeout(400)
    await observaPouso(page)
    await page.reload()
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'short')
    await confereVoo(page)
    const p = (await pouso(page))!
    // o cenário vale: a rolagem foi restaurada e o logo do topo não é o creme da abertura
    expect(p.scrollY).toBeGreaterThan(1000)
    expect(rgb(p.topoCor)).not.toEqual([239, 235, 229])
  })

  test('recarregar na mesma sessão: modo curto, também termina com o voo, em < 3 s', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(layer)).toHaveCount(0, { timeout: 20_000 })
    await observaPouso(page)
    await page.reload()
    const l = page.locator(layer)
    await expect(l).toHaveAttribute('data-mode', 'short')
    await expect(page.locator('.falling-letter')).toHaveCount(0)
    await expect(page.locator(`${layer}:not([data-phase='done'])`)).toHaveCount(0, { timeout: 3000 })
    await confereVoo(page)
    await expect(page.locator('h1')).toBeVisible()
  })

  test('prefers-reduced-motion: sem letras caindo nem voo; o logotipo do topo aparece com fade', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await observaPouso(page)
    await page.goto('/')
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'reduced')
    await expect(page.locator('.falling-letter')).toHaveCount(0)
    await expect(page.locator(layer)).toHaveCount(0, { timeout: 3000 })
    // sem a fase de voo
    expect(await sequencia(page)).toEqual(['abrindo', 'pronta'])
    const t = page.locator(topo)
    expect(parseFloat(await t.evaluate((el) => getComputedStyle(el).transitionDuration))).toBeGreaterThan(0)
    await expect(t).toHaveCSS('opacity', '1')
  })

  test('sessionStorage bloqueado: trata como primeira visita, sem erro', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', {
        get() {
          throw new DOMException('bloqueado', 'SecurityError')
        },
      })
    })
    await page.goto('/')
    await expect(page.locator(layer)).toHaveAttribute('data-mode', 'full')
    await expect(page.locator(layer)).toHaveCount(0, { timeout: 20_000 })
    expect(errors).toEqual([])
  })

  test('páginas internas não têm abertura e o logotipo do topo aparece', async ({ page }) => {
    await page.goto('/projetos/apartamento-brava')
    await expect(page.locator('[data-intro-root]')).toHaveCount(0)
    await expect(page.locator(topo)).toHaveCSS('opacity', '1')
  })
})

test.describe('abertura sem JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('a home rola e o conteúdo fica visível (a camada nunca prende a página)', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator(layer)).toBeHidden()
    await expect(page.getByRole('button', { name: /pular/i })).toHaveCount(0)
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.locator(topo)).toHaveCSS('opacity', '1')
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe('hidden')
    await page.mouse.move(600, 400)
    await page.mouse.wheel(0, 800)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  })
})
