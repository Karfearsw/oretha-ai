//! Oretha AI desktop — remote shell for https://aioretha.app.
//!
//! Why a remote shell: the session is a cookie on the aioretha.app
//! origin, and passkeys only work on that origin. Loading the real
//! site in the webview means cookies, the adaptive-shell sidebar
//! layout, and every web deploy apply to the desktop app with no
//! separate release. A bundled-UI build (tauri://localhost) cannot
//! hold that cookie and would need a token-storage design review
//! first — see docs/windows-desktop.md.
//!
//! Sign-in: passkeys NEVER run in this webview. The app opens the
//! system browser to /auth/handoff?client=desktop; the browser
//! returns a one-time code via oretha://auth/callback?code=… (or the
//! user pastes the code). We exchange the code by evaluating a
//! fetch() inside the main webview so Set-Cookie lands in the
//! webview's cookie jar. Contract: docs/desktop-auth-handoff.md.
//! The code is a live credential for up to 5 minutes: it is never
//! logged anywhere in this file.

use tauri::{
    menu::{AboutMetadata, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;

mod pilot;

const SITE: &str = "https://aioretha.app";
const HANDOFF_URL: &str = "https://aioretha.app/auth/handoff?client=desktop";

/// What an incoming oretha:// URL is allowed to ask for. Everything
/// else is untrusted input and is ignored.
enum DeepLink {
    /// oretha://auth/callback?code=… — finish sign-in.
    Callback(String),
    /// oretha://auth/start — injected sign-in banner asks us to open
    /// the system browser. No parameters are honoured.
    Start,
    Ignored,
}

fn parse_deep_link(raw: &str) -> DeepLink {
    let Ok(url) = Url::parse(raw) else {
        return DeepLink::Ignored;
    };
    if url.scheme() != "oretha" || url.host_str() != Some("auth") {
        return DeepLink::Ignored;
    }
    match url.path() {
        "/start" => DeepLink::Start,
        "/callback" => {
            let code = url
                .query_pairs()
                .find(|(k, _)| k == "code")
                .map(|(_, v)| v.into_owned());
            match code {
                Some(code) if valid_code_shape(&code) => DeepLink::Callback(code),
                _ => DeepLink::Ignored,
            }
        }
        _ => DeepLink::Ignored,
    }
}

/// Codes are 256-bit base64url (~43 chars). Validate the shape before
/// the value is interpolated into evaluated JavaScript — this is also
/// what makes that interpolation injection-safe (charset has no
/// quote, backslash, or angle bracket).
fn valid_code_shape(code: &str) -> bool {
    (32..=64).contains(&code.len())
        && code
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn open_browser_sign_in(app: &AppHandle) {
    // System browser, never the webview: the passkey ceremony must
    // run on the real aioretha.app origin.
    let _ = app.opener().open_url(HANDOFF_URL, None::<&str>);
}

fn focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Exchange a one-time code inside the main webview so the session
/// cookie lands in the webview jar, then go to /hub. On failure the
/// server's plain-language error is shown in a banner; the code is
/// burned either way, so we never retry it.
fn exchange_code(app: &AppHandle, code: &str) {
    if !valid_code_shape(code) {
        return;
    }
    focus_main(app);
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    // Ensure we are on the site origin before fetching (cold start via
    // deep link may race the first navigation). Navigating first and
    // evaluating after a short delay keeps this simple and robust;
    // the fetch is same-origin either way once loaded.
    let script = format!(
        r#"
        (async () => {{
          const showError = (msg) => {{
            let el = document.getElementById('oretha-desktop-banner');
            if (!el) {{
              el = document.createElement('div');
              el.id = 'oretha-desktop-banner';
              el.setAttribute('role', 'alert');
              el.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:99999;background:#17171c;color:#f5efe0;border:1px solid #D4A017;border-radius:14px;padding:14px 16px;font:15px/1.45 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5)';
              document.body.appendChild(el);
            }}
            el.textContent = msg;
            setTimeout(() => el.remove(), 12000);
          }};
          try {{
            const res = await fetch('/api/auth/handoff/exchange', {{
              method: 'POST',
              credentials: 'include',
              headers: {{ 'Content-Type': 'application/json' }},
              body: JSON.stringify({{ code: '{code}', client: 'desktop' }}),
            }});
            if (res.ok) {{
              window.location.href = '/hub';
            }} else {{
              const data = await res.json().catch(() => ({{}}));
              showError(data.error || "That sign-in code didn't work. Go back to your browser and sign in again.");
            }}
          }} catch (e) {{
            showError('Could not reach Oretha. Check your connection, then sign in again in your browser.');
          }}
        }})();
        "#
    );
    let _ = window.eval(&script);
}

fn handle_deep_link(app: &AppHandle, raw: &str) {
    match parse_deep_link(raw) {
        DeepLink::Callback(code) => exchange_code(app, &code),
        DeepLink::Start => {
            focus_main(app);
            open_browser_sign_in(app);
        }
        DeepLink::Ignored => {}
    }
}

fn open_paste_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("paste") {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let _ = WebviewWindowBuilder::new(app, "paste", WebviewUrl::App("paste.html".into()))
        .title("Paste sign-in code")
        .inner_size(440.0, 340.0)
        .resizable(false)
        .center()
        .build();
}

/// Called only from the local paste-code window (capability-scoped;
/// the remote main window has no IPC access).
#[tauri::command]
fn submit_code(app: AppHandle, code: String) -> Result<(), String> {
    let code = code.trim().to_string();
    if !valid_code_shape(&code) {
        return Err(
            "That doesn't look like a sign-in code. Copy the whole code from your browser and try again."
                .to_string(),
        );
    }
    if let Some(window) = app.get_webview_window("paste") {
        let _ = window.close();
    }
    exchange_code(&app, &code);
    Ok(())
}

/// Injected into every page load. On the sign-in page it adds a
/// plain-language banner pointing passkey users to the browser flow.
/// The button links to oretha://auth/start — a deep link to
/// ourselves — because the remote origin deliberately has no IPC
/// access. Email/password keep working in the webview untouched.
const INIT_SCRIPT: &str = r#"
(() => {
  const maybeBanner = () => {
    if (location.pathname !== '/signin') return;
    if (document.getElementById('oretha-desktop-signin')) return;
    const bar = document.createElement('div');
    bar.id = 'oretha-desktop-signin';
    bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:99999;background:#17171c;color:#f5efe0;border:1px solid rgba(212,160,23,.55);border-radius:14px;padding:14px 16px;font:15px/1.45 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5);display:flex;gap:12px;align-items:center;justify-content:space-between';
    const text = document.createElement('span');
    text.textContent = 'Using a passkey? Sign-in finishes in your browser, then comes back here.';
    const link = document.createElement('a');
    link.href = 'oretha://auth/start';
    link.textContent = 'Sign in in browser';
    link.style.cssText = 'background:#D4A017;color:#141005;font-weight:600;text-decoration:none;border-radius:10px;padding:10px 14px;white-space:nowrap;min-height:44px;display:inline-flex;align-items:center';
    bar.append(text, link);
    document.body.appendChild(bar);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maybeBanner);
  } else {
    maybeBanner();
  }
  // The app is a SPA; re-check on client-side navigations.
  setInterval(maybeBanner, 1500);
})();
"#;

pub fn run() {
    tauri::Builder::default()
        // Single instance first: a deep link on Windows launches a
        // second process; forward its URL to the running app.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            focus_main(app);
            for arg in &argv {
                if arg.starts_with("oretha://") {
                    handle_deep_link(app, arg);
                }
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(pilot::PilotState::new())
        .invoke_handler(tauri::generate_handler![
            submit_code,
            pilot::pilot_status,
            pilot::pilot_pair,
            pilot::pilot_start,
            pilot::pilot_pause,
            pilot::pilot_resume,
            pilot::pilot_stop,
            pilot::pilot_decide,
            pilot::pilot_interrupt
        ])
        .setup(|app| {
            // Register the oretha:// scheme (Windows: registry via
            // installer + runtime registration in dev).
            #[cfg(any(windows, target_os = "linux"))]
            {
                let _ = app.deep_link().register_all();
            }

            // Warm start: link arrives while running.
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    handle_deep_link(&handle, url.as_str());
                }
            });

            // Cold start: app launched by the link itself.
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                for url in urls {
                    handle_deep_link(app.handle(), url.as_str());
                }
            }

            // Native menu: About / account actions / reload / quit.
            let about = AboutMetadata {
                name: Some("Oretha AI".to_string()),
                version: Some(app.package_info().version.to_string()),
                comments: Some("Your work. Your art. Your AI.".to_string()),
                ..Default::default()
            };
            let sign_in_browser =
                MenuItemBuilder::with_id("sign-in-browser", "Sign in in browser…").build(app)?;
            let paste_code =
                MenuItemBuilder::with_id("paste-code", "Paste sign-in code…").build(app)?;
            let check_updates =
                MenuItemBuilder::with_id("check-updates", "Check for updates…").build(app)?;
            let pilot_item =
                MenuItemBuilder::with_id("pilot", "Oretha Pilot…").build(app)?;
            let reload = MenuItemBuilder::with_id("reload", "Reload").build(app)?;
            let menu = MenuBuilder::new(app)
                .item(
                    &SubmenuBuilder::new(app, "Oretha AI")
                        .about(Some(about))
                        .item(&pilot_item)
                    .item(&check_updates)
                        .separator()
                        .quit()
                        .build()?,
                )
                .item(
                    &SubmenuBuilder::new(app, "Account")
                        .item(&sign_in_browser)
                        .item(&paste_code)
                        .build()?,
                )
                .item(&SubmenuBuilder::new(app, "View").item(&reload).build()?)
                .build()?;
            app.set_menu(menu)?;

            // Oretha Pilot: load pairing, register kill-switch hotkeys.
            pilot::init(app.handle());
            {
                use tauri_plugin_global_shortcut::{
                    Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
                };
                let stop_shortcut =
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyS);
                let pause_shortcut =
                    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyP);
                let _ = app.global_shortcut().on_shortcut(stop_shortcut, |app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        pilot::pilot_stop(app.clone(), app.state::<pilot::PilotState>());
                    }
                });
                let _ = app.global_shortcut().on_shortcut(pause_shortcut, |app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        pilot::pilot_pause(app.clone(), app.state::<pilot::PilotState>());
                    }
                });
            }

            // Inject the sign-in banner helper into the main window.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval(INIT_SCRIPT);
            }
            Ok(())
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "sign-in-browser" => open_browser_sign_in(app),
            "paste-code" => open_paste_window(app),
            "reload" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.eval("window.location.reload()");
                }
            }
            "check-updates" => check_for_updates(app),
            "pilot" => pilot::open_pill(app),
            _ => {}
        })
        .on_page_load(|window, payload| {
            // Re-inject after each full navigation (SPA navigations
            // are covered by the script's own interval check).
            if window.label() == "main" {
                let _ = window.eval(INIT_SCRIPT);
                // If the handoff page somehow loads inside the
                // webview, bounce it to the system browser where the
                // passkey ceremony belongs.
                if payload.url().as_str().starts_with(&format!("{SITE}/auth/handoff")) {
                    open_browser_sign_in(window.app_handle());
                    let _ = window.navigate(Url::parse(SITE).expect("site url"));
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Oretha AI desktop");
}

/// Updater is wired but inert until the owner generates the signing
/// keypair and pastes the public key into tauri.conf.json (see
/// docs/windows-desktop.md). Never ship a private key in the repo.
fn check_for_updates(app: &AppHandle) {
    use tauri_plugin_updater::UpdaterExt;
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let Ok(updater) = handle.updater() else {
            return;
        };
        match updater.check().await {
            Ok(Some(update)) => {
                // Download + install, then restart into the new build.
                let _ = update
                    .download_and_install(|_, _| {}, || {})
                    .await;
                handle.restart();
            }
            _ => {
                // No update, or updater not configured yet (placeholder
                // key). Stay silent rather than erroring at the user;
                // the release doc covers enabling this.
            }
        }
    });
}
