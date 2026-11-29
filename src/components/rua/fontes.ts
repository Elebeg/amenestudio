import { Instrument_Serif, Inter } from 'next/font/google'

// Tipografia do Arbo, só no palco da rua por enquanto (a R4 troca a do site inteiro).
export const serifRua = Instrument_Serif({
  weight: '400',
  style: ['normal', 'italic'],
  subsets: ['latin', 'latin-ext'],
  variable: '--rua-serif',
  display: 'swap',
})

export const sansRua = Inter({
  weight: ['400', '500', '600'],
  subsets: ['latin', 'latin-ext'],
  variable: '--rua-sans',
  display: 'swap',
})
