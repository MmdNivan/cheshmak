# چشمک

<div align="center">

<p dir="rtl">تقویم شمسی، تسک و عادت‌های شخصی — به‌صورت وب‌اپ نصب‌شدنی (PWA)، فارسی و راست‌به‌چپ، بدون سرور و بدون هزینه‌ی ماهانه.</p>

<p dir="rtl">
<img src="docs/screenshots/today.png" alt="نمای امروز" width="200" />
&nbsp;
<img src="docs/screenshots/calendar.png" alt="تقویم شمسی" width="200" />
&nbsp;
<img src="docs/screenshots/habits.png" alt="عادت‌ها" width="200" />
</p>
<p dir="rtl">
<img src="docs/screenshots/occasions.png" alt="رویدادها" width="200" />
&nbsp;
<img src="docs/screenshots/lists.png" alt="لیست‌ها" width="200" />
&nbsp;
<img src="docs/screenshots/settings.png" alt="تنظیمات" width="200" />
</p>

</div>

## امکانات

- **تسک و لیست**: موعد شمسی + ساعت، اولویت، زیرتسک، یادداشت، تکرار (روزانه/هفتگی/ماهانه/سالانه با الگوی روزهای هفته؛ ماهانه در روز ۳۱ درست می‌ماند)
- **نمای امروز و ۷ روز آینده**، تقویم شمسی با هفته‌ی شنبه‌شروع و به‌روزرسانی خودکار تاریخ در نیمه‌شب، بازگشت از پس‌زمینه و تغییر ساعت یا منطقه‌زمانی
- **عادت‌ها**: تیک روزانه، یا **چند بار در روز** (مثل ۸ لیوان آب) با شمارنده‌ی ± که با رسیدن به هدف روزانه می‌ایستد، **روزهای هفته‌ی برنامه** (مثلاً فقط یک‌شنبه/سه‌شنبه/پنج‌شنبه)، **چالش بلندمدت** یا **بی‌پایان** با بازه‌ی شروع/پایان («روز ۱۲ از ۳۰»)، زنجیره و رکورد؛ تیک با کلیک روی خودِ باکس
- **رویدادها (مناسبت‌ها)**: تب جداگانه با نوع (تولد، سالگرد، روزشمار، دیگر) و آیکون مخصوص هر نوع؛ تکرار سالانه یا فقط یک‌بار، با شمارش سال («۲۰ سالگی»)؛ در «امروز» فقط رویدادهای تا یک ماه آینده
- **یادآور**: اعلان مرورگر در موعد تسک‌های ساعت‌دار و عادت‌ها (فقط روزهای برنامه، وقتی به هدف روز نرسیده‌ای) به‌همراه لایه‌ی زمان‌بندی و همگام‌سازی idempotent (بازه‌ی ۷ روزه و شناسه‌ی عددی پایدار) آماده برای اعلان بومی اندروید
- **همگام‌سازی با GitHub (اسکیمای نسخه‌ی ۲)**: یک فایل `state.json` در ریپوی خصوصی؛ ادغام «آخرین برنده» به تفکیک رکورد همراه با **tombstone** برای انتشار درست حذف‌ها و «پاک کردن همه‌چیز» بین دستگاه‌ها؛ ضربه‌های عادت چندباره به‌صورت رویداد جمع می‌شوند؛ صف تک‌نفره (single-flight) با دور تکمیلی، مهلت مجزا برای خواندن/نوشتن، بازیابی پاسخ مبهم پس از push و حل تعارض `409`
- **پشتیبان‌گیری و امنیت داده**: دانلود/بازیابی JSON از تنظیمات ( در اندروید با انتخابگر فایل سیستم و Share بومی ) با کپی خودکار پیش از بازیابی و مهاجرت یکپارچه‌ی نسخه‌های قدیمی (`v1 → v2`)؛ در صورت جدیدتر بودن نسخه‌ی داده‌ی محلی از برنامه، نوشتن قفل می‌شود و امکان پشتیبان‌گیری داده‌ی خام بدون تغییر فراهم است؛ توکن GitHub جدا از تنظیمات و فایل‌های پشتیبان نگهداری می‌شود
- **PWA**: نصب روی گوشی و لب‌تاپ، اجرای کامل آفلاین، پیام «نسخه‌ی جدید آماده است» با دکمه‌ی به‌روزرسانی

## اجرا و اسکریپت‌ها

```bash
npm install
npm run dev              # سرور توسعه
npm run typecheck        # بررسی تایپ‌ها (tsc -b)
npm test                 # ۲۳۶ تست واحد، integration و property-based (۳۴ فایل، شامل تست مرزهای معماری)
# اندروید ( روی ویندوز با SDK و JDK محلی؛ مسیرها در android/local.properties و android/.gradle/config.properties )
.\scripts\android.ps1                    # بیلد Capacitor + cap sync + assembleDebug
.\scripts\android.ps1 -SkipWeb           # فقط Gradle ( وقتی وب قبلاً sync شده )
npm run build            # خروجی وب / PWA در dist/
npm run build:capacitor  # خروجی وب بدون Service Worker و Manifest برای Capacitor
```

## همگام‌سازی با GitHub

1. یک ریپوی خصوصی بساز (مثلاً `cheshmak_sync`).
2. در تنظیمات اکانت GitHub ← `Developer settings` ← `Personal access tokens` یک توکن از نوع **fine-grained** بساز و فقط دسترسی **Contents: Read and write** را روی همان ریپو بده.
3. در برنامه: تنظیمات ← همگام‌سازی با GitHub ← نام کاربری، نام ریپو و توکن را وارد کن و «تست اتصال» را بزن.
4. داده‌ها در شاخه‌ی `main` و فایل `state.json` ذخیره و همگام می‌شوند و توکن هرگز وارد `state.json` یا فایل پشتیبان نمی‌شود.

## معماری

پروژه به لایه‌های مستقل از پلتفرم تفکیک شده و مرزهای ایمپورت بین لایه‌ها به‌صورت خودکار در `src/architecture.test.ts` بررسی می‌شوند:

```text
src/
├── core/            # هسته‌ی خالص (تقویم شمسی، خطاها، ادغام/tombstone) و قراردادهای ports/
├── infrastructure/  # جزئیات فنی مستقل از UI (مخزن state، مایگریشن‌ها، کلاینت و runner سینک)
├── platform/        # آداپتورهای محیط اجرا؛ `#platform-adapter` با alias در زمان build بین `adapters.web.ts` ( وب/PWA ) و `adapters.capacitor.ts` ( اندروید ) انتخاب می‌شود و باندل وب هیچ کد Capacitor ندارد
├── android/         # پروژه‌ی بومی اندروید ( Capacitor )؛ خروجی‌های build و فایل‌های محلی مثل local.properties در Git نیستند
├── application/     # سرویس‌ها و storeهای خالص TypeScript (persistence، sync، reminders، backup، today)
├── app/             # Composition Root (bootstrap.ts)، پوسته‌ی App، مسیریابی و هوک‌های React
├── features/        # فیچرهای مستقل (tasks، habits، events، today، calendar، settings)
└── shared/          # کامپوننت‌ها، هوک‌ها و استایل‌های مشترک UI
```

## پشته

React 19 + TypeScript + Vite 8، فونت وزیرمتن (لوکال)، تاریخ جلالی با `Intl`، IndexedDB + `localStorage` (پشت قراردادهای `KeyValueStore` / `ConfigStore` / `SecretStore`)، `vite-plugin-pwa`، Vitest.

## لایسنس

[MIT](LICENSE) © 2026 MohammadHossein Nasiri (MmdNivan)
