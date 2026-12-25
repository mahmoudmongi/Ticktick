# ربط Google Drive — الطريقة الحالية (Personal mode)

> واجهة Google تغيّرت: لم يبقَ «OAuth consent screen» القديم ولا «Test users». الأسهل الآن هو
> **Personal mode**: صفحة واحدة تنشئ المشروع و Client ID معًا، بدون تحقق، وبدون شاشة
> «Google hasn't verified this app»، وبدون انتهاء صلاحية كل 7 أيام.

## أسرع طريق (دقيقة واحدة، من داخل التطبيق)

1. افتح التطبيق ← **الإعدادات** ← «المزامنة والنسخ الاحتياطي».
2. اضغط زر **«أنشئ Client ID في Google»** (يفتح الصفحة الصحيحة مباشرة).
3. في الصفحة:
   - **Application type** = `Web application`.
   - **Authorized JavaScript origins**: أضف رابط التطبيق **بدون مسار**، مثل:
     - `http://localhost:12000`
     - `https://work-1-noplguadehnvutsk.prod-runtime.all-hands.dev`
     - `https://work-2-noplguadehnvutsk.prod-runtime.all-hands.dev`
   - علّم على **Terms of Service** ← **Continue**.
4. ستظهر نافذة **OAuth client created**: انسخ **Client ID** فقط (السر/Client secret غير مطلوب لهذا التطبيق).
5. الصقه في الإعدادات ← **«اربط حساب Google»**.

## لو ظهر خطأ 403 / `accessNotConfigured`

معناه أن **Google Drive API** غير مفعّل في نفس المشروع (Personal mode لا يفعّلها تلقائيًا):
اضغط زر **«فعّل Google Drive API من هنا»** في الإعدادات ← **Enable**. ثم أعد المحاولة.

## الطريق اليدوي (لو حبيت تتحكم في المشروع)

1. <https://console.cloud.google.com/> ← اختر/أنشئ مشروعًا.
2. **APIs & Services → Library** ← ابحث **Google Drive API** ← **Enable**.
3. من قائمة الهامبرغر أو البحث العلوي افتح **Google Auth Platform**:
   - **Branding**: اسم التطبيق `Maham`، بريد الدعم، بريد المطوّر.
   - **Audience**: اختر **External** (أو **Personal** إن ظهر الخيار) — لو External أضف بريدك في **Test users**.
   - **Clients → Create client → Web application** ← أضف الـ origins ← **Create**.
4. انسخ **Client ID** والصقه في الإعدادات.

> في وضع **External/Testing** ستظهر شاشة «unverified app» (Advanced → Continue) وقد تحتاج موافقة كل
> فترة قصيرة، ولهذا يُفضّل **Personal mode**.

## التأكد أن الملف رُفع

- الإعدادات ← «آخر نسخة» يجب أن تعرض وقتًا حديثًا، والنقطة بجانب العنوان تصبح خضراء.
- للتحقق برمجيًا (مجلد التطبيق مخفي عن واجهة Drive العادية):

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)"
```

## ملاحظات

- التوكن يُحفظ في `localStorage` على جهازك بصلاحية ساعة ثم يُجدَّد تلقائيًا، ويُمسح عند «فصل».
- لا يُرسل أي شيء إلى أي سيرفر غير `googleapis.com`.
- لإلغاء الوصول: <https://myaccount.google.com/permissions> ← أزل تطبيق `Maham`.
- Personal mode يعمل فقط مع الحساب الذي أنشأه (هذا هو المطلوب للاستخدام الشخصي).
