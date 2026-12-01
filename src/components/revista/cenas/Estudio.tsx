import { getPhoto } from '@/content/projetos'
import { site } from '@/config/site'
import { EstudioJanelas, type FotoEstudio } from './EstudioJanelas'

const foto = (id: string, alt: string): FotoEstudio => {
  const f = getPhoto(id)
  return { src: f.src, width: f.width, height: f.height, blurDataURL: f.blurDataURL, alt }
}

/**
 * Cena 5 · O estúdio. As fotos são resolvidas aqui, no servidor (o catálogo não vai no bundle). A foto que fica é a
 * do living com as duas pessoas (IMG_5034); a janela da direita começa com o mesmo living visto do sofá (IMG_4736),
 * que se apaga quando as janelas se fundem.
 */
export function Estudio() {
  const { titulo, texto, cidade } = site.estudio
  return (
    <EstudioJanelas
      fica={foto('IMG_5034', 'Duas pessoas em movimento no living do Apartamento Brava, entre estantes de freijó e a parede de pedra')}
      some={foto('IMG_4736', 'Living do Apartamento Brava visto do sofá de bouclê com manta terracota, painéis de freijó e parede de pedra')}
      titulo={titulo}
      texto={texto}
      cidade={cidade}
    />
  )
}
