#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

mkdir -p dist
rm -f dist/squish-extension.zip

# Keep the archive clean: the extension folder sits at the top level, so
# unzipping gives people a single "extension" folder to load unpacked.
zip -r dist/squish-extension.zip extension \
  -x '*.DS_Store' \
  -x '__MACOSX/*' \
  -x '*/.*'

echo "Built dist/squish-extension.zip"

# Firefox wants manifest.json at the root of the archive, both for about:debugging
# (you pick the file directly) and for an addons.mozilla.org upload.
rm -f dist/squish-firefox.zip
( cd extension && zip -r ../dist/squish-firefox.zip . \
    -x '*.DS_Store' \
    -x '__MACOSX/*' \
    -x '*/.*' \
    -x '.*' )

echo "Built dist/squish-firefox.zip"
