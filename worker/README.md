# Tolle Képbarkács – Cloudflare Worker

A `worker.js` adja a Képbarkács belépését (e-mail + jelszó), a felhasználókezelést, a Nano Banana (Gemini) képgenerálást és a csapat közös képtárát. Az API-kulcs csak a Workerben van, a weboldalon nincs.

## Beállítás

1. Cloudflare → Storage & databases → KV → új namespace: `tolle-kepbarkacs`.
2. Workers & Pages → Create → Hello World → név: `tolle-kepbarkacs` → Deploy → Edit code → a `worker.js` tartalma → Deploy.
3. A Worker → Settings → Bindings → KV namespace: változónév `DB`, namespace `tolle-kepbarkacs`.
4. Settings → Variables and Secrets:
   - `ADMIN_EMAIL` (Text): a főadmin e-mail-címe
   - `ADMIN_PASSWORD` (Secret): a főadmin jelszava
   - `GEMINI_API_KEY` (Secret): Google AI Studio kulcs (fizetős projekt kell)
   - opcionális: `MODEL_FAST` (alap `gemini-2.5-flash-image`), `MODEL_PRO` (alap `gemini-3-pro-image`), `MONTHLY_LIMIT` (alap 200 generálás/fő/hó a nem admin felhasználóknak), `ALLOWED_ORIGINS` (alap `https://tolle.douplademo.com`)
5. A Worker címét az `index.html` `API` konstansa tartalmazza.

A további felhasználókat a főadmin a Képbarkácsban, a Felhasználók gombbal veszi fel. A jelszavakat a Worker sóval és titkos kulccsal hashelve tárolja a KV-ban.
