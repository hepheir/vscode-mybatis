#!/bin/sh
set -eu
# 깨끗한 임시 디렉터리에서 링크를 실파일로 변환합니다.
source_dir=${1:?PyInstaller onedir 경로가 필요합니다}
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp -RL "$source_dir"/. "$stage"/
rm -rf runtime/darwin-arm64
mkdir -p runtime/darwin-arm64
cp -R "$stage"/. runtime/darwin-arm64/
