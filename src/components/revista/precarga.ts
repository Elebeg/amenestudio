// Pré-carregamento em segundo plano: enquanto a pessoa está na rua, as fotos da página de baixo são baixadas e
// decodificadas uma a uma no tempo livre do navegador, na ordem dada. Assim a rolagem pelas cenas não paga download
// nem decodificação no meio do movimento. Quem chama escolhe a URL na largura certa para a tela.

type Agenda = { pede: (f: () => void) => number; cancela: (id: number) => void }

function agenda(): Agenda {
  const g = globalThis as typeof globalThis & {
    requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (typeof g.requestIdleCallback === 'function' && typeof g.cancelIdleCallback === 'function') {
    const pedir = g.requestIdleCallback
    const cancelar = g.cancelIdleCallback
    return { pede: (f) => pedir(f, { timeout: 2000 }), cancela: (id) => cancelar(id) }
  }
  return {
    pede: (f) => setTimeout(f, 60) as unknown as number,
    cancela: (id) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>),
  }
}

const economiaDeDados = () => {
  const n = (globalThis as { navigator?: { connection?: { saveData?: boolean } } }).navigator
  return Boolean(n?.connection?.saveData)
}

/** decode() onde existe; senão, espera o load/error (navegadores antigos) */
function decodifica(img: HTMLImageElement): Promise<void> {
  if (typeof img.decode === 'function') return img.decode()
  return new Promise((ok) => {
    img.onload = img.onerror = () => ok()
  })
}

/**
/** quanto a fila espera depois da carga da página, se a pessoa não mexer em nada antes */
const ESPERA_INICIO = 4000 // ms
const GESTOS = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'] as const
let liberada: Promise<void> | null = null

/**
 * A fila só começa depois da carga da página (o evento load: a capa da rua e o que a primeira tela pede já
 * chegaram) e do primeiro gesto da pessoa (ou de ESPERA_INICIO sem nenhum): as fotos de baixo nunca entram na carga
 * inicial nem disputam banda com a rua. Uma vez liberada, fica liberada para todos.
 */
function liberacao(doc: Document): Promise<void> {
  liberada ??= new Promise<void>((ok) => {
    const depoisDaCarga = () => {
      let feito = false
      const vai = () => {
        if (feito) return
        feito = true
        clearTimeout(limite)
        for (const g of GESTOS) removeEventListener(g, vai, true)
        ok()
      }
      const limite = setTimeout(vai, ESPERA_INICIO)
      for (const g of GESTOS) addEventListener(g, vai, { capture: true, passive: true })
    }
    if (doc.readyState === 'complete') depoisDaCarga()
    else addEventListener('load', depoisDaCarga, { once: true })
  })
  return liberada
}

/**
 * Baixa e decodifica `urls` uma por vez, cada uma num tempo livre (`requestIdleCallback`, ou `setTimeout` onde não
 * existe), depois da carga da página e do primeiro gesto (liberacao). Uma falha não para a fila. Com economia de
 * dados ligada, não faz nada. Devolve o cancelador: ele tira o pedido pendente e não começa a próxima (a que já está
 * a caminho termina sozinha).
 */
export function precarregaNoTempoLivre(urls: string[]): () => void {
  const fila = [...new Set(urls.filter(Boolean))]
  if (!fila.length || economiaDeDados() || typeof Image === 'undefined') return () => {}
  const { pede, cancela } = agenda()
  let parado = false
  let pendente: number | null = null

  const proxima = () => {
    if (parado) return
    pendente = pede(() => {
      pendente = null
      if (parado) return
      const url = fila.shift()
      if (!url) return
      const img = new Image()
      img.decoding = 'async'
      // baixa prioridade: nunca disputa banda com o que a tela pede agora
      ;(img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'low'
      img.src = url
      decodifica(img)
        .catch(() => {})
        .then(() => {
          if (fila.length) proxima()
        })
    })
  }
  const doc = (globalThis as { document?: Document }).document
  if (doc) void liberacao(doc).then(proxima)
  else proxima()

  return () => {
    parado = true
    if (pendente !== null) cancela(pendente)
    pendente = null
  }
}
