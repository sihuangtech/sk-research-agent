## Downloads

| System | File |
| --- | --- |
| macOS (Apple silicon) | `SecondMoon_*_macos_arm64.dmg` |
| macOS (Intel) | `SecondMoon_*_macos_x64.dmg` |
| Windows 10/11 (x64) | `SecondMoon_*_windows_x64-setup.exe` |
| Debian / Ubuntu | `SecondMoon_*_linux_<arch>.deb` |
| Fedora / openSUSE | `SecondMoon_*_linux_<arch>.rpm` |
| Arch Linux | `SecondMoon_*_linux_<arch>.pkg.tar.zst` |
| Other Linux | `SecondMoon_*_linux_<arch>.AppImage` |

When a macOS `.pkg` is attached, it installs the app together with the `secondmoon` terminal command.

- **macOS** builds are signed with Developer ID and notarized by Apple.
- **Windows** installers are not code-signed. If SmartScreen appears, choose *More info → Run anyway*.
- **Linux** packages are not signed, as is usual for direct downloads. Installing the `bubblewrap` package enables the command sandbox.
- Verify a download with `SHA256SUMS.txt`: `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`.
