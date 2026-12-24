const API = (token) => `https://api.telegram.org/bot${token}`;
const COURSE_INFO = `
🎉 <b>ကြိုဆိုပါတယ်!</b>

<b>Telegram Bot တွေကို ကိုယ်တိုင်ဖန်တီးနိုင်မယ့် သင်တန်း</b> ဖြစ်ပါတယ်။ 

<b>ဒီသင်တန်းမှာ ဘာတွေလေ့လာရမလဲ?</b>
━━━━━━━━━━━━━━━━━━
🤖 <b>Zero-Coding Approach:</b> Coding အခြေခံမရှိလည်း AI ကို မှန်ကန်တဲ့ Prompt တွေပေးပြီး Bot တွေ တည်ဆောက်နည်း
⚡ <b>Practical Features:</b> လက်တွေ့အသုံးဝင်တဲ့ Bot Feature တွေ ထည့်သွင်းနည်း
🚀 <b>Free Deployment:</b> ကိုယ်ပိုင် Bot တစ်ခုကို Server ကြေး အကုန်အကျမရှိဘဲ အောင်မြင်စွာ Deploy လုပ်နည်း
🎥 <b>အဆင့်မြင့် Movie Channel Bot တွေတည်ဆောက်နည်း</b>
💳 <b>Payment System Bot တည်ဆောက်နည်း</b>
━━━━━━━━━━━━━━━━━━
💵 <b>သင်တန်းကြေး — 10,000 ကျပ် (တစ်သက်တာ လေ့လာခွင့်)</b>

👇 စတင်စာရင်းသွင်းဖို့ အောက်ကခလုတ်ကို နှိပ်လိုက်ပါ။
`.trim();
const PAYMENT_INFO = `
<b>💳 Payment Info</b>
━━━━━━━━━━━━━━━━━━
<b>KBZPay</b>
📱 <b>Phone:</b> <code>0943046049</code>
👤 <b>Name:</b> <b>Lme Shein</b>
━━━━━━━━━━━━━━━━━━
<b>Wave Pay</b>
📱 <b>Phone:</b> <code>0943046049</code>
👤 <b>Name:</b> <b>Thwin Ko Ko Zaw</b>
━━━━━━━━━━━━━━━━━━
🧾 ငွေလွှဲပြီးပါက <b>ပြေစာ (Screenshot)</b> ကို ဒီ Chat ထဲသို့ ပြန်ပို့ပေးပါ။
`.trim();

export default {
  async fetch(request, env) {
    if (request.method !== "POST") return new Response("Telegram course bot is running.");
    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    if (env.WEBHOOK_SECRET && secret !== env.WEBHOOK_SECRET) return new Response("Unauthorized", { status: 401 });
    let update;
    try { update = await request.json(); } catch { return new Response("Bad request", { status: 400 }); }
    try {
      if (update.callback_query) await onCallback(update.callback_query, env);
      else if (update.message) await onMessage(update.message, env);
    } catch (error) {
      console.error("Update failed", error);
    }
    return new Response("ok");
  },
};

async function tg(env, method, body) {
  const response = await fetch(`${API(env.BOT_TOKEN)}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!result.ok) throw new Error(`Telegram ${method}: ${result.description}`);
  return result.result;
}

const keyboard = (rows) => ({ inline_keyboard: rows });
const adminIds = (env) => new Set((env.ADMIN_IDS || "").split(",").map((x) => x.trim()).filter(Boolean));
const isAdmin = (id, env) => adminIds(env).has(String(id));

function userLabel(from) {
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ") || "Unknown";
  const username = from.username ? ` (@${from.username})` : "";
  return `${name}${username}\nUser ID: ${from.id}`;
}

async function say(env, chatId, text, reply_markup, parse_mode) {
  try {
    return await tg(env, "sendMessage", {
      chat_id: chatId,
      text,
      ...(reply_markup ? { reply_markup } : {}),
      ...(parse_mode ? { parse_mode } : {}),
    });
  } catch (error) {
    // HTML Tag မှားနေလို့ (ဥပမာ </b> မပိတ်ထားလို့) Telegram က လက်မခံရင် User ကို ဘာမှမပေးဘဲမထားဘဲ
    // Tag တွေဖယ်ပြီး စာသားသက်သက် ပြန်ပို့မယ်
    if (parse_mode && String(error.message).includes("parse entities")) {
      console.error("HTML parse failed, retrying as plain text:", error.message);
      const plain = text
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");
      return tg(env, "sendMessage", {
        chat_id: chatId,
        text: plain,
        ...(reply_markup ? { reply_markup } : {}),
      });
    }
    throw error;
  }
}

// Telegram ခလုတ်စာသားကို တိုက်ရိုက် left align လုပ်လို့မရလို့ ညာဘက်ကို မမြင်ရတဲ့ Braille Blank (U+2800) နဲ့ ဖြည့်ပေးတာပါ။
// ခလုတ်အကျယ်နဲ့ မကိုက်ရင် LIST_WIDTH ကို တိုး/လျှော့ပါ။
const BLANK = "\u2800";
const LIST_WIDTH = 100;
const LESSONS_PER_PAGE = 8; // သင်ခန်းစာစာရင်း တစ်မျက်နှာကို ပြမယ့် အရေအတွက်
const MYANMAR_MARKS = /[\u102B-\u103E\u1056-\u1059\u105E-\u1060\u1062-\u1064\u1067-\u106D\u1071-\u1074\u1082-\u108D\u108F\u109A-\u109D]/g;
function leftAlign(text, width = LIST_WIDTH) {
  const visible = [...text.replace(MYANMAR_MARKS, "")].length;
  return text + BLANK.repeat(Math.max(0, width - visible));
}

const escapeHtml = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Accept လုပ်ပြီးတာနဲ့ User ဆီပို့မယ့် ကျေးဇူးတင်စာ (HTML)
async function buildApprovalMessage(env, userId) {
  // မြန်မာနိုင်ငံမှာ first/last name ခွဲမသုံးလို့ နာမည်အပြည့် (first + last) ကိုသုံးမယ်
  let fullName = "";
  try {
    const chat = await tg(env, "getChat", { chat_id: userId });
    fullName = [chat.first_name, chat.last_name].filter(Boolean).join(" ").trim();
  } catch {}
  const who = fullName ? `<b>${escapeHtml(fullName)}</b> ကို` : "သင့်ကို";

  const row = await env.DB.prepare("SELECT MAX(lesson_number) AS latest FROM lessons").first();
  const latest = Number(row?.latest || 0);
  const lessonLine = latest > 0
    ? `လက်ရှိ <b>Lesson ${latest}</b> ထိ တင်ပြီးပါပြီ။ နောက်ထပ် Lesson တွေကိုလည်း ဆက်တင်နေဆဲ ဖြစ်ပြီး တစ်သက်တာ လေ့လာခွင့်နဲ့ အကုန်ဆက်ကြည့်လို့ရပါတယ်။`
    : "သင်ခန်းစာတွေကို မကြာခင် စတင်တင်ပေးပါမယ်။ တစ်သက်တာ လေ့လာခွင့်နဲ့ အကုန်ကြည့်လို့ရပါတယ်။";

  return `✅ ငွေလွှဲမှု အတည်ပြုပြီးပါပြီ။\n\nTelegram Bot သင်တန်းကို စိတ်ဝင်စားပြီး သင်ယူတဲ့ ${who} ကျေးဇူးတင်ပါတယ်။\n\n${lessonLine}`;
}

// Admin Group ထဲရောက်တဲ့ စာမှာ User က Paid ဟုတ်မဟုတ် ပြမယ့် စာကြောင်း
function statusLine(enrolled) {
  if (enrolled?.approved) return `✅ Premium Member (Lesson ${Number(enrolled.completed_lesson || 0)} အထိ ပြီးဆုံး)`;
  if (enrolled) return "⏳ ဝယ်ယူရန် စတင်ထားပြီး (အတည်မပြုရသေးပါ)";
  return "🆕 သင်တန်း မဝယ်ရသေးပါ";
}

async function forwardToAdminGroup(m, env, enrolled) {
  if (!env.ADMIN_GROUP_ID) return;
  try {
    const label = `💬 ${userLabel(m.from)}\n${statusLine(enrolled)}`;
    if (m.text) {
      await say(env, env.ADMIN_GROUP_ID, `${label}\n\n${m.text}`.slice(0, 4096));
    } else if (m.photo || m.video || m.document || m.audio || m.voice || m.animation) {
      await tg(env, "copyMessage", {
        chat_id: env.ADMIN_GROUP_ID,
        from_chat_id: m.chat.id,
        message_id: m.message_id,
        caption: `${label}${m.caption ? `\n\n${m.caption}` : ""}`.slice(0, 1024),
      });
    } else {
      // Sticker စတဲ့ Caption မထည့်နိုင်တဲ့ အမျိုးအစားတွေက စာတစ်ခုနဲ့ ဖိုင်တစ်ခု ခွဲပို့ရမယ် (Reply လုပ်ရင် အပေါ်ကစာကို Reply လုပ်ပါ)
      await say(env, env.ADMIN_GROUP_ID, `${label}\n(စာသားမဟုတ်သော Message)`);
      await tg(env, "copyMessage", {
        chat_id: env.ADMIN_GROUP_ID,
        from_chat_id: m.chat.id,
        message_id: m.message_id,
      });
    }
  } catch (error) {
    console.error("Forward to admin group failed", error);
  }
}

// Admin Group ထဲမှာ Admin က Bot ပို့ထားတဲ့ စာကို Reply လုပ်ရင် အဲဒီစာထဲက "User ID" ဆီကို ပြန်ပို့ပေးမယ်
async function replyToUserFromAdminGroup(m, env) {
  const original = m.reply_to_message;
  if (!original?.from?.is_bot || !m.from) return;

  const note = (text) =>
    tg(env, "sendMessage", {
      chat_id: m.chat.id,
      text,
      reply_parameters: { message_id: m.message_id },
    });

  const match = (original.text || original.caption || "").match(/User ID:\s*(\d+)/);

  if (!isAdmin(m.from.id, env)) {
    // User စာကို Reply လုပ်တာဖြစ်ရင် ဘာကြောင့် အလုပ်မလုပ်လဲ ပြောပြမယ်
    if (match) {
      const anonymous = m.sender_chat || m.from.id === 1087968824; // 1087968824 = GroupAnonymousBot
      await note(
        anonymous
          ? "⚠️ Anonymous Admin mode နဲ့ ရေးထားလို့ ဘယ် Admin လဲ မသိနိုင်ပါ။ Group ထဲက သင့် Admin Settings မှာ \"Remain Anonymous\" ကို ပိတ်ပါ။"
          : `⚠️ သင့် Telegram ID (${m.from.id}) က ADMIN_IDS ထဲမှာ မပါပါဘူး။`
      );
    }
    return;
  }

  if (!match) {
    await note("⚠️ ဒီစာမှာ User ID မပါပါဘူး။ User အမည်နဲ့ User ID ပါတဲ့ စာကို Reply လုပ်ပါ။");
    return;
  }

  try {
    await tg(env, "copyMessage", {
      chat_id: match[1],
      from_chat_id: m.chat.id,
      message_id: m.message_id,
    });
  } catch (error) {
    console.error("Reply to user failed", error);
    await note("⚠️ User ဆီ စာပို့မရပါ (Bot ကို Block ထားနိုင်ပါတယ်)");
    return;
  }

  // ပို့ပြီးကြောင်း 👍 Reaction နဲ့ ပြမယ် (Reaction မရလည်း ပြဿနာမရှိ)
  try {
    await tg(env, "setMessageReaction", {
      chat_id: m.chat.id,
      message_id: m.message_id,
      reaction: [{ type: "emoji", emoji: "👍" }],
    });
  } catch {}
}

async function onMessage(m, env) {
  // Admin Group ထဲက စာဆိုရင် Reply ကိုသာ စစ်ပြီး ကျန်တာ လျစ်လျူရှုမယ်
  if (env.ADMIN_GROUP_ID && String(m.chat?.id) === String(env.ADMIN_GROUP_ID)) {
    // /id => Group ထဲမှာ Bot က ကိုယ့်ကို ဘယ်လိုမြင်လဲ စစ်ဖို့ (Reply မရရင် ဒီကနေ စမ်းနိုင်)
    if (/^\/id(@\w+)?$/i.test((m.text || "").trim())) {
      const anonymous = m.sender_chat || m.from?.id === 1087968824;
      await tg(env, "sendMessage", {
        chat_id: m.chat.id,
        reply_parameters: { message_id: m.message_id },
        text: anonymous
          ? "⚠️ Anonymous Admin mode နဲ့ ရေးထားလို့ Bot က သင့် ID ကို မမြင်ရပါဘူး။ Remain Anonymous ကို ပိတ်ပါ။"
          : `Telegram ID: ${m.from?.id}\nBot Admin: ${isAdmin(m.from?.id, env) ? "✅ ဟုတ်ပါတယ်" : "❌ မဟုတ်ပါ (ADMIN_IDS ထဲမှာ မပါပါ)"}`,
      });
      return;
    }
    await replyToUserFromAdminGroup(m, env);
    return;
  }

  // Private chat မဟုတ်ရင် လျစ်လျူရှုမယ်
  if (m.chat?.type !== "private" || !m.from) return;

  const id = String(m.from.id);
  const text = (m.text || "").trim();
  const enrolled = await env.DB.prepare("SELECT approved, completed_lesson FROM users WHERE telegram_id = ?").bind(id).first();

  // Admin မဟုတ်သူတွေ ရိုက်သမျှကို Admin Group ကိုပို့မယ်
  // (Approve မဖြစ်သေးသူရဲ့ ပုံ/ဖိုင်ကိုတော့ အောက်မှာ Accept/Reject ခလုတ်နဲ့ သီးသန့်ပို့ပြီးသားမို့ ကျော်မယ်)
  const isReceipt = !enrolled?.approved && (m.photo || m.document);
  if (!isAdmin(id, env) && !isReceipt) await forwardToAdminGroup(m, env, enrolled);

  if (/^\/start(@\w+)?(\s|$)/i.test(text)) {
    await say(env, m.chat.id, COURSE_INFO, keyboard([
      [{ text: "သင်တန်းဝယ်ယူမယ်", callback_data: "buy", style: "success" }],
      [{ text: "သင်ခန်းစာများလေ့လာမည်", callback_data: "lessons", style: "primary" }],
    ]), "HTML");
    return;
  }

  if (text === "/cancel" && isAdmin(id, env)) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_id = ?").bind(id).run();
    await say(env, m.chat.id, "ပယ်ဖျက်လိုက်ပါပြီ။");
    return;
  }

  if (text === "/admin" && isAdmin(id, env)) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_id = ?").bind(id).run();
    await say(env, m.chat.id, "🛠 Admin Menu", keyboard([
      [{ text: "➕ သင်ခန်းစာထည့်မယ်", callback_data: "admin:add", style: "primary" }],
      [{ text: "🗑 User ဖယ်ရှားမယ်", callback_data: "admin:remove", style: "danger" }],
    ]));
    return;
  }

  if (isAdmin(id, env)) {
    const session = await env.DB.prepare("SELECT step, payload FROM admin_sessions WHERE telegram_id = ?").bind(id).first();
    if (session) {
      await onAdminInput(m, session, env);
      return;
    }
  }

  if (!enrolled?.approved) {
    if (m.photo || m.document) {
      if (env.ADMIN_GROUP_ID) {
        // ပြေစာ ဟုတ်/မဟုတ် Admin က ကိုယ်တိုင်ကြည့်ဆုံးဖြတ်ရအောင် စာသားကို ကြားနေထားတယ် (Error Screenshot လည်း ဒီလမ်းကြောင်းကနေ ရောက်လာနိုင်လို့)
        const caption = `📎 ပုံ/ဖိုင် ရောက်လာပါတယ် (ပြေစာဖြစ်ပါက Accept/Reject နှိပ်ပါ)\n${userLabel(m.from)}${m.caption ? `\n\nမှတ်ချက်: ${m.caption}` : ""}`.slice(0, 1024);
        await tg(env, "copyMessage", {
          chat_id: env.ADMIN_GROUP_ID,
          from_chat_id: m.chat.id,
          message_id: m.message_id,
          caption,
          reply_markup: keyboard([[
            { text: "✅ Accept", callback_data: `receipt:accept:${id}`, style: "success" },
            { text: "❌ Reject", callback_data: `receipt:reject:${id}`, style: "danger" },
          ]]),
        });
      }
      await say(env, m.chat.id, "ပို့ပေးတဲ့ ပုံ/ဖိုင်ကို Admin ဆီပို့ပြီးပါပြီ။ စစ်ဆေးပြီး အကြောင်းပြန်ပါမယ်။");
    }
    return;
  }
}

async function onAdminInput(m, session, env) {
  const id = String(m.from.id);
  const text = (m.text || "").trim();
  if (!text) {
    await say(env, m.chat.id, "စာသားဖြင့် ဖြည့်ပေးပါ။");
    return;
  }

  const payload = JSON.parse(session.payload || "{}");
  if (session.step === "title") {
    payload.title = text;
    await saveSession(env, id, "number", payload);
    await say(env, m.chat.id, "Lesson Number ကို ထည့်ပါ။ ဥပမာ 1");
  } else if (session.step === "number") {
    const number = Number(text);
    if (!Number.isInteger(number) || number < 1) {
      await say(env, m.chat.id, "Lesson Number ကို အပေါင်းကိန်းဖြင့် ထည့်ပါ။");
      return;
    }
    payload.lesson_number = number;
    await saveSession(env, id, "message_ids", payload);
    await say(env, m.chat.id, "သင်ခန်းစာ Telegram Message ID များကို comma ခွဲပြီးပို့ပါ။ ဥပမာ 12,13,14");
  } else if (session.step === "message_ids") {
    const ids = text.split(",").map((x) => Number(x.trim()));
    if (!ids.length || ids.some((x) => !Number.isInteger(x) || x < 1)) {
      await say(env, m.chat.id, "Message ID များကို 12,13,14 ပုံစံဖြင့် ထည့်ပါ။");
      return;
    }
    const key = `s_${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
    await env.DB.prepare(`INSERT INTO lessons (lesson_number, title, message_ids, storage_key, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(lesson_number) DO UPDATE SET title=excluded.title, message_ids=excluded.message_ids,
      storage_key=excluded.storage_key, updated_at=CURRENT_TIMESTAMP`)
      .bind(payload.lesson_number, payload.title, JSON.stringify(ids), key).run();
    await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_id = ?").bind(id).run();
    await say(env, m.chat.id, `သိမ်းပြီးပါပြီ။ Lesson ${payload.lesson_number}: ${payload.title}\nKey: ${key}`);
  } else if (session.step === "remove_user") {
    if (!/^\d+$/.test(text)) {
      await say(env, m.chat.id, "User ID ကို ဂဏန်းချည်းပဲ ထည့်ပါ။ ဥပမာ 123456789");
      return;
    }
    const user = await env.DB.prepare("SELECT approved, completed_lesson FROM users WHERE telegram_id=?").bind(text).first();
    if (!user) {
      await say(env, m.chat.id, "ဒီ ID နဲ့ User မရှိပါဘူး။ ပြန်စစ်ပြီး ထပ်ပို့ပါ။ (ပယ်ဖျက်လိုပါက /cancel)");
      return;
    }
    await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_id = ?").bind(id).run();

    // မှန်တဲ့လူ ဟုတ်မဟုတ် ပြန်စစ်လို့ရအောင် နာမည်ကို ကြိုးစားယူမယ် (မရရင် ID ချည်းပြမယ်)
    let who = "";
    try {
      const chat = await tg(env, "getChat", { chat_id: text });
      const name = [chat.first_name, chat.last_name].filter(Boolean).join(" ");
      who = `${name}${chat.username ? ` (@${chat.username})` : ""}\n`;
    } catch {}

    await say(env, m.chat.id,
      `ဖယ်ရှားမယ့် User:\n${who}User ID: ${text}\nအခြေအနေ: ${user.approved ? "Approved ✅" : "မ Approve ရသေးပါ"}\nပြီးဆုံးသင်ခန်းစာ: ${Number(user.completed_lesson || 0)}\n\nဖယ်ရှားရင် ဒီ User ရဲ့ Approve အခြေအနေနဲ့ သင်ခန်းစာပြီးဆုံးမှတ်တမ်း အားလုံး ပျက်သွားပါမယ်။ သေချာပါသလား?`,
      keyboard([
        [{ text: "✅ ဖယ်ရှားမယ်", callback_data: `admin:rmyes:${text}`, style: "danger" }],
        [{ text: "❌ မဖယ်တော့ဘူး", callback_data: "admin:rmno" }],
      ]));
  }
}

async function saveSession(env, id, step, payload) {
  await env.DB.prepare("UPDATE admin_sessions SET step=?, payload=?, updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?")
    .bind(step, JSON.stringify(payload), id).run();
}

async function sendLesson(env, chatId, lessonNumber, lesson) {
  for (const messageId of JSON.parse(lesson.message_ids)) {
    await tg(env, "copyMessage", {
      chat_id: chatId,
      from_chat_id: env.LESSON_SOURCE_CHAT_ID,
      message_id: messageId,
      protect_content: true,
    });
  }
  const nextLesson = await env.DB.prepare("SELECT lesson_number, title FROM lessons WHERE lesson_number=?").bind(lessonNumber + 1).first();
  const buttons = [[{ text: "နောက်သင်ခန်းစာဆက်လေ့လာမယ်", callback_data: `done:${lessonNumber}`, style: "success" }]];
  if (nextLesson) buttons.push([{ text: `🔒 ${nextLesson.title}`, callback_data: `locked:${nextLesson.lesson_number}` }]);
  buttons.push([{ text: "📚 သင်ခန်းစာစာရင်းသို့ ပြန်သွားမယ်", callback_data: "lessons", style: "primary" }]);
  await say(env, chatId, `Lesson ${lessonNumber}: ပြီးပါက အောက်ကခလုတ်ကိုနှိပ်ပါ။`, keyboard(buttons));
}

async function onCallback(q, env) {
  const data = q.data || "";
  const userId = String(q.from.id);
  const chatId = q.message.chat.id;

  // Locked ခလုတ်နှိပ်ရင် Alert Box ပြပေးမယ်
  if (data.startsWith("locked:")) {
    await tg(env, "answerCallbackQuery", {
      callback_query_id: q.id,
      text: "အရင်သင်ခန်းစာကို ပြီးဆုံးကြောင်း အတည်ပြုပြီးမှ ဖွင့်နိုင်ပါမယ်။",
      show_alert: true,
    });
    return;
  }

  if (data.startsWith("receipt:")) {
    const answer = (text, show_alert = false) =>
      tg(env, "answerCallbackQuery", { callback_query_id: q.id, text, show_alert });

    if (!isAdmin(q.from.id, env)) {
      await answer("Admin များသာ နှိပ်နိုင်ပါတယ်။", true);
      return;
    }

    const [, decision, target] = data.split(":");
    const adminName = q.from.first_name || "Admin";

    // ခလုတ်တွေကို အရင်ဖျက်ပြီး ဒီပြေစာကို "ကိုင်ပြီး" လို့ မှတ်မယ်။
    // တခြား Admin က တစ်ပြိုင်နက် ထပ်နှိပ်ရင် Telegram က "message is not modified" ပြန်မှာမို့ ထပ်မလုပ်တော့ဘူး။
    try {
      await tg(env, "editMessageReplyMarkup", {
        chat_id: chatId,
        message_id: q.message.message_id,
        reply_markup: keyboard([]),
      });
    } catch (error) {
      if (String(error.message).includes("message is not modified")) {
        await answer("ဒီပြေစာကို တခြား Admin က စစ်ဆေးပြီးသားပါ။", true);
        return;
      }
      throw error;
    }

    let statusText;
    let notified = true;

    if (decision === "accept") {
      statusText = `✅ Approved by ${adminName}`;
      // approved မဖြစ်သေးမှသာ ပြောင်းမယ်။ changes = 0 ဆိုရင် အတည်ပြုပြီးသားမို့ User ကို ထပ်မပို့ဘူး။
      const result = await env.DB.prepare(
        "INSERT INTO users (telegram_id, approved) VALUES (?, 1) ON CONFLICT(telegram_id) DO UPDATE SET approved=1 WHERE COALESCE(approved, 0) = 0"
      ).bind(target).run();
      if (result.meta?.changes) {
        try {
          await say(env, target, await buildApprovalMessage(env, target), keyboard([
            [{ text: "သင်ခန်းစာများလေ့လာမည်", callback_data: "lessons", style: "primary" }],
          ]), "HTML");
        } catch (error) {
          console.error("Notify user failed", error);
          notified = false;
        }
      } else {
        statusText += " (အတည်ပြုပြီးသား User)";
      }
    } else {
      statusText = `❌ Rejected by ${adminName}`;
      const existing = await env.DB.prepare("SELECT approved FROM users WHERE telegram_id=?").bind(target).first();
      if (!existing?.approved) {
        try {
          await say(env, target, "ပြေစာကို အတည်မပြုနိုင်သေးပါ။ Admin နဲ့ ဆက်သွယ်ပေးပါ။");
        } catch (error) {
          console.error("Notify user failed", error);
          notified = false;
        }
      } else {
        statusText += " (User က Premium ဖြစ်ပြီးသား)";
      }
    }

    if (!notified) statusText += "\n⚠️ User ဆီ စာပို့မရပါ (Bot ကို Block ထားနိုင်ပါတယ်)";

    await answer(decision === "accept" ? "Approved ✅" : "Rejected ❌");
    try {
      await tg(env, "editMessageCaption", {
        chat_id: chatId,
        message_id: q.message.message_id,
        caption: `${q.message.caption || ""}\n\n${statusText}`.trim(),
        reply_markup: keyboard([]),
      });
    } catch (error) {
      console.error("Edit caption failed", error);
    }
    return;
  }

  await tg(env, "answerCallbackQuery", { callback_query_id: q.id });
  if (data === "noop") return;

  if (data.startsWith("admin:")) {
    if (!isAdmin(q.from.id, env)) return;
    const [, action, target] = data.split(":");

    if (action === "add") {
      await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_id = ?").bind(userId).run();
      await env.DB.prepare("INSERT INTO admin_sessions (telegram_id, step) VALUES (?, 'title')").bind(userId).run();
      await say(env, chatId, "သင်ခန်းစာ Title ကိုပို့ပါ။ (ပယ်ဖျက်လိုပါက /cancel ဟု ရိုက်ပါ)");
      return;
    }

    if (action === "remove") {
      await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_id = ?").bind(userId).run();
      await env.DB.prepare("INSERT INTO admin_sessions (telegram_id, step) VALUES (?, 'remove_user')").bind(userId).run();
      await say(env, chatId, "ဖယ်ရှားမယ့် User ရဲ့ Telegram User ID ကို ပို့ပါ။\n(Admin Group ထဲက စာတွေမှာ ပါတဲ့ \"User ID: ...\" ကို ကူးယူနိုင်ပါတယ်။ ပယ်ဖျက်လိုပါက /cancel ဟု ရိုက်ပါ)");
      return;
    }

    // Confirm စာကို အရင်ပြင်ပြီး ခလုတ်ဖျက်မယ်။ ထပ်နှိပ်ရင် "message is not modified" ဖြစ်လို့ ထပ်မလုပ်တော့ဘူး။
    const finish = async (text) => {
      try {
        await tg(env, "editMessageText", {
          chat_id: chatId,
          message_id: q.message.message_id,
          text,
          reply_markup: keyboard([]),
        });
        return true;
      } catch (error) {
        if (String(error.message).includes("message is not modified")) return false;
        throw error;
      }
    };

    if (action === "rmno") {
      await finish("❌ မဖယ်ရှားတော့ပါဘူး။");
      return;
    }

    if (action === "rmyes" && /^\d+$/.test(target || "")) {
      if (!(await finish(`🗑 User ID ${target} ကို ဖယ်ရှားပြီးပါပြီ။`))) return;
      await env.DB.prepare("DELETE FROM users WHERE telegram_id=?").bind(target).run();
      if (env.ADMIN_GROUP_ID) {
        try {
          await say(env, env.ADMIN_GROUP_ID, `🗑 User ID ${target} ကို ${q.from.first_name || "Admin"} က ဖယ်ရှားလိုက်ပါတယ်။`);
        } catch (error) {
          console.error("Admin log failed", error);
        }
      }
    }
    return;
  }

  if (data === "buy") {
    const existing = await env.DB.prepare("SELECT approved FROM users WHERE telegram_id=?").bind(userId).first();
    if (existing?.approved) {
      await say(env, chatId, "✅ သင်ဟာ Premium Member ဖြစ်ပြီးသားပါ။ သင်ခန်းစာများကို လေ့လာနိုင်ပါပြီ။", keyboard([
        [{ text: "သင်ခန်းစာများလေ့လာမည်", callback_data: "lessons", style: "primary" }],
      ]));
      return;
    }
    await env.DB.prepare("INSERT OR IGNORE INTO users (telegram_id) VALUES (?)").bind(userId).run();
    if (env.ADMIN_GROUP_ID) {
      await say(env, env.ADMIN_GROUP_ID, `သင်တန်းဝယ်ယူရန် စတင်ထားသူ:\n${userLabel(q.from)}\nပြေစာပို့လာပါက စစ်ဆေးပါ။`);
    }
    await say(env, chatId, PAYMENT_INFO, undefined, "HTML");
    return;
  }

  if (data === "lessons" || data.startsWith("lessons:")) {
    const user = await env.DB.prepare("SELECT approved, completed_lesson FROM users WHERE telegram_id=?").bind(userId).first();
    if (!user?.approved) {
      await say(env, chatId, "အရင်ဆုံး သင်တန်းဝယ်ယူပြီး Admin အတည်ပြုချက်ကို စောင့်ပါ။");
      return;
    }
    const rows = await env.DB.prepare("SELECT lesson_number, title FROM lessons ORDER BY lesson_number").all();
    const lessons = rows.results || [];
    if (!lessons.length) {
      await say(env, chatId, "သင်ခန်းစာများ မတင်ရသေးပါ။ Admin ကို ဆက်သွယ်ပါ။");
      return;
    }

    const completed = Number(user.completed_lesson || 0);
    const totalPages = Math.ceil(lessons.length / LESSONS_PER_PAGE);
    const isPageNav = data.startsWith("lessons:");

    // "lessons" ကို တိုက်ရိုက်ဖွင့်ရင် လက်ရှိလေ့လာနေတဲ့ သင်ခန်းစာရှိတဲ့ စာမျက်နှာကို ပြမယ်
    let page;
    if (isPageNav) {
      page = Number(data.slice(8));
    } else {
      const idx = lessons.findIndex((l) => l.lesson_number > completed);
      page = Math.floor((idx === -1 ? lessons.length - 1 : idx) / LESSONS_PER_PAGE);
    }
    page = Number.isInteger(page) ? Math.min(Math.max(page, 0), totalPages - 1) : 0;

    const buttons = lessons.slice(page * LESSONS_PER_PAGE, (page + 1) * LESSONS_PER_PAGE).map((l) => {
      if (l.lesson_number <= completed) {
        return [{ text: leftAlign(`✅ ${l.lesson_number}. ${l.title}`), callback_data: `lesson:${l.lesson_number}`, style: "success" }];
      }
      if (l.lesson_number === completed + 1) {
        return [{ text: leftAlign(`▶️ ${l.lesson_number}. ${l.title}`), callback_data: `lesson:${l.lesson_number}`, style: "primary" }];
      }
      return [{ text: leftAlign(`🔒 ${l.lesson_number}. ${l.title}`), callback_data: `locked:${l.lesson_number}` }];
    });

    let title = "📚 သင်ကြားရမည့်သင်ခန်းစာများ\n(လေ့လာလိုသော သင်ခန်းစာကို နှိပ်ပါ)";
    if (totalPages > 1) {
      const nav = [];
      if (page > 0) nav.push({ text: "◀️ ရှေ့", callback_data: `lessons:${page - 1}` });
      nav.push({ text: `${page + 1}/${totalPages}`, callback_data: "noop" });
      if (page < totalPages - 1) nav.push({ text: "နောက် ▶️", callback_data: `lessons:${page + 1}` });
      buttons.push(nav);
      title += `\nစာမျက်နှာ ${page + 1}/${totalPages}`;
    }

    if (isPageNav) {
      // စာမျက်နှာပြောင်းရင် Message အသစ်မပို့ဘဲ ရှိပြီးသား Message ကိုပဲ ပြင်မယ်
      try {
        await tg(env, "editMessageText", {
          chat_id: chatId,
          message_id: q.message.message_id,
          text: title,
          reply_markup: keyboard(buttons),
        });
      } catch (error) {
        if (!String(error.message).includes("message is not modified")) throw error;
      }
    } else {
      await say(env, chatId, title, keyboard(buttons));
    }
    return;
  }

  if (data === "start_lessons") {
    const user = await env.DB.prepare("SELECT approved, completed_lesson FROM users WHERE telegram_id=?").bind(userId).first();
    if (!user?.approved) {
      await say(env, chatId, "အရင်ဆုံး သင်တန်းဝယ်ယူပြီး Admin အတည်ပြုချက်ကို စောင့်ပါ။");
      return;
    }
    const completed = Number(user.completed_lesson || 0);
    const nextNumber = completed + 1;
    const lesson = await env.DB.prepare("SELECT title, message_ids FROM lessons WHERE lesson_number=?").bind(nextNumber).first();

    if (!lesson) {
      if (completed > 0) {
        await say(env, chatId, "သင်ခန်းစာအားလုံးကို ပြီးဆုံးလေ့လာပြီးပါပြီ။ ပြန်လည်လေ့လာလိုပါက အောက်ကခလုတ်ကို နှိပ်ပါ။", keyboard([
          [{ text: "📚 သင်ခန်းစာများ", callback_data: "lessons", style: "primary" }],
        ]));
      } else {
        await say(env, chatId, "စတင်ရန် သင်ခန်းစာ မရှိသေးပါ။ Admin ကို ဆက်သွယ်ပါ။");
      }
      return;
    }
    if (!env.LESSON_SOURCE_CHAT_ID) {
      await say(env, chatId, "သင်ခန်းစာကို ယခုရယူမရသေးပါ။ Admin ကို ဆက်သွယ်ပါ။");
      return;
    }
    await sendLesson(env, chatId, nextNumber, lesson);
    return;
  }

  if (data.startsWith("lesson:")) {
    const user = await env.DB.prepare("SELECT approved, completed_lesson FROM users WHERE telegram_id=?").bind(userId).first();
    const n = Number(data.slice(7));
    if (!user?.approved || n > Number(user.completed_lesson || 0) + 1) {
      await say(env, chatId, "အရင် Lesson ကို ပြီးဆုံးကြောင်း အတည်ပြုပြီးမှ ဆက်သွားနိုင်ပါတယ်။");
      return;
    }
    const lesson = await env.DB.prepare("SELECT title, message_ids FROM lessons WHERE lesson_number=?").bind(n).first();
    if (!lesson || !env.LESSON_SOURCE_CHAT_ID) {
      await say(env, chatId, "သင်ခန်းစာကို ယခုရယူမရသေးပါ။ Admin ကို ဆက်သွယ်ပါ။");
      return;
    }
    await sendLesson(env, chatId, n, lesson);
    return;
  }

  if (data.startsWith("done:")) {
    const user = await env.DB.prepare("SELECT approved, completed_lesson FROM users WHERE telegram_id=?").bind(userId).first();
    const n = Number(data.slice(5));
    if (!user?.approved) {
      await say(env, chatId, "သင်တန်းဝင်ခွင့်ကို Admin အတည်ပြုပြီးမှ သင်ခန်းစာပြီးဆုံးမှုကို မှတ်သားနိုင်ပါတယ်။");
      return;
    }
    if (!Number.isInteger(n) || n < 1) {
      await say(env, chatId, "ဒီသင်ခန်းစာနံပါတ်ကို မှတ်သားလို့မရပါ။");
      return;
    }
    const completed = Number(user.completed_lesson || 0);
    if (n <= completed) {
      const alreadyNext = await env.DB.prepare("SELECT title, message_ids FROM lessons WHERE lesson_number=?").bind(completed + 1).first();
      if (alreadyNext && env.LESSON_SOURCE_CHAT_ID) {
        await sendLesson(env, chatId, completed + 1, alreadyNext);
      } else {
        await say(env, chatId, "ဒီသင်ခန်းစာပြီးဆုံးမှုကို မှတ်သားပြီးသားပါ။", keyboard([
          [{ text: "📚 သင်ခန်းစာများ", callback_data: "lessons", style: "primary" }],
        ]));
      }
      return;
    }
    if (n !== completed + 1) {
      await say(env, chatId, "အရင်သင်ခန်းစာကို အရင်ပြီးဆုံးကြောင်း အတည်ပြုပါ။");
      return;
    }
    await env.DB.prepare("UPDATE users SET completed_lesson=MAX(COALESCE(completed_lesson, 0), ?) WHERE telegram_id=?").bind(n, userId).run();
    const nextLesson = await env.DB.prepare("SELECT title, message_ids FROM lessons WHERE lesson_number=?").bind(n + 1).first();
    if (nextLesson && env.LESSON_SOURCE_CHAT_ID) {
      await sendLesson(env, chatId, n + 1, nextLesson);
    } else {
      await say(env, chatId, "ဂုဏ်ယူပါတယ်။ သင်ခန်းစာအားလုံးကို ပြီးဆုံးလေ့လာပြီးပါပြီ။", keyboard([
        [{ text: "📚 သင်ခန်းစာများ", callback_data: "lessons", style: "primary" }],
      ]));
    }
  }
}