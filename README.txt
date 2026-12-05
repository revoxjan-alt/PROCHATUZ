PROCHAT — Professional Multimedia Messenger
===========================================

ISHGA TUSHIRISH (Windows)
  1. Node.js (LTS) o'rnating: https://nodejs.org   (faqat bir marta)
  2. start.bat ustiga ikki marta bosing.
  3. Brauzer http://localhost:3000 ni ochadi. Ro'yxatdan o'ting.
     Birinchi ro'yxatdan o'tgan foydalanuvchi ADMIN bo'ladi.

  npm install KERAK EMAS — server faqat Node.js ichki modullaridan foydalanadi.

BOSHQA QURILMALAR / DO'STLAR BILAN
  - Bir Wi-Fi: server oynasida chiqqan  http://192.168.x.x:3000  manzilini oching.
    (Diqqat: LAN http da kamera/mikrofon ishlamaydi — brauzer talabi.)
  - Internetdan + video qo'ng'iroq: start-tunnel.bat (cloudflared kerak).
    U https://....trycloudflare.com havola beradi — videodagi kabi.

IMKONIYATLAR
  Chat: matn, rasm, video, fayl, ovozli xabar, javob berish, uzatish,
  reaksiyalar, mahkamlash, o'chirish ("Xabar o'chirilgan"), "yozmoqda...",
  tarmoqda/oxirgi marta, o'qildi belgilari, chatda va umumiy qidiruv, arxiv.
  Qo'ng'iroq: video/ovozli (WebRTC), mikrofon/kamera o'chirish, ekran ulashish,
  qo'ng'iroqlar tarixi.
  Sozlamalar: profil+avatar, 4 mavzu, 8 rang + o'z rangi, 5 shrift, shrift
  o'lchami, burchaklar, 10 ta fon + o'z rasmingiz, fon yorqinligi/xiralik,
  ixcham rejim, tovush, bildirishnoma, parol almashtirish.
  Admin panel, PROCHAT AI yordamchi bot (hisoblash, vaqt, sana).

FAYLLAR
  server.js        — server (REST + SSE + WebRTC signaling)
  public/          — index.html, css/style.css, js/app.js
  data/db.json     — foydalanuvchilar va xabarlar (avtomatik yaratiladi)
  uploads/         — yuklangan fayllar
  Port o'zgartirish:  set PORT=8080 && node server.js
