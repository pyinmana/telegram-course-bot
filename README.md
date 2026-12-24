# Telegram Course Bot

Telegram သင်တန်းဝယ်ယူမှု၊ ပြေစာစစ်ဆေးမှု၊ သင်ခန်းစာပို့ခြင်းနဲ့ သင်တန်းသားစီမံခန့်ခွဲမှုအတွက် Bot ဖြစ်ပါတယ်။ Cloudflare Workers ပေါ်မှာ run ပြီး Cloudflare D1 ကို database အဖြစ်သုံးပါတယ်။

## လိုအပ်ချက်များ

- Cloudflare account
- @BotFather မှာ ဖန်တီးထားတဲ့ Telegram Bot
- Node.js နဲ့ npm
- Wrangler CLI ကို run ဖို့ internet connection

## ၁။ Cloudflare ကို ချိတ်ပါ

PowerShell ကို project folder ထဲမှာဖွင့်ပြီး login လုပ်ပါ—

```powershell
npx wrangler login
```

## ၂။ D1 Database ဖန်တီးပါ

```powershell
npx wrangler d1 create telegram-course-bot
```

Command ကပြတဲ့ `database_id` ကို `wrangler.toml` ထဲက `database_id` နေရာမှာ ထည့်ပါ။ Database အသစ်ဖြစ်ရင် schema migration ကို remote D1 ပေါ်တင်ပါ—

```powershell
npx wrangler d1 migrations apply telegram-course-bot --remote
```

`migrations/0001_init.sql` က `users`, `lessons`, `admin_sessions` table တွေဖန်တီးပေးပါတယ်။ နောက်ပိုင်း schema ပြောင်းတဲ့အခါ `0002_...sql` လို နံပါတ်စဉ် migration အသစ်ဖန်တီးပါ။ D1 အဟောင်းကိုသုံးမယ်ဆိုရင် အဲဒီ database ID ကို config ထဲထားပြီး migration အခြေအနေကို အရင်စစ်ပါ။

## ၃။ Telegram Group နဲ့ Channel ID သတ်မှတ်ပါ

`wrangler.toml` ထဲမှာ အောက်ပါ variables ရှိပါတယ်။ ID တွေကို ကိုယ့် Telegram Group/Channel ID နဲ့ အစားထိုးပါ—

```toml
[vars]
ADMIN_GROUP_ID = "<Your Group ID>"
LESSON_SOURCE_CHAT_ID = "<Lesson File Store ID>"
```

- `ADMIN_GROUP_ID` — ပြေစာစစ်ဆေးရန်နဲ့ သင်တန်းသားစာတွေ လက်ခံရန် Admin Group
- `LESSON_SOURCE_CHAT_ID` — သင်ခန်းစာ video/message တွေသိမ်းထားတဲ့ Telegram Channel သို့မဟုတ် Group

Bot ကို နှစ်နေရာစလုံးမှာ ထည့်ပါ။ Lesson source chat ထဲမှာ message တွေကို copy လုပ်နိုင်ဖို့ Bot ကို Admin ခွင့်ပေးပါ။ ID တွေက Bot Token လို secret မဟုတ်ပေမယ့် public GitHub repo မှာ မဖော်ပြချင်ရင် placeholder ထားပြီး Cloudflare Worker Variables မှာ ID အမှန်တွေထည့်ပါ။

## ၄။ Worker Secrets ထည့်ပါ

```powershell
npx wrangler secret put BOT_TOKEN
npx wrangler secret put ADMIN_IDS
npx wrangler secret put WEBHOOK_SECRET
```

Command တစ်ခုချင်းစီက value မေးလာတဲ့အခါ သက်ဆိုင်ရာတန်ဖိုးကို ထည့်ပါ—

- `BOT_TOKEN` — @BotFather ပေးတဲ့ Bot Token
- `ADMIN_IDS` — Admin Telegram User ID။ Admin အများရှိရင် `123456789,987654321` လို comma ခွဲထည့်ပါ။
- `WEBHOOK_SECRET` — Telegram webhook request ကိုစစ်ဆေးဖို့ secret။ သုံးမယ်ဆိုရင် webhook မှာလည်း အဲဒီတန်ဖိုးအတိုင်း ထည့်ပါ။

`wrangler secret put` က Worker version အသစ်ကို deploy လုပ်ပါတယ်။ `WEBHOOK_SECRET` မသုံးချင်ရင် အဲဒီ command ကို မ run ပါနဲ့။ Secret ထည့်ထားပြီး webhook မှာ မတူတဲ့တန်ဖိုးပေးတာ၊ ဒါမှမဟုတ် မပေးတာရှိရင် Worker က 401 ပြန်ပေးပါမယ်။

Admin Group ထဲမှာ `/id` ပို့ရင် Bot က ကိုယ့် Telegram ID နဲ့ `ADMIN_IDS` ထဲပါ/မပါ ပြပါတယ်။ Group မှာ Anonymous Admin mode ဖွင့်ထားရင် Bot က Admin ID ကို မမြင်နိုင်လို့ ပိတ်ပါ။

## ၅။ Bot ကို Deploy လုပ်ပါ

```powershell
npx wrangler deploy
```

Command ကပြတဲ့ Worker URL ကို မှတ်ထားပါ။ ဥပမာ `https://telegram-course-bot.<subdomain>.workers.dev` ဖြစ်ပါတယ်။ `wrangler.toml` ထဲ `[observability] enabled = true` ရှိရင် Cloudflare Dashboard → Worker → Observability မှာ logs ကြည့်နိုင်ပါတယ်။

## ၆။ Telegram Webhook ချိတ်ပါ

PowerShell မှာ Bot Token နဲ့ Worker URL ကို သတ်မှတ်ပါ—

```powershell
$token = Read-Host "Bot token"
$worker = Read-Host "Worker URL"
```

`WEBHOOK_SECRET` သုံးထားရင် Wrangler မှာ ထည့်ခဲ့တဲ့ တူညီတဲ့ secret ကို webhook မှာလည်း ထည့်ပါ—

```powershell
$secret = Read-Host "WEBHOOK_SECRET"
Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" -ContentType "application/json" -Body (@{ url = $worker; secret_token = $secret } | ConvertTo-Json)
```

`WEBHOOK_SECRET` မသုံးထားရင်—

```powershell
Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" -ContentType "application/json" -Body (@{ url = $worker } | ConvertTo-Json)
```

Webhook အခြေအနေစစ်ရန်—

```powershell
(Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/getWebhookInfo").result |
  Format-List url, pending_update_count, last_error_message
```

`url` က Worker URL နဲ့တူပြီး `last_error_message` မရှိရင် webhook ချိတ်ပြီးပါပြီ။ Bot Token ပါတဲ့ URL ကို screenshot သို့မဟုတ် public နေရာမှာ မမျှဝေပါနဲ့။

## သင်တန်းသားအသုံးပြုပုံ

- `/start` မှာ သင်တန်းမိတ်ဆက်နဲ့ ဝယ်ယူရန်/သင်ခန်းစာကြည့်ရန် ခလုတ်တွေ ပေါ်ပါတယ်။ မိတ်ဆက်စာနဲ့ ငွေလွှဲအချက်အလက်စာသားတွေကို `src/index.js` ထိပ်ပိုင်းရှိ `COURSE_INFO` နဲ့ `PAYMENT_INFO` မှာ ပြင်နိုင်ပါတယ်။
- `သင်တန်းဝယ်ယူမယ်` ကိုနှိပ်ပြီး ငွေလွှဲပြီးနောက် ပြေစာဓာတ်ပုံ သို့မဟုတ် ဖိုင်ကို Bot private chat ထဲပို့ပါ။ Admin Group မှာ Accept/Reject ခလုတ်ပေါ်လာပါမယ်။ Admin က ကိုယ်တိုင်စစ်ဆေးဆုံးဖြတ်ပါတယ်။
- အတည်ပြုပြီးရင် `သင်ခန်းစာများလေ့လာမည်` ကိုနှိပ်ပါ။ D1 ထဲက Lesson စာရင်းပေါ်လာပါတယ်။ ဖွင့်ခွင့်ရှိတဲ့ Lesson ကိုရွေးရင် အဲဒီ Lesson ရဲ့ Telegram message တွေကို source chat ကနေ copy ပို့ပါတယ်။
- `နောက်သင်ခန်းစာဆက်လေ့လာမယ်` ကိုနှိပ်ရင် ပြီးဆုံးမှု D1 မှာသိမ်းပြီး နောက် Lesson ကို ချက်ချင်းပို့ပါတယ်။ Bot က video ကို တကယ်ကြည့်/မကြည့် စစ်ဆေးခြင်းမရှိပါ။

## Admin အသုံးပြုပုံ

- `/admin` ပို့ပြီး `➕ သင်ခန်းစာထည့်မယ်` ကိုရွေးပါ။ Bot က Lesson Title၊ Lesson Number၊ Message ID တွေကို အစဉ်လိုက်မေးပါတယ်။ Message ID အများကို `12,13,14` လို comma ခွဲထည့်ပါ။
- Message ID တွေဟာ `LESSON_SOURCE_CHAT_ID` သတ်မှတ်ထားတဲ့ chat ထဲကဖြစ်ရပါမယ်။ Lesson Number တူတာကို ပြန်ထည့်ရင် အရင်အချက်အလက်ကို အစားထိုးပါမယ်။
- `/cancel` နဲ့ Admin လုပ်ငန်းစဉ်ကို ရပ်နိုင်ပါတယ်။ `🗑 User ဖယ်ရှားမယ်` က User ID ကိုအတည်ပြုပြီး ဝင်ခွင့်နဲ့ Lesson progress ကို D1 ကနေ ဖယ်ရှားပါတယ်။
- User ရဲ့စာနဲ့ဖိုင်တွေ Admin Group ထဲရောက်ပါတယ်။ User ID ပါတဲ့ Bot ပို့ထားတဲ့စာကို Admin က Reply လုပ်ပြီး User ဆီပြန်ပို့နိုင်ပါတယ်။

## GitHub မှာတင်မယ့်ဖိုင်များ

`src/index.js`, `migrations/`, `wrangler.toml`, `README.md`, `.gitignore` ကိုတင်ပါ။ `.gitignore` က `.wrangler/`, `.dev.vars`, `.env` နဲ့ generated ဖိုင်တွေကို ဖယ်ထားပါတယ်။ Bot Token နဲ့ Webhook Secret ကို GitHub မှာ commit မလုပ်ပါနဲ့။
