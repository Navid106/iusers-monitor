# IUSERS MONITOR V1.0

Track your 200-hour IUT Wi-Fi limit from your browser toolbar and get alerted before extra charges start.

## Install (30 seconds)
Works on **Chrome, Edge, Brave, Opera, Vivaldi, and Arc** (desktop only).

1. Unzip `IUSERS-MONITOR-V1.0.zip` somewhere permanent (**don't delete or move the folder**).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Turn on **Developer mode** (top right) → click **Load unpacked** → pick the folder with `manifest.json`.
4. Pin the extension. Log in on `iusers.iut-dhaka.edu` once to auto-save, or enter your login in Settings (⚙).

## Discord Phone Alerts (Optional)
1. Make a private Discord server and set its notifications to **All Messages** *(you can use `icon.png` from this folder as the server icon)*.
2. Open **Channel Settings (⚙) → Integrations → Webhooks → New Webhook → Copy Webhook URL**.
3. Paste it in the extension's Settings → hit **Test Discord** → **Save**.

## What it does
- **Toolbar badge:** Live hours used, color-coded (green, orange, red).
- **Quick stats:** Progress bar, estimated bill, days left until the 25th reset, and daily safe pace.
- **Auto-updates:** Checks on startup, every hour, every 15 mins near your limit, and when you open the popup.
- **3 alert options:** Desktop popup (on by default), 3.5s sound alarm (off by default), and optional Discord phone ping.
- **Quick Router Login:** Save your Router IP (e.g., `192.168.0.1` or `tplinkwifi.net`) in Settings to add a 1-click **Router Login ↗** button to your dashboard.
- **100% local:** Your login stays inside your browser. Nothing gets sent anywhere else.

## Quick Heads-Up
- **Hall Roommates:** Changing the username in Settings only changes which account the extension *monitors*—it does not switch your room's active Wi-Fi ID. Use the **Router Login ↗** shortcut to switch IDs in your router settings.
- **Campus Wi-Fi only:** Only updates while connected to IUT Wi-Fi.
- **Keep the browser running:** Alerts won't fire if your browser is completely closed. In Chrome, turn on **Continue running background apps when Google Chrome is closed** under `chrome://settings/system`.
- **Shared PC?** Hit **Clear Saved Account** in Settings before leaving.