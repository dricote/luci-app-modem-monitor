# SPDX-License-Identifier: Apache-2.0
#
# luci-app-modem-monitor
# Tested on: Cudy LT300 v3 (MeiG SLM770A-R modem, ASR chipset) - OpenWrt 25.12

include $(TOPDIR)/rules.mk

LUCI_TITLE:=4G modem status, coverage LEDs, connection watchdog, modem management and SMS
LUCI_DESCRIPTION:=Monitors a 4G modem over AT commands (sms_tool): signal, cell, \
	coverage LEDs, a step-by-step connection watchdog, and modem management \
	(APN, network mode, LTE bands, SIM PIN) with automatic rollback, \
	and SMS and USSD. \
	Built and tested on the Cudy LT300 v3 (MeiG SLM770A-R).
LUCI_DEPENDS:=+luci-base +sms-tool
LUCI_PKGARCH:=all

PKG_VERSION:=1.5.0
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=David <dricote@users.noreply.github.com>

define Package/luci-app-modem-monitor/conffiles
/etc/config/modem-monitor
/etc/modem-monitor/events.log
/etc/modem-monitor/settings
endef

# Same as packaging/scripts/post-install: on install and on upgrade, enable
# the service and restart it so the new daemon is used (the default postinst
# only starts it, which leaves the old daemon running after an upgrade).
define Package/luci-app-modem-monitor/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
mkdir -p /etc/modem-monitor
rm -f /tmp/luci-indexcache*
rm -rf /tmp/luci-modulecache
/etc/init.d/rpcd reload
/etc/init.d/modem-monitor enable
/etc/init.d/modem-monitor restart 2>/dev/null
exit 0
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
