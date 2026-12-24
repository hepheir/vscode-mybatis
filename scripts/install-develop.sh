#!/bin/sh
set -eu
# Build in a disposable clone. Arguments are forwarded only to VS Code's CLI.
for command in git node npm python3 code; do
 command -v "$command" >/dev/null 2>&1 || { echo "Required command missing: $command" >&2; exit 1; }
done
[ "$(uname -s)-$(uname -m)" = Darwin-arm64 ] || { echo 'Only macOS arm64 is supported.' >&2; exit 1; }
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)' || { echo 'Node.js 22+ is required.' >&2; exit 1; }
python3 -c 'import sys,venv; assert sys.version_info >= (3,9)' || { echo 'Python 3.9+ with venv is required.' >&2; exit 1; }
stage=$(mktemp -d "${TMPDIR:-/tmp}/mybatis-install.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
repository=${MYBATIS_REPOSITORY:-https://github.com/hepheir/vscode-mybatis.git}
git clone --depth 1 --branch develop --single-branch "$repository" "$stage/source"
cd "$stage/source"
printf 'Installing MyBatis Syntax from develop commit: %s\n' "$(git rev-parse HEAD)"
npm ci
python3 -m venv "$stage/python"
"$stage/python/bin/python" -m pip install --disable-pip-version-check -r engines/sqlglot/requirements.txt
PYTHON="$stage/python/bin/python" npm run package:vsix
version=$(node -p 'require("./package.json").version')
vsix="$stage/source/artifacts/mybatis-syntax-$version-darwin-arm64.vsix"
[ -s "$vsix" ] || { echo 'VSIX packaging produced no artifact.' >&2; exit 1; }
# No installed extension is touched before all build steps succeed.
code --install-extension "$vsix" --force "$@"
printf 'Installed MyBatis Syntax from commit %s\n' "$(git rev-parse HEAD)"
