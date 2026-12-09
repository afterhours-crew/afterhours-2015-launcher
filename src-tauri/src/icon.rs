// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The game's own icon, for its tile on the console home. Read from the
//! icon resources of the game executable, which is only read: the PE
//! headers, the resource tree and the one icon picked are fetched by
//! seeking, since the executable is large. The largest icon is returned as
//! the bytes of a one-image `.ico` file (or the PNG it already is), which
//! the window shows as it is.

use std::io::{Read, Seek, SeekFrom};

use crate::detect::GAME_EXECUTABLE;

const RT_ICON: u32 = 3;
const RT_GROUP_ICON: u32 = 14;
/// Resource data larger than this is not an icon this tile would use.
const MAX_ICON_BYTES: u32 = 4 * 1024 * 1024;
/// The resource tree is small; a larger directory means a damaged file.
const MAX_TREE_BYTES: u32 = 16 * 1024 * 1024;

struct Section {
    address: u32,
    length: u32,
    file_offset: u32,
}

fn u16_at(bytes: &[u8], at: usize) -> Option<u16> {
    Some(u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?))
}

fn u32_at(bytes: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?))
}

fn read_exact_at<R: Read + Seek>(file: &mut R, offset: u64, length: usize) -> Option<Vec<u8>> {
    file.seek(SeekFrom::Start(offset)).ok()?;
    let mut out = vec![0; length];
    file.read_exact(&mut out).ok()?;
    Some(out)
}

/// A PE image's sections and its resource directory, from its headers.
struct Image {
    sections: Vec<Section>,
    resources: (u32, u32),
}

fn image<R: Read + Seek>(file: &mut R) -> Option<Image> {
    let dos = read_exact_at(file, 0, 64)?;
    if dos.get(0..2)? != b"MZ" {
        return None;
    }
    let pe = u32_at(&dos, 0x3c)? as u64;
    let head = read_exact_at(file, pe, 24)?;
    if head.get(0..4)? != b"PE\0\0" {
        return None;
    }
    let sections = u16_at(&head, 6)? as usize;
    let optional_size = u16_at(&head, 20)? as usize;
    let optional = read_exact_at(file, pe + 24, optional_size)?;
    let directories = match u16_at(&optional, 0)? {
        0x10b => 96,
        0x20b => 112,
        _ => return None,
    };
    let resources = (
        u32_at(&optional, directories + 16)?,
        u32_at(&optional, directories + 20)?,
    );
    let table = read_exact_at(file, pe + 24 + optional_size as u64, sections * 40)?;
    let sections = (0..sections)
        .map(|i| {
            let at = i * 40;
            Some(Section {
                address: u32_at(&table, at + 12)?,
                length: u32_at(&table, at + 8)?.max(u32_at(&table, at + 16)?),
                file_offset: u32_at(&table, at + 20)?,
            })
        })
        .collect::<Option<Vec<_>>>()?;
    Some(Image {
        sections,
        resources,
    })
}

impl Image {
    fn offset(&self, rva: u32) -> Option<u64> {
        self.sections
            .iter()
            .find(|s| rva >= s.address && rva - s.address < s.length)
            .map(|s| u64::from(rva - s.address) + u64::from(s.file_offset))
    }
}

/// One level of the resource tree: (id, or none for a named entry; raw offset field).
fn entries(tree: &[u8], at: usize) -> Option<Vec<(Option<u32>, u32)>> {
    let named = u16_at(tree, at + 12)? as usize;
    let ids = u16_at(tree, at + 14)? as usize;
    (0..named + ids)
        .map(|i| {
            let entry = at + 16 + i * 8;
            let name = u32_at(tree, entry)?;
            let data = u32_at(tree, entry + 4)?;
            Some(((name & 0x8000_0000 == 0).then_some(name), data))
        })
        .collect()
}

/// Follows the first entry of each level below `field` to a data entry: (RVA, size).
fn first_data(tree: &[u8], mut field: u32) -> Option<(u32, u32)> {
    for _ in 0..4 {
        if field & 0x8000_0000 == 0 {
            let at = field as usize;
            return Some((u32_at(tree, at)?, u32_at(tree, at + 4)?));
        }
        field = entries(tree, (field & 0x7fff_ffff) as usize)?.first()?.1;
    }
    None
}

fn subdirectory(tree: &[u8], at: usize, id: u32) -> Option<u32> {
    entries(tree, at)?
        .into_iter()
        .find(|(name, data)| *name == Some(id) && data & 0x8000_0000 != 0)
        .map(|(_, data)| data)
}

/// The largest icon in a PE image, as `.ico` (or PNG) file bytes.
pub fn largest_icon<R: Read + Seek>(file: &mut R) -> Option<Vec<u8>> {
    let image = image(file)?;
    let (rva, size) = image.resources;
    if size == 0 || size > MAX_TREE_BYTES {
        return None;
    }
    let tree = read_exact_at(file, image.offset(rva)?, size as usize)?;
    let read = |file: &mut R, (rva, size): (u32, u32)| -> Option<Vec<u8>> {
        if size == 0 || size > MAX_ICON_BYTES {
            return None;
        }
        read_exact_at(file, image.offset(rva)?, size as usize)
    };

    let group = read(
        file,
        first_data(&tree, subdirectory(&tree, 0, RT_GROUP_ICON)?)?,
    )?;
    let count = u16_at(&group, 4)? as usize;
    // GRPICONDIRENTRY: width, height, colours, reserved, planes, bit count,
    // bytes, icon ID. A width of 0 means 256.
    let best = (0..count)
        .filter_map(|i| {
            let at = 6 + i * 14;
            let entry = group.get(at..at + 14)?;
            let side = if entry[0] == 0 {
                256
            } else {
                u32::from(entry[0])
            };
            let bits = u16_at(entry, 6)?;
            Some((side, bits, entry.to_vec(), u16_at(entry, 12)?))
        })
        .max_by_key(|(side, bits, _, _)| (*side, *bits))?;
    let (_, _, entry, id) = best;

    let icons = subdirectory(&tree, 0, RT_ICON)?;
    let level = entries(&tree, (icons & 0x7fff_ffff) as usize)?;
    let field = level
        .into_iter()
        .find(|(name, _)| *name == Some(u32::from(id)))?
        .1;
    let data = read(file, first_data(&tree, field)?)?;
    if data.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some(data);
    }
    Some(single_ico(&entry, &data))
}

/// An `.ico` file holding one image: ICONDIR, one ICONDIRENTRY, the image.
fn single_ico(group_entry: &[u8], data: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(22 + data.len());
    out.extend_from_slice(&[0, 0, 1, 0, 1, 0]);
    // Width, height, colours, reserved, planes, bit count, as in the group.
    out.extend_from_slice(&group_entry[0..8]);
    out.extend_from_slice(&(data.len() as u32).to_le_bytes());
    out.extend_from_slice(&22u32.to_le_bytes());
    out.extend_from_slice(data);
    out
}

/// The game executable's icon, from the game folder in use. Raw bytes: the
/// window wraps them in a picture.
#[tauri::command]
pub fn game_icon(state: tauri::State<'_, crate::AppState>) -> Result<tauri::ipc::Response, String> {
    let dir = state
        .settings()
        .game_dir
        .ok_or_else(|| "No game folder yet".to_string())?;
    let mut file = std::fs::File::open(dir.join(GAME_EXECUTABLE)).map_err(|e| e.to_string())?;
    largest_icon(&mut file)
        .map(tauri::ipc::Response::new)
        .ok_or_else(|| "The game executable has no icon".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn put16(b: &mut [u8], at: usize, v: u16) {
        b[at..at + 2].copy_from_slice(&v.to_le_bytes());
    }
    fn put32(b: &mut [u8], at: usize, v: u32) {
        b[at..at + 4].copy_from_slice(&v.to_le_bytes());
    }

    /// A PE32+ image with one section holding a resource tree: one icon
    /// group listing `sizes` (side, bits, id), and one icon per id whose
    /// data is `id` repeated `side` times.
    fn pe(sizes: &[(u8, u16, u16)]) -> Vec<u8> {
        const SECTION_RVA: u32 = 0x1000;
        const SECTION_FILE: usize = 0x400;
        let mut file = vec![0u8; SECTION_FILE];
        file[0..2].copy_from_slice(b"MZ");
        put32(&mut file, 0x3c, 0x80);
        file[0x80..0x84].copy_from_slice(b"PE\0\0");
        put16(&mut file, 0x80 + 6, 1);
        put16(&mut file, 0x80 + 20, 0xf0);
        let optional = 0x80 + 24;
        put16(&mut file, optional, 0x20b);
        let table = optional + 0xf0;
        file[table..table + 5].copy_from_slice(b".rsrc");

        // The tree: root (2 types) → type dirs (1 or n ids) → lang dirs → data.
        let mut tree: Vec<u8> = Vec::new();
        let dir = |tree: &mut Vec<u8>, ids: &[(u32, u32)]| {
            let at = tree.len();
            tree.resize(at + 16 + ids.len() * 8, 0);
            put16(tree, at + 14, ids.len() as u16);
            for (i, (id, data)) in ids.iter().enumerate() {
                put32(tree, at + 16 + i * 8, *id);
                put32(tree, at + 20 + i * 8, *data);
            }
            at
        };
        let root = dir(&mut tree, &[(RT_ICON, 0), (RT_GROUP_ICON, 0)]);
        let icons = dir(
            &mut tree,
            &sizes
                .iter()
                .map(|s| (u32::from(s.2), 0))
                .collect::<Vec<_>>(),
        );
        let groups = dir(&mut tree, &[(1, 0)]);
        put32(&mut tree, root + 20, 0x8000_0000 | icons as u32);
        put32(&mut tree, root + 28, 0x8000_0000 | groups as u32);
        // Data entries and payloads come after the directories.
        let mut payloads: Vec<(usize, Vec<u8>)> = Vec::new();
        let mut group = vec![0u8; 6 + sizes.len() * 14];
        put16(&mut group, 2, 1);
        put16(&mut group, 4, sizes.len() as u16);
        for (i, (side, bits, id)) in sizes.iter().enumerate() {
            let data = vec![*id as u8; usize::from(if *side == 0 { 255 } else { *side })];
            let e = 6 + i * 14;
            group[e] = *side;
            group[e + 1] = *side;
            put16(&mut group, e + 6, *bits);
            put32(&mut group, e + 8, data.len() as u32);
            put16(&mut group, e + 12, *id);
            let lang = dir(&mut tree, &[(0x409, 0)]);
            put32(&mut tree, icons + 20 + i * 8, 0x8000_0000 | lang as u32);
            payloads.push((lang, data));
        }
        let glang = dir(&mut tree, &[(0x409, 0)]);
        put32(&mut tree, groups + 20, 0x8000_0000 | glang as u32);
        payloads.push((glang, group));
        for (lang, data) in payloads {
            let entry = tree.len();
            tree.resize(entry + 16, 0);
            put32(&mut tree, lang + 20, entry as u32);
            let at = tree.len();
            tree.extend_from_slice(&data);
            put32(&mut tree, entry, SECTION_RVA + at as u32);
            put32(&mut tree, entry + 4, data.len() as u32);
        }

        let dirs = optional + 112;
        put32(&mut file, dirs + 16, SECTION_RVA);
        put32(&mut file, dirs + 20, tree.len() as u32);
        put32(&mut file, table + 8, tree.len() as u32);
        put32(&mut file, table + 12, SECTION_RVA);
        put32(&mut file, table + 16, tree.len() as u32);
        put32(&mut file, table + 20, SECTION_FILE as u32);
        file.extend_from_slice(&tree);
        file
    }

    #[test]
    fn picks_the_largest_icon_and_wraps_it_as_an_ico() {
        let file = pe(&[(16, 32, 1), (48, 32, 2), (32, 32, 3)]);
        let ico = largest_icon(&mut Cursor::new(file)).expect("an icon");
        assert_eq!(&ico[0..6], &[0, 0, 1, 0, 1, 0]);
        assert_eq!(ico[6], 48, "width of the largest");
        assert_eq!(u32::from_le_bytes(ico[14..18].try_into().unwrap()), 48);
        assert_eq!(u32::from_le_bytes(ico[18..22].try_into().unwrap()), 22);
        assert_eq!(&ico[22..], &[2u8; 48][..]);
    }

    #[test]
    fn a_width_of_zero_means_256_and_wins() {
        let file = pe(&[(128, 32, 1), (0, 32, 2)]);
        let ico = largest_icon(&mut Cursor::new(file)).expect("an icon");
        assert_eq!(ico[6], 0);
        assert!(ico[22..].iter().all(|b| *b == 2));
    }

    #[test]
    fn more_colour_bits_win_at_the_same_size() {
        let file = pe(&[(32, 8, 1), (32, 32, 2)]);
        let ico = largest_icon(&mut Cursor::new(file)).expect("an icon");
        assert!(ico[22..].iter().all(|b| *b == 2));
    }

    #[test]
    fn anything_but_a_pe_image_has_no_icon() {
        assert_eq!(largest_icon(&mut Cursor::new(b"not an exe".to_vec())), None);
        let mut damaged = pe(&[(16, 32, 1)]);
        damaged.truncate(0x420);
        assert_eq!(largest_icon(&mut Cursor::new(damaged)), None);
    }

    /// The real game, where it is on this machine: `AFTERHOURS_GAME_EXE`.
    #[test]
    fn reads_the_installed_game_icon_when_one_is_named() {
        let Ok(path) = std::env::var("AFTERHOURS_GAME_EXE") else {
            return;
        };
        let mut file = std::fs::File::open(path).expect("the named executable");
        let ico = largest_icon(&mut file).expect("the game has an icon");
        assert_eq!(&ico[0..6], &[0, 0, 1, 0, 1, 0]);
        assert_eq!(ico[6], 0, "NFS16.exe carries a 256 px icon");
    }
}
