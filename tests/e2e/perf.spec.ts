import { test, expect } from './fixtures'

// Roda no projeto "webgl" (playwright.config): SwiftShader conta como aparelho fraco,
// então `?maquete=1` força o canvas, como em house.spec.ts.

/**
 * Desempenho da home. A fixture compartilhada põe a visita em modo `short` da abertura
 * (`amene:intro-seen`): só o logo e o clarão tocam, e o Canvas do amanhecer não entra.
 */
test.describe('desempenho da home', () => {
  test.setTimeout(90_000)

  test.describe('o three fora da carga: chega no tempo livre quando a rua para no Pedra', () => {
    // com movimento reduzido a maquete é a imagem fixa e o three nunca vem
    test.use({ reducedMotion: 'no-preference' })
    test('nenhum chunk do three na carga nem na vista geral; ele chega (pré-carga ociosa) depois de a rua parar no Pedra', async ({ page }) => {
      // Os chunks têm nome com hash, então a identidade vem do conteúdo: o chunk que cita 'WebGLRenderer' (marcador do
      // three; sobrevive à minificação) e 'webgl2' é o da maquete. A sonda de qualidade cita só 'webgl2' e não conta.
      // Intenção (P5): o three continua fora da carga inicial; para o primeiro "Entrar no projeto" não esperar a rede
      // nem a avaliação do módulo, ele é pedido no tempo livre quando a rua para numa construção com projeto.
      const threeChunks = new Set<string>()
      const pending: Promise<void>[] = []
      page.on('response', (res) => {
        const url = res.url()
        if (!/\/_next\/static\/chunks\/.+\.js/.test(url)) return
        pending.push(
          res
            .text()
            .then((body) => {
              if (body.includes('WebGLRenderer') && body.includes('webgl2')) threeChunks.add(url)
            })
            .catch(() => {}),
        )
      })
      const rua = page.locator('section[data-rua]')
      await page.goto('/?maquete=1')
      await expect(rua).toHaveAttribute('data-hover', 'pronto', { timeout: 20_000 })
      await page.waitForTimeout(2500) // a frente do Pedra e o hover já carregaram, a página está ociosa
      await Promise.all(pending)
      expect(threeChunks.size, 'o three não pode vir na carga nem com a rua na vista geral').toBe(0)

      const paradaEm = await page.evaluate(() => performance.now())
      await page.keyboard.press('ArrowRight')
      await expect(rua).toHaveAttribute('data-foco', '0', { timeout: 20_000 })
      await expect(rua).toHaveAttribute('data-animando', 'false', { timeout: 20_000 })
      // a pré-carga ociosa: o chunk chega sem clique nenhum
      await expect
        .poll(async () => (await Promise.all(pending), threeChunks.size), { timeout: 30_000, message: 'a maquete deveria ter sido pré-carregada' })
        .toBeGreaterThan(0)
      const starts = await page.evaluate(
        () => Object.fromEntries(performance.getEntriesByType('resource').map((e) => [e.name, e.startTime])) as Record<string, number>,
      )
      for (const url of threeChunks) {
        expect(starts[url], `chunk ${url} sem entrada de desempenho`).toBeDefined()
        expect(starts[url]).toBeGreaterThanOrEqual(paradaEm)
      }

      // e o clique em "Entrar no projeto" abre a maquete com ele
      await rua.locator('[data-rua-alvo]').focus()
      await rua.locator('[data-card="predio"]').getByRole('button', { name: /Entrar no projeto/ }).click()
      await expect(rua).toHaveAttribute('data-explorador', 'projeto', { timeout: 30_000 })
    })
  })

  // Só imagens raster (png/jpeg/webp/avif) da carga inicial em 390 px; `?3d=0` mantém a maquete
  // fora (sem canvas nem chunk do three), então só contam a capa e as fotos do HTML. A fixture já
  // espera a camada da abertura sair do DOM; depois exige a capa decodificada.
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
    await page.goto('/?3d=0')
    await page.waitForFunction(() => {
      const img = document.querySelector<HTMLImageElement>('#casa img')
      return !!img && img.complete && img.naturalWidth > 0
    })
    await Promise.all(pending)
    expect(bytes).toBeGreaterThan(0)
    expect(bytes).toBeLessThan(600 * 1024)
  })
})
