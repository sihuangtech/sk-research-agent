use std::{ffi::c_void, io, ptr};

pub const REG_SZ: u32 = 1;
pub const REG_EXPAND_SZ: u32 = 2;
const ROOT: isize = 0x8000_0001_u32 as i32 as isize; // HKEY_CURRENT_USER
const NOT_FOUND: i32 = 2;
const MORE_DATA: i32 = 234;
const UTF16_STRINGS_NO_EXPANSION: u32 = 0x1000_0006;

#[link(name = "advapi32")]
unsafe extern "system" {
    fn RegGetValueW(
        root: isize,
        key: *const u16,
        value: *const u16,
        flags: u32,
        kind: *mut u32,
        data: *mut c_void,
        len: *mut u32,
    ) -> i32;
    fn RegSetKeyValueW(
        root: isize,
        key: *const u16,
        value: *const u16,
        kind: u32,
        data: *const c_void,
        len: u32,
    ) -> i32;
    fn RegDeleteKeyValueW(root: isize, key: *const u16, value: *const u16) -> i32;
}
#[link(name = "kernel32")]
unsafe extern "system" {
    fn ExpandEnvironmentStringsW(input: *const u16, output: *mut u16, len: u32) -> u32;
    fn CompareStringOrdinal(
        left: *const u16,
        a: i32,
        right: *const u16,
        b: i32,
        ignore_case: i32,
    ) -> i32;
    fn CreateMutexW(attrs: *const c_void, owner: i32, name: *const u16) -> isize;
    fn WaitForSingleObject(handle: isize, millis: u32) -> u32;
    fn ReleaseMutex(handle: isize) -> i32;
    fn CloseHandle(handle: isize) -> i32;
}
#[link(name = "user32")]
unsafe extern "system" {
    fn SendMessageTimeoutW(
        hwnd: isize,
        message: u32,
        wparam: usize,
        lparam: isize,
        flags: u32,
        timeout: u32,
        result: *mut usize,
    ) -> isize;
}

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain([0]).collect()
}
fn check(status: i32) -> io::Result<()> {
    if status == 0 {
        Ok(())
    } else {
        Err(io::Error::from_raw_os_error(status))
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Value {
    pub kind: u32,
    pub text: String,
}

pub fn read(key: &str, name: &str) -> io::Result<Option<Value>> {
    let (key, name) = (wide(key), wide(name));
    let mut size = 0;
    let mut kind = 0;
    let get = |data: *mut c_void, len: &mut u32, kind: &mut u32| unsafe {
        RegGetValueW(
            ROOT,
            key.as_ptr(),
            name.as_ptr(),
            UTF16_STRINGS_NO_EXPANSION,
            kind,
            data,
            len,
        )
    };
    if get(ptr::null_mut(), &mut size, &mut kind) == NOT_FOUND {
        return Ok(None);
    }
    // Request type and size even for long PATH values, without GetEnvironmentVariable expansion.
    for _ in 0..3 {
        if size > 1024 * 1024 {
            return Err(io::Error::other("Registry value is unusually large"));
        }
        let mut data = vec![0_u16; (size as usize).div_ceil(2) + 1];
        let mut read_size = (data.len() * 2) as u32;
        match get(data.as_mut_ptr().cast(), &mut read_size, &mut kind) {
            NOT_FOUND => return Ok(None),
            MORE_DATA => size = read_size,
            code => {
                check(code)?;
                if read_size % 2 != 0 {
                    return Err(io::Error::other("Malformed registry string"));
                }
                let text = String::from_utf16(&data[..read_size as usize / 2])
                    .map_err(io::Error::other)?;
                let text = text.trim_end_matches('\0');
                if text.contains('\0') {
                    return Err(io::Error::other("Embedded NUL in registry string"));
                }
                return Ok(Some(Value {
                    kind,
                    text: text.into(),
                }));
            }
        }
    }
    Err(io::Error::other("Registry value changed repeatedly"))
}

pub fn write(key: &str, name: &str, value: &Value) -> io::Result<()> {
    let (key, name, text) = (wide(key), wide(name), wide(&value.text));
    check(unsafe {
        RegSetKeyValueW(
            ROOT,
            key.as_ptr(),
            name.as_ptr(),
            value.kind,
            text.as_ptr().cast(),
            (text.len() * 2) as u32,
        )
    })
}

pub fn delete(key: &str, name: &str) -> io::Result<()> {
    let status = unsafe { RegDeleteKeyValueW(ROOT, wide(key).as_ptr(), wide(name).as_ptr()) };
    if status == NOT_FOUND {
        Ok(())
    } else {
        check(status)
    }
}

pub fn expanded(value: &str) -> Option<String> {
    let source = wide(value);
    let size = unsafe { ExpandEnvironmentStringsW(source.as_ptr(), ptr::null_mut(), 0) };
    if !(1..=32768).contains(&size) {
        return None;
    }
    let mut result = vec![0_u16; size as usize];
    let actual = unsafe { ExpandEnvironmentStringsW(source.as_ptr(), result.as_mut_ptr(), size) };
    if actual == 0 || actual > size {
        return None;
    }
    String::from_utf16(&result[..actual as usize - 1]).ok()
}

pub fn equal_case_insensitive(left: &str, right: &str) -> bool {
    let (left, right) = (wide(left), wide(right));
    unsafe { CompareStringOrdinal(left.as_ptr(), -1, right.as_ptr(), -1, 1) == 2 }
}

pub struct RegistryLock(isize);
impl RegistryLock {
    pub fn acquire() -> io::Result<Self> {
        let handle =
            unsafe { CreateMutexW(ptr::null(), 0, wide("Local\\SecondMoonCliPath-v1").as_ptr()) };
        if handle == 0 {
            return Err(io::Error::last_os_error());
        }
        if matches!(unsafe { WaitForSingleObject(handle, 5000) }, 0 | 128) {
            Ok(Self(handle))
        } else {
            unsafe { CloseHandle(handle) };
            Err(io::Error::other(
                "Another installer is changing the user PATH",
            ))
        }
    }
}
impl Drop for RegistryLock {
    fn drop(&mut self) {
        unsafe {
            ReleaseMutex(self.0);
            CloseHandle(self.0);
        }
    }
}

pub fn broadcast_environment_change() {
    unsafe {
        SendMessageTimeoutW(
            0xffff,
            0x001a,
            0,
            wide("Environment").as_ptr() as isize,
            0x0002,
            1000,
            ptr::null_mut(),
        );
    }
}
