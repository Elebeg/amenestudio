import dados from './dados.json'
import { ruaSchema, type Construcao, type Rua } from './schema'

export const RUA: Rua = ruaSchema.parse(dados)

export function getConstrucao(id: string): Construcao | undefined {
  return RUA.construcoes.find((c) => c.id === id)
}

export function construcaoDoProjeto(slug: string): Construcao | undefined {
  return RUA.construcoes.find((c) => c.status === 'projeto' && c.projetoSlug === slug)
}

export type { Construcao, ConstrucaoTipo, Rua } from './schema'
