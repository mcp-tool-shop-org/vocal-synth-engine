# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| 1.1.x   | Yes       |
| < 1.1   | No        |

## Reporting a Vulnerability

Please report security vulnerabilities privately via GitHub Security Advisories:

- <https://github.com/mcp-tool-shop-org/vocal-synth-engine/security/advisories/new>

Do not open a public issue for an unpatched vulnerability. You may also contact **64996768+mcp-tool-shop@users.noreply.github.com** if you cannot use GitHub Security Advisories.

Include:
- Description of the vulnerability
- Steps to reproduce
- Version affected
- Potential impact

### Response timeline

| Action | Target |
|--------|--------|
| Acknowledge report | 48 hours |
| Assess severity | 7 days |
| Release fix / coordinated disclosure | 90 days |

## Scope

Vocal Synth Engine is a **deterministic vocal instrument engine** with WebSocket streaming.

- **Data touched:** Audio synthesis (in-memory), WebSocket connections (localhost), WAV file output, score data, voice presets
- **Data NOT touched:** No telemetry, no analytics, no cloud sync, no credentials stored
- **Permissions:** Network: WebSocket server on localhost. Disk: WAV file output to user-specified paths
- **No telemetry** is collected or sent

## Dependency Scanning Policy

- **CI audit threshold:** `npm audit --audit-level=high --omit=dev` runs on every push, PR, and weekly (Monday 06:00 UTC).
- **Blocking severity:** `high` and `critical` block CI. `moderate` and `low` are reported but do not block.
- **Update mechanism:** Dependabot handles grouped npm (weekly), GitHub Actions (monthly), and Docker (monthly) dependency checks.
