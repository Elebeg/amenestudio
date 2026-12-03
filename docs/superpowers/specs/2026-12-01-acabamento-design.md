# Acabamento: bug do card, projeto, tipografia, barra do topo e os "vícios de IA" · Design

Data: 2026-12-01 · Status: pedido pelo cliente, com liberdade de conceito ("pode mudar o conceito, tudo") e autorização para publicar no Vercel ao terminar. As escolhas abaixo são do construtor e são revisáveis.

## Intenção
O cliente testou a rua de prédios e aprovou a mecânica. Ele achou feio três coisas:
- a tela do projeto: fotos de formatos diferentes que não cobrem a tela;
- a letra;
- pequenos vícios que denunciam "site feito por IA".

A barra do topo em pílulas separadas, os botões com seta, o botão com gradiente, o "1 de 7" e o "Voltar ao topo" entram nesses vícios. Ele quer um acabamento de estúdio de arquitetura de verdade: calmo, editorial, sem enfeite.

## Bug (obrigatório)
**Sintoma:** depois de passar pela rua (o card do Brava aparece), rolar até a parte clara da página e voltar para cima, o card às vezes continua visível. Por exemplo, fica parado sobre a página ou volta sem a rua estar enquadrada.

**Regra:** o card só aparece com a rua parada no prédio e enchendo a tela. Ao sair da rua em qualquer direção, ou ao voltar a ela no meio do caminho, ele some com o fade. Ele volta só quando a rolagem assenta de novo no prédio.

## Tipografia (decisão do construtor)
- Sai a dupla Instrument Serif + Inter, a mais associada a sites gerados por IA.
- **Títulos:** **Newsreader** (Google Fonts, eixo óptico), em peso 300 a 400, com itálico para ênfase. É serifada editorial, de revista.
- **Texto e interface:** **Schibsted Grotesk**, em pesos 400 e 500. É uma grotesca escandinava, sóbria, com desenho próprio.
- **Rótulos pequenos** (andar, cidade, metragem): Schibsted em caixa alta com espaçamento moderado. Nada de "chips".
- Tudo via `next/font`, com subset `latin` e `display: swap`.
- Ajustar a escala nos tokens (`globals.css`) para as métricas novas, sem CLS.
- O logotipo "AMENE" continua em serifada espaçada, agora em Newsreader. O voo da abertura usa a mesma fonte do logotipo do topo.

## Barra do topo (decisão do construtor)
- **Hoje:** duas pílulas de vidro flutuantes e separadas, com "Contato" em botão claro.
- **Passa a ser uma faixa única de ponta a ponta,** sem caixa e sem vidro:
  - à esquerda, o logotipo "AMENE" e, em texto pequeno, "Arquitetura e interiores";
  - à direita, os links em texto simples (Rua, Princípios, Processo, Ambientes, Estúdio, Contato), separados por espaço;
  - o link da seção atual fica sublinhado com um fio fino.
- **Sobre a rua (noite):** texto claro e fundo transparente.
- **Sobre a página clara:** texto escuro, fundo da cor do papel e um fio de 1 px embaixo, que aparece quando a página rolou.
- **Celular:** logotipo e "Menu" em texto. O menu abre em tela cheia sobre o papel, com os links grandes em Newsreader.
- Continuam valendo:
  - o alvo do voo do logotipo (`[data-logo-topo]`);
  - a troca clara/escura;
  - alvos de toque de 44 px;
  - a rolagem suave do menu;
  - o foco na seção.

## Tela do projeto (no explorador) — conceito novo (decisão do construtor)
**O problema hoje:** uma foto por vez, "contida" na área. As fotos de formatos diferentes deixam faixas vazias, e há contador e setas.

**Conceito: um filme de fotos.**
- **Computador:**
  - a tela tem uma faixa de fotos na **mesma altura**, cerca de 84% da altura útil (decisão do construtor na revisão do C4: as fotos maiores), cada uma na sua **proporção natural**, lado a lado, com espaço de cerca de 12 px;
  - a faixa anda na horizontal: roda do mouse, arrastar, setas do teclado ou clique numa foto para centralizá-la;
  - como todas têm a mesma altura, os formatos diferentes deixam de "sobrar": o desenho é justamente o ritmo das proporções.
- **Abaixo das fotos, uma linha de texto:**
  - à esquerda, o nome do projeto em Newsreader e os dados (cidade · metragem · ano) em Schibsted pequeno;
  - no meio, o índice dos cômodos em texto (Cozinha e jantar · Living · Suíte…). Clicar num cômodo desliza a faixa até a primeira foto dele, e o cômodo atual fica sublinhado;
  - à direita, "Voltar à rua" e "Próximo projeto" (este só se houver outro) em texto com sublinhado fino, sem setas desenhadas e sem botão cheio.
- **Sem:**
  - contador "1 de 7";
  - setas circulares;
  - card de vidro sobre as fotos;
  - gradiente.
- **O texto do projeto (conceito):** um parágrafo curto que aparece no começo da faixa, como a primeira "lâmina" de texto antes das fotos.
- **Celular:** as fotos ficam empilhadas na vertical, em largura total e altura natural, roladas dentro do explorador. Em cima, o nome e os dados; o índice dos cômodos vira uma linha horizontal rolável e fixa no topo do explorador.
- **Continuam valendo:**
  - a entrada (zoom até a varanda e imagem de perto) termina dissolvendo na **primeira foto do living**, já na posição dela na faixa;
  - "Voltar à rua" faz o caminho inverso a partir da foto atual;
  - o token de geração;
  - `html.travado`;
  - pushState e popstate.
- **Desempenho:**
  - as fotos usam `next/image` com `sizes` pela altura;
  - só as próximas da tela são carregadas, e o resto entra com `loading="lazy"`;
  - só `transform` na faixa.

## Página do projeto (`/projetos/[slug]`)
A mesma linguagem: capa em sangria total, depois o texto em coluna estreita. Em seguida, os cômodos, cada um com o seu **filme de fotos** na mesma altura e proporções naturais. No celular, as fotos ficam empilhadas. Sem molduras de proporção fixa que deixam faixas vazias. O SEO (metadados, JSON-LD) não muda.

## Os vícios a remover (em todo o site)
- **Setas desenhadas em links e botões** ("Ver na rua ↑", "→"): saem. Os links ficam em texto com sublinhado fino que aparece no hover.
- **"Ver projeto completo" com gradiente:** vira link de texto simples.
- **Contadores "1 de 7", "01/07" e bolinhas de paginação:** saem da interface visível. O texto para leitor de tela fica.
- **"Voltar ao topo":** sai do rodapé.
- **Botões em pílula cheia clara** ("Contato", "Entrar no projeto", "Conversar com o estúdio"): viram texto com fio embaixo, ou um retângulo sem cantos arredondados de borda fina. O card do Brava na rua continua, mas com cantos retos, sem vidro desfocado pesado e com o botão em texto.
- **Selos e chips** com caixa alta, fundo e borda arredondada: viram rótulos de texto simples.
- O que continua: a paleta, o movimento de revista das cenas, a rua e a abertura (o voo do logotipo, agora em Newsreader).

## Não-objetivos
- Mudar a rua, a abertura ou a ordem das cenas.
- Gerar imagens novas.
- Textos provisórios: continuam marcados.

## Anti-objetivos
- Fotos cortadas para "caber".
- Faixas vazias em volta de foto.
- Qualquer gradiente decorativo.
- Ícones de seta como enfeite.
- Pílulas flutuantes.
- Emoji.
- CLS na troca de fonte.

## Como checar
- **Screenshots** em 1456×840 e 390×844: rua com o card, topo sobre a rua e sobre a página, explorador do projeto (faixa), página do projeto, rodapé, menu do celular.
- **Testes:** e2e e unitários verdes.
- **Desempenho:** Lighthouse mobile da home sem piorar além de 3 pontos.
