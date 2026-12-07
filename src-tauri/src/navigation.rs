//! The main window only ever shows the app itself. Links in answers are handled by the renderer
//! (web pages go to the system browser), so any other navigation, such as a link the renderer did
//! not intercept, is refused instead of replacing the app with a page it cannot leave.
use tauri::{plugin::TauriPlugin, Runtime, Url};

pub(crate) fn allowed(url: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" | "blob" => true,
        "http" | "https" => match url.host_str() {
            Some("tauri.localhost") | Some("ipc.localhost") => true,
            // The Vite dev server, only in development builds.
            Some("127.0.0.1") | Some("localhost") => {
                cfg!(debug_assertions) && url.port() == Some(5173)
            }
            _ => false,
        },
        _ => false,
    }
}

pub fn guard<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("navigation-guard")
        .on_navigation(|_, url| {
            let ok = allowed(url);
            if !ok {
                log::warn!("Blocked navigation to a {} address", url.scheme());
            }
            ok
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::allowed;
    use tauri::Url;

    fn check(url: &str) -> bool {
        allowed(&Url::parse(url).unwrap())
    }

    #[test]
    fn only_the_app_itself_is_shown_in_the_window() {
        assert!(check("tauri://localhost/index.html"));
        assert!(check("http://tauri.localhost/"));
        assert!(check("https://tauri.localhost/assets/a.js"));
        assert!(check("about:blank"));
        assert!(!check("https://example.org/phishing"));
        assert!(!check("http://127.0.0.1:4019/api/overview"));
        assert!(!check("file:///etc/hosts"));
        assert!(!check("javascript:alert(1)"));
        assert_eq!(check("http://127.0.0.1:5173/"), cfg!(debug_assertions));
    }
}
