// Tolle Képbarkács – Cloudflare Worker
// Belépés (e-mail + jelszó), felhasználókezelés, Nano Banana (Gemini) képgenerálás
// és közös képtár. Az API-kulcs csak itt, a Worker titkos változójában van.
//
// Beállítás (Cloudflare → Worker → Settings):
//   KV binding        DB              (KV namespace, pl. "tolle-kepbarkacs")
//   GEMINI_API_KEY    Secret          Google AI Studio kulcs
//   ADMIN_EMAIL       Text            a főadmin e-mail-címe
//   ADMIN_PASSWORD    Secret          a főadmin jelszava
//   MODEL_FAST        Text (opc.)     alap: gemini-2.5-flash-image
//   MODEL_PRO         Text (opc.)     alap: gemini-3-pro-image
//   MONTHLY_LIMIT     Text (opc.)     generálás / fő / hó a nem admin felhasználóknak, alap: 200
//   ALLOWED_ORIGINS   Text (opc.)     vesszővel; alap: https://tolle.douplademo.com

const DEFAULT_ORIGINS = "https://tolle.douplademo.com";
const DEFAULT_FAST = "gemini-2.5-flash-image";
const DEFAULT_PRO = "gemini-3-pro-image";
const TOKEN_DAYS = 30;
const MAX_REF_CHARS = 9 * 1024 * 1024;
const MAX_UPLOAD = 6 * 1024 * 1024;
const ASPECTS = ["1:1", "4:5", "3:4", "2:3", "9:16", "16:9", "3:2", "4:3", "5:4"];

const BRAND =
  "Photorealistic lifestyle and food photography for Tolle, a Hungarian dairy brand (milk and Trappista cheese). " +
  "Warm natural daylight, appetizing and honest, modern but homey Hungarian home kitchen (warm natural oak wood surfaces, pale muted sage green cabinets, cream and off-white walls, a small plant, very subtle gold detail), not minimalist, not rustic, no old-fashioned items such as enamel pots or checkered cloth, or a bright modern shop, outdoor picnic or wine-festival scenes are welcome, " +
  "soft non-saturated palette: off-white, cream, beige, pale sage green, deep navy and light blue only as small accents, " +
  "editorial quality, natural colors, shallow depth of field. " +
  "Strictly no text, captions, watermarks or extra logos added to the image. No children in the image. " +
  "Keep some calm, uncluttered space where advertising text can later be placed. ";
const PRODUCT_REF =
  "The attached image is the exact retail packaging of PRODUCT. Place this exact package naturally and clearly visible in the scene, " +
  "standing upright at a realistic size. Keep its shape, colors, label layout, logo and printed text exactly as in the reference; " +
  "do not redesign, rename or invent packaging, and do not add other branded products. ";

// ---------- segédek ----------
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = (s) => b64u(enc.encode(s));
const fromB64u = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const rid = (n = 12) => hex(crypto.getRandomValues(new Uint8Array(n)));
const normEmail = (e) => String(e || "").trim().toLowerCase();
const month = () => new Date().toISOString().slice(0, 7);

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function cors(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map((s) => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Prompt, X-Aspect, X-Quality, X-Prod, X-Prod-Id, X-Name, X-Thumb-Len, X-W, X-H, X-Model",
    "Access-Control-Expose-Headers": "X-Model",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
const json = (body, status, h) => new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json; charset=utf-8" } });

async function secret(env) {
  let s = await env.DB.get("cfg:secret");
  if (!s) { s = rid(32); await env.DB.put("cfg:secret", s); }
  return s;
}
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(msg));
}
async function hashPw(env, salt, pw) { return hex(await hmac(await secret(env), "pw:" + salt + ":" + pw)); }
async function makeToken(env, user) {
  const body = b64uStr(JSON.stringify({ e: user.email, n: user.name || "", r: user.role, x: Date.now() + TOKEN_DAYS * 864e5 }));
  return body + "." + b64u(await hmac(await secret(env), "tok:" + body));
}
async function readToken(env, tok) {
  if (!tok || tok.indexOf(".") < 0) return null;
  const [body, sig] = tok.split(".");
  const want = b64u(await hmac(await secret(env), "tok:" + body));
  if (!safeEqual(sig, want)) return null;
  let p; try { p = JSON.parse(fromB64u(body)); } catch { return null; }
  if (!p.x || p.x < Date.now()) return null;
  if (p.r !== "admin" || !isRootAdmin(env, p.e)) {
    const u = await env.DB.get("u:" + p.e, "json"); // törölt / letiltott felhasználó azonnal kiesik
    if (!u) return null;
    p.r = u.role; p.n = u.name || "";
  }
  return { email: p.e, name: p.n, role: p.r };
}
const isRootAdmin = (env, email) => !!env.ADMIN_EMAIL && normEmail(env.ADMIN_EMAIL) === email;
const pub = (u) => ({ email: u.email, name: u.name || "", role: u.role, created: u.created || 0 });

async function getIndex(env) { return (await env.DB.get("idx:images", "json")) || []; }
async function putIndex(env, list) { await env.DB.put("idx:images", JSON.stringify(list.slice(0, 2000))); }

// ---------- kérések ----------
export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (!env.DB) return json({ error: "Hiányzik a DB (KV) kötés a Workerből." }, 500, h);
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    try {
      // --- belépés ---
      if (path === "/login" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        const email = normEmail(b.email), pw = String(b.password || "");
        if (!email || !pw) return json({ error: "Add meg az e-mail-címet és a jelszót." }, 400, h);
        const fk = "fail:" + email, fails = +((await env.DB.get(fk)) || 0);
        if (fails >= 8) return json({ error: "Túl sok hibás próbálkozás. Próbáld újra 15 perc múlva." }, 429, h);
        let user = null;
        if (isRootAdmin(env, email) && env.ADMIN_PASSWORD && safeEqual(pw, env.ADMIN_PASSWORD)) {
          user = { email, name: (await env.DB.get("u:" + email, "json"))?.name || "Admin", role: "admin" };
        } else {
          const u = await env.DB.get("u:" + email, "json");
          if (u && safeEqual(await hashPw(env, u.salt, pw), u.hash)) user = u;
        }
        if (!user) {
          await env.DB.put(fk, String(fails + 1), { expirationTtl: 900 });
          return json({ error: "Hibás e-mail-cím vagy jelszó." }, 401, h);
        }
        return json({ token: await makeToken(env, user), user: pub(user) }, 200, h);
      }

      // képfájl: a tokent query-ben is elfogadjuk, mert az <img> nem küld fejlécet
      const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "") || url.searchParams.get("t") || "";
      const me = await readToken(env, tok);
      if (!me) return json({ error: "Jelentkezz be újra." }, 401, h);
      const admin = me.role === "admin";

      if (path === "/me") return json({ user: me }, 200, h);

      // --- felhasználók ---
      if (path === "/users" && req.method === "GET") {
        if (!admin) return json({ error: "Nincs jogosultságod." }, 403, h);
        const list = await env.DB.list({ prefix: "u:" });
        const m = month(), out = [];
        for (const k of list.keys) {
          const u = await env.DB.get(k.name, "json"); if (!u) continue;
          const used = +((await env.DB.get("use:" + m + ":" + u.email)) || 0);
          out.push({ ...pub(u), used });
        }
        if (env.ADMIN_EMAIL && !out.some((u) => u.email === normEmail(env.ADMIN_EMAIL))) {
          out.unshift({ email: normEmail(env.ADMIN_EMAIL), name: "Főadmin", role: "admin", root: true, used: +((await env.DB.get("use:" + m + ":" + normEmail(env.ADMIN_EMAIL))) || 0) });
        }
        out.forEach((u) => { if (isRootAdmin(env, u.email)) u.root = true; });
        return json({ users: out, limit: +(env.MONTHLY_LIMIT || 200) }, 200, h);
      }
      if (path === "/users" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        const email = normEmail(b.email);
        const self = email === me.email;
        if (!admin && !(self && b.password && !b.role && !b.name)) return json({ error: "Nincs jogosultságod." }, 403, h);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Érvénytelen e-mail-cím." }, 400, h);
        if (isRootAdmin(env, email) && b.password) return json({ error: "A főadmin jelszavát a Cloudflare-ben (ADMIN_PASSWORD) lehet módosítani." }, 400, h);
        const old = await env.DB.get("u:" + email, "json");
        if (!old && !b.password) return json({ error: "Új felhasználóhoz jelszó kell." }, 400, h);
        if (b.password && String(b.password).length < 8) return json({ error: "A jelszó legalább 8 karakter legyen." }, 400, h);
        const u = old || { email, created: Date.now() };
        if (admin) {
          if (typeof b.name === "string") u.name = b.name.trim().slice(0, 80);
          u.role = b.role === "admin" ? "admin" : (b.role === "user" ? "user" : (u.role || "user"));
        }
        if (b.password) { u.salt = rid(16); u.hash = await hashPw(env, u.salt, String(b.password)); }
        await env.DB.put("u:" + email, JSON.stringify(u));
        await env.DB.delete("fail:" + email);
        return json({ user: pub(u) }, 200, h);
      }
      if (path === "/users" && req.method === "DELETE") {
        if (!admin) return json({ error: "Nincs jogosultságod." }, 403, h);
        const email = normEmail(url.searchParams.get("email"));
        if (email === me.email) return json({ error: "Saját magadat nem törölheted." }, 400, h);
        await env.DB.delete("u:" + email);
        return json({ ok: true }, 200, h);
      }

      // --- képgenerálás (Nano Banana) ---
      if (path === "/generate" && req.method === "POST") {
        if (!env.GEMINI_API_KEY) return json({ error: "Hiányzik a GEMINI_API_KEY a Workerből." }, 500, h);
        const m = month(), uk = "use:" + m + ":" + me.email, used = +((await env.DB.get(uk)) || 0);
        const limit = +(env.MONTHLY_LIMIT || 200);
        if (!admin && used >= limit) return json({ error: `Elérted a havi ${limit} generálást. Szólj az adminnak.` }, 429, h);
        let prompt = ""; try { prompt = decodeURIComponent(req.headers.get("X-Prompt") || "").replace(/[\r\n]+/g, " ").slice(0, 800); } catch {}
        let prod = ""; try { prod = decodeURIComponent(req.headers.get("X-Prod") || "").replace(/[^\p{L}\p{N} ,.%\-]/gu, "").slice(0, 60); } catch {}
        if (!prompt) return json({ error: "Írd le, milyen kép legyen." }, 400, h);
        const aspect = ASPECTS.includes(req.headers.get("X-Aspect")) ? req.headers.get("X-Aspect") : "4:5";
        const pro = req.headers.get("X-Quality") === "pro";
        const model = pro ? (env.MODEL_PRO || DEFAULT_PRO) : (env.MODEL_FAST || DEFAULT_FAST);

        // törzs: soronként "mime;base64". Nem parse-oljuk JSON-ként, így kevés CPU kell.
        const raw = await req.text();
        if (raw.length > MAX_REF_CHARS || raw.indexOf('"') !== -1 || raw.indexOf("\\") !== -1) return json({ error: "Túl nagy vagy hibás referenciakép." }, 400, h);
        const parts = [];
        for (const line of raw ? raw.split("\n") : []) {
          const i = line.indexOf(";");
          const mime = line.slice(0, i);
          if (i < 0 || !["image/png", "image/jpeg", "image/webp"].includes(mime)) continue;
          parts.push('{"inline_data":{"mime_type":"' + mime + '","data":"' + line.slice(i + 1) + '"}}');
          if (parts.length >= 3) break;
        }
        const text = BRAND + (parts.length && prod ? PRODUCT_REF.replace("PRODUCT", "Tolle " + prod) : "") + "Scene: " + prompt;
        parts.push('{"text":' + JSON.stringify(text) + "}");
        const imgCfg = pro ? '{"aspectRatio":"' + aspect + '","imageSize":"2K"}' : '{"aspectRatio":"' + aspect + '"}';
        const payload = '{"contents":[{"role":"user","parts":[' + parts.join(",") + ']}],"generationConfig":{"responseModalities":["IMAGE"],"imageConfig":' + imgCfg + "}}";
        const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: payload,
        });
        if (g.ok) await env.DB.put(uk, String(used + 1), { expirationTtl: 60 * 60 * 24 * 70 });
        // a választ változatlanul továbbadjuk; a böngésző bontja ki a képet
        return new Response(g.body, { status: g.status, headers: { ...h, "Content-Type": "application/json; charset=utf-8", "X-Model": model } });
      }

      // --- közös képtár ---
      if (path === "/images" && req.method === "GET") return json({ images: await getIndex(env) }, 200, h);
      if (path === "/images" && req.method === "POST") {
        const buf = await req.arrayBuffer();
        const tl = +(req.headers.get("X-Thumb-Len") || 0);
        if (!buf.byteLength || buf.byteLength > MAX_UPLOAD || tl <= 0 || tl >= buf.byteLength) return json({ error: "Hibás képfeltöltés." }, 400, h);
        const id = Date.now().toString(36) + rid(4);
        const dec = (n) => { try { return decodeURIComponent(req.headers.get(n) || ""); } catch { return ""; } };
        const meta = {
          id, by: me.email, byName: me.name || "", ts: Date.now(),
          name: dec("X-Name").slice(0, 80) || "Generált kép",
          prod: (req.headers.get("X-Prod-Id") || "").replace(/[^a-z0-9]/gi, "").slice(0, 20),
          prompt: dec("X-Prompt").slice(0, 800),
          model: (req.headers.get("X-Model") || "").slice(0, 60),
          w: +(req.headers.get("X-W") || 0), h: +(req.headers.get("X-H") || 0),
        };
        await env.DB.put("img:" + id + ":t", buf.slice(0, tl));
        await env.DB.put("img:" + id, buf.slice(tl));
        const list = await getIndex(env); list.unshift(meta); await putIndex(env, list);
        return json({ image: meta }, 200, h);
      }
      if (path === "/images" && req.method === "DELETE") {
        const id = (url.searchParams.get("id") || "").replace(/[^a-z0-9]/gi, "");
        const list = await getIndex(env), it = list.find((x) => x.id === id);
        if (!it) return json({ error: "Nincs ilyen kép." }, 404, h);
        if (!admin && it.by !== me.email) return json({ error: "Csak a saját képedet törölheted." }, 403, h);
        await env.DB.delete("img:" + id); await env.DB.delete("img:" + id + ":t");
        await putIndex(env, list.filter((x) => x.id !== id));
        return json({ ok: true }, 200, h);
      }
      const mi = path.match(/^\/img\/([a-z0-9]+)$/i);
      if (mi && req.method === "GET") {
        const thumb = url.searchParams.get("s") === "t";
        const body = await env.DB.get("img:" + mi[1] + (thumb ? ":t" : ""), "stream");
        if (!body) return json({ error: "Nincs ilyen kép." }, 404, h);
        return new Response(body, { headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=604800" } });
      }

      return json({ error: "Ismeretlen kérés." }, 404, h);
    } catch (e) {
      return json({ error: "Szerverhiba: " + (e && e.message ? e.message : e) }, 500, h);
    }
  },
};
