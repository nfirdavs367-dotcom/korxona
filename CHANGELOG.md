# O'zgarishlar tarixi (CHANGELOG)

Format: [Keep a Changelog](https://keepachangelog.com/), versiyalar: [SemVer](https://semver.org/).

## [Unreleased]

## [1.0.1] - 2026-12-13

### O'zgardi
- Ro'yxatdan o'tish va xodim paroli oynasida parol 8..128 belgi ekani ekranda ham tekshiriladi (#1, PR #2).

## [1.0.0] - 2026-12-13

### Qo'shildi
- Login himoyasi: bitta telefon raqamga 5 marta noto'g'ri parol kiritilsa, hisob 15 daqiqaga bloklanadi.
- Unit testlar (`npm run test:unit`) va test qamrovi (`npm run test:coverage`).

### Tuzatildi
- Parol uzunligining yuqori chegarasi yo'q edi: endi 8..128 belgi.

## [0.2.0] - 2026-11-15
### Qo'shildi
- `DEMO_SEED=1` bo'lsa server ishga tushganda namunaviy mahsulotlar qo'shiladi.
### O'zgardi
- Hisobot rasmlari, `.docx` va tadbirkorlik fayllari gitga qo'shilmaydi.

## [0.1.0] - 2026-11-13
### Qo'shildi
- Birinchi versiya: mijoz, admin, yetkazuvchi va hisoblovchi rollari, savat, buyurtma, PDF chek.
- Bepul hosting (Render + Neon PostgreSQL) uchun sozlamalar.
