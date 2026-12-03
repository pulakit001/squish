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
