# digital.oxu.uz xaritasi (2026-12-10)

Owner's roles: Fuqaro (joriy), O'qituvchi, Xodim, Kitobxon. Every page below was read with GET only, from "Barcha xizmatlar".
Salary columns are never read (rule from PRODUCT.md).

## Already in the app

| Sahifa | Ilovada |
|---|---|
| `uqituvchi_dars_jadvali` | Jadval, Bugun |
| `uqituvchi_saqlanmagan_darslar` (86 rows) | Kutayotgan, Jadval |
| `mening_yuklamam` | Yuklama |
| `ilmiy/kpi_kabinet`, `ilmiy/kpi_natijalar` | Ilmiy KPI |
| `kpi/mening_reytingim`, `kpi/mening_kpi_oylar` (no money) | Ustama |
| `lms/modules/modullar`, `dashboard`, `lms/topics/*` | LMS (new) |
| `shaxsiy_ish_reja/reja` | Kutayotgan (reja yo'q bo'lsa ogohlantirish) |
| `ochiq_dars_elon` | Kutayotgan (bayonnoma yozilmagan) |
| `yuklama/mening` | Yuklama (qo'shimcha yuklama kartasi), LMS |
| `uqituvchi_fanlari`, `uqituvchi_fan_mavzulari` | LMS → "Fanlar: dastur va sillabus", Kutayotgan |
| `ilmiy/kpi_kabinet` (K, toifa, o'rin, Str.) | Ilmiy KPI → "Yashilga chiqish" |
| `menga_daxldor_hujjatlar` | Hujjatlar, Kutayotgan (14 kun ichidagi yangilari) |

Not read on purpose: `atrabotka_olish` is only a form that writes (student code → retake), no list;
`lms/modules/gradebook` is empty while modules have no students, so its row shape is unknown.

## Work pages not in the app yet, by priority

| # | Sahifa | Nima bor | Nima qilish kerak |
|---|---|---|---|
| 1 | `shaxsiy_ish_reja/reja` | "Bu o'quv yili uchun reja hali yaratilmagan" | Warning until it exists; then its items and deadlines |
| 2 | `ochiq_dars_elon`, `ochiq_dars_bayonnoma` | 6 announcements: kod, turi, sana, para, fan, guruh, mavzu, manzil, holati, bayonnoma | Show in Jadval/Ustama; warn when a held lesson has no bayonnoma; tie to the ustama item "Ochiq dars o'tkazish" |
| 3 | `yuklama/mening` (Qo'shimcha yuklamalarim) | 19 bands: limit, tasdiqlangan, kafedrada; works list | Part of Yuklama: what is approved, what is left under each limit |
| 4 | `uqituvchi_fanlari` (Pedagog fanlari) | 2 subjects: resources, o'quv reja, fan dastur, sillabus | Per subject: is there a syllabus and a programme; feeds LMS video planning |
| 5 | `uqituvchi_fan_mavzulari`, `uqituvchi_fan_reseurs` | topics and resources per subject (98 resources) | Topic list per subject for lesson plans and videos |
| 6 | `ilmiy/kpi_shakl34` | 3.4-shakl: published works report | Show / export with Ilmiy KPI |
| 7 | `atrabotka_olish` (Qayta o'zlashtirish) | retakes by session and student | Compare with the app's Qarzlar |
| 8 | `lms/modules/gradebook`, `chat_teacher` | grades per module, chat | Counts already come from the LMS dashboard; links |
| 9 | `menga_daxldor_hujjatlar` (8), `hujjatlarim` (20 types) | orders and documents addressed to me | New ones as notifications |
| 10 | `uqituvchi_kunlik_bandlik` | weekly availability calendar, empty | Warn if it must be filled |
| 11 | `akkreditatsiya/my_akkreditatsiya`, `zoom/yigilish/mening_yigilishlarim`, `ustoz-shogirt/mening_shogirtlarim` (0) | attestation documents, meetings, mentees | Low: show when not empty |
| 12 | `meyoriy_hujjatlar`, `otm_dars_vaqtlar` | regulations, para times | Links only |

## Not work, left out

Ta'lim yo'nalishlari, Imtihon uchun ariza, Mening arizalarim, Nomzod kabineti (vakansiya), Mening shartnomalarim,
Parolni / Rasmni yangilash, Moddiy boyliklar (0), Vizitka, Kutubxona, Audio-video kitoblar, Resurslarni izlash,
Fan adabiyotlari QR, Bilimni sinash, Yozma imtihonlarni baholash (needs the test centre's own login).
