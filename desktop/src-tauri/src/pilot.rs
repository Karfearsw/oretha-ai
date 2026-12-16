//! Oretha Pilot companion (Windows-first).
//!
//! The loop: capture frame → POST to Oretha step API with the paired
//! device token → execute the returned action with SendInput → repeat
//! until done / paused / approval / kill switch. Input injection only
//! ever happens inside a user-started session; the kill switch (pill
//! Stop button or Ctrl+Alt+S) flips an atomic flag checked before
//! every injection, so stopping is instant even mid-loop.
//!
//! Safety invariants:
//! - The pill window is excluded from screen capture
//!   (WDA_EXCLUDEFROMCAPTURE) and clicks inside its rectangle are
//!   refused, so the model can never click its own approval UI.
//! - Pilot never runs elevated. UAC / secure-desktop / admin windows
//!   are unreachable by design (UIPI); the loop pauses and the human
//!   completes those steps. It never approves UAC or types credentials
//!   (server gates enforce the credential block; this side enforces
//!   session + kill-switch + pill-rectangle rules).
//! - Frames go to the configured Oretha server only (cloud or the
//!   user's local Tinker instance) and are not stored here.
//!
//! Phase 1 element hints come from Win32 window enumeration (names,
//! bounds, ES_PASSWORD detection for native controls). Full UI
//! Automation tree walking is the next increment; canvas/Electron
//! surfaces rely on the vision model meanwhile.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager};

const DEFAULT_SERVER: &str = "https://aioretha.app";

#[derive(Clone, Serialize, Deserialize, Default)]
struct PilotConfig {
    server_url: String,
    device_token: Option<String>,
    device_id: Option<String>,
}

#[derive(Clone, Serialize, Default)]
pub struct PilotStatus {
    pub paired: bool,
    pub running: bool,
    pub paused: bool,
    pub session_id: Option<String>,
    pub message: String,
    pub approval: Option<ApprovalView>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct ApprovalView {
    pub action_id: String,
    pub summary: String,
    pub reason: String,
}

pub struct PilotState {
    config: Mutex<PilotConfig>,
    status: Mutex<PilotStatus>,
    kill: Arc<AtomicBool>,
    paused: Arc<AtomicBool>,
}

impl PilotState {
    pub fn new() -> Self {
        Self {
            config: Mutex::new(PilotConfig {
                server_url: DEFAULT_SERVER.to_string(),
                ..Default::default()
            }),
            status: Mutex::new(PilotStatus {
                message: "Pilot is idle.".to_string(),
                ..Default::default()
            }),
            kill: Arc::new(AtomicBool::new(false)),
            paused: Arc::new(AtomicBool::new(false)),
        }
    }
}

fn config_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|d| d.join("pilot.json"))
}

fn load_config(app: &AppHandle, state: &PilotState) {
    if let Some(path) = config_path(app) {
        if let Ok(raw) = std::fs::read_to_string(&path) {
            if let Ok(cfg) = serde_json::from_str::<PilotConfig>(&raw) {
                let paired = cfg.device_token.is_some();
                *state.config.lock().unwrap() = cfg;
                state.status.lock().unwrap().paired = paired;
            }
        }
    }
}

fn save_config(app: &AppHandle, state: &PilotState) {
    if let Some(path) = config_path(app) {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        // Device token at rest: app-config file, same trust level as
        // the webview cookie jar. DPAPI wrapping is a hardening step
        // before general release (docs/oretha-pilot.md).
        if let Ok(raw) = serde_json::to_string(&*state.config.lock().unwrap()) {
            let _ = std::fs::write(&path, raw);
        }
    }
}

fn set_status(app: &AppHandle, state: &PilotState, update: impl FnOnce(&mut PilotStatus)) {
    let snapshot = {
        let mut s = state.status.lock().unwrap();
        update(&mut s);
        s.clone()
    };
    let _ = app.emit("pilot-status", &snapshot);
}

/* ── Server API ─────────────────────────────────────────────────── */

#[derive(Deserialize)]
struct StepResponse {
    status: String,
    action: Option<RemoteAction>,
    approval: Option<RemoteApproval>,
    message: Option<String>,
}

#[derive(Deserialize, Clone)]
struct RemoteApproval {
    #[serde(rename = "actionId")]
    action_id: String,
    summary: String,
    reason: String,
}

#[derive(Deserialize, Clone)]
struct RemoteAction {
    kind: String,
    x: Option<i32>,
    y: Option<i32>,
    text: Option<String>,
    keys: Option<Vec<String>>,
    #[serde(rename = "scrollDy")]
    scroll_dy: Option<i32>,
    #[serde(rename = "waitMs")]
    wait_ms: Option<u64>,
    summary: String,
}

fn api_post(
    cfg: &PilotConfig,
    path: &str,
    body: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;
    let mut req = client
        .post(format!("{}{}", cfg.server_url.trim_end_matches('/'), path))
        .json(body);
    if let Some(token) = &cfg.device_token {
        req = req.bearer_auth(token);
    }
    let res = req.send().map_err(|e| format!("Could not reach Oretha: {e}"))?;
    let status = res.status();
    let value: serde_json::Value = res.json().unwrap_or(serde_json::json!({}));
    if !status.is_success() {
        let msg = value
            .get("message")
            .and_then(|m| m.as_str())
            .unwrap_or("Oretha returned an error.")
            .to_string();
        return Err(msg);
    }
    Ok(value)
}

/* ── Commands (pill window only; see capabilities/pilot.json) ───── */

#[tauri::command]
pub fn pilot_status(state: tauri::State<'_, PilotState>) -> PilotStatus {
    state.status.lock().unwrap().clone()
}

#[tauri::command]
pub fn pilot_pair(
    app: AppHandle,
    state: tauri::State<'_, PilotState>,
    code: String,
    server_url: Option<String>,
) -> Result<PilotStatus, String> {
    if let Some(url) = server_url.filter(|u| !u.trim().is_empty()) {
        state.config.lock().unwrap().server_url = url.trim().trim_end_matches('/').to_string();
    }
    let cfg = state.config.lock().unwrap().clone();
    let value = api_post(
        &cfg,
        "/api/pilot/device",
        &serde_json::json!({"op":"redeem","code":code,"name":"Windows PC"}),
    )?;
    {
        let mut cfg = state.config.lock().unwrap();
        cfg.device_token = value
            .get("token")
            .and_then(|t| t.as_str())
            .map(|s| s.to_string());
        cfg.device_id = value
            .get("deviceId")
            .and_then(|t| t.as_str())
            .map(|s| s.to_string());
    }
    save_config(&app, &state);
    set_status(&app, &state, |s| {
        s.paired = true;
        s.message = "This PC is paired. Tell Pilot what to do.".to_string();
    });
    Ok(state.status.lock().unwrap().clone())
}

#[tauri::command]
pub fn pilot_start(
    app: AppHandle,
    state: tauri::State<'_, PilotState>,
    instruction: String,
    consent_version: u32,
) -> Result<PilotStatus, String> {
    if state.status.lock().unwrap().running {
        return Err("Pilot is already running. Stop it first.".to_string());
    }
    let cfg = state.config.lock().unwrap().clone();
    if cfg.device_token.is_none() {
        return Err("Pair this PC first with the code from Oretha.".to_string());
    }
    let value = api_post(
        &cfg,
        "/api/pilot/session",
        &serde_json::json!({
            "instruction": instruction,
            "consentVersion": consent_version,
        }),
    )?;
    let session_id = value
        .get("sessionId")
        .and_then(|s| s.as_str())
        .ok_or("Oretha did not return a session.")?
        .to_string();
    state.kill.store(false, Ordering::SeqCst);
    state.paused.store(false, Ordering::SeqCst);
    set_status(&app, &state, |s| {
        s.running = true;
        s.paused = false;
        s.session_id = Some(session_id.clone());
        s.approval = None;
        s.message = "Pilot is working. Stop halts it instantly.".to_string();
    });
    spawn_loop(app.clone(), session_id);
    Ok(state.status.lock().unwrap().clone())
}

#[tauri::command]
pub fn pilot_pause(app: AppHandle, state: tauri::State<'_, PilotState>) {
    state.paused.store(true, Ordering::SeqCst);
    set_status(&app, &state, |s| {
        s.paused = true;
        s.message = "Pilot paused.".to_string();
    });
}

#[tauri::command]
pub fn pilot_resume(app: AppHandle, state: tauri::State<'_, PilotState>) {
    state.paused.store(false, Ordering::SeqCst);
    set_status(&app, &state, |s| {
        s.paused = false;
        s.message = "Pilot resumed.".to_string();
    });
}

/// Kill switch: instant halt + server-side stop. Safe to call anytime.
#[tauri::command]
pub fn pilot_stop(app: AppHandle, state: tauri::State<'_, PilotState>) {
    state.kill.store(true, Ordering::SeqCst);
    let session_id = state.status.lock().unwrap().session_id.clone();
    let cfg = state.config.lock().unwrap().clone();
    if let Some(id) = session_id {
        let _ = api_post(
            &cfg,
            &format!("/api/pilot/session/{id}"),
            &serde_json::json!({"op":"stop"}),
        );
    }
    set_status(&app, &state, |s| {
        s.running = false;
        s.paused = false;
        s.approval = None;
        s.message = "Pilot stopped.".to_string();
    });
}

#[tauri::command]
pub fn pilot_decide(
    app: AppHandle,
    state: tauri::State<'_, PilotState>,
    approve: bool,
) -> Result<(), String> {
    let (session_id, approval) = {
        let s = state.status.lock().unwrap();
        (s.session_id.clone(), s.approval.clone())
    };
    let session_id = session_id.ok_or("No Pilot session.")?;
    let approval = approval.ok_or("Nothing awaiting approval.")?;
    let cfg = state.config.lock().unwrap().clone();
    let value = api_post(
        &cfg,
        &format!("/api/pilot/session/{session_id}"),
        &serde_json::json!({
            "op": if approve { "approve" } else { "deny" },
            "actionId": approval.action_id,
        }),
    )?;
    set_status(&app, &state, |s| {
        s.approval = None;
        s.message = if approve {
            "Approved. Pilot continues.".to_string()
        } else {
            "Declined. Pilot is paused.".to_string()
        };
    });
    // Approved action executes here, on the human's explicit tap,
    // then the loop (waiting on approval) resumes stepping.
    if approve {
        if let Some(action) = value
            .get("action")
            .and_then(|a| serde_json::from_value::<RemoteAction>(a.clone()).ok())
        {
            if !state.kill.load(Ordering::SeqCst) {
                execute_action(&app, &action);
            }
        }
        state.paused.store(false, Ordering::SeqCst);
    } else {
        state.paused.store(true, Ordering::SeqCst);
    }
    Ok(())
}

#[tauri::command]
pub fn pilot_interrupt(
    app: AppHandle,
    state: tauri::State<'_, PilotState>,
    instruction: String,
) -> Result<(), String> {
    let session_id = state
        .status
        .lock()
        .unwrap()
        .session_id
        .clone()
        .ok_or("No Pilot session.")?;
    let cfg = state.config.lock().unwrap().clone();
    api_post(
        &cfg,
        &format!("/api/pilot/session/{session_id}"),
        &serde_json::json!({"op":"interrupt","instruction":instruction}),
    )?;
    state.paused.store(false, Ordering::SeqCst);
    set_status(&app, &state, |s| {
        s.paused = false;
        s.approval = None;
        s.message = "New instruction received.".to_string();
    });
    Ok(())
}

/* ── The loop ───────────────────────────────────────────────────── */

fn spawn_loop(app: AppHandle, session_id: String) {
    std::thread::spawn(move || {
        let state = app.state::<PilotState>();
        let mut last_frame_hash: u64 = 0;
        let mut unchanged = 0u32;
        loop {
            if state.kill.load(Ordering::SeqCst) {
                break;
            }
            if state.paused.load(Ordering::SeqCst)
                || state.status.lock().unwrap().approval.is_some()
            {
                std::thread::sleep(std::time::Duration::from_millis(400));
                continue;
            }
            let cfg = state.config.lock().unwrap().clone();
            let frame = match capture_frame() {
                Ok(f) => f,
                Err(e) => {
                    set_status(&app, &state, |s| {
                        s.running = false;
                        s.message = format!("Pilot could not capture the screen: {e}");
                    });
                    break;
                }
            };
            // Frame-diff skip: a static screen doesn't need a model call.
            if frame.hash == last_frame_hash {
                unchanged += 1;
                if unchanged >= 2 {
                    std::thread::sleep(std::time::Duration::from_millis(800));
                    continue;
                }
            } else {
                unchanged = 0;
                last_frame_hash = frame.hash;
            }
            let body = serde_json::json!({
                "op": "step",
                "frameJpegB64": frame.jpeg_b64,
                "frame": {
                    "activeWindowTitle": frame.active_window_title,
                    "elements": frame.elements,
                    "focusedIsPassword": frame.focused_is_password,
                },
            });
            let value = match api_post(&cfg, &format!("/api/pilot/session/{session_id}"), &body) {
                Ok(v) => v,
                Err(e) => {
                    set_status(&app, &state, |s| {
                        s.running = false;
                        s.message = e;
                    });
                    break;
                }
            };
            let step: StepResponse = match serde_json::from_value(value) {
                Ok(s) => s,
                Err(_) => {
                    set_status(&app, &state, |s| {
                        s.running = false;
                        s.message = "Oretha sent an unreadable Pilot step.".to_string();
                    });
                    break;
                }
            };
            match step.status.as_str() {
                "active" => {
                    if let Some(action) = step.action {
                        if state.kill.load(Ordering::SeqCst) {
                            break;
                        }
                        set_status(&app, &state, |s| {
                            s.message = action.summary.clone();
                        });
                        execute_action(&app, &action);
                        std::thread::sleep(std::time::Duration::from_millis(350));
                    }
                }
                "awaiting_approval" => {
                    if let Some(a) = step.approval {
                        set_status(&app, &state, |s| {
                            s.approval = Some(ApprovalView {
                                action_id: a.action_id,
                                summary: a.summary,
                                reason: a.reason,
                            });
                            s.message = "Pilot is paused for your approval.".to_string();
                        });
                    }
                }
                "paused" => {
                    state.paused.store(true, Ordering::SeqCst);
                    set_status(&app, &state, |s| {
                        s.paused = true;
                        s.message = step
                            .message
                            .unwrap_or_else(|| "Pilot paused.".to_string());
                    });
                }
                _ => {
                    set_status(&app, &state, |s| {
                        s.running = false;
                        s.approval = None;
                        s.message = step.message.unwrap_or_else(|| {
                            if step.status == "done" {
                                "Pilot finished.".to_string()
                            } else {
                                "Pilot stopped.".to_string()
                            }
                        });
                    });
                    break;
                }
            }
        }
    });
}

/* ── Platform: capture + input (Windows) ────────────────────────── */

struct CapturedFrame {
    jpeg_b64: String,
    hash: u64,
    active_window_title: String,
    elements: serde_json::Value,
    focused_is_password: bool,
}

#[cfg(windows)]
fn capture_frame() -> Result<CapturedFrame, String> {
    use base64::Engine;
    let monitors = xcap::Monitor::all().map_err(|e| e.to_string())?;
    let monitor = monitors
        .into_iter()
        .find(|m| m.is_primary())
        .ok_or("No primary monitor found.")?;
    let image = monitor.capture_image().map_err(|e| e.to_string())?;
    let (w, h) = (image.width(), image.height());
    let dynamic = image::DynamicImage::ImageRgba8(image);
    // Downscale to 1280 long edge: enough to read UI, small to send.
    let scaled = if w.max(h) > 1280 {
        dynamic.resize(1280, 1280, image::imageops::FilterType::Triangle)
    } else {
        dynamic
    };
    // Cheap frame-diff hash on a tiny grayscale thumbnail.
    let thumb = scaled.thumbnail(32, 32).to_luma8();
    let mut hash: u64 = 0xcbf29ce484222325;
    for px in thumb.pixels() {
        hash ^= px[0] as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    let mut jpeg = std::io::Cursor::new(Vec::new());
    scaled
        .to_rgb8()
        .write_to(&mut jpeg, image::ImageFormat::Jpeg)
        .map_err(|e| e.to_string())?;
    let (title, elements, focused_is_password) = win32_hints(w, h);
    Ok(CapturedFrame {
        jpeg_b64: base64::engine::general_purpose::STANDARD.encode(jpeg.into_inner()),
        hash,
        active_window_title: title,
        elements,
        focused_is_password,
    })
}

#[cfg(not(windows))]
fn capture_frame() -> Result<CapturedFrame, String> {
    Err("Pilot Phase 1 is Windows-first; this platform is not supported yet.".to_string())
}

/// Win32 hints: foreground window title, child control names/bounds
/// (normalized 0-1000), and ES_PASSWORD focus detection.
#[cfg(windows)]
fn win32_hints(screen_w: u32, screen_h: u32) -> (String, serde_json::Value, bool) {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowRect,
        GetWindowTextW, IsWindowVisible, GWL_STYLE,
    };

    const ES_PASSWORD: i32 = 0x0020;

    unsafe fn window_text(hwnd: HWND) -> String {
        let mut buf = [0u16; 256];
        let len = GetWindowTextW(hwnd, &mut buf);
        if len <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..len as usize])
    }
    unsafe fn class_name(hwnd: HWND) -> String {
        let mut buf = [0u16; 128];
        let len = GetClassNameW(hwnd, &mut buf);
        if len <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..len as usize])
    }

    struct Collect {
        items: Vec<serde_json::Value>,
        focused_is_password: bool,
        screen_w: u32,
        screen_h: u32,
    }
    unsafe extern "system" fn enum_child(hwnd: HWND, lparam: LPARAM) -> windows::core::BOOL {
        let collect = &mut *(lparam.0 as *mut Collect);
        if collect.items.len() >= 100 {
            return windows::core::BOOL(0);
        }
        if !IsWindowVisible(hwnd).as_bool() {
            return windows::core::BOOL(1);
        }
        let name = window_text(hwnd);
        let class = class_name(hwnd);
        let style = GetWindowLongW(hwnd, GWL_STYLE);
        let is_password = class.eq_ignore_ascii_case("Edit") && (style & ES_PASSWORD) != 0;
        if is_password {
            // Conservative: any visible password field in the active
            // window gates typing until the human handles it. Server
            // gate also blocks on focusedIsPassword.
            collect.focused_is_password = true;
        }
        if !name.is_empty() {
            let mut rect = RECT::default();
            if GetWindowRect(hwnd, &mut rect).is_ok() && screen_ok(collect) {
                let nx = |v: i32, total: u32| {
                    ((v as f64 / total as f64) * 1000.0).clamp(0.0, 1000.0) as i32
                };
                collect.items.push(serde_json::json!({
                    "name": name.chars().take(80).collect::<String>(),
                    "role": role_for_class(&class),
                    "x": nx(rect.left, collect.screen_w),
                    "y": nx(rect.top, collect.screen_h),
                    "w": nx(rect.right - rect.left, collect.screen_w),
                    "h": nx(rect.bottom - rect.top, collect.screen_h),
                    "isPassword": is_password,
                }));
            }
        }
        windows::core::BOOL(1)
    }
    fn screen_ok(c: &Collect) -> bool {
        c.screen_w > 0 && c.screen_h > 0
    }
    fn role_for_class(class: &str) -> &'static str {
        match class {
            "Button" => "button",
            "Edit" => "edit",
            "ComboBox" => "combobox",
            "ListBox" => "list",
            "Static" => "text",
            _ => "control",
        }
    }

    unsafe {
        let fg = GetForegroundWindow();
        let title = window_text(fg);
        let mut collect = Collect {
            items: Vec::new(),
            focused_is_password: false,
            screen_w,
            screen_h,
        };
        let _ = EnumChildWindows(
            fg,
            Some(enum_child),
            LPARAM(&mut collect as *mut Collect as isize),
        );
        // Silence unused import warning for PWSTR on some feature sets.
        let _ = PWSTR::null();
        (
            title,
            serde_json::Value::Array(collect.items),
            collect.focused_is_password,
        )
    }
}

#[cfg(windows)]
fn execute_action(app: &AppHandle, action: &RemoteAction) {
    use enigo::{Button, Coordinate, Direction, Enigo, Key, Keyboard, Mouse, Settings};

    // Refuse clicks inside the pill rectangle: the model must never
    // operate its own approval UI (also capture-excluded).
    if let (Some(x), Some(y)) = (action.x, action.y) {
        if let Some(pill) = app.get_webview_window("pilot-pill") {
            if let (Ok(pos), Ok(size)) = (pill.outer_position(), pill.outer_size()) {
                let monitors = xcap::Monitor::all().unwrap_or_default();
                if let Some(m) = monitors.iter().find(|m| m.is_primary()) {
                    let px = (x as f64 / 1000.0 * m.width() as f64) as i32;
                    let py = (y as f64 / 1000.0 * m.height() as f64) as i32;
                    if px >= pos.x
                        && px <= pos.x + size.width as i32
                        && py >= pos.y
                        && py <= pos.y + size.height as i32
                    {
                        return;
                    }
                }
            }
        }
    }

    let Ok(mut enigo) = Enigo::new(&Settings::default()) else {
        return;
    };
    let (screen_w, screen_h) = xcap::Monitor::all()
        .ok()
        .and_then(|ms| {
            ms.into_iter()
                .find(|m| m.is_primary())
                .map(|m| (m.width() as i32, m.height() as i32))
        })
        .unwrap_or((1920, 1080));
    let to_px = |x: i32, y: i32| {
        (
            (x as f64 / 1000.0 * screen_w as f64) as i32,
            (y as f64 / 1000.0 * screen_h as f64) as i32,
        )
    };

    match action.kind.as_str() {
        "move" => {
            if let (Some(x), Some(y)) = (action.x, action.y) {
                let (px, py) = to_px(x, y);
                let _ = enigo.move_mouse(px, py, Coordinate::Abs);
            }
        }
        "click" | "double_click" | "right_click" => {
            if let (Some(x), Some(y)) = (action.x, action.y) {
                let (px, py) = to_px(x, y);
                let _ = enigo.move_mouse(px, py, Coordinate::Abs);
                let button = if action.kind == "right_click" {
                    Button::Right
                } else {
                    Button::Left
                };
                let _ = enigo.button(button, Direction::Click);
                if action.kind == "double_click" {
                    std::thread::sleep(std::time::Duration::from_millis(120));
                    let _ = enigo.button(button, Direction::Click);
                }
            }
        }
        "scroll" => {
            let dy = action.scroll_dy.unwrap_or(300);
            let _ = enigo.scroll(dy / 100, enigo::Axis::Vertical);
        }
        "type" => {
            if let Some(text) = &action.text {
                let _ = enigo.text(text);
            }
        }
        "key" => {
            if let Some(keys) = &action.keys {
                for name in keys {
                    if let Some(key) = map_key(name) {
                        let _ = enigo.key(key, Direction::Click);
                    }
                }
            }
        }
        "wait" => {
            std::thread::sleep(std::time::Duration::from_millis(
                action.wait_ms.unwrap_or(800).min(15_000),
            ));
        }
        _ => {}
    }
}

#[cfg(windows)]
fn map_key(name: &str) -> Option<enigo::Key> {
    use enigo::Key;
    Some(match name.to_ascii_lowercase().as_str() {
        "enter" | "return" => Key::Return,
        "tab" => Key::Tab,
        "escape" | "esc" => Key::Escape,
        "backspace" => Key::Backspace,
        "delete" => Key::Delete,
        "space" => Key::Space,
        "up" => Key::UpArrow,
        "down" => Key::DownArrow,
        "left" => Key::LeftArrow,
        "right" => Key::RightArrow,
        "home" => Key::Home,
        "end" => Key::End,
        "pageup" => Key::PageUp,
        "pagedown" => Key::PageDown,
        "ctrl" | "control" => Key::Control,
        "alt" => Key::Alt,
        "shift" => Key::Shift,
        "win" | "meta" | "super" => Key::Meta,
        s if s.len() == 1 => Key::Unicode(s.chars().next().unwrap()),
        _ => return None,
    })
}

#[cfg(not(windows))]
fn execute_action(_app: &AppHandle, _action: &RemoteAction) {
    // Windows-first: no input injection on other platforms in Phase 1.
}

/* ── Pill window + hotkeys (called from lib.rs setup) ───────────── */

pub fn init(app: &AppHandle) {
    let state = app.state::<PilotState>();
    load_config(app, &state);
}

pub fn open_pill(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("pilot-pill") {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let built = tauri::WebviewWindowBuilder::new(
        app,
        "pilot-pill",
        tauri::WebviewUrl::App("pilot-pill.html".into()),
    )
    .title("Oretha Pilot")
    .inner_size(380.0, 460.0)
    .always_on_top(true)
    .decorations(false)
    .skip_taskbar(true)
    .resizable(false)
    .build();
    if let Ok(window) = built {
        // Exclude the pill from screen capture so Pilot never sees
        // (or clicks) its own controls. Win10 19041+.
        #[cfg(windows)]
        {
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE,
            };
            if let Ok(hwnd) = window.hwnd() {
                unsafe {
                    let _ = SetWindowDisplayAffinity(
                        windows::Win32::Foundation::HWND(hwnd.0),
                        WDA_EXCLUDEFROMCAPTURE,
                    );
                }
            }
        }
        let _ = window.show();
    }
}
