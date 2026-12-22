#!/bin/sh
set -eu
# Python 環境의 PyInstaller 및 SQLGlot을 사용합니다.
python_bin=${1:-python3}
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
"$python_bin" -m PyInstaller --noconfirm --onedir --collect-all sqlglot --name engine-dir --distpath "$stage/dist" --workpath "$stage/work" --specpath "$stage" engines/sqlglot/engine.py
sh scripts/materialize-runtime.sh "$stage/dist/engine-dir"
