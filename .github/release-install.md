## Downloads

| System | Installer |
| --- | --- |
| macOS (Apple silicon) | [SecondMoon_v{{version}}_macos_arm64.dmg]({{base}}/SecondMoon_v{{version}}_macos_arm64.dmg) |
| macOS (Intel) | [SecondMoon_v{{version}}_macos_x64.dmg]({{base}}/SecondMoon_v{{version}}_macos_x64.dmg) |
| Windows 10/11 (x64) | [SecondMoon_v{{version}}_windows_x64-setup.exe]({{base}}/SecondMoon_v{{version}}_windows_x64-setup.exe) |
| Debian / Ubuntu (x64) | [SecondMoon_v{{version}}_linux_x64.deb]({{base}}/SecondMoon_v{{version}}_linux_x64.deb) |
| Debian / Ubuntu (ARM64) | [SecondMoon_v{{version}}_linux_arm64.deb]({{base}}/SecondMoon_v{{version}}_linux_arm64.deb) |
| Fedora / openSUSE (x64) | [SecondMoon_v{{version}}_linux_x64.rpm]({{base}}/SecondMoon_v{{version}}_linux_x64.rpm) |
| Fedora / openSUSE (ARM64) | [SecondMoon_v{{version}}_linux_arm64.rpm]({{base}}/SecondMoon_v{{version}}_linux_arm64.rpm) |
| Other Linux, including Arch (x64) | [SecondMoon_v{{version}}_linux_x64.AppImage]({{base}}/SecondMoon_v{{version}}_linux_x64.AppImage) |
| Other Linux, including Arch (ARM64) | [SecondMoon_v{{version}}_linux_arm64.AppImage]({{base}}/SecondMoon_v{{version}}_linux_arm64.AppImage) |

When a macOS `.pkg` is attached, it installs the app together with the `secondmoon` terminal command.

- **macOS** builds are signed with Developer ID and notarized by Apple.
- **Windows** installers are not code-signed. If SmartScreen appears, choose *More info → Run anyway*.
- **Linux** packages are not signed, as is usual for direct downloads. Installing the `bubblewrap` package enables the command sandbox.
- Verify a download with `SHA256SUMS.txt`: `shasum -a 256 -c SHA256SUMS.txt --ignore-missing`.
