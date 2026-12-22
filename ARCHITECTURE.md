# 구조 설계 및 SQL 파서 실행 검증

2026-12-21 develop README 요구사항 기준 설계와 런타임 실험을 보존한 문서입니다. 아래 다이어그램은 구현 작업 브랜치 `Hepheir/design-mybatis-syntax-architecture`에서 검증한 동작을 반영합니다. 이번 develop 커밋은 이 문서만 변경하며 구현 코드·VSIX를 포함하거나 기능 브랜치를 병합하지 않습니다.

## 결정

TypeScript core가 XML·Mapper·동적 SQL·위치·포맷 정책을 소유하고 CLI 및 VS Code는 Adapter로 둡니다. SQL 검사 엔진은 **SQLGlot 28.0.0을 채택**합니다. 네 방언을 동일 엔진으로 처리한 실행 근거가 있고 Oracle을 직접 지원하기 때문입니다. 사용자 승인에 따라 **플랫폼별 PyInstaller onedir 번들**로 Python 런타임을 함께 배포합니다. 아래 런타임 실험은 macOS arm64 범위의 근거이며 다른 플랫폼 지원 완료를 뜻하지 않습니다. node-sql-parser 5.4.0은 순수 JS 배포에는 유리하지만 Oracle 미지원으로 전체 요구사항을 충족하지 못합니다. 임의 Oracle 문법을 PostgreSQL 모드로 검사하지 않습니다.

SQLGlot의 성공은 DB 실행 가능성 보장이 아닙니다. 관대한 파서이며 DB 스키마·함수·버전 검증도 별개입니다. SQLGlot AST 재출력을 원문 포맷터로 사용하지 않습니다. SQL Formatter 15.6.10을 정적 SQL 포맷 Adapter 후보로 사용하되 원문 보존 검증을 거칩니다.

## 디렉터리와 흐름

```text
packages/
  core/src/
    config/         # 설정 탐색·검증·databaseId 매핑
    source/         # 원문 및 투영 위치 매핑
    xml/            # 원문 보존 CST
    mapper/         # namespace·정의·참조 색인
    dynamic-sql/    # 동적 태그 모델
    dialects/       # 네 방언 Adapter 및 Python 브리지
    lint/
    format/
  cli/
  vscode/{src,syntaxes}/
engines/sqlglot/    # 고정 의존성과 JSON 입출력 프로세스
tests/{fixtures,contract,integration}/
examples/{mappers,spring5-tomcat9,xfdl}/
```

루트 `tests/{fixtures,contract,integration}`에 네 방언·공통·동적 예제를 둡니다. 루트 `examples/mappers/{oracle,mysql,postgresql,sqlite}`, `examples/spring5-tomcat9`, `examples/xfdl`로 실행 예제를 분리합니다.

### 사용자 기능

기존 Mapper를 확장 전용 XML 태그·주석·속성 추가 없이 사용합니다. VS Code 설정 `mybatis-syntax.dialect`는 Oracle(기본값), MySQL, PostgreSQL, SQLite를 선택하며 열린 Mapper 진단과 다음 포맷 요청에 반영됩니다. 표준 `databaseId`와 기존 매핑의 우선 의미는 유지합니다.

```mermaid
flowchart LR
  Developer[개발자] --> Settings[VS Code 방언 설정]
  Developer --> Highlight[구문 강조]
  Developer --> Diagnostics[Mapper 및 SQL 진단]
  Developer --> DocumentFormat[문서 포맷]
  Developer --> SaveFormat[저장 시 포맷]
  Developer --> Lint[CLI 검사]
  Developer --> Check[CLI 포맷 확인]
  Developer --> Write[CLI 포맷 쓰기]
  CI[CI] --> Lint
  CI --> Check
  Settings --> Diagnostics
  Settings --> DocumentFormat
  Settings --> SaveFormat
```

### 구성 요소 역할

아래 이름은 역할을 설명하며 실제 클래스 이름이나 파일별 분할을 뜻하지 않습니다. 공유 Mapper 코어가 분석·원문 위치 매핑·보수적 포맷을 소유합니다. TextMate 강조는 SQL 검사 엔진과 별도로 동작합니다.

```mermaid
classDiagram
  class CLIAdapter
  class VSCodeAdapter
  class SharedMapperCore
  class SQLGlotPythonOnedir
  class SQLFormatter
  class TextMateGrammar
  CLIAdapter --> SharedMapperCore : 검사 및 포맷
  VSCodeAdapter --> SharedMapperCore : 진단 및 편집 요청
  SharedMapperCore --> SQLGlotPythonOnedir : SQL 구문 검사
  SharedMapperCore --> SQLFormatter : 정적 SQL 포맷
  TextMateGrammar --> VSCodeAdapter : 별도 구문 강조 등록
```

### 열린 Mapper의 검사와 포맷

```mermaid
sequenceDiagram
  actor Developer as 개발자
  participant Editor as VS Code
  participant Adapter as VS Code Adapter
  participant Core as 공유 Mapper 코어
  participant Engine as SQLGlot Python onedir
  participant Formatter as SQL Formatter
  alt Mapper 열기
    Developer->>Editor: 기존 Mapper 열기
  else 방언 설정 변경
    Developer->>Editor: mybatis-syntax.dialect 변경
  end
  Editor->>Adapter: 열린 Mapper 분석 요청
  Adapter->>Core: Mapper 문서와 선택 방언 전달
  Core->>Core: XML 및 참조 분석과 SQL 투영
  Core->>Engine: 확정 가능한 SQL 검사
  Engine-->>Core: 구문 결과와 SQL 위치
  Core-->>Adapter: 원문 URI 및 UTF-16 위치 진단
  Adapter-->>Editor: 진단 표시
  alt 문서 포맷
    Developer->>Editor: 문서 포맷 실행
  else 저장 시 포맷 활성화
    Developer->>Editor: 저장
  end
  Editor->>Adapter: 문서 포맷 Provider 요청
  Adapter->>Core: 원문과 방언으로 포맷 요청
  Core->>Formatter: 안전한 정적 SQL 구간 포맷
  Formatter-->>Core: 포맷된 SQL
  Core-->>Adapter: 원문 범위별 텍스트 편집
  Adapter-->>Editor: 편집 반환 및 적용
```

OGNL과 런타임 데이터는 실행하지 않습니다. 불확정 동적 SQL은 검사 생략 경고로 표시하고 안전하지 않은 SQL 포맷 구간은 보존합니다. SQL 파싱 성공은 DB 스키마·함수·버전 또는 실행 성공을 보장하지 않습니다. 구현 브랜치의 설치 확장 호스트 검증은 네 방언 전환, 열린 Mapper 진단, 포맷 편집 반환 및 요청 전후 XML 무변경을 확인했습니다. 포맷 실행 시에는 사용자가 요청한 편집이 적용됩니다. 근거는 해당 브랜치의 `docs/DIALECT-VERIFICATION.md`와 `docs/DIALECT-HOST-RESULT.json`이며 이 develop 문서 커밋에는 포함하지 않습니다.


## 공유 Interface와 실행 환경

core는 `analyze(documents, config)`로 진단을, `format(document, config)`로 텍스트 수정을 반환합니다. 입출력은 URI·문서 버전·UTF-16 범위·규칙 코드·심각도·메시지를 포함합니다. 검사와 포맷은 파일 쓰기를 하지 않습니다. CLI가 파일 탐색·쓰기·출력·종료 코드를, VS Code가 문서 수명·취소·진단 패널·서식 Provider를 담당합니다. 공통 설정 파일과 동일한 기본값을 사용하며 에디터 설정은 동일 설정 모델로 정규화합니다.

CLI는 lint 경로, format --check, format --write를 제공합니다. 제안 종료 코드는 성공 0, 진단 오류 또는 포맷 필요 1, 설정·실행 실패 2입니다. 확장은 변경 문서와 의존 include를 재검사하며 취소된 문서 버전의 결과를 버립니다. 저장 시 포맷은 표준 문서 서식 Provider로 연결합니다.

Python 브리지는 장기 실행 JSON Lines 프로세스로 시작 비용을 분산하고 요청 ID·취소·시간 제한·최대 입력 크기를 둡니다. 프로세스 장애를 SQL 구문 오류로 보고하지 않습니다. TypeScript 쪽에서 진단 문구를 규칙 코드로 정규화해 CLI와 에디터 결과를 일치시킵니다.

## Mapper와 동적 SQL 및 위치

정의 키는 namespace·id·databaseId입니다. 같은 ID의 DB별 정의는 허용하며 같은 변형의 중복은 오류입니다. 공통 SQL은 대상 방언 각각으로 검사하고 databaseId 지정 SQL은 매핑된 방언으로 검사합니다. DB별 정의가 있으면 공통 정의 대신 선택하는 MyBatis 규칙을 적용합니다. resultMap·include는 프로젝트 색인으로 해석하며 외부 파일 누락은 확정된 참조 오류와 구분합니다. include 순환과 확장 한도를 처리합니다.

XML 전체를 SQL 파서에 전달하지 않습니다. CST는 공백·주석·CDATA·엔티티·속성·원래 표현식을 유지합니다. `#{}`는 값 자리임이 확정된 경우에만 합성 파라미터로 투영하고 `${}`는 임의 텍스트 치환이므로 불확정 영역으로 둡니다. OGNL은 실행하지 않습니다. if·choose·trim·where·set·foreach를 별도 모델로 표현하고 확정 가능한 경로만 검사합니다. 조합 폭발이나 런타임 의존 영역은 검사 불가 범위를 표시하며 통과로 간주하지 않습니다.

원문 → 디코딩 SQL → 합성 SQL의 구간 매핑을 보존합니다. 엔티티 길이 변화, CDATA 경계 제거, include의 다른 URI, 합성 파라미터를 모두 추적합니다. 합성 영역 오류는 표현식 또는 태그 범위에 귀속합니다. 내부 범위는 UTF-16 반개구간으로 통일합니다. Python 코드포인트 인덱스는 UTF-16으로 변환해야 하며 SQLGlot의 end는 포함 인덱스입니다. 파서 AST에 모든 노드 위치가 있다는 가정은 금지합니다.

포맷은 확정적인 SQL 구간만 처리하고 문자열·주석·표현식·태그 순서·CDATA를 보존합니다. 안전하지 않은 구간은 원문을 유지하고 이유를 반환합니다. XML mixed content에서 공백 변경도 SQL 토큰 연결과 주석 의미를 바꿀 수 있으므로 일반 XML pretty printer를 무조건 적용하지 않습니다.

## VS Code 및 예제

TextMate XML 문법과 SQL 내장 scope·embeddedLanguages를 재사용해 태그·속성·표현식·본문 SQL·CDATA SQL을 강조합니다. 후속 IntelliSense는 core의 정의·참조 색인과 태그 명세 및 선택 방언 키워드를 Completion Provider로 노출합니다. 초기 필수 기능을 위해 LSP 서버를 추가하지 않습니다.

예제 서버는 Java 8·Spring Framework 5·MyBatis-Spring 2.1·MyBatis 3.5+·Tomcat 9 WAR 구성입니다. Spring Boot 없이 Spring MVC, DataSource, SqlSessionFactoryBean 및 Mapper 스캔을 사용합니다. XFDL Form.transaction → Spring Controller → Service → Mapper → DB 흐름을 문서화합니다. Nexacro 전송 형식과 연동 라이브러리 버전·배포 권한은 미확정이며 JSON과 동일하다고 가정하지 않습니다. 서버 실행은 CLI와 확장의 전제 조건이 아닙니다.

## 실제 실행: 고정 버전 및 결과

실행 환경: macOS, Node 26.7.0, npm 11.19.0, Python venv. Java Runtime은 설치되어 있지 않아 JSqlParser는 실행하지 않았습니다. 아래 표는 DB 접속 없이 파서만 실행한 소규모 smoke test입니다. 정상·오류 판정의 전체 문법 정확도나 처리 속도를 측정한 결과는 아닙니다.

| 방언 | 정상 입력 | node-sql-parser 5.4.0 | SQLGlot 28.0.0 |
|---|---|---|---|
| Oracle | SELECT NVL(name, 'x') FROM users WHERE ROWNUM <= 5 | 미지원 오류 | 성공 |
| MySQL | SELECT `name` FROM users LIMIT 5 | 성공 | 성공 |
| PostgreSQL | SELECT name::text FROM users LIMIT 5 | 성공 | 성공 |
| SQLite | SELECT name FROM users LIMIT 5 | 성공 | 성공 |

오류 입력은 네 방언 모두 `SELECT * FROM WHERE id =`입니다. node-sql-parser는 Oracle에서 미지원, 나머지 세 방언에서 구문 오류를 반환했습니다. SQLGlot은 네 방언 모두 구문 오류(1행 19열 WHERE)를 반환했습니다. node-sql-parser의 오류 시작은 MySQL offset 19/column 20, PostgreSQL·SQLite offset 20/column 21이었습니다. 파서마다 오류 지점은 다를 수 있습니다.

node-sql-parser 정상 AST의 최상위 loc는 MySQL만 존재했고 PostgreSQL·SQLite는 없었습니다. 이것은 하위 노드 위치 전체가 없다는 뜻은 아닙니다. SQLGlot은 네 방언 모두 일부 식별자·리터럴에 start/end metadata를 반환했습니다. Oracle users는 start 27/end 31이었습니다. 원본 XML 역매핑과 이모지·CRLF는 이번 smoke test로 검증하지 않았습니다.

두 파서는 모든 지원 방언에서 `SELECT * FROM users WHERE id = #{id}`와 `<where><if>`가 포함된 원시 동적 입력을 거부했습니다. 이는 정상적인 MyBatis 문서를 SQL 오류로 직접 표시하면 안 된다는 근거입니다.

SQL Formatter는 plsql/mysql/postgresql/sqlite에서 위 오류 SQL을 모두 포맷했습니다. 따라서 린터 대체가 아닙니다. 문자열 `'a  b'`의 내부 공백과 재포맷 멱등성은 네 모드에서 보존되었습니다. `#{id}` 입력은 MySQL만 포맷했고 나머지는 오류였습니다. MySQL의 성공도 전체 MyBatis 표현식 지원의 근거가 아닙니다.

### 재현 명령과 실행 코드

임시 디렉터리에서 실행하며 제품 저장소 의존성은 변경하지 않습니다. 아래 코드와 결과는 문서에 포함한 실행 증거입니다.

```sh
mkdir -p /tmp/mybatis-parser-probe
cd /tmp/mybatis-parser-probe
npm install --save-exact node-sql-parser@5.4.0 sql-formatter@15.6.10
python3 -m venv venv
venv/bin/pip install sqlglot==28.0.0
node probe.cjs > node-results.jsonl
venv/bin/python probe.py > python-results.jsonl
```

`probe.cjs`:
```javascript
const {Parser}=require('node-sql-parser');
for(const [db,s] of [['Oracle','SELECT NVL(name, \'x\') FROM users WHERE ROWNUM <= 5'],['MySQL','SELECT `name` FROM users LIMIT 5'],['Postgresql','SELECT name::text FROM users LIMIT 5'],['Sqlite','SELECT name FROM users LIMIT 5']]) for(const sql of [s,'SELECT * FROM WHERE id =', 'SELECT * FROM users WHERE id = #{id}','SELECT * FROM users <where><if test="id != null">id = #{id}</if></where>']) {try {let a=new Parser().astify(sql,{database:db,parseOptions:{includeLocations:true}}); console.log(JSON.stringify({db,sql,ok:true,loc:a.loc||null}));}catch(e){console.log(JSON.stringify({db,sql,ok:false,error:e.message.slice(0,100),location:e.location||null}));}}
const {format}=require('sql-formatter'); for(const language of ['plsql','mysql','postgresql','sqlite']) for(const sql of ['SELECT * FROM WHERE id =',"select 'a  b' as x from users",'SELECT * FROM users WHERE id = #{id}']) {try{let out=format(sql,{language}); console.log(JSON.stringify({language,sql,out,idempotent:out===format(out,{language})}));}catch(e){console.log(JSON.stringify({language,sql,error:e.message.slice(0,120)}));}}
```

`probe.py`:
```python
import json,sqlglot
from sqlglot.errors import ParseError
for db,s in [('oracle',"SELECT NVL(name, 'x') FROM users WHERE ROWNUM <= 5"),('mysql','SELECT `name` FROM users LIMIT 5'),('postgres','SELECT name::text FROM users LIMIT 5'),('sqlite','SELECT name FROM users LIMIT 5')]:
 for sql in [s,'SELECT * FROM WHERE id =','SELECT * FROM users WHERE id = #{id}','SELECT * FROM users <where><if test="id != null">id = #{id}</if></where>']:
  try:
   a=sqlglot.parse_one(sql,read=db); print(json.dumps(dict(db=db,sql=sql,ok=True,positions=[n.meta for n in a.walk() if n.meta])))
  except Exception as e: print(json.dumps(dict(db=db,sql=sql,ok=False,error=str(e),positions=getattr(e,'errors',None))))
```

## 배포 비교와 남은 검증

| 후보 | TypeScript 연동 | 배포 부담 | 판단 |
|---|---|---|---|
| node-sql-parser 5.4.0 | 프로세스 없이 JS 호출 | npm 번들, 방언별 크기 확인 필요 | 세 방언 대안, Oracle 부족 |
| SQLGlot 28.0.0 | JSON 프로세스 Adapter 필요 | Python 런타임·고정 wheel·플랫폼별 패키징 필요 | 네 방언 공통 검사 우선 추천 |
| JSqlParser | JVM 프로세스 Adapter 필요 | 별도 JVM 또는 번들 JRE와 JAR | 이번 실행 미검증, 채택 근거 부족 |
| SQL Formatter 15.6.10 | JS 직접 호출 | npm 번들 | 정적 구간 포맷 후보, 검사 용도 제외 |

기본 배포는 플랫폼별 onedir 번들로 확정합니다. 사용자 Python+venv는 비교 대상으로 검증했으며 별도 제품 옵션으로 확정하지 않았습니다. VS Code Web에서는 로컬 Python 프로세스를 실행할 수 없으므로 초기 대상은 데스크톱 확장입니다. macOS arm64의 크기·시작 시간은 아래 실험을 참고하며 메모리는 미측정입니다.

최종 구현 전에는 방언별 JOIN/CTE/DDL/UPSERT/인용/주석/Oracle q-quote·계층 쿼리와 DB 최소 버전별 코퍼스를 확장합니다. XML 오류 복구, 외부 참조, databaseId 대체, include 순환, 동적 분기, 파라미터 속성, 이모지·CRLF·엔티티·CDATA·다른 파일의 위치를 검증합니다. CLI·확장 계약 테스트에서 같은 문서·설정의 진단 위치·메시지 및 포맷 결과를 비교합니다. 포맷 반복 멱등성, 문자열·주석·표현식 보존과 가능하면 MyBatis가 생성한 BoundSql 동등성을 확인합니다. 실제 DB 실행 및 VS Code 강조·문제 이동·저장 시 포맷은 별도 통합 검증입니다.

## SQLGlot 런타임 배포 결정과 실험

환경: macOS 26.6.1 Darwin arm64, Python 3.9.6, SQLGlot 28.0.0, PyInstaller 6.17.0, mypy 1.19.0, TypeScript 5.9.3, @types/node 22.10.2. 프로젝트 파일 변경 없음. venv는 앞선 임시 검증 환경을 재사용하여 빌드·mypy 의존성이 함께 포함되므로 79MiB는 순수 사용자 런타임 크기가 아니다. 완전한 전이 의존성 해시 잠금은 이번 실험에서 하지 않았다.

### 실측

PATH=/nonexistent인 자식 프로세스를 Node spawnSync로 호출했다. Oracle SELECT 1은 ok:true, SELECT * FROM WHERE id =는 ok:false를 반환했다. 구문 오류도 JSON 응답 프로토콜이 정상 종료하므로 프로세스 종료 0이며 제품 CLI가 별도 종료 코드를 결정해야 한다.

| 방식 | 디스크 크기 du -sh | 새 프로세스 3회 왕복(ms) | 결과 |
|---|---:|---|---|
| 절대 경로 venv Python | 79MiB (개발 의존성 포함) | 283,258,280 | 성공 |
| PyInstaller onedir | 14MiB | 4239,91,92 | 성공 |
| PyInstaller onefile | 5.5MiB | 3698,3244,3260 | 성공 |
| PATH의 python3 | 해당 없음 | 1,0,0 | ENOENT |

이는 한 머신의 순차 실행 관찰이며 정밀 벤치마크가 아니다. OS 캐시를 통제하지 않았고 첫 실행 비용과 warm 비용을 분리해 제시했다. 압축 npm/VSIX 크기와 네트워크 차단은 측정하지 않았다. PATH에서 Python이 없다는 조건은 Python이 머신에 전혀 설치되지 않은 조건과 다르다. 번들 내부 인터프리터로 동작했고 외부 Python 탐색을 하지 않았다.

### 실제 VS Code 검증

별도 user-data-dir 및 extensions-dir로 개발 확장을 실행했다. extensionKind workspace, activationEvents *의 activate가 onedir를 PATH=/nonexistent로 호출하여 host-result.json에 status:0 및 ok:true/Select를 기록했다. exthost.log에 local-probe.mybatis-runtime-probe 활성화가 기록되었다. 실제 Electron 43.8.6/Node 24.22.1 확장 호스트 실행이며 Node 모의 호출과 구분된다. VSIX 패키징·설치·Marketplace 배포, 사용자 UI 기능은 검증하지 않았다.

### 재현

원 실험 보고서는 `/tmp/mybatis-runtime-probe/REPORT.md`이며 임시 자료는 삭제될 수 있으므로 재현용 소스를 아래에 함께 보존합니다. Python engine은 mypy --strict 통과했고 Node와 확장 TS는 tsc --strict 통과했다.

```sh
mkdir -p /tmp/mybatis-runtime-probe/extension /tmp/mybatis-parser-probe
cd /tmp/mybatis-runtime-probe
python3 -m venv /tmp/mybatis-parser-probe/venv
/tmp/mybatis-parser-probe/venv/bin/pip install sqlglot==28.0.0 pyinstaller==6.17.0 mypy==1.19.0
npm install --save-exact typescript@5.9.3 @types/node@22.10.2
/tmp/mybatis-parser-probe/venv/bin/mypy --strict engine.py
/tmp/mybatis-parser-probe/venv/bin/pyinstaller --noconfirm --onedir --collect-all sqlglot --name engine-dir engine.py
/tmp/mybatis-parser-probe/venv/bin/pyinstaller --noconfirm --onefile --collect-all sqlglot --name engine-one engine.py
node_modules/.bin/tsc --strict --module commonjs --target es2022 --skipLibCheck probe.ts extension/extension.ts
node probe.js
code --new-window --user-data-dir /tmp/mybatis-runtime-probe/code-user --extensions-dir /tmp/mybatis-runtime-probe/code-extensions --extensionDevelopmentPath=/tmp/mybatis-runtime-probe/extension /tmp/mybatis-runtime-probe
cat host-result.json
```

### 권장 및 배포 범위

사용자 승인으로 기본 배포를 플랫폼별 onedir 번들로 확정한다. 설치 후 Python·pip·네트워크에 의존하지 않고 onefile의 반복 추출 비용을 피한다. 에디터에서는 장기 프로세스를 사용해 시작 비용을 분산한다. onefile은 휴대성 대안이나 이번 시작 비용이 크다. 사용자 Python+venv를 향후 고급 옵션으로 제공한다면 명시적인 경로 설정을 허용하고 전용 캐시/venv에 고정 SQLGlot을 설치하며 기존 사용자 환경을 수정하지 않는다. Python 부재·잘못된 버전·venv 생성 실패·wheel 부재를 구분해야 한다. 깨끗한 venv 생성 및 오프라인 wheelhouse 설치는 이번에 미검증이다.

npm은 core와 플랫폼별 런타임 패키지를 나누고 os/cpu (Linux는 libc도 고려) 및 optionalDependencies로 선택하는 안을 권장한다. optional dependency 생략 설치도 가능하므로 런타임 부재를 명확히 진단하고 런타임 설치 때 인터넷 다운로드를 강제하지 않는다. npm tarball 오프라인 설치에는 선택된 런타임 패키지까지 사전 확보해야 한다. 실제 npm pack/install 실험은 하지 않았다.

VSIX는 vsce package --target darwin-arm64 등으로 플랫폼별 런타임을 포함한다. workspace 확장으로 Remote SSH/Container/WSL의 원격 extension host에서 실행하고 원격 OS/아키텍처에 맞는 번들을 선택해야 한다. 로컬 Mac 바이너리를 Linux 원격에 사용하지 않는다. 순수 웹 확장은 child_process 기반 런타임을 실행할 수 없으므로 별도 원격 엔진이 필요하다.

Windows/Linux, Intel Mac, Alpine/musl, Remote SSH/Container/WSL, 오프라인 네트워크 차단, 코드 서명·notarization·Gatekeeper 다운로드 격리, 백신, 읽기 전용 또는 noexec 임시 폴더는 실제 검증하지 않았다. PyInstaller는 해당 OS에서 빌드해야 하며 각 플랫폼 네이티브 CI와 깨끗한 설치 검증이 필요하다. 이번 번들은 배포용 서명 산출물이 아니다.

### 공식 근거

- https://pyinstaller.org/en/stable/operating-mode.html : Python 인터프리터 포함, 외부 Python 불필요, OS별 빌드, onefile 임시 추출. 문서는 현재 stable이며 실험 고정 버전과 구분한다.
- https://code.visualstudio.com/api/working-with-extensions/publishing-extension#platformspecific-extensions : 플랫폼별 VSIX와 target.
- https://code.visualstudio.com/api/advanced-topics/remote-extensions : extensionKind 및 원격 extension host 배치.
- https://docs.npmjs.com/cli/v11/configuring-npm/package-json : os/cpu/libc/optionalDependencies 설정.

### 재현용 소스

아래 경로를 `/tmp/mybatis-runtime-probe` 아래에 저장한 후 위 명령을 실행합니다. 임시 프로토타입이며 제품 구현이 아닙니다.

`engine.py`:

```python
import json
import sys
from typing import Any
import sqlglot

def main() -> None:
    for line in sys.stdin:
        try:
            request: dict[str, Any] = json.loads(line)
            tree = sqlglot.parse_one(str(request['sql']), read=str(request['dialect']))
            print(json.dumps({'ok': True, 'type': type(tree).__name__}), flush=True)
        except Exception as error:
            print(json.dumps({'ok': False, 'error': str(error)}), flush=True)

if __name__ == '__main__':
    main()
```

`probe.ts`:

```typescript
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const base='/tmp/mybatis-runtime-probe';
for(const [name,exe,args] of [
 ['venv','/tmp/mybatis-parser-probe/venv/bin/python',[base+'/engine.py']],
 ['onedir',base+'/dist/engine-dir/engine-dir',[]],
 ['onefile',base+'/dist/engine-one',[]],
 ['missing-python','python3',[base+'/engine.py']]
] as const){
 const times:number[]=[];
 for(let i=0;i<3;i++){
  const start=performance.now();
  const result=spawnSync(exe,[...args],{env:{PATH:'/nonexistent'},input:'{"sql":"SELECT 1","dialect":"oracle"}\n{"sql":"SELECT * FROM WHERE id =","dialect":"oracle"}\n',encoding:'utf8'});
  times.push(Math.round(performance.now()-start));
  if(i===0) console.log(JSON.stringify({name,status:result.status,error:result.error?.message,stdout:result.stdout,stderr:result.stderr}));
 }
 console.log(JSON.stringify({name,milliseconds:times}));
}
```

`extension/package.json`:

```json
{"name":"mybatis-runtime-probe","publisher":"local-probe","version":"0.0.1","engines":{"vscode":"^1.80.0"},"main":"./extension.js","activationEvents":["*"],"extensionKind":["workspace"]}
```

`extension/extension.ts`:

```typescript
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
export function activate():void {
 const r=spawnSync('/tmp/mybatis-runtime-probe/dist/engine-dir/engine-dir',[],{env:{PATH:'/nonexistent'},input:'{"sql":"SELECT 1","dialect":"oracle"}\n',encoding:'utf8'});
 writeFileSync('/tmp/mybatis-runtime-probe/host-result.json',JSON.stringify({status:r.status,stdout:r.stdout,stderr:r.stderr,error:r.error?.message,host:process.versions}));
}
```

## 공식 근거

- [node-sql-parser README](https://github.com/taozhi8833998/node-sql-parser): 지원 방언과 includeLocations. Oracle이 공개 지원 목록에 없습니다.
- [SQLGlot 공식 저장소](https://github.com/tobymao/sqlglot): Python 파서·오류 정보·다중 방언. 검증기와 DB 실행 보장이 아님을 주의합니다.
- [SQL Formatter 공식 저장소](https://github.com/sql-formatter-org/sql-formatter): plsql/mysql/postgresql/sqlite 및 formatter 기능.
- [JSqlParser 공식 문서](https://jsqlparser.github.io/JSqlParser/usage.html): Java 객체 트리 기반 사용법. 실행 검증한 후보와 구분합니다.
- [MyBatis 동적 SQL](https://mybatis.org/mybatis-3/dynamic-sql.html), [databaseIdProvider](https://mybatis.org/mybatis-3/configuration.html#databaseIdProvider): 동적 태그와 DB별 선택 규칙.
- [VS Code embedded languages](https://code.visualstudio.com/api/language-extensions/embedded-languages): 내장 언어 scope 및 언어 기능 연결.
- [MyBatis-Spring 호환표](https://mybatis.org/spring/): 2.1은 Java 8+, Spring 5.x, MyBatis 3.5+ 조합.
- [Tomcat 버전 표](https://tomcat.apache.org/whichversion.html): Tomcat 9는 Java 8+ 및 Servlet 4.0 조합.

## 2026-12-22 자체 리뷰 보완



설정 기본값과 파일 파싱·검증은 core에서 공유하고 각 호스트는 설정 파일 경로와 UI/종료 코드만 결정합니다. 방언마다 달라지는 엔진 동작은 SQLGlot dialect 인자로 위임하며 동일 로직을 네 전략 클래스로 복제하지 않습니다. 포맷터의 Oracle/plsql 및 PostgreSQL/postgresql 이름 매핑만 실제 차이입니다. 빈 XML은 정상 진단으로 반환하며 포맷 편집을 생성하지 않습니다.
