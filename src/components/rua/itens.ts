// Dados que o palco da rua leva ao cliente: resolvidos no servidor (o catálogo de projetos não vai no bundle).
// Cada item é um prédio do passeio (os que têm projeto); cada projeto fica num andar dele.
import { RUA, andaresDe, prediosDoPasseio, type Predio } from '@/content/rua'
import { getPhoto, getProject } from '@/content/projetos'
import type { RoomId } from '@/content/projetos'
import type { Ret } from './palco'

export type FrenteRua = {
  src: string
  srcWebp: string
  src1280: string
  src1280Webp: string
  acesa: string
  acesa1280: string
  width: number
  height: number
  /** a largura do original (px): a de 2560 é ampliada dele */
  origem: number | null
  /** o prédio na frente (px), o mesmo retângulo de `vistaGeral` na vista geral */
  ret: Ret
}

export type FotoRua = { src: string; width: number; height: number }

export type ComodoRua = { id: RoomId; nome: string; fotos: FotoRua[] }

/** a imagem de perto: o fim do zoom de entrada */
export type PertoRua = {
  src: string
  srcWebp: string
  src1280: string
  src1280Webp: string
  /** onde o andar aparece nela (fração da imagem de perto) */
  recorte: Ret
}

/** O projeto de um andar: o card na rua e a galeria. */
export type ProjetoRua = {
  slug: string
  nome: string
  tipo: string
  andar: number
  /** local, metragem e ano, sem nulos e sem "A definir" */
  detalhes: string[]
  conceito: string
  comodos: ComodoRua[]
  /** onde a galeria abre: o cômodo que a imagem de perto mostra */
  comodoInicial: RoomId
  /** o andar na frente (px da frente) */
  ret: Ret
  /** o alvo do zoom de entrada (px da frente): o andar, no trecho que a imagem de perto mostra */
  alvo: Ret
  perto: PertoRua | null
}

/** um andar do prédio, na frente (px); só os que têm projeto respondem */
export type AndarRua = { numero: number; ret: Ret; projeto: ProjetoRua | null }

export type ItemRua = {
  id: string
  ordem: number
  rotulo: string
  /** o prédio na vista geral (px da vista geral) */
  vistaGeral: Ret
  frente: FrenteRua | null
  andares: AndarRua[]
  /** os andares com projeto, de baixo para cima */
  projetos: ProjetoRua[]
}

export type GeralRua = (typeof RUA)['vistaGeral']

// local ainda não informado pelo cliente: não aparece no card
const vazio = (s: string | null | undefined) => !s || /^a definir$/i.test(s.trim())

function detalhesDe(p: NonNullable<ReturnType<typeof getProject>>): string[] {
  return [
    vazio(p.local) ? null : p.local,
    p.metragem == null ? null : `${p.metragem.toLocaleString('pt-BR')} m²`,
    p.ano == null ? null : String(p.ano),
  ].filter((d): d is string => !!d)
}

const emPx = (r: { x: number; y: number; w: number; h: number }, W: number, H: number): Ret => ({
  x: r.x * W,
  y: r.y * H,
  w: r.w * W,
  h: r.h * H,
})

function projetoDe(predio: Predio, andar: number, ret: Ret): ProjetoRua | null {
  const no = predio.projetos.find((x) => x.andar === andar)
  const p = no ? getProject(no.slug) : undefined
  const f = predio.frente
  if (!no || !p || !f) return null
  const pt = no.perto
  // o trecho da largura que a imagem de perto mostra; sem ela, o andar inteiro
  const alvo = pt ? { x: pt.trecho.x * f.width, y: ret.y, w: pt.trecho.w * f.width, h: ret.h } : ret
  const comodos = p.rooms.map((r) => ({
    id: r.id,
    nome: r.nome,
    fotos: r.fotos.map((id) => {
      const ph = getPhoto(id)
      return { src: ph.src, width: ph.width, height: ph.height }
    }),
  }))
  return {
    slug: p.slug,
    nome: p.nome,
    tipo: 'Apartamento',
    andar,
    detalhes: detalhesDe(p),
    conceito: p.conceito,
    comodos,
    comodoInicial: no.comodo && comodos.some((c) => c.id === no.comodo) ? no.comodo : comodos[0].id,
    ret,
    alvo,
    perto: pt ? { src: pt.src, srcWebp: pt.srcWebp, src1280: pt.src1280, src1280Webp: pt.src1280Webp, recorte: pt.recorte } : null,
  }
}

export function itensDaRua(): ItemRua[] {
  return prediosDoPasseio().map((predio) => {
    const f = predio.frente ?? null
    const andares: AndarRua[] = f
      ? andaresDe(predio).map((a) => {
          const ret = emPx(a.ret, f.width, f.height)
          return { numero: a.numero, ret, projeto: projetoDe(predio, a.numero, ret) }
        })
      : []
    return {
      id: predio.id,
      ordem: predio.ordem,
      rotulo: predio.rotulo,
      vistaGeral: predio.vistaGeral,
      frente: f && {
        src: f.src,
        srcWebp: f.srcWebp,
        src1280: f.src1280,
        src1280Webp: f.src1280Webp,
        acesa: f.acesa,
        acesa1280: f.acesa1280,
        origem: f.origem ?? null,
        width: f.width,
        height: f.height,
        ret: f.ret,
      },
      andares,
      projetos: andares.flatMap((a) => (a.projeto ? [a.projeto] : [])),
    }
  })
}

export const geralDaRua = (): GeralRua => RUA.vistaGeral
