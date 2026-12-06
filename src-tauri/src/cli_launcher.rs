//! macOS 的图形应用不会继承终端的登录环境。只候选已知目录，不执行 shell、
//! 不修改启动脚本、不请求提权；注册失败不影响桌面版启动。
use std::{
    env,
    ffi::{CStr, CString},
    fs::{self, File, OpenOptions},
    io::{self, Read, Write},
    os::unix::{
        ffi::OsStrExt,
        fs::{MetadataExt, OpenOptionsExt, PermissionsExt},
        io::{AsRawFd, FromRawFd},
    },
    path::{Component, Path, PathBuf},
};
use uuid::Uuid;

const BUNDLE: &str = "/Applications/Second Moon.app";
const NAME: &str = "secondmoon";
const SCRIPT: &[u8] = include_bytes!("../../scripts/macos/secondmoon");

pub fn on_launch() {
    let bundle = Path::new(BUNDLE);
    let exe = bundle.join("Contents/MacOS/agentic-research");
    // 从 DMG、Downloads、Debug 或被替换成符号链接的应用副本启动，不注册系统命令。
    if env::current_exe().ok().as_deref() != Some(exe.as_path()) {
        return;
    }
    std::thread::spawn(move || {
        let result = (|| -> io::Result<String> {
            let node = bundle.join("Contents/MacOS/research-node");
            let entry = bundle.join("Contents/Resources/runtime/scripts/second-moon.mjs");
            for file in [&exe, &node, &entry] {
                if fs::canonicalize(file)? != *file || !fs::metadata(file)?.is_file() {
                    return Err(io::Error::other("应用包内的 CLI 入口不是预期的普通文件"));
                }
            }
            if fs::metadata(node)?.mode() & 0o111 == 0 {
                return Err(io::Error::other("内置 Node 不可执行"));
            }
            let mut paths: Vec<_> = env::split_paths(&env::var_os("PATH").unwrap_or_default())
                .filter(|p| p.is_absolute())
                .collect();
            // Finder 的 PATH 常缺 /usr/local/bin；只采用系统 path_helper 使用的明确默认路径，
            // 不把任意环境变量指向的目录当作安装目的地。
            for path in fs::read_to_string("/etc/paths")
                .unwrap_or_default()
                .lines()
                .map(PathBuf::from)
            {
                if path.is_absolute() && !paths.contains(&path) {
                    paths.push(path);
                }
            }
            let home = env::home_dir().ok_or_else(|| io::Error::other("无法定位用户目录"))?;
            register(
                Path::new("/"),
                &home,
                Path::new("/usr/local/bin"),
                &paths,
                unsafe { libc::geteuid() },
            )
        })();
        match result {
            Ok(status) => log::info!("命令行：{status}"),
            Err(error) => log::warn!("未自动注册 secondmoon（不影响桌面功能）：{error}"),
        }
    });
}

fn ours(path: &Path) -> bool {
    let Ok(file) = OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)
    else {
        return false;
    };
    let Ok(meta) = file.metadata() else {
        return false;
    };
    if !meta.is_file() || meta.mode() & 0o111 == 0 || meta.len() != SCRIPT.len() as u64 {
        return false;
    }
    let mut bytes = Vec::new();
    file.take(SCRIPT.len() as u64 + 1)
        .read_to_end(&mut bytes)
        .is_ok()
        && bytes == SCRIPT
}

fn register(
    root: &Path,
    home: &Path,
    system: &Path,
    paths: &[PathBuf],
    uid: u32,
) -> io::Result<String> {
    if uid == 0 {
        return Err(io::Error::other("不以 root 身份注册用户命令"));
    }
    // 即使重复启动也不覆盖已有的同名文件。若 PATH 中有其他项目的同名入口，不在更前面抢占。
    for folder in paths {
        let name = folder.join(NAME);
        match fs::symlink_metadata(&name) {
            Ok(_) if ours(&name) => return Ok(format!("已经可用：{}", name.display())),
            Ok(_) => {
                return Err(io::Error::other(format!(
                    "保留已有的同名命令 {}",
                    name.display()
                )))
            }
            Err(err) if err.kind() == io::ErrorKind::NotFound => {}
            Err(err) if err.kind() == io::ErrorKind::PermissionDenied => {}
            Err(err) => return Err(err),
        }
    }
    let personal = home.join(".local/bin");
    let mut reason = io::Error::other("没有处于 PATH 中且可安全写入的标准目录");
    for folder in [&personal, system] {
        if !paths.iter().any(|p| p == folder) {
            continue;
        }
        match trusted_directory(root, folder, home, uid).and_then(|dir| publish(&dir)) {
            Ok(()) => return Ok(format!("已注册 {}", folder.join(NAME).display())),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => return Err(e),
            Err(e) => reason = e,
        }
    }
    Err(reason)
}

fn trusted_directory(root: &Path, folder: &Path, home: &Path, uid: u32) -> io::Result<File> {
    let relative = folder.strip_prefix(root).map_err(io::Error::other)?;
    let mut current = File::open(root)?;
    let mut prefix = root.to_path_buf();
    for component in relative.components() {
        let Component::Normal(part) = component else {
            return Err(io::Error::other("不安全的 PATH 目录"));
        };
        let part = CString::new(part.as_bytes())?;
        prefix.push(component);
        // 通过目录 fd 逐段打开；拒绝链接和他人可写的祖先目录，避免检查后路径被换到其他位置。
        let flags = libc::O_RDONLY | libc::O_CLOEXEC | libc::O_NOFOLLOW | libc::O_DIRECTORY;
        let parent = current.as_raw_fd();
        let mut fd = unsafe { libc::openat(parent, part.as_ptr(), flags) };
        if fd < 0
            && io::Error::last_os_error().kind() == io::ErrorKind::NotFound
            && folder == home.join(".local/bin")
            && (prefix == home.join(".local") || prefix == folder)
        {
            // 只在用户已将 ~/.local/bin 加入 PATH 时补建自己的目录，绝不创建任何系统目录。
            if unsafe { libc::mkdirat(parent, part.as_ptr(), 0o700) } < 0
                && io::Error::last_os_error().kind() != io::ErrorKind::AlreadyExists
            {
                return Err(io::Error::last_os_error());
            }
            fd = unsafe { libc::openat(parent, part.as_ptr(), flags) };
        }
        if fd < 0 {
            return Err(io::Error::last_os_error());
        }
        current = unsafe { File::from_raw_fd(fd) };
        let m = current.metadata()?;
        if (m.uid() != 0 && m.uid() != uid)
            || m.mode() & 0o022 != 0
            || ((prefix == home || prefix == folder) && m.uid() != uid)
        {
            return Err(io::Error::new(
                io::ErrorKind::PermissionDenied,
                format!("不修改非用户所有或共享可写的目录 {}", prefix.display()),
            ));
        }
    }
    Ok(current)
}

fn publish(directory: &File) -> io::Result<()> {
    let parent = directory.as_raw_fd();
    let tmp = CString::new(format!(".secondmoon-{}.tmp", Uuid::new_v4()))?;
    let fd = unsafe {
        libc::openat(
            parent,
            tmp.as_ptr(),
            libc::O_WRONLY | libc::O_CREAT | libc::O_EXCL | libc::O_NOFOLLOW | libc::O_CLOEXEC,
            0o600,
        )
    };
    if fd < 0 {
        return Err(io::Error::last_os_error());
    }
    let mut file = unsafe { File::from_raw_fd(fd) };
    let result = (|| -> io::Result<()> {
        file.write_all(SCRIPT)?;
        file.set_permissions(fs::Permissions::from_mode(0o755))?;
        // 只发布已经完整写好的脚本。linkat 不会覆盖目标，包括同时其他进程放置的文件或链接。
        let name: &CStr = c"secondmoon";
        if unsafe { libc::linkat(parent, tmp.as_ptr(), parent, name.as_ptr(), 0) } < 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    })();
    unsafe {
        libc::unlinkat(parent, tmp.as_ptr(), 0);
    }
    result
}

#[cfg(test)]
#[path = "cli_launcher_tests.rs"]
mod tests;
