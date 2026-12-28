# IUSERS MONITOR V1.0

Track your 200-hour IUT campus Wi-Fi limit across roommate accounts right from your browser toolbar—and get alerted before extra charges start.

## Install (30 seconds)
Works on **Chrome, Edge, Brave, Opera, Vivaldi, and Arc** (desktop only).

1. Unzip `IUSERS-MONITOR-V1.0.zip` somewhere permanent (**don't delete or move the folder**).
2. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
3. Turn on **Developer mode** (top right) → click **Load unpacked** → select the folder containing `manifest.json`.
4. Pin the extension, open **Settings (⚙)**, and enter your **Campus Username** and **Portal Password** under **Add / Update Account** → click **+ Add & Check Account**. *(Repeat for any roommates you want to track.)*

## Discord Phone Alerts & Daily Summary (Optional)
1. Create a private Discord server and set its notifications to **All Messages** *(tip: use `icon.png` from this folder as the server icon)*.
2. Go to **Channel Settings (⚙) → Integrations → Webhooks → New Webhook → Copy Webhook URL**.
3. Paste the URL in the extension's **Settings** → optionally check **Daily Discord summary (1/day)** → click **Test Discord** → **Save Alert & Router Settings**.

## What It Does
- **Toolbar badge:** Live hours used for your currently tracked account, color-coded (green, orange, red).
- **Roommate tracking:** Save multiple roommate IDs to see everyone's remaining hours and total room hours left in one place. Click **Track** to choose which account the main card, badge, and alerts focus on.
- **Quick stats:** Progress bar, estimated bill, days left until the 25th reset, and daily safe pace.
- **Auto-updates:** Checks all saved accounts automatically on startup, every hour, every 15 minutes near your limit, and when you open the popup.
- **Two-tier alerts:** Sends a warning at your custom limit (default `185 hrs`) and a second urgent alert at `100%` (`200 hrs`) when billing starts—automatically suggesting which roommate has the most hours left.
- **3 alert options:** Desktop popup (on by default), 3.5s sound alarm (off by default), and optional Discord phone ping.
- **Daily Discord summary (Opt-in):** Once-a-day digest showing usage, bills, and remaining hours for all saved roommates.
- **Quick router shortcut:** Save your Router IP (e.g., `192.168.0.1` or `tplinkwifi.net`) in Settings to add a 1-click **Router ↗** link on your dashboard.
- **Local storage:** Your logins stay strictly inside your browser's local storage and are only sent to `iusers.iut-dhaka.edu` to check your usage.

## Quick Heads-Up
- **Monitoring vs. switching Wi-Fi:** Clicking **Track** only changes which account the extension *monitors*—it does not switch your room's active Wi-Fi ID. Use the **Router ↗** shortcut to switch IDs in your router settings.
- **Campus Wi-Fi only:** Updates only work while connected to IUT Wi-Fi.
- **Keep the browser running:** Alerts won't fire if your browser is completely closed. In Chrome, turn on **Continue running background apps when Google Chrome is closed** under `chrome://settings/system`.
- **Shared PC?** Click **Clear All Saved Data** in Settings before leaving.

## License
Licensed under the [MIT License](LICENSE). Built by [Navid Ul Hasan](https://github.com/Navid106).