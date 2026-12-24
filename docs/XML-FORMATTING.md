# XML and SQL formatting

Branch feat/xml-prettier-format, based on develop 3b93656. No push or release.

CLI format and VS Code document formatter now await common formatDocument: Prettier 3.10.3 standalone + XML plugin 3.4.2 first, existing dialect-aware SQL formatter second. Existing synchronous format remains available as the conservative SQL stage. Strict XML whitespace sensitivity is used. Direct mapper child bodies are replaced with collision-checked opaque markers and restored byte-for-byte before SQL formatting, so mixed SQL/dynamic-tag boundaries cannot be rewritten by Prettier. This deliberately limits XML layout changes within statements; it does not reindent all nested dynamic XML. Existing conservative SQL handling skips comments, hints and entity-containing SQL and preserves uncertain dynamic SQL. CDATA wrappers remain intact; safe leaf SQL inside CDATA may be formatted. Malformed XML/plugin failure returns no edits with an error diagnostic, and CLI does not write that document.

Validation: TypeScript strict typecheck and 29 Node tests passed. Added static/dynamic/CDATA/entity/comment/hint/foreach/substitution coverage, repeated formatting idempotence, parameter sequence checks and representative expanded SQL comparison through the existing analyzer (literal true branch). This is not a JVM MyBatis integration test and does not evaluate arbitrary OGNL or execute actual JDBC bindings. CLI --write then --check exited zero on the same large fixture. Node 22+ is required; XML plugin is ESM, bundled into the extension, and loaded through Node ESM interoperability by the CLI.

Real macOS VS Code: installed public v1.2.1 and final local VSIX 0.1.1 (8.75 MB) into distinct /tmp/mybatis-xml-host/{before,after}-ext, with independent user data. Installed-extension-as-development-test-host method reused. Fixture 144865 UTF-8 bytes / 3001 SQL statements. Three repetitions each restore identical original text, invoke editor.action.formatDocument, save, assert disk/document identity and 3001 select tags, check binding sequence, then invoke format again and assert exact document equality. Both runs passed. No normal user settings changed. Harness at tools/xml-format-host.cjs; JSON evidence in docs/xml-format-evidence.

| Actual format command, including document edit application | Median ms | Maximum ms |
| --- | ---: | ---: |
| Public v1.2.1 | 210.095 | 364.424 |
| XML + SQL | 605.492 | 732.513 |

Last idempotent command took 234.940ms baseline / 544.299ms new. These are three-sample maximum values, not p95. CPU not measured. The XML stage costs additional time; this change is a formatting capability addition, not a speed improvement. Output hashes differ because the XML stage changes outer document layout/trailing newline; both preserve statement counts and pass idempotence. This host fixture contains no parameter bindings, so nonempty binding order evidence is supplied by the unit fixtures, not the large-host fixture. Runtime SQL equivalence is limited to the representative supported analyzer projection fixtures. No unsupported claim of complete MyBatis semantic equivalence.
