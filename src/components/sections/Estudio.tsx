import Image from 'next/image'
import { site } from '@/config/site'
import { getPhoto } from '@/content/projetos'
import { comDestaque } from './destaque'
import s from './home.module.css'

/**
 * 05 · Estúdio: a foto em quadro arredondado e o texto com a ficha em linhas, como o Arbo. A seção tem a borda de
 * cima em arco e sobe por cima da cena dos ambientes (arcoSeguinte, provisório até a cena 5 do estúdio).
 */
export function Estudio() {
  const foto = getPhoto('IMG_5034')
  const { titulo, texto, cidade } = site.estudio
  return (
    <section id="estudio" className={s.arcoSeguinte} aria-labelledby="estudio-titulo" data-arco-seguinte>
      <div className={s.estudio}>
        <figure className={s.estudioFoto} data-revela="y:32">
          <Image
            src={foto.src}
            width={foto.width}
            height={foto.height}
            placeholder="blur"
            blurDataURL={foto.blurDataURL}
            alt="Duas pessoas em movimento no living do Apartamento Pedra, entre estantes de freijó e a parede de pedra"
            sizes="(min-width: 900px) 56vw, 100vw"
          />
        </figure>
        <div className={s.estudioTexto} data-revela="y:24,atraso:0.1">
          <p className={s.selo}>Estúdio</p>
          <h2 id="estudio-titulo" className={s.h2}>
            {comDestaque(titulo, ['de olhar atento'])}
          </h2>
          {texto.map((t) => (
            <p key={t} className={s.corpo}>
              {t}
            </p>
          ))}
          <dl className={s.lista}>
            <div>
              <dt>Atuação</dt>
              <dd>{cidade}</dd>
            </div>
            <div>
              <dt>Escopo</dt>
              <dd>Arquitetura e interiores</dd>
            </div>
            <div>
              <dt>Ritmo</dt>
              <dd>Poucos projetos por vez</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}
