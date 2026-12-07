
## Downloads · 下载

| System · 系统 | File · 文件 |
| --- | --- |
| macOS (Apple silicon · Apple 芯片) | `SecondMoon_*_macos_arm64.dmg` |
| macOS (Intel) | `SecondMoon_*_macos_x64.dmg` |
| Windows 10/11 (x64) | `SecondMoon_*_windows_x64-setup.exe` |
| Debian / Ubuntu | `SecondMoon_*_linux_<arch>.deb` |
| Fedora / openSUSE | `SecondMoon_*_linux_<arch>.rpm` |
| Arch Linux | `SecondMoon_*_linux_<arch>.pkg.tar.zst` |
| Other Linux · 其他 Linux | `SecondMoon_*_linux_<arch>.AppImage` |

When a macOS `.pkg` is attached, it installs the app together with the `secondmoon` terminal command. · 若附有 macOS `.pkg`，它会同时安装应用和 `secondmoon` 终端命令。

- **macOS** builds are signed with Developer ID and notarized by Apple. · macOS 安装包已用 Developer ID 签名并经 Apple 公证。
- **Windows** installers are not code-signed. If SmartScreen appears, choose *More info → Run anyway*. · Windows 安装包未做代码签名；若出现 SmartScreen 提示，请点「更多信息 → 仍要运行」。
- **Linux** packages are not signed, as is usual for direct downloads. Installing the `bubblewrap` package enables the command sandbox. · Linux 安装包未签名（直接下载的安装包通常如此）；安装 `bubblewrap` 即可启用命令沙箱。
- Verify a download with `SHA256SUMS.txt`: `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`. · 可用 `SHA256SUMS.txt` 校验下载文件。
