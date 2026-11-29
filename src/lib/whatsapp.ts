// O esquema do formulário (zod) mora em lib/leadSchema.ts: o LeadForm o importa só ao validar, fora da carga.
export const TIPOS = ['Residencial completo', 'Ambiente específico', 'Comercial', 'Outro'] as const

export const ERROS = {
  nome: 'Conte seu nome para a gente',
  tipo: 'Escolha o tipo de projeto',
  cidade: 'Em qual cidade é o projeto?',
  metragem: 'Use só números, entre 10 e 5000',
} as const

export type Lead = { nome: string; tipo: (typeof TIPOS)[number]; cidade: string; metragem?: number }

export function buildLeadMessage(l: Lead): string {
  const linhas = [
    'Olá, Amene! Vim pelo site.',
    `Nome: ${l.nome.trim()}`,
    `Projeto: ${l.tipo}`,
    `Cidade: ${l.cidade.trim()}`,
  ]
  if (l.metragem !== undefined) linhas.push(`Metragem: ${l.metragem} m²`)
  return linhas.join('\n')
}

export function buildWhatsAppUrl(number: string | null, l: Lead): string | null {
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(buildLeadMessage(l))}`
}
