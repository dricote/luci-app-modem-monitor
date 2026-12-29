# Changelog

## 1.6.0
- New SMS commands: SYSTEM (time on, free memory, load, free flash), TRAFFIC (4G data received and sent), CLIENTS (devices on WiFi and on the LAN), BANDS (allowed LTE bands, band in use, mode), BANDS ALL (allow every LTE band, with automatic rollback) and WIFI ON/OFF. Spanish: SISTEMA, TRAFICO, CLIENTES, BANDAS, BANDAS TODAS, WIFI SI/NO.
- HELP now answers with two SMS (information commands and actions), as the full list no longer fits in one.
- SMS tab rearranged: received and sent messages at full width, the send and USSD forms side by side, and the SMS commands card at full width with the settings on the left and the list of commands on the right.

## 1.5.0
- **SMS commands** (off by default): `key command` from an authorized number, in Spanish or English (STATUS, WIREGUARD, EVENTS, DATA, RADIO, MODEM, TUNNEL, REBOOT, MODE, WATCHDOG, HELP). The answer is sent back by SMS in the language of the command.
- Safety: authorized numbers plus a key, the command SMS is deleted before it runs, messages present at start are never run, 3 wrong keys lock the commands for 30 minutes, and every command is logged.
- The key is kept in /etc/modem-monitor/settings (like the SIM PIN) and shown hidden in LuCI.

## 1.4.1
- The list of sent SMS is kept when the service restarts (for example after "Save & Apply"); it is only emptied when the router reboots.
- The APN authentication "None" has its own translation context, so LuCI's general translation does not replace it (Spanish: "Ninguna").

## 1.4.0
- New **SMS** tab:
  - received messages stored on the SIM, with long messages joined, SIM memory usage and deleting;
  - sending an SMS (up to 160 basic characters plus ñ, ü, ¿ and ¡, the limit of the sms_tool shipped with OpenWrt);
  - sending USSD codes and showing the answer.
- The stored messages are read every `sms_interval` s (60 by default; 0 = only on request).
- Characters such as "ñ" or "ó" in received 7-bit messages are shown correctly (sms_tool writes them with the sign extended).
- Releases are built and signed by GitHub Actions; the package is also checked with the official OpenWrt 25.12 SDK.

## 1.3.2
- Default rollback time (`mgmt_wait`) lowered from 120 s to 30 s. Existing settings are kept.

## 1.3.1
- Page description updated: it now mentions the connection watchdog and modem management (the old text said the data connection is never touched, which is no longer true).

## 1.3.0
- First public release.
- All texts in English, with a Spanish translation (`po/es`).
- Licensed under Apache-2.0; standard LuCI package layout (`luci.mk`).
- The event counters also count log lines written by earlier versions (in Spanish).
- `/etc/modem-monitor/settings` is now a conffile, so it is kept across sysupgrades.

## 1.2.1
- LTE band selection, built from the bands the modem reports, with automatic rollback.
- Rollback time can be configured (`mgmt_wait`, 30–600 s).
- The saved PIN and APN password are shown hidden, with a Show/Hide button.

## 1.2.0
- New **Modem management** tab:
  - modem and SIM data;
  - APN, IP type and authentication;
  - network mode;
  - SIM PIN.
- APN and mode changes are rolled back automatically if wwan carries no real traffic.
- A saved PIN is entered once at boot and is never retried.

## 1.1.x
- Connection watchdog with step-by-step recovery: renew wwan, restart the modem radio, restart the modem, and reboot the router (optional).
- Persistent event log and action counters.

## 1.0
- Status page: signal, cell, history charts, and coverage LEDs driven by RSRP.
