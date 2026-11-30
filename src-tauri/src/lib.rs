use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    net::{SocketAddr, TcpListener, TcpStream},
    path::Path,
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::Duration,
};

use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct ServerState(Mutex<Option<Child>>);

fn pick_port() -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|error| format!("Unable to reserve a local port: {error}"))?;
    let port = listener
        .local_addr()
        .map_err(|error| format!("Unable to read the local port: {error}"))?
        .port();
    drop(listener);
    Ok(port)
}

fn healthy(port: u16) -> bool {
    let address = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(300))
    else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(700)));
    let request = format!(
        "GET /login HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }
    let mut buffer = [0u8; 64];
    let read = stream.read(&mut buffer).unwrap_or(0);
    String::from_utf8_lossy(&buffer[..read]).starts_with("HTTP/1.1 200")
}

fn wait_for_server(port: u16) -> bool {
    for _ in 0..150 {
        if healthy(port) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    false
}

fn log_dir() -> std::path::PathBuf {
    let base = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".to_string());
    Path::new(&base).join("EMS").join("logs")
}

// Tauri returns verbatim paths; Node treats "\\?\C:\..." as relative to "C:".
#[cfg(windows)]
fn plain_path(path: std::path::PathBuf) -> std::path::PathBuf {
    let text = path.to_string_lossy();
    match text.strip_prefix(r"\\?\") {
        Some(rest) => std::path::PathBuf::from(rest),
        None => path,
    }
}

fn write_startup_log(message: &str) {
    let dir = log_dir();
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    if let Ok(mut file) = OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("startup.log"))
    {
        let _ = writeln!(file, "{message}");
    }
}

fn server_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let base = app
        .path()
        .resource_dir()
        .map_err(|error| format!("Unable to resolve resources: {error}"))?;
    for candidate in [base.join("server"), base.join("resources").join("server")] {
        if candidate.join("server.js").exists() {
            return Ok(candidate);
        }
    }
    Err(format!(
        "Bundled server files are missing in {}. Run desktop:stage.",
        base.display()
    ))
}

fn spawn_server(app: &tauri::AppHandle) -> Result<u16, String> {
    let server_dir = server_dir(app)?;
    #[cfg(windows)]
    let server_dir = plain_path(server_dir);
    write_startup_log(&format!("server dir: {}", server_dir.display()));
    let node = server_dir.join("node.exe");
    let entry = server_dir.join("server.js");
    if !node.exists() || !entry.exists() {
        return Err("Bundled server files are missing. Run desktop:stage.".to_string());
    }

    let api_url = fs::read_to_string(server_dir.join("api-url.txt"))
        .map_err(|error| format!("Unable to read api-url.txt: {error}"))?
        .trim()
        .to_string();
    if api_url.is_empty() {
        return Err("Backend URL is empty. Set NEXT_PUBLIC_API_URL when staging.".to_string());
    }

    let log_path = log_dir();
    fs::create_dir_all(&log_path)
        .map_err(|error| format!("Unable to create the log folder: {error}"))?;
    let log_file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_path.join("server.log"))
        .map_err(|error| format!("Unable to open server.log: {error}"))?;

    let port = pick_port()?;
    let mut command = Command::new(node);
    command
        .arg(entry)
        .current_dir(&server_dir)
        .env("PORT", port.to_string())
        .env("HOSTNAME", "127.0.0.1")
        .env("NODE_ENV", "production")
        .env("NEXT_PUBLIC_API_URL", &api_url)
        .env("EMS_API_URL", &api_url)
        .stdin(Stdio::null())
        .stdout(Stdio::from(
            log_file
                .try_clone()
                .map_err(|error| format!("Unable to clone the log handle: {error}"))?,
        ))
        .stderr(Stdio::from(log_file));

    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);

    let child = command
        .spawn()
        .map_err(|error| format!("Unable to start the local server: {error}"))?;

    let state = app.state::<ServerState>();
    *state
        .0
        .lock()
        .map_err(|_| "Server state is poisoned.".to_string())? = Some(child);

    if !wait_for_server(port) {
        if let Ok(mut guard) = state.0.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
            }
        }
        return Err(
            "The local server did not start in time. Check %LOCALAPPDATA%/EMS/logs/server.log."
                .to_string(),
        );
    }

    Ok(port)
}

fn open_error_window(app: &tauri::App) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("error.html".into()))
        .title("EMS")
        .inner_size(720.0, 480.0)
        .center()
        .build()?;
    Ok(())
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .manage(ServerState(Mutex::new(None)))
        .setup(|app| {
            match spawn_server(app.handle()) {
                Ok(port) => {
                    write_startup_log(&format!("server ready on 127.0.0.1:{port}"));
                    let url = format!("http://127.0.0.1:{port}")
                        .parse()
                        .expect("loopback URL is valid");
                    WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                        .title("EMS")
                        .inner_size(1440.0, 900.0)
                        .min_inner_size(1024.0, 720.0)
                        .center()
                        .build()?;
                }
                Err(error) => {
                    write_startup_log(&error);
                    eprintln!("{error}");
                    open_error_window(app)?;
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the EMS desktop app");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<ServerState>() {
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        let _ = child.kill();
                    }
                }
            }
        }
    });
}
