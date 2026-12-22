# Mapper performance investigation

Branch: perf/mapper-reuse, based on develop 0fc6133. No push or release.

Reproduce: npm run build && node tools/mapper-perf.cjs
Fixture: 144,815 UTF-8 bytes, 3,000 unique static select statements, one namespace, oracle, 12 sequential calls, always-success SQL engine stub. Median is middle pair average; maximum is reported, not p95. No warmup excluded. These are core timings, not editor latency or SQL engine timings.

| Implementation | Median ms | Maximum ms |
| --- | ---: | ---: |
| Baseline | 248.459 | 283.355 |
| Definition index | 15.445 | 38.453 |
| Index and parsed document reuse | 4.091 | 37.042 |

Index groups definition kind and qualified namespace/id; databaseId precedence and duplicate checks remain inside each group. Parsing reuses matching URI and exact text (stronger invalidation than version alone), at most eight documents, each no larger than 2 Mi UTF-16 units. It benefits the two analyzeAsync passes and subsequent formatting. No SQL engine result caching.

Validation: npm run typecheck passed; MYBATIS_PYTHON=/tmp/mybatis-parser-probe/venv/bin/python npm test passed 23/23 including URI text invalidation, duplicate detection and databaseId regression. Default Python lacks SQLGlot, so its initial run failed. VSIX packaging succeeded (8.7 MB), and macOS VS Code CLI installation into /tmp/mybatis-perf-after-extensions with separate /tmp/mybatis-perf-after-user succeeded; list-extensions reported local-mybatis.mybatis-syntax@0.1.1. User settings were not changed.

Incomplete: baseline VSIX installation and real extension host open/mode-switch/edit/format measurements, CPU and invocation counts, large fixture diagnostic and formatting differential comparison. Workspace findFiles/openTextDocument and config file I/O remain unchanged; they require lifecycle/invalidation tests before caching. Current measurements isolate the definition lookup and parsing costs and do not substantiate end-to-end UI improvement.

## Real macOS Extension Host follow-up

Baseline 0fc6133 and final VSIX (including cache size guard) were packaged and installed in separate /tmp/mybatis-perf-host/{baseline,final}-ext and separate user data directories. Existing installed-extension-as-extensionDevelopmentPath method reused, --extensionTestsPath points to tools/mapper-host-harness.cjs. This is real VS Code Extension Host verification, not normal-window interaction. Runtime was reused unchanged from the earlier locally packaged VSIX. No user settings changed, no push.

Fixture is the earlier 3,000 valid statements plus one deliberately invalid statement, with 50 auxiliary XML files. Five edit bursts of five insertions per launch; three format provider calls. Format returned 18,007 combined provider edits in both versions and identical SHA256 3300330c115582074920963461be6c6d66d9d8fcb951fedc816afdac949a2c23; extension's own output log reported 3,001 edits. Therefore combined provider edits are not attributed solely to this extension. Exactly one diagnostic observed in both versions. Provider results were compared, not visually applied format commands.

Two launches each (second with installed-test-copy-only call counters) yielded:

| Metric | n | Baseline median/max ms | Final median/max ms |
| --- | ---: | ---: | ---: |
| First diagnostic | 2 | 2728.419 / 3115.549 | 3375.462 / 5433.444 |
| Edit burst to diagnostics | 10 | 1487.453 / 1573.631 | 983.623 / 1128.409 |
| Format provider | 6 | 198.208 / 229.891 | 190.262 / 261.234 |

Initial latency did not consistently improve; concurrent host startup and runtime cold-start were not controlled. CPU not measured. These are maxima, not p95. Each launch emitted six nonempty diagnostic completion events (initial plus five bursts); this is a completion count, not proof of all started/cancelled engine invocations.

Call counters inserted only into disposable installed bundles at loadConfig and workspace.findFiles (append one line per call). The second full launch measured baseline six searches and nine configuration loads versus final one search and one load. The packaged VSIX files contain no such instrumentation. Final caches XML URIs until XML create/delete or workspace folder changes; rejected searches clear cache. Settings cache invalidates on mybatis-syntax settings changes, config JSON create/change/delete and folder changes. XML contents remain opened/read each analysis, preserving current contents and cross-file dependencies.

Final checks: TypeScript typecheck, 23 Node tests, Python unittest four dialects, strict mypy all passed with /tmp/mybatis-parser-probe/venv/bin/python. System Python was retried and failed because SQLGlot is absent; virtualenv passed. Evidence JSON files are under docs/mapper-perf-evidence. No claim of CPU improvement or normal-window visual verification.

### Third launch with XML → MyBatis mode switching

Fixture: 144,865 bytes, 3,001 statements and 50 auxiliary XML files. Three launches total per variant; third includes three language-mode round trips. All diagnostic and format checks matched. Aggregated latency (median / maximum ms):

| Metric | n | Baseline | Final |
| --- | ---: | ---: | ---: |
| initial | 3 | 2341.288 / 3115.549 | 1364.294 / 5433.444 |
| editing | 15 | 1479.632 / 1573.631 | 978.185 / 1128.409 |
| format | 9 | 190.103 / 229.891 | 186.541 / 261.234 |
| modeSwitch | 3 | 1404.569 / 1408.223 | 968.339 / 975.703 |

Three launches produced 21 nonempty diagnostic completion events per version: 3 initial + 15 edit bursts + 3 mode switches. No CPU measurement. Two instrumented launches together count baseline 15 searches / 21 config loads and final 2 / 2; first instrumented launch alone is the 6 / 9 versus 1 / 1 comparison above.

## Tail latency follow-up protocol

Sequential alternating baseline/final launches use fresh user-data directories for every launch, same installed bundles and same 3,001-statement / 50-XML fixture. First-diagnostic timing starts after explicitly activating the extension and before openTextDocument/showTextDocument; it ends on the first nonempty diagnostic event for the target URI. This excludes extension activation duration and is not end-to-end app startup. OS caches and Python dynamic library pages are not flushed; background desktop load is uncontrolled. Previous 5.433s was observed while two host startups ran concurrently, so concurrency is a confounder, not a demonstrated cause. No release is justified solely by absence of reproduction.

Sequential alternating results, ten successful launches per variant (all one expected diagnostic):

| Variant | n | Median ms | p95 nearest rank ms | Max ms |
| --- | ---: | ---: | ---: | ---: |
| baseline | 10 | 1590.490 | 1653.442 | 1653.442 |
| final | 10 | 1128.407 | 1211.054 | 1211.054 |

5.433s not reproduced in this protocol. With n=10 nearest-rank p95 equals maximum; this is a small sample. CPU not measured. Stage-level activation/search/load/config/parse/index/Python-start/response/publication timings were not captured, so no specific bottleneck or root cause is established and no corrective change or third candidate build was produced. No develop integration, push, main merge or release was performed, respecting the explicit no-unsubstantiated-release gate. Existing cancellation regression and diagnostic/format equivalence evidence remain applicable; typecheck, 23 Node tests including cancellation, Python unittest and strict mypy were rerun and passed. This investigation is incomplete for causal attribution.

## Phase instrumentation and release decision

Disposable installed bundle phase markers (performance.now, synchronous append only in test copies) captured two host launches started concurrently. Baseline/final ms: activation entry to log setup 0.371/0.351; check start to search result 76.333/67.288; document loading 69.194/51.030; config entry to analyze entry 0.654/0.395; parse/index/request projection before Python invocation 373.222/34.806; Python invocation through completed JSON result receipt 1197.337/601.077; response remapping through publication start 269.781/8.990. Config measurement includes surrounding setup and is not isolated disk syscall latency. Python interval includes spawn, initialization, SQL processing and transport; it does not isolate Python initialization. Activation setup marker is early activation setup, not completion of all registrations. Publication marker is before collection conversion/set; first diagnostic event from harness is its completion boundary. OS caches and simultaneous hosts remain confounders, and 5.433s was not reproduced or causally attributed.

These measurements substantiate indexing/parsing reuse and reducing repeated search/config work already implemented. No additional speculative optimization was added. Existing ten sequential alternating launches per build and matching diagnostics/format tests support release under the revised authorization despite the unreproduced outlier. Timing instrumentation remains outside the packaged source.
