# Rua de prédios, Apartamento Brava, abertura e navegação · Design

Data: 2026-11-30 · Status: proposto ao cliente; ele disse "pode começar" e mandou as imagens
Substitui partes de `2026-11-28-vizinhanca-design.md` (rua de casas, maquete 3D) e do design da abertura. A página depois da rua (`2026-11-29-pagina-solua-design.md`) continua valendo.

## Intenção
O cliente quer trocar a rua de casas por uma **rua de prédios**, em que **cada andar é um projeto**. Isso fica mais fiel ao Arbo original, em que o andar acende e é clicado. Junto com essa troca ele pediu:
- tirar a maquete 3D, por enquanto;
- trocar o nome do projeto para **Apartamento Brava**;
- deixar a abertura e a navegação com mais acabamento.

Hoje existe um projeto só.

**Fica para a parte 2, em conversa própria com o cliente:** a barra do topo nova e o jeito novo de mostrar as fotos do projeto. Ele acha que as duas estão "com cara de IA".

## O que o cliente decidiu
1. **Os prédios:** 5 prédios residenciais na rua, da esquerda para a direita com 15, 10, 22, 15 e 9 andares. As imagens foram geradas por ele.
2. **Andar sem projeto:** fica apagado, sem nada escrito, nem "Em breve", e não tem card.
3. **Andar com projeto:** acende e mostra o projeto.
4. **O passeio:** só para nos prédios que têm pelo menos um projeto. Hoje é só o do meio, então a rolagem vai da vista geral direto ao prédio do meio, e de lá segue para a página. Basta cadastrar um projeto num prédio para o passeio passar a parar nele, sem mudar código.
5. **Apartamento Brava:** fica no **prédio do meio (o 3º), no 12º andar**, contando a partir do térreo, que não conta como andar.
6. **Sem maquete 3D, por enquanto.**
7. **"Apartamento Pedra" passa a ser "Apartamento Brava"** em todo o site.
8. **Abertura:** sai o botão "Pular" e sai o clarão. No fim, o "AMENE" do meio da tela **voa até o lugar dele na barra do topo**.
9. **Menu e âncoras:** ao clicar, a página **vai rolando até lá**, sem pular.

## Imagens (em `entrada/`, fora do git)
- `rua-geral.png`, 1914×822: os 5 prédios na hora azul.
  - O prédio do meio fica mais ou menos entre x 880 e 1100 e entre y 15 e 745.
  - Não há um terço esquerdo livre: no canto de cima à esquerda há a copa de uma árvore e céu.
- `frente-predio1.png` até `frente-predio5.png`, 1672×941.
  - A 3, refeita, mostra o prédio do meio de frente e inteiro: fachada mais ou menos entre x 687 e 978, topo em y≈15, térreo (o saguão de vidro) entre y≈790 e 905, e 22 andares de cerca de 35 px acima do térreo.
  - A 4 saiu um pouco de lado; as outras estão boas. Hoje só a 3 é usada.
- `perto-brava.png`, 1672×941: a varanda do 12º andar de perto. É o fim do zoom de entrada.
- As imagens antigas (`frente-casa-*`, `frente-sobrado`, `frente-comercial`, `frente-pergolado`, `frente-predio.png`, `perto-pedra.png`) saem do site.
- **As janelas vieram todas acesas.** O "apagado" é gerado por código, a partir da própria imagem: uma versão escurecida e mais fria, com os pontos quentes contidos. A original, acesa, aparece só no andar com projeto, recortada pelo retângulo dele. É o mesmo princípio de hoje, só que invertido.

## Experiência

### Rua
1. A abertura revela a vista geral com os 5 prédios, todos apagados.
2. Rolar, a seta para a direita ou o botão "›" levam a câmera ao prédio do meio, com o mesmo pan/zoom e o mesmo dissolve na frente nítida que existem hoje.
3. Na frente do prédio do meio:
   - o 12º andar com projeto acende de leve, um convite;
   - ao passar o mouse ou tocar, ele acende por inteiro, aparece um contorno fino e o card de vidro com fio: tipo, "Apartamento Brava", cidade, metragem, ano e "Entrar no projeto";
   - os outros andares não reagem.
4. No celular, como hoje: o 1º toque mostra o card e o 2º entra.
5. A régua mostra só os prédios do passeio. Com um único prédio, ela pode sumir; essa decisão fica com o construtor.
6. Continuar rolando solta a rua e segue para a página.

### Entrar no projeto
1. Zoom pintado em canvas até a varanda do 12º andar, como o zoom de hoje até a janela.
2. Dissolve em `perto-brava`.
3. Dissolve nas fotos, ou seja, na galeria atual (abas dos cômodos e legenda), enquanto a parte 2 não chega.
4. O card do projeto fica junto das fotos, com:
   - nome, local, metragem, ano e texto;
   - "Próximo projeto", se houver outro andar com projeto, mesmo em outro prédio;
   - "Voltar à rua".
5. Ao voltar, a câmera faz o caminho inverso até a frente do prédio.

A maquete 3D, a imagem fixa do corte e o estado intermediário "projeto com maquete" saem. O explorador fica com a rua e o projeto, este direto nas fotos.

### Abertura
1. Carregador, depois as letras A·M·E·N·E caem sobre a rua escura e se juntam no logotipo no centro, como hoje.
2. No lugar do clarão:
   - o logotipo diminui e viaja até a posição exata do logotipo da barra do topo, com uma curva suave em torno de 0,9 a 1,2 s;
   - ao mesmo tempo, a rua sai do escuro com um fade simples, sem flash;
   - quando o logotipo chega, o do topo aparece no mesmo lugar e o que viajou some, sem salto visível.
3. Sem o botão "Pular". Continuam valendo:
   - a versão curta na mesma sessão, em que o voo também acontece, mais rápido;
   - com movimento reduzido, um fade sem voo;
   - sem JavaScript, a página aparece sem abertura.

### Navegação
- Clicar num item do menu ou numa âncora interna faz a página rolar suavemente até o alvo, pelo Lenis, com duração proporcional à distância e um teto de cerca de 1,6 s.
- **No caminho, ao atravessar a rua, ela não dispara o passeio:** nada de andar de prédio em prédio por causa da rolagem automática. A rua continua inteira e correta quando se volta a ela.
- Com o explorador aberto, a âncora primeiro fecha o explorador, como hoje, e depois rola.
- Com movimento reduzido, o salto é direto.
- O foco vai para a seção de destino, como já acontece no menu do celular.

## Dados
- A rua descreve prédios: posição na vista geral, imagem da frente, número de andares e retângulo de cada andar na frente (em frações). Os andares são retângulos horizontais, gerados a partir do número de andares e dos limites da fachada, com ajuste fino manual se preciso.
- O projeto aponta o seu prédio e o seu andar.
- O mapa de clique (`ids.bin`) passa a identificar andares, ou o clique passa a usar só os retângulos; a escolha fica com o construtor.
- Uma imagem de conferência, que sobrepõe os andares numerados à frente do prédio, vai para a pasta `shots`, para o cliente confirmar que o 12º andar é a varanda certa.
- O projeto `apartamento-pedra` passa a ser `apartamento-brava`: a pasta do conteúdo, o slug, os textos e o JSON-LD.
- A URL `/projetos/apartamento-pedra` redireciona de forma permanente (308) para `/projetos/apartamento-brava`.
- Na página do projeto e nas cenas (Ambientes), "Pedra" vira "Brava" onde for o nome do projeto. Onde "pedra" é material, não muda.

## Limpeza e desempenho
- Remover:
  - `src/three/**`, `maquete.ts`, a rota `/dev/maquete` e a imagem do corte;
  - as dependências `three`, `@react-three/fiber`, `@react-three/drei` e `@react-three/postprocessing`, se nada mais usar;
  - os testes e2e da maquete (`house.spec`), além do que for preciso ajustar em `perf.spec`;
  - a pré-carga da maquete.
- Imagens: vista geral até 2560 px (ampliada com sharp a partir dos 1914 px; aceita) mais 1280 px, em AVIF/WebP; a frente do prédio do meio e a imagem de perto nos mesmos formatos. As frentes dos outros prédios não são publicadas enquanto eles não tiverem projeto.
- Metas que continuam: LCP abaixo de 2,5 s, CLS 0, sem horizontal em 375 e 390 px. A nota de desempenho da home deve melhorar com a saída do 3D; registrar a nova.

## Não-objetivos
- A barra do topo nova e a apresentação nova das fotos: são a parte 2.
- Projetos novos e as frentes dos outros prédios no site.
- Mudanças na página depois da rua, além da troca de nome.

## Anti-objetivos
- Mostrar "Em breve" ou qualquer texto em andar sem projeto.
- Um clarão em qualquer momento.
- A rolagem automática do menu fazendo a rua "andar" sozinha.
- Um salto visível quando o logotipo pousa na barra do topo.
- Emoji.

## Abordagens
| | Escolha | Por quê |
|---|---|---|
| **A. Adaptar o explorador atual** (passeio, hover, zoom e galeria) para prédios e andares | escolhida | A mecânica é a mesma, só muda o recorte (andar em vez de construção). Reaproveita a rua aprovada, as transições, os testes e o desempenho já medido. |
| B. Reescrever a partir do explorador do Arbo (`prototipos/arbo`) | descartada | Seria refazer o que já está portado, testado e afinado. |
| C. Manter a maquete 3D como opção desligada | descartada | O cliente pediu para tirar. Manter o código custa peso e manutenção; se voltar, está no histórico do git. |

## Deixado ao construtor
- A coreografia exata do voo do logotipo.
- O recorte e o enquadramento do zoom até o 12º andar.
- A régua com um prédio só.
- O tratamento do "apagado".
- Se o clique usa `ids.bin` por andar ou os retângulos.

## Adendo (2026-12-01, aprovado pelo cliente): o projeto se mostra sem hover
O cliente notou que o visitante não sabe que há um projeto até passar o mouse. Decidido:
- Quando o passeio para num prédio com projeto, o andar com projeto acende por inteiro e o card (andar · tipo · nome · "Entrar no projeto") aparece sozinho, ligado ao andar pelo fio, ~0,5 s depois de a frente ficar nítida. Fica enquanto se está nesse prédio; hover/toque continuam funcionando, mas não são necessários. Com mais de um andar com projeto no mesmo prédio, mostra o card do mais próximo do centro e os outros andares acesos; hover troca o card.
- Celular: com o card já visível, um toque em "Entrar no projeto" ou no andar entra (um toque só).
- Vista geral: o andar com projeto fica levemente aceso como pista.
- Ao sair do prédio (rolar adiante/voltar), o card some com o mesmo fade de hoje. Movimento reduzido: aparece com fade simples.
