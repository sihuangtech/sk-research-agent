// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(any(target_os = "linux", all(test, unix)))]
mod linux_cli;

fn main() {
    // 必须早于 GTK、托盘与单实例检查，否则第二次 AppImage 调用会唤醒桌面窗口或吞掉 CLI 参数。
    #[cfg(target_os = "linux")]
    if let Err(error) = linux_cli::dispatch() {
        eprintln!("secondmoon: {error}");
        std::process::exit(1);
    }
    agentic_research_lib::run();
}
