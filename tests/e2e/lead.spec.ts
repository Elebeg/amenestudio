import { test, expect } from './fixtures'

test.describe('formulário de lead (sem número de WhatsApp)', () => {
  test('valida no blur, limpa ao digitar e, sem número, leva ao Instagram sem prometer nada', async ({ page }) => {
    await page.goto('/')
    const form = page.locator('#contato')
    const nome = form.getByLabel('Nome')
    await nome.focus()
    await nome.blur()
    await expect(form.getByText('Conte seu nome para a gente')).toBeVisible()
    await nome.fill('Ana')
    await expect(form.getByText('Conte seu nome para a gente')).toHaveCount(0)

    // sem número: nenhum botão de envio e nada de "em breve"
    await expect(form.getByRole('button')).toHaveCount(0)
    await expect(form).not.toContainText(/em breve/i)
    await expect(form.getByText('Fale com a gente pelo Instagram.')).toBeVisible()
    const insta = form.getByRole('link', { name: /Instagram/ })
    await expect(insta).toBeVisible()
    await expect(insta).toHaveAttribute('href', 'https://www.instagram.com/amenestudio/')
  })
})
