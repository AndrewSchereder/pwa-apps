# CLAUDE.md — Repositório de PWAs pessoais

Este repositório guarda vários aplicativos PWA (web apps instaláveis no iPhone),
cada um numa pasta própria. O dono (Andrew) usa os apps no iPhone via
Safari > Compartilhar > "Adicionar à Tela de Início". Ele não é programador
em tempo integral: prefira soluções simples, explique decisões em 1–2 frases
e evite dependências.

## Princípios

1. **Sem build.** HTML + CSS + JavaScript puro com ES modules (`<script type="module">`).
   Nada de React, Vite, npm ou bundler, a menos que o Andrew peça. Abrir o arquivo
   no servidor estático tem que bastar.
2. **Offline primeiro.** Todo app funciona sem internet depois da primeira visita.
3. **Dados no aparelho.** IndexedDB via `shared/db.js`. Sem servidor, sem login,
   salvo pedido explícito (se pedir sincronização, propor Supabase).
4. **Mobile primeiro.** Pensado para iPhone em modo standalone; desktop é secundário.
5. **Um app não quebra outro.** Mudança em `shared/` exige conferir todos os apps
   que usam o arquivo.

## Estrutura

```
/
├── CLAUDE.md
├── index.html              ← página inicial: lista os apps (lê apps.json)
├── apps.json               ← registro de apps: [{ "slug", "nome", "descricao", "icone" }]
├── shared/                 ← código comum (opcional para cada app)
│   ├── db.js               ← wrapper de IndexedDB (get/put/delete/all/clear, migrações por versão)
│   ├── backup.js           ← exportar/importar JSON de todo o banco do app
│   ├── ui.css              ← estilos base: safe-area, botões grandes, modo escuro
│   ├── ui.js               ← diálogos próprios (confirmar, formulario, toast) e registro do SW
│   └── sw-base.js          ← lógica de service worker reutilizável
├── _template/              ← esqueleto copiado para cada app novo
├── tools/icones.html       ← gera os PNGs (180/192/512) a partir do icon.svg, no navegador
└── apps/
    └── <slug>/
        ├── SPEC.md         ← o que o app faz (fonte da verdade)
        ├── index.html
        ├── app.js
        ├── style.css       ← só o que for específico do app
        ├── manifest.webmanifest
        ├── sw.js
        └── icons/          ← icon-180.png, icon-192.png, icon-512.png, icon.svg
```

Slugs em minúsculas com hífen: `rotinas-youtube`, `controle-tours`.
**Todos os caminhos são relativos** (`./app.js`, `../../shared/db.js`), porque o
site roda em subpasta no GitHub Pages (`https://<usuario>.github.io/<repo>/apps/<slug>/`).

## Requisitos de PWA para iPhone (checklist de todo app)

No `<head>` de `apps/<slug>/index.html`:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="<Nome curto>">
<meta name="theme-color" content="#0F172A">
<link rel="apple-touch-icon" href="./icons/icon-180.png">
<link rel="manifest" href="./manifest.webmanifest">
```

- `manifest.webmanifest`: `name`, `short_name` (≤ 12 caracteres), `start_url: "./"`,
  `scope: "./"`, `display: "standalone"`, `background_color`, `theme_color`, ícones 192 e 512.
- Ícones: gerar a partir de `icon.svg` (fundo sólido, sem transparência: o iOS
  preenche com preto). Use `tools/icones.html` (abrir pelo servidor local) ou um
  script Node/Python local para converter.
- Layout respeita `env(safe-area-inset-*)` (notch e barra inferior).
- Alvos de toque ≥ 44px; fonte base ≥ 16px (evita zoom automático em inputs).
- Chamar `navigator.storage.persist()` na primeira abertura.
- Nada de `alert/confirm/prompt` nativos; usar diálogos próprios (`<dialog>`).

## Service worker (atualizações)

- Cada app tem seu `sw.js` com `const VERSION = '<slug>-vN'`.
- Estratégia: **network-first** para HTML/JS/CSS (online = sempre a versão nova),
  com fallback para o cache quando offline. Pré-cachear os arquivos do app e os
  de `shared/` que ele usa.
- **A cada alteração em um app, incrementar `VERSION` no `sw.js` dele.**
- Limpar caches antigos no evento `activate`.

## Dados

- Cada app tem seu próprio banco IndexedDB com nome = slug.
- Mudança de estrutura → subir a versão do banco e escrever migração em `db.js`
  (nunca apagar dados do usuário sem pedir).
- Todo app tem em Configurações: **Exportar backup (JSON)** e **Importar backup**.
  Isso é obrigatório: se o app for removido da tela de início, os dados somem.
- IDs: `crypto.randomUUID()`. Datas: ISO `YYYY-MM-DD`, calculadas no fuso local
  do aparelho (nunca `toISOString()` para "hoje": ele usa UTC).

## Fluxo de trabalho

### Criar app novo
1. Conversar com o Andrew até entender a ideia; escrever `apps/<slug>/SPEC.md`
   (objetivo, telas, entidades e campos, regras, fora do escopo) e pedir OK.
2. Copiar `_template/` para `apps/<slug>/`, ajustar nome, cores e ícone.
3. Implementar seguindo o SPEC.
4. Registrar em `apps.json`.
5. Testar localmente (ver abaixo), commitar e fazer push.
6. Responder com a URL final do app no GitHub Pages.

### Alterar app existente
1. Ler o `SPEC.md` do app antes de mexer.
2. Fazer a mudança, **atualizar o SPEC.md** para refletir o novo comportamento,
   incrementar `VERSION` no `sw.js`.
3. Mexer apenas em `apps/<slug>/` (e em `shared/` só se necessário, conferindo
   os outros apps).
4. Commit com mensagem em português: `<slug>: <o que mudou>`.

### Testar
- Local: `python3 -m http.server 8080` na raiz → `http://localhost:8080/apps/<slug>/`.
- No iPhone: service worker exige HTTPS, então testar pela URL do GitHub Pages
  depois do push (leva ~1 min para publicar).
- Conferir: abre offline? Ícone e nome certos na tela de início? Layout respeita
  o notch? Backup exporta e importa?

## Deploy

GitHub Pages servindo a branch `main`, pasta raiz
(Settings > Pages > Deploy from a branch > main / root).
Arquivo `.nojekyll` vazio na raiz para o Pages não ignorar pastas com `_`.

## Estilo de UI padrão

- Tema escuro por padrão (fundo `#0F172A`, cartões `#1E293B`, texto `#F8FAFC`,
  destaque `#38BDF8`), respeitando `prefers-color-scheme` se o app pedir.
- Navegação por abas fixas na parte inferior (máx. 4–5 abas).
- Ação principal de cada tela em botão grande e fácil de alcançar com o polegar.
- Textos da interface em português.
