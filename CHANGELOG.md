# O'zgarishlar tarixi (CHANGELOG)

Format: [Keep a Changelog](https://keepachangelog.com/), versiyalar: [SemVer](https://semver.org/).

## [Unreleased]

### Qo'shildi
- Login himoyasi: bitta telefon raqamga 5 marta noto'g'ri parol kiritilsa, hisob 15 daqiqaga bloklanadi.
- Unit testlar (`npm run test:unit`) va test qamrovi (`npm run test:coverage`).

### Tuzatildi
- Parol uzunligining yuqori chegarasi yo'q edi: endi 8..128 belgi.

## [0.3.0] - 2026-12-01
### O'zgardi
- Mahsulot rasmlari alohida keshlanadigan manzildan beriladi.
### Tuzatildi
- Buyurtmani bekor qilishdagi va xavfsizlikdagi kamchiliklar.

## [0.2.0] - 2026-11-15
### Qo'shildi
- `DEMO_SEED=1` bo'lsa server ishga tushganda namunaviy mahsulotlar qo'shiladi.
### O'zgardi
- Hisobot rasmlari, `.docx` va tadbirkorlik fayllari gitga qo'shilmaydi.

## [0.1.0] - 2026-11-13
### Qo'shildi
- Birinchi versiya: mijoz, admin, yetkazuvchi va hisoblovchi rollari, savat, buyurtma, PDF chek.
- Bepul hosting (Render + Neon PostgreSQL) uchun sozlamalar.
