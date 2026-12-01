'use client'

import type { ProjetoRua } from './itens'
import s from './explorador.module.css'

type Props = {
  projeto: ProjetoRua | null
  /** onde ele fica: "12º andar" */
  numero: string
  temProximo: boolean
  onProximo: () => void
  onRua: () => void
}

/**
 * O card do projeto, junto das fotos na galeria (à direita; no celular, embaixo da foto): nome, detalhes,
 * conceito, "Voltar à rua" e "Próximo projeto" (só quando há outro andar com projeto na rua). As transições
 * (transicoes.ts) animam a entrada e a saída dele.
 */
export function Projeto({ projeto, numero, temProximo, onProximo, onRua }: Props) {
  const pj = projeto
  return (
    <aside className={s.card} data-card-projeto data-rola aria-labelledby="projeto-titulo">
      <p className={s.cardTopo}>
        <span className={s.cardNum}>{numero}</span>
        <span>{pj?.tipo}</span>
      </p>
      <h3 id="projeto-titulo" className={s.cardTitulo} tabIndex={-1} data-card-titulo>
        {pj?.nome}
      </h3>
      {pj && pj.detalhes.length > 0 && (
        <p className={s.cardDetalhes}>
          {pj.detalhes.map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </p>
      )}
      <p className={s.conceito}>{pj?.conceito}</p>
      <div className={s.acoes}>
        <button type="button" className={s.botao} data-acao="rua" onClick={onRua}>
          Voltar à rua
        </button>
        {temProximo && (
          <button type="button" className={s.botao} data-acao="proximo" onClick={onProximo}>
            Próximo projeto <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </aside>
  )
}
