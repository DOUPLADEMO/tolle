# Tolle Képbarkács

Jelszóval védett, böngészős banner- és social-editor a Tolle (TolnaTej Zrt.) kampányaihoz. Készítette: DOUPLA Creative & Digital.

- Élő cím: https://tolle.douplademo.com
- 4 stílus × 21 méret (social + Google Display / hazai portálok), PNG/JPG és ZIP export
- A munka a böngészőben marad (localStorage), szerverre semmi nem töltődik fel

## Fájlok
- `index.html` – az editor
- `support.js` – a Claude Design komponens-runtime
- `assets/termek/` – csomagolásfotók, `assets/kepek/` – lifestyle/receptképek (OpenArt, Nano Banana Pro); m01–m20: 2026.12.10-i új mood (tölgy, zsályazöld, krém; piknik, bornap) a Vali-féle Pinterest-tábla alapján
- `wireframe/` – a tolle.hu átmeneti (max. 1 hónapos) oldalának wireframe-je: https://tolle.douplademo.com/wireframe/ (statikus HTML, noindex)
- `wireframe/design/` – ugyanez a Tolle A (Lovable) új designjával, működő HU/EN/RO váltóval (?lang=en, ?lang=ro): https://tolle.douplademo.com/wireframe/design/ – 2026.12.17: ügyfél-visszajelzés átvezetve (hírlevél ki, karácsonyi teaser, régi honlap linkje, Rólunk bővítve)
- `wireframe/design/jogi.html` – Cégadatok, Jognyilatkozat, Adatkezelési tájékoztató, Sütik (TERVEZET, jogi átnézés alatt)
- `assets/termek/thumb/` (640 px-es, a rácsban ezek töltődnek) és `assets/termek/full/` (eredeti felbontás): 43 db 3D termékmakett WebP-ben (q85, átlátszóság marad), a 2026.12.17-i PNG-zipből
- `wireframe/design/termekek.js` (43 termék: név HU/EN/RO, kategória, zsír%, 24 px-es előnézet) és `wireframe/design/lazyimg.js` (lazy loader: elmosott előnézet → kiélesedés, IntersectionObserver, max. 3 párhuzamos letöltés); a kártyára kattintva nagyító nyílik az eredeti felbontású képpel (nyilak, Esc, fókusz-kezelés; a `index.html` végén)
- `wireframe/fonts/` – saját tárhelyről töltött betűtípusok (Barlow, Barlow Condensed, Bitter; Google Fonts nélkül)
- `assets/kepek/xmas_packshot.jpg` – a karácsonyi film utolsó kockája (hero háttér); `assets/kepek/tolnatej_uzem.jpg` – a szekszárdi telephely légifotója a tolle.hu-ról (szekhaz.jpg), Topaz Standard (Low Resolution V2) hű nagyítással, 3:1 kivágás
- `hirlevel/karacsony-2026/` – karácsonyi hírlevél (2026.12.18.), Resend Broadcasthoz, feladó: info@tolnatej.hu
  - `email.html` – a beküldendő levél (táblás, inline stílus, 600 px, mobilon egyhasábos; Outlook-feltételekkel). A képek abszolút URL-lel innen töltődnek: https://tolle.douplademo.com/hirlevel/karacsony-2026/img/
  - `index.html` – nyilvános ügyfél-előnézet asztali/mobil váltóval: https://tolle.douplademo.com/hirlevel/karacsony-2026/ (noindex)
  - YouTube: https://youtu.be/DjnBX8hE7uw („Tolle XMAS 2026”), a videóképen és a gombon (2026.12.18.)
  - Leiratkozás: `{{{RESEND_UNSUBSCRIBE_URL}}}` (a Resend címzettenként tölti ki; Broadcast + Audience kell hozzá)
  - Feltétel: a tolnatej.hu domaint hitelesíteni kell a Resendben (SPF/DKIM DNS-rekordok, Tolnatej IT)
- `CNAME` – egyedi domain a GitHub Pages-hez

## Átmeneti oldal – belső jegyzetek (2026.12.17.)
- GVH: „a minőség változatlan” típusú abszolút állítás nincs az oldalon; helyette gondosság + ellenőrizhető tények (szekszárdi üzem, IFS Food). Erősebb állítás csak a Tolnatej írásos megerősítésével.
- Hero: teljes szélességű karácsonyi packshot, sötétkék átmenettel, hóeséssel (`.xmas-only`, januárban kikapcsolható). Hírlevél és e-mail-gyűjtés nincs.
- Régi honlap: link a bevezetőben és a láblécben, nyelvenként (`/`, `/en/`, `/ro/`). Az archív cím egyeztetendő (archiv.tolle.hu vagy tolle.hu/archiv) – IT: Réka. A régi URL-ek 301-gyel az archív megfelelő aloldalára.
- Videó: első látogatáskor 1,2 mp után egyszer magától felugrik (localStorage: tolle_vm_seen), utána csak a hero piros gombjával és a videóblokkal nyitható. Nyelvenként külön YouTube-videó, az azonosítók a `design/index.html` `YT` változójában: HU DjnBX8hE7uw, EN MJ-KvRUuzDA, RO rNb7O5XhIHU (2026.12.18.). Süti-hozzájárulás: első látogatáskor alul süti-sáv (Elfogadom / Csak a szükségesek / Beállítások; localStorage: tolle_ck_yt). Hozzájárulással a popup rögtön a YouTube-lejátszót tölti be (youtube-nocookie), nélküle a saját poszterkép jelenik meg lejátszás gombbal, és a gomb megnyomása számít hozzájárulásnak. Bezáráskor a videó leáll.
- Süti-beállítások: ablak a láblécből (és `./#sutik`); csak localStorage, követő süti nincs.
- Termékek: a demóban 43 termék (a nevek és kategóriák a csomagolás feliratából és a fájlnevekből készültek, az ügyfél hagyja jóvá; az „Új termékek” szűrő még üres). Kérdés az ügyfélnek: teljes kínálat vagy csak az új csomagolású termékek (+ a lista, mely termékek kapnak új dobozt).
- Rólunk: adatok a tolle.hu Cégtörténet/Márka oldaláról (1955, ~250 M liter/év, IFS Food, 2001) – Tolnatej ellenőrizze.
- Jogi oldal: hiányzó adatok sárgával (tárhelyszolgáltató, DPO, megőrzési idők, hatálybalépés). Átnézi: Lőrincz Vera.
- Nyelvek: HU/EN/RO; a román szöveget anyanyelvi lektor nézze át; a szlogen minden nyelven magyar – egyeztetendő. A jogi oldal egyelőre csak magyarul van.

## Régi honlap linkjei (2026.12.18.)
Az archiv.tolle.hu-nak még nincs DNS-rekordja, ezért minden régi-honlapos link (Régi honlap gombok, a Tolle fitt / Tolle gasztro / Porított termékek kategóriák HU/EN/RO-ban, a jogi oldal Tájékoztatók linkje) most a www.tolle.hu-ra mutat. Ha a tolle.hu átáll az új oldalra és a régi az archiv.tolle.hu-ra költözik: a `design/index.html`-ben az `ARCH` változót, a `design/jogi.html`-ben a Tájékoztatók linket kell átírni. Nyelvenkénti thumbnailek: `assets/kepek/xmas_thumb_{hu,en,ro}.jpg` (videóblokk és popup poszter).
