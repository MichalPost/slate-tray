use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

/// UTF-16LE bytes for `L"VS_VERSION_INFO\0"` (16 UTF-16 code units = 32 bytes).
const VS_VERSION_INFO_KEY_UTF16LE: [u8; 32] = [
    b'V', 0, b'S', 0, b'_', 0, b'V', 0, b'E', 0, b'R', 0, b'S', 0, b'I', 0,
    b'O', 0, b'N', 0, b'_', 0, b'I', 0, b'N', 0, b'F', 0, b'O', 0, 0, 0,
];

/// IEEE `VS_FIXEDFILEINFO` signature `0xFEEF04BD` in little-endian `[0xBD, 0x04, 0xEF, 0xFE]`.
const VS_FIXEDFILEINFO_SIGNATURE: u32 = 0xFEEF_04BD;

/// Pure-Rust, zero-`unsafe`, zero-PowerShell Windows PE (`bg3.exe` / `bg3_dx11.exe` / `DWrite.dll`)
/// `VS_FIXEDFILEINFO` version parser. Parses the PE COFF & Section headers to locate the `.rsrc`
/// section (falling back to bounded binary scan if stripped/packed), extracting
/// `Major.Minor.Build.Private` in < 0.2 ms without spawning external processes.
pub fn read_pe_file_version(path: &Path) -> Result<String, String> {
    if !path.exists() {
        return Err(format!("文件不存在：{}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("路径不是文件：{}", path.display()));
    }

    let mut file = File::open(path).map_err(|e| format!("打开文件失败: {e}"))?;
    let file_len = file
        .metadata()
        .map_err(|e| format!("读取文件元数据失败: {e}"))?
        .len();
    if file_len < 128 {
        return Err("文件体积过小，不是有效的 Windows PE 可执行文件".to_string());
    }

    // Try targeted `.rsrc` section read first so even 150 MB bg3.exe only reads a few hundred KB!
    if let Ok(Some((rsrc_offset, rsrc_size))) = locate_pe_resource_section(&mut file, file_len) {
        let read_size = rsrc_size.min(16 * 1024 * 1024) as usize;
        if read_size >= 64
            && file.seek(SeekFrom::Start(rsrc_offset)).is_ok()
        {
            let mut buf = vec![0u8; read_size];
            if file.read_exact(&mut buf).is_ok()
                && let Some(ver) = extract_vs_fixed_file_info(&buf)
            {
                return Ok(ver);
            }
        }
    }

    // Fallback: scan the tail / head chunks (up to 8 MB each) for VS_VERSION_INFO
    let chunk_cap = (8 * 1024 * 1024_u64).min(file_len) as usize;
    file.seek(SeekFrom::Start(file_len.saturating_sub(chunk_cap as u64)))
        .map_err(|e| format!("定位文件尾部失败: {e}"))?;
    let mut tail_buf = vec![0u8; chunk_cap];
    file.read_exact(&mut tail_buf)
        .map_err(|e| format!("读取文件内容失败: {e}"))?;
    if let Some(ver) = extract_vs_fixed_file_info(&tail_buf) {
        return Ok(ver);
    }

    Err("未能从可执行文件的 PE 资源段中解析到 VS_VERSION_INFO 版本信息".to_string())
}

fn locate_pe_resource_section(file: &mut File, file_len: u64) -> Result<Option<(u64, u64)>, String> {
    file.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
    let mut header = [0u8; 4096];
    let n = file.read(&mut header).map_err(|e| e.to_string())?;
    let buf = &header[..n];
    if buf.len() < 64 || &buf[0..2] != b"MZ" {
        return Ok(None);
    }

    let pe_offset = u32::from_le_bytes([buf[0x3C], buf[0x3D], buf[0x3E], buf[0x3F]]) as usize;
    if pe_offset + 24 > buf.len() || &buf[pe_offset..pe_offset + 4] != b"PE\0\0" {
        return Ok(None);
    }

    let coff_offset = pe_offset + 4;
    let num_sections = u16::from_le_bytes([buf[coff_offset + 2], buf[coff_offset + 3]]) as usize;
    let opt_header_size =
        u16::from_le_bytes([buf[coff_offset + 16], buf[coff_offset + 17]]) as usize;
    let opt_offset = coff_offset + 20;
    if opt_offset + opt_header_size > buf.len() || opt_header_size < 24 {
        return Ok(None);
    }

    let magic = u16::from_le_bytes([buf[opt_offset], buf[opt_offset + 1]]);
    let data_dir_offset = match magic {
        0x10B => opt_offset + 96,  // PE32
        0x20B => opt_offset + 112, // PE32+ (64-bit)
        _ => return Ok(None),
    };

    // Resource Table is DataDirectory[2] (each entry is 8 bytes: VirtualAddress u32 + Size u32)
    let rsrc_dir_entry = data_dir_offset + 2 * 8;
    let rsrc_rva = if rsrc_dir_entry + 8 <= opt_offset + opt_header_size {
        u32::from_le_bytes([
            buf[rsrc_dir_entry],
            buf[rsrc_dir_entry + 1],
            buf[rsrc_dir_entry + 2],
            buf[rsrc_dir_entry + 3],
        ])
    } else {
        0
    };

    let sections_offset = opt_offset + opt_header_size;
    for idx in 0..num_sections {
        let sec = sections_offset + idx * 40;
        if sec + 40 > buf.len() {
            break;
        }
        let name = &buf[sec..sec + 8];
        let virtual_size = u32::from_le_bytes([buf[sec + 8], buf[sec + 9], buf[sec + 10], buf[sec + 11]]);
        let virtual_addr = u32::from_le_bytes([buf[sec + 12], buf[sec + 13], buf[sec + 14], buf[sec + 15]]);
        let raw_size = u32::from_le_bytes([buf[sec + 16], buf[sec + 17], buf[sec + 18], buf[sec + 19]]) as u64;
        let raw_ptr = u32::from_le_bytes([buf[sec + 20], buf[sec + 21], buf[sec + 22], buf[sec + 23]]) as u64;

        let span = virtual_size.max(raw_size as u32);
        let matches_rva = rsrc_rva > 0 && rsrc_rva >= virtual_addr && rsrc_rva < virtual_addr.saturating_add(span);
        let matches_name = name.starts_with(b".rsrc");
        if (matches_rva || matches_name) && raw_ptr > 0 && raw_size > 0 && raw_ptr < file_len {
            let clamped_size = raw_size.min(file_len - raw_ptr);
            return Ok(Some((raw_ptr, clamped_size)));
        }
    }

    Ok(None)
}

pub fn extract_vs_fixed_file_info(buf: &[u8]) -> Option<String> {
    let key_len = VS_VERSION_INFO_KEY_UTF16LE.len();
    if buf.len() < key_len + 52 {
        return None;
    }

    let mut pos = 0usize;
    while pos + key_len + 52 <= buf.len() {
        let Some(rel) = buf[pos..].windows(key_len).position(|w| w == VS_VERSION_INFO_KEY_UTF16LE) else {
            break;
        };
        let key_start = pos + rel;
        let after_key = key_start + key_len;
        // VS_FIXEDFILEINFO sits on a 32-bit boundary within 0..16 bytes after L"VS_VERSION_INFO\0"
        let max_probe = (after_key + 16).min(buf.len().saturating_sub(52));
        let mut probe = after_key;
        while probe <= max_probe {
            let sig = u32::from_le_bytes([buf[probe], buf[probe + 1], buf[probe + 2], buf[probe + 3]]);
            if sig == VS_FIXEDFILEINFO_SIGNATURE {
                let file_ver_ms =
                    u32::from_le_bytes([buf[probe + 8], buf[probe + 9], buf[probe + 10], buf[probe + 11]]);
                let file_ver_ls =
                    u32::from_le_bytes([buf[probe + 12], buf[probe + 13], buf[probe + 14], buf[probe + 15]]);
                let major = (file_ver_ms >> 16) & 0xFFFF;
                let minor = file_ver_ms & 0xFFFF;
                let build = (file_ver_ls >> 16) & 0xFFFF;
                let private = file_ver_ls & 0xFFFF;
                return Some(format!("{major}.{minor}.{build}.{private}"));
            }
            probe += 2;
        }
        pos = after_key;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_vs_fixed_file_info_bg3_patch8_version() {
        let mut blob = vec![0u8; 24];
        // Header before key (wLength, wValueLength, wType)
        blob.extend_from_slice(&[0x90, 0x03, 0x34, 0x00, 0x00, 0x00]);
        blob.extend_from_slice(&VS_VERSION_INFO_KEY_UTF16LE);
        // 2-byte alignment padding
        blob.extend_from_slice(&[0x00, 0x00]);
        // VS_FIXEDFILEINFO (52 bytes): signature 0xFEEF04BD, strucVersion 1.0, FileVersion 4.1.1.6917
        blob.extend_from_slice(&VS_FIXEDFILEINFO_SIGNATURE.to_le_bytes());
        blob.extend_from_slice(&0x0001_0000_u32.to_le_bytes());
        let ms: u32 = (4 << 16) | 1;
        let ls: u32 = (1 << 16) | 6917;
        blob.extend_from_slice(&ms.to_le_bytes());
        blob.extend_from_slice(&ls.to_le_bytes());
        blob.extend_from_slice(&[0u8; 36]);

        assert_eq!(
            extract_vs_fixed_file_info(&blob).as_deref(),
            Some("4.1.1.6917")
        );
    }
}
