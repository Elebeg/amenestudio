export type SiteConfig = {
  name: 'Amene'
  url: string
  description: string
  whatsapp: { number: string | null; placeholder: boolean } // só dígitos com DDI, ex. "5547999999999"
  instagram: { handle: string; url: string; placeholder: boolean }
  address: { street: string; city: string; state: string; postalCode: string; placeholder: boolean }
  cnpj: string | null
  cau: string | null
  manifesto: { texto: string; placeholder: boolean }
  /** os princípios do estúdio (cena 2): cada um com uma foto do Apartamento Pedra (id de getPhoto) e o alt dela */
  principios: { titulo: string; itens: { titulo: string; texto: string; foto: string; alt: string }[]; placeholder: boolean }
  processo: { intro: string; etapas: { titulo: string; descricao: string }[]; placeholder: boolean }
  estudio: { titulo: string; texto: string[]; cidade: string; placeholder: boolean }
  /** perguntas frequentes (cena 6): uma sanfona, um item aberto por vez */
  perguntas: { titulo: string; itens: { pergunta: string; resposta: string }[]; placeholder: boolean }
}

type SiteEnv = { NEXT_PUBLIC_SITE_URL?: string; VERCEL_PROJECT_PRODUCTION_URL?: string }

/**
 * URL pública do site (metadataBase, canonical, Open Graph, sitemap, robots e JSON-LD).
 * 1. NEXT_PUBLIC_SITE_URL, quando o domínio definitivo existir (ver .env.example);
 * 2. o domínio de produção que a Vercel injeta no build (sem protocolo);
 * 3. localhost em desenvolvimento.
 * Barra final removida: as rotas são montadas como `${site.url}/caminho`.
 */
export function resolveSiteUrl(env: SiteEnv): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim()
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  const url = explicit || (vercel ? `https://${vercel}` : 'http://localhost:3000')
  return url.replace(/\/+$/, '')
}

export const site: SiteConfig = {
  name: 'Amene',
  // acesso literal a cada variável: o Next só embute no bundle do cliente `process.env.NOME`
  url: resolveSiteUrl({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  }),
  description: 'Escritório de arquitetura e interiores Amene.',
  whatsapp: { number: null, placeholder: true },
  instagram: { handle: 'amenestudio', url: 'https://www.instagram.com/amenestudio/', placeholder: true },
  address: { street: 'A definir', city: 'A definir', state: 'SC', postalCode: '00000-000', placeholder: true },
  cnpj: null,
  cau: null,
  // Textos provisórios, a validar com o escritório.
  manifesto: {
    texto: 'Casas que acordam devagar: pedra, madeira e luz natural desenhadas para a rotina de quem mora.',
    placeholder: true,
  },
  principios: {
    titulo: 'Três princípios do estúdio',
    itens: [
      {
        titulo: 'Luz natural primeiro',
        texto:
          'Antes da planta, observamos por onde o sol entra e em que horas. Janelas, cortinas e cores partem daí, para a casa ficar clara de dia sem acender nada.',
        foto: 'IMG_4951',
        alt: 'Quarto do Apartamento Pedra com cortinas de voile filtrando a luz da janela, escrivaninha de madeira e cama em tons de cinza',
      },
      {
        titulo: 'Materiais que envelhecem bem',
        texto:
          'Pedra natural, madeira maciça, linho e palha: materiais honestos, que ganham marcas bonitas com o uso e não pedem reforma a cada moda.',
        foto: 'IMG_4759',
        alt: 'Living do Apartamento Pedra: parede de pedra natural com a televisão, rack e painéis de freijó e mesas de centro de pedra',
      },
      {
        titulo: 'Poucos projetos por vez',
        texto:
          'Trabalhamos com poucos projetos ao mesmo tempo, para estar presentes do primeiro desenho à última visita de obra e responder sem pressa.',
        foto: 'IMG_4687',
        alt: 'Estante de freijó sob medida no living do Apartamento Pedra, com nichos, cristaleira e um sofá claro com manta terracota',
      },
    ],
    placeholder: true,
  },
  processo: {
    intro: 'Do primeiro café à entrega das chaves, cada etapa tem começo, meio e fim claros.',
    etapas: [
      {
        titulo: 'Briefing',
        descricao: 'Uma conversa longa sobre a rotina, os hábitos e os desejos da casa, com visita ao imóvel.',
      },
      {
        titulo: 'Estudo preliminar',
        descricao: 'Layout, volumetria e paleta de materiais apresentados em plantas e imagens para alinhar a ideia.',
      },
      {
        titulo: 'Projeto executivo',
        descricao: 'Detalhamento de marcenaria, iluminação, revestimentos e pontos técnicos, pronto para orçar e construir.',
      },
      {
        titulo: 'Acompanhamento de obra',
        descricao: 'Visitas à obra e diálogo com fornecedores para que o desenho chegue inteiro ao resultado final.',
      },
    ],
    placeholder: true,
  },
  estudio: {
    titulo: 'Um estúdio pequeno, de olhar atento',
    texto: [
      'A Amene é um escritório de arquitetura e interiores que trabalha com poucos projetos por vez, para acompanhar cada um de perto.',
      'Partimos dos materiais naturais e da luz de cada ambiente para desenhar casas serenas, feitas para durar e para envelhecer bem.',
    ],
    cidade: 'Santa Catarina',
    placeholder: true,
  },
  perguntas: {
    titulo: 'Perguntas frequentes',
    itens: [
      {
        pergunta: 'Como começa o atendimento?',
        resposta:
          'Com uma conversa sem compromisso, por WhatsApp ou pessoalmente. Entendemos o imóvel, a rotina e o que você imagina, e depois enviamos uma proposta com escopo, etapas e prazos.',
      },
      {
        pergunta: 'Quanto tempo leva um projeto?',
        resposta:
          'Depende do tamanho e do escopo. Um apartamento completo costuma levar de dois a quatro meses do briefing ao projeto executivo; ambientes isolados, menos. O cronograma fica claro já na proposta.',
      },
      {
        pergunta: 'Vocês atendem fora de Santa Catarina?',
        resposta:
          'Atendemos em Santa Catarina com visitas à obra. Para outras regiões, fazemos projetos a distância, com reuniões on-line e visitas pontuais combinadas à parte.',
      },
      {
        pergunta: 'Como são cobrados os honorários?',
        resposta:
          'Por projeto, a partir da área e do escopo (arquitetura, interiores ou os dois), e divididos pelas etapas. Tudo é detalhado na proposta antes de começar.',
      },
      {
        pergunta: 'O estúdio acompanha a obra?',
        resposta:
          'Sim. O acompanhamento é uma etapa do processo: visitamos a obra, conversamos com os fornecedores e ajustamos o que for preciso para o desenho chegar inteiro ao resultado.',
      },
    ],
    placeholder: true,
  },
}
