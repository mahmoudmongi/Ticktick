# ربط Google Drive — واجهة Google Auth Platform الحالية

> الواجهة القديمة «OAuth consent screen» لم تبقَ؛ مكانها الآن **Google Auth Platform**
> بأقسام: Overview / Branding / Audience / Clients / Data access / Verification Center.
> التطبيق يستخدم **Google Identity Services** (نوع Web application) — أي أنه يحتاج
> **Authorized JavaScript origins** فقط، ولا يحتاج Redirect URI ولا Client secret.

## أهم خطوة: النشر (Publish app) — سبب «Error 403: access_denied» عند أي مستخدم جديد

لو أي حد غيرك فتح التطبيق وضغط «المتابعة بحساب Google» وظهر له:

> **Access blocked: My ToDo List has not completed the Google verification process**
> أو `Error 403: access_denied`

فالسبب مش الكود ولا الرابط — السبب إن مشروع الـOAuth لسه في **Testing**، والوضع ده بيسمح
بـ **100 بريد فقط** مسجّلين يدويًا في **Audience ← Test users**. أي بريد تاني بيترفض من Google
قبل ما يوصل للتطبيق.

**الحل بدقيقتين (لمرة واحدة):** Google Auth Platform ← **Audience** ← **Publish app**
← تأكيد. الحالة تتحول من `Testing` إلى **`In production`**، وبعدها **أي بريد في العالم** يربط
Drive بضغطة واحدة.

- النطاقات المستخدمة (`drive.appdata`, `userinfo.email`, `openid`) كلها **غير حساسة**
  عند Google، فالنشر لا يحتاج مراجعة ولا CASA — مجرد ضغطة.
- متحتاجش تحذف Test users؛ بتفضل زي ما هي.
- لو الزر رمى رسالة `origin_mismatch` بدل كده، يبقى المشكلة في **Authorized JavaScript origins**
  (شوف «أخطاء شائعة» تحت).
- لو Google طلبت تحقق ملكية الدومين قبل النشر، اتبع قسم
  «النشر للعام: Publishing status → In production» تحت.

### ولو مش عايز/مش قادر تنشر دلوقتي

التطبيق عنده **مزامنة بكود بدون أي حساب** (الإعدادات ← «مزامنة بكود»): كود سرّي بيتخزن على
الـWorker، وأي جهاز تكتب فيه نفس الكود يلاقي مهامك. مش محتاج Google ولا تحقق ولا بريد.

## نسختان من الإعداد

| الحالة | مين يعمل الآتي |
| --- | --- |
| **تطبيق منشور للناس** (المعتاد) | صاحب التطبيق يعمل `OAuth Web Client` **مرة واحدة** ويحطّه في متغير الـWorker `GOOGLE_CLIENT_ID` (أو في GitHub Secret بنفس الاسم). كل زائر بعدها يضغط زر واحد «المتابعة بحساب Google» — مفيش أي حقول في الواجهة. |
| **نسخة ذاتية الاستضافة** | المستخدم نفسه يحط `Client ID` بتاعه من «إعداد متقدم» في الإعدادات، أو عبر `VITE_GOOGLE_CLIENT_ID` وقت البناء. |

> التطبيق يقرأ الإعداد العام من `/api/config` (متغير الـWorker) عند أول تحميل،
> والأولوية: Client ID محفوظ للمستخدم ← متغير الـWorker ← متغير البناء.

## النطاقات التي يطلبها التطبيق

```
https://www.googleapis.com/auth/drive.appdata     ← مجلد التطبيق المخفي (appDataFolder)
https://www.googleapis.com/auth/userinfo.email    ← لعرض البريد المتصل
openid
```

`drive.appdata` لا يمنح وصولًا لبقية ملفات Drive، بل لمجلد خاص بالتطبيق فقط.

## أسرع طريق (من داخل التطبيق)

1. الإعدادات ← «المزامنة والنسخ الاحتياطي».
2. اضغط **«أنشئ Client ID في Google»** — يفتح صفحة إنشاء الـ client مباشرة، وفيها:
   - **Application type** = `Web application`
   - **Authorized JavaScript origins**: أضف أصل التطبيق **بدون مسار وبدون `/`** في الآخر:
     - `http://localhost:12000`
     - رابط النشر، مثل `https://ticktick.<اسم-حسابك>.workers.dev`
   - **Create**
3. انسخ **Client ID** فقط (شكله `1234567890-abc.apps.googleusercontent.com`).
4. الصقه في الإعدادات ← **«اربط حساب Google»**.

## الطريق اليدوي خطوة بخطوة

1. <https://console.cloud.google.com/> ← اختر مشروعًا أو أنشئ واحدًا.
2. **APIs & Services → Library** ← ابحث **Google Drive API** ← **Enable**.
   (بدون هذه الخطوة يظهر `403 accessNotConfigured`.)
3. افتح **Google Auth Platform** (من البحث العلوي أو APIs & Services):
   - **Branding**: اسم التطبيق `My ToDo List` (نفس الاسم الظاهر على الموقع)، بريد الدعم، بريد المطوّر.
   - **Audience**: `External`. وفي وضع **Testing** أضف بريدك في **Test users** —
     بدون ذلك يظهر `Access blocked` / `403 access_denied`.
   - **Data access → Add or remove scopes**: أضف النطاقات الثلاثة أعلاه
     (`drive.appdata`، `userinfo.email`، `openid`).
   - **Clients → Create client → Web application** ← أضف الـ origins ← **Create**.
4. انسخ **Client ID** والصقه في الإعدادات ← «اربط حساب Google».

## بعد كل نشر جديد

أضف رابط النشر في **Authorized JavaScript origins** لنفس الـ client:

```
https://ticktick.<اسم-حسابك>.workers.dev
```

التطبيق يعرض في الإعدادات **الأصل (origin) الحالي بالضبط** مع زر نسخ — استخدمه كما هو
حتى لا يحدث اختلاف بين `www` وبدونها أو بين `http` و`https`.

بديل دائم: ضع المتغير `VITE_GOOGLE_CLIENT_ID` في Cloudflare وأعد النشر، فيصل الـ Client ID
لباقي الأجهزة تلقائيًا دون لصق يدوي.

## أخطاء شائعة

| الخطأ | السبب | الحل |
|---|---|---|
| `Error 400: origin_mismatch` | الأصل غير مسجّل، أو فيه مسار/`/` زائد، أو `www` مختلفة | أضف الأصل بالضبط كما يعرضه التطبيق |
| `Access blocked` / `403 access_denied` | البريد ليس في Test users | Audience ← Test users ← أضف بريدك |
| `403 accessNotConfigured` | Google Drive API غير مفعّلة | Library ← Google Drive API ← Enable |
| `Google hasn't verified this app` | التطبيق في وضع Testing | Advanced ← Go to Maham (unsafe) — طبيعي |
| `missing-client-id` | لم يُحفظ الـ Client ID | الإعدادات ← المزامنة ← الصق Client ID واحفظ |

> **`drive.appdata` نطاق «غير حساس»** عند Google، فالنشر للناس غالبًا يمرّ من غير
> مراجعة. لكن Google تفحص شيئين: **مِلكية الدومين** و**تطابق اسم التطبيق مع الصفحة**.

## النشر للعام: Publishing status → In production

1. **طابق الاسم أولًا.** اكتب في **Branding → App name** نفس الاسم الظاهر على الموقع
   (`My ToDo List`). أي اسم مختلف يرفضه Google برسالة
   «app name does not match the app name on your home page»؛ والموقع الآن يعرض `My ToDo List`
   في العنوان والشريط الجانبي وشاشة الترحيب والنص الثابت بدون JS.
2. **وثّق ملكية الدومين** في Google Search Console:
   - <https://search.google.com/search-console> ← **Add property** ← **URL prefix** ←
     `https://ticktick.mahmoud-mongihr.workers.dev/`
   - اختر طريقة **HTML file**: سيعطيك اسمًا مثل `google1a2b3c4d5e6f.html`.
     **مش محتاج ترفع أي ملف** — الـWorker يرد على أي مسار بهذا الشكل تلقائيًا
     بمحتوى `google-site-verification: google….html`.
   - أو طريقة **HTML tag**: انسخ قيمة `content` وضعها في متغير الـWorker باسم
     `GOOGLE_SITE_VERIFICATION`، والـWorker يحقن `<meta name="google-site-verification">`
     في الصفحة الرئيسية عند الطلب.
   - اضغط **Verify**.
3. انتظر **24 ساعة** كما تقول رسالة Google، ثم ارجع لـ **Audience → Publish app**.
4. لو رفض Google دومين `*.workers.dev` نفسه (بعض الحسابات ترفضه لأنه دومين مشترك)،
   اربط دومينًا تملكه بالـWorker (Cloudflare ← Worker ← Settings ← Domains & Routes ←
   Custom domain) وحدّث الـ origins في الـOAuth client والروابط في Branding.

### هل تقدر تنشر من غير هذه الخطوات؟

جرّب أولًا: اترك **Application home page / privacy policy / terms of service** فاضية في
Branding واحفظ، ثم اضغط **Publish app**. كثير من التطبيقات ذات النطاقات غير الحساسة
تُنشر هكذا مباشرة بدون تحقق ملكية.

### حل مؤقت أثناء التحقق

في **Audience → Test users** أضف حتى 100 بريد؛ كلهم يستطيعون استخدام زر Google فورًا
حتى يكتمل النشر.

## التأكد أن الملف رُفع

- الإعدادات ← «آخر نسخة» تعرض وقتًا حديثًا، والنقطة بجانب العنوان تصبح خضراء.
- للتحقق برمجيًا (المجلد مخفي عن واجهة Drive العادية):

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)"
```

## ملاحظات

- التوكن يُحفظ في `localStorage` على جهازك بصلاحية ساعة ثم يُجدَّد تلقائيًا، ويُمسح عند «فصل».
- لا يُرسل أي شيء إلى أي سيرفر غير `googleapis.com`.
- لإلغاء الوصول: <https://myaccount.google.com/permissions> ← أزل تطبيق `Maham`.
