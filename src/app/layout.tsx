import type { Metadata } from "next";
import { Instrument_Serif, Inter } from "next/font/google";
import { site } from "@/config/site";
import { orgJsonLd, jsonLdString } from "@/lib/seo";
import { SmoothScroll } from "@/components/providers/SmoothScroll";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { WhatsAppFab } from "@/components/layout/WhatsAppFab";
import { Analytics } from "@vercel/analytics/next";
import { Intro } from "@/components/intro/Intro";
import "./globals.css";

// Tipografia do Arbo (spec §6): Instrument Serif nos destaques e na marca, Inter no resto.
const serif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-serif",
  display: "swap",
});

const sans = Inter({
  weight: ["400", "500", "600"],
  subsets: ["latin", "latin-ext"],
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
    <html lang="pt-BR" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning>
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
          {/* abertura: o botão "Pular abertura" é o primeiro focável do <body> (só na home) */}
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
