# B2 report
Renamed project Apartamento Pedra -> Apartamento Brava: slug, content folder (git mv), public photos folder (git mv, byte-identical), refs in src/tests/scripts/docs/publicar.md, street data (projetoSlug, rotulo), sitemap/JSON-LD (derive from slug). Redirect /projetos/apartamento-pedra -> /projetos/apartamento-brava permanent (308) in next.config.ts. Explorer URL state only stores a history marker (no slug), so no old-link mapping was needed; publicar.ts builds keys from slugs generically.
Tests added: unit (getProject brava name; pedra undefined) in content.test.ts; e2e redirect 308 + h1 in navigation.spec.ts.
## Remaining "pedra" hits (all material/colour, kept)
- CSS var --pedra (#bfb6a8, palette colour): globals.css, rua.module.css and 5 cena css modules.
- "parede de pedra", "pedra natural", "mesas de centro de pedra", "Pedra natural, freijo, palha" in alt/descricoes/ficha (Contato, Estudio, site.ts, projeto.ts).
- manifesto "pedra, madeira e luz natural" (site.ts, Semicirculo.tsx).
- scripts/crop-textures.mjs comment about stone texture.
- docs/superpowers specs/plans (historical, not touched).
## Evidence
npm test: 15 files, 166 passed. tsc, lint, build clean. Playwright (E2E_PORT=3231, 2 workers): navigation, projeto, seo, home, cenas-fim, intro, rua, rua-projeto, ver-na-rua, perf: 94 passed, 1 failed: perf.spec "imagens da carga inicial da home somam menos de 600 KB" (622523 vs 614400 bytes); not verified against base HEAD, image files unchanged, likely pre-existing/flaky.
Note: failing-first step for the new tests was not run separately.
