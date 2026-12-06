use std::{
    env,
    ffi::{OsStr, OsString},
    io,
    os::unix::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
};

#[cfg(test)]
#[path = "linux_cli_tests.rs"]
mod tests;

// Tauri v2 的 Linux 包与 AppDir 采用相同布局：外部二进制在 usr/bin，
// 资源在 usr/lib/<productName>。从实际运行的二进制定位，不从 PATH、APPDIR 或工作目录选程序。
fn cli_command<I: IntoIterator<Item = OsString>>(
    executable: &Path,
    args: I,
    current_dir: &Path,
    appdir: Option<PathBuf>,
    original_dir: Option<PathBuf>,
) -> io::Result<Command> {
    let not_bundled = || io::Error::other("this is not an installed Second Moon Linux bundle");
    let bin = executable.parent().ok_or_else(not_bundled)?;
    let usr = bin.parent().ok_or_else(not_bundled)?;
    if bin.file_name() != Some(OsStr::new("bin")) || usr.file_name() != Some(OsStr::new("usr")) {
        return Err(not_bundled());
    }
    let root = usr.parent().ok_or_else(not_bundled)?;
    let node = bin.join("research-node");
    let entry = usr.join("lib/Second Moon/runtime/scripts/second-moon.mjs");
    if !node.is_file() || !entry.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "missing bundled research-node or CLI entry",
        ));
    }
    let mut command = Command::new(node);
    command.arg(entry).args(args);
    // 部分 AppRun 会先切换到挂载目录的 usr/。只在真实可执行路径也位于该 AppDir，
    // 且 cwd 确实被替换时使用 type-2 runtime 注入的 OWD。原生安装不受这两个变量影响。
    if root != Path::new("/")
        && (current_dir == usr || current_dir == root)
        && appdir.and_then(|p| p.canonicalize().ok()).as_deref() == Some(root)
    {
        let dir = original_dir
            .filter(|p| p.is_absolute() && p.is_dir())
            .ok_or_else(|| {
                io::Error::other("AppImage did not preserve the original working directory")
            })?;
        command.current_dir(dir);
    }
    Ok(command)
}

#[cfg_attr(all(test, not(target_os = "linux")), allow(dead_code))]
pub fn dispatch() -> io::Result<()> {
    let mut args = env::args_os().skip(1);
    if args.next().as_deref() != Some(OsStr::new("--cli")) {
        return Ok(());
    }
    let mut command = cli_command(
        &env::current_exe()?,
        args,
        &env::current_dir()?,
        env::var_os("APPDIR").map(PathBuf::from),
        env::var_os("OWD").map(PathBuf::from),
    )?;
    // exec 保留 stdin/stdout/stderr、信号和真实退出码；调用者可正常做重定向与终端逐项审批。
    Err(command.exec())
}
