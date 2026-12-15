#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! LOGOS Clinic desktop. A small Rust shell around the app's own Node.js server:
//! it keeps the clinic's records on this computer, opens the window, and installs
//! new versions published from the GitHub repository.

mod home;
mod server;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, RunEvent, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;

use home::{clean_address, valid_pin, Home, Role};
use server::Server;

const UPDATE_EVERY: Duration = Duration::from_secs(4 * 60 * 60);
const RESTARTS: u32 = 3;

#[derive(Clone, Serialize)]
#[serde(tag = "step", rename_all = "kebab-case")]
enum Screen {
    /// First run: which computer is this?
    Choose,
    /// The main computer still needs its sign-in codes.
    Codes,
    Starting,
    Failed,
}

struct Shell {
    home: Home,
    server: Mutex<Option<Server>>,
    screen: Mutex<Screen>,
    /// Where the window may go: this computer's server or the chosen address.
    allowed: Mutex<Option<Url>>,
    /// Set while a server is being started or watched, so there is only ever one.
    serving: AtomicBool,
    updating: AtomicBool,
    closing: AtomicBool,
}

fn say(app: &AppHandle, ar: &str, en: &str, kind: MessageDialogKind) {
    app.dialog().message(format!("{ar}\n\n{en}")).title("LOGOS Clinic").kind(kind).show(|_| {});
}

fn codes_missing(home: &Home) -> bool {
    let s = home.settings();
    ["LOGOS_DOCTOR_PIN", "LOGOS_SECRETARY_PIN", "LOGOS_ADMIN_PIN"].iter().any(|k| s.get(*k).map_or(true, |v| v.is_empty()))
}

/* ------------------------------- opening ------------------------------- */

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

fn show_window(app: &AppHandle) {
    if let Some(w) = main_window(app) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn show(app: &AppHandle, screen: Screen) {
    *app.state::<Shell>().screen.lock().unwrap() = screen;
}

fn go_to(app: &AppHandle, url: Url) {
    *app.state::<Shell>().allowed.lock().unwrap() = Some(url.clone());
    if let Some(w) = main_window(app) {
        let _ = w.navigate(url);
    }
}

fn start_page() -> Url {
    Url::parse(if cfg!(windows) { "http://tauri.localhost/" } else { "tauri://localhost/" }).unwrap()
}

/// Opens whatever this computer was set up to be.
fn open_app(app: &AppHandle) {
    let shell = app.state::<Shell>();
    match shell.home.role() {
        None => show(app, Screen::Choose),
        Some(Role::Connected { url }) => match clean_address(&url) {
            Some(url) => go_to(app, url),
            None => show(app, Screen::Choose),
        },
        Some(Role::Main) if codes_missing(&shell.home) => show(app, Screen::Codes),
        Some(Role::Main) => {
            show(app, Screen::Starting);
            if shell.serving.swap(true, Ordering::SeqCst) {
                return;
            }
            let app = app.clone();
            std::thread::spawn(move || {
                run_server(&app);
                app.state::<Shell>().serving.store(false, Ordering::SeqCst);
            });
        }
    }
}

/// Starts the server, then watches it and starts it again if it stops by itself.
fn run_server(app: &AppHandle) {
    let shell = app.state::<Shell>();
    let program = app.path().resource_dir().map(|d| d.join("server"));
    for _ in 0..=RESTARTS {
        let Ok(program) = &program else { break };
        let started = shell.home.ensure_secrets().and_then(|_| Server::start(program, &shell.home));
        let Ok(mut server) = started else { break };
        if !server.wait_until_ready() {
            break;
        }
        let address = Url::parse(&server.address()).unwrap();
        *shell.server.lock().unwrap() = Some(server);
        go_to(app, address);
        loop {
            std::thread::sleep(Duration::from_secs(2));
            if shell.closing.load(Ordering::SeqCst) {
                return;
            }
            if !shell.server.lock().unwrap().as_mut().is_some_and(Server::running) {
                break;
            }
        }
        shell.server.lock().unwrap().take();
    }
    show(app, Screen::Failed);
    if let Some(w) = main_window(app) {
        let _ = w.navigate(start_page());
    }
}

fn stop_server(app: &AppHandle) {
    let shell = app.state::<Shell>();
    shell.closing.store(true, Ordering::SeqCst);
    shell.server.lock().unwrap().take();
}

/* ---------------- start screen (the only page that may call in) --------------- */

#[tauri::command]
fn screen(shell: State<Shell>) -> Screen {
    shell.screen.lock().unwrap().clone()
}

#[tauri::command]
fn become_main(app: AppHandle, shell: State<Shell>) -> Result<(), String> {
    shell.home.save_role(&Role::Main).map_err(|e| e.to_string())?;
    open_app(&app);
    Ok(())
}

#[tauri::command]
async fn bring_records(app: AppHandle) -> Result<bool, String> {
    let picked = app.dialog().file().set_title("LOGOS").blocking_pick_folder();
    let Some(folder) = picked.and_then(|p| p.into_path().ok()) else { return Ok(false) };
    let shell = app.state::<Shell>();
    shell.home.import_from(&folder)?;
    shell.home.save_role(&Role::Main).map_err(|e| e.to_string())?;
    open_app(&app);
    Ok(true)
}

#[tauri::command]
fn set_codes(app: AppHandle, shell: State<Shell>, doctor: String, reception: String, manager: String) -> Result<(), String> {
    if ![&doctor, &reception, &manager].iter().all(|p| valid_pin(p)) {
        return Err("bad-code".into());
    }
    if doctor == reception || doctor == manager || reception == manager {
        return Err("same-code".into());
    }
    shell
        .home
        .add_settings(&[("LOGOS_DOCTOR_PIN", doctor), ("LOGOS_SECRETARY_PIN", reception), ("LOGOS_ADMIN_PIN", manager)])
        .map_err(|e| e.to_string())?;
    open_app(&app);
    Ok(())
}

#[tauri::command]
fn connect_to(app: AppHandle, shell: State<Shell>, address: String) -> Result<(), String> {
    let url = clean_address(&address).ok_or("bad-address")?;
    shell.home.save_role(&Role::Connected { url: url.to_string() }).map_err(|e| e.to_string())?;
    open_app(&app);
    Ok(())
}

#[tauri::command]
fn try_again(app: AppHandle) {
    open_app(&app);
}

#[tauri::command]
fn open_log(app: AppHandle, shell: State<Shell>) {
    let _ = app.opener().open_path(shell.home.log_file().to_string_lossy(), None::<&str>);
}

/* ------------------------------- updates ------------------------------- */

/// A version is only ever installed when someone agrees: a visit may be in progress.
async fn check_for_update(app: AppHandle, asked: bool) {
    let shell = app.state::<Shell>();
    let signed = app.config().plugins.0.get("updater").and_then(|u| u["pubkey"].as_str()).is_some_and(|k| !k.is_empty());
    if !signed {
        if asked {
            say(
                &app,
                "هذه النسخة لا تتحدّث تلقائياً.",
                "This copy was built without update signing, so it does not update itself.",
                MessageDialogKind::Info,
            );
        }
        return;
    }
    if shell.updating.swap(true, Ordering::SeqCst) {
        return;
    }
    let found = match app.updater() {
        Ok(u) => u.check().await,
        Err(e) => Err(e),
    };
    match found {
        Ok(Some(update)) => {
            let text = format!(
                "الإصدار {v} جاهز. يُغلق البرنامج ويُفتح من جديد خلال دقيقة تقريباً، وتُحفظ نسخة من السجلات قبل ذلك.\n\nVersion {v} is ready. LOGOS closes and opens again in about a minute. A copy of the records is saved first.",
                v = update.version
            );
            let (tx, rx) = std::sync::mpsc::channel();
            app.dialog()
                .message(text)
                .title("LOGOS Clinic")
                .buttons(MessageDialogButtons::OkCancelCustom("تحديث الآن · Update now".into(), "لاحقاً · Later".into()))
                .show(move |yes| {
                    let _ = tx.send(yes);
                });
            if tauri::async_runtime::spawn_blocking(move || rx.recv().unwrap_or(false)).await.unwrap_or(false) {
                install(&app, &update).await;
            }
        }
        Ok(None) if asked => say(&app, "لديك أحدث إصدار.", "You have the latest version.", MessageDialogKind::Info),
        Err(_) if asked => say(
            &app,
            "تعذّر البحث عن تحديث. تأكد من الإنترنت ثم حاول مجدداً.",
            "Could not look for an update. Check the internet connection and try again.",
            MessageDialogKind::Warning,
        ),
        _ => {}
    }
    shell.updating.store(false, Ordering::SeqCst);
}

async fn install(app: &AppHandle, update: &tauri_plugin_updater::Update) {
    let shell = app.state::<Shell>();
    // The download and its signature check run while the clinic keeps working; the server stops only after that.
    let Ok(bytes) = update.download(|_, _| {}, || {}).await else {
        return say(
            app,
            "لم يكتمل تنزيل التحديث. لم يتغيّر شيء.",
            "The update did not download. Nothing was changed.",
            MessageDialogKind::Warning,
        );
    };
    stop_server(app);
    // On Windows a successful install ends this program and the installer opens the new one.
    if shell.home.copy_before_update(&update.current_version).is_ok() && update.install(bytes).is_ok() {
        app.restart();
    }
    say(
        app,
        "لم يُثبَّت التحديث. يستمر البرنامج بالإصدار السابق.",
        "The update was not installed. LOGOS continues with the previous version.",
        MessageDialogKind::Warning,
    );
    while shell.serving.load(Ordering::SeqCst) {
        std::thread::sleep(Duration::from_millis(200));
    }
    shell.closing.store(false, Ordering::SeqCst);
    open_app(app);
}

/* --------------------------------- shell -------------------------------- */

fn build_window(app: &AppHandle) -> tauri::Result<()> {
    let gate = app.clone();
    let outside = app.clone();
    // The main computer shows its own server. Going through a system proxy would only slow that
    // down (or carry clinic pages elsewhere). The first features are Tauri's own defaults.
    let local_only = app.state::<Shell>().home.role() == Some(Role::Main);
    let browser = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
    let browser = if local_only { format!("{browser} --no-proxy-server") } else { browser.to_string() };
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .additional_browser_args(&browser)
        .title("LOGOS Clinic")
        .inner_size(1360.0, 860.0)
        .min_inner_size(380.0, 600.0)
        .maximized(true)
        .on_navigation(move |url| {
            let allowed = gate.state::<Shell>().allowed.lock().unwrap().clone();
            let same = |u: &Url| u.origin() == url.origin();
            // Google's own sign-in page is needed to link Google Calendar.
            if same(&start_page())
                || allowed.as_ref().is_some_and(same)
                || url.as_str() == "about:blank"
                || (url.scheme() == "https" && url.host_str() == Some("accounts.google.com"))
            {
                return true;
            }
            open_outside(&gate, url);
            false
        })
        .on_new_window(move |url, _| {
            // The app prints from blank windows it fills itself; everything else opens in the normal browser.
            if url.as_str() == "about:blank" {
                return NewWindowResponse::Allow;
            }
            open_outside(&outside, &url);
            NewWindowResponse::Deny
        })
        .build()?;
    Ok(())
}

fn open_outside(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "https" | "http" | "mailto" | "tel" | "whatsapp") {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, text: &str| MenuItem::with_id(app, id, text, true, None::<&str>);
    let menu = Menu::with_items(
        app,
        &[
            &item("open", "فتح LOGOS · Open LOGOS")?,
            &item("owner", "غرفة المالك · Owner room")?,
            &item("update", "البحث عن تحديث · Check for updates")?,
            &item("folder", "مجلد بيانات العيادة · Clinic data folder")?,
            &item("setup", "تغيير إعداد هذا الجهاز · Change this computer's setup")?,
            &PredefinedMenuItem::separator(app)?,
            &item("quit", "إنهاء · Quit")?,
        ],
    )?;
    let mut tray = TrayIconBuilder::new().tooltip("LOGOS Clinic").menu(&menu).on_menu_event(|app, event| match event.id().as_ref() {
        "open" => show_window(app),
        "owner" => open_owner_room(app),
        "update" => {
            tauri::async_runtime::spawn(check_for_update(app.clone(), true));
        }
        "folder" => {
            let _ = app.opener().open_path(app.state::<Shell>().home.0.to_string_lossy(), None::<&str>);
        }
        "setup" => change_setup(app),
        "quit" => app.exit(0),
        _ => {}
    });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// The owner room is a page of the same app, asked for with the owner key; this only opens it.
fn open_owner_room(app: &AppHandle) {
    let shell = app.state::<Shell>();
    let page = match shell.home.role() {
        Some(Role::Main) => shell.server.lock().unwrap().as_ref().and_then(|s| Url::parse(&s.address()).ok()),
        Some(Role::Connected { url }) => clean_address(&url),
        None => None,
    }
    .and_then(|base| base.join("master-control").ok());
    match page {
        Some(page) => {
            go_to(app, page);
            show_window(app);
        }
        None => say(
            app,
            "غرفة المالك تعمل بعد أن يفتح LOGOS ويُحدَّد دور هذا الجهاز.",
            "The owner room is available once LOGOS has opened and this computer has been set up.",
            MessageDialogKind::Info,
        ),
    }
}

fn change_setup(app: &AppHandle) {
    let handle = app.clone();
    app.dialog()
        .message("يُعاد تشغيل البرنامج ويسألك من جديد عن دور هذا الجهاز. السجلات والإعدادات تبقى كما هي.\n\nLOGOS restarts and asks again what this computer is for. Records and settings stay as they are.")
        .title("LOGOS Clinic")
        .buttons(MessageDialogButtons::OkCancel)
        .show(move |yes| {
            if yes && handle.state::<Shell>().home.forget_role().is_ok() {
                stop_server(&handle);
                handle.restart();
            }
        });
}

fn main() {
    tauri::Builder::default()
        // Must come first: a second start only brings the open window forward.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_window(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![screen, become_main, bring_records, set_codes, connect_to, try_again, open_log])
        .setup(|app| {
            let folder = match std::env::var_os("LOGOS_DESKTOP_HOME") {
                Some(p) => p.into(),
                None => app.path().home_dir()?.join("LOGOS Clinic"),
            };
            app.manage(Shell {
                home: Home(server::plain(&folder)),
                server: Mutex::new(None),
                screen: Mutex::new(Screen::Starting),
                allowed: Mutex::new(None),
                serving: AtomicBool::new(false),
                updating: AtomicBool::new(false),
                closing: AtomicBool::new(false),
            });
            let handle = app.handle().clone();
            build_window(&handle)?;
            build_tray(&handle)?;
            open_app(&handle);
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(30));
                loop {
                    tauri::async_runtime::spawn(check_for_update(handle.clone(), false));
                    std::thread::sleep(UPDATE_EVERY);
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("LOGOS could not start")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                stop_server(app);
            }
        });
}
