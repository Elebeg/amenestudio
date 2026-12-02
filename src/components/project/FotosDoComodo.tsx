import Image from 'next/image'
import type { Photo, Room } from '@/content/projetos'
import { ALTURA_MAX_PX, sizesDaFoto } from './fila'
import styles from './FotosDoComodo.module.css'

type Props = {
  projectName: string
  room: Room
  /** as fotos já resolvidas, na ordem do cômodo */
  fotos: Photo[]
}

/**
 * As fotos de um cômodo na página do projeto. No computador, uma fila: todas na mesma altura, cada uma na proporção
 * natural, lado a lado (a mesma regra do filme do explorador, rua/FilmeProjeto). Aqui a fila rola na horizontal
 * pela rolagem nativa, com `scroll-snap` brando, em vez de sequestrar a rolagem da página: a página continua
 * descendo com a roda, e a fila anda pelo trackpad, pelo shift + roda, pelo arrasto no toque e pelas setas do
 * teclado (ela recebe foco). No celular, as fotos empilham na largura toda, na altura natural.
 * Sem JS: é um componente do servidor, e o espaço de cada foto sai das medidas dela (CLS zero).
 */
export function FotosDoComodo({ projectName, room, fotos }: Props) {
  // uma foto só não rola: a fila vira uma foto solta, sem foco de teclado
  const rola = fotos.length > 1
  return (
    <div
      className={styles.fila}
      role={rola ? 'region' : undefined}
      aria-label={rola ? `Fotos: ${room.nome}` : undefined}
      tabIndex={rola ? 0 : undefined}
      style={{ ['--altura-max' as string]: `${ALTURA_MAX_PX}px` }}
    >
      {fotos.map((foto, n) => (
        <figure key={foto.id} className={styles.foto} style={{ aspectRatio: `${foto.width} / ${foto.height}` }}>
          <Image
            src={foto.src}
            width={foto.width}
            height={foto.height}
            // o "foto 2 de 8" fica só para o leitor de tela (spec: sem contador visível)
            alt={`${room.nome}, ${projectName}${fotos.length > 1 ? `, foto ${n + 1} de ${fotos.length}` : ''}`}
            sizes={sizesDaFoto(foto)}
            placeholder="blur"
            blurDataURL={foto.blurDataURL}
            loading="lazy"
            className={styles.img}
          />
        </figure>
      ))}
    </div>
  )
}
