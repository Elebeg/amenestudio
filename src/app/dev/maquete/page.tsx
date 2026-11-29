import { notFound } from 'next/navigation'
import { MaqueteDev } from './MaqueteDev'

// Só fora de produção: a página que o scripts/rua/maquete-corte.mjs fotografa para a imagem fixa do
// corte (a reserva sem WebGL do explorador). Em produção responde 404.
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <MaqueteDev />
}
