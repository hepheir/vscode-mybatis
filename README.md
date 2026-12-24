# mybatis-syntax

MyBatis Mapper XML과 내장 SQL을 위한 CLI와 VS Code 확장입니다. Oracle, MySQL, PostgreSQL, SQLite의 SQL 방언을 모두 지원합니다.

## 기능 요구사항

| 기능 | 제공 환경 | 요구사항 |
|---|---|---|
| 린터 · 필수 | CLI, VS Code | XML 문법, 중복 문장 정의, 확인 가능한 `resultMap`·`include` 참조 오류를 검사합니다. 같은 문장 ID의 `databaseId`별 정의를 허용하고, 해당 방언에 따라 SQL을 검사합니다. |
| 코드 포맷터 · 필수 | CLI, VS Code | Mapper XML과 내장 SQL을 정리합니다. 동적 SQL 태그 구조, `#{}`·`${}` 표현식, 문자열 값과 쿼리의 의미를 보존합니다. |
| 구문 강조 · 필수 | VS Code | Mapper 태그·속성, 파라미터 표현식, XML 본문과 CDATA 안의 SQL을 구분해 강조합니다. |
| IntelliSense · 후속 | VS Code | Mapper 태그·속성, `resultMap`·`include` 참조, 선택한 DB의 SQL 키워드를 제안합니다. |

CLI와 VS Code는 같은 SQL 방언 설정을 사용합니다. 여러 DB에서 공유하는 SQL과 `databaseId`로 지정한 DB별 SQL을 모두 처리합니다.

## 사용 방식

- CLI는 파일과 디렉터리를 검사하고, 진단 위치와 메시지를 출력합니다. 오류가 있으면 비정상 종료 코드를 반환합니다. 포맷팅은 변경 필요 여부 확인과 파일에 직접 반영하는 방식을 제공합니다.
- VS Code 확장은 편집 중 진단을 표시하고 문제 패널에서 해당 위치로 이동할 수 있게 합니다. 문서 서식 지정과 저장 시 포맷팅을 지원합니다.
- 린터와 포맷터는 CLI와 VS Code에서 처리 로직과 설정을 공유합니다. 동일한 입력과 설정에서 진단 위치·메시지와 포맷팅 결과가 같아야 하며, 포맷팅을 반복해도 결과가 같아야 합니다.

## 연동 예제

Java 8, Spring Framework 5, Tomcat 9를 사용합니다. 서버는 Spring Boot 없이 구성합니다. 예제는 XFDL의 `Form.transaction()`에서 Spring 서버를 거쳐 MyBatis Mapper XML과 DB로 이어지는 흐름을 보여줍니다. CLI와 VS Code 확장은 예제 서버를 실행하지 않아도 사용할 수 있어야 합니다.

## 미정 사항

DB별 최소 지원 버전, CLI 설치 방식과 VS Code Marketplace 배포 여부는 미정입니다.

## 완료 기준

Oracle, MySQL, PostgreSQL, SQLite 각각의 Mapper 예제로 구문 강조, 진단과 포맷팅을 확인합니다. 공통 SQL과 같은 ID를 가진 DB별 SQL을 함께 검증합니다.

## 참고 문서

- [MyBatis Mapper XML](https://mybatis.org/mybatis-3/sqlmap-xml.html)
- [MyBatis 다중 DB 설정](https://mybatis.org/mybatis-3/configuration#databaseIdProvider)
- [MyBatis-Spring 설정](https://mybatis.org/spring/factorybean.html)

VS Code 설정의 **MyBatis Syntax › Dialect** (`mybatis-syntax.dialect`)에서 Oracle(기본값), MySQL, PostgreSQL, SQLite를 선택합니다. 열린 Mapper의 진단과 다음 포맷 요청에 즉시 반영되며 XML 수정은 필요하지 않습니다. 기존 `databaseId`와 `mybatis-syntax.json`의 `databaseIds` 매핑은 계속 우선 적용됩니다.

## develop 소스 한 명령 설치 (macOS Apple Silicon)

필수: macOS arm64, Git, Node.js 22+ 및 npm, Python 3.9+ (`venv`/pip 포함), VS Code의 `code` CLI, 인터넷 연결. VS Code에서 `Shell Command: Install 'code' command in PATH`를 먼저 실행합니다. Intel Mac/Windows/Linux/Remote 환경은 지원하지 않습니다.

```sh
curl -fsSL https://raw.githubusercontent.com/hepheir/vscode-mybatis/develop/scripts/install-develop.sh | sh
```

이 명령은 현재 develop 소스를 실행합니다. 실행 전 스크립트를 검토하려면 URL을 파일로 내려받아 확인한 뒤 `sh 파일명`으로 실행하세요. 임시 clone과 Python 가상환경에서 `npm ci` 및 기존 onedir 런타임/VSIX 패키징을 실행하며 실제 clone 커밋 SHA를 출력합니다. 빌드가 성공한 다음에만 `code --install-extension --force`를 호출합니다. 사용자 체크아웃은 사용하지 않으며 종료·실패 시 임시 clone/가상환경을 정리합니다. 빌드 실패는 기존 확장을 변경하지 않습니다. 마지막 설치 명령 자체의 중단/오류 복구는 VS Code CLI에 따르며 기존 확장을 먼저 삭제하지 않습니다.

격리 검증 또는 별도 프로필 설치:

```sh
curl -fsSL https://raw.githubusercontent.com/hepheir/vscode-mybatis/develop/scripts/install-develop.sh | sh -s -- --user-data-dir /tmp/mybatis-install-user --extensions-dir /tmp/mybatis-install-extensions
```

추가 인수는 VS Code CLI에 그대로 전달합니다. 반복 실행 시 같은 확장을 다시 설치합니다. 테스트용 `MYBATIS_REPOSITORY` 환경변수로 저장소 clone 주소를 지정할 수 있으나 브랜치는 항상 develop입니다. Node/Python 의존성은 임시 경로에만 설치합니다.

## 설치 (macOS Apple Silicon)

배포 지원 대상은 macOS arm64의 로컬 VS Code입니다. Intel Mac, Windows,
Linux 및 Remote SSH/컨테이너 실행은 아직 지원하지 않습니다.
[GitHub Releases](https://github.com/hepheir/vscode-mybatis/releases)에서
`mybatis-syntax-VERSION-darwin-arm64.vsix` 자산이 있는 버전을 다운로드하세요.
기존 v1.0.0에는 VSIX가 없으며 다음 자동 릴리스부터 첨부됩니다.
VS Code 확장 보기의 `…` → `Install from VSIX…`에서 파일을 선택하거나
`code --install-extension ./mybatis-syntax-VERSION-darwin-arm64.vsix`를 실행합니다.
Python과 SQLGlot onedir 런타임이 포함되어 별도 Python 설치가 필요 없습니다.

CLI는 소스에서 설치합니다(macOS arm64, Node.js 22+, Python 3.11 필요).

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r engines/sqlglot/requirements.txt
PYTHON=.venv/bin/python npm run package:vsix
npm install -g .
mybatis-syntax lint ./mappers
```

개발용 VSIX는 `npm run package:vsix`로 `artifacts/`에 생성합니다.
Python 가상환경을 사용한다면 위와 같이 PYTHON을 지정하세요.
main 자동 릴리스는 태그 버전을 VSIX 내부 manifest에도 적용합니다.
재실행 시 이미 업로드된 동일 이름 자산은 유지하고 누락 자산만 복구합니다.

공식 안내: [VSIX 패키징](https://code.visualstudio.com/api/working-with-extensions/publishing-extension),
[VSIX 설치](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace),
[GitHub arm64 러너](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).

## 문제 해결 로그

VS Code의 **보기 → 출력(Output)**에서 **MyBatis Syntax** 채널을 선택하세요.
활성화 및 번들 런타임 상태, 포맷 실행과 편집 수·변경 없음, 실패를 확인할 수 있습니다.
진단 실행·취소와 소요 시간은 Debug 수준에만 기록하여 평소 편집 로그를 줄입니다.
명령 팔레트의 **Developer: Set Log Level...**에서 **MyBatis Syntax**를 선택하고
**Debug**로 변경해 재현한 뒤, 확인이 끝나면 **Info**로 되돌리세요.
SQL/XML 원문, 파일 경로와 원문을 포함할 수 있는 예외 상세는 기록하지 않습니다.
공식 API: https://code.visualstudio.com/api/references/vscode-api#LogOutputChannel
