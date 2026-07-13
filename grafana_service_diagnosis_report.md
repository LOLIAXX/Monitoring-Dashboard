# Grafana Service Diagnosis Report

## 1. Service state

`Grafana` is installed as a Windows service and is currently stuck in:

```text
Status: Paused
State: PAUSED
PID: 6984
```

The service is stoppable and pausable. After one clean stop/start cycle, it returned to `Paused`.

## 2. Service executable/path/config

Windows service binary:

```text
C:\Program Files\GrafanaLabs\svc-13.0.1.01\nssm.exe
```

The service is managed by NSSM. NSSM parameters show the wrapped Grafana application:

```text
AppDirectory:  C:\Program Files\GrafanaLabs\grafana
Application:   C:\Program Files\GrafanaLabs\grafana\bin\grafana.exe
AppParameters: server
AppStdout:     grafana-service.log
AppStderr:     grafana-service.log
```

Grafana loaded this config during startup:

```text
C:\Program Files\GrafanaLabs\grafana\conf\defaults.ini
```

`custom.ini` was checked and does not exist:

```text
C:\Program Files\GrafanaLabs\grafana\conf\custom.ini
```

## 3. Service account

The Grafana service runs as:

```text
LocalSystem
```

## 4. Exit code

Windows service wrapper state:

```text
Win32 exit code: 0
Service exit code: 0
```

NSSM Application Event Log entries show the wrapped Grafana process exits with:

```text
return code 1
```

## 5. Port 3000 status

No listener was found on:

```text
3000
3001
3002
```

Port `3000` is not blocked by another process. Grafana exits before binding the HTTP port.

## 6. Grafana log path

Newest Grafana log:

```text
C:\Program Files\GrafanaLabs\grafana\data\log\grafana.log
```

Other historical logs were found under backup data directories, but the active newest log above contains the current failure.

No `grafana.log` was found under:

```text
C:\ProgramData\GrafanaLabs
```

## 7. Last relevant log errors

The active Grafana log repeatedly shows startup followed by this error:

```text
logger=rendering level=error msg="Using the default [rendering]renderer_token is not allowed for production settings, set it to another value. Read more at https://grafana.com/docs/grafana/latest/setup-grafana/image-rendering/#security"
```

The exact broken setting in `defaults.ini` is:

```ini
[rendering]
renderer_token = -
```

Grafana is running in:

```text
App mode production
```

In production mode, Grafana 13 refuses to start with the default rendering token.

There is also a warning about database file permissions:

```text
SQLite database file has broader permissions than it should
path="C:\Program Files\GrafanaLabs\grafana\data\grafana.db"
mode=-rw-rw-rw-
expected=-rw-r-----
```

That warning is not the startup blocker. The process continues past database migration and exits at the rendering token error.

## 8. Windows Event Viewer errors

Application log entries from provider `nssm` show:

```text
Program C:\Program Files\GrafanaLabs\grafana\bin\grafana.exe for service Grafana exited with return code 1.
Service Grafana action for exit code 1 is Restart.
Service Grafana ran for less than 1500 milliseconds. Restart will be delayed.
Failed to read output for service Grafana. ReadFile(): The pipe has been ended.
```

System Service Control Manager entries for Grafana were not returned in the checked recent event window.

## 9. Manual startup result

Manual foreground startup was run from:

```text
C:\Program Files\GrafanaLabs\grafana
```

Command used:

```powershell
& "C:\Program Files\GrafanaLabs\grafana\bin\grafana.exe" server
```

Result:

```text
Error: failed to start rendering service: Using the default [rendering]renderer_token is not allowed for production settings, set it to another value.
```

This reproduces the same root cause outside the Windows service wrapper.

## 10. Root cause

Grafana is not starting because the production-mode Grafana 13 process rejects the default rendering token:

```ini
[rendering]
renderer_token = -
```

The service appears stuck in `Paused` because NSSM remains running as the service wrapper while the wrapped Grafana executable exits quickly with code `1` and NSSM backs off restart attempts.

This is not a port conflict.

This is not a missing executable.

This is not a database migration failure.

## 11. Recommended safe fix

Use an administrator PowerShell or an elevated editor because the config is under:

```text
C:\Program Files\GrafanaLabs\grafana\conf
```

Recommended safe fix:

1. Do not edit `defaults.ini` directly.
2. Create or update `custom.ini` with a non-default rendering token override.
3. Restart the Grafana service once.

Example setting shape:

```ini
[rendering]
renderer_token = <strong-random-non-default-value>
```

An alternative is to set the equivalent Grafana environment variable for the service:

```text
GF_RENDERING_RENDERER_TOKEN=<strong-random-non-default-value>
```

Either fix requires admin permission because it changes service/config state under Program Files or the Windows service environment.

## 12. Diagnosis-only confirmation

No dashboards were changed.

No data sources were changed.

No database files were edited.

No Grafana config files were modified during the diagnosis-only phase.

No files were deleted.

Nothing was committed or pushed.

## 13. Safe startup fix applied

The safe rendering token fix was applied on 2026-07-01.

`custom.ini` existed before the fix:

```text
False
```

Backup created:

```text
No. There was no existing custom.ini to back up.
```

The generated rendering token length was verified without printing the token:

```text
44
```

`custom.ini` now contains:

```ini
[rendering]
renderer_token = <set, value intentionally not printed>
```

`defaults.ini` was not edited.

## 14. Post-fix service and health result

Grafana service final status:

```text
Running
```

Service Control Manager state:

```text
STATE: RUNNING
PID: 48424
WIN32_EXIT_CODE: 0
SERVICE_EXIT_CODE: 0
```

Health check:

```json
{
  "database": "ok",
  "version": "13.0.1+security-01",
  "commit": "9bbe672d1"
}
```

Port `3000` listener:

```text
LocalAddress: ::
LocalPort: 3000
State: Listen
OwningProcess: 23400
```

## 15. Post-fix confirmation

No dashboards were changed.

No data sources were changed.

No database files were edited.

No files were deleted.

No Grafana uninstall or reinstall was performed.

No secrets were printed.

Nothing was committed or pushed.
