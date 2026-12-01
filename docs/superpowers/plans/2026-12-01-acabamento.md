# Acabamento · Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** corrigir o card que fica na tela ao voltar à rua, trocar a tipografia, refazer a barra do topo, a tela do projeto (explorador) e a página do projeto como "filme de fotos", e tirar os vícios de IA do site.

**Architecture:** mudanças de apresentação sobre o explorador e as páginas existentes:
- **Fontes e tokens:** em `src/app/layout.tsx` e `globals.css`.
- **Barra do topo:** reescrita em `Header.tsx`/`Header.module.css`.
- **Filme de fotos:** um componente/módulo compartilhado (`src/components/project/Filme.tsx` + `filme.ts`), usado pela galeria do explorador (`src/components/rua/Galeria.tsx`, `transicoes.ts`) e pela página do projeto.

**Tech Stack:** Next.js 16.4 · React 19.3 · GSAP 3.15 · Lenis 1.3.27 · next/font · next/image · vitest · Playwright

**Spec:** `docs/superpowers/specs/2026-12-01-acabamento-design.md`. Para a mecânica do explorador que continua, ver também `docs/superpowers/specs/2026-11-30-predios-design.md`.

## Global Constraints
- **Fontes:**
  - Newsreader nos títulos e no logotipo, em peso 300 a 400 e com itálico para ênfase.
  - Schibsted Grotesk no texto e na interface, em pesos 400 e 500.
  - As duas via `next/font/google`, com `subsets: ['latin']` e `display: 'swap'`.
  - Instrument Serif e Inter saem do projeto.
- **Vícios a eliminar:**
  - setas desenhadas em links e botões;
  - gradientes decorativos;
  - contadores visíveis ("1 de 7");
  - bolinhas de paginação;
  - "Voltar ao topo";
  - pílulas cheias;
  - chips com fundo e borda arredondada;
  - vidro desfocado pesado.

  O texto para leitor de tela pode continuar.
- **Fotos:** sem corte para caber e sem faixas vazias. As fotos de um filme têm a mesma altura e a proporção natural.
- **Continuam valendo:**
  - a rua, a abertura (agora em Newsreader), as cenas, a paleta e o movimento;
  - o token de geração;
  - `html.travado` + `lenis.stop()`;
  - `rolaAte`;
  - `[data-logo-topo]`;
  - a troca clara/escura do topo;
  - alvos de toque de 44 px;
  - nenhuma rolagem horizontal da página em 375 e 390 px;
  - CLS 0;
  - movimento reduzido.
- **Texto e commits:**
  - pt-BR, sem emoji.
  - Commits em português terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Servidores:** portas 3200 a 3299; nunca a 3000, que é a prévia do cliente.

## Review Focus
1. **Card do Brava:** em nenhum caminho de rolagem (sair por baixo, voltar por cima, parar no meio, fling) ele fica visível sem a rua assentada no prédio.
2. **Filme de fotos:**
   - com roda, arrasto, teclado e clique no índice: sem salto e sem foto cortada;
   - o índice marca o cômodo certo;
   - redimensionar refaz as medidas.
3. **Entrada no projeto:** o dissolve termina na primeira foto do living já na posição dela no filme, sem pulo.
4. **Barra do topo:** clara sobre a rua e escura sobre a página, sem piscar na troca; o voo do logotipo pousa certo com a fonte nova.
5. **Troca de fonte:** sem CLS, e sem títulos das cenas quebrando ou estourando a largura no celular.

---

### Task C1: Card do Brava não fica na tela ao sair ou voltar
**Files:** `src/components/rua/motor.ts` (`aoRolar`, `agendaAuto`, `podeAuto`, o fade do card) e `tests/e2e/rua.spec.ts`.
- [ ] **e2e (falha antes):**
  1. Chegar ao prédio 3: o card aparece sozinho.
  2. Rolar com a roda até a página clara (`#principios` visível): o card fica oculto (`opacity` 0 ou `hidden`).
  3. Rolar para cima até a rua ficar só parcialmente na tela: o card continua oculto.
  4. Rolar até a rua assentar no prédio: o card volta.
  5. Repetir com um fling (rodas rápidas em sequência).
- [ ] Corrigir. O card só fica visível com `podeAuto()` e a rua enchendo a tela. Toda mudança de posição que viole isso esconde o card, inclusive voltar de baixo.
- [ ] Rodar tsc, lint e as e2e da rua. Commit: "fix: o card do projeto some ao sair da rua e só volta com a rua parada no prédio".

### Task C2: Tipografia nova e os vícios de IA no site todo
**Files:**
- `src/app/layout.tsx` e `src/app/globals.css` (tokens de fonte e escala);
- `src/components/intro/*` (a fonte do logotipo do voo);
- `src/components/revista/**` (os links "Ver na rua ↑", "Ver projeto completo", os contadores e as bolinhas do slider de princípios, os botões);
- `src/components/layout/Footer.*` ("Voltar ao topo" sai; os botões);
- `src/components/rua/*.module.css` e `Rua.tsx` (o card do andar: cantos retos, sem vidro pesado, botão em texto; as setas ‹ › da rua viram texto "Anterior/Próximo" ou um traço fino, sem círculo);
- `src/components/forms/LeadForm*` (o botão vira retângulo de borda fina, sem pílula);
- os testes afetados.

- [ ] Trocar as fontes e ajustar a escala.
  - Conferir que o voo do logotipo continua a pousar dentro de 2 px; a e2e da abertura já mede isso.
  - Screenshot de cada cena em 1456 e 390 para ver as quebras de título.
- [ ] Varrer e remover os vícios da lista do spec.
  - Usar `grep -rn "→\|↑\|←\|↓\|‹\|›" src`, os gradientes (`linear-gradient` decorativo), `border-radius: 999` e pílulas, e os contadores.
  - Manter o texto acessível (`aria-label` e texto `sr-only`).
- [ ] Rodar tsc, lint, `npm test` e as e2e de cenas, rua, intro, navigation, lead e home.
- [ ] Screenshots em `.superpowers/sdd/2026-12-01-acabamento/shots/c2-*.png`. Commit.

### Task C3: Barra do topo nova
**Files:** `src/components/layout/Header.tsx` e `Header.module.css`; os testes de menu e navegação.
- [ ] Faixa única de ponta a ponta, como no spec:
  - logotipo e subtítulo à esquerda, links em texto à direita;
  - a seção atual com sublinhado fino;
  - transparente e clara sobre a rua; papel e escura com fio de 1 px sobre a página;
  - no celular, "Menu" em texto, que abre uma tela cheia sobre o papel com os links grandes em Newsreader e fecha com "Fechar" (em texto, sem ×) ou Esc;
  - foco preso no menu aberto e devolvido ao fechar;
  - a seção atual vem de `IntersectionObserver` sobre as seções da página.
- [ ] Manter:
  - `[data-logo-topo]`;
  - o alvo do voo;
  - `rolaAte`;
  - o foco na seção;
  - `html[data-sobre-arco]`/`data-sobre-rua`;
  - 44 px nos alvos.
- [ ] e2e:
  - o link da seção atual tem `aria-current="true"` quando a seção está na tela;
  - o menu do celular abre, prende o foco, fecha com Esc e leva à seção;
  - a abertura continua pousando o logotipo dentro de 2 px.
- [ ] Screenshots `c3-*`. Commit.

### Task C4: A tela do projeto no explorador vira um filme de fotos
**Files:**
- Create:
  - `src/components/project/filme.ts`, com funções puras: as larguras pela altura e a proporção, os deslocamentos de cada foto, o índice do cômodo pela posição, e a posição para centralizar uma foto;
  - `src/components/project/Filme.tsx`;
  - `src/components/project/filme.module.css`;
  - `tests/unit/filme.test.ts`.
- Modify: `src/components/rua/Galeria.tsx`, `transicoes.ts` (o dissolve final e a volta), `explorador.module.css` e `tests/e2e/rua-projeto.spec.ts`.

**Interfaces:**

```ts
type FotoFilme = { src: string; width: number; height: number; alt: string; comodo: RoomId }
function larguras(fotos: FotoFilme[], altura: number): number[]
function deslocamentos(larguras: number[], vao: number, folgaInicial: number): number[] // x de cada foto
function comodoNaPosicao(x: number, viewport: number, fotos: FotoFilme[], desl: number[], larg: number[]): RoomId
function alvoParaFoto(i: number, viewport: number, desl: number[], larg: number[]): number // translateX que centraliza a foto i
```

- [ ] **Testes unitários:**
  - as larguras respeitam a proporção natural;
  - os deslocamentos somam largura e vão;
  - `comodoNaPosicao` devolve o cômodo da foto mais perto do centro;
  - `alvoParaFoto` centraliza a foto e limita aos extremos.
- [ ] **Implementar o filme:**
  - no computador, faixa horizontal com `transform` e inércia suave (roda vertical e horizontal, arrasto, setas do teclado, clique na foto);
  - no celular, pilha vertical rolável dentro do explorador.
  - Primeira "lâmina" com o texto do projeto.
  - Linha de baixo com nome e dados, o índice dos cômodos (sublinhado no atual) e "Voltar à rua"/"Próximo projeto" em texto.
  - Sem contador, sem setas desenhadas e sem gradiente.
  - Imagens com `next/image`, `sizes` pela altura, e `loading="lazy"` fora da tela.
- [ ] **Integrar com as transições:**
  - a entrada dissolve da imagem de perto direto na primeira foto do living, já posicionada no filme (Review Focus 3);
  - "Voltar à rua" sai da foto mais central;
  - o Esc fecha;
  - pushState e popstate;
  - o token de geração.
- [ ] **e2e:**
  - entrar mostra o filme com o living centralizado e o índice com "Living" atual;
  - a seta para a direita move uma foto;
  - clicar em "Suíte" no índice leva à primeira foto da suíte e a marca como atual;
  - "Voltar à rua" volta;
  - a 390 px as fotos ficam empilhadas, sem rolagem horizontal da página.
- [ ] Screenshots `c4-*` (1456 e 390). Commit.

### Task C5: Página do projeto na mesma linguagem
**Files:** `src/app/projetos/[slug]/page.tsx` e `page.module.css`; `src/components/project/ProjectGallery.*`, que passa a usar `Filme` ou sai; `tests/e2e/projeto.spec.ts`.
- [ ] A página passa a ter:
  - capa em sangria total;
  - o texto do projeto em coluna estreita;
  - cada cômodo com o título em Newsreader e o seu filme (computador) ou pilha (celular).
- [ ] Sem molduras de proporção fixa.
- [ ] SEO intacto: metadados, JSON-LD e o 308 do Pedra.
- [ ] e2e: a página tem h1 "Apartamento Brava", os cômodos e as fotos visíveis, e nenhuma rolagem horizontal a 390 px. Screenshots `c5-*`. Commit.

### Task C6: Verificação e publicação
- [ ] Rodar tsc, lint, `npm test`, build e a e2e completa com 2 workers, sem servidor concorrente.
- [ ] Lighthouse mobile da home e do projeto, 3 rodadas cada. A home não pode cair mais de 3 pontos em relação a 76.
- [ ] Publicar (autorizado pelo cliente):
  - merge de `predios` em `main`, sem forçar;
  - push para `origin/main`;
  - acompanhar o deploy da Vercel até `success`;
  - conferir `https://amenestudio.vercel.app`: home 200, `/projetos/apartamento-brava` 200 e `/projetos/apartamento-pedra` 308.
