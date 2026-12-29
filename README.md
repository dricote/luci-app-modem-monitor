# luci-app-modem-monitor

**[English](#english)** · **[Español](#español)**

<a id="english"></a>

**An OpenWrt `.apk` package for the Cudy LT300 v3 4G router.**

This LuCI app was built for, and has only been tested on, the **Cudy LT300 v3**. That router has a **MeiG SLM770A-R** modem (ASR chipset, RNDIS on `usb0`, AT port `/dev/ttyUSB2`) and runs **OpenWrt 25.12** (`apk` package manager).

It talks to the modem over AT commands, so it may work on routers with similar modems, but that has not been tested. The AT commands, the LED names (`white:signal1..3`) and the band list are those of the LT300.

## Screenshots

Private data (IMEI, IMSI, ICCID, phone numbers, IP address and cell IDs) is hidden in the screenshots.

**Status:** signal, network and cell, and the connection watchdog.

![Status: signal, network and cell, and the connection watchdog](docs/images/en/status.jpg)

**Modem management:** modem and SIM data, SIM PIN, APN, network mode and LTE bands.

![Modem management: modem and SIM data, SIM PIN, APN, network mode and LTE bands](docs/images/en/management.jpg)

**SMS:** received messages, sending SMS and USSD codes.

![SMS: received messages, sending SMS and USSD codes](docs/images/en/sms.jpg)

**SMS commands:** key, authorized numbers and the list of commands.

![SMS commands: key, authorized numbers and the list of commands](docs/images/en/sms-commands.jpg)

## Designed for a small router

The LT300 v3 has only 64 MB of RAM and 16 MB of flash, so the app is kept small:

- **Small package:** the `.apk` is about 41 KB and takes about 121 KB of flash once installed (the web page, the service, the Spanish translation and the configuration).
- **No extra runtimes:** the service is a shell script that only uses tools already in OpenWrt (BusyBox, `uci`, `jsonfilter`) plus `sms-tool`. No Lua, Python or extra libraries; the page uses the JavaScript LuCI already ships.
- **One service:** a single background process does the readings, the LEDs, the watchdog, modem management and SMS. On the LT300 it shows 0% CPU and 3% memory in **Status → Processes**, like the small system services (procd and dnsmasq also show 3%).
- **Bounded RAM use:** the live data goes to `/tmp` with fixed limits: the signal history keeps 720 samples by default (about 20 KB), the sent SMS list 20 messages, and the status and SMS files a few KB.
- **Almost no flash writes:** nothing is written to flash on a schedule. Only a watchdog or management event, a PIN or APN change, or saving the settings write to flash, and the event log is capped at 50 lines.
- **Light on the modem:** the watchdog checks traffic counters and pings, without AT commands. The modem is read every 10 s by default and the SMS every 60 s, both configurable.

## What it does

The page is at **Status → 4G Modem**. It has four tabs.

### Reading and LEDs
- **Signal:** RSRP, RSRQ, SINR and RSSI, each with a quality meter and a history chart.
- **Network and cell:** operator, technology, band, TAC, Cell ID and eNB/sector.
- **APN and wwan:** the current APN, the wwan IP and how long the connection has been up.
- **Coverage LEDs:** the router's three LEDs show 1 to 3 bars, based on the measured RSRP with hysteresis. The first LED blinks when the modem is not registered on the network.
- **Read only:** this part only reads the modem. The connection is only touched by the watchdog, by modem management and by SMS commands.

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

**Automatic rollback:** after any APN, mode or band change, the service waits for real traffic on wwan. If no traffic arrives within the rollback time (30 s by default; it can be changed), the previous settings are restored. This means you can manage the modem remotely, over the 4G link itself.

The modem's own APN auto-provisioning is kept: modem-monitor never writes the APN unless you ask it to.

The saved PIN and APN password are kept in `/etc/modem-monitor/settings` (mode 600). LuCI shows them hidden, with a Show button.

### SMS
- **Received messages:** the messages stored on the SIM, newest first. Long messages that arrive in several parts are shown joined. They are read every minute (configurable; 0 = only on request) and can be deleted one by one or all at once. The tab shows how full the SIM memory is.
- **Send SMS:** one SMS of up to 160 basic characters. The `sms_tool` shipped with OpenWrt only sends basic (GSM 7-bit) characters, so besides ñ, ü, ¿ and ¡, accents are removed (á becomes a) and other special characters are refused. The number goes in international format without `+` (for example `34600123456`); short service numbers go as they are. The messages sent since the last boot are listed.
- **USSD code:** sends a code (for example a balance query) and shows the operator's answer. In "4G only" mode some operators do not answer USSD codes.

Messages are read and sent by the service, which is the only process that talks to the modem.

### SMS commands
When the data connection or the VPN tunnel is down, SMS usually still arrive. The router can then be checked and recovered by SMS. This is off by default; it is set up in the **SMS** tab (**SMS commands enabled**, **Authorized numbers** and an **Access key**).

Send `key command` from an authorized number, for example `1234 STATUS`. Upper and lower case are the same, and the answer comes back by SMS in the language of the command:

| Spanish | English | What it does |
|---|---|---|
| `ESTADO` | `STATUS` | Coverage, operator, band, data, wwan IP, time connected and watchdog |
| `WIREGUARD` | `WIREGUARD` | When each WireGuard tunnel last had contact with its server |
| `INCIDENCIAS` | `EVENTS` | The last watchdog events, summarized |
| `SISTEMA` | `SYSTEM` | Time on, free memory, load and free flash of the router |
| `TRAFICO` | `TRAFFIC` | Data received and sent over 4G since the interface came up |
| `CLIENTES` | `CLIENTS` | Devices connected by WiFi and active on the LAN |
| `BANDAS` | `BANDS` | Allowed LTE bands, band in use and network mode |
| `DATOS` | `DATA` | Renew the wwan connection |
| `RADIO` | `RADIO` | Restart the modem radio |
| `MODEM` | `MODEM` | Full modem restart |
| `TUNEL` | `TUNNEL` | Restart the WireGuard tunnel |
| `REINICIAR` | `REBOOT` | Reboot the router |
| `MODO 4G/AUTO/3G` | `MODE 4G/AUTO/3G` | Change the network mode (automatic rollback) |
| `BANDAS TODAS` | `BANDS ALL` | Allow every LTE band of the modem (automatic rollback) |
| `VIGILANTE SI/NO` | `WATCHDOG ON/OFF` | Turn the watchdog on or off |
| `WIFI SI/NO` | `WIFI ON/OFF` | Turn the router WiFi on or off |
| `AYUDA` | `HELP` | List of commands |

`WIREGUARD`, `RADIO`, `MODEM` and `WIFI` are the same in both languages; they answer in the LuCI language. `HELP` answers with two SMS.

Safety:
- Only SMS from an authorized number **and** with the right key run a command; the sender of an SMS can be faked, so the key matters.
- The command SMS is deleted from the SIM **before** it is carried out, so it never runs twice (a reboot cannot loop). Messages already on the SIM when the service starts are never run.
- After 3 wrong keys, commands are locked for 30 minutes.
- Every command is written to the event log, with the number that sent it.
- Messages are read every "SMS read interval" seconds (every minute if it is 0), so a command can take that long to be carried out.

## Install

The release packages are signed. To install them from **System → Software**, the router first has to trust the signing key:

1. Copy the public key [`modem-monitor.pub.pem`](modem-monitor.pub.pem) to the router as `/etc/apk/keys/modem-monitor.pem`, for example over SSH:

   ```sh
   wget -O /etc/apk/keys/modem-monitor.pem https://raw.githubusercontent.com/dricote/luci-app-modem-monitor/main/modem-monitor.pub.pem
   ```

   To keep the key across firmware upgrades, add `/etc/apk/keys/modem-monitor.pem` to **System → Backup / Flash Firmware → Configuration** (`/etc/sysupgrade.conf`).

2. Download the `.apk` file from [Releases](../../releases).
3. In LuCI, open **System → Software**, click **Upload Package…** and choose the file. Or, over SSH:

   ```sh
   apk add /tmp/luci-app-modem-monitor-*.apk
   ```

The package depends on `sms-tool`.

On a 64 MB router like the LT300, if `apk` is killed for lack of memory, install over SSH with no repositories loaded:

```sh
apk add --repositories-file /dev/null /tmp/luci-app-modem-monitor-*.apk
```

Without the key, the package can still be installed over SSH by adding `--allow-untrusted`.

### Keeping it across firmware upgrades

A sysupgrade keeps the files listed as conffiles: `/etc/config/modem-monitor`, the event log and the saved settings. The package itself has to be reinstalled after each upgrade.

If you enable a SIM PIN, do firmware upgrades locally. Until the package is reinstalled, nothing will enter the PIN.

## Build

Releases are built by GitHub Actions ([`.github/workflows/build.yml`](.github/workflows/build.yml)). When a release is published, the workflow builds the package and attaches it to the release:

- **Release package:** built with [`packaging/build-apk.sh`](packaging/build-apk.sh): one `.apk` with the translations included, signed with the project key. The release tag must be `v` plus `PKG_VERSION` from the Makefile (for example `v1.4.0`).
- **SDK check:** on every push the package is also built with the official OpenWrt 25.12 SDK (`ramips-mt76x8`), to check the Makefile. The SDK splits the translations into separate packages (`luci-i18n-modem-monitor-es`).

To build it yourself with the OpenWrt SDK, copy this directory into a feed and run:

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

### Capturas

En las capturas se han ocultado los datos privados (IMEI, IMSI, ICCID, números de teléfono, dirección IP y datos de la celda).

**Estado:** señal, red y celda, y el vigilante de conexión.

![Estado: señal, red y celda, y el vigilante de conexión](docs/images/es/status.jpg)

**Gestión del módem:** datos del módem y la SIM, PIN de la SIM, APN, modo de red y bandas LTE.

![Gestión del módem: datos del módem y la SIM, PIN de la SIM, APN, modo de red y bandas LTE](docs/images/es/management.jpg)

**SMS:** mensajes recibidos, envío de SMS y códigos USSD.

![SMS: mensajes recibidos, envío de SMS y códigos USSD](docs/images/es/sms.jpg)

**Órdenes por SMS:** clave, números autorizados y lista de órdenes.

![Órdenes por SMS: clave, números autorizados y lista de órdenes](docs/images/es/sms-commands.jpg)

### Pensada para un router pequeño

El LT300 v3 solo tiene 64 MB de RAM y 16 MB de flash, así que la app ocupa poco:

- **Paquete pequeño:** el `.apk` ocupa unos 41 KB y, una vez instalado, unos 121 KB de flash (la página web, el servicio, la traducción al español y la configuración).
- **Sin entornos añadidos:** el servicio es un script de shell que solo usa herramientas que ya trae OpenWrt (BusyBox, `uci`, `jsonfilter`) y `sms-tool`. Nada de Lua, Python ni librerías extra; la página usa el JavaScript que ya incluye LuCI.
- **Un solo servicio:** un único proceso en segundo plano hace las lecturas, los LED, el vigilante, la gestión del módem y los SMS. En el LT300 aparece con un 0% de CPU y un 3% de memoria en **Estado → Procesos**, como los servicios pequeños del sistema (procd y dnsmasq también marcan un 3%).
- **RAM acotada:** los datos en vivo van a `/tmp` con límites fijos: el histórico de señal guarda 720 muestras por defecto (unos 20 KB), la lista de SMS enviados 20 mensajes, y los ficheros de estado y SMS ocupan pocos KB.
- **Casi sin escrituras en flash:** no se escribe nada en flash de forma periódica. Solo escriben en flash una incidencia del vigilante o de la gestión, un cambio de PIN o de APN, o guardar la configuración, y el registro de incidencias se limita a 50 líneas.
- **Poco trabajo para el módem:** el vigilante mira los contadores de tráfico y hace ping, sin comandos AT. El módem se lee cada 10 s por defecto y los SMS cada 60 s, ambos configurables.

### Qué hace

La página está en **Estado → Módem 4G** y tiene cuatro pestañas.

#### Lectura y LED
- **Señal:** RSRP, RSRQ, SINR y RSSI, cada uno con su indicador de calidad y su gráfica de histórico.
- **Red y celda:** operador, tecnología, banda, TAC, Cell ID y eNB/sector.
- **APN y wwan:** el APN actual, la IP de wwan y el tiempo que lleva conectado.
- **LED de cobertura:** los tres LED del router muestran de 1 a 3 barras según el RSRP medido, con histéresis. El primero parpadea cuando el módem no está registrado en la red.
- **Solo lectura:** esta parte solo lee el módem. La conexión solo la tocan el vigilante, la gestión del módem y las órdenes por SMS.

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

**Marcha atrás automática:** tras cambiar el APN, el modo o las bandas, el servicio espera tráfico real por wwan. Si no llega dentro del tiempo de marcha atrás (30 s por defecto; se puede cambiar), se restaura la configuración anterior. Así puedes gestionar el módem en remoto, a través del propio enlace 4G.

Se mantiene la configuración automática del APN que hace el módem: modem-monitor nunca escribe el APN salvo que se lo pidas.

El PIN y la contraseña del APN guardados están en `/etc/modem-monitor/settings` (permisos 600). LuCI los muestra ocultos, con un botón Mostrar.

#### SMS
- **Mensajes recibidos:** los mensajes guardados en la SIM, del más nuevo al más antiguo. Los mensajes largos que llegan en varias partes se muestran unidos. Se leen cada minuto (configurable; 0 = solo cuando lo pides) y se pueden borrar uno a uno o todos a la vez. La pestaña muestra cuánto ocupa la memoria de la SIM.
- **Enviar SMS:** un SMS de hasta 160 caracteres básicos. El `sms_tool` de OpenWrt solo envía caracteres básicos (GSM de 7 bits), así que, salvo la ñ, la ü, ¿ y ¡, las tildes se quitan (la á pasa a a) y otros caracteres especiales no se admiten. El número va en formato internacional sin `+` (por ejemplo `34600123456`); los números cortos de servicio van tal cual. Se muestran los mensajes enviados desde el último arranque.
- **Código USSD:** envía un código (por ejemplo, la consulta de saldo) y muestra la respuesta del operador. En modo «Solo 4G» algunos operadores no responden a los códigos USSD.

Los mensajes los lee y los envía el servicio, que es el único proceso que habla con el módem.

#### Órdenes por SMS
Cuando se cae la conexión de datos o el túnel VPN, normalmente los SMS siguen llegando. Así se puede consultar y recuperar el router por SMS. Viene desactivado; se configura en la pestaña **SMS** (**Órdenes por SMS activadas**, **Números autorizados** y una **Clave de acceso**).

Envía `clave orden` desde un número autorizado, por ejemplo `1234 ESTADO`. Da igual mayúsculas o minúsculas, y la respuesta llega por SMS en el idioma de la orden:

| Español | Inglés | Qué hace |
|---|---|---|
| `ESTADO` | `STATUS` | Cobertura, operador, banda, datos, IP de wwan, tiempo conectado y vigilante |
| `WIREGUARD` | `WIREGUARD` | Cuándo tuvo cada túnel WireGuard el último contacto con su servidor |
| `INCIDENCIAS` | `EVENTS` | Las últimas incidencias del vigilante, resumidas |
| `SISTEMA` | `SYSTEM` | Tiempo encendido, memoria libre, carga y flash libre del router |
| `TRAFICO` | `TRAFFIC` | Datos recibidos y enviados por 4G desde que se activó la interfaz |
| `CLIENTES` | `CLIENTS` | Aparatos conectados por WiFi y activos en la red local |
| `BANDAS` | `BANDS` | Bandas LTE permitidas, banda en uso y modo de red |
| `DATOS` | `DATA` | Renovar la conexión wwan |
| `RADIO` | `RADIO` | Reiniciar la radio del módem |
| `MODEM` | `MODEM` | Reinicio completo del módem |
| `TUNEL` | `TUNNEL` | Reiniciar el túnel WireGuard |
| `REINICIAR` | `REBOOT` | Reiniciar el router |
| `MODO 4G/AUTO/3G` | `MODE 4G/AUTO/3G` | Cambiar el modo de red (con marcha atrás automática) |
| `BANDAS TODAS` | `BANDS ALL` | Permitir todas las bandas LTE del módem (marcha atrás automática) |
| `VIGILANTE SI/NO` | `WATCHDOG ON/OFF` | Activar o desactivar el vigilante |
| `WIFI SI/NO` | `WIFI ON/OFF` | Encender o apagar el WiFi del router |
| `AYUDA` | `HELP` | Lista de órdenes |

`WIREGUARD`, `RADIO`, `MODEM` y `WIFI` se escriben igual en los dos idiomas; responden en el idioma de LuCI. `AYUDA` responde con dos SMS.

Seguridad:
- Solo ejecutan una orden los SMS de un número autorizado **y** con la clave correcta; el remitente de un SMS se puede falsificar, por eso importa la clave.
- El SMS de la orden se borra de la SIM **antes** de ejecutarla, así que nunca se ejecuta dos veces (un reinicio no puede repetirse sin parar). Los mensajes que ya estaban en la SIM al arrancar el servicio no se ejecutan nunca.
- Tras 3 claves incorrectas, las órdenes se bloquean 30 minutos.
- Cada orden queda en el registro de incidencias, con el número que la envió.
- Los mensajes se leen cada «Intervalo de lectura de SMS» segundos (cada minuto si es 0), así que una orden puede tardar ese tiempo en ejecutarse.

### Instalación

Los paquetes de las releases van firmados. Para instalarlos desde **Sistema → Software**, el router tiene que confiar antes en la clave de firma:

1. Copia la clave pública [`modem-monitor.pub.pem`](modem-monitor.pub.pem) al router como `/etc/apk/keys/modem-monitor.pem`, por ejemplo por SSH:

   ```sh
   wget -O /etc/apk/keys/modem-monitor.pem https://raw.githubusercontent.com/dricote/luci-app-modem-monitor/main/modem-monitor.pub.pem
   ```

   Para conservar la clave al actualizar el firmware, añade `/etc/apk/keys/modem-monitor.pem` en **Sistema → Respaldo / Instalar firmware → Configuración** (`/etc/sysupgrade.conf`).

2. Descarga el fichero `.apk` desde [Releases](../../releases).
3. En LuCI, abre **Sistema → Software**, pulsa **Subir paquete…** y elige el fichero. O por SSH:

   ```sh
   apk add /tmp/luci-app-modem-monitor-*.apk
   ```

El paquete depende de `sms-tool`.

En un router de 64 MB como el LT300, si `apk` se cierra por falta de memoria, instálalo por SSH sin cargar repositorios:

```sh
apk add --repositories-file /dev/null /tmp/luci-app-modem-monitor-*.apk
```

Sin la clave, el paquete se puede instalar igualmente por SSH añadiendo `--allow-untrusted`.

Para ver la página en español, LuCI tiene que estar en español. Lo más sencillo es instalar `luci-i18n-base-es` y elegir **Español** en **Sistema → Sistema → Idioma y estilo**. Sin ese paquete, basta con:

```sh
uci set luci.main.lang='es'
uci commit luci
```

#### Conservarlo al actualizar el firmware

Un sysupgrade conserva los ficheros declarados como conffiles: `/etc/config/modem-monitor`, el registro de incidencias y la configuración guardada. El paquete hay que reinstalarlo tras cada actualización.

Si activas el PIN de la SIM, haz las actualizaciones de firmware en local. Hasta que reinstales el paquete, nadie introducirá el PIN.

### Compilación

Las releases las compila GitHub Actions ([`.github/workflows/build.yml`](.github/workflows/build.yml)). Al publicar una release, el proceso compila el paquete y lo adjunta a la release:

- **Paquete de la release:** se construye con [`packaging/build-apk.sh`](packaging/build-apk.sh): un solo `.apk` con las traducciones incluidas, firmado con la clave del proyecto. La etiqueta de la release tiene que ser `v` más el `PKG_VERSION` del Makefile (por ejemplo `v1.4.0`).
- **Comprobación con el SDK:** en cada cambio el paquete se compila también con el SDK oficial de OpenWrt 25.12 (`ramips-mt76x8`), para comprobar el Makefile. El SDK separa las traducciones en paquetes aparte (`luci-i18n-modem-monitor-es`).

Para compilarlo tú con el SDK de OpenWrt, copia este directorio en un feed y ejecuta:

```sh
make package/luci-app-modem-monitor/compile
```

### Traducciones

Los textos originales están en inglés. Incluye una traducción al español en `po/es/`. Se agradecen otras traducciones.

### Licencia

[Apache-2.0](LICENSE)
