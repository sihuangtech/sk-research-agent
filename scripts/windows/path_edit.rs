pub fn appended(original: &str, directory: &str) -> String {
    if original.is_empty() {
        directory.to_owned()
    } else {
        format!("{original};{directory}")
    }
}

// Use exact spelling and refuse ambiguous duplicates. Everything else stays byte-for-byte.
pub fn remove_owned(original: &str, directory: &str) -> Option<String> {
    let fields: Vec<_> = original.split(';').collect();
    if fields.iter().filter(|&&value| value == directory).count() != 1 {
        return None;
    }
    Some(
        fields
            .into_iter()
            .filter(|field| *field != directory)
            .collect::<Vec<_>>()
            .join(";"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_unicode_space_expansions_and_empty_path_fields() {
        let new = r"D:\资料 工具\第二月亮";
        let old = r#";%SystemRoot%\Tools;;"C:\Some Path";"#;
        let installed = appended(old, new);
        assert_eq!(remove_owned(&installed, new).as_deref(), Some(old));
        let edited = appended(&installed, r"F:\new tool");
        assert_eq!(
            remove_owned(&edited, new),
            Some(appended(old, r"F:\new tool"))
        );
        assert_eq!(remove_owned(&appended(&installed, new), new), None);
    }

    #[test]
    fn preserves_user_modified_or_similarly_named_entries() {
        assert_eq!(
            remove_owned(r"D:\Moon;D:\Moon More", r"D:\Moon").as_deref(),
            Some(r"D:\Moon More")
        );
        assert_eq!(remove_owned(r#"\machine\moon;"D:\Moon""#, r"D:\Moon"), None);
        assert_eq!(
            remove_owned(&appended("", r"D:\Moon"), r"D:\Moon").as_deref(),
            Some("")
        );
    }
}
