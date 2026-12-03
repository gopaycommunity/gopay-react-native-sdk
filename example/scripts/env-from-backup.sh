#!/bin/sh
# Writes example/.env.local from a properties file with the keys `gopay.demo.baseUrl`,
# `gopay.demo.clientId`, `gopay.demo.shareableKey`, `gopay.demo.clientSecret` and `gopay.demo.goid`
# (`~/.gopay-demo-config-backup/local.properties.<environment>`: a backup of the values the native
# demos read from their own `Local.xcconfig` and `local.properties`), and prints only which keys it
# wrote, never a value. The environment follows from the base URL (empty or the sandbox host is the
# sandbox), as in the native demos.
#
#   example/scripts/env-from-backup.sh sandbox       # or production
#   GOPAY_DEMO_BACKUP_DIR=/elsewhere example/scripts/env-from-backup.sh sandbox
#
# Then build the example again: Expo inlines the values into the JS bundle when it is built.
set -eu

name="${1:-}"
case "$name" in
  sandbox | production) ;;
  *)
    echo "usage: $0 sandbox|production" >&2
    exit 64
    ;;
esac

dir="${GOPAY_DEMO_BACKUP_DIR:-$HOME/.gopay-demo-config-backup}"
source_file="$dir/local.properties.$name"
target="$(cd "$(dirname "$0")/.." && pwd)/.env.local"

if [ ! -f "$source_file" ]; then
  echo "No backup at $source_file" >&2
  exit 66
fi

# The value of a key in the properties file, with the escapes of a properties file undone
# (`\:` `\=` `\\`); empty when the key is missing.
value() {
  sed -n "s/^[[:space:]]*$1[[:space:]]*[=:][[:space:]]*//p" "$source_file" | tail -n 1 |
    sed -e 's/\\\([:=]\)/\1/g' -e 's/\\\\/\\/g' -e 's/[[:space:]]*$//'
}

# A new file, readable by its owner only: umask applies only to a file it creates.
umask 077
rm -f "$target"
{
  printf '%s\n' "# Written by scripts/env-from-backup.sh from local.properties.$name. Ignored by git."
  printf '%s\n' "# Delete it when you are done; the client secret is in it (and in every build made with it)."
  printf '%s\n' "EXPO_PUBLIC_GOPAY_BASE_URL=$(value gopay.demo.baseUrl)"
  printf '%s\n' "EXPO_PUBLIC_GOPAY_CLIENT_ID=$(value gopay.demo.clientId)"
  printf '%s\n' "EXPO_PUBLIC_GOPAY_SHAREABLE_KEY=$(value gopay.demo.shareableKey)"
  printf '%s\n' "EXPO_PUBLIC_GOPAY_CLIENT_SECRET=$(value gopay.demo.clientSecret)"
  printf '%s\n' "EXPO_PUBLIC_GOPAY_GOID=$(value gopay.demo.goid)"
} > "$target"
chmod 600 "$target"

echo "Wrote $target from local.properties.$name:"
grep '^EXPO_PUBLIC_' "$target" | while IFS='=' read -r key rest; do
  if [ -n "$rest" ]; then echo "  $key set"; else echo "  $key EMPTY"; fi
done
if [ "$name" = production ]; then
  echo "PRODUCTION: every payment of a build with this file is real." >&2
fi
