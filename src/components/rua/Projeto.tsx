'use client'

import dynamic from 'next/dynamic'
import { useMemo, useRef, type RefObject } from 'react'
import type { RoomId } from '@/content/projetos'
import type { PoseApi } from '@/three/camera/PoseRig'
import type { Pose } from '@/three/camera/cameraMath'
import { APARTMENT } from '@/three/apartment/layout'
import type { ItemRua } from './itens'
import type { CorteFixo } from './transicoes'
import { ALTURA_PONTO, FUNDO_MAQUETE, FUNDO_MAQUETE_FINAL } from './maquete'
import { SceneBoundary } from '@/components/house/SceneBoundary'
import s from './explorador.module.css'

// o three (R3F, pós-processamento) só chega aqui, quando se entra num projeto
const MaqueteScene = dynamic(() => import('@/three/camera/MaqueteScene'), { ssr: false })

const pad = (n: number) => String(n).padStart(2, '0')

/** "Quarto com espelho orgânico" → "Espelho orgânico" (rótulo curto do ponto na maquete) */
function curto(nome: string): string {
  if (nome.length <= 16) return nome
  const c = nome.replace(/^(quarto|suíte)\s+(com|de)\s+/i, '')
  return c.charAt(0).toUpperCase() + c.slice(1)
}

type Props = {
  item: ItemRua | null
  numero: string
  temProximo: boolean
  ativo: boolean
  corte: CorteFixo
  /** monta a cena 3D */
  com3d: boolean
  quality: 'high' | 'low'
  inicial: Pose | null
  apiRef: RefObject<PoseApi | null>
  camadaRef: RefObject<HTMLDivElement | null>
  onPronta: () => void
  onFalha: () => void
  onFotos: (c?: RoomId) => void
  onProximo: () => void
  onRua: () => void
}

/**
 * Estado `projeto`: a maquete cortada (3D, ou a imagem fixa do corte como reserva) à esquerda e o card do
 * projeto à direita (no celular, a maquete em cima e o card embaixo). As transições (transicoes.ts) animam
 * esta camada; aqui fica só a marcação.
 */
export function Projeto({ item, numero, temProximo, ativo, corte, com3d, quality, inicial, apiRef, camadaRef, onPronta, onFalha, onFotos, onProximo, onRua }: Props) {
  const pontos3d = useRef<HTMLDivElement>(null)
  const pj = item?.projeto ?? null
  const labels = useMemo(
    () =>
      (pj?.comodos ?? []).flatMap((c, i) => {
        const r = APARTMENT.rooms.find((a) => a.id === c.id)
        if (!r) return []
        const at = [(r.rect.x0 + r.rect.x1) / 2, ALTURA_PONTO, (r.rect.z0 + r.rect.z1) / 2] as const
        return [{ id: c.id, num: pad(i + 1), label: curto(c.nome), at }]
      }),
    [pj],
  )
  const temFotos = (id: RoomId) => !!pj?.comodos.some((c) => c.id === id)

  return (
    <div
      ref={camadaRef}
      className={s.projeto}
      data-projeto
      data-modo="imagem"
      inert={!ativo}
    >
      <div className={s.maquete3d} data-maquete3d>
        {com3d && inicial && (
          <SceneBoundary onError={onFalha}>
            <MaqueteScene
              inicial={inicial}
              apiRef={apiRef}
              labels={labels}
              labelLayer={pontos3d}
              quality={quality}
              lighting="noite"
              fundo={quality === 'high' ? FUNDO_MAQUETE : FUNDO_MAQUETE_FINAL}
              onPick={(id) => temFotos(id) && onFotos(id)}
              onReady={onPronta}
              onContextLost={onFalha}
            />
          </SceneBoundary>
        )}
      </div>

      {/* a reserva: a imagem fixa do corte (o mesmo modelo, a mesma pose), inclinada em CSS 3D na entrada */}
      <div className={s.corteVista} data-corte-vista>
        <div className={s.corteZoom} data-corte-zoom>
          <div className={s.corteCena} data-corte-cena style={{ width: corte.largura, height: corte.altura }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- bloco do tamanho lógico do corte, alinhado pixel a pixel aos pontos */}
            <img
              className={s.corte}
              src="/rua/maquete-corte-1200.webp"
              srcSet="/rua/maquete-corte-1200.webp 1200w, /rua/maquete-corte-2400.webp 2400w"
              sizes="(max-width: 760px) 100vw, 70vw"
              width={corte.largura}
              height={corte.altura}
              alt={`Maquete cortada do ${pj?.nome ?? 'projeto'}, sem teto, com os móveis`}
              // a reserva tem de estar pronta quando a entrada precisar dela, sem disputar com a rua
              loading="eager"
              fetchPriority="low"
              draggable={false}
            />
            <div className={s.pontosFixos} data-pontos-fixos>
              {(pj?.comodos ?? []).map((c, i) => {
                const pt = corte.pontos[c.id]
                if (!pt) return null
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={s.ponto}
                    style={{ left: pt[0] * corte.largura, top: pt[1] * corte.altura }}
                    aria-label={`Ver fotos: ${c.nome}`}
                    onClick={() => onFotos(c.id)}
                  >
                    <span className={s.pontoAlvo} aria-hidden="true">
                      <i />
                    </span>
                    <span className={s.pontoRotulo} aria-hidden="true">
                      {pad(i + 1)} {curto(c.nome)}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* pontos da maquete 3D: botões comuns; o canvas só escreve a posição projetada (RoomLabels) */}
      <div ref={pontos3d} className={s.pontos3d} data-pontos3d>
        {com3d &&
          labels.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`${s.ponto} ${s.ponto3d}`}
              data-room-label={l.id}
              aria-label={`Ver fotos: ${pj?.comodos.find((c) => c.id === l.id)?.nome ?? l.label}`}
              onClick={() => onFotos(l.id)}
            >
              <span className={s.pontoAlvo} aria-hidden="true">
                <i />
              </span>
              <span className={s.pontoRotulo} aria-hidden="true">
                {l.num} {l.label}
              </span>
            </button>
          ))}
      </div>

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
        <ol className={s.comodos} aria-label="Cômodos">
          {(pj?.comodos ?? []).map((c, i) => (
            <li key={c.id}>
              <button type="button" data-comodo={c.id} onClick={() => onFotos(c.id)}>
                <span className={s.comodoNum}>{pad(i + 1)}</span>
                {c.nome}
                <span className={s.comodoSeta} aria-hidden="true">
                  →
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className={s.acoes}>
          <button type="button" className={`${s.botao} ${s.botaoCheio}`} data-acao="fotos" onClick={() => onFotos()}>
            Ver fotos
          </button>
          <div className={s.acoesLinha}>
            <button type="button" className={s.botao} data-acao="rua" onClick={onRua}>
              Voltar à rua
            </button>
            {temProximo && (
              <button type="button" className={s.botao} data-acao="proximo" onClick={onProximo}>
                Próximo projeto <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
