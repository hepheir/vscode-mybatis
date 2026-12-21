#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
python3 -m mypy --strict engines/sqlglot/engine.py
python3 -m PyInstaller --noconfirm --onedir --collect-all sqlglot --name mybatis-sqlglot engines/sqlglot/engine.py
