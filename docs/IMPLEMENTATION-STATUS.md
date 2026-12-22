# 구현 및 로컬 검증 상태

## 2026-12-22 병합 시점 갱신

공유 설정 검증, 빈 XML 진단, include 확장·순환 및 databaseId별 참조 선택, 보수적 XML 태그 포맷, VS Code `mybatis-syntax.dialect` UI 설정과 열린 Mapper 재진단을 구현했습니다. Oracle/MySQL/PostgreSQL/SQLite를 지원하며 확장 전용 XML 변경은 필요하지 않습니다. `scripts/build-runtime.sh`와 `scripts/materialize-runtime.sh`로 onedir 빌드 및 링크 실파일 복사를 제공합니다.

최신 Node 테스트는 21개, Python unittest는 네 방언 하위 검증을 포함한 1개입니다. 설치 VSIX 테스트 호스트에서 네 방언 전환과 포맷 편집 반환 및 요청 전후 XML 보존을 확인했습니다. 일반 창 시각적 강조와 실제 DB 실행, 다른 플랫폼, 원격 CI는 검증하지 않았습니다. 동적 SQL은 확정 가능한 경로만 검사하며 불확정 구간은 보존합니다. 동기 Python 호출의 에디터 지연 가능성과 장기 프로세스·취소 지원은 남아 있습니다. 바이너리와 임시 검증 보고서는 병합 대상에 넣지 않습니다.

## 최초 구현 당시 기록 (아래 미완료 목록은 당시 기준)

2026-12-21 macOS arm64. 공통 core의 인터페이스와 한계는 packages/core/README.md를 참조합니다. IntelliSense는 후속 범위이며 구현하지 않았습니다.

## 실행 및 산출물

- npm run typecheck / npm run build
- MYBATIS_PYTHON=/absolute/venv/bin/python npm test
- python -m mypy --strict engines/sqlglot/engine.py
- python -m unittest discover -s tests -v
- npm pack --pack-destination artifacts
- npx vsce package --target darwin-arm64 --no-dependencies --allow-missing-repository --skip-license --out artifacts/mybatis-syntax-darwin-arm64.vsix

로컬 artifacts/mybatis-syntax-0.1.0.tgz 및 artifacts/mybatis-syntax-darwin-arm64.vsix를 생성했습니다. 런타임과 artifacts는 Git에 포함하지 않습니다. 런타임은 runtime/darwin-arm64/engine-dir 및 _internal에 배치해야 합니다. 이번에는 이전 PyInstaller 실험 번들을 재사용했습니다. npm이 심볼릭 링크를 누락하여 초기 설치 호출이 실패했고, 링크를 대상 파일/디렉터리 복사본으로 바꾼 후 재패키징하여 해결했습니다. 자동화된 플랫폼 빌드 및 이 평탄화 단계는 아직 제공하지 않습니다.

별도 /tmp/mybatis-install-test에 tarball을 실제 npm install한 뒤 파일 및 디렉터리 lint를 실행했습니다. 정상 0, SQL 오류 1, 없는 파일 2를 확인했습니다. 단일 oracle 방언 설정에서 format --check는 변경 필요 1, --write는 0, 재검사는 0이었습니다. 설정 파일은 cwd/mybatis-syntax.json이며 core Config 형식입니다. CLI 위치 출력은 UTF-16 오프셋입니다.

별도 VS Code user-data-dir/extensions-dir에 VSIX 설치 성공을 확인했습니다. 설치된 확장 디렉터리를 extensionDevelopmentPath로 지정한 실제 확장 테스트 호스트에서 프로그램으로 문서를 열어 네 방언 오류 진단과 포맷 Provider의 수정 반환을 확인했습니다. 증거는 /tmp/mybatis-host-check/result.json입니다. 일반 설치 창만의 활성화는 첫 테스트에서 확장 식별 실패로 확인하지 못했으며 개발/테스트 호스트 결과와 구분합니다. 시각적인 강조 색상·문제 패널 이동·저장 시 포맷은 미검증입니다. Mapper 파일 감지는 *Mapper.xml 및 *.mapper.xml 패턴으로 한정합니다.

Node 핵심 테스트 10/10와 Python 테스트 1/1 모두 성공: 실행한 자동 테스트 기준 11/11=100%입니다. 제품 전체 요구사항 완료율이나 커버리지가 아닙니다. mypy --strict 및 TS strict 통과. CI에 동일 검사를 정의했으나 원격 CI는 실행하지 않았습니다.

## 남은 작업

Windows/Linux/Intel macOS/Remote/웹 및 서명·notarization·오프라인 새 머신은 미검증입니다. 현재 npm manifest는 darwin arm64만 허용합니다. 플랫폼별 선택 패키지 및 CI 릴리스 산출물은 후속 작업입니다. 동적 SQL 전체 경로 검사, include 확장·순환과 DB별 참조 선택, XML 태그 포맷, 완전한 XML 의미 검증, 비동기 장기 엔진 및 에디터 지연 방지, 취소 및 설정 스키마 검증은 미완료입니다. 이번 확장과 CLI는 최소 연결 구현이며 제품 요구사항 전체 완료로 간주하지 않습니다.

## CI 소스 설치와 배포 플랫폼 구분

루트 package.json 및 lockfile의 os/cpu 제한은 소스 개발 의존성 설치까지 차단하므로 제거했습니다. Linux CI에서는 Python 소스 엔진으로 검사하며 macOS arm64 onedir 바이너리를 실행하지 않습니다. 이 변경이 Linux용 런타임 배포 지원을 뜻하지는 않습니다. 플랫폼별 VSIX target과 런타임 경로 선택은 그대로 유지합니다.
