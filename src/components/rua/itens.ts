// Dados que o palco da rua leva ao cliente: resolvidos no servidor (o catálogo de projetos não vai no bundle).
import { RUA, type Construcao } from '@/content/rua'
import { getProject } from '@/content/projetos'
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

export type ItemRua = {
  id: string
  numero: string // "01"
  rotulo: string
  entravel: boolean
  vistaGeral: Ret
  poligono: [number, number][]
  frente: FrenteRua | null
  card: { tipo: string; nome: string; detalhes: string[] }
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

function card(c: Construcao): ItemRua['card'] {
  const p = c.status === 'projeto' && c.projetoSlug ? getProject(c.projetoSlug) : undefined
  if (!p) return { tipo: c.rotulo, nome: 'Em breve', detalhes: [] }
  const detalhes = [
    vazio(p.local) ? null : p.local,
    p.metragem == null ? null : `${p.metragem.toLocaleString('pt-BR')} m²`,
    p.ano == null ? null : String(p.ano),
  ].filter((d): d is string => !!d)
  return { tipo: TIPO_DO_PROJETO[c.tipo], nome: p.nome, detalhes }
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
  }))
}

export const geralDaRua = (): GeralRua => RUA.vistaGeral
