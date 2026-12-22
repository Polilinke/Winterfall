use std::{env, fs, path::PathBuf};

fn main() {
    ensure_windows_icon();
    tauri_build::build();
}

fn ensure_windows_icon() {
    let manifest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let icon_dir = manifest.join("icons");
    let icon_path = icon_dir.join("icon.ico");
    if icon_path.exists() {
        return;
    }

    fs::create_dir_all(&icon_dir).expect("create Tauri icon directory");
    fs::write(icon_path, make_icon()).expect("write generated Winterfall icon");
}

fn make_icon() -> Vec<u8> {
    const SIDE: usize = 32;
    let mut pixels = Vec::with_capacity(SIDE * SIDE * 4);
    for y in 0..SIDE {
        for x in 0..SIDE {
            let dx = x as f32 - 15.5;
            let dy = y as f32 - 15.5;
            let radius = (dx * dx + dy * dy).sqrt();
            let mut color = if radius <= 14.5 {
                [18u8, 34, 49, 255] // BGRA: deep blue
            } else {
                [0u8, 0, 0, 0]
            };

            let mut snowflake = false;
            for arm in 0..6 {
                let angle = arm as f32 * std::f32::consts::PI / 3.0;
                let ux = angle.cos();
                let uy = angle.sin();
                let along = dx * ux + dy * uy;
                let across = (dx * uy - dy * ux).abs();
                if along.abs() <= 11.5 && across < 1.25 {
                    snowflake = true;
                }
                for side in [-1.0f32, 1.0] {
                    let branch_angle = angle + side * std::f32::consts::PI / 3.0;
                    let bx = dx - ux * 7.0;
                    let by = dy - uy * 7.0;
                    let bux = branch_angle.cos();
                    let buy = branch_angle.sin();
                    let branch_along = bx * bux + by * buy;
                    let branch_across = (bx * buy - by * bux).abs();
                    if (0.0..=4.0).contains(&branch_along) && branch_across < 1.0 {
                        snowflake = true;
                    }
                }
            }
            if snowflake {
                color = [235, 246, 255, 255];
            }
            pixels.extend_from_slice(&color);
        }
    }

    let xor_bytes = pixels.len() as u32;
    let mask_bytes = (SIDE * 4 * SIDE) as u32;
    let image_bytes = 40 + xor_bytes + mask_bytes;
    let mut out = Vec::with_capacity(22 + image_bytes as usize);

    // ICONDIR
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());

    // ICONDIRENTRY
    out.push(SIDE as u8);
    out.push(SIDE as u8);
    out.push(0);
    out.push(0);
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&32u16.to_le_bytes());
    out.extend_from_slice(&image_bytes.to_le_bytes());
    out.extend_from_slice(&22u32.to_le_bytes());

    // BITMAPINFOHEADER (height includes the AND mask).
    out.extend_from_slice(&40u32.to_le_bytes());
    out.extend_from_slice(&(SIDE as i32).to_le_bytes());
    out.extend_from_slice(&((SIDE * 2) as i32).to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&32u16.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&xor_bytes.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());

    out.extend_from_slice(&pixels);
    out.resize(out.len() + mask_bytes as usize, 0);
    out
}
