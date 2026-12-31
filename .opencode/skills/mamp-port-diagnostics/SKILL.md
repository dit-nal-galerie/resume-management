---
name: MAMP port diagnostics
description: Diagnose MAMP Apache or MySQL startup and connectivity problems after port changes using safe read-only checks; propose repairs only with explicit approval.
---

# MAMP port diagnostics

Use for MAMP problems after changing ports. Follow the repository's `AGENTS.md`,
especially local development and database safety. Report observations separately
from hypotheses; do not assume that a malformed `Listen` is the cause.

## Read-only diagnosis

1. Establish the OS, MAMP installation and affected service. Identify the actual
   MAMP Apache and MySQL executables, service state, process IDs, executable paths
   and command lines, and the configuration files actually used. Do not assume a
   standard install path or port. Avoid displaying command-line credentials.
2. Inspect MAMP's configured ports, Apache's effective configuration including
   `Listen`, `Include`/`IncludeOptional`, variables and virtual hosts, and MySQL's
   relevant option files and port. Consider generated MAMP configuration and
   whether the GUI may regenerate a file. Compare intended ports with listening
   sockets and their owning PIDs/processes (on Windows, for example,
   `Get-NetTCPConnection -State Listen` and `Get-CimInstance Win32_Process`).
   Distinguish a conflicting listener from the intended MAMP process.
3. Check recent relevant Apache/MAMP and MySQL error logs, with bounded output.
   Redact secrets, tokens, credentials, personal data and sensitive paths or log
   content before reporting; do not dump configuration or environment variables.
   If access, effective configuration or the active file cannot be established,
   report the exact uncertainty rather than guessing.
4. Run Apache's syntax check using the identified MAMP executable and the actual
   main config and server root/flags if needed, not a guessed default. For example
   in PowerShell, after resolving the paths: `& $httpd -t -f $actualConfig`
   (add the actual `-d` and required `-D` flags if applicable). `-t` checks
   syntax; it neither starts Apache nor proves the port is available. If the
   process is stopped and the intended invocation cannot be established, state
   that limitation. Inspect the error and the referenced included file and line.
5. One possible failure is `Listen 8888.0.0.1:8888`, a malformed concatenation.
   Only if observed, identify its source and compare with the intended address
   and port. A valid example is `Listen 127.0.0.1:8888`, but do not assume that
   loopback binding is desired or replace other bindings without confirmation.
   Investigate other syntax errors, port conflicts and log evidence as warranted.

## Approval, preservation and verification

Present the evidence, exact proposed file and minimal change, intended binding,
effects and rollback plan. Before **any** edit, backup, start, stop, restart or
other state-changing action, obtain explicit user consent for the specific
actions and target. A request to diagnose is not consent to repair or start.
If approval is absent, stop at the proposal.

After approval, preserve the original file in a securely stored, uniquely named
backup without overwriting existing files; verify that backup before editing.
Keep permissions and secrets protected. Check for intervening user changes before
editing or restoring; never overwrite them. Make only the approved change, rerun
the same `httpd -t -f` invocation, and do not start if it fails. Start or restart
only if separately covered by the explicit approval. Then check the service
state, actual listening address/port and owning process, relevant fresh logs and,
where appropriate, a local HTTP response. Distinguish syntax success from service
and application health. Report results, remaining blockers and backup location
without exposing sensitive contents.

## Database guardrails

Use MAMP, not a substitute stack. Read `config/dev.json` as the non-secret
reference and use ignored `config/ki.json` with `APP_ENV=ki` for local AI work;
do not modify the user's dev configuration. Determine effective `DB_*` overrides,
including `DB_DATABASE` precedence over `DB_NAME`, for the actual process, not
just a new shell. Do not print credentials. Verify executable, host, port and
database identity before connecting; environment changes in a new process do not
reconfigure already running Apache or Vite.

`bewerbungs1` is the protected recovery source: never write, reset, migrate or
test against it. `bewerbungs_work` is for development and manual checks;
`bewerbungs_test` is separate for tests. These persistent databases are not
automatically deleted. Do not create, drop, reset, import, restore or migrate a
database during diagnosis. For any later authorized operation follow `AGENTS.md`:
confirm the exact target and authorization, inspect SQL for hard-coded database
names and `USE`, and obtain a verified backup where required. If the effective
target is ambiguous, stop. A service start may affect existing databases and
requires explicit approval as above.
