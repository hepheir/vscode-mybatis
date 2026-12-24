# Select SQL Dialect

Command Palette entry: MyBatis: Select SQL Dialect (mybatis-syntax.selectSqlDialect). Choices derive from manifest enum/labels, filtered by common defaultConfig dialect support; current effective selection is marked. With an active MyBatis document in a workspace folder it writes mybatis-syntax.dialect to WorkspaceFolder; without that folder it writes Global. Escape/cancel writes nothing. Existing direct settings edits and databaseId precedence are unchanged. Existing configuration listener invalidates cache and notifies the LSP without restarting.

Official API reference consulted: https://code.visualstudio.com/api/references/vscode-api.md (showQuickPick, WorkspaceConfiguration.update and ConfigurationTarget). Strict typecheck and command tests cover current choice, selection, cancellation and folder/global targets. Existing SQL/LSP tests remain in suite.

Local VSIX 0.1.1 packaged and installed in /tmp/mybatis-dialect-host/extensions; actual VS Code test host opened DialectMapper.xml and recorded default Oracle diagnostics/format provider observations in docs/dialect-evidence/host.json. Actual palette selection/cancellation and runtime settings transition were NOT verified: native CUA binding for com.microsoft.VSCode selected the existing normal Welcome process; Window menu exposed only Welcome, not the separate isolated process, and this API provides no macOS PID/window binding. No settings or actions were applied in that ordinary user window. Mocked command tests are not substituted for actual UI proof. Host fixture includes an explicit Oracle databaseId statement, but no UI dialect change was exercised.

Follow-up: actual installed Extension Host registered-command selection/cancel/folder/user scope and no-restart LSP diagnosis/format verification now passed with Quick Pick return boundary controlled. See docs/SQL-KEYWORD-OPTIONS.md and docs/keyword-evidence/host.json. This still does not claim actual visible palette interaction.

Actual visible palette selection/cancel now verified after opening a named isolated profile window in the primary app process. See docs/gui-evidence/verification.md.
