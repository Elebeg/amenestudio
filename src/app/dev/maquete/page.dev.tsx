import { notFound } from 'next/navigation'
import { MaqueteDev } from './MaqueteDev'

// Só no `next dev` (pageExtensions em next.config.ts: `page.dev.tsx` não entra no build de produção): a página que o
// scripts/rua/maquete-corte.mjs fotografa para a imagem fixa do corte. A guarda abaixo é uma segunda garantia.
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <MaqueteDev />
}
