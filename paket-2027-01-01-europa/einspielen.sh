#!/usr/bin/env bash
# Europa-Paket fuer tangokompass.de: erst Sicherung, dann Einspielen, dann Pruefen. Loescht nichts.
set -Eeuo pipefail
trap 'echo; echo "ABBRUCH in Zeile $LINENO: $BASH_COMMAND"; echo "Bitte nichts weiter tun und diese Ausgabe an Claude schicken."' ERR
WURZEL="${1:-$HOME/domains/tangokompass.de}"
BASIS=https://raw.githubusercontent.com/rolandgirards-cmd/tangokompass-pakete/3fd5756f364e6a09dd1dd7f4e3e73387f439c6a4/paket-2027-01-01-europa
ORDNER=paket-2027-01-01-europa
SICHERUNG=sicherung-2027-01-01-vor-europa.tar.gz
cd "$WURZEL"
test -d public_html/termine
mkdir -p "$ORDNER"
echo "1/4 Paket laden"
curl -fsSL -o "$ORDNER/paket.zip" "$BASIS/paket.zip"
curl -fsSL -o "$ORDNER/SHA256SUMS" "$BASIS/SHA256SUMS"
echo "f36cabef21fbb18d360eb10ef4010c8a90f0381316e69fd5fe174080a795de39  $ORDNER/paket.zip" | sha256sum -c -
echo "565a053a01b25931f3cb889b3b408f0d801516f09293af139271bb08e084bec0  $ORDNER/SHA256SUMS" | sha256sum -c -
echo "2/4 Sicherung anlegen"
if [ -e "$SICHERUNG" ]; then
  echo "Sicherung ist schon da und bleibt unveraendert."
else
  tar czf "$SICHERUNG.teil" -C public_html termine lehrersuche data workshops lehrer assets/termine.js lehrende-a-z.html sitemap.xml
  mv -n "$SICHERUNG.teil" "$SICHERUNG"
fi
echo "Dateien in der Sicherung: $(tar tzf "$SICHERUNG" | wc -l)"
ls -l "$SICHERUNG"
echo "3/4 Einspielen"
unzip -oq "$ORDNER/paket.zip" -d public_html
echo "4/4 Pruefen"
cd public_html
sha256sum -c --quiet "../$ORDNER/SHA256SUMS"
ls -l workshops/.htaccess termine/.htaccess tk-seite.php
echo
echo "ALLE 1470 DATEIEN OK"
