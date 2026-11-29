import { site } from '@/config/site'
import s from './home.module.css'

const pad = (n: number) => String(n).padStart(2, '0')

/** 04 · Processo: as etapas em números, como a ficha do Arbo. */
export function Processo() {
  const { intro, etapas } = site.processo
  return (
    <section id="processo" className={s.processo} aria-labelledby="processo-titulo">
      <div className={s.cabeca} data-revela="y:24">
        <p className={s.selo}>Processo</p>
        <h2 id="processo-titulo" className={s.h2}>
          Do briefing <em>à obra</em>
        </h2>
        <p className={s.lede}>{intro}</p>
      </div>
      <ol className={s.etapas}>
        {etapas.map((e, i) => (
          <li key={e.titulo} className={s.etapa} data-revela={`y:24,atraso:${(i * 0.08).toFixed(2)}`}>
            <span className={s.etapaNum} aria-hidden="true">
              {pad(i + 1)}
            </span>
            <h3 className={s.etapaTitulo}>{e.titulo}</h3>
            <p>{e.descricao}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
