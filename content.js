function safeSendMessage(msg) {
  try {
    chrome.runtime.sendMessage(msg, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // Ignore when extension context reloads
  }
}

function attachLoginListener() {
  const form =
    document.querySelector("form#login") ||
    document.querySelector("form:has(input[type='password'])");
  if (!form || form.dataset.iusersHooked) return;
  form.dataset.iusersHooked = "1";

  form.addEventListener("submit", (e) => {
    const username = form
      .querySelector('input[name="username"], input[type="text"]')
      ?.value?.trim();
    const password = form.querySelector('input[type="password"]')?.value;

    if (username && password) {
      e.preventDefault();
      safeSendMessage({ action: "autoSaveLogin", username, password });
      setTimeout(() => form.submit(), 150);
    }
  });
}

function getRowValue(label) {
  const cells = Array.from(document.querySelectorAll("td, th"));
  for (let i = 0; i < cells.length; i++) {
    const text = cells[i].textContent.replace(/\s+/g, " ").trim();
    if (text.toLowerCase() === label.toLowerCase() && cells[i + 1]) {
      return cells[i + 1].textContent.replace(/\s+/g, " ").trim();
    }
  }
  return null;
}

function syncDashboardIfPresent() {
  const usageText = getRowValue("Total Use:");
  if (!usageText) return;

  const hrs = parseInt(usageText.match(/(\d+)\s*hrs?/i)?.[1] || "0", 10);
  const mins = parseInt(usageText.match(/(\d+)\s*mins?/i)?.[1] || "0", 10);
  const secs = parseInt(usageText.match(/(\d+)\s*secs?/i)?.[1] || "0", 10);
  const limitRaw = getRowValue("Free Limit:") || "200 hrs";
  const freeLimit = parseInt(limitRaw.match(/(\d+)/)?.[1] || "200", 10);
  const bill = getRowValue("Estimated Bill:") || "0 Taka";
  const extraUse = getRowValue("Extra Use:") || "0 secs";
  const username = getRowValue("Username:") || null;

  safeSendMessage({
    action: "liveDashboardSync",
    payload: {
      text: usageText,
      totalHours: hrs + mins / 60 + secs / 3600,
      freeLimit,
      bill,
      extraUse,
      username
    }
  });
}

function runSync() {
  attachLoginListener();
  syncDashboardIfPresent();
}

chrome.runtime.onMessage.addListener((msg, _, sendResponse) => {
  if (msg.action === "forceSyncDashboard") {
    runSync();
    sendResponse?.({ ok: true });
  }
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", runSync);
} else {
  runSync();
}