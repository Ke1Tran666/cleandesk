# Security & Data Safety Policy

CleanDesk operates directly on your local filesystem. We treat accidental deletion or unsafe path traversal as a critical security vulnerability.

## Built-in Safety Guarantees

- **Trash by default:** All cleanup actions move targets to your OS Trash / Recycle Bin unless you explicitly opt into permanent deletion.
- **Hardcoded protected blocklist:** System directories, home directory roots, `.git`, `.ssh`, and `.gnupg` cannot be deleted even if requested by the UI layer.
- **No symlink or NTFS junction traversal:** Symbolic links and reparse points are never followed into external paths.
- **100% local-first:** No telemetry, analytics, or file metadata ever leaves your machine.

## Reporting a Vulnerability

If you discover a path traversal bug, unsafe cleanup rule, or unintended deletion behavior:

1. **Do not** open a public issue with exploit details.
2. Report privately via GitHub Security Advisories on this repository.
3. Include your OS version, CleanDesk version, affected path pattern, and reproduction steps.
