import { test, expect } from './fixtures'

const PROJETO = '/projetos/apartamento-brava'

test('página do projeto: 200, h1 com o nome e um h2 por cômodo', async ({ page }) => {
  const res = await page.goto(PROJETO)
  expect(res?.status()).toBe(200)
  await expect(page.locator('main')).toHaveCount(1)
  await expect(page.locator('h1')).toHaveCount(1)
  await expect(page.locator('h1')).toHaveText('Apartamento Brava')
  // 7 cômodos no conteúdo (4 quartos)
  await expect(page.locator('main h2')).toHaveCount(7)
  // o chamado leva ao formulário do rodapé desta mesma página
  await expect(page.getByRole('link', { name: 'Conversar sobre o seu projeto' })).toHaveAttribute('href', '#contato')
  await expect(page.locator('footer #contato')).toHaveCount(1)
})

test('página do projeto: a capa na largura toda, carregada já, e o texto logo depois', async ({ page }) => {
  await page.setViewportSize({ width: 1456, height: 840 })
  await page.goto(PROJETO)
  const capa = page.locator('main figure').first().locator('img')
  await expect(capa).toHaveAttribute('fetchpriority', 'high')
  await expect(capa).toHaveAttribute('loading', 'eager')
  const box = await capa.boundingBox()
  expect(box?.x).toBe(0)
  expect(Math.round(box?.width ?? 0)).toBe(await page.evaluate(() => document.documentElement.clientWidth))
  // a capa não passa da altura da tela
  expect(box!.height).toBeLessThanOrEqual(840)
})

test('computador: cada cômodo é uma fila de fotos na mesma altura, rolada por dentro, sem molduras nem contadores', async ({ page }) => {
  await page.setViewportSize({ width: 1456, height: 840 })
  await page.goto(PROJETO)
  const living = page.locator('[data-comodo="living"]')
  await living.scrollIntoViewIfNeeded()
  await expect(living.getByRole('heading', { level: 2 })).toHaveText('Living')
  const fila = living.getByRole('region', { name: 'Fotos: Living' })
  await expect(fila).toBeVisible()
  await expect(fila).toHaveAttribute('tabindex', '0')
  const imgs = fila.locator('img')
  // 8 fotos no Living, menos a da capa (que já está no topo e não se repete)
  await expect(imgs).toHaveCount(7)
  const capaSrc = await page.locator('main figure').first().locator('img').getAttribute('src')
  for (const src of await imgs.evaluateAll((els) => els.map((el) => el.getAttribute('src')))) expect(src).not.toBe(capaSrc)
  await expect(imgs.first()).toBeVisible()
  await expect(imgs.first()).toHaveAttribute('loading', 'lazy')

  // todas na mesma altura, cada uma na proporção natural (sem faixas vazias)
  const medidas = await imgs.evaluateAll((els) =>
    els.map((el) => {
      const img = el as HTMLImageElement
      const r = img.getBoundingClientRect()
      return { h: r.height, w: r.width, razao: Number(img.getAttribute('width')) / Number(img.getAttribute('height')) }
    }),
  )
  for (const m of medidas) {
    expect(Math.abs(m.h - medidas[0].h)).toBeLessThan(1)
    expect(Math.abs(m.w / m.h - m.razao)).toBeLessThan(0.02)
  }

  // a fila rola de lado; a página, não
  const rolagem = await fila.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }))
  expect(rolagem.sw).toBeGreaterThan(rolagem.cw)
  await fila.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => fila.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

  // nada de "01", "1 de 8" nem setas desenhadas no texto visível
  const texto = await page.locator('main').innerText()
  expect(texto).not.toMatch(/\b0\d\b|\d+ de \d+|[←→↑↓]/)
})

for (const largura of [375, 390]) {
  test(`celular ${largura}px: fotos empilhadas na largura toda e nenhuma rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 })
    await page.goto(PROJETO)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)

    const fila = page.locator('[data-comodo="cozinha"] [data-fila]')
    await fila.scrollIntoViewIfNeeded()
    // a pilha não rola por dentro: nenhuma região de fotos nem parada do Tab
    await expect(page.locator('main [data-fila][tabindex]')).toHaveCount(0)
    await expect(page.getByRole('region', { name: /^Fotos:/ })).toHaveCount(0)
    const caixas = await fila.locator('img').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
    expect(caixas.length).toBe(6)
    for (const [i, c] of caixas.entries()) {
      expect(c.x).toBe(0)
      expect(Math.round(c.width)).toBe(largura)
      if (i > 0) expect(c.y).toBeGreaterThan(caixas[i - 1].y + caixas[i - 1].height - 1)
    }
    await expect(fila.locator('img').first()).toBeVisible()
  })
}

test('projeto inexistente responde 404 com link para a home', async ({ page }) => {
  const res = await page.goto('/projetos/xyz')
  expect(res?.status()).toBe(404)
  await expect(page.locator('main a[href="/"]')).toHaveCount(1)
})
