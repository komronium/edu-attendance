# Ko'rinish qoidalari

Har sahifa shu qoidalar bo'yicha tekshiriladi. Faqat ko'rinish haqida: ma'lumot, API, MCP va hisob-kitob
bu qoidalar uchun o'zgarmaydi.

Uslub: to'q, iliq, sokin va o'qishga qulay. Standart mavzu to'q: iliq to'q sahifa, undan to'qroq chap menyu,
bir pog'ona ochroq kartalar va xabar bloklari, juda nozik chegaralar, soya yo'q. Bitta urg'u rangi (iliq
terrakota), ajratilgan narsa (joriy menyu bandi, tanlangan tab) to'q mis fonda och shaftoli matn bilan,
qolgani iliq kulrang-jigarrang. Ochiq mavzu ham bor, rollari bir xil. Hech qaysi kompaniyaning logotipi, nomi
yoki brend ranglari nusxalanmaydi: faqat ruhi.

Joylashuv: chapda menyu (bo'limlar va qidiruv), o'rtada asosiy maydon, kerak bo'lsa o'ngda panel (Bugun,
Kutayotgan). 820px dan tor ekranda chap menyu yashirinadi: o'rniga yuqorida bitta qator (kundalik bo'limlar va
"Yana", qidiruv ham "Yana" ichida).

## 0. Dizayn tokenlari

Har rang, shrift, o'lcham va davomiylik `web/css/tokens.css` dagi CSS o'zgaruvchisidan olinadi. `app.css` da
yangi `#rrggbb`, `px` shrift o'lchami yoki `ms` yozilmaydi. Istisno: Sozlamalardagi mavzu namunasi
(`.tt-pane`, har mavzuni o'z ranglarida ko'rsatadi) va oflayn sahifa (`sw.js`, CSS yuklanmaydi).

### Ranglar

| Token | Tungi (standart) | Kunduzgi | Nima uchun |
|---|---|---|---|
| `--bg-shell`, `--bg-canvas` | `#1F1E1D` | `#FAF9F5` | sahifa foni (iliq) |
| `--bg-sidebar` | `#1A1918` | `#F3F1EB` | chap menyu, sahifadan bir pog'ona to'qroq |
| `--bg-surface` | `#2B2A28` | `#FFFFFF` | karta, xabar bloki, maydon, menyu |
| `--bg-subtle` | `#262523` | `#F4F2EC` | karta ichidagi sokin qism |
| `--bg-sunk` | `#1A1918` | `#EFECE5` | chiziq (meter) izi, chuqur joy |
| `--bg-hover` | `#2F2E2B` | `#EFECE5` | hover |
| `--bg-selected` | `#6B3423` | `#F6E3D8` | ajratilgan narsa: joriy menyu bandi, tanlangan tab (mis tusi) |
| `--fg-selected` | `#F3C2A6` | `#6B3423` | uning ustidagi matn (och shaftoli; 6.1:1 / 7.9:1) |
| `--border-subtle` | `#33322F` | `#EEEBE4` | karta ichidagi ajratgich |
| `--border-frame` | `#3A3836` | `#E6E2D9` | karta chegarasi (1px) |
| `--border-strong` | `#4A4845` | `#D9D3C8` | tugma chegarasi |
| `--border-control` | `#7A756D` | `#8F877C` | maydon chegarasi hoverda (3:1) |
| `--text-primary` | `#ECE9E2` | `#28251F` | asosiy matn |
| `--text-secondary`, `--text-muted` | `#A8A39A` | `#4B463F` / `#69625A` | ikkinchi darajali matn, izoh |
| `--accent` | `#DB8460` | `#A94F24` | urg'u: havola, fokus, asosiy tugma |
| `--accent-hover` | `#E69A7A` | `#8F421E` | asosiy tugma hoverda |
| `--accent-text` | `#1F1E1D` | `#FFFFFF` | urg'u ustidagi matn (5.9:1 / 5.5:1) |
| `--c1` … `--c8` | | | fan rangi (2-qoida) |

To'rt ton (`--tone-{ok,warn,bad,neutral}-{fg,bg,border,bar}`):

| Ton | fg tungi | bg tungi | fg kunduzgi | bg kunduzgi |
|---|---|---|---|---|
| `ok` | `#86C796` | `#233026` | `#2B6A3C` | `#EDF5EE` |
| `warn` | `#E2B45C` | `#33291A` | `#8A5200` | `#FBF2DC` |
| `bad` | `#F2948A` | `#3A2320` | `#B0281F` | `#FCEEEC` |
| `neutral` | `--text-secondary` | `--bg-subtle` | `--text-secondary` | `--bg-subtle` |

Kontrast WCAG AA: matn 4.5:1 (yirik matn 3:1), boshqaruv chegarasi va ikonka 3:1. Yuqoridagi juftlar
tekshirilgan (masalan, tungi kartada `--text-secondary` 5.7:1, `--accent` 5.1:1; kunduzgi kartada
`--text-muted` 6.0:1). `scripts/e2e.mjs` har sahifani ikkala mavzuda 360, 390, 768, 1280 va 1440px da
o'lchaydi.

### Shriftlar

- Sarlavhalar (`h1`, `h2`), ilova nomi va hisobot sahifasining bosh raqami (Yuklama foizi, Ustama foizi,
  KPI bali, Bugundagi qisqa raqamlar): `--font-serif`, **Source Serif 4**, 600, tabular.
- Matn va raqamlar: `--font`. Qurilmada o'rnatilgan bo'lsa **Anthropic Sans Text** (egasining tanlovi;
  tizim shrifti, faylini repoga qo'shmaymiz va serverdan bermaymiz: litsenziyasi bizniki emas), aks holda
  **Inter**. Og'irliklar 400/500/600 (va 700); Anthropic Sans Text ning Light, Regular, Medium, Semibold va
  Bold yuzlari o'rnatilgan, shuning uchun qalin chizilmaydi (`font-synthesis: none`).
- Inter va Source Serif 4 o'zimizda (`web/fonts/*.woff2`, OFL, `LICENSE-*.txt`), CDN emas. Faqat latin va latin-ext:
  o'zbekcha `oʻ`, `gʻ` va `ʼ` shu ichida.
- Raqamlar tabular (`tabular-nums`): jadval ustuni, son, vaqt, katta ko'rsatkich (`.num`, `.figure`,
  `.count`, `time`). Oddiy matnga emas: Inter da tabular sozlama chiziqchani ham kengaytiradi.

| Token | O'lcham | Qayerda |
|---|---|---|
| `--t-title` | 2rem (32px) | `h1`, serif |
| `--t-stat` | 1.5rem | katta raqam |
| `--t-head` | 1.1875rem (19px) | `h2`, serif |
| `--t-body` | 1rem | matn |
| `--t-small` | .9375rem | menyu, tugma |
| `--t-label` | .875rem | yorliq, izoh |
| `--t-micro` | .8125rem | eng kichik; undan kichik yo'q |

### O'lchamlar

- Bo'sh joy 8px tizimida: `--s2` 8, `--s3` 12, `--s4` 16, `--s5`/`--s6` 24, `--s7` 32, `--s8` 48.
  `--s1` (4px) faqat tugma yoki belgi ichida.
- Karta ichi: `--pad`, kompyuterda 24px, telefonda 16px. Kartalar orasi 24px.
- Burchak: tugma va maydon `--r-sm` 12px, karta va xabar bloki `--r-lg` 16px, tab va belgi `--r-full`.
- Ajratilgan blok: Bugun sahifasidagi joriy dars (`.focus-deck`) mis fonda (`--hl-*`), joriy menyu bandi
  kabi. Sahifada bunday blok bittadan ortiq bo'lmaydi.
- Jadvalda bugungi sana raqami mis "pill" (`--bg-selected` / `--fg-selected`), ustun o'zi faqat
  `--bg-subtle`. Hafta almashtirgich ham pill. Fan rangi faqat kartaning chap qirrasi va nuqta.
- Ro'yxat bandlari (Navbat, Kutayotgan) alohida "xabar bloki": `--bg-subtle` fon, 1px chegara, `--r-md`.
  Ustidagi pill tablar (Hammasi / Shoshilinch / Keyinroq) faqat ko'rsatilganini saralaydi, ro'yxatni emas.
- Tablar yumaloq "pill": oddiy so'zlar qatori, tanlangani `--bg-selected` fonda `--fg-selected` matn bilan
  (`.subnav`, `.seg`). Tag chiziq bilan tab yo'q.
- Tugma balandligi: `--h-sm` 32, `--h-md` 40, `--h-lg` 44px. Telefonda bosiladigan joy kamida 44px.
- Chegara har doim 1px. Soya yo'q; faqat sahifa ustida suzadigan narsa (dialog, menyu, toast) ajralib turishi
  uchun `--shadow-overlay`. Karta, tugma va tabda soya yo'q.

### Harakat

- Faqat fade yoki qisqa slide: `--dur-fast` 150ms (hover, rang), `--dur` 180ms (paydo bo'lish).
- `prefers-reduced-motion: reduce` da hech narsa qimirlamaydi.
- Yagona aylanuvchi narsa: sinxronlash vaqtidagi tugma ikonkasi. U ham reduced-motion da to'xtaydi.

### Ikonkalar

- Bitta to'plam: **Lucide** (ISC, `web/icons/LICENSE-Lucide.txt`), 24×24, `stroke-width` 2 (menyuda 1.8),
  `currentColor`. `app.js` dagi `ICONS` va `index.html` dagi SVG lar shu to'plamdan nusxalangan, tashqaridan
  yuklanmaydi.
- Emoji yo'q. Boshqa to'plamdan ikonka qo'shilmaydi: kerak bo'lsa, Lucide dan olinadi.

### Mavzular

- Standart: Tungi. Sozlamalarda uchta tanlov: Tungi (standart), Kunduzgi, Avto (`prefers-color-scheme`
  bo'yicha). `theme.js` birinchi chizishdan oldin `data-theme` ni qo'yadi.
- Tungi mavzu faqat `tokens.css` dagi `:root[data-theme="dark"]` qiymatlari. Komponentda alohida tungi
  qoida yozilmaydi.

## 1. Bitta belgi komponenti

- Holat belgisi bitta: `badge(text, tone)`. Boshqa shaklda belgi yo'q (`chip`, `prog-pill`, `sem-pill`, `q-tag`,
  `room-tag` va hokazo shu komponentga keltiriladi).
- `tone` faqat to'rttadan biri: `ok`, `warn`, `bad`, `neutral`. Ikonka ixtiyoriy va tonga mos: ✓, soat, ⚠
  (Lucide `check`, `clock`, `triangle-alert`).
- Belgi holatni aytadi, ma'lumotni emas. Sana, xona, guruh, raqam belgiga solinmaydi, oddiy matn bo'ladi.
- Bir qatorda eng ko'pi bitta belgi. Ikkinchi holat bo'lsa, u kulrang izohga o'tadi.
- Bir xil holat hamma sahifada bir xil so'z va bir xil tonda: "Tasdiqlangan" har joyda `ok`, "Kutilmoqda"
  har joyda `neutral`.

## 2. Rang faqat holat uchun

| Ton | Ma'nosi | Qachon |
|---|---|---|
| `ok` | yaxshi | bajarilgan, tasdiqlangan, rejada yoki oldinda |
| `warn` | ogohlantirish | muddat yaqin, rejadan biroz orqada, tekshirish kerak |
| `bad` | xavf | muddati o'tgan, jarima, davomat olinmagan, ancha orqada |
| `neutral` | holat yo'q | ma'lumot, kutilmoqda, hali boshlanmagan |

- Chiziq (progress), raqam va belgining rangi shu to'rt tondan olinadi va holatni bildiradi.
- Fan rangi faqat fanni tanitish uchun: fan nomi oldidagi kichik nuqta va Jadval kartochkasining chap chetidagi
  3–4px chiziq. Kartochka foni, chiziq (progress), raqam yoki belgiga fan rangi berilmaydi.
- Urg'u rangi (`--accent`, terrakota) faqat bosiladigan narsa va fokus uchun, ajratish rangi
  (`--bg-selected`, mis) faqat joriy band va tanlangan tab uchun. Ikkalasi ham holat emas, `bad` ning
  qizilidan alohida: qizil faqat xavf.
- Har ogohlantirish qizil emas. Bir ro'yxatda hammasi `bad` bo'lsa, eng muhimi ajralmay qoladi.

## 3. Raqamlar

- Jadval ustunidagi raqam o'ngga tekis va `font-variant-numeric: tabular-nums` bilan. Ustun sarlavhasi ham
  o'ngga tekis.
- Bir ustunda bir xil aniqlik: hammasi butun yoki hammasi bitta kasr (`55.2`). `6.00` emas, `6`.
- Ishora faqat farq ustunida: `+2.9` / `−1.1` (minus belgisi `−`), nol `0`. Farqning rangi tondan olinadi:
  oldinda `ok`, biroz orqada `warn`, ancha orqada `bad`, nol `neutral`. Chegaralar har sahifada bir xil.
- Yuklama chegaralari (`paceTone`, `deltaTone` app.js da): 1 paradan (2 soat) kam farq rejada: chiziq `ok`,
  farq raqami `neutral`. 1–3 para (2–6 soat) orqada `warn`, undan ko'p `bad`. 1 paradan ko'p oldinda `ok`.
- Taxminiy son `~` bilan bitta shaklda: `~326`.

## 4. Birlik

- Har ustun yoki ko'rsatkichda birlik bor: sarlavhada (`Reja, soat`) yoki raqam yonida kulrangda (`108 soat`).
  Bir ustunda ikkalasi birga emas.
- Foiz ham birlik: ustun nomida `%` yoki har raqamda `%`, ikkalasi birga emas.
- Qisqartma bir xil: `soat` (`s` emas), `ta dars`, `ta talaba`.

## 5. Bir qatorda bitta asosiy ma'lumot

- Har qatorda bitta qalin yoki yirik narsa bo'ladi: shu qator nima haqida ekanini aytadigan narsa.
- Bir ma'lumot bir marta ko'rsatiladi. Foiz va chiziq bir narsani aytsa, faqat bittasi qoladi.
  "Qolgan" boshqa ustunlardan kelib chiqsa, takrorlanmaydi.
- O'zgartirilgan qiymat (masalan, reja 22 → 16) izohsiz ustidan chizib ko'rsatilmaydi: yangi qiymat ko'rinadi,
  sababi va eski qiymati kulrang izohda yoki `title` da turadi.

## 6. Ikkinchi darajali narsa kulrang va kichik

- Izoh, sana oralig'i, fan nomi guruh ostida, manba: `--text-muted` va `--t-label` yoki `--t-micro` o'lchamda.
- Kulrang matnning ichida qalin yoki rangli bo'lak bo'lmaydi. Holat bo'lsa, u belgiga chiqadi.

## 7. Har sahifada bitta asosiy harakat

- Sahifada bitta asosiy (`primary`) tugma: urg'u rangida (`--accent`, matni `--accent-text`).
- Qolgan tugmalar sokin: ghost (foni yo'q, 1px chegara, hoverda `--bg-hover`) yoki `quiet` (chegarasiz) yoki
  havola. Xavfli harakat `danger` (qizil matn, foni yo'q).
- Bir harakat ikki joyda takrorlanmaydi (masalan, "Davomatni tugatish").

## 8. Tor ekran (360, 390, 768px)

- Har sahifa o'z PR ida 360, 390 va 768px kenglikda ham tuzatiladi. Oxirida faqat hamma sahifani umumiy
  tekshirish qoladi.
- Gorizontal aylantirish yo'q. Jadval tor ekranda ustunlarni yashiradi yoki kartochkaga aylanadi.
- So'z o'rtasidan bo'linmaydi. Uzun nom bitta qatorda `…` bilan qisqaradi, to'liq nomi `title` da.
