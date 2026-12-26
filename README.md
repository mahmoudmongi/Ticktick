# مهام — منظّم مهام بنمط TickTick (PWA)

تطبيق مهام يعمل **بدون إنترنت أولًا**، قابل للتثبيت على **الكمبيوتر والجوال**، مع **مزامنة ثنائية الاتجاه
عبر Google Drive** و**نسخة احتياطية يومية** حتى لا تُفقد المهام أبدًا.

- واجهة عربية RTL كاملة + إنجليزية (LTR).
- وضع فاتح وداكن.
- كل شيء يعمل بلا شبكة؛ المزامنة تحدث عند توفرها.
- نفس الكود يعمل كتطبيق سطح مكتب (Chrome/Edge) وكتطبيق جوال (أندرويد/آيفون).

---

## الميزات

| المجال | ما يوجد |
| --- | --- |
| إضافة سريعة | فهم اللغة الطبيعية: «تقرير بكرة 10ص #عمل !عالية»، «موعد الطبيب 25/12 الساعة 5 م»، «جيم الاثنين الجاي»، `next monday 9am` |
| المهام | عنوان، ملاحظات، تاريخ، وقت، أولوية (4 مستويات)، وسوم، قوائم فرعية، تقدير بجلسات، تذكير، تكرار، تثبيت، «لن أنفذ» |
| التكرار | يومي، أيام العمل، أسبوعي، شهري، سنوي — تُنشأ النسخة التالية عند الإكمال |
| العروض | الوارد، اليوم، الأيام السبعة، كل المهام، المكتملة، لن أنفذ، المهملات، مشاريع، وسوم، تقويم، لوحة (Kanban)، مصفوفة أيزنهاور، تركيز (Pomodoro)، عادات |
| التقويم | خمس عروض: شهر، أسبوع، يوم (خط زمني بالساعات)، سنة (12 شهر مصغّر بنقاط انشغال)، وأجندة (60 يوم قادمة) — مع سحب وإفلات المهام، وإضافة سريعة داخل اليوم |
| تقاويم مشتركة | اشتراك في روابط ICS عامة (Google/Outlook/Apple) عبر بروكسي الـWorker — تظهر للقراءة فقط داخل التقويم |
| اللوحة (Kanban) | أعمدة مجمّعة بالأولوية أو القائمة أو الوسم أو التاريخ، سحب وإفلات بين الأعمدة، إضافة داخل العمود، طي الأعمدة |
| التفاصيل | لوحة تفاصيل جانبية لكل مهمة مع تعديل فوري وكل الحقول |
| البحث | لوحة أوامر سريعة (⌘K / Ctrl+K) تبحث في المهام والمشاريع والوسوم |
| السلة | حذف ناعم، استرجاع، حذف نهائي، إفراغ السلة، «حذف المكتملة» |
| التذكيرات | إشعارات المتصفح قبل الموعد (عند منح الإذن) + صوت، وتنبيه متكرر (كل ١٠/٣٠/٦٠ دقيقة) لحد ما تخلّص المهمة |
| التركيز | مؤقت بجولات (25/5)، ربط بجلسة بمهمة، سجل يومي وأسبوعي |
| العادات | سجل أسبوعي، سلاسل (streaks)، هدف أسبوعي، نسبة إنجاز |
| المزامنة | Google Drive `appDataFolder` — ملف رئيسي + نسخة يومية (آخر 14 يومًا) |
| الاختبارات | `npm test` — 89 اختبارًا لوحدات المنطق (تواريخ، فلترة، تكرار، دفع، تقويم، ICS) + توجيه الـWorker |

---

## التشغيل

```bash
npm install
npm run dev          # http://localhost:12000
```

بناء نسخة الإنتاج ومعاينتها:

```bash
npm run build
npm run preview      # نفس المنفذ 12000
```

فحص الأنواع والاختبارات:

```bash
npm run typecheck
npm test
```

---

## التثبيت كتطبيق

**ويندوز / ماك (Chrome أو Edge):**
1. افتح رابط التطبيق.
2. أيقونة «التثبيت» في شريط العنوان ← «تثبيت».
3. يعمل التطبيق في نافذة مستقلة وبلا إنترنت.

**أندرويد (Chrome):** القائمة (⋮) ← «إضافة إلى الشاشة الرئيسية» ← «تثبيت».

**آيفون/آيباد (Safari):** زر المشاركة ← «إضافة إلى الشاشة الرئيسية».

الأيقونات والبيانات الوصفية موجودة في `public/icons` ويولّدها `npm run icons` عند الحاجة.

---

## المزامنة والنسخ الاحتياطي على Google

اتبع الخطوات في [GOOGLE_SETUP.md](./GOOGLE_SETUP.md) للحصول على `Client ID`، ثم:

- الإعدادات ← «المزامنة والنسخ الاحتياطي» ← الصق `Client ID` ← «اربط حساب Google».
- أو ضعه في `.env` باسم `VITE_GOOGLE_CLIENT_ID` ليظهر جاهزًا.

كيف تعمل:

1. كل تعديل يُحفظ فورًا في `localStorage` على الجهاز (يعمل بلا إنترنت).
2. عند توفر الشبكة تُدمج نسخة الجهاز مع نسخة Drive **سجلًا بسجل** حسب `updatedAt` (الأحدث يفوز)،
   والحذف يُزامن كـ «شاهد حذف» (`deletedAt`) حتى لا تعود المهمة المحذوفة.
3. بعد الدمج يُرفع الملف الرئيسي `maham-backup.json` إلى مجلد التطبيق الخاص في Drive
   (`appDataFolder` — مخفي عن باقي ملفات المستخدم).
4. تُحفظ نسخة يومية `maham-history-YYYY-MM-DD.json` (آخر 14 يومًا) ويمكن استرجاع أي نسخة من الإعدادات.
5. المزامنة تلقائية بعد 6 ثوانٍ من أي تعديل، وعند عودة التركيز للنافذة، وكل دقيقتين.

> البيانات لا تمر بأي سيرفر وسيط: المتصفح يتحدث مع Google مباشرة، والملف داخل حسابك أنت.

---

## النشر على GitHub ثم Cloudflare Pages

### أ) رفع المشروع على GitHub

```bash
git init                       # لو مش موجود
git add .
git commit -m "Maham task manager"
git branch -M main
git remote add origin https://github.com/<username>/maham.git
git push -u origin main
```

> ما ترفعش `node_modules` ولا `dist` — موجودين في `.gitignore` أصلًا.

### ب) النشر على Cloudflare Pages

1. <https://dash.cloudflare.com/> ← **Workers & Pages** ← **Create** ← **Pages** ← **Connect to Git**.
2. اختار الريبو والفرع `main`.
3. إعدادات البناء:
   - **Framework preset:** `None` (أو Vite — نفس النتيجة)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variables (اختياري لكن مستحسن):**
     - `NODE_VERSION` = `22`
     - `VITE_GOOGLE_CLIENT_ID` = الـ Client ID بتاعك (يتدمج وقت البناء فيظهر جاهزًا في كل الأجهزة)
4. **Save and Deploy** ← بعد دقيقة هتلاقي رابط مثل `https://ticktick.pages.dev`.

### ج) خطوة لا تُنسى بعد أول نشر

أضف رابط Cloudflare إلى **Authorized JavaScript origins** في Google Console:

```
https://ticktick.pages.dev
```

وإلا هيظهر `Error 400: origin_mismatch` عند تسجيل الدخول (نفس الخطأ اللي واجهته مع رابط المعاينة).

### نشر يدوي سريع (بدون ربط Git)

```bash
npm run build
npx wrangler pages deploy dist --project-name ticktick
```

### نطاق مخصص

Cloudflare Pages ← **Custom domains** ← أضف نطاقك، وبعدها أضف النطاق الجديد كذلك في
**Authorized JavaScript origins** عند Google.


### النشر على Cloudflare Workers (Static Assets) — لو المشروع من نوع Worker

الريبو فيه `wrangler.jsonc` جاهز، فلا حاجة لأي إعداد إضافي:

```jsonc
{
  "name": "ticktick",
  "compatibility_date": "2026-12-25",
  "assets": { "directory": "./dist", "not_found_handling": "single-page-application" }
}
```

في لوحة Cloudflare ← المشروع ← **Settings → Build**:

| الحقل | القيمة |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

وبعدها من جهازك: `npm run deploy` (بيبني ثم ينشر).

> Workers Static Assets بيقرأ `_headers` من مجلد `dist` تلقائيًا، والـ SPA fallback
> بيتظبط من `not_found_handling` في `wrangler.jsonc` (مش من `_redirects`، لأن قاعدة
> `/* /index.html 200` بيترفضها Workers بكود 100324 "Infinite loop" — Pages بس اللي بتقبلها).
> لو رجعت لـ Pages ضيف `public/_redirects` بالسطر `/* /index.html 200`.
> فسلوك الـ SPA وكاش الـ Service Worker زي Pages بالظبط.
> لو الـ Deploy فشل برسالة `Missing entry-point to Worker script or to assets directory`
> فمعناها أن `wrangler.jsonc` غير موجود في الفرع المنشور — تأكد من الفرع `main`.

### ملفات مساعدة للنشر

- `public/_redirects` — يحوّل كل المسارات إلى `index.html` (تطبيق صفحة واحدة).
- `public/_headers` — يمنع كاش `sw.js` و`manifest.webmanifest` ويضبط كاش الأصول الثابتة.

---

## البنية

```
src/
  App.tsx                 الهيكل العام + لوحة الاختصارات
  store.ts                الحالة (zustand + persist) وكل عمليات المهام/العادات
  types.ts                الأنواع (Task/Project/Habit/Snapshot...)
  i18n.ts                 النصوص العربية والإنجليزية
  lib/
    date.ts               أدوات التواريخ والأسابيع
    nlp.ts                تحليل اللغة الطبيعية (عربي/إنجليزي)
    merge.ts              دمج النسخ عند المزامنة (مُختبَر)
    google.ts             OAuth عبر Google Identity Services
    drive.ts              Drive appDataFolder: قراءة/كتابة/نسخ يومية
    sync.ts               جدولة المزامنة والدمج والنسخ
  components/             الواجهات (قائمة، تقويم، لوحة، مصفوفة، تركيز، عادات...)
  hooks/useReminders.ts   التذكيرات
  styles.css              نظام التصميم (متغيرات، فاتح/داكن، RTL، استجابة)
scripts/gen-icons.mjs     توليد أيقونات PNG بدون مكتبات خارجية
```

---

## الخصوصية

- لا حسابات، لا تحليلات، لا تتبع.
- البيانات على جهازك، ونسخة اختيارية في حسابك على Google Drive.
- يمكنك تصدير نسخة JSON من الإعدادات ← «البيانات»، أو حذف كل شيء.

> ملاحظة: المشروع يحتاج **Node 22.19+** لأن `wrangler@4` بيطلبها، و`vite@7` بيطلب `^20.19 || >=22.12`.
