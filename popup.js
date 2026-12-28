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

function getLevel(hrs, threshold) {
  return hrs >= threshold ? "danger" : hrs >= threshold - 25 ? "warn" : "";
}

function renderRoommatesDash(accounts, activeUsername, threshold) {
  const section = $("roommatesSection");
  const list = $("roommatesList");
  list.innerHTML = "";

  if (!accounts || accounts.length <= 1) {
    section.classList.add("hidden");
    return;
  }

  section.classList.remove("hidden");
  let totalRem = 0;

  accounts.forEach((acc) => {
    const isActive = acc.username.toLowerCase() === (activeUsername || "").toLowerCase();
    const limit = Number(acc.freeLimit) || 200;
    const hasHrs = typeof acc.totalHours === "number";
    const rem = hasHrs ? Math.max(0, limit - acc.totalHours) : null;
    if (rem !== null) totalRem += rem;

    const row = document.createElement("div");
    row.className = "room-row";

    const name = document.createElement("span");
    name.className = "room-name";
    name.title = acc.username;
    name.textContent = acc.label || acc.username;

    const meta = document.createElement("div");
    meta.className = "room-meta";

    const pill = document.createElement("span");
    if (acc.status && acc.status !== "OK") {
      pill.className = "pill danger";
      pill.textContent = "Error";
      pill.title = acc.status;
    } else if (hasHrs) {
      pill.className = `pill ${getLevel(acc.totalHours, threshold)}`;
      pill.textContent = rem > 0 ? `${rem.toFixed(1)}h left` : "0h left";
    } else {
      pill.className = "pill";
      pill.textContent = "--";
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = isActive ? "mini-btn active-badge" : "mini-btn";
    btn.textContent = isActive ? "Tracking" : "Track";
    if (!isActive) {
      btn.addEventListener("click", () => {
        chrome.runtime.sendMessage({ action: "setActiveAccount", username: acc.username }, () => {
          void chrome.runtime.lastError;
          loadState(false, "dash", false);
        });
      });
    }

    meta.append(pill, btn);
    row.append(name, meta);
    list.appendChild(row);
  });

  $("roomTotalLeft").textContent = `${totalRem.toFixed(1)}h room left`;
}

function renderSavedAccountsSettings(accounts, activeUsername) {
  const list = $("savedAccountsList");
  list.innerHTML = "";

  if (!accounts || accounts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "acc-empty";
    empty.textContent = "No accounts saved yet.";
    list.appendChild(empty);
    return;
  }

  accounts.forEach((acc) => {
    const isActive = acc.username.toLowerCase() === (activeUsername || "").toLowerCase();
    const row = document.createElement("div");
    row.className = "room-row";

    const name = document.createElement("span");
    name.className = "room-name";
    name.title = acc.username;
    name.textContent = acc.label && acc.label !== acc.username
      ? `${acc.label} (${acc.username})`
      : acc.username;

    const meta = document.createElement("div");
    meta.className = "room-meta";

    const activeBtn = document.createElement("button");
    activeBtn.type = "button";
    activeBtn.className = isActive ? "mini-btn active-badge" : "mini-btn";
    activeBtn.textContent = isActive ? "Tracking" : "Track";
    if (!isActive) {
      activeBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage({ action: "setActiveAccount", username: acc.username }, () => {
          void chrome.runtime.lastError;
          loadState(false, "settings", false);
        });
      });
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-btn del";
    delBtn.title = "Remove account";
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ action: "removeAccount", username: acc.username }, () => {
        void chrome.runtime.lastError;
        $("settingsMsg").textContent = `Removed ${acc.label || acc.username}.`;
        loadState(false, "settings", false);
      });
    });

    meta.append(activeBtn, delBtn);
    row.append(name, meta);
    list.appendChild(row);
  });
}

function renderDashboard(d) {
  const accounts = Array.isArray(d.accounts) ? d.accounts : [];
  const active = accounts.find((a) => a.username.toLowerCase() === (d.activeUsername || "").toLowerCase()) || accounts[0];
  const threshold = Number(d.threshold) || 185;
  const days = daysUntilReset();

  if (!active) {
    $("activeName").textContent = "--";
    $("hrsBig").textContent = "--";
    $("exactUse").textContent = "Add an account in Settings.";
    $("roommatesSection").classList.add("hidden");
    return;
  }

  const limit = Number(active.freeLimit) || 200;
  const hrs = typeof active.totalHours === "number" ? active.totalHours : 0;
  const hasData = Boolean(active.lastUsageText);
  const pct = Math.min(100, (hrs / limit) * 100);
  const rem = Math.max(0, limit - hrs);
  const level = getLevel(hrs, threshold);

  $("activeName").textContent = active.label || active.username;
  $("hrsBig").textContent = hasData ? hrs.toFixed(1) : "--";
  $("limitTxt").textContent = `/ ${limit} hrs`;
  $("exactUse").textContent = active.lastUsageText || "Waiting for first check...";
  $("billVal").textContent = active.bill || "0 Taka";
  $("resetVal").textContent = `${days}d`;
  $("paceVal").textContent = hasData ? `${(rem / days).toFixed(1)}h/d` : "--";
  $("checkedTxt").textContent = active.lastChecked ? `Checked ${active.lastChecked}` : "Not checked yet";
  updateRouterLink(d.routerIp);

  $("barFill").style.width = `${pct}%`;
  $("barFill").className = `bar-fill ${level}`;
  $("remPill").textContent = !hasData ? "-- left" : (rem > 0 ? `${rem.toFixed(1)}h left` : "Limit exceeded");
  $("remPill").className = `pill ${level}`;

  const alertBox = $("dashAlert");
  if (d.globalStatus) {
    alertBox.textContent = d.globalStatus;
    alertBox.classList.remove("hidden");
  } else if (active.status && active.status !== "OK") {
    alertBox.textContent = active.status;
    alertBox.classList.remove("hidden");
  } else if (hasData && hrs >= limit) {
    alertBox.textContent = `Billing active! ${active.label || active.username} exceeded the ${limit} hr limit!`;
    alertBox.classList.remove("hidden");
  } else if (hasData && hrs >= threshold) {
    alertBox.textContent = `Heads up: ${active.label || active.username} passed your ${threshold} hr limit!`;
    alertBox.classList.remove("hidden");
  } else {
    alertBox.classList.add("hidden");
  }

  renderRoommatesDash(accounts, active.username, threshold);
}

function syncPreferenceFields(d) {
  $("threshold").value = d.threshold || 185;
  $("discordUrl").value = d.discordUrl || "";
  $("routerIp").value = d.routerIp || "";
  $("notifyPopup").checked = d.notifyPopup !== false;
  $("notifySound").checked = d.notifySound === true;
  $("dailyDigest").checked = d.dailyDigest === true;
  $("autoSave").checked = d.autoSave !== false;
  updateRouterLink(d.routerIp);
}

function loadState(allowSilentRefresh = false, forceView = null, syncInputs = true) {
  chrome.storage.local.get(null, (d) => {
    const accounts = Array.isArray(d.accounts) ? d.accounts : [];
    if (syncInputs) syncPreferenceFields(d);
    renderSavedAccountsSettings(accounts, d.activeUsername);

    if (forceView) {
      renderDashboard(d);
      showView(forceView);
    } else if (accounts.length > 0) {
      renderDashboard(d);
      showView("dash");
      if (allowSilentRefresh && (!d.lastCheckedTs || Date.now() - d.lastCheckedTs > 300000)) {
        $("checkedTxt").textContent = "Updating...";
        chrome.runtime.sendMessage({ action: "checkNow" }, () => {
          void chrome.runtime.lastError;
          loadState(false, null, false);
        });
      }
    } else {
      showView("settings");
    }
  });
}

$("settingsBtn").addEventListener("click", () => {
  const inSettings = !$("view-settings").classList.contains("hidden");
  loadState(false, inSettings ? "dash" : "settings", !inSettings);
});

$("togglePass").addEventListener("click", () => {
  const p = $("accPassword");
  p.type = p.type === "password" ? "text" : "password";
});

$("refreshBtn").addEventListener("click", () => {
  $("checkedTxt").textContent = "Refreshing all...";
  chrome.runtime.sendMessage({ action: "checkNow" }, () => {
    void chrome.runtime.lastError;
    loadState(false, null, false);
  });
});

$("addAccBtn").addEventListener("click", () => {
  const username = $("accUsername").value.trim();
  const password = $("accPassword").value;
  if (!username || !password) {
    $("settingsMsg").textContent = "Enter both username and password.";
    return;
  }

  $("settingsMsg").textContent = "Checking account...";
  chrome.runtime.sendMessage({ action: "saveAccount", account: { label: username, username, password } }, (res) => {
    void chrome.runtime.lastError;
    if (res?.ok) {
      $("accUsername").value = "";
      $("accPassword").value = "";
      $("settingsMsg").textContent = "Account saved & synced!";
      loadState(false, "settings", false);
    } else {
      $("settingsMsg").textContent = res?.error || "Account saved, check failed.";
      loadState(false, "settings", false);
    }
  });
});

$("saveSettingsBtn").addEventListener("click", async () => {
  const prev = await chrome.storage.local.get(["threshold", "accounts"]);
  const newThreshold = Number($("threshold").value) || 185;
  const routerIp = $("routerIp").value.trim();
  let accounts = Array.isArray(prev.accounts) ? prev.accounts : [];

  if (prev.threshold !== newThreshold) {
    accounts = accounts.map((a) => ({ ...a, lastAlertedCycle: "" }));
  }

  await chrome.storage.local.set({
    threshold: newThreshold,
    discordUrl: $("discordUrl").value.trim(),
    routerIp,
    notifyPopup: $("notifyPopup").checked,
    notifySound: $("notifySound").checked,
    dailyDigest: $("dailyDigest").checked,
    autoSave: $("autoSave").checked,
    accounts
  });
  updateRouterLink(routerIp);
  $("settingsMsg").textContent = "Settings saved!";
  loadState(false, "settings", false);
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

$("clearBtn").addEventListener("click", () => {
  chrome.runtime.sendMessage({ action: "clearData" }, () => {
    void chrome.runtime.lastError;
    $("settingsMsg").textContent = "All saved data cleared.";
    loadState(false, "settings", true);
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  const keys = ["accounts", "activeUsername", "globalStatus", "threshold", "routerIp"];
  if (keys.some((k) => k in changes)) {
    const inSettings = !$("view-settings").classList.contains("hidden");
    loadState(false, inSettings ? "settings" : "dash", false);
  }
});

document.addEventListener("DOMContentLoaded", () => {
  chrome.runtime.sendMessage({ action: "syncOpenTabs" }, () => {
    void chrome.runtime.lastError;
  });
  loadState(true, null, true);
});