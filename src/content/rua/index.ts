import dados from './dados.json'
import { ruaSchema, type Construcao, type Rua } from './schema'

export const RUA: Rua = ruaSchema.parse(dados)

export function getConstrucao(id: string): Construcao | undefined {
  return RUA.construcoes.find((c) => c.id === id)
}

export function construcaoDoProjeto(slug: string): Construcao | undefined {
  return RUA.construcoes.find((c) => c.status === 'projeto' && c.projetoSlug === slug)
}

/** Ids das imagens ainda provisórias ('vista-geral' e/ou ids de construções). Vazio = pronto para publicar em main. */
export function provisorias(): string[] {
  return [
    ...(RUA.vistaGeral.provisoria ? ['vista-geral'] : []),
    ...RUA.construcoes.filter((c) => c.provisoria).map((c) => c.id),
  ]
}

export type { Construcao, ConstrucaoTipo, Rua, RetanguloFracao, RetanguloPx } from './schema'
