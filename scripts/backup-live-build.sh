#!/usr/bin/env bash
# Back up the live build on the server and check the copy (deploy checklist, step 6,
# docs/guides/deployment.md). Run it from the deploy lane; it runs on the server:
#
#   ssh siggi@kvenno.app 'bash -s' < scripts/backup-live-build.sh
#
# It writes only into ~/backups on the server. The backup's name holds the date and the
# version of the live build it copies. Only "the backup matches the live build" passes.
#
# The PDFs in downloads/ (about 740 MB) are left out, of the copy and of the check: no deploy
# touches them (deploy.js excludes them), so a rollback must not either.
set -euo pipefail

live=${LIVE_BUILD:-/var/www/namsbokasafn-vefur/build}
backups=${BACKUP_DIR:-$HOME/backups}

mkdir -p "$backups"
version=$(grep -oE '[0-9]+' "$live/_app/version.json")
bak="$backups/namsbokasafn-build-$(date +%F)-v$version"

if [ -e "$bak" ]; then
	echo "$bak is there already: checking it"
else
	# The leading slash: only the build's own downloads/, not a folder of that name inside it
	rsync -a --exclude=/downloads/ "$live/" "$bak/"
fi

if [ -d "$live/downloads" ]; then
	echo "left out: downloads/ ($(find "$live/downloads" -type f | wc -l) files), which no deploy touches"
fi
# Every file of a build but those in its downloads/ (a backup from the script's older version may hold them)
files() { (cd "$1" && find . -path ./downloads -prune -o -type f -print0); }
count() { files "$1" | tr -cd '\0' | wc -c; }
sums() { files "$1" | LC_ALL=C sort -z | (cd "$1" && xargs -0 sha256sum); }
echo "files: live $(count "$live"), backup $(count "$bak")"
if diff -q <(sums "$live") <(sums "$bak") >/dev/null; then
	echo "the backup matches the live build: $bak"
else
	echo "STOP: the backup differs from the live build"
	exit 1
fi
