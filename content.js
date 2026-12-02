const form = document.querySelector("form#login");
if (form) {
  form.addEventListener("submit", () => {
    const username = form.querySelector('input[name="username"]')?.value?.trim();
    const password = form.querySelector('input[name="password"]')?.value;
    if (username && password) {
      chrome.runtime.sendMessage({ action: "autoSaveLogin", username, password });
    }
  });
}