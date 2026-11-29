import type { Metadata } from 'next'
import { site } from '@/config/site'
import { Rua } from '@/components/rua/Rua'
import { itensDaRua, geralDaRua } from '@/components/rua/itens'
import { Manifesto } from '@/components/sections/Manifesto'
import { ProjetosDestaque } from '@/components/sections/ProjetosDestaque'
import { Processo } from '@/components/sections/Processo'
import { Estudio } from '@/components/sections/Estudio'
import { Contato } from '@/components/sections/Contato'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: site.name,
    title: `${site.name} · Arquitetura e interiores`,
    description: site.description,
    url: '/',
  },
}

export default function Home() {
  return (
    <main>
      {/* 01 · A rua (a seção #casa antiga, com a maquete solta, volta dentro do explorador na R3) */}
      <Rua itens={itensDaRua()} geral={geralDaRua()} />
      <Manifesto />
      <ProjetosDestaque />
      <Processo />
      <Estudio />
      <Contato />
    </main>
  )
}
