# SinfReja — Maktab sinflari, davomat va baholash boshqaruvi

**SinfReja** — maktablar va o‘quv markazlari uchun mo‘ljallangan yagona raqamli boshqaruv tizimi. Tizim administrator, o‘qituvchi, o‘quvchi va ota-onalar o‘rtasidagi kundalik o‘quv jarayonini (sinflar, dars jadvali, davomat, uy vazifalari, baholash, o‘quvchi ko‘chirish tarixi, analitik hisobotlar va bildirishnomalar) yagona platformada birlashtiradi.

---

## 1. Loyiha hal qiladigan muammo va foydalanuvchilar

- **Muammo:** An’anaviy qog‘oz jurnallar va tarqoq jadval fayllarida davomat takrorlanishi, o‘quvchi boshqa sinfga o‘tkazilganda baho tarixi yo‘qolishi, o‘qituvchilar o‘rtasida ruxsat nazoratining yo‘qligi hamda ota-onalarga natijalarni tezkor yetkazish qiyinligi.
- **Maqsadli foydalanuvchilar (4 ta rol):**
  1. **Administrator:** Sinflar, fanlar, o‘qituvchi hisoblarini yaratadi; o‘quvchilarni biriktiradi, ko‘chiradi yoki arxivlaydi; umumiy hisobotlarni nazorat qiladi.
  2. **O‘qituvchi:** Faqat o‘ziga biriktirilgan sinf va fanlar bo‘yicha davomat kiritadi, baho qo‘yadi va uy vazifalarini tekshiradi.
  3. **O‘quvchi:** Shaxsiy kabinetida o‘z davomati, fanlar bo‘yicha o‘rtacha ballari, dars jadvali va uy vazifalarini ko‘radi.
  4. **Ota-ona:** Farzandining davomat o‘zgarishlari va yangi baholari bo‘yicha avtomatik bildirishnomalar hamda hisobotlarni kuzatadi.

---

## 2. Asosiy sahifalar va funksional imkoniyatlar

| Sahifa | Vazifasi |
| --- | --- |
| **Login sahifasi** | Elektron pochta va parol bilan kirish, namuna hisoblar orqali tezkor kirish |
| **Administrator Dashboard** | Maktab bo‘yicha jami sinf, o‘qituvchi, faol/arxivlangan o‘quvchilar, umumiy davomat % va o‘zlashtirish ko‘rsatkichlari |
| **Sinflar va fanlar boshqaruvi** | Sinf yaratish/tahrirlash, o‘qituvchi akkaunti ochish (`is_active` boshqaruvi), fanlar katalogi va `class_subjects` biriktiruvlari |
| **O‘quvchilar ro‘yxati va qidiruv** | Qidiruv, qo‘shish/tahrirlash (kod, tug‘ilgan yil, telefon), boshqa sinfga tarix bilan ko‘chirish, arxivlash va tiklash |
| **Davomat jurnali** | Sinf va sana (`lesson_date`) bo‘yicha davomat kiritish, `(student_id, lesson_date)` takrorlanmasligi nazorati |
| **Baholar jurnali** | `5-ballik`, `100-ballik` va `Harfli` mezonlar; qat’iy diapazon validatsiyasi; fan kesimida o‘rtacha ball va o‘qish darajasi |
| **Dars jadvali va Uy vazifalari** | Haftalik jadval, bugungi darslar bloki, uy vazifalari topshirish holati |
| **Hisobotlar va diagrammalar** | Sana oralig‘i, sinf, fan, o‘quvchi va arxiv holati bo‘yicha filtrlash; SVG dinamika grafigi; **CSV** va **PDF/Chop etish** |
| **O‘quvchi va Ota-ona kabinetlari** | Shaxsiy natijalar, fan o‘rtachalari va avtomatik davomat/baho bildirishnomalari |

---

## 3. Arxitektura va ma’lumotlar saqlanishi

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons.
- **Backend:** Express.js (`server.ts`, port `3000`).
- **Ma’lumotlar saqlanishi va sinxronizatsiya:**
  - Server tomonida atomik yozuvli JSON ma’lumotlar bazasi (`data/sinfreja-db.json`) saqlanadi.
  - Frontend REST API (`POST /api/auth/login`, `GET /api/store`, `PUT /api/store`, `GET /api/health`) orqali `Authorization: Bearer <token>` bilan bog‘langan.
  - **Server javob bermasa yoki tarmoq uzilsa:** Tizim qulamaydi — brauzerdagi `localStorage` zaxira xotirasiga tayanib ishlashda davom etadi, foydalanuvchiga ogohlantirish va **"Qayta ulanish"** tugmasini ko‘rsatadi. Kutilmagan render xatolari `ErrorBoundary` orqali ushlanadi.

---

## 4. Ma’lumotlar bazasi modeli va ER diagrammasi

```mermaid
erDiagram
    users ||--o| teachers : "user_id"
    users ||--o| students : "user_id (ixtiyoriy)"
    classes ||--o{ students : "class_id"
    classes ||--o{ class_subjects : "class_id"
    subjects ||--o{ class_subjects : "subject_id"
    teachers ||--o{ class_subjects : "teacher_id"
    students ||--o{ attendance : "student_id"
    classes ||--o{ attendance : "class_id"
    students ||--o{ grades : "student_id"
    subjects ||--o{ grades : "subject_id"
    teachers ||--o{ grades : "teacher_id"

    users {
        string id PK
        string full_name
        string email UK
        string password_hash
        string role
        boolean is_active
        string created_at
    }
    students {
        string id PK
        string user_id FK
        string class_id FK
        string student_code
        number birth_year
        string status
    }
    teachers {
        string id PK
        string user_id FK
        string full_name
        string specialization
    }
    classes {
        string id PK
        string name
        string grade_level
        string academic_year
    }
    subjects {
        string id PK
        string name
    }
    class_subjects {
        string id PK
        string class_id FK
        string subject_id FK
        string teacher_id FK
    }
    attendance {
        string id PK
        string student_id FK
        string class_id FK
        string lesson_date
        string status
        string marked_by
    }
    grades {
        string id PK
        string student_id FK
        string subject_id FK
        string teacher_id FK
        number score
        number max_score
        string note
        string graded_at
    }
```

### Jadvallar qisqacha tavsifi
- `users`: Foydalanuvchilar, xeshlangan parol (`password_hash`), rol (`admin | teacher | student | parent`) va faollik (`is_active`).
- `students`: Sinfga biriktirilgan o‘quvchilar, `student_code`, `birth_year`, `status` (`active | archived`).
- `teachers` va `subjects`: O‘qituvchi mutaxassisligi va fanlar katalogi.
- `class_subjects`: Qaysi sinfda qaysi fanni qaysi o‘qituvchi o‘tishini bog‘lovchi jadval.
- `attendance`: Har bir `(student_id, lesson_date)` juftligi bo‘yicha yagona davomat qaydi.
- `grades`: Fan, nazorat turi, ball, sana va izohlar tarixi.

---

## 5. Xavfsizlik va biznes qoidalari

1. **Parol va sessiya xavfsizligi:** Parollar xeshlangan ko‘rinishda saqlanadi; server `POST /api/auth/login` orqali HMAC-SHA256 bilan imzolangan `Bearer` token beradi va `GET /api/store` javoblarida `password_hash` maydonini tozalanadi.
2. **Ma’lumot izolyatsiyasi (RBAC):**
   - `GET /api/store` o‘quvchi va ota-ona rollariga **faqat o‘ziga/farzandiga tegishli** sinf, baho, davomat va bildirishnomalarni yuboradi.
   - `PUT /api/store` o‘qituvchiga faqat o‘ziga biriktirilgan sinf va fanlar bo‘yicha davomat/baho yozishga ruxsat beradi; o‘quvchi va ota-ona faqat o‘z bildirishnomalarini o‘qilgan deb belgilashi mumkin.
   - Frontendda rol almashtirish faqat `admin` hisobi uchun ochiq.
3. **Davomat takrorlanmasligi:** Bir o‘quvchi va bir `lesson_date` uchun ikkinchi yozuv ochilmaydi (mavjud yozuv yangilanadi).
4. **Baholar diapazoni:** `5-ballik` tizimda `1–5`, `100-ballik` va `Harfli` tizimda `0–100` diapazoni ham klientda, ham serverda tekshiriladi.
5. **Arxivlash:** Arxivlangan o‘quvchilar kundalik davomat va yangi baholashdan chiqariladi, ammo hisobotlarda va tarixiy jadvallarda saqlanadi.

---

## 6. Mahalliy ishga tushirish bo‘yicha ko‘rsatma

### Talablar
- Node.js `v20+` (tavsiya `v22+`)
- `npm`

### Ishga tushirish qadamlari
```bash
# 1. Bog‘liqliklarni o‘rnatish
npm install

# 2. Muhit o‘zgaruvchilari namunasini nusxalash (ixtiyoriy)
cp .env.example .env

# 3. Ishlab chiqish rejimida ishga tushirish (http://localhost:3000)
npm run dev
```

### Ishlab chiqarish (Production) yig‘ish va ishga tushirish
```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

### Namuna kirish hisoblari
| Rol | Elektron pochta | Parol |
| --- | --- | --- |
| Administrator | `admin@sinfreja.uz` | `admin123` |
| O‘qituvchi (Matematika) | `olimjon@sinfreja.uz` | `teacher123` |
| O‘quvchi | `azizbek@sinfreja.uz` | `student123` |
| Ota-ona | `otaona@sinfreja.uz` | `parent123` |

---

## 7. 7 kunlik ish rejasi (Bajarilgan natijalar)

| Kun | Vazifa | Natija |
| --- | --- | --- |
| **1-kun** | Muammo tahlili, texnik talablar, UI wireframe va GitHub tuzilmasi | Sahifalar xaritasi va repository tayyorlandi |
| **2-kun** | Responsive frontend sahifalari, navigatsiya va formalar | Barcha asosiy sahifalar prototipi yaratildi |
| **3-kun** | Ma’lumotlar modeli, Express backend (`server.ts`) va CRUD API | `data/sinfreja-db.json` bilan saqlovchi backend qo‘shildi |
| **4-kun** | Frontend–backend integratsiyasi, Login va rolga asoslangan ruxsatlar | Tokenli kirish va rol izolyatsiyasi yo‘lga qo‘yildi |
| **5-kun** | Analitik hisobotlar, SVG dinamika grafigi, CSV/PDF eksport, ko‘rgazmali qatlamlar | MVP to‘liq funksional holatga keltirildi |
| **6-kun** | Xavfsizlik tekshiruvi, validatsiya, xatolarni boshqarish (`ErrorBoundary`) | Tekshirilgan va offline-barqaror versiya tayyor |
| **7-kun** | Taqdimot, jonli demo va hakamlar savollariga tayyorgarlik | Demo ssenariysi va hujjatlar yakunlandi |

---

## 8. Skrinshotlar va jamoa taqsimoti (Topshirish oldidan to‘ldirish uchun)

### Asosiy sahifalar skrinshotlari
1. `docs/screenshots/login.png` — Kirish sahifasi va tezkor rol tanlash
2. `docs/screenshots/dashboard.png` — Administrator boshqaruvi va sinf ko‘rsatkichlari
3. `docs/screenshots/attendance-grades.png` — Davomat va baholar jurnali
4. `docs/screenshots/reports.png` — Hisobotlar va baholar dinamikasi grafigi

### Jamoa a’zolari va vazifalar taqsimoti
- **1-a’zo (Backend & DB):** Express API, tokenli autentifikatsiya, RBAC va ma’lumotlar bazasi sxemasi
- **2-a’zo (Frontend UI):** Dashboard, sinflar, davomat va baholar jurnali interfeyslari
- **3-a’zo (Analytics & QA):** Hisobotlar, CSV/PDF eksport, validatsiya testlari va taqdimot

---

## 9. Hakamlar himoyasi uchun tezkor eslatma (5 ta tekshiruv savoli)

1. **Loyiha qaysi muammoni hal qiladi va kim foydalanadi?**  
   Maktablarda davomat, baholash, sinfdan-sinfga o‘tkazish tarixi va ota-ona xabardorligini yagona tizimga keltiradi; Administrator, O‘qituvchi, O‘quvchi va Ota-onalar foydalanadi.
2. **Ma’lumot qayerda saqlanadi va frontend backend bilan qanday bog‘langan?**  
   Ma’lumotlar backenddagi `data/sinfreja-db.json` faylida saqlanadi va frontend bilan `/api/auth/login`, `GET /api/store`, `PUT /api/store` REST API hamda `Authorization: Bearer` token orqali bog‘langan.
3. **Noto‘g‘ri ma’lumot kiritilsa yoki server javob bermasa nima sodir bo‘ladi?**  
   Noto‘g‘ri baho diapazoni va takroriy davomat ham klientda, ham serverda bloklanadi. Server javob bermasa ilova qulamaydi: `localStorage` zaxira rejimiga o‘tib, **"Qayta ulanish"** tugmasini ko‘rsatadi; render xatolari esa `ErrorBoundary` orqali ushlanadi.
4. **Foydalanuvchi boshqa odamning ma’lumotlariga kira olmasligi qanday ta‘minlangan?**  
   Server `GET /api/store` da o‘quvchi va ota-onaga faqat o‘ziga/farzandiga tegishli yozuvlarni qaytaradi, `PUT /api/store` da o‘qituvchining sinf/fan huquqini tekshiradi, frontendda esa rol almashtirish faqat administrator uchun ochiq.
