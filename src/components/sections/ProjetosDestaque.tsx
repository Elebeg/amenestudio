import Image from 'next/image'
import Link from 'next/link'
import { ViewTransition } from 'react'
import { getPhoto, getProject } from '@/content/projetos'
import { RUA } from '@/content/rua'
import { itensDaRua } from '@/components/rua/itens'
import { VerNaRua } from './VerNaRua'
import s from './home.module.css'

/**
 * 03 · Projetos: a lista das construções da rua (o mesmo dado do explorador). Cada projeto tem "Ver na rua", que
 * sobe e abre o explorador nele; os lugares ainda sem projeto aparecem como "Em breve", sem clique.
 */
export function ProjetosDestaque() {
  const itens = itensDaRua()
  const projetos = itens.filter((it) => it.entravel && it.projeto)
  const emBreve = itens.filter((it) => !it.entravel)
  return (
    <section id="projetos" className={s.projetos} aria-labelledby="projetos-titulo">
      <div className={s.cabeca} data-revela="y:24">
        <p className={s.selo}>Projetos</p>
        <h2 id="projetos-titulo" className={s.h2}>
          Uma rua, <em>um projeto</em> em cada casa
        </h2>
        <p className={s.lede}>
          Cada construção da rua lá em cima é um projeto do estúdio. Hoje, um apartamento completo para visitar e quatro
          lugares guardados para os próximos.
        </p>
      </div>

      <ul className={s.projetoLista}>
        {projetos.map((it) => {
          const p = getProject(it.projeto!.slug)!
          const capa = getPhoto(p.capa)
          return (
            <li key={it.id} className={s.projeto} data-projeto-lista={p.slug} data-revela="y:32">
              <figure className={s.projetoQuadro}>
                <ViewTransition name={`projeto-${p.slug}`} share="morph" default="none">
                  <Image
                    src={capa.src}
                    width={capa.width}
                    height={capa.height}
                    placeholder="blur"
                    blurDataURL={capa.blurDataURL}
                    alt={`${p.nome}: vista principal do living`}
                    sizes="(min-width: 1240px) 1160px, 100vw"
                  />
                </ViewTransition>
              </figure>
              <div className={s.projetoNota}>
                <p className={s.projetoTopo}>
                  <span className={s.projetoNum}>{it.numero}</span>
                  <span>{it.card.tipo}</span>
                  {it.card.detalhes.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </p>
                <h3 className={s.projetoNome}>{p.nome}</h3>
                <p className={s.projetoConceito}>{p.conceito}</p>
                <div className={s.projetoAcoes}>
                  <VerNaRua construcaoId={it.id} entrar className={s.botaoTinta}>
                    Ver na rua <span aria-hidden="true">↑</span>
                  </VerNaRua>
                  <Link href={`/projetos/${p.slug}`} className={s.botaoFio}>
                    Ver projeto completo
                  </Link>
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      <ul className={s.lugares} aria-label="Lugares da rua para os próximos projetos">
        {emBreve.map((it, i) => {
          const c = RUA.construcoes.find((x) => x.id === it.id)!
          const f = c.frente
          return (
            <li key={it.id} className={s.lugar} data-em-breve={it.id} data-revela={`y:24,atraso:${(i * 0.08).toFixed(2)}`}>
              <div className={s.lugarQuadro}>
                {f && (
                  <picture>
                    <source type="image/avif" srcSet={f.src1280} />
                    <source type="image/webp" srcSet={f.src1280Webp} />
                    <img
                      src={f.src1280Webp}
                      width={f.width}
                      height={f.height}
                      loading="lazy"
                      decoding="async"
                      alt={`${it.rotulo} da rua, ainda sem projeto publicado`}
                    />
                  </picture>
                )}
                <span className={s.lugarSelo}>Em breve</span>
              </div>
              <p className={s.lugarTopo}>
                <span className={s.projetoNum}>{it.numero}</span> {it.rotulo}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
