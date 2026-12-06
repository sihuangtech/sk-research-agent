use super::*;
use std::{
    fs,
    os::unix::fs::PermissionsExt,
    sync::atomic::{AtomicUsize, Ordering},
};

struct Fixture {
    root: PathBuf,
    usr: PathBuf,
    bin: PathBuf,
    cwd: PathBuf,
}

impl Fixture {
    fn new() -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let root = env::temp_dir().canonicalize().unwrap().join(format!(
            "secondmoon-appdir-test-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&root).unwrap();
        let usr = root.join("usr");
        let bin = usr.join("bin");
        let cwd = root.join("research with spaces");
        let scripts = usr.join("lib/Second Moon/runtime/scripts");
        for path in [&bin, &scripts, &cwd] {
            fs::create_dir_all(path).unwrap();
        }
        fs::write(scripts.join("second-moon.mjs"), "test fixture").unwrap();
        fs::write(
            bin.join("research-node"),
            r#"#!/bin/sh
[ "$#" -eq 4 ] && [ "$1" = "$EXPECTED_SCRIPT" ] || exit 101
[ "$2" = "space and *" ] && [ "$3" = "" ] && [ "$4" = "--flag" ] || exit 102
[ "$PWD" = "$EXPECTED_CWD" ] || exit 103
exit 37
"#,
        )
        .unwrap();
        fs::set_permissions(bin.join("research-node"), fs::Permissions::from_mode(0o755)).unwrap();
        Self {
            root,
            usr,
            bin,
            cwd,
        }
    }
    fn exe(&self) -> PathBuf {
        self.bin.join("agentic-research")
    }
    fn entry(&self) -> PathBuf {
        self.usr
            .join("lib/Second Moon/runtime/scripts/second-moon.mjs")
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[test]
fn appimage_dispatch_restores_the_callers_project_and_forwards_literal_arguments() {
    let f = Fixture::new();
    let args = ["space and *", "", "--flag"].map(OsString::from);
    let mut c = cli_command(
        &f.exe(),
        args,
        &f.usr,
        Some(f.root.clone()),
        Some(f.cwd.clone()),
    )
    .unwrap();
    // 空 PATH 验证没有调用系统 Node/npm；模拟 Node 的进程用非零退出码验证可正确传回失败。
    let status = c
        .env("PATH", "")
        .env("EXPECTED_CWD", &f.cwd)
        .env("EXPECTED_SCRIPT", f.entry())
        .status()
        .unwrap();
    assert_eq!(status.code(), Some(37));
}

#[test]
fn foreign_appdir_does_not_select_a_runtime_or_change_the_working_directory() {
    let f = Fixture::new();
    let cmd = cli_command(
        &f.exe(),
        [],
        &f.cwd,
        Some(f.cwd.clone()),
        Some(f.root.clone()),
    )
    .unwrap();
    assert_eq!(cmd.get_program(), f.bin.join("research-node"));
    assert!(cmd.get_current_dir().is_none());
    assert!(cli_command(&f.exe(), [], &f.usr, Some(f.root.clone()), None).is_err());
    fs::remove_file(f.entry()).unwrap();
    assert!(cli_command(&f.exe(), [], &f.cwd, None, None).is_err());
}
