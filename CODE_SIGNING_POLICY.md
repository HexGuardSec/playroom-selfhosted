# Code signing policy

Free code signing for the Windows program `Playroom.exe` will be provided by the [SignPath Foundation](https://signpath.org), with a certificate issued by SignPath Foundation.

## What is signed

Only `Playroom.exe`, the small launcher of the portable Windows version. It is built from `portable/windows/Playroom.cs` in this repository, on GitHub-hosted runners (`.github/workflows/portable.yml`). Nothing else is signed: the Node.js runtime in the archive is the unmodified official build, already signed by the OpenJS Foundation.

## Roles

- **Author, reviewer and approver:** HexGuard ([@HexGuardSec](https://github.com/HexGuardSec)), maintainer. Each signing request is approved by hand. Multi-factor authentication is required on GitHub and SignPath.

## Privacy

Playroom does not collect or send data about you or your collection. Its only network calls are the ones you configure (platform connectors) and the check for a new version on GitHub, which you can disable. See [PRIVACY.md](PRIVACY.md).

## Reporting a problem

Open an issue on this repository. For a security problem, follow [SECURITY.md](SECURITY.md).
