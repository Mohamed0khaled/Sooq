# نشر المتجر على الإنترنت

المتجر سيرفر Node عادي، فبيشتغل على أي استضافة بتدعم Node. المهم الوحيد: **قرص ثابت (persistent disk)**، لأن المنتجات والأوردرات والصور بتتحفظ في ملفات.

---

## الخيار 1 — Render (الأسهل، فيه مجاني للتجربة)

1. اعمل حساب على [render.com](https://render.com).
2. ارفع المشروع على GitHub الأول (ريبو خاص/عام، مش مهم).
3. من Render: **New → Web Service** → اختار الريبو.
4. الإعدادات:
   - Runtime: **Node**
   - Build Command: `npm install` (مفيش مكتبات، بس سيبها)
   - Start Command: `npm start`
5. من تبويب **Disks**: ضيف Disk:
   - Mount Path: `/opt/render/project/src/data`
   - Size: 1 GB (أصغر حاجة متاحة)
   > من غير الـ Disk ده، كل الأوردرات والصور هتتمسح مع كل إعادة تشغيل.
6. Deploy، وهياخد رابط زي `https://sooq-xxxx.onrender.com`.
7. افتح `/admin.html` وغيّر كلمة السر فورًا.

> ملاحظة: الخطة المجانية بتنام بعد فترة خمول وأول زيارة بعدها بتاخد ثواني. للاستخدام الجدي خد خطة مدفوعة صغيرة.

---

## الخيار 2 — Railway

1. [railway.app](https://railway.app) → **New Project → Deploy from GitHub**.
2. Railway بيكتشف Node لوحده. لو سأل عن Start Command: `npm start`.
3. ضيف **Volume** واربطه بالمسار `/app/data`.
4. من **Settings → Networking → Generate Domain** تاخد الرابط.

---

## الخيار 3 — سيرفر خاص (DigitalOcean / Hetzner / Contabo)

مناسب لو عايز تحكم كامل وسعر ثابت شهري.

```bash
# على السيرفر (Ubuntu)
sudo apt update && sudo apt install -y nodejs npm nginx
cd /var/www && git clone <repo> sooq && cd sooq
npm start   # للتجربة
```

بعدين خلّيه يشتغل دايمًا بـ pm2:

```bash
sudo npm i -g pm2
pm2 start server.js --name sooq
pm2 save && pm2 startup
```

و nginx كـ reverse proxy:

```nginx
server {
    listen 80;
    server_name sooq.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

وبعدها HTTPS مجاني بـ `sudo certbot --nginx -d sooq.example.com`.

---

## Docker (لو بتحب الحاويات)

```bash
docker build -t sooq .
docker run -d -p 3000:3000 -v "$(pwd)/data:/app/data" --name sooq sooq
```

المهم في الأمر: `-v` بيربط فولدر `data` بره الحاوية عشان البيانات تعيش.

---

## بعد النشر — تشيك ليست

- [ ] غيّرت كلمة سر لوحة التحكم من الإعدادات
- [ ] حطيت اسم الموقع الحقيقي
- [ ] حطيت رقم انستاباي ورقم فودافون كاش الصح
- [ ] حطيت رقم الواتساب بصيغة دولية (2010… من غير +)
- [ ] ظبطت سعر الشحن وحد الشحن المجاني
- [ ] مسحت المنتجات التجريبية وضيفت منتجاتك بصورها
- [ ] جرّبت أوردر تجريبي من الموبايل وشوفته في لوحة التحكم
- [ ] عملت نسخة احتياطية من `data/` بعد أول أوردر حقيقي

---

## حاجات مهمة في التشغيل

- **النسخ الاحتياطي:** ملف `data/db.json` + فولدر `data/uploads/`. خد نسخة منهم كل فترة (أو اعمل cron يرفعهم على Google Drive / GitHub خاص).
- **الدومين:** تقدر تربط دومين اشتريته (Namecheap / GoDaddy) من إعدادات الاستضافة، وبعدها HTTPS تلقائي.
- **المراقبة:** أي استضافة بتوريك الـ logs. لو الأوردرات وقفت، بص على الـ logs الأول.
- **تحديث الموقع:** عدّل الملفات وارفع تاني (git push) — البيانات في `data/` مش بتتأثر طالما الـ disk متظبط.
