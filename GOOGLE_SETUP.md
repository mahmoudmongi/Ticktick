# ربط Google Drive — واجهة Google Auth Platform الحالية

> الواجهة القديمة «OAuth consent screen» لم تبقَ؛ مكانها الآن **Google Auth Platform**
> بأقسام: Overview / Branding / Audience / Clients / Data access / Verification Center.
> التطبيق يستخدم **Google Identity Services** (نوع Web application) — أي أنه يحتاج
> **Authorized JavaScript origins** فقط، ولا يحتاج Redirect URI ولا Client secret.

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
   - **Branding**: اسم التطبيق `Maham`، بريد الدعم، بريد المطوّر.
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

> نشر التطبيق للناس (Publishing status → In production) مع `drive.appdata` يطلب
> **Verification** من Google؛ غير مطلوب للاستخدام الشخصي.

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
