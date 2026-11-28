"use strict";
// Curated oral questions ("og'zaki savollar") and practical tasks ("masalalar") for each missed
// lesson topic, used on teacher-facing unpaid debt rows so students can be questioned on the spot.
(function (root) {

  const APOSTROPHES = /[ʻʼ'`‘’]/g;

  function normTopic(topic) {
    return String(topic || "")
      .replace(APOSTROPHES, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function topicKey(topic, sessionId) {
    const clean = normTopic(topic);
    return clean || ("session:" + (sessionId || 0));
  }

  const EMPTY_FALLBACK = {
    oral: [
      "Ushbu sanada darsda qaysi mavzu o'tilganini qisqacha tushuntirib bering.",
      "O'tilgan mavzuning asosiy tushunchasi yoki buyrug'i nimadan iborat?",
      "Amaliy mashg'ulotda qanday xatolarga ko'p yo'l qo'yiladi va ularni qanday tuzatish mumkin?",
      "Mavzuda o'rganilgan usul qaysi real vazifada qo'llanadi?",
    ],
    tasks: [
      "Shu dars konspekti asosida bitta kichik misol yozing va natijasini tushuntiring.",
      "O'qituvchi bergan kiruvchi qiymatlar bilan amaliy topshiriqni ko'rsatib bering.",
      "Mavzu bo'yicha sodda algoritm yoki hujjat namunasini 5 daqiqada tayyorlang.",
    ],
  };

  function genericPool(topic) {
    const t = String(topic || "").trim();
    return {
      oral: [
        "«" + t + "» mavzusining asosiy maqsadi va vazifasi nima?",
        "Bu mavzuda eng ko'p ishlatiladigan asosiy tushuncha yoki amallarni sanab bering.",
        "«" + t + "» bo'yicha ishlaganda qanday odatiy xato yuzaga kelishi mumkin?",
        "Oldingi mavzular bilan bu mavzuning bog'liqligi nimada?",
      ],
      tasks: [
        "«" + t + "» mavzusiga doir bitta sodda amaliy misol tuzing va natijasini ko'rsating.",
        "Kiritilgan ma'lumot asosida «" + t + "» usulini qo'llab qisqa yechim yozing.",
        "Tayyor namunani tahlil qilib, bir qismini shartga moslab o'zgartiring.",
      ],
    };
  }

  // Ordered from most specific (including MS Word / PowerPoint / Excel and sub-topics) to broader
  // categories so keywords like "ro'yxatlar" or "saralash" match the right discipline first.
  const BANK = [
    // ---------------------------------------------------------------- Office: MS Word
    {
      id: "word-format",
      match: ["hujjat yaratish va matnni formatlash"],
      oral: [
        "Shrift (Font) bo'limida qanday asosiy parametrlar sozlanadi?",
        "Saqlash (Save) va Boshqacha saqlash (Save As) buyruqlari orasida qanday farq bor?",
        "Qalin (Ctrl+B), kursiv (Ctrl+I) va tagiga chizish (Ctrl+U) tugmalari nima vazifa bajaradi?",
        "Format Painter (cho'tka) uskunasi matn bilan ishlashni qanday tezlashtiradi?",
      ],
      tasks: [
        "Sarlavhani Times New Roman, 16 pt, qalin va markazga tekislangan holda formatlang.",
        "Ikki xatboshi yozing va birining shrift uslubini Format Painter bilan ikkinchisiga ko'chiring.",
        "Hujjatni .docx formatida yangi nom bilan saqlang va matn rangini to'q ko'kka o'zgartiring.",
      ],
    },
    {
      id: "word-lists",
      match: ["xatboshilarni formatlash", "wordda xatboshilar"],
      oral: [
        "Abzas (Paragraph) tekislashning qanday to'rtta turi mavjud?",
        "Qatorlararo interval (Line Spacing) va abzas oldi/keyingi masofa nimasi bilan farqlanadi?",
        "Belgili (Bulleted) va raqamli (Numbered) ro'yxatlar qachon ishlatiladi?",
        "Birinchi qator chekinishi (First line indent) chizg'ichda qanday qo'yiladi?",
      ],
      tasks: [
        "5 ta fan nomidan iborat raqamli ro'yxat va uning ichida 2 ta kichik band yarating.",
        "Matn xatboshisini ikki chetdan tekislab (Justify), 1.5 qator interval va 1.25 sm chekinish bering.",
        "Belgili ro'yxat belgisini standart nuqtadan boshqa belgiga almashtiring.",
      ],
    },
    {
      id: "word-tables",
      match: ["wordda jadvallar"],
      oral: [
        "MS Word hujjatiga jadval qo'shishning nechta usuli bor?",
        "Kataklarni birlashtirish (Merge Cells) va bo'lish (Split Cells) qanday bajariladi?",
        "Jadvalga yangi qator yoki ustunni tez qo'shish uchun qaysi tugmalar ishlatiladi?",
        "Jadval chegaralari (Borders) va fon rangi (Shading) qaysi menyudan o'zgartiriladi?",
      ],
      tasks: [
        "4 ustun va 5 qatorli dars jadvali tuzib, birinchi qator kataklarini birlashtiring.",
        "Jadval sarlavhasiga yengil fon bering va ichidagi matnni markazga tekislang.",
        "Jadval oxiriga yana bitta qator qo'shib, tashqi chegarani qalinroq chiziq bilan ajrating.",
      ],
    },
    {
      id: "word-graphics",
      match: ["grafik obyektlar", "blok sxemalar"],
      oral: [
        "Shapes (Shakllar) va SmartArt vositalari bir-biridan nimasi bilan farq qiladi?",
        "Blok-sxemada oval, to'g'ri to'rtburchak va romb shakllari nimani anglatadi?",
        "Bir nechta shaklni bitta obyektga birlashtirish (Group) nima uchun kerak?",
        "Shakl ichiga matn yozish va yo'nalish strelkasini ulash qanday bajariladi?",
      ],
      tasks: [
        "Shart operatori (if-else) uchun Shapes orqali sodda blok-sxema chizing.",
        "Chizilgan barcha shakllarni guruhlab (Group), sahifa markaziga joylashtiring.",
        "SmartArt yordamida 3 bosqichli jarayon diagrammasini yarating.",
      ],
    },
    {
      id: "word-page",
      match: ["sahifa parametrlari", "rasmlar bilan ishlash", "kompleks rasmiylashtirish", "contest next round"],
      oral: [
        "Sahifa hoshiyalari (Margins) va yo'nalishi (Portrait / Landscape) qayerdan sozlanadi?",
        "Rasm atrofida matn joylashuvi (Wrap Text: Square, Tight, Behind Text) nima vazifa bajaradi?",
        "Kolontitul (Header / Footer) va sahifa raqami hujjatga qanday qo'shiladi?",
        "Mundarija (Table of Contents) avtomatik shakllanishi uchun sarlavhalarga nima beriladi?",
      ],
      tasks: [
        "Sahifa chetlarini chapdan 3 sm, qolgan tomonlardan 2 sm qilib sozlang va sahifa raqami qo'ying.",
        "Matnga rasm qo'shib, Wrap Text → Square qilib matn bilan chiroyli joylashtiring.",
        "2 ta sarlavhaga Heading 1 uslubini berib, hujjat boshiga avtomatik mundarija chiqaring.",
      ],
    },

    // ---------------------------------------------------------------- Office: MS PowerPoint
    {
      id: "ppt-transitions",
      match: ["taqdimot yaratish", "slaydlararo o tishlar", "slaydlararo otishlar"],
      oral: [
        "Yangi slayd qo'shish va slayd maketini (Layout) o'zgartirish qanday bajariladi?",
        "Slaydlararo o'tish (Transition) va animatsiya (Animation) orasidagi farq nima?",
        "Taqdimotni joriy slayddan yoki boshidan namoyish qilish tugmalari qaysilar (F5 / Shift+F5)?",
        "Slayd dizayni (Theme) hamma slaydlarga va bitta slaydga qanday qo'llanadi?",
      ],
      tasks: [
        "3 slayddan iborat taqdimot tuzib, har biriga mos Layout va bitta umumiy mavzu (Theme) bering.",
        "Slaydlar orasiga turli Transition qo'ying va vaqtini 1 soniyaga sozlang.",
        "Birinchi slayddagi asosiy sarlavha va muallif matnini kontrastli rang bilan bezating.",
      ],
    },
    {
      id: "ppt-anim",
      match: ["obyektlarni animatsiyalash"],
      oral: [
        "Animatsiyalarning 4 asosiy guruhi (Entrance, Emphasis, Exit, Motion Paths) qaysilar?",
        "Start: On Click, With Previous va After Previous sozlamalari nimani anglatadi?",
        "Animation Pane (Animatsiya paneli) nima uchun kerak?",
        "Bir obyektga ikkinchi animatsiya qo'shganda Add Animation tugmasi nega muhim?",
      ],
      tasks: [
        "Bitta slaydga kirish (Entrance) va harakat yo'li (Motion Path) animatsiyasini ketma-ket bering.",
        "Ikkinchi obyekt animatsiyasini birinchisidan keyin avtomatik (After Previous) ishga tushiring.",
        "Animation Pane orqali ikki obyektning chiqish tartibini o'zgartiring.",
      ],
    },
    {
      id: "ppt-links",
      match: ["giperhavolalar", "boshqaruv tugmalari"],
      oral: [
        "Giperhavola (Hyperlink) yordamida taqdimot ichida boshqa slaydga qanday o'tiladi?",
        "Action Buttons (Boshqaruv tugmalari) oddiy shakldan nimasi bilan farq qiladi?",
        "Taqdimotni Kiosk (faqat tugmalar bilan o'tadigan) rejimiga qo'yish nimaga xizmat qiladi?",
        "Tashqi veb-saytga yoki kompyuterdagi faylga havola qanday bog'lanadi?",
      ],
      tasks: [
        "Menyu slaydida 3 ta slaydga o'tadigan giperhavolali tugmalar yarating.",
        "Har bir ichki slaydga «Bosh menyuga qaytish» boshqaruv tugmasini qo'shing.",
        "Slayd bosilganda o'zi keyingisiga o'tmasligini (On Mouse Click o'chirilishini) sozlang.",
      ],
    },
    {
      id: "ppt-trigger",
      match: ["trigger"],
      oral: [
        "PowerPoint'da Trigger nima va interaktiv testda qanday ishlaydi?",
        "To'g'ri va noto'g'ri javob variantlari bosilganda turlicha reaksiya chiqarish qanday qilinadi?",
        "Selection Pane da obyektlarga nom berish nima uchun qulay?",
        "Bir marta bosilgan tugmani qayta ishlash yoki yashirish uchun qaysi animatsiya kerak?",
      ],
      tasks: [
        "1 ta savol va 3 ta javob tugmasidan iborat interaktiv test slaydi yasang.",
        "To'g'ri javob bosilganda «To'g'ri!» yozuvi, xato bosilganda «Qayta urining» chiqadigan Trigger qo'ying.",
        "Keyingi savolga o'tish uchun alohida boshqaruv tugmasi ulang.",
      ],
    },

    // ---------------------------------------------------------------- Office: MS Excel
    {
      id: "excel-sort",
      match: ["saralash va filtrlash"],
      oral: [
        "Excelda A→Z saralash va Custom Sort (bir nechta ustun bo'yicha saralash) qanday ishlaydi?",
        "AutoFilter (Filtr) yoqilganda jadvaldagi ma'lumotlarga nima bo'ladi — o'chadimi yoki yashirinadimi?",
        "Shartli formatlash (Conditional Formatting) nima uchun kerak?",
        "Matnli va sonli filtrlar orasida qanday imkoniyatlar farqi bor?",
      ],
      tasks: [
        "Talabalar ro'yxati jadvaliga Filter yoqib, faqat bahosi 4 dan yuqorilarni ko'rsating.",
        "Jadvalni avval guruh bo'yicha, keyin ism bo'yicha alifbo tartibida saralang.",
        "Ball ustunida 60 dan past qiymatlarni Conditional Formatting orqali qizil rangga bo'yang.",
      ],
    },
    {
      id: "excel-charts",
      match: ["diagrammalar"],
      oral: [
        "Ustunli (Column), doiraviy (Pie) va chiziqli (Line) diagrammalar qachon tanlanadi?",
        "Diagrammaning ma'lumotlar manbaini (Select Data) qanday o'zgartirish mumkin?",
        "Diagramma elementlari (sarlavha, afsona/Legend, qiymat yorliqlari) qayerdan qo'shiladi?",
        "Jadval qiymati o'zgarganda unga bog'langan diagramma nima bo'ladi?",
      ],
      tasks: [
        "5 ta oy va xarajat jadvalidan ustunli (Column) diagramma yarating.",
        "Diagrammaga sarlavha va ustunlar tepasiga son qiymatlarini (Data Labels) chiqaring.",
        "Ulushlarni ko'rsatish uchun shu ma'lumotlar asosida Pie (doiraviy) diagramma yasang.",
      ],
    },
    {
      id: "excel-basics",
      match: ["excel"],
      oral: [
        "Katak (Cell) manzili nima va nisbiy (A1) hamda absolyut ($A$1) murojaat farqi nimada?",
        "Excelda har qanday formula qaysi belgidan boshlanadi?",
        "SUM, AVERAGE, MIN, MAX va COUNT funksiyalari nimani hisoblaydi?",
        "Avtoto'ldirish (AutoFill) tutqichi yordamida ketma-ketlik yoki formula qanday ko'chiriladi?",
      ],
      tasks: [
        "5 ta mahsulot narxi va sonini kiritib, formula bilan jami summa va SUM() orqali umumiy yig'indini toping.",
        "AVERAGE, MIN va MAX funksiyalari bilan o'rtacha, eng kichik va eng katta qiymatni chiqaring.",
        "Bir katakdagi dollar kursini $B$1 ko'rinishida ishlatib, narxlarni so'mga o'giring.",
      ],
    },

    // ---------------------------------------------------------------- Python: loops & special algorithms (specific first)
    {
      id: "py-for-range",
      match: ["for sikli", "range funksiyasi", "range funksiyasining parametrlari"],
      oral: [
        "for sikli qachon ishlatiladi va range(n) nechidan nechigacha son beradi?",
        "range(start, stop, step) dagi 3 ta parametrning vazifasini ayting.",
        "stop qiymati range() natijasiga kiradimi yoki kirmaydimi?",
        "Kamayish tartibida (masalan 10 dan 1 gacha) range() qanday yoziladi?",
      ],
      tasks: [
        "1 dan 20 gacha bo'lgan barcha juft sonlarni range() qadami bilan ekranga chiqaring.",
        "10 dan 1 gacha teskari tartibda sanaydigan for sikli yozing.",
        "Foydalanuvchi kiritgan n soni uchun n ta «Salom» so'zini raqami bilan chiqaring.",
      ],
    },
    {
      id: "py-digits",
      match: ["sonning raqamlari"],
      oral: [
        "Sonning oxirgi raqamini olish (% 10) va oxirgi raqamini o'chirish (// 10) qanday ishlaydi?",
        "Son raqamlari sonini yoki yig'indisini topishda nega ko'pincha while n > 0 ishlatiladi?",
        "Kiritilgan son o'zgaruvchisini keyin ham ishlatish kerak bo'lsa, sikldan oldin nima qilish kerak?",
        "Sonni satrga o'girib raqamlarini olishning % 10 usulidan qanday farqi bor?",
      ],
      tasks: [
        "Berilgan natural sonning raqamlari yig'indisini hisoblovchi dastur yozing.",
        "Berilgan son ichida nechta juft raqam borligini sanab bering.",
        "Uch xonali sonni teskari yozilgan holda (masalan 472 -> 274) chiqaring.",
      ],
    },
    {
      id: "py-nested",
      match: ["ichma ich sikl", "shakllar hosil qilish"],
      oral: [
        "Ichma-ich siklda tashqi sikl 1 marta aylanganda ichki sikl necha marta ishlaydi?",
        "print('*', end='') dagi end='' parametri nima vazifa bajaradi?",
        "To'rtburchak va uchburchak yulduzcha shakllarini chiqarishda qaysi sikl qatorga, qaysisi ustunga javob beradi?",
        "2 o'lchovli jadval (masalan karra jadvali) chop etishda bo'sh print() qayerda yoziladi?",
      ],
      tasks: [
        "n x n o'lchamli yulduzchalardan (*) kvadrat chizing.",
        "1 dan n qatorgacha o'sib boruvchi sonli yoki * uchburchak chiqaring.",
        "1 dan 5 gacha bo'lgan sonlarning qisqa ko'paytirish jadvalini ekranga chiqaring.",
      ],
    },
    {
      id: "py-flag-break",
      match: ["bayroq usuli", "break operatori", "qidirish algoritmlari bayroq"],
      oral: [
        "Dasturlashda «bayroq» (flag) o'zgaruvchisi nima va odatda boshlang'ich qiymati qanday bo'ladi?",
        "break va continue operatorlari orasida qanday farq bor?",
        "Biror shart bajarilganini bilish uchun topildimi = True usuli nega qulay?",
        "Sikl break bilan to'xtagandan keyin uning else qismi ishlaydimi?",
      ],
      tasks: [
        "n ta kiritilgan son orasida manfiy son bor-yo'qligini bayroq (flag) yordamida aniqlang.",
        "Foydalanuvchi 0 kiritmaguncha son so'raydigan va 0 da break bilan to'xtaydigan sikl yozing.",
        "1 dan 30 gacha sonlardan 7 ga bo'linadigan birinchi juft sonni topib, darhol to'xtating.",
      ],
    },
    {
      id: "py-divisors-prime",
      match: ["bo luvchilari", "boluvchilari", "tub son"],
      oral: [
        "Sonning bo'luvchisi ekanligini tekshirish uchun qaysi operator ishlatiladi?",
        "Tub son deb qanday songa aytiladi? 1 tub sonmi?",
        "n soni tub ekanini tekshirishda bo'luvchilarni qayerdan qayergacha tekshirish yetarli?",
        "Mukammal son yoki bo'luvchilar sonini topishda hisoblagich qanday oshiriladi?",
      ],
      tasks: [
        "Kiritilgan n sonining barcha bo'luvchilarini ekranga chiqaring.",
        "Kiritilgan son tub yoki murakkab ekanini aniqlab bering.",
        "n sonining bo'luvchilari sonini va yig'indisini hisoblang.",
      ],
    },
    {
      id: "py-minmax",
      match: ["eng katta va eng kichik"],
      oral: [
        "Eng katta (max) va eng kichik (min) qiymatni topishda boshlang'ich qiymatni 0 olish qachon xato beradi?",
        "Eng to'g'ri usulda max_son ga boshlang'ich qiymat qanday beriladi?",
        "Kiritilgan barcha sonlar manfiy bo'lsa, max_son = 0 qanday muammo keltiradi?",
        "Bitta sikl ichida ham eng katta, ham uning tartib raqamini qanday saqlash mumkin?",
      ],
      tasks: [
        "n ta kiritilgan son ichidan eng kattasi va eng kichigini max()/min() funksiyasisiz toping.",
        "5 ta son orasidan eng katta juft sonni aniqlang.",
        "Eng katta son ro'yxatning nechanchi elementi (indeksi) ekanini chiqaring.",
      ],
    },
    {
      id: "py-while",
      match: ["while"],
      oral: [
        "while sikli for siklidan qaysi holatlarda qulayroq?",
        "Cheksiz sikl (infinite loop) qachon yuzaga keladi va uni qanday oldi olinadi?",
        "while siklida shart qachon tekshiriladi — iteratsiyadan oldinmi yoki keyin?",
        "«0 kiritilguncha davom etsin» kabi vazifada shartni qanday yozish kerak?",
      ],
      tasks: [
        "while yordamida 1 dan n gacha sonlarning yig'indisini hisoblang.",
        "Foydalanuvchi 0 kiritguncha sonlarni o'qib, ularning yig'indisini va sonini toping.",
        "To'g'ri parol ('1234') kiritilmaguncha qayta so'raydigan dastur tuzing.",
      ],
    },
    {
      id: "py-loop-sum-count",
      match: ["yig indini hisoblash", "yigindini hisoblash", "shartli siklik hisoblash", "algoritmlarda sanash", "n ta sonni kiritish"],
      oral: [
        "Yig'indi hisoblash uchun s = 0 va ko'paytma uchun p = 1 boshlang'ich qiymati nega farq qiladi?",
        "Hisoblagich (count += 1) va yig'uvchi (sum += x) o'zgaruvchilar orasida qanday farq bor?",
        "Sikl ichida faqat ma'lum shartni qanoatlantirgan sonlarni sanash qanday yoziladi?",
        "Sikl boshlanishidan oldin nolga tenglash nima uchun kerak?",
      ],
      tasks: [
        "1 dan n gacha bo'lgan toq sonlar yig'indisini hisoblang.",
        "n ta kiritilgan son ichidan musbatlari nechta ekanini sanab chiqaring.",
        "1 dan kiritilgan n gacha sonlar ko'paytmasini (faktorial) toping.",
      ],
    },

    // ---------------------------------------------------------------- Python: strings & searching words (specific before general list/algo)
    {
      id: "py-str-index",
      match: ["indekslash va kesmalar"],
      oral: [
        "Satrning birinchi va oxirgi belgisiga indeks orqali qanday murojaat qilinadi?",
        "Manfiy indeks (-1, -2) nimani bildiradi?",
        "s[start:stop:step] kesmasida qaysi chegaralar olinadi?",
        "Satr o'zgarmas (immutable) degani nima — s[0] = 'A' yozib bo'ladimi?",
      ],
      tasks: [
        "Kiritilgan so'zning birinchi va oxirgi harfini, hamda uzunligini chiqaring.",
        "Satrni teskari tartibda s[::-1] yordamida chop eting.",
        "So'z palindrom ekanligini (oldidan ham, orqasidan ham bir xil o'qilishini) tekshiring.",
      ],
    },
    {
      id: "py-str-split-find",
      match: ["ajratish va qidirish", "so zlar bilan ishlash", "sozlar bilan ishlash"],
      oral: [
        "split() metodi nima qaytaradi va join() nima vazifa bajaradi?",
        "find() va index() metodlari belgi topilmaganda nimasi bilan farq qiladi?",
        "strip() va replace() metodlari qanday holatlarda ishlatiladi?",
        "Gapdagi so'zlar sonini aniqlash uchun qaysi metod eng qulay?",
      ],
      tasks: [
        "Foydalanuvchi kiritgan gapda nechta so'z borligini split() yordamida toping.",
        "Gapdagi barcha bo'shliqlarni chiziqcha (-) belgisiga almashtiring.",
        "Gapdagi eng uzun so'zni ekranga chiqaring.",
      ],
    },
    {
      id: "py-str-check-fmt",
      match: ["tekshirish metodlari", "formatlab chiqarish"],
      oral: [
        "isdigit(), isalpha() va isalnum() metodlari nimani tekshiradi?",
        "upper(), lower() va title() metodlari matnni qanday o'zgartiradi?",
        "f-string (f\"Salom, {ism}\") nima va + bilan ulashdan nimasi bilan afzal?",
        "f-string ichida kasr sonni 2 xona aniqlikda chiqarish ({x:.2f}) qanday yoziladi?",
      ],
      tasks: [
        "Kiritilgan satrda faqat raqamlar borligini isdigit() bilan tekshiring.",
        "Ism va ball kiritilganda f-string orqali «Talaba: Ali, Ball: 85.50» ko'rinishida chiqaring.",
        "Kiritilgan matnning boshidagi va oxiridagi ortiqcha bo'shliqlarni olib tashlab, katta harflarga o'tkazing.",
      ],
    },
    {
      id: "py-strings",
      match: ["satrlar", "satr metodlari", "satr belgilarini", "satrlarga doir", "satrli ma lumotlarni", "satrli malumotlarni"],
      oral: [
        "Pythonda satr (str) belgilarini for sikli bilan birma-bir qanday aylanib chiqiladi?",
        "count() metodi satrda nima hisoblaydi?",
        "in operatori satr ichidan belgi yoki bo'lak qidirishda qanday ishlaydi?",
        "Katta-kichik harflarga sezgir bo'lmasdan qidirish uchun nima qilish kerak?",
      ],
      tasks: [
        "Kiritilgan so'zda nechta unli harf (a, e, i, o, u) borligini sanab chiqing.",
        "Satrdan barcha raqamlarni ajratib yangi satrga yig'ing.",
        "Kiritilgan matnda 'a' harfi necha marta uchraganini toping.",
      ],
    },

    // ---------------------------------------------------------------- Python: lists, sets, dicts
    {
      id: "py-list-index",
      match: ["indeks orqali murojaat", "ro yxat elementlarini o zgartirish", "royxat elementlarini ozgartirish"],
      oral: [
        "Pythonda ro'yxat (list) indekslari nechidan boshlanadi?",
        "Satrdan farqli ravishda ro'yxat elementini a[0] = 10 qilib o'zgartirish mumkinmi?",
        "Ro'yxat elementlarini ham qiymat bo'yicha (for x in a), ham indeks bo'yicha (for i in range(len(a))) aylanishning farqi nimada?",
        "len(a) funksiyasi nimani qaytaradi?",
      ],
      tasks: [
        "5 ta sondan iborat ro'yxat yarating, uning birinchi va oxirgi elementini o'zaro almashtiring.",
        "Ro'yxatning har bir elementini 2 ga ko'paytirib yangilab chiqing.",
        "Ro'yxatdagi barcha musbat elementlar yig'indisini hisoblang.",
      ],
    },
    {
      id: "py-list-methods",
      match: ["ro yxat metodlari", "royxat metodlari", "ro yxatdan element o chirish", "royxatdan element ochirish"],
      oral: [
        "append() va insert() metodlari orasida qanday farq bor?",
        "remove(qiymat) va pop(indeks) metodlari ro'yxatdan elementni qanday o'chiradi?",
        "sum(), min(), max() funksiyalaridan ro'yxatda qanday foydalaniladi?",
        "print(*a, sep=', ') da * belgisi va sep parametri nima qiladi?",
      ],
      tasks: [
        "Bo'sh ro'yxatga append() bilan 4 ta son qo'shing va oxirgisini pop() bilan o'chiring.",
        "Ro'yxatning 1-indeksiga insert() yordamida yangi element joylang.",
        "Ro'yxatdagi barcha 0 qiymatlarini o'chirib, qolgan elementlarni vergul bilan chiqaring.",
      ],
    },
    {
      id: "py-list-sort-input",
      match: ["qayta ishlash va saralash", "saralash algoritmlari", "ro yxatni kiritish", "royxatni kiritish"],
      oral: [
        "list.sort() metodi va sorted(list) funksiyasi orasida qanday farq bor?",
        "Bir qatorda kiritilgan sonlarni ro'yxatga o'qish (input().split() + map) qanday yoziladi?",
        "Ro'yxatni kamayish tartibida saralash uchun qaysi parametr ishlatiladi?",
        "Oddiy pufakchali (bubble) yoki tanlash saralashning g'oyasi nimadan iborat?",
      ],
      tasks: [
        "Bir qatorda bo'shliq bilan kiritilgan sonlarni butun sonli ro'yxatga o'qing va o'sish tartibida chiqaring.",
        "Ro'yxatdagi eng katta 2-chi elementni saralash yordamida toping.",
        "n ta son kiritib, juft elementlarni alohida yangi ro'yxatga yig'ing.",
      ],
    },
    {
      id: "py-lists-general",
      match: ["ro yxatlar", "royxatlar"],
      oral: [
        "Ro'yxat (list) ichida har xil turdagi qiymatlar saqlash mumkinmi?",
        "a[1:4] ro'yxat kesmasi (slicing) qaysi elementlarni beradi?",
        "b = a va b = a.copy() yozuvlari orasida qanday farq bor?",
        "x in a tekshiruvi ro'yxatda qanday natija qaytaradi?",
      ],
      tasks: [
        "Sonlar ro'yxatidan takrorlanmagan faqat bitta nusxadagi elementlarni yangi ro'yxatga yig'ing.",
        "Ro'yxatdagi juft indeksli elementlar yig'indisini toping.",
        "Ikkita ro'yxatni birlashtirib, teskari tartibda chiqaring.",
      ],
    },
    {
      id: "py-set",
      match: ["to plamlar", "toplamlar", "set"],
      oral: [
        "To'plam (set) ning ro'yxatdan asosiy ikkita farqi nimada (tartib va takrorlanmaslik)?",
        "Bo'sh to'plam {} bilan emas, nega set() bilan yaratiladi?",
        "Biror elementni to'plamga qo'shish (add) va o'chirish (remove / discard) qanday ishlaydi?",
        "Ikki to'plamning kesishmasi (&) va birlashmasi (|) nima beradi?",
      ],
      tasks: [
        "Takroriy sonlar bor ro'yxatdan set() yordamida faqat noyob sonlarni ajratib oling.",
        "Ikki talaba tanlagan fanlar to'plamidan umumiy (kesishgan) fanlarni toping.",
        "Gapda nechta har xil so'z borligini to'plam orqali sanang.",
      ],
    },
    {
      id: "py-dict",
      match: ["lug atlar", "lugatlar", "dict"],
      oral: [
        "Lug'at (dict) qanday tuziladi: kalit (key) va qiymat (value) nima?",
        "d['kalit'] va d.get('kalit') murojaatlari kalit yo'q bo'lganda nimasi bilan farq qiladi?",
        "Lug'at kaliti sifatida list ishlatish mumkinmi? Nega?",
        "d.keys(), d.values() va d.items() metodlari nimani beradi?",
      ],
      tasks: [
        "3 ta mahsulot va uning narxidan iborat lug'at tuzing va hammasining umumiy narxini hisoblang.",
        "Berilgan ro'yxatdagi har bir so'z necha marta uchraganini lug'atda sanab chiqing.",
        "Talabalar baholari lug'atidan eng yuqori ball olgan talaba ismini toping.",
      ],
    },
    {
      id: "py-data-structures",
      match: ["ma lumotlar tuzilmalari", "malumotlar tuzilmalari"],
      oral: [
        "Qaysi holatda list, qachon set va qachon dict tanlash to'g'riroq?",
        "Tuple (o'zgarmas kortej) listdan nimasi bilan farq qiladi?",
        "Lug'at ichida ro'yxat yoki ro'yxat ichida lug'at saqlashga misol keltiring.",
        "Element bor-yo'qligini izlashda set va listdan qaysi biri tezroq?",
      ],
      tasks: [
        "Guruh talabalarining ism va baholari ro'yxatini lug'atlar ko'rinishida tuzib, a'lochilarni chiqaring.",
        "Ro'yxatdagi har bir son necha marta takrorlanganini dictionary yordamida hisoblang.",
        "Ikki ro'yxatda ham bor bo'lgan umumiy elementlarni set yordamida toping.",
      ],
    },

    // ---------------------------------------------------------------- Python: functions, recursion, modules
    {
      id: "py-return",
      match: ["qiymat qaytarish", "return operatori"],
      oral: [
        "Funksiyada return va print() orasidagi eng muhim farq nima?",
        "Funksiya ichida return ishga tushgandan keyingi kod bajariladimi?",
        "return yozilmagan funksiya sukut bo'yicha nima qaytaradi (None)?",
        "Bitta funksiyadan bir nechta qiymat qaytarish mumkinmi?",
      ],
      tasks: [
        "Ikki sonning kattasini print qilmay, return bilan qaytaruvchi funksiya yozing.",
        "Son juft bo'lsa True, toq bo'lsa False qaytaruvchi funksiya tuzing.",
        "To'g'ri to'rtburchak yuzi va perimetrini birga return qiluvchi funksiya yozing.",
      ],
    },
    {
      id: "py-local-loop",
      match: ["lokal o zgaruvchilar", "lokal ozgaruvchilar", "funksiyani siklda chaqirish"],
      oral: [
        "Lokal va global o'zgaruvchi orasida qanday farq bor?",
        "Funksiya ichida e'lon qilingan o'zgaruvchini funksiya tashqarisida ishlatish mumkinmi?",
        "Sikl ichida funksiyani chaqirish dasturni qanday soddalashtiradi?",
        "global kalit so'zini ko'p ishlatish nega tavsiya etilmaydi?",
      ],
      tasks: [
        "Sonning tub ekanini tekshiruvchi funksiya yozib, sikl yordamida 1 dan 50 gacha tub sonlarni chiqaring.",
        "Raqamlar yig'indisini topuvchi funksiya yozing va uni 5 ta kiritilgan son uchun chaqiring.",
        "Funksiya tashqarisidagi ro'yxatni parametr sifatida berib, o'rtacha qiymatini qaytaring.",
      ],
    },
    {
      id: "py-default-params",
      match: ["standart qiymatli parametrlar"],
      oral: [
        "Standart qiymatli (default) parametr nima va u qachon ishlatiladi?",
        "Standart qiymatli parametr oddiy parametrdan oldin kelishi mumkinmi? Nega?",
        "Pozitsion va nomlangan (keyword) argumentlar orasida qanday farq bor?",
        "Funksiya chaqirilganda standart parametrga boshqa qiymat bersa nima bo'ladi?",
      ],
      tasks: [
        "daraja(a, b=2) funksiyasini yozing: b berilmasa kvadratini, berilsa b-darajasini qaytarsin.",
        "salom(ism, murojaat='Salom') funksiyasini tuzing va ikki xil usulda chaqiring.",
        "chegirma(narx, foiz=10) funksiyasida chegirmadan keyingi narxni hisoblang.",
      ],
    },
    {
      id: "py-math",
      match: ["math moduli"],
      oral: [
        "Modulni dasturga ulashning import math va from math import sqrt usullari nimasi bilan farqlanadi?",
        "math.sqrt(), math.pow() va math.fabs() funksiyalari nima ish qiladi?",
        "math.ceil(), math.floor() va round() orasidagi farqni tushuntiring.",
        "math.pi va math.factorial() dan qayerda foydalaniladi?",
      ],
      tasks: [
        "Doira radiusi berilganda math.pi yordamida yuzi va aylana uzunligini toping.",
        "Haqiqiy sonni yuqoriga (ceil) va pastga (floor) yaxlitlab ko'rsating.",
        "Uchburchakning ikki kateti berilganda math.hypot yoki math.sqrt bilan gipotenuzani hisoblang.",
      ],
    },
    {
      id: "py-random",
      match: ["random moduli"],
      oral: [
        "random.randint(a, b) va random.randrange(a, b) ning chegaralarida qanday farq bor?",
        "random.choice() va random.shuffle() ro'yxatda qanday ishlaydi?",
        "random.random() qanday oraliqda son qaytaradi?",
        "Tasodifiy sonlar har safar bir xil chiqishi uchun seed nima vazifa bajaradi?",
      ],
      tasks: [
        "1 dan 10 gacha tasodifiy son o'ylab, foydalanuvchidan 3 urinishda topishni so'rang.",
        "5 ta talaba ro'yxatidan random.choice() yordamida tasodifiy bittasini tanlang.",
        "10 ta tasodifiy sondan (1..100) iborat ro'yxat hosil qilib, eng kattasini toping.",
      ],
    },
    {
      id: "py-recursion",
      match: ["rekursiya"],
      oral: [
        "Rekursiv funksiya deb nimaga aytiladi?",
        "Rekursiyada to'xtash sharti (base case) bo'lmasa nima yuz beradi?",
        "Faktorial yoki Fibonachchi misolida rekursiya va sikl orasida qaysi biri tejamkor?",
        "Chaqiruvlar steki (call stack) to'lib ketishi (RecursionError) qachon bo'ladi?",
      ],
      tasks: [
        "Rekursiya yordamida n! (faktorial) hisoblovchi funksiya yozing.",
        "1 dan n gacha sonlar yig'indisini rekursiv funksiya orqali toping.",
        "Rekursiya bilan satrni teskari chiqaruvchi yoki n dan 1 gacha sanovchi funksiya tuzing.",
      ],
    },
    {
      id: "py-functions",
      match: ["funksiyalar", "funksiyalarni e lon", "funksiyalarni elon"],
      oral: [
        "Funksiya nima uchun kerak va def kalit so'zi nimani anglatadi?",
        "Funksiya parametrlari va argumentlari orasida qanday farq bor?",
        "Funksiya e'lon qilish va uni chaqirish qanday yoziladi?",
        "Kodni funksiyalarga bo'lish dasturni o'qish va tekshirishni qanday osonlashtiradi?",
      ],
      tasks: [
        "Ikki sonning o'rta arifmetigini hisoblaydigan funksiya tuzing.",
        "Ro'yxatdagi juft sonlarni chiqaruvchi funksiya yozing va uni ikki xil ro'yxatda chaqiring.",
        "To'g'ri burchakli uchburchak yuzini hisoblaydigan funksiya yozing.",
      ],
    },

    // ---------------------------------------------------------------- Python: files, exceptions, algorithms & searching
    {
      id: "py-files",
      match: ["fayllar bilan ishlash"],
      oral: [
        "Faylni ochishda 'r', 'w' va 'a' rejimlari nimasi bilan farqlanadi?",
        "with open(...) as f: konstruksiyasi oddiy open/close dan nimasi bilan xavfsizroq?",
        "read(), readline() va readlines() metodlari orasida qanday farq bor?",
        "Matnli faylda o'zbekcha harflar buzilmasligi uchun qaysi encoding ko'rsatiladi?",
      ],
      tasks: [
        "talabalar.txt fayliga 3 ta ism yozib saqlang ('w' rejimida).",
        "Fayldagi barcha qatorlarni o'qib, nechta qator borligini ekranga chiqaring.",
        "Mavjud fayl oxiriga ('a' rejimi bilan) yana bitta yangi satr qo'shing.",
      ],
    },
    {
      id: "py-exceptions",
      match: ["xatolarni ushlash"],
      oral: [
        "try va except bloklari dasturda nima vazifa bajaradi?",
        "ValueError va ZeroDivisionError qaysi holatlarda yuzaga keladi?",
        "finally bloki xato bo'lsa ham, bo'lmasa ham ishlaydimi?",
        "Barcha xatolarni bitta except bilan ushlashdan ko'ra aniq xato nomini yozish nega yaxshiroq?",
      ],
      tasks: [
        "Foydalanuvchi son o'rniga harf kiritsa dastur to'xtab qolmaydigan try-except yozing.",
        "a / b bo'lish amalida nolga bo'lish (ZeroDivisionError) xatosini ushlab xabar chiqaring.",
        "To'g'ri butun son kiritilmaguncha qayta so'raydigan xavfsiz kiritish sikli tuzing.",
      ],
    },
    {
      id: "py-search-algo",
      match: ["qidiruv algoritmlari"],
      oral: [
        "Chiziqli qidiruv (Linear Search) va binar qidiruv (Binary Search) ning asosiy farqi nimada?",
        "Binar qidiruv ishlashi uchun ro'yxatga qanday talab qo'yiladi?",
        "1000 ta elementli ro'yxatda binar qidiruv ko'pi bilan nechta qadamda javob topadi?",
        "Pythonda in operatori orqali qidirganda indeks kerak bo'lsa nima qilinadi?",
      ],
      tasks: [
        "Ro'yxatda berilgan x sonini chiziqli qidiruv bilan topib indeksini qaytaring.",
        "Saralangan ro'yxatda o'rtadagi element bilan solishtirish g'oyasini qadam-baqadam ko'rsating.",
        "Ro'yxatda bir nechta bir xil son bo'lsa, ularning barcha indekslarini chiqaring.",
      ],
    },

    // ---------------------------------------------------------------- Python: basics & conditionals
    {
      id: "py-vars",
      match: ["o zgaruvchilar", "ozgaruvchilar", "ma lumot turlari", "malumot turlari"],
      oral: [
        "O'zgaruvchi nima va Pythonda unga nom berishning asosiy qoidalari qaysilar?",
        "int, float, str va bool turlari orasida qanday farq bor?",
        "O'zgaruvchining turini bilish uchun qaysi funksiya ishlatiladi (type())?",
        "5 / 2, 5 // 2 va 5 % 2 amallarining natijasi nechaga teng?",
      ],
      tasks: [
        "Ism, yosh va o'rtacha ball uchun 3 ta o'zgaruvchi yarating va type() bilan turlarini chiqaring.",
        "Sekundlarda berilgan vaqtni butun daqiqa (//) va qoldiq sekundga (%) ajrating.",
        "a va b o'zgaruvchilarning qiymatini o'zaro almashtiring (a, b = b, a).",
      ],
    },
    {
      id: "py-io",
      match: ["kiritish va chiqarish"],
      oral: [
        "input() funksiyasi foydalanuvchidan o'qigan qiymatni doim qaysi turda qaytaradi?",
        "input() dan olingan matnni songa aylantirish uchun qaysi funksiyalar ishlatiladi?",
        "print() funksiyasida sep va end parametrlari nima vazifa bajaradi?",
        "int(input()) ga foydalanuvchi '5.4' kiritsa nima bo'ladi?",
      ],
      tasks: [
        "Foydalanuvchidan ikkita son so'rab, ularning yig'indisi va ayirmasini chiqaring.",
        "Tug'ilgan yilni so'rab, joriy yoshni hisoblab beruvchi dastur yozing.",
        "Ism va familiyani alohida kiritib, bitta print() da vergul bilan chiqaring.",
      ],
    },
    {
      id: "py-logic",
      match: ["mantiqiy amallar", "murakkab shartlar"],
      oral: [
        "and, or va not mantiqiy operatorlari qachon True qaytaradi?",
        "a > 0 and b > 0 bilan a > 0 or b > 0 shartlarining farqini tushuntiring.",
        "10 <= x <= 20 ko'rinishidagi qo'shaloq taqqoslash Pythonda ishlaydimi?",
        "Amallarning bajarilish tartibi qanday: not, and, or dan qaysi biri oldin?",
      ],
      tasks: [
        "Son 10 dan 99 gacha (ikki xonali) va juft ekanligini bitta shartda tekshiring.",
        "Yil kabisa yili ekanini (4 ga bo'linib 100 ga bo'linmasligi yoki 400 ga bo'linishi) tekshiring.",
        "Uchta tomon a, b, c dan uchburchak yasash mumkinmi (a+b>c va h.k.) aniqlang.",
      ],
    },
    {
      id: "py-elif",
      match: ["ko p tarmoqli shart", "kop tarmoqli shart"],
      oral: [
        "if - elif - else zanjiri ketma-ket bir nechta if yozishdan nimasi bilan farq qiladi?",
        "Birinchi shart True bo'lsa, keyingi elif lar tekshiriladimi?",
        "else qismi qachon ishga tushadi va u shart qabul qiladimi?",
        "elif dan nechta yozish mumkin?",
      ],
      tasks: [
        "Ballga qarab baho chiqaring: 86+ → «5», 71–85 → «4», 56–70 → «3», aks holda «2».",
        "Son musbat, manfiy yoki nol ekanini if-elif-else orqali aniqlang.",
        "1–7 oralig'idagi raqamga mos hafta kunining nomini chiqaring.",
      ],
    },
    {
      id: "py-if",
      match: ["taqqoslash amallari", "shart operatori", "shart operatorlari", "tarmoqlanuvchi algoritm"],
      oral: [
        "= (tayinlash) va == (tenglikni tekshirish) operatorlari orasidagi farq nima?",
        "Pythonda if bloki ichidagi kod qanday ajratiladi (indentation / chekinish)?",
        "!=, >= va <= belgilari nimani anglatadi?",
        "Tarmoqlanuvchi algoritm chiziqli algoritmdan nimasi bilan farq qiladi?",
      ],
      tasks: [
        "Kiritilgan son juft yoki toq ekanini ekranga chiqaring.",
        "Ikkita kiritilgan sondan kattasini aniqlab chiqaring.",
        "Talabaning yoshi 18 dan katta yoki teng bo'lsa «Ruxsat», aks holda «Kichik» deb chiqaring.",
      ],
    },
    {
      id: "py-intro",
      match: ["dasturlash tiliga kirish", "kirish kurs maqsadi", "sodda dasturlar tuzish"],
      oral: [
        "Algoritm nima va uning asosiy xossalari (tushunarlilik, natijaviylik va b.) qaysilar?",
        "Python dasturlash tilining boshqa tillardan asosiy afzalliklari nimalarda?",
        "Pythonda izoh (comment) qaysi belgi bilan yoziladi va dasturga ta'sir qiladimi?",
        "Sintaksis xatosi va mantiqiy xato orasida qanday farq bor?",
      ],
      tasks: [
        "Ekranga ismingiz, guruhingiz va bugungi sanani chiqaruvchi sodda dastur yozing.",
        "To'g'ri to'rtburchakning tomonlari berilganda uning yuzasi va perimetrini hisoblang.",
        "Koddagi sintaksis xatoni (masalan yopilmagan qo'shtirnoq yoki chekinish) topib tuzating.",
      ],
    },

    // ---------------------------------------------------------------- General Python loops & algorithms catch-alls
    {
      id: "py-loops-general",
      match: ["sikllar", "siklik algoritm", "algoritmik masalalar", "sonlarga doir kompleks", "yakuniy loyiha"],
      oral: [
        "Sikl operatori dasturlashda nima muammoni hal qiladi?",
        "for va while sikllarining har birini qaysi vaziyatda tanlash qulay?",
        "Sikl ichida o'zgaruvchi qiymatini yangilash (+=) qanday ishlaydi?",
        "Murakkab masalani kichik bo'laklarga ajratish algoritm tuzishda qanday yordam beradi?",
      ],
      tasks: [
        "1 dan 100 gacha 3 ga va 5 ga bo'linadigan sonlarni ekranga chiqaring.",
        "Berilgan N soni uchun 1² + 2² + ... + N² yig'indisini hisoblang.",
        "n ta kiritilgan sonning o'rtacha qiymatini sikl yordamida toping.",
      ],
    },
  ];

  function matchesRule(norm, rule) {
    return rule.match.some((pat) => {
      if (pat instanceof RegExp) return pat.test(norm);
      return norm.includes(pat);
    });
  }

  function resolve(topic, sessionId, customMap) {
    const key = topicKey(topic, sessionId);
    const custom = customMap && customMap[key];
    if (custom && ((custom.oral && custom.oral.length) || (custom.tasks && custom.tasks.length))) {
      return {
        key,
        oral: Array.isArray(custom.oral) ? custom.oral : [],
        tasks: Array.isArray(custom.tasks) ? custom.tasks : [],
        custom: true,
        fallback: false,
        empty: !normTopic(topic),
        bankId: null,
      };
    }
    const clean = normTopic(topic);
    if (!clean) {
      return {
        key,
        oral: EMPTY_FALLBACK.oral,
        tasks: EMPTY_FALLBACK.tasks,
        custom: false,
        fallback: true,
        empty: true,
        bankId: "empty",
      };
    }
    const hit = BANK.find((rule) => matchesRule(clean, rule));
    if (hit) {
      return {
        key,
        oral: hit.oral,
        tasks: hit.tasks,
        custom: false,
        fallback: false,
        empty: false,
        bankId: hit.id,
      };
    }
    const g = genericPool(topic);
    return {
      key,
      oral: g.oral,
      tasks: g.tasks,
      custom: false,
      fallback: true,
      empty: false,
      bankId: "generic",
    };
  }

  function sliceCyclic(list, start, count) {
    const arr = Array.isArray(list) ? list : [];
    if (!arr.length || count <= 0) return [];
    const n = Math.min(count, arr.length);
    const base = ((start % arr.length) + arr.length) % arr.length;
    const out = [];
    for (let i = 0; i < n; i++) out.push(arr[(base + i) % arr.length]);
    return out;
  }

  function pick(pool, seed = 0, offset = 0, oralCount = 2, taskCount = 2) {
    const s = Math.abs(Math.trunc(Number(seed) || 0));
    const o = Math.max(0, Math.trunc(Number(offset) || 0));
    const oralList = (pool && pool.oral) || [];
    const taskList = (pool && pool.tasks) || [];
    const oral = sliceCyclic(oralList, s + o * oralCount, oralCount);
    const tasks = sliceCyclic(taskList, (s + 1) + o * taskCount, taskCount);
    return {
      oral,
      tasks,
      hasMore: oralList.length > oralCount || taskList.length > taskCount,
      totalOral: oralList.length,
      totalTasks: taskList.length,
    };
  }

  const Questions = { normTopic, topicKey, BANK, resolve, pick };
  if (typeof module !== "undefined" && module.exports) module.exports = Questions; else root.Questions = Questions;
})(typeof self !== "undefined" ? self : this);
