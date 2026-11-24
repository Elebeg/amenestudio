# Abertura em vídeo renderizado (Blender/Cycles) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Substituir o amanhecer em tempo real da abertura por um **vídeo ultra-realista pré-renderizado** no Blender Cycles (pedido do cliente em 2026-11-24), mantendo letras A·M·E·N·E, clarão, "Pular" e todo o comportamento atual.

**Architecture:** Pipeline 100% por script (bpy) e reprodutível: (1) exportar a maquete procedural atual para GLB a partir do próprio three.js; (2) `render/build_scene.py` importa o GLB no Blender, troca os materiais por Principled BSDF com as texturas fotográficas originais (pedra/madeira das fotos), monta luz (sol animado pela curva do protótipo A, céu físico, volume leve para o feixe de poeira), câmera no living olhando a parede de pedra, e renderiza; (3) o site toca o vídeo via `site.intro.videoSrc` (já existe) em `<video muted playsInline autoplay>`. Quando o modelo do escritório chegar, troca-se só o GLB de entrada.

**Tech Stack:** Blender 5.3 (`D:\Programas\Blender\blender.exe`, Cycles + OptiX na GTX 1650 4 GB, denoiser OpenImageDenoise/OptiX) · three 0.187 GLTFExporter · Playwright (para rodar o export no navegador) · Next.js 16.4

**Spec:** `docs/superpowers/specs/2026-11-16-amene-landing-design.md` §4 (realismo) e §6 "00 · Abertura".

## Global Constraints
- Realismo fotográfico: luz global (GI), materiais PBR com as texturas originais (`public/textures/stone.webp`, `stone-bump.webp`, `wood.webp`, `wood-dark.webp` — **não** as `-ilustrado`), sem contorno, sem faixas.
- Movimento e timing iguais ao protótipo aprovado (variante A): ~8–10 s de amanhecer, sol nasce baixo entrando pelo voile, luz rasante na pedra, poeira no feixe, câmera em dolly lento. O vídeo termina num quadro estável e claro (as letras caem por cima a partir de 6,5 s).
- Saídas web: desktop 1920×1080 e mobile 1080×1350 (retrato), 24 fps, H.264 (MP4) + WebM/VP9 quando o Blender suportar; **≤ 6 MB desktop, ≤ 3 MB mobile**; poster JPG/WebP do primeiro quadro escuro.
- Nada instalado no C:. Arquivos pesados (`.blend`, frames EXR/PNG intermediários) **fora do git** (`render/out/` no `.gitignore`); só scripts e vídeos finais versionados.
- Orçamento de render: amostras + denoiser calibrados para ≤ ~90 s/quadro na GTX 1650 (≈ 6 h por versão); reportar o tempo real medido.
- Checkpoint com o cliente: **quadros-teste em baixa resolução (0,5 / 3 / 6 / 8 / 10 s) antes do render completo.**
- Commits em português com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. Pedra e madeira precisam parecer as das fotos (tom bege-acinzentado claro, não cinza escuro) — comparar com IMG_4759.
2. Voile translúcido e vidro sem ruído/fireflies (caustics desligadas, clamp indireto).
3. Transição vídeo→site: o último quadro não pode "piscar" em cor diferente do clarão; o vídeo não pode bloquear o LCP (poster leve, `preload="metadata"`).
4. Celular: arquivo retrato menor, e no nível `low`/`none` continua valendo o quadro estático (decisão L) — ou o vídeo mobile, se couber no orçamento de bytes.
5. Reprodutibilidade: rodar os scripts do zero gera o mesmo resultado (seed fixa).

---

### Task V1: Export do modelo e cena no Blender + quadros-teste
- Create: `scripts/export-glb.mjs` (Playwright abre uma página temporária de export — ou usa a home com `?export=1` restrito a dev — e salva `render/in/apartamento.glb` via GLTFExporter, com nomes de objeto preservados), `render/build_scene.py`, `render/render_previews.py`, `render/README.md`
- Modify: `.gitignore` (`/render/out/`, `/render/in/*.glb` opcional)
- [ ] Exportar o GLB e validar contagem de malhas/materiais no relatório.
- [ ] `build_scene.py`: importar, mapear materiais por nome para Principled BSDF com texturas originais (escala em metros como no site), sol animado (curvas do protótipo: elevação, azimute, cor #ff6a2b→#ffe9c9, intensidade), Nishita/Sky texture, volume de baixa densidade só na região do feixe, câmera com a mesma trajetória do `DawnCanvas` (ler valores do código).
- [ ] `render_previews.py`: 5 quadros 960×540 (0,5/3/6/8/10 s) em `.superpowers/sdd/2026-11-24-abertura-video/shots/v1-*.png` + tempo por quadro e estimativa do render completo.
- [ ] Commit.

### Task V2 (após aprovação do cliente): Render completo, codificação e integração
- [ ] Render desktop e mobile em lotes retomáveis (frames numerados em `render/out/`), codificar MP4/WebM no próprio Blender (FFmpeg embutido), poster.
- [ ] Colocar em `public/intro/` e preencher `site.intro.videoSrc` (`{ desktop, mobile, poster }` — ajustar o tipo e o componente da abertura, com `<source media>` para retrato).
- [ ] E2E da abertura com vídeo (toca mudo, pula, clarão, sem bloquear rolagem); Lighthouse da home antes/depois.
- [ ] Commit.
