#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
#
# Builds the release package luci-app-modem-monitor-<version>-r<release>.apk
# straight from this repository, without the OpenWrt SDK:
#   - one package, with the translations (po/*/modem-monitor.po) included;
#   - signed with the given private key (optional).
#
# The version comes from PKG_VERSION / PKG_RELEASE in the Makefile and the
# conffiles from its "conffiles" define, so the Makefile stays the single
# source of truth.
#
# Usage:
#   packaging/build-apk.sh <apk> <po2lmo> <output-dir> [private-key.pem]
#
#   <apk>     apk-tools 3 binary (only "apk mkpkg" is used)
#   <po2lmo>  po2lmo binary from the LuCI sources (modules/luci-base/src)
#
# Run it as root or under fakeroot so the files are owned by root.

set -eu

[ $# -ge 3 ] || { echo "usage: $0 <apk> <po2lmo> <output-dir> [private-key.pem]" >&2; exit 2; }

APK=$1
PO2LMO=$2
OUT=$3
KEY=${4:-}

TOP=$(cd "$(dirname "$0")/.." && pwd)
NAME=luci-app-modem-monitor

VER=$(sed -n 's/^PKG_VERSION:=//p' "$TOP/Makefile")
REL=$(sed -n 's/^PKG_RELEASE:=//p' "$TOP/Makefile")
[ -n "$VER" ] && [ -n "$REL" ] || { echo "PKG_VERSION / PKG_RELEASE not found in the Makefile" >&2; exit 1; }

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT INT TERM

# Files
cp -a "$TOP/root/." "$STAGE/"
mkdir -p "$STAGE/www" "$STAGE/usr/lib/lua/luci/i18n" "$STAGE/lib/apk/packages"
cp -a "$TOP/htdocs/." "$STAGE/www/"

# Translations
for po in "$TOP"/po/*/modem-monitor.po; do
	[ -f "$po" ] || continue
	lang=$(basename "$(dirname "$po")")
	"$PO2LMO" "$po" "$STAGE/usr/lib/lua/luci/i18n/modem-monitor.$lang.lmo"
done

# Conffiles, taken from the Makefile
sed -n "/^define Package\/$NAME\/conffiles/,/^endef/p" "$TOP/Makefile" | \
	grep '^/' > "$STAGE/lib/apk/packages/$NAME.conffiles"

mkdir -p "$OUT"
PKG="$OUT/$NAME-$VER-r$REL.apk"
rm -f "$PKG"

S="$TOP/packaging/scripts"
set -- \
	--info "name:$NAME" \
	--info "version:$VER-r$REL" \
	--info "arch:noarch" \
	--info "license:Apache-2.0" \
	--info "description:4G modem status, coverage LEDs, connection watchdog and modem management (APN, PIN, network mode, LTE bands, SMS) - Cudy LT300 v3 (MeiG SLM770A-R)" \
	--info "origin:$NAME" \
	--info "url:https://github.com/dricote/luci-app-modem-monitor" \
	--info "maintainer:David" \
	--info "depends:sms-tool" \
	--script "post-install:$S/post-install" \
	--script "post-upgrade:$S/post-upgrade" \
	--script "pre-deinstall:$S/pre-deinstall" \
	--script "post-deinstall:$S/post-deinstall" \
	--files "$STAGE" \
	--output "$PKG"

if [ -n "$KEY" ]; then
	"$APK" mkpkg --sign-key "$KEY" "$@"
else
	echo "warning: no signing key given, the package is not signed" >&2
	"$APK" mkpkg "$@"
fi

echo "$PKG"
