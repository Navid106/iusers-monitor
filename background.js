const BASE = "http://iusers.iut-dhaka.edu";

async function ensureAlarm(minutes = 60) {
  const existing = await chrome.alarms.get("checkUsage");
  if (!existing || existing.periodInMinutes !== minutes) {
    chrome.alarms.create("checkUsage", { periodInMinutes: minutes });
  }
}

chrome.runtime.onInstalled.addListener(() => ensureAlarm(60));

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm(60);
  checkUsage({ allowRetry: true });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "checkUsage") checkUsage();
  if (alarm.name === "retryCheck") checkUsage({ allowRetry: false });
});

chrome.runtime.onMessage.addListener((msg, _, sendResponse) => {
  if (msg.action === "checkNow") {
    checkUsage().then(sendResponse);
    return true;
  }
  if (msg.action === "testSound") {
    playAlarmSound().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.action === "testDiscord") {
    sendDiscordAlert(msg.url, "Test alert from **IUSERS MONITOR V1.0**. Your Discord notifications are working!")
      .then(sendResponse);
    return true;
  }
  if (msg.action === "autoSaveLogin") {
    chrome.storage.local.get(["autoSave"], async (d) => {
      if (d.autoSave === false) return;
      await chrome.storage.local.set({ username: msg.username, password: msg.password });
      setTimeout(() => checkUsage(), 1500);
    });
  }
  if (msg.action === "clearData") {
    chrome.storage.local.clear(() => {
      chrome.action.setBadgeText({ text: "" });
      sendResponse({ ok: true });
    });
    return true;
  }
});

async function playAlarmSound() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (!contexts.length) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play 3.5s campus Wi-Fi limit warning alarm"
    });
  }
  chrome.runtime.sendMessage({ action: "playAlarm" });
}

async function sendDiscordAlert(url, message) {
  const clean = (url || "").trim();
  if (!clean) return { ok: false, error: "Paste a Discord Webhook URL first." };

  const valid =
    clean.startsWith("https://discord.com/api/webhooks/") ||
    clean.startsWith("https://discordapp.com/api/webhooks/");
  if (!valid) return { ok: false, error: "Invalid Discord Webhook URL." };

  try {
    const res = await fetch(clean, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "IUSERS MONITOR",
        content: `⚠️ **Campus Wi-Fi Limit Alert**\n${message}`
      }),
      signal: AbortSignal.timeout(8000)
    });
    return res.ok ? { ok: true } : { ok: false, error: `Discord error (HTTP ${res.status})` };
  } catch {
    return { ok: false, error: "Failed to reach Discord. Check internet/URL." };
  }
}

function getCycleId() {
  const d = new Date();
  let y = d.getFullYear(), m = d.getMonth();
  if (d.getDate() < 25) {
    m -= 1;
    if (m < 0) { m = 11; y -= 1; }
  }
  return `${y}-${m + 1}-25`;
}

function parseField(html, label) {
  const re = new RegExp(label + "\\s*<\\/td>\\s*<td[^>]*>([\\s\\S]*?)<\\/td>", "i");
  const m = html.match(re);
  return m ? m[1].replace(/<[^>]+>/g, "").trim() : null;
}

function parseDashboard(html) {
  const usageText = parseField(html, "Total Use:");
  if (!usageText) return null;
  const hrs = parseInt(usageText.match(/(\d+)\s*hrs?/i)?.[1] || "0", 10);
  const mins = parseInt(usageText.match(/(\d+)\s*mins?/i)?.[1] || "0", 10);
  const secs = parseInt(usageText.match(/(\d+)\s*secs?/i)?.[1] || "0", 10);
  const limitRaw = parseField(html, "Free Limit:") || "200 hrs";
  const freeLimit = parseInt(limitRaw.match(/(\d+)/)?.[1] || "200", 10);

  return {
    text: usageText,
    totalHours: hrs + mins / 60 + secs / 3600,
    freeLimit,
    bill: parseField(html, "Estimated Bill:") || "0 Taka",
    extraUse: parseField(html, "Extra Use:") || "0 secs"
  };
}

async function checkUsage({ allowRetry = false } = {}) {
  const data = await chrome.storage.local.get([
    "username", "password", "threshold", "lastAlertedCycle",
    "notifyPopup", "notifySound", "discordUrl"
  ]);
  const threshold = Number(data.threshold) || 185;
  if (!data.username || !data.password) return { ok: false, error: "No credentials saved." };

  try {
    let res = await fetch(`${BASE}/dashboard`, { credentials: "include", signal: AbortSignal.timeout(8000) });
    let html = await res.text();
    let parsed = parseDashboard(html);

    if (!parsed) {
      let token = html.match(/name=["']_token["'][^>]*value=["']([^"']+)["']/i)?.[1];
      if (!token) {
        const loginRes = await fetch(`${BASE}/login`, { credentials: "include", signal: AbortSignal.timeout(8000) });
        token = (await loginRes.text()).match(/name=["']_token["'][^>]*value=["']([^"']+)["']/i)?.[1];
      }
      if (!token) throw new Error("CSRF token missing");

      const body = new URLSearchParams({ _token: token, username: data.username, password: data.password });
      res = await fetch(`${BASE}/login`, { method: "POST", credentials: "include", body, signal: AbortSignal.timeout(8000) });
      parsed = parseDashboard(await res.text());

      if (!parsed) {
        res = await fetch(`${BASE}/dashboard`, { credentials: "include", signal: AbortSignal.timeout(8000) });
        parsed = parseDashboard(await res.text());
      }
    }

    if (!parsed) {
      await chrome.storage.local.set({ status: "Login failed. Check credentials." });
      return { ok: false, error: "Login failed. Check credentials." };
    }

    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    await chrome.storage.local.set({
      lastUsageText: parsed.text,
      totalHours: parsed.totalHours,
      freeLimit: parsed.freeLimit,
      bill: parsed.bill,
      extraUse: parsed.extraUse,
      lastChecked: now,
      lastCheckedTs: Date.now(),
      status: "OK"
    });

    ensureAlarm(parsed.totalHours >= threshold - 5 ? 15 : 60);

    chrome.action.setBadgeText({ text: `${Math.floor(parsed.totalHours)}h` });
    chrome.action.setBadgeBackgroundColor({
      color: parsed.totalHours >= threshold ? "#ef4444" : parsed.totalHours >= threshold - 25 ? "#f97316" : "#10b981"
    });

    const cycle = getCycleId();
    if (parsed.totalHours >= threshold && data.lastAlertedCycle !== cycle) {
      const msg = `You've used **${parsed.text}** out of ${parsed.freeLimit} hrs (Alert set at ${threshold} hrs).`;
      if (data.notifyPopup !== false) {
        chrome.notifications.create({
          type: "basic",
          iconUrl: chrome.runtime.getURL("icon.png"),
          title: "IUSERS MONITOR — Limit Warning",
          message: `You've used ${parsed.text} (Alert set at ${threshold} hrs).`
        });
      }
      if (data.notifySound === true) playAlarmSound();
      if (data.discordUrl) sendDiscordAlert(data.discordUrl, msg);
      await chrome.storage.local.set({ lastAlertedCycle: cycle });
    }

    return { ok: true, ...parsed, lastChecked: now };
  } catch {
    if (allowRetry) chrome.alarms.create("retryCheck", { delayInMinutes: 0.5 });
    await chrome.storage.local.set({ status: "Unreachable (not on campus Wi-Fi)" });
    return { ok: false, error: "Unreachable (not on campus Wi-Fi)" };
  }
}