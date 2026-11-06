#!/bin/sh
# Points nginx at the release that RELEASE names, when the container starts, before
# nginx's own entrypoint starts it. The release is /srv/releases/APP/RELEASE: its files in site/,
# and its nginx files, http.conf and server.conf, in nginx/. CONTENT says where its shared folders
# are: mounted, the bucket's assets/ and pyodide/ at /srv, which every release shares, but
# pyodide/ from /opt/mq when the image has it baked in (PYODIDE=baked in build.sh); baked, the
# release's own site/, which holds them. A release that isn't there, or whose pyodide/<h>/ the
# image lacks, stops the container, so Cloud Run never makes its revision Ready.
set -eu

CONTENT=${CONTENT:-mounted}
APP=${APP:-su}
RELEASE=${RELEASE:-}
MQ=/etc/nginx/mq

fail() {
  echo "$0: $*" >&2
  exit 1
}

# A name, with no slash or leading dot, so it stays a folder under /srv/releases
name() {
  case $2 in
    '' | .* | *[!A-Za-z0-9._-]*) fail "$1 must be a name of letters, digits, '.', '_' and '-', not '$2'" ;;
  esac
}

name APP "$APP"
name RELEASE "$RELEASE"
dir=/srv/releases/$APP/$RELEASE
case $CONTENT in
  mounted)
    assets=/srv
    pyodide=/srv
    [ ! -d /opt/mq/pyodide ] || pyodide=/opt/mq
    ;;
  baked)
    assets=$dir/site
    pyodide=$dir/site
    ;;
  *) fail "CONTENT must be mounted or baked, not '$CONTENT'" ;;
esac
[ -f "$dir/site/index.html" ] || fail "no release $RELEASE: $dir/site/index.html is missing"
for file in http.conf server.conf; do
  [ -f "$dir/nginx/$file" ] || fail "the release $RELEASE has no nginx/$file"
done
# The release's Pyodide folder, pyodide/<h>/, which its release.json lists files in. A release
# without one, such as another app's, needs none.
h=$(grep -o '"pyodide/[0-9a-f]\{16\}/' "$dir/site/release.json" 2>/dev/null | head -1 | tr -d '"' || true)
[ -z "$h" ] || [ -d "$pyodide/$h" ] || fail "the release $RELEASE needs $h, which $pyodide lacks"
mkdir -p "$MQ"
cp "$dir/nginx/http.conf" "$dir/nginx/server.conf" "$MQ/"
printf 'root %s/site;\n' "$dir" > "$MQ/root.conf"
printf 'root %s;\n' "$assets" > "$MQ/assets.conf"
printf 'root %s;\n' "$pyodide" > "$MQ/pyodide.conf"
echo "$0: serving $APP's release $RELEASE from $dir ($CONTENT)"
