# luci-app-modem-monitor

**An OpenWrt `.apk` package for the Cudy LT300 v3 4G router.**

This LuCI app was built for, and has only been tested on, the **Cudy LT300 v3**. That router has a **MeiG SLM770A-R** modem (ASR chipset, RNDIS on `usb0`, AT port `/dev/ttyUSB2`) and runs **OpenWrt 25.12** (`apk` package manager).

It talks to the modem over AT commands, so it may work on routers with similar modems, but that has not been tested. The AT commands, the LED names (`white:signal1..3`) and the band list are those of the LT300.

## What it does

The page is at **Status → 4G Modem**. It has three tabs.

### Reading and LEDs
- **Signal:** RSRP, RSRQ, SINR and RSSI, each with a quality meter and a history chart.
- **Network and cell:** operator, technology, band, TAC, Cell ID and eNB/sector.
- **APN and wwan:** the current APN, the wwan IP and how long the connection has been up.
- **Coverage LEDs:** the router's three LEDs show 1 to 3 bars, based on the measured RSRP with hysteresis. The first LED blinks when the modem is not registered on the network.
- **Data connection untouched:** the app only reads the modem; it never changes the wwan connection.

### Connection watchdog
The watchdog checks that **real traffic** comes in through wwan. If almost nothing comes in, it pings test targets over the 4G link (never through a VPN tunnel). After several failed checks in a row, it recovers the link step by step, waiting after each step to see whether the link is back:

1. Renew wwan.
2. Restart the modem radio (`CFUN 0/1`).
3. Restart the modem (`CFUN 1,1`), or reset it over USB if it does not answer.
4. Reboot the router. This step is optional, and the router is never rebooted when there is simply no coverage.

Every action is written to a persistent event log, along with the radio situation at that moment.

### Modem management
| Function | What it does |
|---|---|
| Modem and SIM data | Shows the IMEI, IMSI, ICCID, the number stored on the SIM, the current APN and the network mode. |
| APN | Sets the APN name, the IP type (IPv4 or IPv4+IPv6) and the authentication (none, PAP or CHAP, with user and password). Only data profile 1 is changed; the IMS profile is never touched. |
| Network mode and LTE bands | Sets the mode (4G only, automatic 4G/3G or 3G only) and the LTE bands. The band checkboxes are built from the bands the modem reports. |
| SIM PIN | Enables, disables, changes or enters the PIN, and can save a PIN without touching the SIM. A saved PIN is entered once at boot and is never retried, so a wrong PIN cannot lock the SIM. |

**Automatic rollback:** after any APN, mode or band change, the service waits for real traffic on wwan. If no traffic arrives within the rollback time (120 s by default; it can be changed), the previous settings are restored. This means you can manage the modem remotely, over the 4G link itself.

The modem's own APN auto-provisioning is kept: modem-monitor never writes the APN unless you ask it to.

The saved PIN and APN password are kept in `/etc/modem-monitor/settings` (mode 600). LuCI shows them hidden, with a Show button.

## Install

1. Download the `.apk` file from [Releases](../../releases).
2. In LuCI, open **System → Software** and upload it. Or, over SSH:

```sh
apk add --allow-untrusted /tmp/luci-app-modem-monitor-1.3.0-r1.apk
```

The package depends on `sms-tool`.

On a 64 MB router like the LT300, if `apk` is killed for lack of memory, install over SSH with no repositories loaded:

```sh
apk add --repositories-file /dev/null --allow-untrusted /tmp/luci-app-modem-monitor-1.3.0-r1.apk
```

### Keeping it across firmware upgrades

A sysupgrade keeps the files listed as conffiles: `/etc/config/modem-monitor`, the event log and the saved settings. The package itself has to be reinstalled after each upgrade.

If you enable a SIM PIN, do firmware upgrades locally. Until the package is reinstalled, nothing will enter the PIN.

## Build

To build it, copy this directory into `applications/` of an OpenWrt LuCI feed and build it with the OpenWrt SDK:

```sh
make package/luci-app-modem-monitor/compile
```

## Translations

The source texts are in English. A Spanish translation is included in `po/es/`. Other translations are welcome.

## License

[Apache-2.0](LICENSE)
