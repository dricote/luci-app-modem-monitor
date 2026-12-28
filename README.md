# luci-app-modem-monitor

**[English](#english)** · **[Español](#español)**

<a id="english"></a>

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

---

<a id="español"></a>

## Español

**Un paquete `.apk` de OpenWrt para el router 4G Cudy LT300 v3.**

Esta app de LuCI está hecha para el **Cudy LT300 v3** y solo se ha probado en él. Ese router lleva un módem **MeiG SLM770A-R** (chipset ASR, RNDIS en `usb0`, puerto AT `/dev/ttyUSB2`) y funciona con **OpenWrt 25.12** (gestor de paquetes `apk`).

Se comunica con el módem por comandos AT, así que puede funcionar en routers con módems parecidos, pero no está probado. Los comandos AT, los nombres de los LED (`white:signal1..3`) y la lista de bandas son los del LT300.

### Qué hace

La página está en **Estado → Módem 4G** y tiene tres pestañas.

#### Lectura y LED
- **Señal:** RSRP, RSRQ, SINR y RSSI, cada uno con su indicador de calidad y su gráfica de histórico.
- **Red y celda:** operador, tecnología, banda, TAC, Cell ID y eNB/sector.
- **APN y wwan:** el APN actual, la IP de wwan y el tiempo que lleva conectado.
- **LED de cobertura:** los tres LED del router muestran de 1 a 3 barras según el RSRP medido, con histéresis. El primero parpadea cuando el módem no está registrado en la red.
- **Conexión de datos intacta:** la app solo lee el módem; nunca cambia la conexión wwan.

#### Vigilante de conexión
El vigilante comprueba que entra **tráfico real** por wwan. Si casi no entra nada, hace ping a los destinos de prueba por el 4G (nunca por un túnel VPN). Tras varias comprobaciones fallidas seguidas, recupera el enlace paso a paso y, después de cada paso, espera a ver si ha vuelto:

1. Renovar wwan.
2. Reiniciar la radio del módem (`CFUN 0/1`).
3. Reiniciar el módem (`CFUN 1,1`), o reiniciarlo por USB si no responde.
4. Reiniciar el router. Este paso es opcional, y el router nunca se reinicia cuando simplemente no hay cobertura.

Cada acción queda en un registro de incidencias persistente, junto con la situación radio de ese momento.

#### Gestión del módem
| Función | Qué hace |
|---|---|
| Datos del módem y SIM | Muestra el IMEI, el IMSI, el ICCID, el número grabado en la SIM, el APN actual y el modo de red. |
| APN | Configura el nombre del APN, el tipo IP (IPv4 o IPv4+IPv6) y la autenticación (ninguna, PAP o CHAP, con usuario y contraseña). Solo se cambia el perfil de datos 1; el perfil IMS no se toca nunca. |
| Modo de red y bandas LTE | Configura el modo (solo 4G, automático 4G/3G o solo 3G) y las bandas LTE. Las casillas de bandas se crean a partir de las que indica el módem. |
| PIN de la SIM | Activa, desactiva, cambia o introduce el PIN, y permite guardar un PIN sin tocar la SIM. Un PIN guardado se introduce una sola vez al arrancar y nunca se reintenta, así que un PIN incorrecto no puede bloquear la SIM. |

**Marcha atrás automática:** tras cambiar el APN, el modo o las bandas, el servicio espera tráfico real por wwan. Si no llega dentro del tiempo de marcha atrás (120 s por defecto; se puede cambiar), se restaura la configuración anterior. Así puedes gestionar el módem en remoto, a través del propio enlace 4G.

Se mantiene la configuración automática del APN que hace el módem: modem-monitor nunca escribe el APN salvo que se lo pidas.

El PIN y la contraseña del APN guardados están en `/etc/modem-monitor/settings` (permisos 600). LuCI los muestra ocultos, con un botón Mostrar.

### Instalación

1. Descarga el fichero `.apk` desde [Releases](../../releases).
2. En LuCI, abre **Sistema → Software** y súbelo. O por SSH:

```sh
apk add --allow-untrusted /tmp/luci-app-modem-monitor-1.3.0-r1.apk
```

El paquete depende de `sms-tool`.

En un router de 64 MB como el LT300, si `apk` se cierra por falta de memoria, instálalo por SSH sin cargar repositorios:

```sh
apk add --repositories-file /dev/null --allow-untrusted /tmp/luci-app-modem-monitor-1.3.0-r1.apk
```

Para ver la página en español, LuCI tiene que estar en español. Si el resto de LuCI está en inglés, basta con:

```sh
uci set luci.main.lang='es'
uci commit luci
```

#### Conservarlo al actualizar el firmware

Un sysupgrade conserva los ficheros declarados como conffiles: `/etc/config/modem-monitor`, el registro de incidencias y la configuración guardada. El paquete hay que reinstalarlo tras cada actualización.

Si activas el PIN de la SIM, haz las actualizaciones de firmware en local. Hasta que reinstales el paquete, nadie introducirá el PIN.

### Compilación

Para compilarlo, copia este directorio en `applications/` de un feed de LuCI de OpenWrt y compílalo con el SDK de OpenWrt:

```sh
make package/luci-app-modem-monitor/compile
```

### Traducciones

Los textos originales están en inglés. Incluye una traducción al español en `po/es/`. Se agradecen otras traducciones.

### Licencia

[Apache-2.0](LICENSE)
