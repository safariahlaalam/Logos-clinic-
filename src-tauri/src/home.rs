//! The clinic's folder: settings, patient data and logs. It is kept outside the
//! program folder and outside AppData, so neither an update nor an uninstall touches it.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

const STORE: &str = ".logos-data/clinic-sync-store.json";
const KEPT_UPDATE_COPIES: usize = 5;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "lowercase")]
pub enum Role {
    /// The one computer that owns the records and works without internet.
    Main,
    /// Any other computer: shows the app from this address and keeps no records.
    Connected { url: String },
}

#[derive(Clone)]
pub struct Home(pub PathBuf);

impl Home {
    pub fn env_file(&self) -> PathBuf {
        self.0.join("clinic.env")
    }
    pub fn log_file(&self) -> PathBuf {
        self.0.join("logs").join("server.log")
    }
    fn role_file(&self) -> PathBuf {
        self.0.join("desktop.json")
    }

    pub fn role(&self) -> Option<Role> {
        serde_json::from_str(&fs::read_to_string(self.role_file()).ok()?).ok()
    }

    pub fn save_role(&self, role: &Role) -> io::Result<()> {
        fs::create_dir_all(&self.0)?;
        write_whole(&self.role_file(), &serde_json::to_string_pretty(role)?)
    }

    /// Forgets the choice made at setup. Records and settings stay.
    pub fn forget_role(&self) -> io::Result<()> {
        match fs::remove_file(self.role_file()) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
            _ => Ok(()),
        }
    }

    pub fn has_records(&self) -> bool {
        self.0.join(STORE).exists()
    }

    pub fn settings(&self) -> BTreeMap<String, String> {
        parse_env(&fs::read_to_string(self.env_file()).unwrap_or_default())
    }

    /// Adds settings that are missing. Never changes or drops one that is there.
    pub fn add_settings(&self, wanted: &[(&str, String)]) -> io::Result<()> {
        fs::create_dir_all(&self.0)?;
        let mut text = fs::read_to_string(self.env_file()).unwrap_or_default();
        let present = parse_env(&text);
        for (name, value) in wanted {
            if present.get(*name).is_some_and(|v| !v.is_empty()) {
                continue;
            }
            if !text.is_empty() && !text.ends_with('\n') {
                text.push('\n');
            }
            text.push_str(&format!("{name}={value}\n"));
        }
        write_whole(&self.env_file(), &text)
    }

    /// The secrets the server refuses to start without. Made on this computer, kept on this computer.
    pub fn ensure_secrets(&self) -> io::Result<()> {
        let have = self.settings();
        let mut wanted = vec![
            ("LOGOS_SESSION_SECRET", random_secret()?),
            ("LOGOS_LICENSE_SECRET", random_secret()?),
        ];
        // AI keys saved earlier may be locked with the owner key; a new secret would make them unreadable.
        if have.get("SUPER_ADMIN_MASTER_KEY").map_or(true, |v| v.is_empty()) {
            wanted.push(("AI_CONFIG_SECRET", random_secret()?));
        }
        self.add_settings(&wanted)
    }

    /// Brings records and settings from a folder LOGOS already ran in. That folder is only read.
    pub fn import_from(&self, old: &Path) -> Result<(), String> {
        if !old.join(STORE).exists() {
            return Err("no-records".into());
        }
        if self.has_records() {
            return Err("already-has-records".into());
        }
        let fail = |e: io::Error| e.to_string();
        fs::create_dir_all(&self.0).map_err(fail)?;
        if old.join(".env.local").exists() && !self.env_file().exists() {
            fs::copy(old.join(".env.local"), self.env_file()).map_err(fail)?;
        }
        if old.join("data").is_dir() {
            copy_dir(&old.join("data"), &self.0.join("data")).map_err(fail)?;
        }
        // Records last and by rename, so a copy that stops half-way is never taken for the real thing.
        let partial = self.0.join(".logos-data.partial");
        if partial.exists() {
            fs::remove_dir_all(&partial).map_err(fail)?;
        }
        copy_dir(&old.join(".logos-data"), &partial).map_err(fail)?;
        let target = self.0.join(".logos-data");
        if target.exists() {
            fs::rename(&target, self.0.join(".logos-data.empty")).map_err(fail)?;
        }
        fs::rename(&partial, &target).map_err(fail)
    }

    /// A full copy of the records taken just before an update is installed.
    pub fn copy_before_update(&self, version: &str) -> io::Result<()> {
        if !self.has_records() {
            return Ok(());
        }
        let root = self.0.join("before-updates");
        let target = root.join(version);
        if target.exists() {
            fs::remove_dir_all(&target)?;
        }
        copy_dir(&self.0.join(".logos-data"), &target)?;
        let mut copies: Vec<_> = fs::read_dir(&root)?
            .flatten()
            .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
            .collect();
        copies.sort();
        let extra = copies.len().saturating_sub(KEPT_UPDATE_COPIES);
        for (_, path) in copies.into_iter().take(extra) {
            fs::remove_dir_all(path)?;
        }
        Ok(())
    }
}

/// Accepts https addresses only: names and records travel over this connection.
pub fn clean_address(raw: &str) -> Option<tauri::Url> {
    let raw = raw.trim();
    let full = if raw.contains("://") { raw.to_string() } else { format!("https://{raw}") };
    let url = tauri::Url::parse(&full).ok()?;
    (url.scheme() == "https" && url.username().is_empty() && url.host_str().is_some_and(|h| h.contains('.'))).then_some(url)
}

pub fn valid_pin(pin: &str) -> bool {
    (4..=12).contains(&pin.len()) && pin.bytes().all(|b| b.is_ascii_digit())
}

fn parse_env(text: &str) -> BTreeMap<String, String> {
    text.lines()
        .map(str::trim)
        .filter(|l| !l.starts_with('#'))
        .filter_map(|l| l.trim_start_matches("export ").split_once('='))
        .map(|(k, v)| (k.trim().to_string(), v.trim().trim_matches(|c| c == '"' || c == '\'').to_string()))
        .collect()
}

fn random_secret() -> io::Result<String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| io::Error::other(e.to_string()))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

fn write_whole(path: &Path, text: &str) -> io::Result<()> {
    let temp = path.with_extension("tmp");
    fs::write(&temp, text)?;
    fs::rename(temp, path)
}

fn copy_dir(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("logos-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn old_folder(name: &str) -> PathBuf {
        let old = temp(name);
        fs::create_dir_all(old.join(".logos-data/backups")).unwrap();
        fs::write(old.join(STORE), "{\"patients\":1}").unwrap();
        fs::write(old.join(".logos-data/backups/a.json"), "1").unwrap();
        fs::write(old.join(".env.local"), "# note\nLOGOS_DOCTOR_PIN=4321\nSUPER_ADMIN_MASTER_KEY=owner\nLOGOS_SESSION_SECRET=\n").unwrap();
        old
    }

    #[test]
    fn import_copies_everything_and_leaves_the_old_folder_alone() {
        let old = old_folder("old");
        let home = Home(temp("home"));
        home.import_from(&old).unwrap();
        assert!(home.has_records());
        assert!(home.0.join(".logos-data/backups/a.json").exists());
        assert!(old.join(STORE).exists());
        assert_eq!(home.settings()["LOGOS_DOCTOR_PIN"], "4321");
    }

    #[test]
    fn import_never_replaces_records() {
        let old = old_folder("old2");
        let home = Home(temp("home2"));
        fs::create_dir_all(home.0.join(".logos-data")).unwrap();
        fs::write(home.0.join(STORE), "mine").unwrap();
        assert_eq!(home.import_from(&old), Err("already-has-records".into()));
        assert_eq!(fs::read_to_string(home.0.join(STORE)).unwrap(), "mine");
        assert_eq!(home.import_from(&temp("nothing")), Err("no-records".into()));
    }

    #[test]
    fn secrets_fill_gaps_but_keep_what_is_set() {
        let home = Home(temp("home3"));
        home.import_from(&old_folder("old3")).unwrap();
        home.ensure_secrets().unwrap();
        let first = home.settings();
        assert_eq!(first["LOGOS_SESSION_SECRET"].len(), 64);
        assert!(!first.contains_key("AI_CONFIG_SECRET"));
        home.ensure_secrets().unwrap();
        assert_eq!(first, home.settings());
    }

    #[test]
    fn keeps_the_last_copies_before_updates() {
        let home = Home(temp("home4"));
        home.import_from(&old_folder("old4")).unwrap();
        for i in 0..7 {
            home.copy_before_update(&format!("1.0.{i}")).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(15));
        }
        let left: Vec<_> = fs::read_dir(home.0.join("before-updates")).unwrap().flatten().collect();
        assert_eq!(left.len(), KEPT_UPDATE_COPIES);
        assert!(home.0.join("before-updates/1.0.6/clinic-sync-store.json").exists());
    }

    #[test]
    fn addresses_and_pins() {
        assert_eq!(clean_address("logosclinic.vercel.app").unwrap().as_str(), "https://logosclinic.vercel.app/");
        assert!(clean_address("http://clinic.example").is_none());
        assert!(clean_address("javascript:alert(1)").is_none());
        assert!(clean_address("https://a@b.example").is_none());
        assert!(valid_pin("4821") && !valid_pin("12a4") && !valid_pin("123"));
    }

    #[test]
    fn the_role_survives_a_round_trip() {
        let home = Home(temp("home5"));
        assert_eq!(home.role(), None);
        let role = Role::Connected { url: "https://x.example/".into() };
        home.save_role(&role).unwrap();
        assert_eq!(home.role(), Some(role));
        home.forget_role().unwrap();
        home.forget_role().unwrap();
        assert_eq!(home.role(), None);
    }
}
