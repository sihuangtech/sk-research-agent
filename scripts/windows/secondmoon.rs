//! Native console entry point installed beside the bundled service.
#[cfg(any(windows, test))]
mod path_edit;
#[cfg(windows)]
mod path_registration;
#[cfg(windows)]
mod registry;
#[cfg(windows)]
mod windows {
    use super::path_registration;
    use std::{env, io, process::Command};

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn SetConsoleCtrlHandler(
            handler: Option<unsafe extern "system" fn(u32) -> i32>,
            add: i32,
        ) -> i32;
    }
    // Ctrl-C reaches Node directly; keep this launcher alive until it relays the Node exit code.
    unsafe extern "system" fn relay_control(event: u32) -> i32 {
        i32::from(event == 0 || event == 1)
    }

    pub fn run() -> io::Result<i32> {
        let mut args = env::args_os().skip(1);
        let first = args.next();
        let exe = env::current_exe()?;
        let cli_dir = exe
            .parent()
            .ok_or_else(|| io::Error::other("No CLI directory"))?;
        let install = cli_dir
            .parent()
            .ok_or_else(|| io::Error::other("No installation directory"))?;
        let runtime = install.join("runtime");
        let node = install.join("research-node.exe");
        let cli = runtime.join("scripts").join("second-moon.mjs");
        if !node.is_file() || !cli.is_file() {
            return Err(io::Error::other(
                "Second Moon's bundled Node or CLI is missing. Reinstall Second Moon.",
            ));
        }
        if cli_dir.file_name().is_some_and(|value| value == "cli") {
            match first.as_deref().and_then(|v| v.to_str()) {
                Some("--register-secondmoon-path") => {
                    path_registration::register(cli_dir)?;
                    return Ok(0);
                }
                Some("--unregister-secondmoon-path") => {
                    path_registration::unregister(cli_dir)?;
                    return Ok(0);
                }
                _ => {}
            }
        }
        unsafe { SetConsoleCtrlHandler(Some(relay_control), 1) };
        // No cmd.exe layer, no rewriting of arguments and no change to the caller's directory.
        let status = Command::new(node).arg(cli).args(first).args(args).status();
        unsafe { SetConsoleCtrlHandler(Some(relay_control), 0) };
        Ok(status?.code().unwrap_or(1))
    }
}

#[cfg(windows)]
fn main() {
    match windows::run() {
        Ok(code) => std::process::exit(code),
        Err(err) => {
            eprintln!("secondmoon: {err}");
            std::process::exit(1);
        }
    }
}

#[cfg(not(windows))]
fn main() {
    eprintln!("This launcher is only packaged for Windows.");
}
