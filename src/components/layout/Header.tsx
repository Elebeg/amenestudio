'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import styles from './Header.module.css'

const links = [
  { href: '/#casa', label: 'Rua' },
  { href: '/#principios', label: 'Princípios' },
  { href: '/#processo', label: 'Processo' },
  { href: '/#ambientes', label: 'Ambientes' },
  { href: '/#estudio', label: 'Estúdio' },
]
const contato = { href: '/#contato', label: 'Contato' }

/**
 * Depois de um link do menu do celular: o foco vai para a seção da âncora (tabindex -1, sem rolar: a rolagem é da
 * âncora), para o teclado seguir dali e não do topo. Seção que não está nesta página (link para a home a partir de
 * outra rota): o foco fica no botão "Menu", não cai no body com o painel escondido.
 */
function focaSecao(href: string, reserva: HTMLElement | null) {
  const u = new URL(href, location.href)
  const alvo = u.pathname === location.pathname && u.hash ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null
  if (!alvo) {
    reserva?.focus()
    return
  }
  if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1')
  // depois do clique (e de quem o repassa, como o explorador da rua aberto): o foco não disputa com eles
  requestAnimationFrame(() => alvo.focus({ preventScroll: true }))
}

/**
 * Cabeçalho no padrão do Arbo: duas pílulas fixas (a marca à esquerda, a navegação e o contato à direita), em
 * vidro escuro sobre a rua (html[data-sobre-rua], posto pelo motor da rua) e em vidro claro sobre a página (e sobre
 * o arco do semicírculo quando ele passa por trás do topo: html[data-sobre-arco], posto pela cena 1).
 * Abaixo de 1020 px os links das seções vão para um painel aberto pela pílula "Menu" (foco preso nele, Esc fecha).
 */
export function Header() {
  const [menu, setMenu] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!menu) return
    const p = painel.current
    p?.querySelector<HTMLElement>('a')?.focus()
    const fecha = (volta: boolean) => {
      setMenu(false)
      if (volta) botao.current?.focus()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        fecha(true)
      } else if (e.key === 'Tab' && p) {
        // foco preso: o botão "Menu" e os links do painel
        const alvos = [botao.current, ...Array.from(p.querySelectorAll<HTMLElement>('a'))].filter(
          (el): el is HTMLElement => !!el,
        )
        const i = alvos.indexOf(document.activeElement as HTMLElement)
        const prox = e.shiftKey ? (i <= 0 ? alvos.length - 1 : i - 1) : i === alvos.length - 1 ? 0 : i + 1
        e.preventDefault()
        alvos[prox].focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!p?.contains(t) && !botao.current?.contains(t)) fecha(false)
    }
    // a tela cresceu além do ponto do menu: o painel some
    const mq = matchMedia('(min-width: 1021px)')
    const onMq = () => mq.matches && fecha(false)
    addEventListener('keydown', onKey)
    addEventListener('pointerdown', onDown)
    mq.addEventListener('change', onMq)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('pointerdown', onDown)
      mq.removeEventListener('change', onMq)
    }
  }, [menu])

  return (
    <header className={styles.header} data-site-header>
      <div className={`${styles.pilula} ${styles.marca}`}>
        {/* data-logo-topo: onde o logo da abertura pousa (fica com opacity 0 até o pouso, html[data-intro]) */}
        <Link href="/" className={styles.logo} aria-label="Amene, página inicial" data-logo-topo>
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
          <li className={styles.menuItem}>
            <button
              ref={botao}
              type="button"
              className={styles.menu}
              aria-expanded={menu}
              aria-controls={id}
              onClick={() => setMenu((v) => !v)}
            >
              {menu ? 'Fechar' : 'Menu'}
            </button>
          </li>
          <li>
            <a href={contato.href} className={styles.cta}>
              {contato.label}
            </a>
          </li>
        </ul>
        <div ref={painel} id={id} className={styles.painel} hidden={!menu}>
          <ul>
            {[...links, contato].map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => {
                  setMenu(false)
                  focaSecao(l.href, botao.current)
                }}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </header>
  )
}
