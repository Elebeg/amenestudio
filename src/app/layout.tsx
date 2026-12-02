import type { Metadata } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import { site } from "@/config/site";
import { orgJsonLd, jsonLdString } from "@/lib/seo";
import { SmoothScroll } from "@/components/providers/SmoothScroll";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { WhatsAppFab } from "@/components/layout/WhatsAppFab";
import { Analytics } from "@vercel/analytics/next";
import { Intro } from "@/components/intro/Intro";
import "./globals.css";

// Tipografia (spec 2026-12-01 "Tipografia"): Newsreader (serifada editorial, com eixo óptico) nos títulos e no
// logotipo; Schibsted Grotesk no texto e na interface. O fallback ajustado do next/font segura o CLS da troca.
const serif = Newsreader({
  // variável (peso e eixo óptico): os títulos usam 300 a 400; o logotipo fixa o opsz (o voo da abertura é uma escala)
  style: "normal",
  axes: ["opsz"],
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

// a itálica (só os destaques) vem na mesma família "Newsreader", sem preload: não disputa a banda da primeira dobra
const serifItalica = Newsreader({
  style: "italic",
  axes: ["opsz"],
  subsets: ["latin"],
  variable: "--font-serif-italica",
  display: "swap",
  preload: false,
});

const sans = Schibsted_Grotesk({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const SCRIPT_JS =
  "(function(){var d=document.documentElement;d.setAttribute('data-js','');setTimeout(function(){if(!window.__ameneEntradas)d.removeAttribute('data-js')},6000)})()";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} · Arquitetura e interiores`, template: "%s · Amene" },
  description: site.description,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: site.name,
    title: `${site.name} · Arquitetura e interiores`,
    description: site.description,
  },
  twitter: { card: "summary_large_image", title: site.name, description: site.description },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: o script abaixo liga data-js no <html> antes da hidratação
    <html lang="pt-BR" className={`${serif.variable} ${serifItalica.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        {/* entradas da página: com JS, as peças [data-entrada] nascem escondidas pelo CSS (sem piscar na hidratação);
            se nenhuma cena ligar as entradas em 6 s, o atributo sai e tudo aparece (o CSS tem a sua própria reserva) */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_JS }} />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(orgJsonLd(site)) }}
        />
        <SmoothScroll>
          {/* abertura (só na home): termina com o logo voando até o do cabeçalho */}
          <Intro />
          <Header />
          {children}
          <Footer />
        </SmoothScroll>
        <WhatsAppFab />
        <Analytics />
      </body>
    </html>
  );
}
