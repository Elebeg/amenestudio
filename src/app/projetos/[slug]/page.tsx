import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ViewTransition } from 'react'
import { site } from '@/config/site'
import { jsonLdString, projectJsonLd, projectMetadata } from '@/lib/seo'
import { getPhoto, getProject, getProjects } from '@/content/projetos'
import { FotosDoComodo } from '@/components/project/FotosDoComodo'
import { PageEnter } from '@/components/project/PageEnter'
import styles from './page.module.css'

// `dynamicParams = false` é incompatível com cacheComponents; slugs desconhecidos caem em notFound().
export function generateStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: PageProps<'/projetos/[slug]'>): Promise<Metadata> {
  const { slug } = await params
  const projeto = getProject(slug)
  if (!projeto) return {}
  return projectMetadata(projeto, site)
}

/**
 * a foto da capa já está no topo, na largura toda: ela não se repete na fila do cômodo (nem baixa de novo em outro
 * tamanho), a não ser que seja a única foto dele
 */
const semACapa = (fotos: string[], capa: string) => {
  const resto = fotos.filter((id) => id !== capa)
  return resto.length ? resto : fotos
}

/**
 * A página do projeto na linguagem do filme do explorador (spec 2026-12-01, "Página do projeto"): a capa em sangria
 * total, o texto numa coluna estreita e, para cada cômodo, o título em Newsreader e as fotos dele na mesma altura,
 * cada uma na proporção natural (no celular, empilhadas na largura toda). Sem molduras, contadores, chips nem setas.
 */
export default async function ProjetoPage({ params }: PageProps<'/projetos/[slug]'>) {
  const { slug } = await params
  const projeto = getProject(slug)
  if (!projeto) notFound()

  const capa = getPhoto(projeto.capa)

  const all = getProjects()
  const next = all.length > 1 ? all[(all.findIndex((p) => p.slug === projeto.slug) + 1) % all.length] : null

  // cidade · área · ano, só o que existe (os dados provisórios ficam de fora)
  const dados = [
    projeto.local && projeto.local !== 'A definir' ? projeto.local : null,
    projeto.metragem ? `${projeto.metragem} m²` : null,
    projeto.ano ? String(projeto.ano) : null,
  ].filter((d): d is string => d !== null)

  return (
    <main className={styles.main}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(projectJsonLd(projeto, site)) }}
      />
      <PageEnter>
        <figure className={styles.capa}>
          <ViewTransition name={`projeto-${projeto.slug}`} share="morph" default="none">
            <Image
              src={capa.src}
              width={capa.width}
              height={capa.height}
              alt={`${projeto.nome}: vista principal do living`}
              sizes="100vw"
              placeholder="blur"
              blurDataURL={capa.blurDataURL}
              // a imagem do LCP: os docs do Next 16 pedem fetchPriority/loading em vez de `preload` (sem o <link> no head)
              loading="eager"
              fetchPriority="high"
              className={styles.capaImg}
            />
          </ViewTransition>
        </figure>

        <header className={styles.texto}>
          <h1 className={styles.titulo}>{projeto.nome}</h1>
          {dados.length > 0 && <p className={styles.dados}>{dados.join(' · ')}</p>}
          <p className={styles.conceito}>{projeto.conceito}</p>
          {projeto.ficha.length > 0 && (
            <dl className={styles.ficha}>
              {projeto.ficha.map((f) => (
                <div key={f.rotulo}>
                  <dt>{f.rotulo}</dt>
                  <dd>{f.valor}</dd>
                </div>
              ))}
            </dl>
          )}
        </header>

        {projeto.rooms.map((room) => (
          <section key={room.id} className={styles.comodo} aria-labelledby={`comodo-${room.id}`} data-comodo={room.id}>
            <div className={styles.comodoTexto}>
              <h2 id={`comodo-${room.id}`} className={styles.comodoNome}>
                {room.nome}
              </h2>
              <p className={styles.comodoDescricao}>{room.descricao}</p>
            </div>
            <FotosDoComodo
              projectName={projeto.nome}
              room={room}
              fotos={semACapa(room.fotos, projeto.capa).map(getPhoto)}
            />
          </section>
        ))}

        <section className={styles.chamado} aria-label="Próximo passo">
          <p className={styles.chamadoTexto}>Vamos pensar a luz e os materiais da sua casa.</p>
          {/* o formulário mora no rodapé desta mesma página: a âncora não volta à home */}
          <a href="#contato" className={`${styles.chamadoLink} botao-fio`}>
            Conversar sobre o seu projeto
          </a>
        </section>

        {next && (
          <nav className={styles.proximo} aria-label="Próximo projeto">
            <span className={styles.rotulo}>Próximo projeto</span>
            <Link href={`/projetos/${next.slug}`} className={`${styles.proximoNome} link-fio`}>
              {next.nome}
            </Link>
          </nav>
        )}
      </PageEnter>
    </main>
  )
}
