# ZIYO OS — test rejim

Live: **https://akobirjontulqinovfuture.github.io/ziyo-os-demo/**

ZIYO OS is a management system for learning centres in Uzbekistan: students, groups and schedule, attendance, payments and debtors, leads, team and roles. Uzbek first, Russian and English included.

This repository is the static, browser-only test mode (Westminster and Mirzo Ulug‘bek groups, teacher Jurabek Xushvaqtov). It runs the real product code against a real Postgres that lives in your browser ([PGlite](https://pglite.dev), Postgres compiled to WebAssembly):

- the same SQL migrations, row-level security policies and seed data as the full version;
- the same queries and actions, executed on the client instead of a server;
- data is stored in this browser's IndexedDB and rebuilt every day (or via the user menu → "Test ma’lumotlarini tiklash").

## What is different from the full version

| Full version (Next.js + Supabase) | This demo |
| --- | --- |
| Accounts, sign-in, several centres | One director, no sign-in |
| Telegram notifications, Click / Payme checkout | Shown as "not connected" |
| Excel import and .xlsx export | Import is off, export is CSV |
| Shared data on the server | Data lives only in your browser |

The first visit downloads about 16 MB (the Postgres engine) and seeds the demo centre in a few seconds.

## Run locally

```bash
pnpm install
pnpm build          # static export to out/
```

Serve `out/` under `/ziyo-os-demo/` (for example: `mkdir -p site && ln -s ../out site/ziyo-os-demo && cd site && python3 -m http.server`).
