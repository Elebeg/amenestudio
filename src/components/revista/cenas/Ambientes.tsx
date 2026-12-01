import { getPhoto, getProject } from '@/content/projetos'
import { predioDoProjeto } from '@/content/rua'
import { AmbientesAbas, type Comodo } from './AmbientesAbas'

const SLUG = 'apartamento-brava'

/**
 * Cena 4 · Os ambientes do Apartamento Brava em abas (os sete cômodos, com a foto de capa de cada um). Os dados são
 * resolvidos aqui, no servidor (o catálogo de fotos não vai no bundle); as abas são o componente de cliente.
 */
export function Ambientes() {
  const projeto = getProject(SLUG)
  if (!projeto) return null
  const comodos: Comodo[] = projeto.rooms.map((r) => {
    const f = getPhoto(r.capa)
    return {
      id: r.id,
      nome: r.nome,
      descricao: r.descricao,
      foto: { src: f.src, width: f.width, height: f.height, blurDataURL: f.blurDataURL, alt: `${r.nome} do ${projeto.nome}` },
    }
  })
  // "Ver na rua" só quando o projeto está num andar da rua
  const naRua = predioDoProjeto(SLUG) ? SLUG : null
  return <AmbientesAbas projeto={{ nome: projeto.nome, href: `/projetos/${SLUG}`, naRua }} comodos={comodos} />
}
