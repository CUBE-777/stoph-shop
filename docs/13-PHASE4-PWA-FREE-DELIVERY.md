# المرحلة 4: Admin PWA + التوصيل المجاني

## ما الذي تغيّر
**PWA:** `public/admin.webmanifest`, `public/admin-sw.js`, `public/admin-offline.html`, أيقونتا maskable (`public/brand/icon-maskable-{192,512}.png`)، `src/lib/pwa.js`، `src/admin/Pwa.jsx`، تعديلات في `AdminApp.jsx` و`Pages.jsx` (صفحة الإعدادات) و`netlify.toml`.
**التوصيل المجاني:** `supabase/14_free_delivery.sql` (إلزامي)، `src/components/FreeShipping.jsx`، `src/i18n/phase4.js`، تعديلات في `shop.js`, `catalog.js`, `admin.js`, `Cart.jsx`, `Checkout.jsx`, `ProductDetail.jsx`, `Pages.jsx` (Shipping), `styles.css`.
**ملفان كانا ناقصين من الأرشيف:** `.env.example` و`.gitignore` (قيم نموذجية فقط). إن كان عندك نسخ أصلية في المستودع فاحتفظ بها.

## ترتيب النشر
1. خذ نسخة احتياطية، ثم نفّذ `supabase/14_free_delivery.sql` (على مشروع تجريبي أولاً). الميزة تُنشَر **معطّلة** ولا يتغير شيء حتى تفعّلها.
2. انشر الواجهة. 3. من `/admin/shipping` اختر الوضع واحفظ.
بدون الخطوة 1: الواجهة تعمل كالسابق (لا تظهر رسائل مجانية، ويظهر في لوحة الإدارة تنبيه أن migration 14 غير منفّذة).

## التوصيل المجاني — كيف يعمل
- الإعدادات في `app_settings` (الجدول الموجود، مُدقَّق بـ trigger ومغلق على المتصفح): `free_shipping_mode` = `off | all | min` و`free_shipping_min`.
- القراءة العامة عبر `get_free_shipping()` (وضع وحد أدنى فقط). الكتابة عبر `set_free_shipping()` وتتطلب `shipping.manage` (وMFA إن كان مفعّلاً عبر `has_permission`).
- القرار يُتَّخذ داخل `_price_order` — الدالة التي يستعملها `quote_order` و`create_order` — فلا يستطيع العميل تعديل الرسوم من DevTools: المتصفح لا يرسل أي رسوم أو مجموع أصلاً، والاختبار يتحقق أن مفاتيح مثل `shipping_fee` المرسلة تُتجاهل.
- المقارنة بالحد الأدنى على **قيمة المنتجات بعد التخفيضات وبعد الكوبون** وبدون التوصيل، و`>=` (يشمل الحد نفسه). قرار تصميم: إن هبط الكوبون بالمجموع تحت الحد تعود الرسوم. غيّره في SQL إن أردت الحساب قبل الكوبون.
- الطلبات القديمة لا تُمَسّ (الـ migration لا يحتوي أي أمر على `orders`). الدفع عند الاستلام وAuth/MFA/الأدوار/RLS بلا تغيير. `create_order` و`quote_order` لم يُعاد تعريفهما.
- التقرير الموجود `free_shipping_orders` يحسب الطلبات ذات الرسوم 0 فيشمل الآن الطلبات المجانية تلقائياً.

## اللغات
المشروع يدعم **العربية والفرنسية فقط** (مفتاح اللغة ثنائي). طُبِّقت الميزة بهما مع RTL/LTR. **الإنجليزية غير مضافة** لأن إضافتها تعني نظام لغات ثالثاً في المتجر كله، وهو خارج نطاق هذه المرحلة.

## PWA — التثبيت
- المسارات: Manifest `/admin.webmanifest`، Service Worker `/admin-sw.js` (scope `/admin/`)، `start_url` = `/admin/`.
- يُضاف الـ manifest ويُسجَّل الـ worker **فقط عند فتح `/admin`** (من الـ chunk الخاص بالإدارة)؛ المتجر غير قابل للتثبيت.
- **Android/Chrome وDesktop (Chrome/Edge):** زر «تثبيت التطبيق» في الشريط العلوي وفي الإعدادات حين يوفّر المتصفح الحدث، أو قائمة المتصفح ← تثبيت.
- **iOS (Safari 16.4+ أفضل):** لا يوجد حدث تثبيت؛ تظهر التعليمات في الإعدادات: مشاركة ← إضافة إلى الشاشة الرئيسية.
- التحديث: عند وجود إصدار جديد يظهر شريط «تحديث الآن»؛ لا يُفعَّل تلقائياً ولا يقطع العمل. الجلسة محفوظة في localStorage فتبقى.

## ما يُخزَّن في Cache بالتحديد
فقط: صفحة `admin-offline.html` وأيقونة 192، وملفات `/assets/*` و`/brand/*` الثابتة من نفس الأصل بعد نجاح الطلب. **لا شيء غير ذلك**: لا صفحات HTML، لا Supabase (REST/Auth/Storage/RPC)، لا طلبات POST، لا طلبات بترويسة Authorization. عند الخروج تُمسح هذه الـ caches أيضاً. عند Offline: شريط واضح + صفحة offline؛ لا تُعرض بيانات قديمة لأنها لا تُخزَّن. `netlify.toml`: `Cache-Control: no-store` لـ `/admin/*`.

## Web Push — مؤجَّل (غير منفَّذ)
`useNewOrders` كما هو (polling كل 30 ث أثناء ظهور التبويب + اهتزاز + عنوان الصفحة). لا يوجد إشعار في الخلفية. المطلوب لبنائه بأمان (كله مجاني على Supabase/Netlify):
1. مفاتيح VAPID (public في الواجهة، private كـ secret في Edge Function).
2. جدول `push_subscriptions` (user_id, endpoint, keys) مع RLS: كل موظف لا يرى/يكتب إلا اشتراكه، وتسجيل الاشتراك عبر RPC يتحقق من `orders.view`.
3. Edge Function ترسل Web Push (مكتبة web-push) تُستدعى من Database Webhook عند INSERT في `orders`، وتحذف الاشتراكات المنتهية (410).
4. handler لـ `push` و`notificationclick` في الـ worker (يفتح `/admin/orders`) ولا يضع تفاصيل الطلب/بيانات العميل في نص الإشعار.
5. iOS: يعمل فقط للتطبيق المثبَّت على الشاشة الرئيسية (iOS 16.4+). Android وDesktop: Chrome/Edge يعملان.
تتطلب migration وEdge Function وأسراراً، لذلك لم تُبنَ بشكل ناقص.

## ما اختُبر فعلاً وما لم يُختبر
- `npm test`: 98/98. `vite build`: ناجح. المعاينة تخدم manifest/worker/offline بأنواع MIME صحيحة.
- اختبارات SQL الجديدة (`tests/db/db_tests_freeship.sql`) **نُفِّذت على PostgreSQL 16 محلي** بعد تشغيل migrations 01–14 فوق stubs بسيطة لـ `auth`/`storage`، ونجحت (معطّل، للجميع، حد غير متحقق، حد متحقق، تلاعب، صلاحيات، قيم تالفة، إبقاء الطلب القديم). لم تُنفَّذ على مشروع Supabase حقيقي.
- اختبارات SQL القديمة (`db_tests_phase2/3/storefront`) فشلت في هذه البيئة بنفس الأخطاء **مع migration 14 وبدونه** (على قاعدة بنفس الـ stubs)، فهي ليست ناتجة عن هذه المرحلة؛ لم أحقق في سببها (قد تكون فروق الـ stubs عن Supabase الحقيقي).
- الـ Service Worker نُفِّذ في sandbox داخل `node --test` (تجاهل Supabase/POST/Authorization، عدم تخزين التنقلات، fallback للـ offline، عدم skipWaiting). **لم يُختبر في متصفح حقيقي**: لم يتوفر متصفح هنا، فلم يُجرَّب فعلياً: ظهور زر التثبيت، التثبيت، التشغيل المستقل، Offline حقيقي، تدفق التحديث، ولا واجهة React (الشكل والـ RTL).

## اختبار يدوي قبل النشر
1. نفّذ migration 14 ثم `tests/db/db_tests_freeship.sql` على مشروع تجريبي (يجب أن ترى `ALL FREE-DELIVERY DB TESTS PASSED`).
2. `/admin/shipping`: جرّب الأوضاع الثلاثة، حدّاً غير صالح (0، -5، 12.345)، وحساباً بدون `shipping.manage` (يجب الرفض).
3. المتجر (ar وfr): سلة تحت الحد ← «أضف X لتحصل على توصيل مجاني»؛ زد الكمية ← الشارة؛ Checkout يعرض 0 درهم؛ الطلب المُنشأ يحمل `shipping_fee = 0`؛ مجموع الطلب لا يضيف الرسوم مرتين؛ جرّب كوبون يُنزل المجموع تحت الحد.
4. من DevTools أرسل `create_order` بمفاتيح رسوم مزيّفة: يجب تجاهلها.
5. Chrome Android/Desktop: ثبّت من `/admin`، افتح التطبيق (يبدأ عند `/admin/`)، قطع الشبكة (شريط + صفحة offline)، انشر تحديثاً (شريط التحديث)، سجّل الخروج وراجع Application ← Cache Storage (لا شيء غير الملفات الثابتة). iOS Safari: إضافة للشاشة الرئيسية.
6. بعد النشر راقب Console لانتهاكات CSP Report-Only (manifest/worker يعودان إلى `'self'`).

## مخاطر متبقية
- المنتج في الكاش ≤ 60 ث: تغيير الإعداد يظهر للزوار خلال دقيقة؛ الخادم يطبّق القاعدة فوراً على كل عرض سعر/طلب، فقد يرى زائر رسالة قديمة لحظة ثم يتصحح المجموع في Checkout.
- ملفات `/assets` المخزّنة تتراكم بين الإصدارات حتى ترقية `CACHE` أو الخروج.
- `Cache-Control: no-store` على `/admin/*` يبطئ العودة بالرجوع قليلاً؛ مقصود لأمان تسجيل الخروج.
- الـ manifest يُحقن ديناميكياً: Chrome يدعمه، لكن لم يُتحقق منه هنا (انظر أعلاه).
