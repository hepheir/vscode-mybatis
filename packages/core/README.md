# 공유 core 구현 상태

`src/index.ts`의 공개 함수:

- `analyze(documents, config, engine): Diagnostic[]`: 프로젝트 문서 전체를 받아 XML·정의·참조 및 SQL 진단을 반환합니다. 파일 쓰기 없이 UTF-16 반개구간 위치를 반환합니다.
- `format(document, config): {edits, diagnostics}` 및 `applyEdits(text, edits)`: 정적 SQL 구간만 포맷합니다.
- `pythonEngine(executable, script?)`: Python 스크립트 또는 onedir 실행 파일을 동기 JSON 프로토콜로 호출합니다. 실패 시 예외를 던지며 SQL 오류와 구분합니다.

설정: `dialects`에 공통 SQL 대상 방언을, `databaseIds`에 databaseId별 방언을 지정합니다. 방언은 oracle/mysql/postgres/sqlite입니다. 설정 파일 탐색은 후속 Adapter 책임입니다.

## 검증

```sh
npm ci
npm run typecheck
MYBATIS_PYTHON=/absolute/path/to/venv/bin/python npm test
/path/to/venv/bin/mypy --strict engines/sqlglot/engine.py
/path/to/venv/bin/python -m unittest discover -s tests -v
```

2026-12-21 로컬 macOS arm64에서 TS strict 빌드와 핵심 Node 테스트 10/10 및 Python mypy strict 통과를 확인했습니다. 네 방언 실제 프로세스 검사를 포함합니다. 이는 제품 전체 요구사항 통과율 또는 커버리지 수치가 아닙니다.

## 보수적인 처리와 남은 범위

동적 자식 태그·`${}`·XML 주석이 있는 SQL은 unchecked-sql 경고와 함께 검사하지 않습니다. include 참조 존재는 확인하지만 SQL 확장·순환과 databaseId별 참조의 실제 선택 가능성은 아직 검사하지 않습니다. 정적 값 자리의 `#{}`는 `?`로 투영합니다. 문자열·주석 내부와 문맥별 표현식 분석은 추가해야 하므로 임의 SQL에서 이 투영을 완전한 MyBatis 처리로 간주하면 안 됩니다.

XML은 @xml-tools/parser CST 및 원문 오프셋을 사용하고 닫는 태그 일치를 보완합니다. 모든 XML well-formedness 규칙과 외부 DTD·사용자 엔티티를 지원한다고 보장하지 않습니다. 표준 엔티티와 숫자 참조, CDATA를 SQL로 투영하며 원문 위치로 역매핑합니다. 파서 오류 위치는 SQLGlot의 보고 열을 사용합니다.

포맷터는 동적 태그·표현식·엔티티·CDATA·주석을 포함한 문장을 변경하지 않습니다. 공통 SQL은 대상 방언이 하나인 경우에만 포맷합니다. XML 태그 들여쓰기 포맷은 미구현입니다. SQL Formatter의 성공은 구문 유효성을 보장하지 않습니다.

다음 단계는 설정 검증, 비동기 장기 프로세스·취소, include 확장과 문맥별 파라미터 투영, XML 포맷, CLI·VS Code 연결, onedir 패키징·실제 설치·CI 검증입니다. 현재 동기 호출은 에디터 메인 루프에서 직접 사용하면 안 됩니다. Windows/Linux 및 Remote 미검증입니다.
