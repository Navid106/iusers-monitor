const BASE = "http://iusers.iut-dhaka.edu";
let isChecking = false;

async function ensureAlarm(minutes = 60) {
  const existing = await chrome.alarms.get("checkUsage");
  if (!existing || existing.periodInMinutes !== minutes) {
    chrome.alarms.create("checkUsage", { periodInMinutes: minutes });
  }
}

async function migrateV1IfNeeded() {
  const d = await chrome.storage.local.get(null);
  if (Array.isArray(d.accounts)) return d;

  const accounts = [];
  if (d.username || d.lastUsageText) {
    const uname = d.username || "Active ID";
    accounts.push({
      label: uname,
      username: uname,
      password: d.password || "",
      lastUsageText: d.lastUsageText || "",
      totalHours: typeof d.totalHours === "number" ? d.totalHours : null,
      freeLimit: Number(d.freeLimit) || 200,
      bill: d.bill || "0 Taka",
      extraUse: d.extraUse || "0 secs",
      lastChecked: d.lastChecked || "",
      lastCheckedTs: d.lastCheckedTs || 0,
      status: d.status || "OK",
      lastAlertedCycle: d.lastAlertedCycle || "",
      lastExceededCycle: ""
    });
  }

  const activeUsername = accounts[0]?.username || "";
  await chrome.storage.local.set({ accounts, activeUsername, globalStatus: "" });
  await chrome.storage.local.remove([
    "username", "password", "lastUsageText", "totalHours",
    "freeLimit", "bill", "extraUse", "lastChecked", "status", "lastAlertedCycle"
  ]);
  return await chrome.storage.local.get(null);
}

async function clearPortalCookies() {
  try {
    const cookies = await chrome.cookies.getAll({ url: BASE });
    await Promise.all(
      cookies.map((c) => {
        const proto = c.secure ? "https://" : "http://";
        const host = c.domain.startsWith(".") ? c.domain.slice(1) : c.domain;
        return chrome.cookies.remove({
          url: `${proto}${host}${c.path}`,
          name: c.name,
          storeId: c.storeId
        });
      })
    );
  } catch {
    // Ignore cookie cleanup errors
  }
}

async function syncFromOpenPortalTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: `${BASE}/*` });
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        await chrome.tabs.sendMessage(tab.id, { action: "forceSyncDashboard" });
      } catch {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ["content.js"]
          });
        } catch {
          // Ignore tabs that cannot be scripted
        }
      }
    }
  } catch {
    // Ignore tab query errors
  }
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm(60);
  migrateV1IfNeeded().then(() => {
    syncFromOpenPortalTabs();
    checkAllAccounts({ allowRetry: true });
  });
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm(60);
  migrateV1IfNeeded().then(() => {
    syncFromOpenPortalTabs();
    checkAllAccounts({ allowRetry: true });
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "checkUsage") checkAllAccounts();
  if (alarm.name === "retryCheck") checkAllAccounts({ allowRetry: false });
});

chrome.runtime.onMessage.addListener((msg, _, sendResponse) => {
  if (msg.action === "checkNow") {
    checkAllAccounts().then(sendResponse);
    return true;
  }
  if (msg.action === "syncOpenTabs") {
    syncFromOpenPortalTabs().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.action === "testSound") {
    playAlarmSound().then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.action === "testDiscord") {
    sendDiscordMessage(
      msg.url,
      "⚠️ **Campus Wi-Fi Limit Alert**\nTest alert from **IUSERS MONITOR V1.0**. Your Discord notifications are working!"
    ).then(sendResponse);
    return true;
  }
  if (msg.action === "autoSaveLogin") {
    handleAutoSaveLogin(msg.username, msg.password);
    return false;
  }
  if (msg.action === "liveDashboardSync" && msg.payload) {
    handleLiveDashboardSync(msg.payload).then((res) => sendResponse?.(res));
    return true;
  }
  if (msg.action === "saveAccount") {
    handleSaveAccount(msg.account).then(sendResponse);
    return true;
  }
  if (msg.action === "removeAccount") {
    handleRemoveAccount(msg.username).then(sendResponse);
    return true;
  }
  if (msg.action === "setActiveAccount") {
    handleSetActiveAccount(msg.username).then(sendResponse);
    return true;
  }
  if (msg.action === "clearData") {
    chrome.storage.local.clear(() => {
      chrome.action.setBadgeText({ text: "" });
      sendResponse({ ok: true });
    });
    return true;
  }
});

async function handleAutoSaveLogin(username, password) {
  const d = await migrateV1IfNeeded();
  if (d.autoSave === false || !username || !password) return;

  const accounts = Array.isArray(d.accounts) ? [...d.accounts] : [];
  const idx = accounts.findIndex((a) => a.username.toLowerCase() === username.toLowerCase());

  if (idx >= 0) {
    accounts[idx] = { ...accounts[idx], username, password };
  } else {
    accounts.push({
      label: username,
      username,
      password,
      lastUsageText: "",
      totalHours: null,
      freeLimit: 200,
      bill: "0 Taka",
      extraUse: "0 secs",
      lastChecked: "",
      lastCheckedTs: 0,
      status: "OK",
      lastAlertedCycle: "",
      lastExceededCycle: ""
    });
  }

  const activeUsername = d.activeUsername || username;
  await chrome.storage.local.set({ accounts, activeUsername });
  setTimeout(() => checkAllAccounts(), 1500);
}

async function handleSaveAccount(acc) {
  const username = (acc?.username || "").trim();
  const password = acc?.password || "";
  const label = (acc?.label || "").trim() || username;
  if (!username || !password) {
    return { ok: false, error: "Enter both username and password." };
  }

  const d = await migrateV1IfNeeded();
  const accounts = Array.isArray(d.accounts) ? [...d.accounts] : [];
  const idx = accounts.findIndex((a) => a.username.toLowerCase() === username.toLowerCase());

  if (idx >= 0) {
    accounts[idx] = { ...accounts[idx], label, username, password, status: "OK" };
  } else {
    accounts.push({
      label,
      username,
      password,
      lastUsageText: "",
      totalHours: null,
      freeLimit: 200,
      bill: "0 Taka",
      extraUse: "0 secs",
      lastChecked: "",
      lastCheckedTs: 0,
      status: "OK",
      lastAlertedCycle: "",
      lastExceededCycle: ""
    });
  }

  const activeUsername = d.activeUsername || username;
  await chrome.storage.local.set({ accounts, activeUsername });
  return await checkAllAccounts();
}

async function handleRemoveAccount(username) {
  const d = await migrateV1IfNeeded();
  const accounts = (d.accounts || []).filter((a) => a.username.toLowerCase() !== (username || "").toLowerCase());
  let activeUsername = d.activeUsername || "";
  if (!accounts.some((a) => a.username.toLowerCase() === activeUsername.toLowerCase())) {
    activeUsername = accounts[0]?.username || "";
  }
  await chrome.storage.local.set({ accounts, activeUsername });
  await updateBadgeAndAlerts();
  return { ok: true };
}

async function handleSetActiveAccount(username) {
  const d = await migrateV1IfNeeded();
  const accounts = d.accounts || [];
  const target = accounts.find((a) => a.username.toLowerCase() === (username || "").toLowerCase());
  if (!target) return { ok: false, error: "Account not found." };

  await chrome.storage.local.set({ activeUsername: target.username });
  await updateBadgeAndAlerts();
  return { ok: true };
}

async function handleLiveDashboardSync(parsed) {
  if (isChecking) return { ok: false, skipped: true };
  const d = await migrateV1IfNeeded();
  const accounts = Array.isArray(d.accounts) ? [...d.accounts] : [];
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const uname = (parsed.username || "").trim();

  let idx = uname
    ? accounts.findIndex((a) => a.username.toLowerCase() === uname.toLowerCase())
    : (accounts.length === 1 ? 0 : -1);

  if (idx >= 0) {
    accounts[idx] = {
      ...accounts[idx],
      lastUsageText: parsed.text,
      totalHours: parsed.totalHours,
      freeLimit: parsed.freeLimit,
      bill: parsed.bill,
      extraUse: parsed.extraUse,
      lastChecked: now,
      lastCheckedTs: Date.now(),
      status: "OK"
    };
  } else if (accounts.length === 0) {
    const newUname = uname || "Active ID";
    accounts.push({
      label: newUname,
      username: newUname,
      password: "",
      lastUsageText: parsed.text,
      totalHours: parsed.totalHours,
      freeLimit: parsed.freeLimit,
      bill: parsed.bill,
      extraUse: parsed.extraUse,
      lastChecked: now,
      lastCheckedTs: Date.now(),
      status: "OK",
      lastAlertedCycle: "",
      lastExceededCycle: ""
    });
    idx = 0;
  } else {
    return { ok: true, ignored: true };
  }

  const activeUsername = d.activeUsername || accounts[idx].username;
  await chrome.storage.local.set({ accounts, activeUsername, globalStatus: "", lastCheckedTs: Date.now() });
  await updateBadgeAndAlerts();
  return { ok: true };
}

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

async function sendDiscordMessage(url, content) {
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
      body: JSON.stringify({ username: "IUSERS MONITOR", content }),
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

function getTodayDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
    extraUse: parseField(html, "Extra Use:") || "0 secs",
    username: parseField(html, "Username:") || null
  };
}

function findBestBackupRoommate(accounts, activeUsername) {
  const candidates = accounts
    .filter((a) => a.username.toLowerCase() !== (activeUsername || "").toLowerCase())
    .filter((a) => typeof a.totalHours === "number")
    .map((a) => ({ ...a, rem: Math.max(0, (Number(a.freeLimit) || 200) - a.totalHours) }))
    .filter((a) => a.rem > 1)
    .sort((a, b) => b.rem - a.rem);
  return candidates[0] || null;
}

async function maybeSendDailyDigest() {
  const settings = await chrome.storage.local.get(null);
  if (settings.dailyDigest !== true || !settings.discordUrl) return;
  const today = getTodayDateStr();
  if (settings.lastDigestDate === today) return;

  const accounts = Array.isArray(settings.accounts) ? settings.accounts : [];
  const activeUsername = settings.activeUsername || "";
  const valid = accounts.filter((a) => typeof a.totalHours === "number");
  if (!valid.length) return;

  let totalRem = 0;
  const lines = valid.map((a) => {
    const limit = Number(a.freeLimit) || 200;
    const rem = Math.max(0, limit - a.totalHours);
    totalRem += rem;
    const tag = a.username.toLowerCase() === activeUsername.toLowerCase() ? " *(Tracking)*" : "";
    return `• **${a.label || a.username}**${tag}: ${a.totalHours.toFixed(1)}/${limit}h (${rem.toFixed(1)}h left | Bill: ${a.bill || "0 Taka"})`;
  });

  const summary =
    `📊 **Daily IUSERS Summary (${today})**\n` +
    lines.join("\n") +
    (valid.length > 1 ? `\n**Total Room Left:** ${totalRem.toFixed(1)} hrs` : "");

  const res = await sendDiscordMessage(settings.discordUrl, summary);
  if (res.ok) {
    await chrome.storage.local.set({ lastDigestDate: today });
  }
}

async function updateBadgeAndAlerts() {
  const settings = await chrome.storage.local.get(null);
  const accounts = Array.isArray(settings.accounts) ? settings.accounts : [];
  const activeUsername = settings.activeUsername || "";
  const active = accounts.find((a) => a.username.toLowerCase() === activeUsername.toLowerCase()) || accounts[0];
  if (!active || typeof active.totalHours !== "number") {
    chrome.action.setBadgeText({ text: "" });
    return;
  }

  const threshold = Number(settings.threshold) || 185;
  const limit = Number(active.freeLimit) || 200;
  ensureAlarm(active.totalHours >= threshold - 5 ? 15 : 60);

  chrome.action.setBadgeText({ text: `${Math.floor(active.totalHours)}h` });
  chrome.action.setBadgeBackgroundColor({
    color: active.totalHours >= threshold ? "#ef4444" : active.totalHours >= threshold - 25 ? "#f97316" : "#10b981"
  });

  const cycle = getCycleId();
  const backup = findBestBackupRoommate(accounts, active.username);
  const switchHint = backup
    ? ` Switch router to ${backup.label} (${backup.rem.toFixed(1)}h left).`
    : "";

  let alertPatch = null;

  // Tier 2: 100% Free Limit Exceeded (Billing Started)
  if (active.totalHours >= limit && active.lastExceededCycle !== cycle) {
    const plainMsg = `BILLING ACTIVE: ${active.label} exceeded ${limit} hrs (${active.lastUsageText}, Est. Bill: ${active.bill}).${switchHint}`;
    const discordMsg = `🚨 **Campus Wi-Fi Limit Exceeded (Billing Active!)**\n**${active.label}** hit **${active.lastUsageText}** (Est. Bill: ${active.bill}).${switchHint}`;

    if (settings.notifyPopup !== false) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: chrome.runtime.getURL("icon.png"),
        title: "IUSERS MONITOR — 100% Limit Exceeded!",
        message: plainMsg
      });
    }
    if (settings.notifySound === true) playAlarmSound();
    if (settings.discordUrl) sendDiscordMessage(settings.discordUrl, discordMsg);

    alertPatch = { lastAlertedCycle: cycle, lastExceededCycle: cycle };
  }
  // Tier 1: Custom Warning Threshold (e.g., 185 hrs)
  else if (active.totalHours >= threshold && active.lastAlertedCycle !== cycle) {
    const plainMsg = `${active.label} used ${active.lastUsageText} (Alert at ${threshold} hrs).${switchHint}`;
    const discordMsg = `⚠️ **Campus Wi-Fi Limit Alert**\n**${active.label}** used **${active.lastUsageText}** out of ${limit} hrs (Alert at ${threshold} hrs).${switchHint}`;

    if (settings.notifyPopup !== false) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: chrome.runtime.getURL("icon.png"),
        title: "IUSERS MONITOR — Limit Warning",
        message: plainMsg
      });
    }
    if (settings.notifySound === true) playAlarmSound();
    if (settings.discordUrl) sendDiscordMessage(settings.discordUrl, discordMsg);

    alertPatch = { lastAlertedCycle: cycle };
  }

  // Re-read storage before patching alert flags so concurrent edits aren't lost
  if (alertPatch) {
    const latest = await chrome.storage.local.get("accounts");
    if (Array.isArray(latest.accounts) && latest.accounts.length > 0) {
      const patched = latest.accounts.map((a) =>
        a.username.toLowerCase() === active.username.toLowerCase()
          ? { ...a, ...alertPatch }
          : a
      );
      await chrome.storage.local.set({ accounts: patched });
    }
  }

  await maybeSendDailyDigest();
}

async function fetchSingleAccount(acc, useFreshSession) {
  if (!useFreshSession || !acc.password) {
    const dashRes = await fetch(`${BASE}/dashboard`, { credentials: "include", signal: AbortSignal.timeout(8000) });
    const parsed = parseDashboard(await dashRes.text());
    if (parsed && (!parsed.username || parsed.username.toLowerCase() === acc.username.toLowerCase())) {
      return { ok: true, parsed };
    }
  }

  if (!acc.password) {
    return { ok: false, error: "Password not saved — open portal or add password." };
  }

  await clearPortalCookies();
  const loginRes = await fetch(`${BASE}/login`, { credentials: "include", signal: AbortSignal.timeout(8000) });
  const token = (await loginRes.text()).match(/name=["']_token["'][^>]*value=["']([^"']+)["']/i)?.[1];
  if (!token) return { ok: false, error: "CSRF token missing." };

  const body = new URLSearchParams({ _token: token, username: acc.username, password: acc.password });
  const postRes = await fetch(`${BASE}/login`, {
    method: "POST",
    credentials: "include",
    body,
    signal: AbortSignal.timeout(8000)
  });
  let parsed = parseDashboard(await postRes.text());

  if (!parsed) {
    const retryDash = await fetch(`${BASE}/dashboard`, { credentials: "include", signal: AbortSignal.timeout(8000) });
    parsed = parseDashboard(await retryDash.text());
  }

  if (!parsed) return { ok: false, error: "Login failed. Check credentials." };
  return { ok: true, parsed };
}

async function checkAllAccounts({ allowRetry = false } = {}) {
  if (isChecking) return { ok: false, error: "Already checking..." };
  isChecking = true;

  try {
    const d = await migrateV1IfNeeded();
    const initialAccounts = Array.isArray(d.accounts) ? [...d.accounts] : [];
    const initialActive = d.activeUsername || initialAccounts[0]?.username || "";
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    if (initialAccounts.length === 0) {
      const dashRes = await fetch(`${BASE}/dashboard`, { credentials: "include", signal: AbortSignal.timeout(8000) });
      const parsed = parseDashboard(await dashRes.text());
      if (!parsed) {
        return { ok: false, error: "Open portal dashboard or add an account in Settings." };
      }

      const uname = parsed.username || "Active ID";
      const latest = await chrome.storage.local.get(null);
      const latestAccounts = Array.isArray(latest.accounts) ? latest.accounts : [];

      if (latestAccounts.length > 0) {
        const merged = latestAccounts.map((a) =>
          a.username.toLowerCase() === uname.toLowerCase()
            ? {
                ...a,
                lastUsageText: parsed.text,
                totalHours: parsed.totalHours,
                freeLimit: parsed.freeLimit,
                bill: parsed.bill,
                extraUse: parsed.extraUse,
                lastChecked: now,
                lastCheckedTs: Date.now(),
                status: "OK"
              }
            : a
        );
        await chrome.storage.local.set({ accounts: merged, globalStatus: "", lastCheckedTs: Date.now() });
      } else {
        const freshAccounts = [{
          label: uname,
          username: uname,
          password: "",
          lastUsageText: parsed.text,
          totalHours: parsed.totalHours,
          freeLimit: parsed.freeLimit,
          bill: parsed.bill,
          extraUse: parsed.extraUse,
          lastChecked: now,
          lastCheckedTs: Date.now(),
          status: "OK",
          lastAlertedCycle: "",
          lastExceededCycle: ""
        }];
        await chrome.storage.local.set({
          accounts: freshAccounts,
          activeUsername: uname,
          globalStatus: "",
          lastCheckedTs: Date.now()
        });
      }

      await updateBadgeAndAlerts();
      return { ok: true };
    }

    const ordered = [
      ...initialAccounts.filter((a) => !a.password),
      ...initialAccounts.filter((a) => a.password && a.username.toLowerCase() !== initialActive.toLowerCase()),
      ...initialAccounts.filter((a) => a.password && a.username.toLowerCase() === initialActive.toLowerCase())
    ];
    const useFreshSession = initialAccounts.length > 1;
    const usageUpdates = new Map();
    let anySuccess = false;

    for (const acc of ordered) {
      const res = await fetchSingleAccount(acc, useFreshSession);
      if (res.ok) {
        anySuccess = true;
        usageUpdates.set(acc.username.toLowerCase(), {
          lastUsageText: res.parsed.text,
          totalHours: res.parsed.totalHours,
          freeLimit: res.parsed.freeLimit,
          bill: res.parsed.bill,
          extraUse: res.parsed.extraUse,
          lastChecked: now,
          lastCheckedTs: Date.now(),
          status: "OK"
        });
      } else {
        usageUpdates.set(acc.username.toLowerCase(), {
          status: res.error
        });
      }
    }

    // Re-read latest storage after network calls and merge only usage fields
    const latest = await chrome.storage.local.get(null);
    const latestAccounts = Array.isArray(latest.accounts) ? latest.accounts : [];
    if (latestAccounts.length === 0) {
      return { ok: true };
    }

    const mergedAccounts = latestAccounts.map((acc) => {
      const patch = usageUpdates.get(acc.username.toLowerCase());
      return patch ? { ...acc, ...patch } : acc;
    });

    await chrome.storage.local.set({
      accounts: mergedAccounts,
      globalStatus: "",
      lastCheckedTs: Date.now()
    });
    await updateBadgeAndAlerts();

    const latestActive = latest.activeUsername || mergedAccounts[0]?.username || "";
    const activeAcc = mergedAccounts.find((a) => a.username.toLowerCase() === latestActive.toLowerCase());
    if (!anySuccess) {
      return { ok: false, error: activeAcc?.status || "Login failed. Check credentials." };
    }
    return { ok: true };
  } catch {
    if (allowRetry) chrome.alarms.create("retryCheck", { delayInMinutes: 0.5 });
    await chrome.storage.local.set({ globalStatus: "Unreachable (not on campus Wi-Fi)" });
    return { ok: false, error: "Unreachable (not on campus Wi-Fi)" };
  } finally {
    isChecking = false;
  }
}