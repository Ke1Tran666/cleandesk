# Privacy Policy — CleanDesk

**Last updated:** December 2026

CleanDesk is a local-first, open-source desktop utility for scanning and reclaiming disk space. Your privacy is a core design principle.

## 1. Data Collection

CleanDesk **does not collect, store, transmit, or sell** any personal information, telemetry, analytics, crash reports, or file/directory metadata.

- All disk scanning, duplicate analysis, storage relocation, and cleanup operations run **100% locally** on your device.
- Your file names, directory paths, and cleanup audit logs remain strictly on your local machine.

## 2. Network Requests

CleanDesk makes only one optional, read-only network request:

- **Update check (optional):** When enabled in Settings (or triggered manually), CleanDesk queries the public GitHub Releases API (`api.github.com/repos/Ke1Tran666/cleandesk/releases/latest`) to check whether a newer version is available. No personal data, device identifier, or file information is sent with this request.
- When installed via the **Microsoft Store**, updates are managed directly by the Microsoft Store.

## 3. Permissions & Filesystem Access

CleanDesk requires local filesystem access (`runFullTrust` on Windows MSIX) solely to inspect developer caches, temporary folders, and user-selected directories, and to move selected items to the Recycle Bin / Trash (or permanently delete them only when explicitly requested by the user).

## 4. Third-Party Services

CleanDesk does not integrate any third-party advertising SDKs, analytics trackers, or cloud storage services.

## 5. Contact

If you have any questions about this Privacy Policy, please open an issue on the official repository:
https://github.com/Ke1Tran666/cleandesk/issues
