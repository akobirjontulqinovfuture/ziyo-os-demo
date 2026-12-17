# ZIYO OS — test rejim

Live: **https://akobirjontulqinovfuture.github.io/ziyo-os-demo/**

ZIYO OS is a management system for learning centres in Uzbekistan: students, groups and schedule, attendance, payments and debtors, leads, team and roles. Uzbek first, Russian and English included.

This repository is the static, browser-only test mode (Westminster and Mirzo Ulug‘bek groups, teacher Jurabek Xushvaqtov). It runs the real product screens and business rules on a tiny in-memory TypeScript store:

- no database engine, no WebAssembly: the whole app is a few hundred KB gzipped and opens in under a second, also on low-memory phones;
- the test centre is generated in the browser from the name lists (no data files);
- data is saved in this browser's localStorage, rebuilt every day (or via the user menu → "Test ma’lumotlarini tiklash").

## What is different from the full version

| Full version (Next.js + Supabase) | This demo |
| --- | --- |
| Accounts, sign-in, several centres | One director, no sign-in |
| Telegram notifications, Click / Payme checkout | Shown as "not connected" |
| Excel import and .xlsx export | Import is off, export is CSV |
| Shared data on the server | Data lives only in your browser |


## Run locally

```bash
pnpm install
pnpm build          # static export to out/
```

Serve `out/` under `/ziyo-os-demo/` (for example: `mkdir -p site && ln -s ../out site/ziyo-os-demo && cd site && python3 -m http.server`).
