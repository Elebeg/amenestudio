# Antes de publicar em main

O merge em `main` publica o site na Vercel. Antes dele, rode:

```
npm run check:publicar
```

O comando lista os textos ainda marcados `placeholder: true` (`textosProvisorios()`, em `src/lib/publicar.ts`) e as imagens provisórias da rua (`provisorias()`, em `src/content/rua`). Ele sai com erro enquanto a lista não estiver vazia. O `npm test` normal não roda essa checagem: os provisórios são esperados enquanto o conteúdo não chega.

## O que preencher

Em `src/config/site.ts`, valide com o escritório, ajuste o texto e troque `placeholder` para `false`:

| Item | O que conferir |
|---|---|
| `whatsapp` | O número, só dígitos com DDI (ex. `5547999999999`). Sem número, o site mostra "Contato direto em breve". |
| `instagram` | Se o perfil `amenestudio` é mesmo do escritório. Ele vai para o rodapé, o formulário e o `sameAs` do JSON-LD. |
| `address` | O endereço. Enquanto for provisório, ele não aparece no rodapé nem no JSON-LD. |
| `manifesto` | A frase de abertura. |
| `principios` | Os três princípios do estúdio. |
| `processo` | A introdução e as quatro etapas. |
| `estudio` | O texto e a cidade (hoje "Santa Catarina", que também aparece no rodapé). |
| `perguntas` | O FAQ inteiro: prazos, área de atendimento e honorários afirmam fatos do negócio. |

Em `src/content/projetos/apartamento-pedra/projeto.ts`, confira o local, a metragem, o ano, o conceito e a ficha, e troque `placeholder` para `false`.

Para as imagens da rua, troque as provisórias pelas definitivas e tire o `provisoria` em `src/content/rua/dados.json`.

## Vercel

Em Project Settings:

- **Framework Preset:** Next.js.
- **Environment Variables:** `NEXT_PUBLIC_SITE_URL` com o domínio definitivo, sem barra final (ex. `https://www.dominio.com.br`). Sem ela, o site usa o domínio de produção da Vercel (`VERCEL_PROJECT_PRODUCTION_URL`) no canonical, no sitemap, no robots e no JSON-LD. Não copie o `.env.example` como está.
- **Analytics:** ligue o Web Analytics. O componente `<Analytics />` já está no layout, mas só envia dados com ele ligado no projeto.

Depois do primeiro deploy de preview, meça a home no PageSpeed Insights.
