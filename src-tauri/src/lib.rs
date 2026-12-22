use serde::Serialize;
use base64::Engine;
use tauri::{menu::{Menu,MenuItem},tray::TrayIconBuilder,webview::WebviewWindowBuilder,WebviewUrl,Emitter,Manager,WindowEvent};

/// One top-level window as the overlay needs it (physical pixels). `z` is 0 for the top-most window.
#[derive(Clone, Serialize)]
struct DesktopWindow {
    id: u64,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    z: i32,
    maximized: bool,
    is_fullscreen: bool,
    is_taskbar: bool,
}

#[derive(Serialize)]
struct DesktopState {
    windows: Vec<DesktopWindow>,
}

#[cfg(target_os = "windows")]
fn enumerate_desktop_windows() -> Vec<DesktopWindow> {
    use std::mem::size_of;
    use windows_sys::Win32::Foundation::{BOOL, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Dwm::DwmGetWindowAttribute;
    use windows_sys::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId,
        GetWindowTextLengthW, GetWindowTextW, IsIconic, IsWindowVisible, IsZoomed,
        GWL_EXSTYLE, GWL_STYLE, WS_CAPTION, WS_THICKFRAME, WS_EX_TOOLWINDOW,
    };

    unsafe fn class_name(hwnd: windows_sys::Win32::Foundation::HWND) -> String {
        let mut buffer = [0u16; 96];
        let length = GetClassNameW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32);
        if length <= 0 { String::new() } else { String::from_utf16_lossy(&buffer[..length as usize]) }
    }

    unsafe extern "system" fn collect(hwnd: windows_sys::Win32::Foundation::HWND, data: LPARAM) -> BOOL {
        let output = &mut *(data as *mut Vec<DesktopWindow>);
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
            return 1;
        }

        // EnumWindows walks the z-order from the top, so the number of windows kept so far is this window's z.
        let z = output.iter().filter(|window| !window.is_taskbar).count() as i32;

        let class = class_name(hwnd);
        // The taskbars are reported separately so the overlay can use their real geometry.
        if class == "Shell_TrayWnd" || class == "Shell_SecondaryTrayWnd" {
            let mut rect: RECT = std::mem::zeroed();
            if GetWindowRect(hwnd, &mut rect) != 0 && rect.right > rect.left && rect.bottom > rect.top {
                output.push(DesktopWindow {
                    id: hwnd as usize as u64,
                    left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
                    z: -1, maximized: false, is_fullscreen: false, is_taskbar: true,
                });
            }
            return 1;
        }
        // The desktop itself and shell plumbing cover the whole screen and must never count as windows
        // (or as a "full-screen app").
        if matches!(class.as_str(), "Progman" | "WorkerW" | "Windows.UI.Core.CoreWindow" | "XamlExplorerHostIslandWindow" | "ApplicationFrameInputSinkWindow") {
            return 1;
        }

        // Windows on other virtual desktops and suspended UWP apps are "visible" but cloaked.
        let mut cloaked: u32 = 0;
        if DwmGetWindowAttribute(hwnd, 14 /* DWMWA_CLOAKED */, &mut cloaked as *mut u32 as *mut _, size_of::<u32>() as u32) == 0 && cloaked != 0 {
            return 1;
        }

        let mut process_id = 0u32;
        GetWindowThreadProcessId(hwnd, &mut process_id);
        if process_id == GetCurrentProcessId() {
            return 1;
        }

        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if ex_style & WS_EX_TOOLWINDOW != 0 {
            return 1;
        }

        let title_len = GetWindowTextLengthW(hwnd);
        if title_len <= 0 {
            return 1;
        }
        let mut title = vec![0u16; (title_len + 1) as usize];
        let copied = GetWindowTextW(hwnd, title.as_mut_ptr(), title.len() as i32);
        if copied <= 0 {
            return 1;
        }

        let mut rect: RECT = std::mem::zeroed();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return 1;
        }

        // Prefer DWM's visible frame bounds so invisible resize borders do not collect snow.
        let mut visible_rect: RECT = std::mem::zeroed();
        if DwmGetWindowAttribute(
            hwnd,
            9, // DWMWA_EXTENDED_FRAME_BOUNDS
            &mut visible_rect as *mut RECT as *mut _,
            size_of::<RECT>() as u32,
        ) == 0 {
            rect = visible_rect;
        }

        if rect.right - rect.left < 120 || rect.bottom - rect.top < 70 {
            return 1;
        }

        // A maximized window normally leaves the taskbar visible. Only a window without a caption or frame
        // that covers its whole monitor (borderless or exclusive full-screen) counts as full-screen.
        let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let mut monitor_info: MONITORINFO = std::mem::zeroed();
        monitor_info.cbSize = size_of::<MONITORINFO>() as u32;
        let covers_monitor = !monitor.is_null()
            && GetMonitorInfoW(monitor, &mut monitor_info) != 0
            && rect.left <= monitor_info.rcMonitor.left + 2
            && rect.top <= monitor_info.rcMonitor.top + 2
            && rect.right >= monitor_info.rcMonitor.right - 2
            && rect.bottom >= monitor_info.rcMonitor.bottom - 2;
        // Detect by actual monitor coverage rather than window style. Some games,
        // video players and borderless apps retain caption/frame style bits while
        // still covering the entire display; those must suppress the desktop overlay.
        let is_fullscreen = covers_monitor;

        output.push(DesktopWindow {
            id: hwnd as usize as u64,
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            z,
            maximized: IsZoomed(hwnd) != 0,
            is_fullscreen,
            is_taskbar: false,
        });
        1
    }

    let mut windows: Vec<DesktopWindow> = Vec::new();
    unsafe {
        EnumWindows(Some(collect), &mut windows as *mut Vec<DesktopWindow> as LPARAM);
    }
    windows
}

#[cfg(not(target_os = "windows"))]
fn enumerate_desktop_windows() -> Vec<DesktopWindow> {
    Vec::new()
}

#[tauri::command]
fn get_desktop_state() -> DesktopState {
    DesktopState { windows: enumerate_desktop_windows() }
}

/// Overlays must never take keyboard focus away from the app the user is working in, even when they
/// briefly accept mouse input to let the user drag an object.
#[cfg(target_os = "windows")]
fn make_overlay_non_activating(window: &tauri::WebviewWindow) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW};
    if let Ok(native) = window.hwnd() {
        let hwnd = native.0 as windows_sys::Win32::Foundation::HWND;
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW) as isize);
        }
    }
}
#[cfg(not(target_os = "windows"))]
fn make_overlay_non_activating(_window: &tauri::WebviewWindow) {}

#[tauri::command]
fn set_desktop_wallpaper(app: tauri::AppHandle, data_url: String) -> Result<String, String> {
    let (header, encoded) = data_url.split_once(',').ok_or("Invalid image data")?;
    let mime = header.strip_prefix("data:").and_then(|value| value.strip_suffix(";base64")).ok_or("Unsupported image data")?;
    let extension = match mime {
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/bmp" => "bmp",
        _ => return Err("Choose a JPG, PNG or BMP image".into()),
    };
    let bytes = base64::engine::general_purpose::STANDARD.decode(encoded).map_err(|_| "Could not read image data")?;
    if bytes.len() > 20 * 1024 * 1024 { return Err("Please choose an image smaller than 20 MB".into()); }
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let path = directory.join(format!("winterfall-wallpaper.{}", extension));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::ffi::{OsStrExt, OsStringExt};
        use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETDESKWALLPAPER, SPI_SETDESKWALLPAPER, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE};
        let original_record = directory.join("winterfall-original-wallpaper.txt");
        if !original_record.exists() {
            let mut buffer = vec![0u16; 32768];
            let ok = unsafe { SystemParametersInfoW(SPI_GETDESKWALLPAPER, buffer.len() as u32, buffer.as_mut_ptr() as *mut _, 0) };
            if ok != 0 {
                let end = buffer.iter().position(|v| *v == 0).unwrap_or(buffer.len());
                let current = std::ffi::OsString::from_wide(&buffer[..end]);
                let _ = std::fs::write(&original_record, std::path::PathBuf::from(current).to_string_lossy().as_bytes());
            }
        }
        let wide: Vec<u16> = path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
        let result = unsafe { SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, wide.as_ptr() as *mut _, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE) };
        if result == 0 { return Err("Windows could not apply this wallpaper".into()); }
    }
    #[cfg(not(target_os = "windows"))]
    return Err("Desktop wallpaper is supported on Windows only".into());
    #[allow(unreachable_code)]
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn restore_original_wallpaper(app: tauri::AppHandle) -> Result<(), String> {
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let record = directory.join("winterfall-original-wallpaper.txt");
    let path = std::fs::read_to_string(&record).map_err(|_| "No previous wallpaper has been recorded yet".to_string())?;
    if !std::path::Path::new(&path).exists() { return Err("The previous wallpaper file is no longer available".into()); }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_SETDESKWALLPAPER, SPIF_SENDCHANGE, SPIF_UPDATEINIFILE};
        let wide: Vec<u16> = std::path::Path::new(&path).as_os_str().encode_wide().chain(std::iter::once(0)).collect();
        let result = unsafe { SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, wide.as_ptr() as *mut _, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE) };
        if result == 0 { return Err("Windows could not restore the previous wallpaper".into()); }
        let _ = std::fs::remove_file(record);
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    Err("Wallpaper restore is supported on Windows only".into())
}

#[tauri::command]
fn export_local_media(app: tauri::AppHandle, path: String) -> Result<String, String> {
    let root = app.path().app_data_dir().map_err(|e| e.to_string())?
        .canonicalize().map_err(|e| e.to_string())?;
    let target = std::path::PathBuf::from(path).canonicalize().map_err(|e| e.to_string())?;
    if !target.starts_with(&root) { return Err("Only Snowfall's own imported media can be exported".into()); }
    let metadata = std::fs::metadata(&target).map_err(|e| e.to_string())?;
    if metadata.len() > 100 * 1024 * 1024 { return Err("Media file exceeds the 100 MB backup limit".into()); }
    let extension = target.extension().and_then(|x| x.to_str()).unwrap_or("").to_ascii_lowercase();
    let mime = match extension.as_str() {
        "jpg" | "jpeg" => "image/jpeg", "png" => "image/png", "bmp" => "image/bmp",
        "mp3" => "audio/mpeg", "wav" => "audio/wav", "ogg" => "audio/ogg",
        "m4a" | "aac" => "audio/mp4", "flac" => "audio/flac", "webm" => "audio/webm",
        _ => return Err("Unsupported media type for backup".into()),
    };
    let bytes = std::fs::read(&target).map_err(|e| e.to_string())?;
    Ok(format!("data:{};base64,{}", mime, base64::engine::general_purpose::STANDARD.encode(bytes)))
}

#[tauri::command]
fn import_wallpaper(app: tauri::AppHandle, data_url: String) -> Result<String, String> {
    let (header, encoded) = data_url.split_once(',').ok_or("Invalid image data")?;
    let mime = header.strip_prefix("data:").and_then(|v| v.strip_suffix(";base64")).ok_or("Unsupported image data")?;
    let extension = match mime { "image/jpeg"=>"jpg", "image/png"=>"png", "image/bmp"=>"bmp", _=>return Err("Choose JPG, PNG or BMP".into()) };
    let bytes=base64::engine::general_purpose::STANDARD.decode(encoded).map_err(|_|"Could not decode image")?;
    if bytes.len()>40*1024*1024{return Err("Wallpaper must be smaller than 40 MB".into());}
    let directory=app.path().app_data_dir().map_err(|e|e.to_string())?.join("wallpapers");
    std::fs::create_dir_all(&directory).map_err(|e|e.to_string())?;
    let stamp=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e|e.to_string())?.as_millis();
    let path=directory.join(format!("winterfall-{stamp}.{extension}"));
    std::fs::write(&path,bytes).map_err(|e|e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}


#[tauri::command]
fn import_audio(app: tauri::AppHandle, data_url: String) -> Result<String, String> {
    let (header, encoded) = data_url.split_once(',').ok_or("Invalid audio data")?;
    let mime = header.strip_prefix("data:").and_then(|v| v.strip_suffix(";base64")).ok_or("Unsupported audio data")?;
    let extension = match mime {
        "audio/mpeg" => "mp3", "audio/wav" | "audio/x-wav" => "wav",
        "audio/ogg" => "ogg", "audio/mp4" | "audio/aac" => "m4a",
        "audio/flac" => "flac", "audio/webm" => "webm",
        _ => return Err("Supported audio formats: MP3, WAV, OGG, M4A, FLAC and WebM".into())
    };
    let bytes = base64::engine::general_purpose::STANDARD.decode(encoded).map_err(|_| "Could not decode audio")?;
    if bytes.len() > 100 * 1024 * 1024 { return Err("Audio files must be smaller than 100 MB".into()); }
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?.join("audio");
    std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
    let path = directory.join(format!("winterfall-audio-{stamp}.{extension}"));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn set_wallpaper_from_path(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let root=app.path().app_data_dir().map_err(|e|e.to_string())?.join("wallpapers").canonicalize().map_err(|e|e.to_string())?;
    let file=std::path::PathBuf::from(path).canonicalize().map_err(|e|e.to_string())?;
    if !file.starts_with(&root){return Err("Wallpaper must be inside Snowfall's imported collection".into());}
    #[cfg(target_os = "windows")]
    { use std::os::windows::ffi::{OsStrExt,OsStringExt}; use windows_sys::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW,SPI_GETDESKWALLPAPER,SPI_SETDESKWALLPAPER,SPIF_SENDCHANGE,SPIF_UPDATEINIFILE};
      let record=app.path().app_data_dir().map_err(|e|e.to_string())?.join("winterfall-original-wallpaper.txt");
      if !record.exists(){let mut buffer=vec![0u16;32768];let ok=unsafe{SystemParametersInfoW(SPI_GETDESKWALLPAPER,buffer.len() as u32,buffer.as_mut_ptr() as *mut _,0)};if ok!=0{let end=buffer.iter().position(|v|*v==0).unwrap_or(buffer.len());let current=std::ffi::OsString::from_wide(&buffer[..end]);let _=std::fs::write(&record,std::path::PathBuf::from(current).to_string_lossy().as_bytes());}}
      let wide:Vec<u16>=file.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
      let result=unsafe{SystemParametersInfoW(SPI_SETDESKWALLPAPER,0,wide.as_ptr() as *mut _,SPIF_UPDATEINIFILE|SPIF_SENDCHANGE)};
      if result==0{return Err("Windows could not apply this wallpaper".into());} Ok(()) }
    #[cfg(not(target_os = "windows"))]
    Err("Wallpaper is supported on Windows only".into())
}

#[cfg(target_os = "windows")]
fn attach_wallpaper_window_to_desktop(hwnd: windows_sys::Win32::Foundation::HWND) -> Result<(), String> {
    use windows_sys::Win32::Foundation::{BOOL, LPARAM, HWND};
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    struct Search { shell: Vec<u16>, worker: Vec<u16>, found: HWND }
    unsafe extern "system" fn find_worker(top: HWND, data: LPARAM) -> BOOL {
        let search = &mut *(data as *mut Search);
        let shell = FindWindowExW(top, std::ptr::null_mut(), search.shell.as_ptr(), std::ptr::null());
        if !shell.is_null() {
            let worker = FindWindowExW(std::ptr::null_mut(), top, search.worker.as_ptr(), std::ptr::null());
            if !worker.is_null() { search.found = worker; return 0; }
        }
        1
    }
    let progman_name: Vec<u16> = "Progman".encode_utf16().chain(std::iter::once(0)).collect();
    let progman = unsafe { FindWindowW(progman_name.as_ptr(), std::ptr::null()) };
    if !progman.is_null() { unsafe { SendMessageW(progman, 0x052C, 0, 0); } }
    let mut search = Search {
        shell: "SHELLDLL_DefView".encode_utf16().chain(std::iter::once(0)).collect(),
        worker: "WorkerW".encode_utf16().chain(std::iter::once(0)).collect(),
        found: std::ptr::null_mut(),
    };
    unsafe { EnumWindows(Some(find_worker), &mut search as *mut Search as LPARAM); }
    if search.found.is_null() { return Err("Windows desktop wallpaper host was not found".into()); }
    unsafe {
        SetParent(hwnd, search.found);
        let style = GetWindowLongW(hwnd, GWL_STYLE);
        SetWindowLongW(hwnd, GWL_STYLE, (style & !(WS_POPUP as i32)) | WS_CHILD as i32);
        let ok = SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        if ok == 0 { return Err("Could not position the animated wallpaper behind desktop icons".into()); }
    }
    Ok(())
}

fn spawn_animated_wallpaper(app: &tauri::AppHandle, path: &std::path::Path) -> Result<(), String> {
    let old: Vec<_> = app.webview_windows().into_iter()
        .filter(|(label, _)| label.starts_with("animated-wallpaper-"))
        .map(|(_, window)| window).collect();
    for window in old { let _ = window.close(); }
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    for (index, monitor) in monitors.iter().enumerate() {
        let position = monitor.position();
        let size = monitor.size();
        let scale = monitor.scale_factor();
        let window = WebviewWindowBuilder::new(app, format!("animated-wallpaper-{index}"), WebviewUrl::App("index.html?wallpaper=1".into()))
            .title("Snowfall Animated Wallpaper")
            .position(position.x as f64 / scale, position.y as f64 / scale)
            .inner_size(size.width as f64 / scale, size.height as f64 / scale)
            .decorations(false).shadow(false).skip_taskbar(true).focused(false).visible(false).resizable(false)
            .build().map_err(|e| e.to_string())?;
        #[cfg(target_os = "windows")]
        {
            let native = window.hwnd().map_err(|e| e.to_string())?;
            attach_wallpaper_window_to_desktop(native.0 as windows_sys::Win32::Foundation::HWND)?;
        }
        window.show().map_err(|e| e.to_string())?;
    }
    let _ = path;
    Ok(())
}

#[tauri::command]
async fn set_animated_wallpaper(app: tauri::AppHandle, data_url: String) -> Result<(), String> {
    let (header, encoded) = data_url.split_once(',').ok_or("Invalid media data")?;
    let mime = header.strip_prefix("data:").and_then(|v| v.strip_suffix(";base64")).ok_or("Unsupported media data")?;
    let extension = match mime { "video/mp4"=>"mp4", "video/webm"=>"webm", "image/gif"=>"gif", _=>return Err("Choose MP4, WebM or GIF media".into()) };
    let bytes = base64::engine::general_purpose::STANDARD.decode(encoded).map_err(|_| "Could not decode media")?;
    if bytes.len() > 120 * 1024 * 1024 { return Err("Animated wallpaper must be smaller than 120 MB".into()); }
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?.join("wallpapers");
    std::fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let path = directory.join(format!("animated-current.{extension}"));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    std::fs::write(directory.join("animated-wallpaper.txt"), path.to_string_lossy().as_bytes()).map_err(|e| e.to_string())?;
    spawn_animated_wallpaper(&app, &path)
}

#[tauri::command]
fn get_animated_wallpaper_path(app: tauri::AppHandle) -> Result<String, String> {
    let record = app.path().app_data_dir().map_err(|e| e.to_string())?.join("wallpapers").join("animated-wallpaper.txt");
    let path = std::fs::read_to_string(record).map_err(|_| "No animated wallpaper is selected".to_string())?;
    if !std::path::Path::new(&path).exists() { return Err("Animated wallpaper file is missing".into()); }
    Ok(path)
}

#[tauri::command]
fn stop_animated_wallpaper(app: tauri::AppHandle) -> Result<(), String> {
    let windows: Vec<_> = app.webview_windows().into_iter()
        .filter(|(label, _)| label.starts_with("animated-wallpaper-"))
        .map(|(_, window)| window).collect();
    for window in windows { window.close().map_err(|e| e.to_string())?; }
    if let Ok(directory)=app.path().app_data_dir(){let _=std::fs::remove_file(directory.join("wallpapers").join("animated-wallpaper.txt"));}
    Ok(())
}



#[derive(Clone, Serialize)]
struct MonitorInfo {
    index: usize,
    name: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    scale_factor: f64,
}

#[tauri::command]
fn get_monitors(app: tauri::AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    Ok(monitors.into_iter().enumerate().map(|(index, monitor)| {
        let position = monitor.position();
        let size = monitor.size();
        MonitorInfo {
            index,
            name: monitor.name().cloned().unwrap_or_else(|| format!("Display {}", index + 1)),
            x: position.x, y: position.y,
            width: size.width, height: size.height,
            scale_factor: monitor.scale_factor(),
        }
    }).collect())
}










#[cfg(target_os = "windows")]
fn overlay_work_area(monitor: &tauri::Monitor) -> (i32, i32, u32, u32) {
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    let position = monitor.position();
    let point = POINT { x: position.x, y: position.y };
    let handle = unsafe { MonitorFromPoint(point, MONITOR_DEFAULTTONEAREST) };
    let mut info: MONITORINFO = unsafe { std::mem::zeroed() };
    info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
    if !handle.is_null() && unsafe { GetMonitorInfoW(handle, &mut info) } != 0 {
        let r = info.rcWork;
        return (r.left, r.top, (r.right - r.left).max(1) as u32, (r.bottom - r.top).max(1) as u32);
    }
    let size = monitor.size();
    (position.x, position.y, size.width, size.height)
}

#[cfg(not(target_os = "windows"))]
fn overlay_work_area(monitor: &tauri::Monitor) -> (i32, i32, u32, u32) {
    let position = monitor.position();
    let size = monitor.size();
    (position.x, position.y, size.width, size.height)
}

/// Make sure there is exactly one transparent, click-through overlay per connected display, sized to it.
/// Safe to call at any time: it creates missing overlays, repositions existing ones and closes stale ones.
fn reconcile_overlays(app: &tauri::AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    for (index, monitor) in monitors.iter().enumerate() {
        let label = format!("overlay-{index}");
        let (x, y, width, height) = overlay_work_area(monitor);
        let scale = monitor.scale_factor();
        if let Some(window) = app.get_webview_window(&label) {
            window.set_position(tauri::LogicalPosition::new(x as f64 / scale, y as f64 / scale)).map_err(|e| e.to_string())?;
            window.set_size(tauri::LogicalSize::new(width as f64 / scale, height as f64 / scale)).map_err(|e| e.to_string())?;
        } else {
            let overlay = WebviewWindowBuilder::new(app, label, WebviewUrl::App(format!("index.html?overlay=1&monitor={index}").into()))
                .title("Snowfall Atmosphere")
                .position(x as f64 / scale, y as f64 / scale)
                .inner_size(width as f64 / scale, height as f64 / scale)
                .transparent(true).no_redirection_bitmap(true).decorations(false).shadow(false)
                .always_on_top(true).skip_taskbar(true).focused(false).visible(true).resizable(false)
                .build().map_err(|e| e.to_string())?;
            overlay.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
            make_overlay_non_activating(&overlay);
        }
    }
    let stale: Vec<_> = app.webview_windows().into_iter()
        .filter(|(label, _)| label.strip_prefix("overlay-").and_then(|v| v.parse::<usize>().ok()).map_or(false, |index| index >= monitors.len()))
        .map(|(_, window)| window).collect();
    for window in stale { let _ = window.close(); }
    Ok(monitors.into_iter().enumerate().map(|(index, monitor)| {
        let position = monitor.position(); let size = monitor.size();
        MonitorInfo { index, name: monitor.name().cloned().unwrap_or_else(|| format!("Display {}", index + 1)),
            x: position.x, y: position.y, width: size.width, height: size.height, scale_factor: monitor.scale_factor() }
    }).collect())
}

/// Async on purpose: creating windows from a synchronous command can deadlock on Windows.
#[tauri::command]
async fn refresh_display_windows(app: tauri::AppHandle) -> Result<Vec<MonitorInfo>, String> {
    reconcile_overlays(&app)
}

#[tauri::command]
fn set_startup_enabled(app: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    if enabled { manager.enable().map_err(|e| e.to_string())?; }
    else { manager.disable().map_err(|e| e.to_string())?; }
    manager.is_enabled().map_err(|e| e.to_string())
}


#[derive(Serialize)]
struct PowerStatus { on_battery: bool, percent: u8 }
#[tauri::command]
fn get_power_status() -> Result<PowerStatus, String> {
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
        let mut status: SYSTEM_POWER_STATUS = unsafe { std::mem::zeroed() };
        let ok = unsafe { GetSystemPowerStatus(&mut status) };
        if ok == 0 { return Err("Windows power status is unavailable".into()); }
        Ok(PowerStatus { on_battery: status.ACLineStatus == 0, percent: status.BatteryLifePercent })
    }
    #[cfg(not(target_os = "windows"))]
    { Err("Battery status is supported on Windows only".into()) }
}


#[derive(Serialize)]
struct SystemMetrics { cpu_percent: f64, memory_percent: u32, memory_used_mb: u64, memory_total_mb: u64 }
#[cfg(target_os = "windows")]
static LAST_CPU_TIMES: std::sync::OnceLock<std::sync::Mutex<Option<(u64,u64,u64)>>> = std::sync::OnceLock::new();
#[tauri::command]
fn get_system_metrics() -> Result<SystemMetrics, String> {
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::Foundation::FILETIME;
        use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        use windows_sys::Win32::System::Threading::GetSystemTimes;
        let mut memory: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
        memory.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        if unsafe { GlobalMemoryStatusEx(&mut memory) } == 0 { return Err("Windows memory metrics unavailable".into()); }
        let mut idle: FILETIME = unsafe { std::mem::zeroed() };
        let mut kernel: FILETIME = unsafe { std::mem::zeroed() };
        let mut user: FILETIME = unsafe { std::mem::zeroed() };
        if unsafe { GetSystemTimes(&mut idle, &mut kernel, &mut user) } == 0 { return Err("Windows CPU metrics unavailable".into()); }
        let ticks = |t: FILETIME| ((t.dwHighDateTime as u64) << 32) | t.dwLowDateTime as u64;
        let current = (ticks(idle), ticks(kernel), ticks(user));
        let store = LAST_CPU_TIMES.get_or_init(|| std::sync::Mutex::new(None));
        let mut previous = store.lock().map_err(|e| e.to_string())?;
        let cpu = if let Some(old) = *previous {
            let idle_delta = current.0.saturating_sub(old.0);
            let total_delta = current.1.saturating_sub(old.1) + current.2.saturating_sub(old.2);
            if total_delta > 0 { ((total_delta.saturating_sub(idle_delta)) as f64 / total_delta as f64 * 100.0).clamp(0.0,100.0) } else { 0.0 }
        } else { 0.0 };
        *previous = Some(current);
        let total = memory.ullTotalPhys / 1024 / 1024;
        let available = memory.ullAvailPhys / 1024 / 1024;
        Ok(SystemMetrics { cpu_percent: cpu, memory_percent: memory.dwMemoryLoad, memory_used_mb: total.saturating_sub(available), memory_total_mb: total })
    }
    #[cfg(not(target_os = "windows"))]
    { Err("System metrics are supported on Windows only".into()) }
}









#[tauri::command]
fn app_ready()->&'static str { "Snowfall desktop service ready" }

#[cfg_attr(mobile,tauri::mobile_entry_point)]
pub fn run(){
 tauri::Builder::default()
 .plugin(tauri_plugin_opener::init())
 .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
 .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app, shortcut, event| {
   use tauri_plugin_global_shortcut::{Code, Modifiers, ShortcutState};
   if event.state() == ShortcutState::Pressed {
     if shortcut.matches(Modifiers::CONTROL | Modifiers::ALT, Code::KeyW) { let _ = app.emit("snowfall://shortcut-toggle-overlay", ()); }
     if shortcut.matches(Modifiers::CONTROL | Modifiers::ALT, Code::KeyP) { let _ = app.emit("snowfall://toggle-pause", ()); }
   }
 }).build())
 .invoke_handler(tauri::generate_handler![app_ready,get_desktop_state,set_desktop_wallpaper,restore_original_wallpaper,import_wallpaper,import_audio,export_local_media,set_wallpaper_from_path,set_animated_wallpaper,get_animated_wallpaper_path,stop_animated_wallpaper,get_power_status,get_system_metrics,get_monitors,refresh_display_windows,set_startup_enabled])
 .on_window_event(|window,event|{
   if window.label()=="main" {
     if let WindowEvent::CloseRequested{api,..}=event { api.prevent_close();let _=window.hide(); }
   }
 })
 .setup(|app|{
  use tauri_plugin_global_shortcut::GlobalShortcutExt;
  app.global_shortcut().register("ctrl+alt+w")?;
  app.global_shortcut().register("ctrl+alt+p")?;

  // The atmosphere starts with the app: one overlay per display, created here rather than by a button.
  reconcile_overlays(app.handle())?;

  // When launched by "start with Windows" only the tray icon and the overlays appear.
  if std::env::args().any(|argument| argument == "--hidden") {
   if let Some(window)=app.get_webview_window("main"){let _=window.hide();}
  }

  if let Ok(record) = app.path().app_data_dir().map(|p| p.join("wallpapers").join("animated-wallpaper.txt")) {
   if let Ok(path) = std::fs::read_to_string(record) { if std::path::Path::new(&path).exists() { let _ = spawn_animated_wallpaper(app.handle(), std::path::Path::new(&path)); } }
  }
  let show=MenuItem::with_id(app,"show","Open Snowfall",true,None::<&str>)?;
  let toggle=MenuItem::with_id(app,"toggle","Turn atmosphere on or off",true,None::<&str>)?;
  let pause=MenuItem::with_id(app,"pause","Pause or resume motion",true,None::<&str>)?;
  let sep=tauri::menu::PredefinedMenuItem::separator(app)?;
  let quit=MenuItem::with_id(app,"quit","Quit Snowfall",true,None::<&str>)?;
  let menu=Menu::with_items(app,&[&show,&toggle,&pause,&sep,&quit])?;
  let _tray=TrayIconBuilder::new().menu(&menu).tooltip("Snowfall").on_menu_event(|app,event|match event.id().as_ref(){
   "show"=>{if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.set_focus();}},
   "toggle"=>{let _=app.emit("snowfall://shortcut-toggle-overlay",());},
   "pause"=>{let _=app.emit("snowfall://toggle-pause",());},
   "quit"=>app.exit(0),_=>{}
  }).build(app)?;
  Ok(())
 })
 .run(tauri::generate_context!()).expect("error while running Snowfall");
}
