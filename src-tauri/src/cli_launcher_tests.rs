use super::*;
use std::os::unix::fs::symlink;

struct Fixture {
    root: PathBuf,
    home: PathBuf,
    system: PathBuf,
    uid: u32,
}
impl Fixture {
    fn new() -> Self {
        let root = env::temp_dir().join(format!("second-moon-cli-test-{}", Uuid::new_v4()));
        let home = root.join("home");
        let system = root.join("usr/local/bin");
        fs::create_dir_all(&home).unwrap();
        fs::create_dir_all(&system).unwrap();
        let uid = home.metadata().unwrap().uid();
        Self {
            root,
            home,
            system,
            uid,
        }
    }
    fn run(&self, paths: &[PathBuf]) -> io::Result<String> {
        register(&self.root, &self.home, &self.system, paths, self.uid)
    }
    fn personal(&self) -> PathBuf {
        self.home.join(".local/bin")
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

#[test]
fn writes_once_to_user_path_using_only_the_bundled_node_and_script() {
    let f = Fixture::new();
    let paths = [f.system.clone(), f.personal()];
    f.run(&paths).unwrap();
    let dest = f.personal().join(NAME);
    assert_eq!(NAME, "secondmoon");
    assert!(!f.personal().join("second-moon").exists());
    assert_eq!(fs::read(&dest).unwrap(), SCRIPT);
    assert!(String::from_utf8_lossy(SCRIPT).contains("Contents/MacOS/research-node' "));
    assert!(String::from_utf8_lossy(SCRIPT).ends_with("scripts/second-moon.mjs' \"$@\"\n"));
    assert_eq!(dest.metadata().unwrap().mode() & 0o777, 0o755);
    assert!(!f.system.join(NAME).exists());
    let inode = dest.metadata().unwrap().ino();
    f.run(&paths).unwrap();
    assert_eq!(inode, dest.metadata().unwrap().ino());
}

#[test]
fn does_not_create_unlisted_dirs_or_shadow_an_existing_command_or_link() {
    let f = Fixture::new();
    assert!(f.run(&[]).is_err());
    assert!(!f.personal().exists());
    let foreign = f.root.join("other-product");
    fs::create_dir(&foreign).unwrap();
    let paths = [f.system.clone(), foreign.clone()];
    let occupied = foreign.join(NAME);
    fs::write(&occupied, b"other product").unwrap();
    assert!(f.run(&paths).is_err());
    assert_eq!(fs::read(&occupied).unwrap(), b"other product");
    fs::remove_file(&occupied).unwrap();
    symlink(f.root.join("nonexistent"), &occupied).unwrap();
    assert!(f.run(&paths).is_err());
    assert!(fs::symlink_metadata(&occupied).unwrap().is_symlink());
    assert!(!f.system.join(NAME).exists());
}

#[test]
fn package_installed_launcher_on_system_path_prevents_a_second_user_copy() {
    let f = Fixture::new();
    // 模拟 .pkg 已注册系统入口；随后 .app 启动，即使个人路径优先也不重复写入。
    f.run(std::slice::from_ref(&f.system)).unwrap();
    let script = f.system.join(NAME);
    let original = script.metadata().unwrap().ino();
    f.run(&[f.personal(), f.system.clone()]).unwrap();
    assert!(!f.personal().exists());
    assert_eq!(script.metadata().unwrap().ino(), original);
    assert_eq!(fs::read(script).unwrap(), SCRIPT);
}

#[test]
fn leaves_an_existing_hyphenated_name_alone() {
    let f = Fixture::new();
    let old_name = f.system.join("second-moon");
    fs::write(&old_name, b"another product").unwrap();
    f.run(std::slice::from_ref(&f.system)).unwrap();
    assert_eq!(fs::read(old_name).unwrap(), b"another product");
    assert_eq!(fs::read(f.system.join("secondmoon")).unwrap(), SCRIPT);
}

#[test]
fn rejects_writable_ancestors_and_symlinked_parents_without_writing_through_them() {
    let f = Fixture::new();
    let outside = f.root.join("outside");
    fs::create_dir(&outside).unwrap();
    symlink(&outside, f.home.join(".local")).unwrap();
    assert!(f.run(&[f.personal()]).is_err());
    assert!(!outside.join("bin").exists());
    fs::set_permissions(f.root.join("usr/local"), fs::Permissions::from_mode(0o777)).unwrap();
    assert!(f.run(std::slice::from_ref(&f.system)).is_err());
    assert!(!f.system.join(NAME).exists());
}

#[test]
fn fallback_uses_only_an_existing_safe_system_dir_and_does_not_override_concurrent_files() {
    let f = Fixture::new();
    f.run(std::slice::from_ref(&f.system)).unwrap();
    assert!(!f.personal().exists());
    let dir = File::open(&f.system).unwrap();
    let destination = f.system.join(NAME);
    fs::write(&destination, b"belongs elsewhere now").unwrap();
    assert_eq!(
        publish(&dir).unwrap_err().kind(),
        io::ErrorKind::AlreadyExists
    );
    assert_eq!(fs::read(destination).unwrap(), b"belongs elsewhere now");
    assert_eq!(fs::read_dir(&f.system).unwrap().count(), 1);
    assert!(register(&f.root, &f.home, &f.system, &[], 0).is_err());
}
