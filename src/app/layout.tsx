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

// Tipografia (spec 2026-12-01 "Tipografia"): Newsreader (serifada editorial) nos títulos e no logotipo; Schibsted
// Grotesk no texto e na interface. O fallback ajustado do next/font segura o CLS da troca.
// A Newsreader vem estática, só no peso 400 (o único que o CSS usa): sem o eixo óptico, cada estilo pesa poucas
// dezenas de KB (revisão C2, I1). O voo da abertura bate porque o logotipo do topo e o da abertura usam a mesma fonte.
const serif = Newsreader({
  weight: "400",
  style: "normal",
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

// A itálica (os destaques <em>) é um segundo loader de propósito: o next/font gera nos dois o mesmo nome de família,
// "Newsreader", e o navegador junta as duas @font-face numa família só (normal + itálica). É por isso que
// `--font-serif-italica` não é usada em lugar nenhum e que o `em` (globals.css) acha a itálica de verdade em
// `--ff-titulo`. Não "consertar" a variável: se os nomes de família deixarem de coincidir, o `em` cai numa itálica
// sintética. Sem preload: ela só aparece em trechos curtos.
const serifItalica = Newsreader({
  weight: "400",
  style: "italic",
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
  "(function(){var d=document.documentElement;d.setAttribute('data-js','');var n=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0],t=n&&n.type;if(location.pathname==='/'&&!location.hash&&scrollY<80&&t!=='reload'&&t!=='back_forward')d.setAttribute('data-sobre-rua','');setTimeout(function(){if(!window.__ameneEntradas)d.removeAttribute('data-js')},6000)})()";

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
            se nenhuma cena ligar as entradas em 6 s, o atributo sai e tudo aparece (o CSS tem a sua própria reserva).
            Na home, no topo, a barra já nasce no estado "sobre a rua" (data-sobre-rua; o motor da rua o confere ao
            montar): sem a faixa de papel piscando sobre a rua noturna até a hidratação */}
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
