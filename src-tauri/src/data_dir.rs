use std::{io, path::PathBuf};

const OLD_BUNDLE: &str = "cn.skstudio.agenticresearch";

// Paths to saved sessions can be absolute. Reuse an existing profile in place:
// never move a live SQLite database or splice two different profiles together.
pub fn for_install(current: PathBuf) -> io::Result<PathBuf> {
    let has_store = |dir: &std::path::Path| dir.join("research.sqlite").try_exists();
    if let Some(parent) = current.parent() {
        if !has_store(&current)? {
            let legacy = parent.join(OLD_BUNDLE);
            if has_store(&legacy)? {
                return Ok(legacy);
            }
        }
    }
    Ok(current)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use uuid::Uuid;

    #[test]
    fn prefer_existing_current_else_reuse_old_without_moving_anything() -> io::Result<()> {
        let root = std::env::temp_dir().join(format!("second-moon-identity-{}", Uuid::new_v4()));
        let new = root.join("cn.skstudio.researchagent.desktop");
        let old = root.join(OLD_BUNDLE);
        fs::create_dir_all(&old)?;
        assert_eq!(for_install(new.clone())?, new);
        fs::write(old.join("research.sqlite"), "old marker")?;
        fs::create_dir_all(&new)?; // An empty platform-created directory is not a new profile.
        assert_eq!(for_install(new.clone())?, old);
        fs::write(new.join("research.sqlite"), "new marker")?;
        assert_eq!(for_install(new.clone())?, new);
        assert_eq!(fs::read(old.join("research.sqlite"))?, b"old marker");
        fs::remove_dir_all(root)
    }
}
