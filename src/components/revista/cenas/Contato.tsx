import { getPhoto } from '@/content/projetos'
import { ContatoFecho } from './ContatoFecho'

/**
 * Cena 7 · O convite (a cozinha do Apartamento Brava, IMG_5050) que se recolhe numa moldura enquanto o rodapé escuro
 * sobe e acende por baixo dele. O formulário (WhatsApp), o Instagram e o aviso legal ficam no rodapé (#contato).
 */
export function Contato() {
  const f = getPhoto('IMG_5050')
  return (
    <ContatoFecho
      foto={{
        src: f.src,
        width: f.width,
        height: f.height,
        blurDataURL: f.blurDataURL,
        alt: 'Cozinha do Apartamento Brava: bancada branca, armários de freijó, parede de pedra e duas pessoas passando',
      }}
    />
  )
}
