import { z } from 'zod'
import { roomIdSchema } from '@/content/projetos/schema'

/** retângulo em pixels */
const retangulo = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() })

const unidade = z.number().min(0).max(1)
/** retângulo em fração (0..1) da imagem a que se refere */
const fracao = z
  .object({ x: unidade, y: unidade, w: unidade.refine((v) => v > 0), h: unidade.refine((v) => v > 0) })
  .refine((r) => r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9, { message: 'fração passa da borda da imagem' })

// Cada imagem tem AVIF (src) e WebP (srcWebp) em 2560 e 1280, para montar <picture>. A base é a versão APAGADA
// (gerada por scripts/rua/prepara.mjs); `acesa` (WebP, 2560 e 1280) é a original, com as janelas acesas, que o site
// mostra recortada pelo andar com projeto. `terreo`: onde o térreo começa (fração da altura); dali para baixo a
// versão apagada mantém as luzes (saguão e rua).
const imagem = z.object({
  src: z.string(),
  srcWebp: z.string(),
  src1280: z.string(),
  src1280Webp: z.string(),
  width: z.number().positive(),
  height: z.number().positive(),
  acesa: z.string(),
  acesa1280: z.string(),
  terreo: unidade,
  /** a largura (px) do original de onde a imagem saiu: a de 2560 é ampliada dele (o zoom de entrada não passa disso) */
  origem: z.number().int().positive().optional(),
})

/** a imagem de perto de um projeto: o fim do zoom de entrada */
const imagemPerto = z.object({
  src: z.string(),
  srcWebp: z.string(),
  src1280: z.string(),
  src1280Webp: z.string(),
  /** onde o andar aparece na imagem de perto (fração dela) */
  recorte: fracao,
  /** que trecho da largura da frente a imagem de perto mostra (fração da frente); o alvo do zoom é o andar nesse trecho */
  trecho: z.object({ x: unidade, w: unidade.refine((v) => v > 0) }).refine((t) => t.x + t.w <= 1 + 1e-9),
})

const projetoNoAndar = z.object({
  /** andar 1 = o primeiro acima do térreo (o térreo não conta) */
  andar: z.number().int().positive(),
  slug: z.string().min(1),
  /** o cômodo em que a galeria abre: o que a imagem de perto mostra (sem ele, o primeiro do projeto) */
  comodo: roomIdSchema.optional(),
  perto: imagemPerto.optional(),
})

export const predioSchema = z
  .object({
    id: z.string().min(1),
    ordem: z.number().int().positive(),
    /** só para leitores de tela; nunca aparece como "Em breve" */
    rotulo: z.string().min(1),
    andares: z.number().int().positive(),
    /** o prédio na vista geral (px da vista geral, 2560 de largura), do topo do telhado ao chão */
    vistaGeral: retangulo,
    // ret: o mesmo prédio na frente (px de width x height), para casar a dissolução com a vista geral.
    // fachada: do topo do último andar ao topo do térreo, na frente (fração); os andares são faixas iguais dentro dela.
    frente: imagem
      .extend({ ret: retangulo, fachada: fracao })
      .refine((f) => f.origem === undefined || f.origem <= f.width, { message: 'origem maior que a largura da imagem' })
      .optional(),
    projetos: z.array(projetoNoAndar),
    provisoria: z.boolean(),
  })
  .refine((p) => p.projetos.every((pj) => pj.andar <= p.andares), { message: 'andar do projeto acima do último andar' })
  .refine((p) => new Set(p.projetos.map((pj) => pj.andar)).size === p.projetos.length, { message: 'dois projetos no mesmo andar' })
  .refine((p) => p.projetos.length === 0 || !!p.frente, { message: 'prédio com projeto precisa da frente' })

export const ruaSchema = z
  .object({
    vistaGeral: imagem.extend({ provisoria: z.boolean() }),
    predios: z.array(predioSchema).min(1),
  })
  .refine((r) => new Set(r.predios.map((p) => p.ordem)).size === r.predios.length, { message: 'ordem repetida' })

export type Predio = z.infer<typeof predioSchema>
export type ProjetoNoAndar = z.infer<typeof projetoNoAndar>
export type ImagemPerto = z.infer<typeof imagemPerto>
export type Rua = z.infer<typeof ruaSchema>
export type RetanguloFracao = z.infer<typeof fracao>
export type RetanguloPx = z.infer<typeof retangulo>
