import Link from 'next/link'
import { site } from '@/config/site'
import { LeadForm } from '@/components/lead/LeadForm'
import styles from './Footer.module.css'

// âncoras da home como <a> (como no Header): a rua cuida delas com o explorador aberto (transicoes.ts)
const RUA = [{ href: '/#casa', label: 'Caminhar pela rua' }]
const ESTUDIO = [
  { href: '/#manifesto', label: 'Manifesto' },
  { href: '/#principios', label: 'Princípios' },
  { href: '/#processo', label: 'Processo' },
  { href: '/#ambientes', label: 'Ambientes' },
  { href: '/#estudio', label: 'O estúdio' },
  { href: '/#perguntas', label: 'Perguntas' },
]

/**
 * O rodapé escuro (a noite da rua), em todas as páginas: o contato (#contato: o formulário que monta a mensagem do
 * WhatsApp e o Instagram), as colunas de links, a nota legal, "Voltar ao topo" e o nome "Amene" de ponta a ponta,
 * cortado pelo fim. Na home, ele sobe por baixo do convite (cena 7, ContatoFecho), que se recolhe numa moldura; os
 * textos marcados com `data-r` entram por tempo lá (aqui, fora da home, ficam como vieram do servidor).
 */
export function Footer() {
  const { address, instagram, cnpj, cau, estudio } = site
  return (
    <footer className={styles.rodape} data-rodape>
      <div className={styles.corpo} data-rodape-corpo>
        <section id="contato" className={styles.contato} aria-labelledby="contato-titulo">
          <div className={styles.chamada}>
            <p className={styles.selo} data-r="bloco">
              Contato
            </p>
            <h2 id="contato-titulo" className={styles.titulo} data-r="h">
              Conte um pouco da sua casa
            </h2>
            <p className={styles.lede} data-r="p">
              A conversa continua no WhatsApp, com a mensagem já escrita. Respondemos sem pressa, mas sempre.
            </p>
            {/* endereço provisório ("A definir", CEP 00000-000) não vai para a página */}
            {!address.placeholder && (
              <address className={styles.endereco}>
                {address.street}
                <br />
                {address.city} - {address.state}, {address.postalCode}
              </address>
            )}
          </div>
          <div className={styles.form} data-r="bloco">
            <LeadForm tom="escuro" />
          </div>
        </section>

        <nav className={styles.colunas} aria-label="Rodapé">
          <div>
            <p className={styles.selo}>A rua</p>
            {RUA.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label}
              </a>
            ))}
            <Link href="/projetos/apartamento-brava">Apartamento Brava</Link>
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
            <a href={instagram.url} target="_blank" rel="noopener noreferrer">
              Instagram @{instagram.handle}
            </a>
            <Link href="/privacidade">Privacidade</Link>
          </div>
        </nav>

        <div className={styles.pe}>
          <div className={styles.legal}>
            <p>
              Amene · Arquitetura e interiores em {estudio.cidade}
              {cnpj && <> · CNPJ {cnpj}</>}
              {cau && <> · CAU {cau}</>}
            </p>
            <p>Imagens meramente ilustrativas. A rua e as construções são composições digitais; as fotos dos projetos são reais.</p>
          </div>
          {/* "top" sem elemento com esse id: o navegador volta ao começo da página */}
          <a href="#top" className={styles.topo}>
            Voltar ao topo
            <span className={styles.seta} aria-hidden="true" />
          </a>
        </div>
      </div>

      <p className={styles.nome} aria-hidden="true">
        Amene
      </p>
    </footer>
  )
}
