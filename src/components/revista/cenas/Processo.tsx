import { site } from '@/config/site'
import { getPhoto } from '@/content/projetos'
import { ProcessoTrilho, type EtapaTrilho } from './ProcessoTrilho'

/** duas etapas levam uma foto de detalhe do Apartamento Pedra (o trilho não fica só de texto) */
const FOTOS: Record<number, { id: string; alt: string }> = {
  1: {
    id: 'IMG_4748',
    alt: 'Estante de freijó sob medida com nichos, cristaleira de vidro e cerâmicas, no living do Apartamento Pedra',
  },
  3: {
    id: 'IMG_4946',
    alt: 'Escrivaninha de desenho curvo em freijó diante de um ripado vertical branco, num quarto do Apartamento Pedra',
  },
}

/**
 * Cena 3 · O processo num trilho: as quatro etapas (site.ts) numa faixa que anda para a esquerda presa à rolagem,
 * com a linha do tempo se desenhando. Os dados (e as fotos, do catálogo que não vai no bundle) são resolvidos aqui,
 * no servidor; o trilho é o componente de cliente.
 */
export function Processo() {
  const { intro, etapas } = site.processo
  const lista: EtapaTrilho[] = etapas.map((e, i) => {
    const f = FOTOS[i]
    if (!f) return { titulo: e.titulo, descricao: e.descricao }
    const p = getPhoto(f.id)
    return {
      titulo: e.titulo,
      descricao: e.descricao,
      foto: { src: p.src, width: p.width, height: p.height, blurDataURL: p.blurDataURL, alt: f.alt },
    }
  })
  return <ProcessoTrilho intro={intro} etapas={lista} />
}
