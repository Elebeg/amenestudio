// Dados que o palco da rua leva ao cliente: resolvidos no servidor (o catálogo de projetos não vai no bundle).
import { RUA, type Construcao } from '@/content/rua'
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
  ret: Ret
}

export type FotoRua = { src: string; width: number; height: number }

export type ComodoRua = { id: RoomId; nome: string; fotos: FotoRua[] }

/** O que o estado `projeto` (e a galeria) mostra de uma construção com projeto. */
export type ProjetoRua = {
  slug: string
  nome: string
  tipo: string
  /** local, metragem e ano, sem nulos e sem "A definir" */
  detalhes: string[]
  conceito: string
  comodos: ComodoRua[]
  /** o alvo do zoom na frente (px da imagem da frente) e a imagem de perto, se existir */
  janela: { ret: Ret; perto: { src: string; srcWebp: string; src1280: string; src1280Webp: string } | null } | null
}

export type ItemRua = {
  id: string
  numero: string // "01"
  rotulo: string
  entravel: boolean
  vistaGeral: Ret
  poligono: [number, number][]
  frente: FrenteRua | null
  card: { tipo: string; nome: string; detalhes: string[] }
  projeto: ProjetoRua | null
}

export type GeralRua = (typeof RUA)['vistaGeral']

/** o que o card diz do tipo do projeto, pela construção em que ele fica */
const TIPO_DO_PROJETO: Record<Construcao['tipo'], string> = {
  'predio-residencial': 'Apartamento',
  'casa-terrea': 'Casa',
  sobrado: 'Sobrado',
  comercial: 'Estúdio',
  'casa-pergolado': 'Casa',
}

// local ainda não informado pelo cliente: não aparece no card
const vazio = (s: string | null | undefined) => !s || /^a definir$/i.test(s.trim())

const projetoDe = (c: Construcao) => (c.status === 'projeto' && c.projetoSlug ? getProject(c.projetoSlug) : undefined)

function detalhesDe(p: NonNullable<ReturnType<typeof getProject>>): string[] {
  return [
    vazio(p.local) ? null : p.local,
    p.metragem == null ? null : `${p.metragem.toLocaleString('pt-BR')} m²`,
    p.ano == null ? null : String(p.ano),
  ].filter((d): d is string => !!d)
}

function card(c: Construcao): ItemRua['card'] {
  const p = projetoDe(c)
  if (!p) return { tipo: c.rotulo, nome: 'Em breve', detalhes: [] }
  return { tipo: TIPO_DO_PROJETO[c.tipo], nome: p.nome, detalhes: detalhesDe(p) }
}

function projeto(c: Construcao): ProjetoRua | null {
  const p = projetoDe(c)
  if (!p) return null
  const j = c.janela
  const f = c.frente
  const perto =
    j?.perto && j.pertoWebp && j.perto1280 && j.perto1280Webp
      ? { src: j.perto, srcWebp: j.pertoWebp, src1280: j.perto1280, src1280Webp: j.perto1280Webp }
      : null
  return {
    slug: p.slug,
    nome: p.nome,
    tipo: TIPO_DO_PROJETO[c.tipo],
    detalhes: detalhesDe(p),
    conceito: p.conceito,
    comodos: p.rooms.map((r) => ({
      id: r.id,
      nome: r.nome,
      fotos: r.fotos.map((id) => {
        const ph = getPhoto(id)
        return { src: ph.src, width: ph.width, height: ph.height }
      }),
    })),
    janela:
      j && f ? { ret: { x: j.x * f.width, y: j.y * f.height, w: j.w * f.width, h: j.h * f.height }, perto } : null,
  }
}

export function itensDaRua(): ItemRua[] {
  return RUA.construcoes.map((c) => ({
    id: c.id,
    numero: String(c.ordem).padStart(2, '0'),
    rotulo: c.status === 'projeto' && c.projetoSlug ? (getProject(c.projetoSlug)?.nome ?? c.rotulo) : c.rotulo,
    entravel: c.status === 'projeto' && !!c.projetoSlug && !!getProject(c.projetoSlug),
    vistaGeral: c.vistaGeral,
    poligono: c.mascara.poligono,
    frente: c.frente ?? null,
    card: card(c),
    projeto: projeto(c),
  }))
}

export const geralDaRua = (): GeralRua => RUA.vistaGeral
