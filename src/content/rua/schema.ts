import { z } from 'zod'

export const construcaoTipos = [
  'predio-residencial',
  'casa-terrea',
  'sobrado',
  'comercial',
  'casa-pergolado',
] as const

/** retângulo em pixels */
const retangulo = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() })

const unidade = z.number().min(0).max(1)
/** retângulo em fração (0..1) da imagem a que se refere */
const fracao = z
  .object({ x: unidade, y: unidade, w: unidade.refine((v) => v > 0), h: unidade.refine((v) => v > 0) })
  .refine((r) => r.x + r.w <= 1 && r.y + r.h <= 1, { message: 'fração passa da borda da imagem' })

// Cada imagem tem AVIF (src) e WebP (srcWebp) em 2560 e 1280, para montar <picture>,
// e a versão acesa (WebP) em 2560 e 1280.
const imagem = z.object({
  src: z.string(),
  srcWebp: z.string(),
  src1280: z.string(),
  src1280Webp: z.string(),
  width: z.number().positive(),
  height: z.number().positive(),
  acesa: z.string(),
  acesa1280: z.string(),
})

export const construcaoSchema = z
  .object({
    id: z.string().min(1),
    ordem: z.number().int().positive(),
    tipo: z.enum(construcaoTipos),
    rotulo: z.string().min(1),
    status: z.enum(['projeto', 'em-breve']),
    projetoSlug: z.string().optional(),
    // retângulo da construção na vista geral (px de 2560x1280)
    vistaGeral: retangulo,
    // ret: retângulo da construção na imagem da frente (px de width x height), para casar a dissolução
    // com o recorte da vista geral. Obrigatório sempre que existe frente.
    frente: imagem.extend({ ret: retangulo }).optional(),
    mascara: z.object({ poligono: z.array(z.tuple([z.number(), z.number()])).min(3) }),
    // alvo do zoom de entrada, em FRAÇÃO (0..1) da imagem da frente; só projetos
    janela: fracao
      .and(
        z.object({
          perto: z.string().optional(),
          pertoWebp: z.string().optional(),
          perto1280: z.string().optional(),
          perto1280Webp: z.string().optional(),
        }),
      )
      .optional(),
    provisoria: z.boolean(),
  })
  .refine((c) => (c.status === 'projeto' ? !!c.projetoSlug : !c.projetoSlug && !c.janela), {
    message: 'projetoSlug/janela só existem quando status = projeto',
  })

export const ruaSchema = z.object({
  vistaGeral: imagem.extend({ provisoria: z.boolean() }),
  construcoes: z.array(construcaoSchema).min(1),
})

export type Construcao = z.infer<typeof construcaoSchema>
export type ConstrucaoTipo = Construcao['tipo']
export type Rua = z.infer<typeof ruaSchema>
export type RetanguloFracao = z.infer<typeof fracao>
export type RetanguloPx = z.infer<typeof retangulo>
