import { test, expect } from './fixtures'

/**
 * Desempenho da home. A fixture compartilhada põe a visita em modo `short` da abertura
 * (`amene:intro-seen`): só o logo e o voo curto tocam, e o Canvas do amanhecer não entra.
 */
test.describe('desempenho da home', () => {
  test.setTimeout(90_000)

  test('nenhum chunk do three: nem na carga, nem parado no Brava, nem ao entrar no projeto', async ({ page }) => {
    // Os chunks têm nome com hash, então a identidade vem do conteúdo: 'WebGLRenderer' é o marcador do three
    // (sobrevive à minificação). A maquete 3D saiu; nada da página pode trazê-lo de volta.
    const threeChunks: string[] = []
    const pending: Promise<void>[] = []
    page.on('response', (res) => {
      const url = res.url()
      if (!/\/_next\/static\/chunks\/.+\.js/.test(url)) return
      pending.push(
        res
          .text()
          .then((body) => {
            if (body.includes('WebGLRenderer')) threeChunks.push(url)
          })
          .catch(() => {}),
      )
    })
    const rua = page.locator('section[data-rua]')
    await page.goto('/')
    await expect(rua).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
    await page.keyboard.press('ArrowRight')
    await expect(rua).toHaveAttribute('data-foco', '0', { timeout: 20_000 })
    await expect(rua).toHaveAttribute('data-animando', 'false', { timeout: 20_000 })
    // o tempo em que a pré-carga da maquete pedia o chunk, parada no Brava
    await page.waitForTimeout(2500)
    await rua.locator('[data-rua-alvo]').focus()
    await rua.locator('[data-card="apartamento-brava"]').getByRole('button', { name: /Entrar no projeto/ }).click()
    await expect(rua).toHaveAttribute('data-explorador', 'galeria', { timeout: 30_000 })
    await expect(rua).toHaveAttribute('data-explorador-ocupado', 'false', { timeout: 30_000 })
    await Promise.all(pending)
    expect(threeChunks).toEqual([])
  })

  // Só imagens raster (png/jpeg/webp/avif) da carga inicial em 390 px: só contam a capa e as fotos do
  // HTML. A fixture já espera a camada da abertura sair do DOM; depois exige a capa decodificada.
  test('imagens da carga inicial da home somam menos de 600 KB', async ({ page }) => {
    let bytes = 0
    const pending: Promise<void>[] = []
    page.on('response', (res) => {
      const type = (res.headers()['content-type'] ?? '').split(';')[0]
      if (!/^image\/(png|jpeg|webp|avif)$/.test(type)) return
      pending.push(
        res
          .body()
          .then((b) => {
            bytes += b.length
          })
          .catch(() => {}),
      )
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.waitForFunction(() => {
      const img = document.querySelector<HTMLImageElement>('#casa img')
      return !!img && img.complete && img.naturalWidth > 0
    })
    await Promise.all(pending)
    expect(bytes).toBeGreaterThan(0)
    expect(bytes).toBeLessThan(600 * 1024)
  })
})
