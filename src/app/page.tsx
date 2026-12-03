import type { Metadata } from 'next'
import { site } from '@/config/site'
import { Rua } from '@/components/rua/Rua'
import { itensDaRua, geralDaRua } from '@/components/rua/itens'
import { Semicirculo } from '@/components/revista/cenas/Semicirculo'
import { Principios } from '@/components/revista/cenas/Principios'
import { Processo } from '@/components/revista/cenas/Processo'
import { Ambientes } from '@/components/revista/cenas/Ambientes'
import { Estudio } from '@/components/revista/cenas/Estudio'
import { Perguntas } from '@/components/revista/cenas/Perguntas'
import { Contato } from '@/components/revista/cenas/Contato'
import { RefreshNaVoltaDaRua } from '@/components/revista/useRefreshNaVoltaDaRua'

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
      {/* 01 · A rua: o explorador (as fotos dos projetos vivem dentro dele); abaixo, a página clara em cenas */}
      <Rua itens={itensDaRua()} geral={geralDaRua()} />
      {/* a volta do explorador refaz as medidas de todas as cenas presas (uma vez, para a página toda) */}
      <RefreshNaVoltaDaRua />
      {/* cena 1 · o semicírculo sobe por cima do fim da rua, com o manifesto */}
      <Semicirculo />
      {/* cena 2 · os três princípios do estúdio */}
      <Principios />
      {/* cena 3 · o processo num trilho, com a linha do tempo */}
      <Processo />
      {/* cena 4 · os ambientes do Apartamento Brava em abas; o estúdio sobe por cima em arco */}
      <Ambientes />
      {/* cena 5 · o estúdio: duas janelas que se fundem e crescem até a foto tomar a tela, e "Amene" */}
      <Estudio />
      {/* cena 6 · perguntas frequentes em sanfona */}
      <Perguntas />
      {/* cena 7 · o convite que se recolhe numa moldura enquanto o rodapé escuro (layout, #contato) sobe */}
      <Contato />
    </main>
  )
}
