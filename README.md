# مختبر علوم الحديث النبوي | Hadith Sciences Studio

تطبيق ويب تقدمي (PWA) تفاعلي ذكي باللغة العربية (`dir="rtl"`) لتعليم **علوم الحديث النبوي** على منهج أهل السنة والجماعة، ضمن مؤسسة **`Anubisland`** على GitHub.

## الأركان العلمية المغطاة
1. **مصطلح الحديث وأنواعه:** المتواتر والآحاد (المشهور، العزيز، الغريب)، المقبول والمردود (الصحيح لذاته ولغيره، الحسن لذاته ولغيره، الضعيف وأسبابه)، المرفوع والموقوف والمقطوع.
2. **الجرح والتعديل والطبقات:** مراتب التعديل الست ومراتب التجريح الست، قواعد الترجيح عند التعارض، وتراجم تطبيقية وشبكات الشيوخ والتلاميذ.
3. **العلل والتخريج:** كشف العلل الخفية (وصل المرسل، الإدراج، القلب)، والاعتبار والمتابعات والشواهد.
4. **شرح الحديث وفقهه:** الربط بين ثبوت السند وفقه المتن، ومنهج دفع التعارض الظاهري (`مختلف الحديث`: الجمع، فالنسخ، فالترجيح).

## المزايا التفاعلية
- **مختبر فحص السند والحكم على الحديث:** فحص الشروط الخمسة للحديث الصحيح خطوة بخطوة على حالات إسنادية واقعية مع الحكم المعلل والموثق.
- **مستكشف الأنواع والعلل + شجرة الحكم التفاعلية:** بطاقات مقارنة بصرية بين المصطلحات المتقاربة وشجرة اتخاذ قرار لتصنيف الحديث.
- **اختبارات تشخيصية وبطاقات مراجعة:** حفظ التقدم محلياً في `localStorage` دون الحاجة لتسجيل دخول.
- **جاهزية PWA كاملة:** يعمل دون إنترنت عبر `sw.js` مع `manifest.json` وأيقونات مربعة (`152×152`، `192×192`، `512×512`) ومسارات نسبية جاهزة لـ **GitHub Pages**.

## هيكل المشروع
```text
hadith-sciences-studio/
├── index.html                  # الواجهة الرئيسية (Arabic RTL + PWA)
├── manifest.json               # بيان تطبيق الويب التقدمي
├── sw.js                       # Service Worker للعمل دون إنترنت
├── .nojekyll                   # لتوافق GitHub Pages المباشر
├── css/
│   └── styles.css              # نظام التصميم (وضع نهاري وليلي واستجابة كاملة)
├── js/
│   └── app.js                  # محرك المختبر والشجرة والاختبارات والبطاقات
├── data/
│   └── hadith-sciences.json    # قاعدة البيانات العلمية المنظمة والقابلة للتوسع
└── icons/
    ├── icon.svg
    ├── icon-152.png
    ├── icon-192.png
    └── icon-512.png
```

## التشغيل والنشر على GitHub Pages
- لا يحتاج التطبيق إلى خطوة بناء (Zero-build static PWA).
- للنشر على GitHub Pages تحت `Anubisland/hadith-sciences-studio`: ارفع الملفات إلى الفرع `main` وفعّل **Settings → Pages → Deploy from a branch (`main` / `root`)**.
- للتجربة محلياً:
  ```bash
  python -m http.server 8080
  ```
  ثم افتح `http://localhost:8080`.

## Hosting (English)

Hadith Sciences Studio is an Arabic, zero-build static PWA for learning the hadith sciences.

- **Live:** https://hadith.elwazir.org/ (self-hosted static site behind Cloudflare).
- **Run locally:** `python3 -m http.server 8080`, then open `http://localhost:8080`.
- **Build:** none; the files are served as-is. When changing `css/styles.css` or `js/app.js`, bump the `?v=` query in `index.html` and `sw.js` together with `CACHE_NAME`.
- **Deploy:** `scripts/deploy_elwazir.sh` (needs SSH access to the host). GitHub Pages keeps working unchanged (all paths are relative).
