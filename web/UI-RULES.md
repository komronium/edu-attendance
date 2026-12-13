# Ko'rinish qoidalari

Har sahifa shu qoidalar bo'yicha tekshiriladi. Ranglar, shriftlar va o'lchamlar `DESIGN.md` da. Bu fayl ulardan
qanday foydalanishni belgilaydi. Faqat ko'rinish haqida: ma'lumot va hisob-kitob bu qoidalar uchun o'zgarmaydi.

## 1. Bitta belgi komponenti

- Holat belgisi bitta: `badge(text, tone)`. Boshqa shaklda belgi yo'q (`chip`, `prog-pill`, `sem-pill`, `q-tag`,
  `room-tag` va hokazo shu komponentga keltiriladi).
- `tone` faqat to'rttadan biri: `ok`, `warn`, `bad`, `neutral`. Ikonka ixtiyoriy va tonga mos: ✓, soat, ⚠.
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
- Ko'k (`accent`) faqat bosiladigan narsa va fokus uchun, holat uchun emas.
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

- Izoh, sana oralig'i, fan nomi guruh ostida, manba: `text-muted` va `small` yoki `micro` o'lchamda.
- Kulrang matnning ichida qalin yoki rangli bo'lak bo'lmaydi. Holat bo'lsa, u belgiga chiqadi.

## 7. Har sahifada bitta asosiy harakat

- Sahifada bitta qora (`primary`) tugma. Boshqalari `secondary` yoki havola. Bir harakat ikki joyda
  takrorlanmaydi (masalan, "Davomatni tugatish").

## 8. Tor ekran (390px)

- Har sahifa o'z PR ida 390px kenglikda ham tuzatiladi. Oxirida faqat hamma sahifani umumiy tekshirish qoladi.
- Gorizontal aylantirish yo'q. Jadval tor ekranda ustunlarni yashiradi yoki kartochkaga aylanadi.
- So'z o'rtasidan bo'linmaydi. Uzun nom bitta qatorda `…` bilan qisqaradi, to'liq nomi `title` da.
