import Link from 'next/link'
import { site } from '@/config/site'
import styles from './Footer.module.css'

// âncoras da home como <a> (como no Header): a rua cuida delas com o explorador aberto (transicoes.ts)
const RUA = [
  { href: '/#casa', label: 'Caminhar pela rua' },
]
const ESTUDIO = [
  { href: '/#manifesto', label: 'Manifesto' },
  { href: '/#principios', label: 'Princípios' },
  { href: '/#processo', label: 'Processo' },
  { href: '/#ambientes', label: 'Ambientes' },
  { href: '/#estudio', label: 'O estúdio' },
]
const CONTATO = { href: '/#contato', label: 'Fale com a gente' }

/** Rodapé no padrão do Arbo: marca e colunas, a nota legal e o nome "Amene" de ponta a ponta, cortado pelo fim. */
export function Footer() {
  const { address, instagram, cnpj, cau, estudio } = site
  return (
    <footer className={styles.rodape}>
      <div className={styles.topo}>
        <div className={styles.marca}>
          <p className={styles.logo}>Amene</p>
          <p>Arquitetura e interiores em {estudio.cidade}. Poucos projetos por vez, acompanhados de perto.</p>
          {/* endereço provisório ("A definir", CEP 00000-000) não vai para a página */}
          {!address.placeholder && (
            <address>
              {address.street}
              <br />
              {address.city} - {address.state}, {address.postalCode}
            </address>
          )}
        </div>
        <div className={styles.colunas}>
          <div>
            <p className={styles.selo}>A rua</p>
            {RUA.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label}
              </a>
            ))}
            <Link href="/projetos/apartamento-pedra">Apartamento Pedra</Link>
          </div>
          <div>
            <p className={styles.selo}>Estúdio</p>
            {ESTUDIO.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label}
              </a>
            ))}
          </div>
          <div>
            <p className={styles.selo}>Contato</p>
            <a href={CONTATO.href}>{CONTATO.label}</a>
            <a href={instagram.url} target="_blank" rel="noopener noreferrer">
              @{instagram.handle}
            </a>
            <Link href="/privacidade">Privacidade</Link>
          </div>
        </div>
      </div>

      <div className={styles.pe}>
        <p>
          © Amene · Arquitetura e interiores
          {cnpj && <> · CNPJ {cnpj}</>}
          {cau && <> · CAU {cau}</>}
        </p>
        <p>Imagens meramente ilustrativas. A rua e as construções são composições digitais; as fotos dos projetos são reais.</p>
      </div>

      <p className={styles.nome} aria-hidden="true">
        Amene
      </p>
    </footer>
  )
}
