# GitHub Release

main 푸시에서 Node 표준 라이브러리와 git만으로 자동 릴리스합니다.
외부 npm 의존성이 없으므로 릴리스 의존성 공급망 및 취약점 경고를 제거합니다.
feat는 minor, fix/perf는 patch, ! 또는 BREAKING CHANGE는 major입니다.
다른 유형만 있으면 릴리스하지 않으며 최초 버전은 1.0.0입니다.
package.json은 변경하지 않습니다. npm/Marketplace 배포는 포함하지 않습니다.

release-main concurrency로 직렬화하고 최신 main을 체크아웃합니다.
기존 태그 이후 커밋만 분석하여 재실행 중복을 방지합니다.
태그 생성 후 Release API가 실패하면 다음 실행에서 기존 SemVer 태그의
Release 존재를 조회하여 없는 Release를 복구한 다음 새 커밋을 분석합니다.
복구한 Release 본문은 버전명이며 새 Release 본문에는 커밋 제목을 담습니다.
권한 오류는 존재하지 않는 Release로 취급하지 않고 실패시킵니다.

release job만 contents:write를 받습니다. 태그 author/committer는
 github-actions[bot], Release 작성자는 기본 GITHUB_TOKEN의 봇 계정입니다.
PAT, 앱 계정, 별도 사용자 및 이슈/PR 권한은 사용하지 않습니다.
토큰으로 만든 태그/Release는 후속 push/release workflow를 시작하지 않습니다.
추가 배포가 필요하면 같은 workflow에서 실행해야 합니다.
근거: https://docs.github.com/en/actions/concepts/security/github_token

로컬 검증: node --test tools/release/test.cjs
커밋 및 버전 판정, Release 복구 후 중복 방지, 403 실패를 검증합니다.
기존 checks CI의 Linux EBADPLATFORM은 별도 수정 대상입니다.

## VSIX 자산

macos-15 arm64에서 Python 3.11로 태그별 격리 worktree를 빌드합니다.
태그 버전은 RELEASE_VERSION으로 VSIX manifest에 적용하고 소스 manifest는 복원합니다.
기존 업로드 완료 자산은 건너뛰며 누락/중단된 자산은 재빌드하여 교체합니다.
패키징 도입 전 태그는 자산 복구에서 제외합니다. npm 의존성은 잠금 파일로 설치합니다.
현재 구현의 로컬 검증에서는 VSIX 내부 Mach-O arm64 엔진과 Python/SQLGlot 파일을
확인했고 격리된 VS Code extensions 디렉터리에 설치했습니다.
새 main 푸시 및 실제 GitHub 자산 업로드는 수행하지 않았습니다.
