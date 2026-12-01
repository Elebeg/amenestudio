import dados from './dados.json'
import { ruaSchema, type Predio, type RetanguloFracao, type Rua } from './schema'

export const RUA: Rua = ruaSchema.parse(dados)

export function getPredio(id: string): Predio | undefined {
  return RUA.predios.find((p) => p.id === id)
}

/**
 * Os andares do prédio, na frente (fração da imagem da frente): faixas horizontais iguais dentro de `fachada`, o 1
 * embaixo. Sem frente, nenhum.
 */
export function andaresDe(p: Predio): { numero: number; ret: RetanguloFracao }[] {
  const f = p.frente?.fachada
  if (!f) return []
  // os limites são calculados uma vez: faixas vizinhas dividem o mesmo número (nem fresta, nem sobreposição)
  const limite = (k: number) => f.y + f.h * (1 - k / p.andares)
  return Array.from({ length: p.andares }, (_, k) => {
    const y = limite(k + 1)
    return { numero: k + 1, ret: { x: f.x, y, w: f.w, h: limite(k) - y } }
  })
}

/** o prédio e o andar de um projeto */
export function predioDoProjeto(slug: string): { predio: Predio; andar: number } | undefined {
  for (const predio of RUA.predios) {
    const pj = predio.projetos.find((x) => x.slug === slug)
    if (pj) return { predio, andar: pj.andar }
  }
  return undefined
}

/** os prédios em que o passeio para: os que têm ao menos um projeto, na ordem da rua */
export function prediosDoPasseio(): Predio[] {
  return RUA.predios.filter((p) => p.projetos.length > 0).sort((a, b) => a.ordem - b.ordem)
}

/** Ids das imagens ainda provisórias ('vista-geral' e/ou ids de prédios). Vazio = pronto para publicar em main. */
export function provisorias(): string[] {
  return [...(RUA.vistaGeral.provisoria ? ['vista-geral'] : []), ...RUA.predios.filter((p) => p.provisoria).map((p) => p.id)]
}

export type { Predio, ProjetoNoAndar, ImagemPerto, Rua, RetanguloFracao, RetanguloPx } from './schema'
