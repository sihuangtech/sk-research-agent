use super::{path_edit, registry};
use registry::{RegistryLock, Value, REG_EXPAND_SZ, REG_SZ};
use std::{io, path::Path};

const ENV: &str = "Environment";
const PATH_VALUE: &str = "Path";
const OWNED: &str = r"Software\Sihuangtech\SecondMoon\OwnedCliPaths";

fn install_directory(directory: &Path) -> io::Result<&str> {
    directory
        .to_str()
        .filter(|text| !text.contains([';', '\0']))
        .ok_or_else(|| {
            io::Error::other("This installation directory cannot be represented in PATH")
        })
}

fn normalized(directory: &str) -> String {
    directory
        .trim()
        .trim_matches('"')
        .trim_end_matches(['\\', '/'])
        .replace('/', "\\")
}

pub fn register(install: &Path) -> io::Result<()> {
    let directory = install_directory(install)?;
    let _lock = RegistryLock::acquire()?;
    let current = registry::read(ENV, PATH_VALUE)?;
    let (kind, text) = current
        .as_ref()
        .map(|v| (v.kind, v.text.as_str()))
        .unwrap_or((REG_EXPAND_SZ, ""));
    if kind == REG_EXPAND_SZ && directory.contains('%') {
        return Err(io::Error::other(
            "A directory containing % cannot be safely added to an expandable PATH",
        ));
    }
    let wanted = normalized(directory);
    let duplicate = text.split(';').any(|item| {
        let expanded = (kind == REG_EXPAND_SZ)
            .then(|| registry::expanded(item))
            .flatten();
        registry::equal_case_insensitive(&normalized(expanded.as_deref().unwrap_or(item)), &wanted)
    });
    if duplicate {
        return Ok(());
    }
    let next = Value {
        kind,
        text: path_edit::appended(text, directory),
    };
    if next.text.encode_utf16().count() >= 32767 {
        return Err(io::Error::other(
            "User PATH has no space for another directory",
        ));
    }
    let marker = Value {
        kind: REG_SZ,
        text: if current.is_none() {
            "missing"
        } else {
            "existing"
        }
        .into(),
    };
    registry::write(OWNED, directory, &marker)?;
    if let Err(error) = replace(&current, Some(&next)) {
        let _ = registry::delete(OWNED, directory);
        return Err(error);
    }
    registry::broadcast_environment_change();
    Ok(())
}

pub fn unregister(install: &Path) -> io::Result<()> {
    let directory = install_directory(install)?;
    let _lock = RegistryLock::acquire()?;
    let Some(marker) = registry::read(OWNED, directory)? else {
        return Ok(());
    };
    if marker.kind != REG_SZ || !matches!(marker.text.as_str(), "missing" | "existing") {
        return Ok(());
    }
    let current = registry::read(ENV, PATH_VALUE)?;
    if let Some(value) = current.as_ref() {
        if let Some(text) = path_edit::remove_owned(&value.text, directory) {
            let next = Value {
                kind: value.kind,
                text,
            };
            replace(
                &current,
                if next.text.is_empty() && marker.text == "missing" {
                    None
                } else {
                    Some(&next)
                },
            )?;
            registry::broadcast_environment_change();
        }
    }
    registry::delete(OWNED, directory)
}

fn replace(expected: &Option<Value>, next: Option<&Value>) -> io::Result<()> {
    // Never replace a snapshot we already know is stale, and serialize our own installer writes.
    if &registry::read(ENV, PATH_VALUE)? != expected {
        return Err(io::Error::other("User PATH changed; it was not replaced"));
    }
    match next {
        Some(value) => registry::write(ENV, PATH_VALUE, value),
        None => registry::delete(ENV, PATH_VALUE),
    }
}
