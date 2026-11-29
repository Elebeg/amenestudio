import { site } from '@/config/site'
import { comDestaque } from './destaque'
import s from './home.module.css'

/** 02 · Manifesto: a frase do estúdio no centro, como o "sobre" do Arbo. */
export function Manifesto() {
  return (
    <section id="manifesto" className={s.manifesto} aria-labelledby="manifesto-titulo">
      <p className={s.selo} data-revela="y:16">
        Manifesto
      </p>
      <h2 id="manifesto-titulo" className={s.manifestoTexto} data-revela="y:28,atraso:0.08">
        {comDestaque(site.manifesto.texto, ['pedra, madeira e luz natural'])}
      </h2>
    </section>
  )
}
