#!/usr/bin/env bash
# Kurse & Milongas mit Laenderauswahl: pruefen, sichern, einspielen, pruefen. Loescht nichts.
set -Eeuo pipefail
trap 'echo; echo "ABBRUCH in Zeile $LINENO: $BASH_COMMAND"; echo "Bitte nichts weiter tun und diese Ausgabe an Claude schicken."' ERR
WURZEL="${1:-$HOME/domains/tangokompass.de}"
BASIS=https://raw.githubusercontent.com/rolandgirards-cmd/tangokompass-pakete/dba83c1cfbedceb506d38c14fc98e83dd3ace52f/paket-2027-01-01-kurse
ORDNER=paket-2027-01-01-kurse
cd "$WURZEL"
mkdir -p "$ORDNER"
echo "1/4 Paket laden"
curl -fsSL -o "$ORDNER/paket.zip" "$BASIS/paket.zip"
curl -fsSL -o "$ORDNER/SHA256SUMS" "$BASIS/SHA256SUMS"
echo "464fd5685735f4b0a87a8a89c1cc9cc97d0b17f6722082859b5a72a0ec034c99  $ORDNER/paket.zip" | sha256sum -c -
echo "29ec5f3e07386fd7b8eba0aaa8cf2c4eddfb50d1aa06730beb7a9f1955539a2c  $ORDNER/SHA256SUMS" | sha256sum -c -
cd public_html
if sha256sum -c --quiet "../$ORDNER/SHA256SUMS" >/dev/null 2>&1; then echo "Schon eingespielt, ALLE 3 DATEIEN OK"; exit 0; fi
echo "2/4 Bisherigen Stand pruefen und sichern"
sha256sum -c - <<'ALT'
d0f372af10f7839087cc8c2f1e70425abc67ffccd7f06d581f7e2809249d74d6  kurse-milongas/index.html
b2e9746f6f196e5b6fccf8e6ab8d76f4bbb6fa94cc92360102193e32c6c99885  assets/angebote.js
3a0e66b4ff8696193eb29c8da7eea0de99dd6cf213e9024c7db1c3e86991a453  data/angebote.js
ALT
for f in kurse-milongas/index.html assets/angebote.js data/angebote.js; do
  test -e "$f.vor-2027-01-01-laender.bak" || cp -p "$f" "$f.vor-2027-01-01-laender.bak"
  ls -l "$f.vor-2027-01-01-laender.bak"
done
echo "3/4 Einspielen"
unzip -oq "../$ORDNER/paket.zip" -d .
echo "4/4 Pruefen"
sha256sum -c "../$ORDNER/SHA256SUMS"
echo
echo "ALLE 3 DATEIEN OK"
