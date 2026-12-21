# 구조 설계 및 SQL 파서 실행 검증

2026-12-21 develop README 요구사항 기준 설계입니다. 제품 구현은 아직 없습니다.

## 결정

TypeScript core가 XML·Mapper·동적 SQL·위치·포맷 정책을 소유하고 CLI 및 VS Code는 Adapter로 둡니다. SQL 검사 엔진은 **SQLGlot 28.0.0을 우선 채택**하도록 제안합니다. 네 방언을 동일 엔진으로 처리한 실행 근거가 있고 Oracle을 직접 지원하기 때문입니다. Python 프로세스 배포를 수용하는 조건의 결정이며 성능·패키징 실험 이후 확정합니다. node-sql-parser 5.4.0은 순수 JS 배포에는 유리하지만 Oracle 미지원으로 전체 요구사항을 충족하지 못합니다. 임의 Oracle 문법을 PostgreSQL 모드로 검사하지 않습니다.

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

```mermaid
flowchart TD
  CLI[CLI Adapter] --> Core[TypeScript core]
  VS[VS Code Adapter] --> Core
  Config[공통 설정] --> Core
  Core --> XML[XML CST와 Mapper 색인]
  XML --> Dynamic[동적 SQL 모델과 원문 위치 매핑]
  Dynamic --> Parser[SQLGlot 프로세스 Adapter]
  Dynamic --> Format[SQL Formatter Adapter]
  Parser --> Result[정규화 진단]
  Format --> Edits[원문 텍스트 수정]
  Grammar[TextMate embeddedLanguages] --> VS
```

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

Python 외부 설치를 요구할지 플랫폼별로 번들할지는 미정입니다. VS Code Web에서는 로컬 Python 프로세스를 실행할 수 없으므로 초기 대상은 데스크톱 확장으로 제한하는 제안입니다. 원격 개발에서는 프로세스 실행 호스트를 명시해야 합니다. 네이티브 번들 크기·시작 시간·메모리는 아직 측정하지 않았습니다.

최종 구현 전에는 방언별 JOIN/CTE/DDL/UPSERT/인용/주석/Oracle q-quote·계층 쿼리와 DB 최소 버전별 코퍼스를 확장합니다. XML 오류 복구, 외부 참조, databaseId 대체, include 순환, 동적 분기, 파라미터 속성, 이모지·CRLF·엔티티·CDATA·다른 파일의 위치를 검증합니다. CLI·확장 계약 테스트에서 같은 문서·설정의 진단 위치·메시지 및 포맷 결과를 비교합니다. 포맷 반복 멱등성, 문자열·주석·표현식 보존과 가능하면 MyBatis가 생성한 BoundSql 동등성을 확인합니다. 실제 DB 실행 및 VS Code 강조·문제 이동·저장 시 포맷은 별도 통합 검증입니다.

## 공식 근거

- [node-sql-parser README](https://github.com/taozhi8833998/node-sql-parser): 지원 방언과 includeLocations. Oracle이 공개 지원 목록에 없습니다.
- [SQLGlot 공식 저장소](https://github.com/tobymao/sqlglot): Python 파서·오류 정보·다중 방언. 검증기와 DB 실행 보장이 아님을 주의합니다.
- [SQL Formatter 공식 저장소](https://github.com/sql-formatter-org/sql-formatter): plsql/mysql/postgresql/sqlite 및 formatter 기능.
- [JSqlParser 공식 문서](https://jsqlparser.github.io/JSqlParser/usage.html): Java 객체 트리 기반 사용법. 실행 검증한 후보와 구분합니다.
- [MyBatis 동적 SQL](https://mybatis.org/mybatis-3/dynamic-sql.html), [databaseIdProvider](https://mybatis.org/mybatis-3/configuration.html#databaseIdProvider): 동적 태그와 DB별 선택 규칙.
- [VS Code embedded languages](https://code.visualstudio.com/api/language-extensions/embedded-languages): 내장 언어 scope 및 언어 기능 연결.
- [MyBatis-Spring 호환표](https://mybatis.org/spring/): 2.1은 Java 8+, Spring 5.x, MyBatis 3.5+ 조합.
- [Tomcat 버전 표](https://tomcat.apache.org/whichversion.html): Tomcat 9는 Java 8+ 및 Servlet 4.0 조합.
