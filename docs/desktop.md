# LOGOS Clinic desktop

A Rust program (Tauri, `src-tauri/`) that carries the same Node.js server Vercel runs.

```
            push to main on GitHub
             |                  |
          Vercel          GitHub Actions: tests, then a signed installer
             |                  |
   web view anywhere     installed desktops find it, ask, update
             ^                  |
             |                  v
             +--- Supabase <--- main clinic computer (owns the records, works offline)
```

## One main computer

Setup asks what the computer is for:

- **Main computer**: records live on it, in `C:\Users\<name>\LOGOS Clinic`. It works without internet. If Supabase is set, every save is copied there and retried until it arrives.
- **Another computer**: shows the clinic from its `https` address and keeps no records.

Make only one computer the main one. The copy sent to Supabase always replaces the previous one, so two main computers would overwrite each other. For the same reason Vercel should stay on its default, read-only, while a main computer is in use (`LOGOS_STORAGE` unset or `cloud-readonly`).

| In the clinic folder | What it is |
|---|---|
| `.logos-data`, `data` | Records, daily copies, licence |
| `clinic.env` | This computer's settings and secrets (same names as `.env.example`) |
| `before-updates` | Copies of the records taken before the last five updates |
| `logs/server.log` | Messages since the last start |

Updating or uninstalling the program does not touch this folder.

## Owner room

Right-click the LOGOS icon next to the clock and choose **Owner room**. It opens the same owner page as `/master-control` on the web and asks for your owner key. The key is never kept by the program: put `SUPER_ADMIN_MASTER_KEY=your key` on a line of `clinic.env` in the clinic folder yourself, then restart LOGOS. Without it the owner room stays locked. On this computer it manages the licences held on this computer; the owner room on your Vercel site manages the hosted ones.

## Turn on updates (once)

Installed copies accept only versions signed with your key. Until it is set, the workflow runs the tests and publishes nothing.

1. Make the key and choose a password for it:

   ```powershell
   npx --yes @tauri-apps/cli@2.13.1 signer generate -w "$HOME\.tauri\logos.key"
   ```

2. In the GitHub repository open Settings, Secrets and variables, Actions, and add:
   - secret `TAURI_SIGNING_PRIVATE_KEY`: the content of `logos.key`
   - secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password
   - variable `TAURI_UPDATER_PUBKEY`: the content of `logos.key.pub`

3. Keep a copy of `logos.key` and the password somewhere safe. If they are lost, installed copies cannot be updated and have to be installed again by hand.

After that every push to `main` publishes a version under Releases. Desktops look for it 30 seconds after opening and every four hours, and ask before installing.

## Build on your own computer

Needs Node.js, Rust and the Visual Studio C++ build tools. Run it inside the project folder (the one that contains `src-tauri`); anywhere else npm answers `Missing script: "desktop:build"`.

```powershell
npm run desktop:build
```

The installer appears in `src-tauri\target\release\bundle\nsis`. A copy built this way is not signed and does not update itself. Keep the project in a short path such as `C:\logos-clinic`: in a deep folder Windows stops the build with `LNK1104` or `failed opening file`.

To try it without touching the real clinic folder, set `LOGOS_DESKTOP_HOME` to an empty folder before starting it.
