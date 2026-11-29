# Vizinhança Amene — explorador de projetos · Design

Data: 2026-11-28 · Status: aprovado pelo cliente (2026-11-28)
Substitui, na primeira dobra e na abertura, o conceito "um dia na casa" do design de 2026-11-16. O resto daquele documento (SEO, contato via WhatsApp, página do projeto, desempenho) continua valendo.

## 1. Intenção
O cliente encontrou o protótipo **Arbo** (`prototipos/arbo/`), uma landing de lançamento imobiliário em que **o prédio é a interface**: a fachada noturna, cada andar acende no hover, o clique aproxima até o andar virar a maquete 3D cortada, e da maquete a câmera mergulha em cada cômodo até a foto. Ele quer o site da Amene "exatamente dessa maneira", com uma troca: **não um prédio de apartamentos, e sim uma vizinhança** — cada construção da rua é **um projeto** do escritório, e ir ao próximo projeto é **andar pela rua até a próxima casa**.

**Por quê:** mostrar o portfólio como um lugar que se percorre, no nível de acabamento de site premiado, e levar o visitante ao contato.

## 2. Objetivos, não-objetivos, anti-objetivos
**Objetivos**
- Primeira dobra = uma **rua arborizada na hora azul**, fotorrealista, percorrida construção a construção.
- Cada construção mostra seu projeto (card) e abre a maquete → cômodos → fotos reais, com a mecânica e o acabamento do Arbo ("nada corta": cada passo dissolve no seguinte no mesmo lugar da tela).
- Hoje: **1 projeto completo** (Apartamento Pedra) e **4 lugares prontos** para os próximos, com card "Em breve".
- Adicionar um projeto depois = dados + imagens, sem código novo.

**Não-objetivos (agora)**
- Os 4 outros projetos com conteúdo real; maquete 3D dos outros projetos; CMS.
- Vídeo renderizado da sala (plano de 2026-11-24) e estilo ilustrado (plano de 2026-11-23): **pausados** — a nova direção é fotográfica.

**Anti-objetivos**
- Rua com cara de render de jogo ou com construções incoerentes entre si (luz, céu, calçada, árvores diferentes de uma imagem para outra).
- Prometer projetos que não existem como se fossem reais: os lugares vazios são claramente "Em breve".
- Emoji em qualquer lugar.

## 3. Restrições
- Site atual em **Next.js 16.4 / R3F / GSAP / Lenis na Vercel** — o explorador do Arbo (Vite, JS puro) é **adaptado** para dentro dele (o próprio guia do Arbo recomenda isso para sites em framework). Mantém-se: SEO, `/projetos/[slug]`, formulário → WhatsApp, quality tiers, testes.
- As imagens da rua são **geradas pelo cliente** num gerador (ChatGPT/Gemini), uma por vez, com o texto pronto que fornecemos (método do `arquivos/ia/LEIA.md` do Arbo). Nós processamos (corte, versão acesa em código, mapas de hover).
- Nada instalado no C:. Sem emoji.

## 4. Abordagens
| | Escolha | Por quê |
|---|---|---|
| **A. Rua gerada por IA, foto a foto, montada no site** | ✅ escolhida | Fotorrealista em pouco tempo; método testado do Arbo. Risco: coerência entre imagens — mitigado gerando primeiro a vista geral e derivando cada fachada dela. |
| B. Rua modelada e renderizada no Blender | descartada | Coerência perfeita, mas horas de render e árvores/fachadas por script tendem a "maquete". |
| C. Arbo (Vite) no lugar do site atual | descartada | Perde SEO, página do projeto, WhatsApp e testes já prontos. |

## 5. Experiência

### 00 · Abertura
- Tela escura com "Amene" e uma linha que corre enquanto a rua carrega (o carregador do Arbo).
- **Decisão do construtor (revisável):** mantém-se a assinatura aprovada antes — as letras A·M·E·N·E caem e se juntam no logo, o clarão revela a rua. Sem a cena 3D do amanhecer (fica a fotografia da rua).
- Botão "Pular", versão curta na mesma sessão, reduced motion = fade (regras atuais).

### 01 · A rua (explorador)
Três estados no mesmo palco, como no Arbo (`rua` → `projeto` → `galeria`), cada transição com tempo fixo e a página travada durante ela.

**Rua**
- Abre na **vista geral** da rua (as 5 construções lado a lado), com título à esquerda (ex.: "Uma rua, *um projeto* em cada casa." — texto provisório) e "Role para caminhar" no pé.
- **Caminhar:** rolar (seção presa), setas do teclado ou os botões "‹ ›" levam a câmera, com *snap*, de construção em construção. Cada construção ocupa a tela de frente (a imagem frontal dela) com profundidade lateral (as vizinhas deslizam a velocidades diferentes) e dissolve de uma frente para a outra; nada corta.
- **Hover/toque na construção em foco:** as janelas acendem (versão acesa gerada em código, recortada pela máscara da construção), contorno fino, e o card de vidro ligado por um fio: tipo ("Apartamento"), nome, cidade, metragem, ano, e "Entrar no projeto". Construções "Em breve": luzes mais baixas, card "Em breve" sem clique. No celular: 1º toque mostra o card, 2º entra.
- Uma régua discreta com os nomes/números das construções (como os números dos andares do Arbo) mostra onde se está na rua.

**Projeto** (hoje só o Apartamento Pedra)
- Clique: zoom pintado em canvas até a janela/laje do apartamento na fachada do prédio (o Pedra é um apartamento num prédio residencial da rua), a fachada desfoca e **dissolve na maquete cortada e mobiliada** (o nosso modelo 3D, com a planta natural de 7 cômodos, material realista), que sobe até a vista do corte. Card do projeto à direita: nome, local, metragem, ano, texto, lista dos cômodos, "Ver fotos", "Próximo projeto →", "Voltar à rua".
- "Próximo projeto": a maquete dissolve de volta na fachada, a câmera **anda pela rua** até a próxima construção e, se ela tiver projeto, entra; se for "Em breve", para em frente a ela.

**Galeria**
- Da maquete, a câmera mergulha no cômodo e dissolve na **foto real** (as 30 fotos do projeto); legenda em serifa, abas dos cômodos, "← Voltar à maquete". Como as fotos são reais, o fim do mergulho aproxima o enquadramento da foto e o dissolve esconde a diferença (decisão do construtor).

**Reservas:** sem WebGL / reduced motion / modelo carregando → a maquete é a imagem fixa do corte inclinada em CSS 3D; tier `none`/celular fraco usa isso direto.

### 02 · A página (abaixo da rua)
Mantêm-se as seções atuais — manifesto, projetos, processo, estúdio, contato, rodapé — **restilizadas no padrão calmo do Arbo** (blocos claros, entrada única por bloco com fade curto). A seção "Projetos" vira a lista dos projetos da rua (o mesmo dado), com "Ver na rua" que sobe e abre o explorador naquela construção.

### Construções da rua (proposta, revisável)
| # | construção | projeto | estado |
|---|---|---|---|
| 1 | Prédio residencial de médio porte, fachada clara com varandas e madeira | Apartamento Pedra | completo |
| 2 | Casa térrea contemporânea, telhado plano, madeira e pedra | — | Em breve |
| 3 | Sobrado com jardim frontal | — | Em breve |
| 4 | Pequeno edifício comercial / estúdio no térreo | — | Em breve |
| 5 | Casa com varanda ampla e pergolado | — | Em breve |

## 6. Identidade visual
- **Decisão do construtor (revisável):** adotar a linguagem do Arbo — explorador escuro (noite azul), página clara, botões em pílula, cards de vidro — com a **paleta Amene** (off-white, freijó, pedra, terracota, sálvia, tinta) no lugar das cores da Arbo, e a **tipografia do Arbo** (Instrument Serif + Inter) no lugar de Cormorant + Jost, porque o cliente pediu o site "exatamente dessa maneira".
- A paleta "dia" guiada pela rolagem deixa de existir na primeira dobra (a rua é noite); na página clara fica neutra.

## 7. Dados
- `src/content/projetos/` continua a fonte: cada projeto ganha `rua: { ordem, construcao, imagem, mascara, janela }`. Construções sem projeto: entradas `{ status: 'em-breve', construcao }`.
- Imagens da rua em `public/rua/` (vista geral, frente de cada construção, versão acesa, máscara/IDs), processadas por scripts portados do Arbo (`prepara`, `marcador`).

## 8. Imagens a gerar (pelo cliente, na ordem)
1. **Vista geral da rua** (16:9 ou 21:9), hora azul, as 5 construções da tabela, com o terço esquerdo livre para o título.
2. **Frente de cada construção** (16:9), derivada da vista geral (mesma rua, céu, luz, árvores).
3. Opcional depois: fachada de perto do prédio do Pedra para a seção "Projetos".
As fotos dos cômodos são as 30 fotos reais; a maquete é o nosso modelo 3D (sem gerar).

## 9. SEO e desempenho
Como no design anterior (§8). A rua é imagem (LCP = vista geral otimizada, com `preload`); o 3D só carrega ao entrar num projeto.

## 10. Decisões fechadas após a revisão do construtor (decisões do construtor, revisáveis)
1. **Maquete:** é o modelo 3D procedural que já existe no repositório (`src/three/apartment/`, planta natural de 7 cômodos, enquadramentos por cômodo derivados da planta em `src/three/camera/cameraMath.ts`), renderizado ao vivo no R3F com material realista. Não há `.glb` assado nesta fase; o assado no Blender fica como melhoria futura.
2. **Fotos reais x câmera:** o mergulho termina no enquadramento do cômodo e um dissolve leva à foto; uma pequena diferença de ângulo é aceita. O mapa cômodo → fotos é o de `src/content/projetos/apartamento-pedra/projeto.ts` (7 cômodos, 30 fotos).
3. **Zoom no Pedra:** o cliente gera **uma imagem a mais**: a varanda/janela do apartamento de perto, derivada da frente do prédio. O zoom vai da frente até essa região e dissolve na imagem de perto, que dissolve na maquete. Sem essa imagem, o zoom é suave sobre a frente (reserva do Arbo).
4. **Máscaras e janelas acesas:** feitas por nós, não pelo cliente: contornos de cada construção marcados a partir das imagens (com sobreposição de conferência), versão acesa gerada em código e recortada pela máscara. O cliente só confere visualmente.
5. **Como se anda pela rua:** a **vista geral** (que contém as 5 construções) é o palco do passeio: a câmera faz pan e zoom sobre ela até cada construção e dissolve na **frente** daquela construção (nítida). "Próximo projeto" = dissolve da frente de volta para o recorte da vista geral, pan até a próxima, dissolve na frente dela. As vizinhas na vista geral dão a profundidade.
6. **Ordem de trabalho:** o código é construído com imagens provisórias (renders da nossa maquete e placeholders neutros marcados) enquanto o cliente gera as imagens; a publicação exige a vista geral, a frente do prédio do Pedra e a imagem de perto.
7. **O que sai da primeira dobra atual:** a seção `#casa` com a maquete solta (a maquete passa a viver dentro do explorador), a cena 3D do amanhecer (`DawnCanvas`) e a paleta "dia" guiada pela rolagem. Ficam: abertura com letras, níveis de qualidade, fallback, `/projetos/[slug]` sem mudança, testes (atualizados para o novo fluxo). A seção "Projetos" vira lista com "Ver na rua".
8. **Celular:** a rua funciona igual (imagens responsivas, passeio por toque/deslize); a maquete 3D segue os níveis de qualidade (celular fraco = imagem fixa do corte). Metas: LCP < 2,5 s com a vista geral em AVIF ≤ ~250 KB; frentes e imagens acesas carregadas sob demanda.

## 11. Deixado ao construtor
Coreografia exata (tempos, curvas do Arbo), o *snap* do passeio, o texto provisório dos títulos, os detalhes da régua.
