const $ = (id) => document.getElementById(id);

function daysUntilReset() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let reset = new Date(now.getFullYear(), now.getMonth(), 25);
  if (today >= reset) reset = new Date(now.getFullYear(), now.getMonth() + 1, 25);
  return Math.max(1, Math.ceil((reset - today) / 86400000));
}

function formatRouterUrl(raw) {
  const val = (raw || "").trim();
  if (!val || /^javascript:/i.test(val)) return "";
  return /^https?:\/\//i.test(val) ? val : `http://${val}`;
}

function updateRouterLink(raw) {
  const link = $("openRouterLink");
  const url = formatRouterUrl(raw);
  if (url) {
    link.href = url;
    link.classList.remove("hidden");
  } else {
    link.href = "#";
    link.classList.add("hidden");
  }
}

function showView(view) {
  $("view-dash").classList.toggle("hidden", view !== "dash");
  $("view-settings").classList.toggle("hidden", view !== "settings");
}

function renderDashboard(d) {
  const limit = Number(d.freeLimit) || 200;
  const threshold = Number(d.threshold) || 185;
  const hrs = Number(d.totalHours) || 0;
  const pct = Math.min(100, (hrs / limit) * 100);
  const rem = Math.max(0, limit - hrs);
  const days = daysUntilReset();

  $("hrsBig").textContent = d.lastUsageText ? hrs.toFixed(1) : "--";
  $("limitTxt").textContent = `/ ${limit} hrs`;
  $("exactUse").textContent = d.lastUsageText || "Waiting for first check...";
  $("billVal").textContent = d.bill || "0 Taka";
  $("resetVal").textContent = `${days}d`;
  $("paceVal").textContent = d.lastUsageText ? `${(rem / days).toFixed(1)}h/d` : "--";
  $("checkedTxt").textContent = d.lastChecked ? `Checked ${d.lastChecked}` : "Not checked yet";
  updateRouterLink(d.routerIp);

  const level = hrs >= threshold ? "danger" : hrs >= threshold - 25 ? "warn" : "";
  $("barFill").style.width = `${pct}%`;
  $("barFill").className = `bar-fill ${level}`;
  $("remPill").textContent = rem > 0 ? `${rem.toFixed(1)}h left` : "Limit exceeded";
  $("remPill").className = `pill ${level}`;

  const alertBox = $("dashAlert");
  if (d.status && d.status !== "OK" && d.status !== "Synced from open dashboard") {
    alertBox.textContent = d.status;
    alertBox.classList.remove("hidden");
  } else if (hrs >= threshold) {
    alertBox.textContent = `Heads up: You passed your ${threshold} hr alert limit!`;
    alertBox.classList.remove("hidden");
  } else {
    alertBox.classList.add("hidden");
  }
}

function syncFieldsFromState(d) {
  $("username").value = d.username || "";
  $("password").value = d.password || "";
  $("threshold").value = d.threshold || 185;
  $("discordUrl").value = d.discordUrl || "";
  $("routerIp").value = d.routerIp || "";
  $("notifyPopup").checked = d.notifyPopup !== false;
  $("notifySound").checked = d.notifySound === true;
  $("autoSave").checked = d.autoSave !== false;
  updateRouterLink(d.routerIp);
}

function loadState(allowSilentRefresh = false, forceView = null) {
  chrome.storage.local.get(null, (d) => {
    syncFieldsFromState(d);

    const hasUsageData = Boolean(d.lastUsageText) || typeof d.totalHours === "number";
    const hasCreds = Boolean(d.username && d.password);

    if (forceView) {
      renderDashboard(d);
      showView(forceView);
    } else if (hasUsageData || hasCreds) {
      renderDashboard(d);
      showView("dash");
      if (allowSilentRefresh && (!d.lastCheckedTs || Date.now() - d.lastCheckedTs > 300000)) {
        $("checkedTxt").textContent = "Updating...";
        chrome.runtime.sendMessage({ action: "checkNow" }, () => {
          void chrome.runtime.lastError;
          loadState(false);
        });
      }
    } else {
      showView("settings");
    }
  });
}

$("settingsBtn").addEventListener("click", () => {
  const inSettings = !$("view-settings").classList.contains("hidden");
  loadState(false, inSettings ? "dash" : "settings");
});

$("togglePass").addEventListener("click", () => {
  const p = $("password");
  p.type = p.type === "password" ? "text" : "password";
});

$("refreshBtn").addEventListener("click", () => {
  $("checkedTxt").textContent = "Refreshing...";
  chrome.runtime.sendMessage({ action: "checkNow" }, () => {
    void chrome.runtime.lastError;
    loadState(false);
  });
});

$("testSoundBtn").addEventListener("click", () => {
  $("settingsMsg").textContent = "Playing 3.5s alarm...";
  chrome.runtime.sendMessage({ action: "testSound" }, () => {
    void chrome.runtime.lastError;
    setTimeout(() => { $("settingsMsg").textContent = ""; }, 3600);
  });
});

$("testDiscordBtn").addEventListener("click", () => {
  $("settingsMsg").textContent = "Sending Discord alert...";
  chrome.runtime.sendMessage({ action: "testDiscord", url: $("discordUrl").value }, (res) => {
    void chrome.runtime.lastError;
    $("settingsMsg").textContent = res?.ok ? "Sent! Check Discord." : (res?.error || "Failed.");
  });
});

$("saveBtn").addEventListener("click", async () => {
  const username = $("username").value.trim();
  const password = $("password").value;
  if (!username || !password) {
    $("settingsMsg").textContent = "Enter both username and password.";
    return;
  }

  const prev = await chrome.storage.local.get(["threshold", "username"]);
  const newThreshold = Number($("threshold").value) || 185;
  const resetCycle = prev.threshold !== newThreshold || prev.username !== username;
  const routerIp = $("routerIp").value.trim();

  $("settingsMsg").textContent = "Checking portal...";
  await chrome.storage.local.set({
    username,
    password,
    threshold: newThreshold,
    discordUrl: $("discordUrl").value.trim(),
    routerIp,
    notifyPopup: $("notifyPopup").checked,
    notifySound: $("notifySound").checked,
    autoSave: $("autoSave").checked,
    ...(resetCycle ? { lastAlertedCycle: "" } : {})
  });
  updateRouterLink(routerIp);

  chrome.runtime.sendMessage({ action: "checkNow" }, (res) => {
    void chrome.runtime.lastError;
    if (res?.ok) {
      $("settingsMsg").textContent = "";
      loadState(false, "dash");
    } else {
      $("settingsMsg").textContent = res?.error || "Check failed.";
    }
  });
});

$("clearBtn").addEventListener("click", () => {
  chrome.runtime.sendMessage({ action: "clearData" }, () => {
    void chrome.runtime.lastError;
    $("settingsMsg").textContent = "Saved data cleared.";
    loadState(false, "settings");
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  const keys = [
    "lastUsageText", "totalHours", "freeLimit", "bill",
    "extraUse", "lastChecked", "status", "username", "threshold", "routerIp"
  ];
  if (keys.some((k) => k in changes)) {
    const inSettings = !$("view-settings").classList.contains("hidden");
    loadState(false, inSettings ? "settings" : "dash");
  }
});

document.addEventListener("DOMContentLoaded", () => {
  chrome.runtime.sendMessage({ action: "syncOpenTabs" }, () => {
    void chrome.runtime.lastError;
  });
  loadState(true);
});