# Vizinhança Amene Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a primeira dobra do site pela "rua" do protótipo Arbo adaptado: uma vizinhança na hora azul percorrida construção a construção, em que cada construção é um projeto (hoje só o Apartamento Pedra) que abre maquete → cômodos → fotos.

**Architecture:** O explorador do Arbo (`prototipos/arbo/arquivos/site/src/motion/explorador/*`, JS puro) é portado para um componente client do Next (`src/components/rua/`) com três estados no mesmo palco (`rua` → `projeto` → `galeria`), transições por tempo com GSAP e a página travada (Lenis parado). A rua é imagem: a vista geral é o palco do passeio (pan/zoom em canvas, como o `zoom.js` do Arbo) e dissolve na frente nítida de cada construção; o hover usa máscara por construção + versão acesa gerada em código. A maquete é o nosso R3F existente (`src/three/apartment`, `src/three/camera`), montado dentro do estado `projeto`. Dados das construções vêm de `src/content/` (projetos + lugares "em breve").

**Tech Stack:** Next.js 16.4 (App Router, cacheComponents) · React 19.3 · GSAP 3.15 · Lenis 1.3 · three 0.187 / R3F 9.8 / drei 10.7 · sharp 0.35 · vitest 5.1 · Playwright 1.65 · Fontsource/next-font Instrument Serif + Inter

**Spec:** `docs/superpowers/specs/2026-11-28-vizinhanca-design.md` (e o design de 2026-11-16 para SEO/contato/página do projeto). Referência visual e de código: `prototipos/arbo/CLAUDE.md`, `prototipos/arbo/arquivos/conceito/*`, `prototipos/arbo/arquivos/site/src/**`.

## Global Constraints
- pt-BR; **sem emoji** em lugar nenhum (UI, textos, comentários de interface).
- "Nada corta": toda troca de estado dissolve no mesmo lugar da tela; curvas `cubic-bezier(0.22,1,0.36,1)` / `(0.65,0,0.35,1)` e `power2/power3`; sem `filter: blur` animado em área grande; sem clarão fora da abertura.
- Durante cada transição do explorador: `html.travado` + Lenis parado; nada segue o scroll durante a transição.
- `prefers-reduced-motion`: só fades, maquete = imagem fixa, sem pan longo.
- Tokens: explorador escuro (noite azul) e página clara, **paleta Amene** (off-white `#EFEBE5`, freijó `#B07B4F`, pedra `#BFB6A8`, terracota `#B4532A`, sálvia `#8A9A86`, tinta `#1C1916`) + os tons de noite do Arbo (`#0f1620`, `#1a2430`, `#243140`, `#070b11`) e vidro `rgba(12,18,26,.84)`; tipografia **Instrument Serif** (400 e itálico) + **Inter** (400/500/600) via `next/font`.
- 5 construções na ordem: 1 prédio residencial (Apartamento Pedra), 2 casa térrea, 3 sobrado, 4 comercial/estúdio, 5 casa com pergolado; 2–5 "Em breve" (card sem clique, luzes baixas).
- Imagens provisórias enquanto o cliente gera as reais: sempre marcadas (`provisoria: true` nos dados) e listadas no relatório; nunca publicar em `main` com provisória.
- Metas: LCP < 2,5 s (vista geral AVIF ≤ ~250 KB com preload); 3D só ao entrar num projeto; CLS 0.
- Commits em português com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. **Entradas rápidas durante uma transição** (clique duplo, setas repetidas, rolagem forte no meio do pan): nada quebra, a fila é descartada ou a transição termina antes da próxima.
2. **Construção "Em breve"**: hover mostra card sem botão, clique não abre nada, "Próximo projeto" para em frente a ela sem tentar abrir maquete.
3. **Voltar do navegador / âncoras da nav com o explorador aberto**: fecham o explorador (volta à rua) antes de rolar, como no Arbo.
4. **Celular**: primeiro toque mostra o card, segundo entra; deslize lateral anda pela rua sem rolar a página por engano.
5. **Imagens ausentes ou provisórias**: sem a frente de uma construção, o passeio para no recorte da vista geral; sem a imagem de perto do Pedra, o zoom é suave sobre a frente.

---

### Task R1: Dados da rua e pipeline das imagens
**Files:** Create `src/content/rua/index.ts`, `src/content/rua/schema.ts`, `scripts/rua/prepara.mjs`, `scripts/rua/mascaras.mjs`, `scripts/rua/conferencia.mjs`, `public/rua/` (provisórias), `tests/unit/rua.test.ts`.
**Interfaces (Produces):**
```ts
type ConstrucaoTipo = 'predio-residencial' | 'casa-terrea' | 'sobrado' | 'comercial' | 'casa-pergolado'
type Construcao = {
  id: string; ordem: number; tipo: ConstrucaoTipo; rotulo: string
  status: 'projeto' | 'em-breve'; projetoSlug?: string          // só quando status = 'projeto'
  vistaGeral: { x: number; y: number; w: number; h: number }     // retângulo da construção na vista geral (px da imagem base)
  frente?: { src: string; width: number; height: number }       // imagem frontal nítida
  mascara: { poligono: Array<[number, number]> }                // contorno na vista geral (px)
  janela?: { x: number; y: number; w: number; h: number; perto?: string } // alvo do zoom de entrada (só projetos)
  provisoria: boolean
}
const RUA: { vistaGeral: { src: string; width: number; height: number; provisoria: boolean }; construcoes: Construcao[] }
getConstrucao(id: string): Construcao | undefined
construcaoDoProjeto(slug: string): Construcao | undefined
```
- [ ] Testes (falham primeiro): 5 construções na ordem do Global Constraints; exatamente 1 com `status:'projeto'` e `projetoSlug:'apartamento-pedra'`, que existe em `getProject`; retângulos dentro da vista geral e sem sobreposição; polígono de cada máscara dentro do seu retângulo; `em-breve` sem `projetoSlug`/`janela`.
- [ ] `prepara.mjs` (sharp): normaliza vista geral (lado maior 2560 + 1280, AVIF/WebP), frentes (2560/1280), gera **versão acesa** em código (realce de luz quente nas janelas: limiar de luminância + tint `#f3c98b`, como o `prepara fachada` do Arbo) e **máscaras PNG** por construção a partir dos polígonos (`mascaras.mjs`, sem antisserrilhado). `conferencia.mjs` sobrepõe contornos e números na vista geral → `public/rua/conferencia.jpg` (não servido; ignorado no build).
- [ ] Provisórias: vista geral e frentes geradas por script (silhuetas neutras de 5 volumes em gradiente noturno, rotuladas "provisória"), para o código rodar já.
- [ ] `npm test`, lint, build (PowerShell). Commit.

### Task R2: Estado `rua` — passeio, hover e card
**Files:** Create `src/components/rua/Rua.tsx` (client), `src/components/rua/palco.ts` (enquadramento `{x,y,s}` como `enquadra.js`), `src/components/rua/passeio.ts` (máquina pura de navegação), `src/components/rua/hover.ts` (hit-test por máscara em `Uint8Array`, como `fachada.js`), `src/components/rua/rua.module.css`, `tests/unit/passeio.test.ts`, `tests/e2e/rua.spec.ts`. Modify `src/app/page.tsx` (a rua no lugar da seção `#casa`).
**Interfaces:** Consumes R1. Produces:
```ts
type PasseioEstado = { foco: number | null /* null = vista geral */; animando: boolean }
type PasseioEvento = { tipo: 'proximo' } | { tipo: 'anterior' } | { tipo: 'ir'; indice: number } | { tipo: 'geral' } | { tipo: 'fim-animacao' }
function passeioReducer(s: PasseioEstado, e: PasseioEvento, total: number): PasseioEstado  // ignora eventos com animando=true (Review Focus 1); limites 0..total-1
function enquadrar(ret: {x:number;y:number;w:number;h:number}, viewport: {w:number;h:number}, margem: number): { x: number; y: number; s: number }
```
- [ ] Testes de `passeioReducer` (limites, ignorar durante animação, `geral`), `enquadrar` (centra e cabe com margem; s monotônico com o tamanho do retângulo).
- [ ] Palco em canvas (pan/zoom da vista geral quadro a quadro, como `zoom.js`), dissolve para a `<img>` da frente; vizinhas da vista geral dão a profundidade. Rolagem com a seção presa e *snap* por construção, setas do teclado, botões "‹ ›", deslize no celular (Review Focus 4); régua com os rótulos.
- [ ] Hover na construção em foco: janelas acesas recortadas pela máscara + contorno + card de vidro com fio (tipo, nome, cidade, metragem, ano, "Entrar no projeto"); "Em breve" sem clique (Review Focus 2). Toque: 1º card, 2º entra.
- [ ] Título à esquerda (provisório: "Uma rua, *um projeto* em cada casa.") e "Role para caminhar".
- [ ] e2e: setas andam 1→5 e voltam; hover em "Em breve" não navega; rolagem forte durante a animação não pula construções; 390px sem overflow. Commit.

### Task R3: Estados `projeto` e `galeria`
**Files:** Create `src/components/rua/Projeto.tsx`, `src/components/rua/Galeria.tsx`, `src/components/rua/transicoes.ts`, `tests/e2e/rua-projeto.spec.ts`. Modify `src/components/house/*` e `src/three/camera/*` só o necessário para montar a maquete dentro do estado `projeto` (o R3F existente; sem `#casa` solta).
- [ ] Entrar: zoom pintado em canvas até `janela` (dissolve na imagem `perto` quando existir — Review Focus 5), desfoque estático da fachada (sem animar blur), dissolve na maquete 3D na mesma área, câmera sobe à vista do corte; card do projeto à direita (nome, local, metragem, ano, texto, cômodos, "Ver fotos", "Próximo projeto →", "Voltar à rua"). Maquete arrastável com limite.
- [ ] "Próximo projeto": maquete → frente → recorte da vista geral → pan → próxima frente; se `em-breve`, para em frente a ela (Review Focus 2).
- [ ] Galeria: mergulho até o enquadramento do cômodo (`viewFor`) e dissolve na foto real; legenda em serifa, abas dos cômodos, "← Voltar à maquete". Duas `<img>` alternadas para o dissolve.
- [ ] Nav/âncoras e botão voltar do navegador com explorador aberto → volta à rua antes de rolar (Review Focus 3). Reservas: sem WebGL / reduced motion / tier none → imagem fixa do corte em CSS 3D.
- [ ] e2e: entrar no Pedra, abrir 2 cômodos, voltar, próximo projeto para no "Em breve", âncora da nav fecha o explorador. Commit.

### Task R4: Abertura, página e limpeza
**Files:** Modify `src/components/intro/*` (as letras caem sobre a vista geral escura; sem `DawnCanvas`), remover `src/three/intro/*`, `DaylightController` da primeira dobra e a seção `#casa` antiga; `src/app/layout.tsx` (fontes Instrument Serif + Inter; tokens); `src/app/globals.css` e seções (padrão claro e calmo do Arbo, paleta Amene); `src/components/sections/ProjetosDestaque.tsx` → lista com "Ver na rua" (abre o explorador na construção).
- [ ] Carregador "Amene" + linha até a vista geral e as fontes chegarem; depois as letras e o clarão revelam a rua.
- [ ] Atualizar/remover testes que dependiam do amanhecer 3D, da paleta do dia e do `#casa` antigo; manter os de SEO, contato, projeto, navegação.
- [ ] Screenshots 1456×840 e 390×844 da rua (geral, foco, hover), projeto, galeria e página → `.superpowers/sdd/2026-11-28-vizinhanca/shots/r4-*.png`, comparados com `prototipos/arbo/arquivos/conceito/*`. Commit.

### Task R5: Verificação final
- [ ] `npm test`, lint, build, e2e completo; Lighthouse mobile da home e do projeto (metas do Global Constraints); relatório com a lista do que ainda é provisório e o que falta o cliente mandar. Commit.
