import { site } from '@/config/site'
import { getPhoto } from '@/content/projetos'
import { itensDaRua } from '@/components/rua/itens'
import { PrincipiosSlider, type SlidePrincipio } from './PrincipiosSlider'

/**
 * Cena 2 · Os três princípios do estúdio, num slider com fotos do Apartamento Pedra. Os dados são resolvidos aqui,
 * no servidor (o catálogo de fotos não vai no bundle); o slider é o componente de cliente.
 */
export function Principios() {
  const { titulo, itens } = site.principios
  const slides: SlidePrincipio[] = itens.map((it) => {
    const f = getPhoto(it.foto)
    return {
      titulo: it.titulo,
      texto: it.texto,
      alt: it.alt,
      foto: { src: f.src, width: f.width, height: f.height, blurDataURL: f.blurDataURL },
    }
  })
  const pedra = itensDaRua().find((it) => it.projeto?.slug === 'apartamento-pedra')
  return (
    <PrincipiosSlider
      titulo={titulo}
      slides={slides}
      projeto={pedra ? { construcaoId: pedra.id, href: '/projetos/apartamento-pedra', nome: pedra.rotulo } : null}
    />
  )
}
