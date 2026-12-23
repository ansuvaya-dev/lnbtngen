const express = require("express");
const axios = require("axios");
const TelegramBot = require("node-telegram-bot-api");

const BOT_TOKEN = process.env.BOT_TOKEN;
const PORT = process.env.PORT || 3000;
const DEFAULT_FB_URL = "https://ln-apk-downold-default-rtdb.firebaseio.com";
const FB_URL = (process.env.FIREBASE_URL || DEFAULT_FB_URL).replace(/\/+$/, "");
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || "lnsupportteam").replace(/^@/, "").toLowerCase();

if (!BOT_TOKEN) {
  console.error("BOT_TOKEN missing!");
  process.exit(1);
}

const app = express();
app.get("/", (req, res) => res.status(200).send("Bot is running"));
app.listen(PORT, () => console.log(`Server listening on ${PORT} | Firebase: ${FB_URL}`));

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

const sessions = new Map();
const adminActions = new Map();

function isAdmin(msgOrFrom) {
  const from = msgOrFrom?.from || msgOrFrom;
  return (from?.username || "").toLowerCase() === ADMIN_USERNAME;
}

function userKeyboard() {
  return {
    reply_markup: {
      keyboard: [
        ["✍️ Create Post", "🔄 Reset"],
        ["🆔 My ID", "ℹ️ Help"]
      ],
      resize_keyboard: true
    }
  };
}

function adminKeyboard() {
  return {
    reply_markup: {
      keyboard: [
        ["✍️ Create Post", "🔄 Reset"],
        ["📊 Stats", "👥 Users List"],
        ["📢 Broadcast", "✉️ DM User"],
        ["🚫 Ban User", "✅ Unban User"],
        ["🛠 Maintenance", "🔙 User Menu"]
      ],
      resize_keyboard: true
    }
  };
}

function getKeyboard(msgOrFrom) {
  return isAdmin(msgOrFrom) ? adminKeyboard() : userKeyboard();
}

function normalizeUrl(raw) {
  if (!raw) return "";
  let u = String(raw).trim();
  if (!u) return "";
  if (u.startsWith("@")) u = "https://t.me/" + u.slice(1);
  else if (!u.startsWith("http://") && !u.startsWith("https://")) u = "https://" + u;
  try {
    const parsed = new URL(u);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch (_) {}
  return "";
}

async function saveUserToFirebase(msg) {
  const uid = String(msg.from.id);
  const uname = msg.from.username ? "@" + msg.from.username : "No Username";
  const existing = await axios.get(`${FB_URL}/users/${uid}.json`).then((r) => r.data).catch(() => null);

  await axios.put(`${FB_URL}/users/${uid}.json`, {
    telegramid: uid,
    username: uname,
    first_name: msg.from.first_name || "",
    banned: Boolean(existing && existing.banned),
    joined_at: existing?.joined_at || Date.now()
  });
}

async function getUsersFromFirebase() {
  const res = await axios.get(`${FB_URL}/users.json`);
  return res.data && typeof res.data === "object" ? res.data : {};
}

async function setUserBanned(targetUid, banned) {
  await axios.patch(`${FB_URL}/users/${targetUid}.json`, { banned });
}

async function isUserBanned(uid) {
  const res = await axios.get(`${FB_URL}/users/${uid}/banned.json`).catch(() => ({ data: false }));
  return Boolean(res.data);
}

async function getMaintenanceMode() {
  const res = await axios.get(`${FB_URL}/settings/maintenance.json`).catch(() => ({ data: false }));
  return Boolean(res.data);
}

async function setMaintenanceMode(enabled) {
  await axios.put(`${FB_URL}/settings/maintenance.json`, Boolean(enabled));
}

async function getPostsCount() {
  const res = await axios.get(`${FB_URL}/stats/total_posts.json`).catch(() => ({ data: 0 }));
  return Number(res.data) || 0;
}

async function incrementPostsCount() {
  const current = await getPostsCount();
  const next = current + 1;
  await axios.put(`${FB_URL}/stats/total_posts.json`, next);
  return next;
}

async function resetPostsCount() {
  await axios.put(`${FB_URL}/stats/total_posts.json`, 0);
}

async function sendUserIdCard(chatId, from) {
  const uid = String(from.id);
  const uname = from.username ? "@" + from.username : "No Username";
  const banned = await isUserBanned(uid);
  await bot.sendMessage(
    chatId,
    `🆔 *Your Telegram ID:* \`${uid}\`\n` +
      `👤 *Username:* ${uname}\n` +
      `📌 *Status:* ${banned ? "Banned" : "Active"}`,
    { parse_mode: "Markdown", ...getKeyboard(from) }
  );
}

async function sendPreviewPost(chatId, data, from) {
  const inlineRows = [];
  const u1 = normalizeUrl(data.btn1Url);
  const u2 = normalizeUrl(data.btn2Url);

  if (data.btn1Name && u1) inlineRows.push([{ text: data.btn1Name, url: u1 }]);
  if (data.btn2Name && u2) inlineRows.push([{ text: data.btn2Name, url: u2 }]);

  const opts = {};
  if (inlineRows.length > 0) opts.reply_markup = { inline_keyboard: inlineRows };

  if (data.mediaType === "photo" && data.mediaId) {
    if (data.caption) opts.caption = data.caption;
    await bot.sendPhoto(chatId, data.mediaId, opts);
  } else if (data.mediaType === "video" && data.mediaId) {
    if (data.caption) opts.caption = data.caption;
    await bot.sendVideo(chatId, data.mediaId, opts);
  } else {
    await bot.sendMessage(chatId, data.text || "পোস্টের লেখা পাওয়া যায়নি।", opts);
  }

  const totalPosts = await incrementPostsCount().catch(() => null);
  await bot.sendMessage(
    chatId,
    `✅ পোস্ট তৈরি হয়ে গেছে! উপরের মেসেজটি আপনার চ্যানেলে *Forward* করে দিন।` +
      (totalPosts !== null ? `\n📊 Total Posts: *${totalPosts}*` : ""),
    { parse_mode: "Markdown", ...getKeyboard(from) }
  );
}

async function sendAdminDashboard(chatId) {
  const [usersObj, totalPosts, maintenance] = await Promise.all([
    getUsersFromFirebase().catch(() => ({})),
    getPostsCount(),
    getMaintenanceMode()
  ]);

  const keys = Object.keys(usersObj);
  const bannedCount = keys.filter((k) => usersObj[k]?.banned).length;

  await bot.sendMessage(
    chatId,
    `🛡 *Admin Control Panel (Firebase)*\n\n` +
      `👥 Total Users: *${keys.length}*\n` +
      `🚫 Banned Users: *${bannedCount}*\n` +
      `✉️ Total Posts: *${totalPosts}*\n` +
      `🛠 Maintenance: *${maintenance ? "ON" : "OFF"}*`,
    {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [
            { text: "👥 Users", callback_data: "adm_users" },
            { text: "📊 Stats", callback_data: "adm_stats" }
          ],
          [
            { text: maintenance ? "✅ Maintenance OFF" : "🛠 Maintenance ON", callback_data: "adm_toggle_maint" },
            { text: "🗑 Reset Stats", callback_data: "adm_reset_stats" }
          ]
        ]
      }
    }
  );
}

async function sendUsersList(chatId) {
  const usersObj = await getUsersFromFirebase().catch(() => ({}));
  const keys = Object.keys(usersObj);
  if (!keys.length) {
    await bot.sendMessage(chatId, "এখনো কোনো ইউজার নেই।");
    return;
  }

  const lines = keys.slice(0, 40).map((k, i) => {
    const u = usersObj[k] || {};
    const flag = u.banned ? " [BANNED]" : "";
    return `${i + 1}. ${u.username || "No Username"} (\`${u.telegramid || k}\`)${flag}`;
  });

  await bot.sendMessage(chatId, `📋 *Users List (${keys.length})*\n\n` + lines.join("\n"), {
    parse_mode: "Markdown"
  });
}

bot.onText(/^\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const uid = String(msg.from.id);

  await saveUserToFirebase(msg).catch(() => {});
  if (!isAdmin(msg) && (await isUserBanned(uid))) {
    await bot.sendMessage(chatId, "🚫 আপনি এই বট থেকে ব্যান হয়েছেন।");
    return;
  }

  adminActions.delete(uid);
  sessions.set(uid, { step: "content" });

  await bot.sendMessage(chatId, "স্বাগতম! পোস্ট তৈরি করার জন্য *Text, Photo অথবা Video* পাঠান:", {
    parse_mode: "Markdown",
    ...getKeyboard(msg)
  });
});

bot.onText(/^\/id/, async (msg) => {
  await sendUserIdCard(msg.chat.id, msg.from);
});

bot.onText(/^\/admin/, async (msg) => {
  if (!isAdmin(msg)) return;
  await bot.sendMessage(msg.chat.id, "🎛 Admin Keyboard সক্রিয় করা হয়েছে।", adminKeyboard());
  await sendAdminDashboard(msg.chat.id);
});

bot.onText(/^\/cancel/, async (msg) => {
  const uid = String(msg.from.id);
  adminActions.delete(uid);
  sessions.delete(uid);
  await bot.sendMessage(msg.chat.id, "❌ বর্তমান অ্যাকশন বাতিল করা হয়েছে।", getKeyboard(msg));
});

bot.on("callback_query", async (query) => {
  const msg = query.message;
  const chatId = msg.chat.id;
  const from = query.from;

  if (!isAdmin(from)) {
    await bot.answerCallbackQuery(query.id, { text: "Admin only", show_alert: true });
    return;
  }

  if (query.data === "adm_users") {
    await sendUsersList(chatId);
  } else if (query.data === "adm_stats") {
    await sendAdminDashboard(chatId);
  } else if (query.data === "adm_toggle_maint") {
    const current = await getMaintenanceMode();
    await setMaintenanceMode(!current);
    await sendAdminDashboard(chatId);
  } else if (query.data === "adm_reset_stats") {
    await resetPostsCount();
    await sendAdminDashboard(chatId);
  }

  await bot.answerCallbackQuery(query.id);
});

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const uid = String(msg.from.id);
  const text = (msg.text || "").trim();

  if (text.startsWith("/")) return;

  await saveUserToFirebase(msg).catch(() => {});

  const admin = isAdmin(msg);
  if (!admin) {
    if (await isUserBanned(uid)) {
      await bot.sendMessage(chatId, "🚫 আপনি এই বট থেকে ব্যান হয়েছেন।");
      return;
    }
    if (await getMaintenanceMode()) {
      await bot.sendMessage(chatId, "🛠 বট বর্তমানে মেইনটেন্যান্সে আছে। পরে চেষ্টা করুন।");
      return;
    }
  }

  if (text === "🆔 My ID") {
    await sendUserIdCard(chatId, msg.from);
    return;
  }

  if (admin) {
    if (text === "🔙 User Menu") {
      adminActions.delete(uid);
      await bot.sendMessage(chatId, "User Keyboard চালু হয়েছে।", userKeyboard());
      return;
    }
    if (text === "📊 Stats") return sendAdminDashboard(chatId);
    if (text === "👥 Users List") return sendUsersList(chatId);
    if (text === "📢 Broadcast") {
      adminActions.set(uid, { mode: "broadcast" });
      await bot.sendMessage(chatId, "📢 ব্রডকাস্ট মেসেজ লিখুন (বাতিল করতে `/cancel`):", { parse_mode: "Markdown" });
      return;
    }
    if (text === "✉️ DM User") {
      adminActions.set(uid, { mode: "dm_uid" });
      await bot.sendMessage(chatId, "যে ইউজারকে মেসেজ পাঠাবেন তার *Telegram ID* দিন:", { parse_mode: "Markdown" });
      return;
    }
    if (text === "🚫 Ban User") {
      adminActions.set(uid, { mode: "ban_uid" });
      await bot.sendMessage(chatId, "যে ইউজারকে ব্যান করবেন তার *Telegram ID* দিন:", { parse_mode: "Markdown" });
      return;
    }
    if (text === "✅ Unban User") {
      adminActions.set(uid, { mode: "unban_uid" });
      await bot.sendMessage(chatId, "যে ইউজারকে আনব্যান করবেন তার *Telegram ID* দিন:", { parse_mode: "Markdown" });
      return;
    }
    if (text === "🛠 Maintenance") {
      const current = await getMaintenanceMode();
      await setMaintenanceMode(!current);
      await bot.sendMessage(chatId, `🛠 Maintenance এখন: *${!current ? "ON" : "OFF"}*`, {
        parse_mode: "Markdown",
        ...adminKeyboard()
      });
      return;
    }

    const act = adminActions.get(uid);
    if (act) {
      if (act.mode === "broadcast") {
        adminActions.delete(uid);
        const usersObj = await getUsersFromFirebase().catch(() => ({}));
        const ids = Object.keys(usersObj);
        let sent = 0, failed = 0;
        for (const tid of ids) {
          try {
            await bot.sendMessage(tid, `📢 *Announcement*\n\n${text}`, { parse_mode: "Markdown" });
            sent++;
          } catch (_) {
            failed++;
          }
        }
        await bot.sendMessage(chatId, `✅ Broadcast শেষ!\n📤 Sent: *${sent}*\n⚠️ Failed: *${failed}*`, {
          parse_mode: "Markdown",
          ...adminKeyboard()
        });
        return;
      }

      if (act.mode === "dm_uid") {
        adminActions.set(uid, { mode: "dm_msg", targetUid: text });
        await bot.sendMessage(chatId, `এখন \`${text}\` আইডির জন্য মেসেজ লিখুন:`, { parse_mode: "Markdown" });
        return;
      }

      if (act.mode === "dm_msg") {
        const targetUid = act.targetUid;
        adminActions.delete(uid);
        try {
          await bot.sendMessage(targetUid, `📩 *Message from Admin*\n\n${text}`, { parse_mode: "Markdown" });
          await bot.sendMessage(chatId, `✅ মেসেজ পাঠানো হয়েছে \`${targetUid}\`-এ।`, {
            parse_mode: "Markdown",
            ...adminKeyboard()
          });
        } catch (_) {
          await bot.sendMessage(chatId, `❌ \`${targetUid}\`-এ মেসেজ পাঠানো যায়নি।`, {
            parse_mode: "Markdown",
            ...adminKeyboard()
          });
        }
        return;
      }

      if (act.mode === "ban_uid") {
        adminActions.delete(uid);
        await setUserBanned(text, true);
        await bot.sendMessage(chatId, `🚫 User \`${text}\` ব্যান করা হয়েছে।`, {
          parse_mode: "Markdown",
          ...adminKeyboard()
        });
        return;
      }

      if (act.mode === "unban_uid") {
        adminActions.delete(uid);
        await setUserBanned(text, false);
        await bot.sendMessage(chatId, `✅ User \`${text}\` আনব্যান করা হয়েছে।`, {
          parse_mode: "Markdown",
          ...adminKeyboard()
        });
        return;
      }
    }
  }

  if (text === "✍️ Create Post" || text === "🔄 Reset") {
    sessions.set(uid, { step: "content" });
    await bot.sendMessage(chatId, "নতুন পোস্ট শুরু হয়েছে। Text, Photo বা Video পাঠান:", getKeyboard(msg));
    return;
  }

  if (text === "ℹ️ Help") {
    await bot.sendMessage(
      chatId,
      "1️⃣ Text/Photo/Video দিন\n2️⃣ ১ম বাটনের নাম ও লিংক দিন\n3️⃣ ২য় বাটনের নাম ও লিংক দিন (অথবা `skip`)\n4️⃣ প্রিভিউ চ্যানেলে Forward করুন\n\nনিজের ID দেখতে `/id` বা **🆔 My ID** চাপুন।",
      { parse_mode: "Markdown", ...getKeyboard(msg) }
    );
    return;
  }

  const session = sessions.get(uid);
  if (!session) return;

  if (session.step === "content") {
    if (msg.photo && msg.photo.length > 0) {
      const best = msg.photo[msg.photo.length - 1];
      session.mediaType = "photo";
      session.mediaId = best.file_id;
      session.caption = msg.caption || "";
    } else if (msg.video) {
      session.mediaType = "video";
      session.mediaId = msg.video.file_id;
      session.caption = msg.caption || "";
    } else {
      session.mediaType = "text";
      session.text = text;
    }
    session.step = "btn1_name";
    await bot.sendMessage(chatId, "১ম বাটনের নাম (Text) দিন:");
    return;
  }

  if (session.step === "btn1_name") {
    session.btn1Name = text;
    session.step = "btn1_url";
    await bot.sendMessage(chatId, "১ম বাটনের URL বা লিংক দিন:");
    return;
  }

  if (session.step === "btn1_url") {
    session.btn1Url = text;
    session.step = "btn2_name";
    await bot.sendMessage(chatId, "২য় বাটনের নাম দিন (না দিতে চাইলে `skip` লিখুন):", { parse_mode: "Markdown" });
    return;
  }

  if (session.step === "btn2_name") {
    if (text.toLowerCase() === "skip") {
      session.btn2Name = "";
      session.btn2Url = "";
      await sendPreviewPost(chatId, session, msg);
      sessions.delete(uid);
      return;
    }
    session.btn2Name = text;
    session.step = "btn2_url";
    await bot.sendMessage(chatId, "২য় বাটনের URL বা লিংক দিন:");
    return;
  }

  if (session.step === "btn2_url") {
    session.btn2Url = text;
    await sendPreviewPost(chatId, session, msg);
    sessions.delete(uid);
  }
});

bot.on("polling_error", (err) => {
  console.error("Polling error:", err.message);
});
