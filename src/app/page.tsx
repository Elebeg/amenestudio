import type { Metadata } from 'next'
import { site } from '@/config/site'
import { Rua } from '@/components/rua/Rua'
import { itensDaRua, geralDaRua } from '@/components/rua/itens'
import { Manifesto } from '@/components/sections/Manifesto'
import { ProjetosDestaque } from '@/components/sections/ProjetosDestaque'
import { Processo } from '@/components/sections/Processo'
import { Estudio } from '@/components/sections/Estudio'
import { Contato } from '@/components/sections/Contato'
import { Revela } from '@/components/motion/Revela'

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
      {/* 01 · A rua: o explorador (a maquete vive dentro dele); abaixo, a página clara */}
      <Rua itens={itensDaRua()} geral={geralDaRua()} />
      <Manifesto />
      <ProjetosDestaque />
      <Processo />
      <Estudio />
      <Contato />
      <Revela />
    </main>
  )
}
