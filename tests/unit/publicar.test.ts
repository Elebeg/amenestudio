import { describe, it, expect } from 'vitest'
import { site } from '@/config/site'
import { getProjects } from '@/content/projetos'
import { textosProvisorios } from '@/lib/publicar'

describe('trava de publicação dos textos', () => {
  it('encontra os provisórios conhecidos, Instagram e WhatsApp incluídos', () => {
    expect(textosProvisorios()).toEqual([
      'site.whatsapp',
      'site.instagram',
      'site.address',
      'site.manifesto',
      'site.principios',
      'site.processo',
      'site.estudio',
      'site.perguntas',
      'projeto.apartamento-pedra',
    ])
  })

  it('não lista o que já foi validado', () => {
    const pronto = { ...site, instagram: { ...site.instagram, placeholder: false } }
    const lista = textosProvisorios(pronto, getProjects())
    expect(lista).not.toContain('site.instagram')
    expect(lista).toContain('site.perguntas')
  })

  it('fica vazia quando nada mais é provisório', () => {
    const tudoPronto = Object.fromEntries(
      Object.entries(site).map(([k, v]) =>
        typeof v === 'object' && v !== null && 'placeholder' in v ? [k, { ...v, placeholder: false }] : [k, v],
      ),
    ) as typeof site
    const projetos = getProjects().map((p) => ({ ...p, placeholder: false }))
    expect(textosProvisorios(tudoPronto, projetos)).toEqual([])
  })
})
