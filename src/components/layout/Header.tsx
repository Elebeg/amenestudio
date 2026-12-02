'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useLenis } from '@/components/providers/SmoothScroll'
import styles from './Header.module.css'

const links = [
  { href: '/#casa', label: 'Rua' },
  { href: '/#principios', label: 'Princípios' },
  { href: '/#processo', label: 'Processo' },
  { href: '/#ambientes', label: 'Ambientes' },
  { href: '/#estudio', label: 'Estúdio' },
  { href: '/#contato', label: 'Contato' },
]
const ids = links.map((l) => l.href.slice(2))

/**
 * Depois de um link do menu do celular. Seção desta página: a âncora rola até ela e leva o foco junto (rolaAte, ao
 * chegar: tabindex -1, sem rolar), para o teclado seguir dali e não do topo. Seção que não está nesta página (link
 * para a home a partir de outra rota): o foco fica no botão "Menu", não cai no body com a tela cheia escondida.
 */
function focaSecao(href: string, reserva: HTMLElement | null) {
  const u = new URL(href, location.href)
  const alvo =
    u.pathname === location.pathname && u.hash ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null
  if (!alvo) reserva?.focus()
}

/**
 * A seção da página que está na tela: a que cruza a linha a 45% da altura da janela (uma faixa de 1% em volta dela,
 * pelo IntersectionObserver). Fora da home, ou numa seção sem link (o manifesto, as perguntas), nenhuma. Só na home:
 * o #contato é do rodapé, que existe em toda rota, mas o link aponta para o da home.
 */
function useSecaoAtual(pathname: string): string | null {
  // a seção vale para a rota em que foi vista: em outra rota (o observador já desligado), nenhuma
  const [atual, setAtual] = useState<{ rota: string; id: string | null }>({
    rota: '',
    id: null,
  })
  useEffect(() => {
    if (pathname !== '/') return
    const els = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el)
    if (!els.length) return
    const dentro = new Set<string>()
    const io = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) dentro.add(e.target.id)
          else dentro.delete(e.target.id)
        }
        // as seções não se sobrepõem; se duas tocarem a faixa no mesmo quadro, vale a de baixo (a que está chegando)
        const id = ids.filter((id) => dentro.has(id)).at(-1) ?? null
        setAtual((a) => (a.rota === pathname && a.id === id ? a : { rota: pathname, id }))
      },
      { rootMargin: '-45% 0px -54% 0px' },
    )
    for (const el of els) io.observe(el)
    return () => io.disconnect()
  }, [pathname])
  return pathname === '/' && atual.rota === pathname ? atual.id : null
}

/**
 * A barra do topo: uma faixa única de ponta a ponta, sem caixa e sem vidro. À esquerda o logotipo e o subtítulo;
 * à direita os links em texto, com a seção atual sublinhada pelo fio (aria-current).
 * Sobre a rua (html[data-sobre-rua], posto pelo motor da rua) o texto é claro e o fundo transparente; sobre a página
 * (e sobre o arco do semicírculo quando ele passa por trás do topo: html[data-sobre-arco], posto pela cena 1) o texto
 * é tinta sobre o papel, com um fio de 1 px embaixo quando a página rolou.
 * Abaixo de 1020 px os links vão para uma tela cheia sobre o papel (um diálogo modal com o botão "Fechar"), aberta
 * por "Menu" e fechada por "Fechar" ou Esc (foco preso nela, devolvido ao botão ao fechar; as teclas não chegam à rua
 * nem ao explorador enquanto ela está aberta).
 */
export function Header() {
  const pathname = usePathname()
  // o menu fica aberto na rota em que foi aberto: trocar de rota (o logotipo, o voltar do navegador) o fecha
  const [menuEm, setMenuEm] = useState<string | null>(null)
  const menu = menuEm === pathname
  const [rolou, setRolou] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  // o menu travou a página? e o Lenis já estava parado por outro dono (a rua num passo, o explorador) quando ele abriu?
  const travou = useRef(false)
  const jaParado = useRef(false)
  const id = useId()
  const atual = useSecaoAtual(pathname)
  const lenis = useLenis()

  // a página parada por baixo da tela cheia; solta já no clique que fecha (antes de a âncora pedir a rolagem). Só
  // solta o que ela mesma parou: se o Lenis já estava parado quando o menu abriu, ou se a rua segura a página
  // (html.travado), quem parou é quem solta.
  const trava = useCallback(
    (sim: boolean) => {
      if (sim === travou.current) return
      travou.current = sim
      const html = document.documentElement
      html.toggleAttribute('data-menu-aberto', sim)
      if (!lenis) return
      if (sim) {
        jaParado.current = lenis.isStopped
        lenis.stop()
      } else if (!jaParado.current && !html.classList.contains('travado')) lenis.start()
    },
    [lenis],
  )
  const fecha = useCallback(
    (volta: boolean) => {
      trava(false)
      setMenuEm(null)
      if (volta) botao.current?.focus()
    },
    [trava],
  )

  useEffect(() => {
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setRolou(scrollY > 4))
    }
    onScroll()
    addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('scroll', onScroll)
    }
  }, [])

  // o menu deixou de valer (outra rota) ou o Header saiu: a página não fica travada
  useEffect(() => {
    if (!menu) trava(false)
  }, [menu, trava])
  useEffect(() => () => trava(false), [trava])

  useEffect(() => {
    if (!menu) return
    const p = painel.current
    p?.querySelector<HTMLElement>('a')?.focus()
    // em captura na janela, antes da rua e do explorador (que escutam em borbulha): com o menu aberto, nenhuma tecla
    // chega a eles (o Esc fecharia o explorador por trás, as setas andariam a rua)
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        fecha(true)
      } else if (e.key === 'Tab' && p) {
        // foco preso: o botão "Fechar" e os links da tela cheia
        const alvos = [botao.current, ...Array.from(p.querySelectorAll<HTMLElement>('a'))].filter(
          (el): el is HTMLElement => !!el,
        )
        const i = alvos.indexOf(document.activeElement as HTMLElement)
        const prox = e.shiftKey ? (i <= 0 ? alvos.length - 1 : i - 1) : i === alvos.length - 1 ? 0 : i + 1
        e.preventDefault()
        alvos[prox].focus()
      }
    }
    // a tela cresceu além do ponto do menu: a tela cheia some
    const mq = matchMedia('(min-width: 1021px)')
    const onMq = () => mq.matches && fecha(false)
    addEventListener('keydown', onKey, { capture: true })
    mq.addEventListener('change', onMq)
    return () => {
      removeEventListener('keydown', onKey, { capture: true })
      mq.removeEventListener('change', onMq)
    }
  }, [menu, fecha])

  return (
    <header className={styles.header} data-site-header data-rolou={rolou || undefined} data-menu={menu || undefined}>
      <div className={styles.marca}>
        {/* data-logo-topo: onde o logo da abertura pousa (fica com opacity 0 até o pouso, html[data-intro]) */}
        <Link
          href="/"
          className={styles.logo}
          aria-label="Amene, página inicial"
          data-logo-topo
          onClick={() => menu && fecha(false)}
        >
          AMENE
        </Link>
        <span className={styles.local}>Arquitetura e interiores</span>
      </div>
      <nav className={styles.nav} aria-label="Principal">
        <ul className={styles.links}>
          {links.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className={`link-fio ${styles.link}`}
                aria-current={atual === l.href.slice(2) ? 'true' : undefined}
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        {/* aberto, o botão e a tela cheia são um diálogo modal: o leitor de tela fica nele, com o "Fechar" junto */}
        <div
          className={styles.menuCaixa}
          role={menu ? 'dialog' : undefined}
          aria-modal={menu || undefined}
          aria-label={menu ? 'Menu' : undefined}
        >
          <button
            ref={botao}
            type="button"
            className={`botao-fio ${styles.menu}`}
            aria-expanded={menu}
            aria-controls={id}
            onClick={() => {
              if (menu) fecha(false)
              else {
                trava(true)
                setMenuEm(pathname)
              }
            }}
          >
            {menu ? 'Fechar' : 'Menu'}
          </button>
          {/* data-lenis-prevent: com o Lenis parado, ele barraria a roda e o toque; assim a tela cheia rola (celular deitado) */}
          <div ref={painel} id={id} className={styles.painel} hidden={!menu} data-lenis-prevent>
            <ul>
              {links.map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    className={`link-fio ${styles.linkGrande}`}
                    aria-current={atual === l.href.slice(2) ? 'true' : undefined}
                    onClick={() => {
                      fecha(false)
                      focaSecao(l.href, botao.current)
                    }}
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className={styles.rodapePainel}>Arquitetura e interiores</p>
          </div>
        </div>
      </nav>
    </header>
  )
}
