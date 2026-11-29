import { LeadForm } from '@/components/lead/LeadForm'
import s from './home.module.css'

/** 06 · Contato: texto à esquerda e o formulário (que continua no WhatsApp) à direita, como o Arbo. */
export function Contato() {
  return (
    <section id="contato" className={s.contato} aria-labelledby="contato-titulo">
      <div className={s.contatoTexto} data-revela="y:24">
        <p className={s.selo}>Contato</p>
        <h2 id="contato-titulo" className={s.contatoH2}>
          Vamos conversar sobre <em>a sua casa.</em>
        </h2>
        <p className={s.lede}>Conte um pouco do projeto. A conversa continua no WhatsApp, com a mensagem já escrita.</p>
      </div>
      <div className={s.contatoForm} data-revela="y:24,atraso:0.1">
        <LeadForm />
      </div>
    </section>
  )
}
