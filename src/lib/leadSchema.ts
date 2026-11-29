import { z } from 'zod'
import { ERROS, TIPOS } from './whatsapp'

// Separado de whatsapp.ts: o zod só chega ao navegador quando o formulário valida (import dinâmico no LeadForm).

const metragemSchema = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return undefined
    if (typeof v === 'string') {
      const s = v.trim().replace(',', '.')
      return s === '' ? undefined : Number(s)
    }
    return v
  },
  z.number({ error: ERROS.metragem }).min(10, ERROS.metragem).max(5000, ERROS.metragem).optional(),
)

export const leadSchema = z.object({
  nome: z.string({ error: ERROS.nome }).trim().min(2, ERROS.nome).max(80, ERROS.nome),
  tipo: z.enum(TIPOS, { error: ERROS.tipo }),
  cidade: z.string({ error: ERROS.cidade }).trim().min(2, ERROS.cidade).max(80, ERROS.cidade),
  metragem: metragemSchema,
})
