import { z } from 'zod'

export const construcaoTipos = [
  'predio-residencial',
  'casa-terrea',
  'sobrado',
  'comercial',
  'casa-pergolado',
] as const

const retangulo = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() })
const imagem = z.object({ src: z.string(), width: z.number().positive(), height: z.number().positive() })

export const construcaoSchema = z
  .object({
    id: z.string().min(1),
    ordem: z.number().int().positive(),
    tipo: z.enum(construcaoTipos),
    rotulo: z.string().min(1),
    status: z.enum(['projeto', 'em-breve']),
    projetoSlug: z.string().optional(),
    vistaGeral: retangulo,
    // ret: retângulo da construção na imagem da frente (px de width x height), para casar a dissolução com o recorte da vista geral
    frente: imagem.extend({ ret: retangulo.optional() }).optional(),
    mascara: z.object({ poligono: z.array(z.tuple([z.number(), z.number()])).min(3) }),
    // alvo do zoom de entrada, em fração (0..1) da imagem da frente; só projetos
    janela: retangulo.extend({ perto: z.string().optional() }).optional(),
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
