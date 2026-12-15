import type { MonthlyTestConfig, PracticeTest, PracticeTestQuestion, TestDifficulty } from '../types';

export const UZBEK_MONTH_NAMES = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentyabr',
  'Oktyabr',
  'Noyabr',
  'Dekabr',
] as const;

export function getCurrentMonthKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getNextMonthKey(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return getCurrentMonthKey();
  let year = Number(match[1]);
  let month = Number(match[2]) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatMonthLabelUz(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${year}-yil ${UZBEK_MONTH_NAMES[monthIdx]}`;
}

export function getNextScheduledDate(config: MonthlyTestConfig, now: Date = new Date()): string {
  const currentMonthKey = getCurrentMonthKey(now);
  const safeDay = Math.max(1, Math.min(28, Number(config.dayOfMonth) || 1));
  const targetMonthKey =
    config.lastGeneratedMonth >= currentMonthKey || now.getDate() >= safeDay
      ? getNextMonthKey(currentMonthKey)
      : currentMonthKey;
  return `${targetMonthKey}-${String(safeDay).padStart(2, '0')}`;
}

interface MonthlyTemplateSpec {
  subject: string;
  classroomId: string;
  difficulty: TestDifficulty;
  durationMinutes: number;
  topics: {
    titleSuffix: string;
    questions: Omit<PracticeTestQuestion, 'id'>[];
  }[];
}

const MONTHLY_TEMPLATE_BANK: MonthlyTemplateSpec[] = [
  {
    subject: 'Matematika',
    classroomId: 'all',
    difficulty: 'orta',
    durationMinutes: 15,
    topics: [
      {
        titleSuffix: 'Chiziqli va kvadrat funksiyalar',
        questions: [
          {
            question: 'y = 3x - 6 chiziqli funksiyaning grafigi OX o‘qini qaysi nuqtada kesib o‘tadi?',
            options: ['(2; 0)', '(0; -6)', '(-2; 0)', '(3; 0)'],
            correctIndex: 0,
            explanation: 'OX o‘qini kesish nuqtasida y = 0 bo‘ladi: 3x - 6 = 0 => x = 2, nuqta (2; 0).',
          },
          {
            question: 'y = x² - 4x + 7 parabolaning uchi koordinatalarini toping.',
            options: ['(4; 7)', '(-2; 19)', '(2; 3)', '(2; -3)'],
            correctIndex: 2,
            explanation: 'x₀ = -b/(2a) = 4/2 = 2; y₀ = 2² - 4·2 + 7 = 3. Demak, uchi (2; 3).',
          },
          {
            question: 'Agar f(x) = 2x² - 5 bo‘lsa, f(-3) ning qiymatini hisoblang.',
            options: ['-23', '13', '7', '31'],
            correctIndex: 1,
            explanation: 'f(-3) = 2·(-3)² - 5 = 2·9 - 5 = 18 - 5 = 13.',
          },
          {
            question: 'y = -2x + 5 funksiya grafigiga parallel bo‘lgan to‘g‘ri chiziq tenglamasini ko‘rsating.',
            options: ['y = 2x + 5', 'y = 0.5x - 1', 'y = 5x - 2', 'y = -2x - 9'],
            correctIndex: 3,
            explanation: 'Parallel chiziqlarning burchak koeffitsiyentlari teng bo‘ladi: k = -2.',
          },
          {
            question: 'x² - 16 > 0 tengsizlikning yechimlari to‘plami qaysi?',
            options: ['(-4; 4)', '(-∞; -4) ∪ (4; +∞)', '(4; +∞)', '[-4; 4]'],
            correctIndex: 1,
            explanation: '(x - 4)(x + 4) > 0 tengsizlik x < -4 yoki x > 4 oraliqlarda bajariladi.',
          },
        ],
      },
      {
        titleSuffix: 'Arifmetik va geometrik progressiyalar',
        questions: [
          {
            question: 'a₁ = 3, d = 4 bo‘lgan arifmetik progressiyaning 6-hadini (a₆) toping.',
            options: ['27', '20', '23', '19'],
            correctIndex: 2,
            explanation: 'a₆ = a₁ + 5d = 3 + 5·4 = 23.',
          },
          {
            question: 'Geometrik progressiyada b₁ = 2, q = 3 bo‘lsa, b₄ nechaga teng?',
            options: ['54', '18', '162', '24'],
            correctIndex: 0,
            explanation: 'b₄ = b₁ · q³ = 2 · 3³ = 2 · 27 = 54.',
          },
          {
            question: 'Birinchi 10 ta natural sonning yig‘indisi nechaga teng?',
            options: ['45', '50', '60', '55'],
            correctIndex: 3,
            explanation: 'S₁₀ = (1 + 10) · 10 / 2 = 55.',
          },
          {
            question: 'Arifmetik progressiyada a₃ = 10 va a₅ = 18 bo‘lsa, ayirma d ni toping.',
            options: ['2', '4', '8', '6'],
            correctIndex: 1,
            explanation: 'a₅ - a₃ = 2d => 18 - 10 = 2d => d = 4.',
          },
          {
            question: 'Cheksiz kamayuvchi geometrik progressiya b₁ = 8, q = 1/2 ning yig‘indisini toping.',
            options: ['12', '16', '32', '4'],
            correctIndex: 1,
            explanation: 'S = b₁ / (1 - q) = 8 / (1 - 0.5) = 16.',
          },
        ],
      },
    ],
  },
  {
    subject: 'Fizika',
    classroomId: 'all',
    difficulty: 'orta',
    durationMinutes: 12,
    topics: [
      {
        titleSuffix: 'Elektr toki va Om qonuni',
        questions: [
          {
            question: 'Zanjirning bir qismi uchun Om qonuni formulasini ko‘rsating.',
            options: ['I = U · R', 'I = R / U', 'I = U / R', 'U = I / R'],
            correctIndex: 2,
            explanation: 'Om qonuniga ko‘ra tok kuchi kuchlanishga to‘g‘ri, qarshilikka teskari proporsional: I = U / R.',
          },
          {
            question: 'Qarshiligi 10 Om bo‘lgan o‘tkazgichdan 2 A tok o‘tayotgan bo‘lsa, uchlaridagi kuchlanish qancha?',
            options: ['20 V', '5 V', '12 V', '0.2 V'],
            correctIndex: 0,
            explanation: 'U = I · R = 2 A · 10 Om = 20 V.',
          },
          {
            question: 'Elektr tokining o‘lchov birligi nima?',
            options: ['Volt (V)', 'Om (Ω)', 'Vatt (W)', 'Amper (A)'],
            correctIndex: 3,
            explanation: 'SI tizimida tok kuchi Amper (A) da o‘lchanadi.',
          },
          {
            question: 'Har biri 6 Om bo‘lgan ikkita rezistor ketma-ket ulansa, umumiy qarshilik qancha bo‘ladi?',
            options: ['3 Om', '12 Om', '36 Om', '6 Om'],
            correctIndex: 1,
            explanation: 'Ketma-ket ulashda qarshiliklar qo‘shiladi: R = R₁ + R₂ = 6 + 6 = 12 Om.',
          },
          {
            question: 'Har biri 8 Om bo‘lgan ikkita rezistor parallel ulansa, umumiy qarshilik nechaga teng?',
            options: ['16 Om', '8 Om', '4 Om', '2 Om'],
            correctIndex: 2,
            explanation: 'Ikki teng rezistor parallel ulanganda R_um = R / 2 = 8 / 2 = 4 Om.',
          },
        ],
      },
      {
        titleSuffix: 'Ish, quvvat va mexanik energiya',
        questions: [
          {
            question: 'Massasi 2 kg bo‘lgan jism 4 m/s tezlik bilan harakatlanmoqda. Uning kinetik energiyasi qancha?',
            options: ['8 J', '16 J', '32 J', '4 J'],
            correctIndex: 1,
            explanation: 'E_k = m · v² / 2 = 2 · 4² / 2 = 16 J.',
          },
          {
            question: 'Mexanik quvvatning SI tizimidagi birligi qaysi?',
            options: ['Nyuton', 'Joul', 'Paskal', 'Vatt'],
            correctIndex: 3,
            explanation: 'Quvvat birligi Vatt (1 W = 1 J/s) hisoblanadi.',
          },
          {
            question: '20 N kuch ta’sirida jism 5 m masofaga ko‘chsa, bajarilgan ish qanchaga teng?',
            options: ['100 J', '4 J', '25 J', '15 J'],
            correctIndex: 0,
            explanation: 'A = F · s = 20 N · 5 m = 100 J.',
          },
          {
            question: 'Jism 10 sekundda 500 J ish bajarsa, uning quvvati qancha?',
            options: ['5000 W', '5 W', '50 W', '100 W'],
            correctIndex: 2,
            explanation: 'P = A / t = 500 J / 10 s = 50 W.',
          },
          {
            question: 'Potensial energiya qaysi formula orqali topiladi?',
            options: ['E_p = m · v² / 2', 'E_p = m · g · h', 'E_p = F · t', 'E_p = m · a'],
            correctIndex: 1,
            explanation: 'Yer sirtidan h balandlikdagi jismning potensial energiyasi E_p = mgh ga teng.',
          },
        ],
      },
    ],
  },
  {
    subject: 'Ingliz tili',
    classroomId: 'all',
    difficulty: 'boshlangich',
    durationMinutes: 10,
    topics: [
      {
        titleSuffix: 'Present Perfect & Modal Verbs',
        questions: [
          {
            question: 'Choose the right form: "She ___ already finished her project."',
            options: ['have', 'was', 'has', 'did'],
            correctIndex: 2,
            explanation: 'Uchinchi shaxs birlikda ("She") Present Perfect uchun "has" + V3 ishlatiladi.',
          },
          {
            question: 'Which modal verb expresses strong obligation?',
            options: ['must', 'might', 'could', 'may'],
            correctIndex: 0,
            explanation: '"Must" qat’iy majburiyat va zaruratni bildiradi.',
          },
          {
            question: 'Complete the sentence: "We have lived in Tashkent ___ 2018."',
            options: ['for', 'during', 'from', 'since'],
            correctIndex: 3,
            explanation: 'Aniq boshlanish nuqtasi (2018) oldidan "since" ishlatiladi.',
          },
          {
            question: 'Select the correct comparative form: "This task is ___ than the previous one."',
            options: ['more easy', 'easier', 'easiest', 'most easy'],
            correctIndex: 1,
            explanation: '"Easy" sifatining qiyosiy darajasi "easier" shaklida yasaladi.',
          },
          {
            question: 'Find the antonym of the word "ancient":',
            options: ['historic', 'old', 'modern', 'traditional'],
            correctIndex: 2,
            explanation: '"Ancient" (qadimiy) so‘zining ziddi — "modern" (zamonaviy).',
          },
        ],
      },
      {
        titleSuffix: 'Reported Speech & Phrasal Verbs',
        questions: [
          {
            question: 'Convert to reported speech: Ali said, "I am tired." -> Ali said that he ___ tired.',
            options: ['is', 'was', 'were', 'has been'],
            correctIndex: 1,
            explanation: 'O‘zlashtirma gapda Present Simple ("am") o‘tgan zamonga ("was") o‘zgaradi.',
          },
          {
            question: 'What does the phrasal verb "give up" mean?',
            options: ['taslim bo‘lmoq / tashlamoq', 'boshlamoq', 'topib olmoq', 'yordam bermoq'],
            correctIndex: 0,
            explanation: '"Give up" — odatni tashlash yoki taslim bo‘lish ma’nosini beradi.',
          },
          {
            question: 'Choose the right connector: "___ it was raining, they played football."',
            options: ['Because', 'Therefore', 'Unless', 'Although'],
            correctIndex: 3,
            explanation: 'Qarama-qarshi mazmundagi gaplarni bog‘lash uchun "Although" (garchi... bo‘lsa ham) ishlatiladi.',
          },
          {
            question: 'Select the correct question tag: "You can speak English, ___?"',
            options: ['do you', 'aren’t you', 'can’t you', 'did you'],
            correctIndex: 2,
            explanation: 'Gapda "can" modal fe’li bo‘lsa, tasdiq gap oxirida inkor tag "can’t you" keladi.',
          },
          {
            question: 'Choose the right preposition: "He is good ___ solving math problems."',
            options: ['at', 'on', 'with', 'to'],
            correctIndex: 0,
            explanation: 'Biror sohada mohir ekanlikni bildirish uchun "good at" birikmasi ishlatiladi.',
          },
        ],
      },
    ],
  },
  {
    subject: 'Informatika',
    classroomId: 'all',
    difficulty: 'yuqori',
    durationMinutes: 15,
    topics: [
      {
        titleSuffix: 'Funksiyalar, lug‘atlar va algoritmlar',
        questions: [
          {
            question: 'Python tilida funksiya e’lon qilish uchun qaysi kalit so‘z ishlatiladi?',
            options: ['function', 'def', 'func', 'define'],
            correctIndex: 1,
            explanation: 'Pythonda funksiyalar `def` kalit so‘zi yordamida yaratiladi.',
          },
          {
            question: 'Ikkilik (binary) sanoq tizimidagi `1011₂` soni o‘nlik tizimda nechaga teng?',
            options: ['9', '10', '13', '11'],
            correctIndex: 3,
            explanation: '1·8 + 0·4 + 1·2 + 1·1 = 8 + 2 + 1 = 11.',
          },
          {
            question: 'Python lug‘atidan (dict) barcha kalitlarni olish metodi qaysi?',
            options: ['.keys()', '.values()', '.items()', '.getAll()'],
            correctIndex: 0,
            explanation: '`.keys()` metodi lug‘atdagi barcha kalitlar ro‘yxatini qaytaradi.',
          },
          {
            question: 'Tartiblangan massivda ikkilik qidiruv (Binary Search) algoritmining murakkabligi qancha?',
            options: ['O(n)', 'O(n²)', 'O(log n)', 'O(1)'],
            correctIndex: 2,
            explanation: 'Har qadamda qidiruv sohasi 2 barobar qisqargani uchun murakkablik O(log n) ga teng.',
          },
          {
            question: '`print(type({1, 2, 3}))` natijasi qanday bo‘ladi?',
            options: ["<class 'list'>", "<class 'set'>", "<class 'dict'>", "<class 'tuple'>"],
            correctIndex: 1,
            explanation: 'Jingalak qavs ichida kalitsiz yozilgan elementlar to‘plam (`set`) turini bildiradi.',
          },
        ],
      },
      {
        titleSuffix: 'Veb-texnologiyalar va ma’lumotlar bazasi',
        questions: [
          {
            question: 'SQL tilida jadvaldan ma’lumotlarni tanlab olish buyrug‘i qaysi?',
            options: ['SELECT', 'UPDATE', 'INSERT', 'REMOVE'],
            correctIndex: 0,
            explanation: 'Ma’lumotlarni o‘qish va filtrlash uchun `SELECT` operatori qo‘llaniladi.',
          },
          {
            question: 'HTTP protokolida muvaffaqiyatli javob kodi qaysi?',
            options: ['404', '500', '200', '302'],
            correctIndex: 2,
            explanation: '200 OK status kodi so‘rov muvaffaqiyatli bajarilganini bildiradi.',
          },
          {
            question: 'HTML hujjatda eng katta sarlavha tegi qaysi?',
            options: ['<h6>', '<head>', '<title>', '<h1>'],
            correctIndex: 3,
            explanation: '`<h1>` tegi sahifadagi asosiy va eng yirik sarlavhani belgilaydi.',
          },
          {
            question: '1 Kilobayt (KB) necha baytga teng?',
            options: ['1000 bayt', '1024 bayt', '512 bayt', '2048 bayt'],
            correctIndex: 1,
            explanation: 'Ikkilik sanoq o‘lchovida 1 KB = 2¹⁰ = 1024 bayt.',
          },
          {
            question: 'Qaysi ma’lumotlar tuzilmasi LIFO (oxirgi kirgan — birinchi chiqadi) tamoyilida ishlaydi?',
            options: ['Queue (Navbat)', 'Hash Table', 'Stack (Stek)', 'Linked List'],
            correctIndex: 2,
            explanation: 'Stack (stek) tuzilmasida oxirgi qo‘shilgan element birinchi olinadi (LIFO).',
          },
        ],
      },
    ],
  },
  {
    subject: 'Ona tili',
    classroomId: 'all',
    difficulty: 'boshlangich',
    durationMinutes: 10,
    topics: [
      {
        titleSuffix: 'So‘z turkumlari va kelishiklar',
        questions: [
          {
            question: 'O‘zbek tilida nechta kelishik mavjud?',
            options: ['5 ta', '6 ta', '7 ta', '4 ta'],
            correctIndex: 1,
            explanation: 'Bosh, qaratqich, tushum, jo‘nalish, o‘rin-payt va chiqish — jami 6 ta kelishik bor.',
          },
          {
            question: 'Qaratqich kelishigi qo‘shimchasini ko‘rsating.',
            options: ['-ni', '-ga', '-dan', '-ning'],
            correctIndex: 3,
            explanation: 'Qaratqich kelishigi "-ning" qo‘shimchasi bilan yasaladi (kimning? nimaning?).',
          },
          {
            question: 'Harakat va holatni bildiruvchi mustaqil so‘z turkumi qaysi?',
            options: ['Fe’l', 'Ot', 'Sifat', 'Ravish'],
            correctIndex: 0,
            explanation: 'Fe’l shaxs yoki narsaning harakati va holatini bildiradi.',
          },
          {
            question: 'Qaysi qatorda yasama sifat berilgan?',
            options: ['yashil', 'baland', 'bilimli', 'yaxshi'],
            correctIndex: 2,
            explanation: '"Bilim" otiga "-li" yasovchi qo‘shimchasi qo‘shilib "bilimli" yasama sifati hosil bo‘lgan.',
          },
          {
            question: 'Omonim (shakldosh) so‘z qatnashgan variantni toping:',
            options: ['tez — sekin', 'yuz (son) — yuz (a’zo)', 'go‘zal — chiroyli', 'daraxt — barg'],
            correctIndex: 1,
            explanation: 'Talaffuzi va yozilishi bir xil, lekin ma’nolari har xil so‘zlar omonimlar deyiladi.',
          },
        ],
      },
      {
        titleSuffix: 'Fonetika, urg‘u va tinish belgilari',
        questions: [
          {
            question: 'O‘zbek tilida nechta unli tovush bor?',
            options: ['6 ta', '8 ta', '5 ta', '24 ta'],
            correctIndex: 0,
            explanation: 'Hozirgi o‘zbek adabiy tilida 6 ta unli tovush mavjud: a, o, i, u, e, o‘.',
          },
          {
            question: 'Qaysi so‘zda tutuq belgisi (’) to‘g‘ri qo‘yilgan?',
            options: ['ma’ktab', 'a’lo', 'kitob’', 'qalam’'],
            correctIndex: 1,
            explanation: '"A’lo" so‘zida unlidan keyin cho‘ziqlik bildirish uchun tutuq belgisi qo‘yiladi.',
          },
          {
            question: 'O‘zbek tilidagi ko‘pchilik so‘zlarda urg‘u odatda qaysi bo‘g‘inga tushadi?',
            options: ['Birinchi bo‘g‘inga', 'O‘rtadagi bo‘g‘inga', 'Oxirgi bo‘g‘inga', 'Urg‘u tushmaydi'],
            correctIndex: 2,
            explanation: 'O‘zbek tilida so‘z urg‘usi odatda oxirgi bo‘g‘inga tushadi.',
          },
          {
            question: 'Bo‘g‘iz undoshini belgilang:',
            options: ['x', 'q', 'g‘', 'h'],
            correctIndex: 3,
            explanation: '"h" tovushi hosil bo‘lish o‘rniga ko‘ra bo‘g‘iz undoshi hisoblanadi.',
          },
          {
            question: 'Dialog va ko‘chirma gaplarda nutq egasining gapi qanday tinish belgisi ichiga olinadi?',
            options: ['Qavs ()', 'Qo‘shtirnoq (« »)', 'Nuqtali vergul (;)', 'Ikki nuqta (:)'],
            correctIndex: 1,
            explanation: 'Ko‘chirma gap muallif gapi bilan bir qatorda yozilganda qo‘shtirnoq ichiga olinadi.',
          },
        ],
      },
    ],
  },
  {
    subject: 'Kimyo',
    classroomId: 'all',
    difficulty: 'yuqori',
    durationMinutes: 15,
    topics: [
      {
        titleSuffix: 'Davriy sistema va kimyoviy bog‘lanish',
        questions: [
          {
            question: 'Kislorodning (O) davriy sistemadagi tartib raqami nechaga teng?',
            options: ['6', '8', '16', '7'],
            correctIndex: 1,
            explanation: 'Kislorod 8-tartib raqamida (II davr, VI A guruh) joylashgan.',
          },
          {
            question: 'NaCl (osh tuzi) molekulasida qanday kimyoviy bog‘lanish mavjud?',
            options: ['Kovalent qutbsiz', 'Metall bog‘lanish', 'Vodorod bog‘lanish', 'Ion bog‘lanish'],
            correctIndex: 3,
            explanation: 'Tipik metall (Na) va tipik metalmas (Cl) orasida ion bog‘lanish hosil bo‘ladi.',
          },
          {
            question: 'O₂ molekulasidagi kimyoviy bog‘lanish turini ko‘rsating:',
            options: ['Kovalent qutbsiz', 'Kovalent qutbli', 'Ion', 'Donor-akseptor'],
            correctIndex: 0,
            explanation: 'Bir xil metalmas atomlari orasida kovalent qutbsiz bog‘lanish yuzaga keladi.',
          },
          {
            question: 'Uglerod atomining nisbiy atom massasi Ar(C) nechaga teng?',
            options: ['14', '16', '12', '24'],
            correctIndex: 2,
            explanation: 'Uglerodning nisbiy atom massasi 12 ga teng.',
          },
          {
            question: 'Avogadro doimiysi qiymati qancha (mol⁻¹)?',
            options: ['6.02 · 10²³', '3.14 · 10²³', '9.8 · 10²²', '1.6 · 10⁻¹⁹'],
            correctIndex: 0,
            explanation: '1 mol moddada N_A = 6.02 · 10²³ ta zarra mavjud.',
          },
        ],
      },
      {
        titleSuffix: 'Oksidlanish-qaytarilish va eritmalar',
        questions: [
          {
            question: 'H₂SO₄ birikmasida oltingugurtning (S) oksidlanish darajasi nechaga teng?',
            options: ['+4', '-2', '+6', '+2'],
            correctIndex: 2,
            explanation: '2·(+1) + x + 4·(-2) = 0 => x = +6.',
          },
          {
            question: 'Neytral muhitda eritmaning pH ko‘rsatkichi nechaga teng bo‘ladi?',
            options: ['0', '7', '14', '1'],
            correctIndex: 1,
            explanation: 'Toza suv va neytral eritmalar uchun pH = 7.',
          },
          {
            question: '100 g eritmada 20 g tuz eritilgan bo‘lsa, tuzning massa ulushi necha foiz?',
            options: ['25%', '10%', '80%', '20%'],
            correctIndex: 3,
            explanation: 'ω = (20 / 100) · 100% = 20%.',
          },
          {
            question: 'Oksidlanish jarayonida atom elektronlarni...',
            options: ['yo‘qotadi (beradi)', 'qabul qiladi', 'o‘zgartirmaydi', 'bo‘ladi'],
            correctIndex: 0,
            explanation: 'Oksidlanish — elektron berish jarayoni, qaytarilish esa elektron biriktirishdir.',
          },
          {
            question: 'Temirning (Fe) kimyoviy belgisi lotincha qaysi so‘zdan olingan?',
            options: ['Ferrum', 'Aurum', 'Argentum', 'Cuprum'],
            correctIndex: 0,
            explanation: 'Fe belgisi lotincha "Ferrum" so‘zidan kelib chiqqan.',
          },
        ],
      },
    ],
  },
];

function hashMonthIndex(monthKey: string): number {
  let acc = 0;
  for (let i = 0; i < monthKey.length; i += 1) {
    acc = (acc * 31 + monthKey.charCodeAt(i)) % 100000;
  }
  return acc;
}

export function generateMonthlyTestsFromBank(
  monthKey: string,
  createdBy = 'Smart School Oylik Tizim',
  createdAt?: string
): PracticeTest[] {
  const monthLabel = formatMonthLabelUz(monthKey);
  const dateStr = createdAt || `${monthKey}-01`;
  const monthSeed = hashMonthIndex(monthKey);

  return MONTHLY_TEMPLATE_BANK.map((spec, idx) => {
    const topicIdx = (monthSeed + idx) % spec.topics.length;
    const topic = spec.topics[topicIdx];
    const uniqueSuffix = Date.now().toString(36).slice(-4);
    const id = `tst-m-${monthKey}-${idx + 1}-${uniqueSuffix}`;

    return {
      id,
      title: `${monthLabel}: ${topic.titleSuffix}`,
      subject: spec.subject,
      classroomId: spec.classroomId,
      difficulty: spec.difficulty,
      durationMinutes: spec.durationMinutes,
      createdBy,
      createdAt: dateStr,
      monthKey,
      isAutoMonthly: true,
      questions: topic.questions.map((q, qIdx) => ({
        ...q,
        id: `q-m-${monthKey}-${idx + 1}-${qIdx + 1}-${uniqueSuffix}`,
      })),
    };
  });
}
