//! Runs the same Node.js server that Vercel runs, on this computer only.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use crate::home::Home;

/// Browser storage belongs to an address, so the port stays the same from day to day.
const FIRST_PORT: u16 = 47615;
const START_LIMIT: Duration = Duration::from_secs(90);

pub struct Server {
    child: Child,
    pub port: u16,
    #[cfg(windows)]
    _job: job::Job,
}

impl Server {
    pub fn start(program: &Path, home: &Home) -> io::Result<Server> {
        let program = plain(program);
        let port = free_port()?;
        let log = home.log_file();
        fs::create_dir_all(log.parent().unwrap())?;
        let out = File::create(&log)?;
        let mut cmd = Command::new(program.join(if cfg!(windows) { "node.exe" } else { "node" }));
        cmd.arg(format!("--env-file={}", home.env_file().display()))
            .arg(program.join("server.js"))
            .current_dir(&program)
            // Real variables win over clinic.env: this copy is always the local-first one.
            .env("NODE_ENV", "production")
            .env("PORT", port.to_string())
            .env("HOSTNAME", "127.0.0.1")
            .env("LOGOS_HOME", &home.0)
            .env("LOGOS_STORAGE", "local")
            .env("LOGOS_SINGLE_STATION_MODE", "false")
            .env("NEXT_TELEMETRY_DISABLED", "1")
            .env_remove("VERCEL")
            .env_remove("LAMBDA_TASK_ROOT")
            .env_remove("NODE_OPTIONS")
            .stdin(Stdio::null())
            .stdout(out.try_clone()?)
            .stderr(out);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(windows_sys::Win32::System::Threading::CREATE_NO_WINDOW);
        }
        let mut child = cmd.spawn()?;
        #[cfg(windows)]
        let job = match job::Job::holding(&child) {
            Ok(job) => job,
            Err(e) => {
                let _ = child.kill();
                return Err(e);
            }
        };
        Ok(Server {
            child,
            port,
            #[cfg(windows)]
            _job: job,
        })
    }

    pub fn address(&self) -> String {
        format!("http://127.0.0.1:{}/", self.port)
    }

    pub fn running(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    pub fn wait_until_ready(&mut self) -> bool {
        let start = Instant::now();
        while start.elapsed() < START_LIMIT {
            if !self.running() {
                return false;
            }
            if answers(self.port) {
                return true;
            }
            std::thread::sleep(Duration::from_millis(150));
        }
        false
    }

    pub fn stop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stop();
    }
}

fn free_port() -> io::Result<u16> {
    (FIRST_PORT..FIRST_PORT + 10)
        .find(|p| TcpListener::bind((Ipv4Addr::LOCALHOST, *p)).is_ok())
        .ok_or_else(|| io::Error::other("no free port"))
}

fn answers(port: u16) -> bool {
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let Ok(mut s) = TcpStream::connect_timeout(&address, Duration::from_millis(400)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
    let mut head = [0u8; 12];
    s.write_all(b"GET /manifest.json HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n").is_ok() && s.read_exact(&mut head).is_ok() && head.ends_with(b"200")
}

/// Node.js does not accept the `\\?\` form Windows uses for long paths.
pub fn plain(path: &Path) -> PathBuf {
    let text = path.to_string_lossy();
    match text.strip_prefix(r"\\?\") {
        Some(rest) if !rest.starts_with("UNC\\") => PathBuf::from(rest),
        _ => path.to_path_buf(),
    }
}

/// Ties the server to this program: if the shell closes or crashes, Windows ends
/// the server too, so two servers can never write the same records.
#[cfg(windows)]
mod job {
    use std::io;
    use std::os::windows::io::AsRawHandle;
    use std::process::Child;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::*;

    pub struct Job(HANDLE);
    // SAFETY: a job handle may be used and closed from any thread.
    unsafe impl Send for Job {}

    impl Job {
        pub fn holding(child: &Child) -> io::Result<Job> {
            // SAFETY: plain Win32 calls; every pointer is valid for the call and results are checked.
            unsafe {
                let handle = CreateJobObjectW(std::ptr::null(), std::ptr::null());
                if handle.is_null() {
                    return Err(io::Error::last_os_error());
                }
                let job = Job(handle);
                let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
                info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                let size = std::mem::size_of_val(&info) as u32;
                if SetInformationJobObject(handle, JobObjectExtendedLimitInformation, (&raw const info).cast(), size) == 0
                    || AssignProcessToJobObject(handle, child.as_raw_handle() as HANDLE) == 0
                {
                    return Err(io::Error::last_os_error());
                }
                Ok(job)
            }
        }
    }

    impl Drop for Job {
        fn drop(&mut self) {
            // SAFETY: the handle is ours and closed once.
            unsafe { CloseHandle(self.0) };
        }
    }
}
