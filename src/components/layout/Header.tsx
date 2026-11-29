'use client'

import Link from 'next/link'
import styles from './Header.module.css'

const links = [
  { href: '/#casa', label: 'Rua' },
  { href: '/#projetos', label: 'Projetos' },
  { href: '/#processo', label: 'Processo' },
  { href: '/#estudio', label: 'Estúdio' },
]
const contato = { href: '/#contato', label: 'Contato' }

/**
 * Cabeçalho no padrão do Arbo: duas pílulas fixas (a marca à esquerda, a navegação e o contato à direita), em
 * vidro escuro sobre a rua (html[data-sobre-rua], posto pelo motor da rua) e em vidro claro sobre a página.
 */
export function Header() {
  return (
    <header className={styles.header} data-site-header>
      <div className={`${styles.pilula} ${styles.marca}`}>
        <Link href="/" className={styles.logo} aria-label="Amene, página inicial">
          AMENE
        </Link>
        <span className={styles.local}>Arquitetura e interiores</span>
      </div>
      <nav className={`${styles.pilula} ${styles.links}`} aria-label="Principal">
        <ul>
          {links.map((l) => (
            <li key={l.href} className={styles.item}>
              <a href={l.href}>{l.label}</a>
            </li>
          ))}
          <li>
            <a href={contato.href} className={styles.cta}>
              {contato.label}
            </a>
          </li>
        </ul>
      </nav>
    </header>
  )
}
