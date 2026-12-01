'use client'

import { useSyncExternalStore } from 'react'
import type { IntroPhase } from '@/lib/introMachine'

/** id da camada visual da abertura (renderizada no servidor só na home). */
export const INTRO_LAYER_ID = 'amene-intro'

/**
 * Fase da abertura compartilhada com o resto da página (a rua da #casa, botão do WhatsApp).
 * Antes de qualquer `setIntroPhase`, a fase inicial vem do DOM: se a camada da abertura veio
 * no HTML (home, primeira carga), a abertura está em curso; senão, não há abertura (`done`).
 */
let phase: IntroPhase | null = null
const listeners = new Set<() => void>()

function initialPhase(): IntroPhase {
  return document.getElementById(INTRO_LAYER_ID) ? 'black' : 'done'
}

export function getIntroPhase(): IntroPhase {
  if (phase === null) phase = initialPhase()
  return phase
}

export function setIntroPhase(next: IntroPhase) {
  if (phase === next) return
  phase = next
  listeners.forEach((l) => l())
}

/**
 * A camada da abertura já saiu do DOM (ou nunca existiu)? `done` chega antes: a saída ainda
 * dissolve por ~1 s com o canvas do amanhecer montado.
 */
let gone: boolean | null = null

function getIntroGone(): boolean {
  if (gone === null) gone = !document.getElementById(INTRO_LAYER_ID)
  return gone
}

export function setIntroGone() {
  if (gone === true) return
  gone = true
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/**
 * Estado da abertura no `<html data-intro>`, para o CSS da página (o logotipo do topo, `[data-logo-topo]`, fica
 * com opacity 0 até o pouso):
 * - `abrindo`: a abertura toca e o logo está no centro;
 * - `voando`: o logo voa até a barra do topo;
 * - `pronta`: pousou (ou não houve abertura, ou ela terminou de outro jeito).
 * Sem JavaScript o atributo nunca existe e o logotipo do topo aparece normalmente.
 *
 * Enquanto a abertura cobre a página (`abrindo` e `voando`), um só `keydown` em captura na window barra as teclas de
 * navegação (Tab, Enter, espaço, setas, PageUp/PageDown, Home/End, Escape): o Tab não leva a alvos escondidos pela
 * camada, o Enter não navega por trás dela e os atalhos da rua nunca rodam (nem devolvem a rolagem ao Lenis). O
 * ponteiro já é barrado pela própria camada. Nada de `inert` no cabeçalho, no `<main>` e no rodapé: trocá-lo custa um
 * recálculo de estilo da página inteira, duas vezes. `pronta` chega por todos os caminhos de saída (pouso, `done` por
 * qualquer caminho, tempo-limite e desmontagem) e tira o listener.
 */
export type IntroMarca = 'abrindo' | 'voando' | 'pronta'

const TECLAS_BARRADAS = new Set([
  'Tab',
  'Enter',
  ' ',
  'Spacebar',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'Escape',
])

function barraTecla(e: KeyboardEvent) {
  if (!TECLAS_BARRADAS.has(e.key)) return
  e.preventDefault()
  e.stopImmediatePropagation()
}

let barrando = false

export function marcaIntro(v: IntroMarca) {
  const html = document.documentElement
  if (html.dataset.intro !== v) html.dataset.intro = v
  const barra = v !== 'pronta'
  if (barra === barrando) return
  barrando = barra
  if (barra) window.addEventListener('keydown', barraTecla, true)
  else window.removeEventListener('keydown', barraTecla, true)
}

/** No servidor e na hidratação: `black` (nada de 3D nem de botão flutuante antes da hora). */
export function useIntroPhase(): IntroPhase {
  return useSyncExternalStore(subscribe, getIntroPhase, () => 'black')
}

/** No servidor e na hidratação: `false` (o 3D só entra no cliente, depois da abertura). */
export function useIntroGone(): boolean {
  return useSyncExternalStore(subscribe, getIntroGone, () => false)
}
