# SQL keyword options and dialect command follow-up

SQL formatter 15.6.10 native keywordCase option is reused, with upper (default), lower, preserve. No string replacement or identifier case rewriting. Existing conservative formatter skips unsafe/comment/hint/entity-containing fragments and leaves unsupported dynamic regions intact; casing only applies to SQL the formatter already supports. databaseId still selects each statement's dialect before the document dialect.

VS Code Settings UI/schema and settings.json expose resource settings:

```json
{
  "mybatis-syntax.dialect": "mysql",
  "mybatis-syntax.keywordCase": "upper"
}
```

Explicit VS Code folder > workspace > user keywordCase overrides project JSON keywordCase; absent an explicit VS Code override, JSON value wins, then upper. Dialect remains VS Code effective dialect (default oracle), databaseId map comes from JSON. Active Mapper folder config is mybatis-syntax.json. CLI reads mybatis-syntax.json from current working directory:

```json
{"dialects":["mysql"],"databaseIds":{"oracle":"oracle"},"keywordCase":"preserve"}
```

JSON still requires dialects and databaseIds. Invalid keywordCase fails config loading. Settings changes invalidate LSP configuration without restart. XML Prettier is independent and uses fixed strict whitespace/attribute options; this implementation does not load .prettierrc or expose arbitrary Prettier configuration. SQL keywordCase does not change XML tags/attributes.

Strict typecheck and 32 Node tests passed, including core/default modes, idempotence, identifiers, strings and parameter retention; previous mixed content, comments, hints, CDATA and entity protection tests retained. CLI three actual write/check runs for upper/lower/preserve passed; evidence cli.json. Local VSIX 0.1.1 repackaged and installed into /tmp/mybatis-final-options/extensions.

Actual installed VSIX Extension Host used registered mybatis-syntax.selectSqlDialect; only its showQuickPick call boundary in the disposable installed client bundle was replaced by a controlled return callback. All configuration writes, events, LSP processes/requests and formatting were real. Oracle initial diagnostics=2; choose MySQL folder scope => 1 remaining Oracle databaseId diagnostic without restart. Cancel preserves settings.json bytes. Untitled Mapper without folder writes user sqlite. Current MySQL selection is marked in captured Quick Pick items. Final host settings.json directly edited each keywordCase; real editor.action.formatDocument and format-on-save produced correct cases, preserved backtick identifiers and saved identical disk/document output. All assertions passed. Host closed its own window using workbench.action.closeWindow; process listing confirmed no remaining processes with this task's exact temp profile or prior mybatis-dialect-host profile. Normal user windows/settings were not modified.

GUI versus automation: actual visible palette click/selection and Settings UI click were not performed. CUA could access only the normal Welcome process, with no macOS PID selector. This is boundary-controlled actual Extension Host evidence, not GUI evidence. Schema allows both UI and direct JSON editing, but UI editing itself remains unverified. Because release approval requires those GUI checks or successful recovery, no merge/push/release was performed. Host evidence, output log and replay harness are included; paths require disposable install/fixture setup. Keyword mail was explicitly confirmed by coordinator before implementation.

## GUI verification resolved

Follow-up actual CUA GUI verification succeeded in named isolated profile within the primary VS Code app process. See docs/gui-evidence/verification.md and saved settings/document. Previous GUI-unverified release gate is resolved; preceding notes describe the earlier attempt.
