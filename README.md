# uebrig

Local app to visualize and categorize expenses from **DKB Girokonto** and **Trade Republic** CSV exports. All data stays on your computer — no cloud, no database, no account.

## For everyone (Mac / Windows)

1. Download the latest installer for your system:
   - **Mac (Apple Silicon):** [uebrig_aarch64.dmg](https://github.com/felippewick/uebrig/releases/latest/download/uebrig_aarch64.dmg)
   - **Mac (Intel):** [uebrig_x64.dmg](https://github.com/felippewick/uebrig/releases/latest/download/uebrig_x64.dmg)
   - **Windows:** [Releases](https://github.com/felippewick/uebrig/releases/latest) — `.msi` (recommended) or `.exe`
2. Install and open **uebrig**.
3. Go to **Import** and drop a bank CSV.

On-device AI categorization uses **Apple Intelligence** on supported Macs when available. Otherwise, the first time you use AI categorization, the app asks to download a ~940 MB model once (stays on this computer).

After the first install, later versions can be applied from **Settings → Updates** (no need to re-download the installer). GitHub Release assets must be publicly downloadable for that to work.

Your data is saved automatically on this machine. Nothing is uploaded.

> **Gatekeeper:** When macOS signing is enabled in CI (see below), downloads open normally. Otherwise: drag to **Applications**, then right-click → **Open**, or run `xattr -cr /Applications/uebrig.app`. Windows may still show SmartScreen until Authenticode signing is configured.

A sample file is included for developers: [`sample-dkb.csv`](sample-dkb.csv).

## Export CSV from DKB

1. Log in to [banking.dkb.de](https://banking.dkb.de)
2. Open your **Girokonto**
3. Open **Umsätze** (transactions)
4. Pick a date range (export regularly; overlapping ranges are fine)
5. Click **Export** → **CSV**

The app expects the current (post-2023) format: semicolon-separated, German dates (`DD.MM.YYYY`), and amounts with decimal commas (`-12,34`).

> **Why not pull via API?** DKB’s PSD2 interface is only for licensed third-party providers. For a local personal tool, CSV export is the reliable option. Unofficial scrapers need 2FA and break often.

## Features

- **Import** with automatic dedupe (safe to re-export overlapping periods)
- **Auto-categorization** via keyword rules (REWE → Groceries, BVG → Transport, etc.)
- **On-device AI** (desktop app): after rules, categorizes remaining rows locally — prefers **Apple Foundation Models** (Apple Intelligence on macOS 26+) and falls back to a ~940 MB Qwen 1.5B model downloaded on first use. No cloud, no extra install.
- **Manual overrides** in the transactions table; check **always** to remember a merchant
- **Overview**: stacked expense chart for a selectable month range (defaults to the last 12 months when enough history exists); click a month for income/expenses, category donut, and biggest expenses. Months missing data for an account are marked on the chart.
- **Accounts**: import CSVs into named accounts (DKB, Trade Republic, …); aggregate all by default or filter in the header
- **DKB + Trade Republic** CSV auto-detection on import
- **Persistence**: desktop app writes to the OS app-data folder; browser/dev mode writes to [`data/store.json`](data/store.json)

## Categories

Groceries, Coffee & Restaurants, Rent, Clothing, Transport, Subscriptions, Insurance, Health, Utilities, Shopping, Entertainment, Kids, Travel, Reserves (Rücklagen), Investments (income), ATM / Cash, Salary, Transfer (excluded from totals), Other, Uncategorized.

Internal transfers should be tagged **Transfer** so they don’t inflate spending. Monthly **manual reserves** count in that month’s totals; when the bank later pays them out, tag the bank booking as Transfer to avoid double-counting.

## Develop (maintainers)

### Prerequisites

- [Node.js](https://nodejs.org/) 20+
- [Rust](https://www.rust-lang.org/tools/install) (for the desktop shell)
- [CMake](https://cmake.org/) 3.15+ (for the bundled llama.cpp engine — `brew install cmake` on Mac)
- On Mac: Xcode Command Line Tools (`xcode-select --install`)
- On Windows: [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the “Desktop development with C++” workload, plus WebView2 (usually preinstalled on Windows 10/11)

### Browser-only (fast UI iteration)

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). Persistence uses the Vite middleware → `data/store.json`.

`npm install` also installs a **Husky pre-commit hook** that runs `npm run typecheck` and `npm run lint`. That catches unused locals / TypeScript errors locally before they fail `tauri build` in CI (the same check as `tsc -b` in `npm run build`).

### Desktop app

```bash
npm install
npm run model:download   # optional for dev — fetches GGUF into src-tauri/resources/models/
npm run tauri:dev        # Vite + native window
npm run tauri:build      # production installers (~20–30 MB; model fetched on first AI use)
```

Installers are written under:

`src-tauri/target/release/bundle/`

| Platform | Artifacts |
|----------|-----------|
| macOS (build on a Mac) | `.app`, `.dmg` |
| Windows (build on Windows) | `.msi`, NSIS `.exe` |

Cross-compiling Mac ↔ Windows is not supported in the default setup — build each OS on that OS (or a matching CI runner).

#### Where desktop data lives

| OS | `store.json` location |
|----|------------------------|
| macOS | `~/Library/Application Support/com.uebrig.app/store.json` |
| Windows | `%APPDATA%\com.uebrig.app\store.json` |

This is **not** the same file as repo `data/store.json`. Dev browser data is not auto-migrated into the packaged app.

#### GitHub Releases (CI)

Pushing a version tag builds Mac + Windows installers and attaches them to a **draft** GitHub Release (see [`.github/workflows/release.yml`](.github/workflows/release.yml)).

1. Bump the version in [`package.json`](package.json) and save — `Cargo.toml` syncs automatically (watcher starts when you open the folder in Cursor/VS Code).

   Or use:

```bash
npm version patch   # or minor / major — also creates a commit + tag
git push origin main --follow-tags
```

   (`tauri.conf.json` always reads the version from `package.json`.)
2. If you edited `package.json` by hand (no `npm version` tag), create/push the tag:

```bash
git tag v0.1.3
git push origin v0.1.3
```

3. Wait for the **Release** workflow on the Actions tab (macOS arm, macOS Intel, Windows).
4. Open the draft release → review assets → **Publish release**. Installed apps only see updates after the draft is published.

You can also run **Actions → Release → Run workflow** without a tag; it creates `v__VERSION__` from `package.json`.

If the workflow fails with “Resource not accessible by integration”, set **Settings → Actions → General → Workflow permissions** to **Read and write permissions**.

#### In-app updates

After users install a build that includes the updater, they do **not** need to download a new `.dmg` / `.msi` by hand. On first launch the app asks whether to check automatically (and optionally install in the background). After that, updates apply on launch and from **Settings → Updates**.

Requirements:

1. Repo secret **`TAURI_SIGNING_PRIVATE_KEY`** (already set for this repo). Optional: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if the key was created with a password. Keep a backup of `~/.tauri/uebrig.key` — if the private key is lost, existing installs cannot verify later updates.
2. **Successful Release workflow.** It signs artifacts, uploads `latest.json`, then publishes the release (drafts are invisible to `/releases/latest`).
3. **Public release assets.** GitHub returns 404 for unauthenticated downloads from a **private** repository. This repo must stay **public**, or you must host `latest.json` plus the updater archives (`.app.tar.gz` / NSIS `.exe`) on a public URL and point `plugins.updater.endpoints` at that JSON.

The first time you ship the updater, users still install once from Releases. After that, later tags can be applied in-app. App updates stay small; the AI model is downloaded separately on first use.

#### macOS code signing + notarization (Gatekeeper)

The release workflow can sign and notarize macOS builds so users can open the `.dmg` without Terminal or right-click workarounds. You need a paid **Apple Developer Program** account (you already have one).

##### 1. Create a Developer ID Application certificate

1. On your Mac, open **Keychain Access → Certificate Assistant → Request a Certificate From a Certificate Authority**.
2. Enter your email, choose **Saved to disk**, save the `.certSigningRequest` file.
3. Go to [Certificates, IDs & Profiles](https://developer.apple.com/account/resources/certificates/list) → **+** → **Developer ID Application** (not “Apple Distribution” — that is App Store only).
4. Upload the CSR, download the `.cer`, double-click to install it in Keychain.

Only the **Account Holder** can create Developer ID certificates. If you are not the holder, ask them to create it or generate the CSR with the holder’s email.

Verify the identity name (you will need it later):

```bash
security find-identity -v -p codesigning
```

Copy the full string in quotes, e.g. `Developer ID Application: Felippe Wick (ABCDE12345)`.

##### 2. Export the certificate for CI

1. **Keychain Access → login → My Certificates**
2. Expand **Developer ID Application: …** and confirm a **private key** is nested under it.
3. Right-click the certificate (not just the key) → **Export …** → save as `developer-id.p12` with a strong password.

##### 3. Create an app-specific password

1. Go to [appleid.apple.com](https://appleid.apple.com) → **Sign-In and Security → App-Specific Passwords**.
2. Generate one (format `xxxx-xxxx-xxxx-xxxx`). This is **not** your normal Apple ID password.

##### 4. Find your Team ID

Open [Membership Details](https://developer.apple.com/account#MembershipDetailsCard) and copy the **Team ID** (10 characters).

##### 5. Add GitHub secrets

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|--------|--------|
| `APPLE_CERTIFICATE` | Base64 of the `.p12` file: `openssl base64 -A -in developer-id.p12 \| pbcopy` |
| `APPLE_CERTIFICATE_PASSWORD` | Password you set when exporting the `.p12` |
| `APPLE_SIGNING_IDENTITY` | Exact string from `security find-identity`, e.g. `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | Your Apple ID email |
| `APPLE_PASSWORD` | App-specific password from step 3 |
| `APPLE_TEAM_ID` | 10-character Team ID |

Then enable signing: **Settings → Secrets and variables → Actions → Variables → New repository variable** → name `MACOS_SIGNING`, value `true`.

Delete the local `.p12` after uploading (`rm developer-id.p12`).

##### 6. Ship a signed release

Push a version tag as usual (`git tag v0.1.2 && git push origin v0.1.2`). The macOS job imports the certificate, signs, submits to Apple for notarization (~2–15 min), staples the ticket, and uploads the `.dmg`. Publish the draft release when CI is green.

##### 7. Verify locally (optional)

With the certificate in your Mac keychain:

```bash
export APPLE_SIGNING_IDENTITY="Developer ID Application: Your Name (TEAMID)"
export APPLE_ID="you@example.com"
export APPLE_PASSWORD="xxxx-xxxx-xxxx-xxxx"
export APPLE_TEAM_ID="TEAMID"
npm run tauri:build -- --target aarch64-apple-darwin
```

Open the resulting `.dmg` on another Mac (or after clearing quarantine) to confirm Gatekeeper accepts it.

##### Windows (later)

Authenticode signing still needs a separate certificate for SmartScreen. macOS signing does not help on Windows.

## Project layout

| Path | Role |
|------|------|
| `src/lib/dkbParser.ts` | DKB CSV parsing |
| `src/lib/categorize.ts` / `defaultRules.ts` | Rule engine + German defaults |
| `src/lib/llmCategorize.ts` | Desktop bridge to on-device AI |
| `src-tauri/src/llm.rs` | Prefers Apple FM, else llama.cpp GGUF |
| `src-tauri/apple/` | Swift bridge to Apple Foundation Models |
| `src-tauri/resources/models/` | Optional dev GGUF (`npm run model:download`); production apps store the model in app data |
| `src/lib/store.ts` | Load/save + merge/dedupe (Tauri FS or Vite `/api/store`) |
| `vite-plugin-json-store.ts` | Dev-server `GET/POST /api/store` |
| `data/store.json` | Browser/dev persistence (**gitignored** — local only) |
| `src-tauri/` | Tauri 2 desktop shell (Mac/Windows installers) |

## Scripts

```bash
npm run model:download # optional — fetch GGUF (~940 MB) for local dev / AI lab
npm run dev          # browser + JSON persistence
npm run typecheck    # TypeScript only (same gate as pre-commit / CI build)
npm run lint         # oxlint
npm run build        # frontend production build (typecheck + vite)
npm run preview      # preview build (persistence middleware included)
npm run tauri:dev    # desktop app (dev)
npm run tauri:build  # desktop installers (no bundled model)
```

## Notes

- **Visa card** exports use a different CSV layout — not supported yet (Girokonto only).
- PayPal / Amazon / Klarna often hide the real merchant; purpose text sometimes helps, or set a manual rule.
- Refunds (positive amounts at merchants) are netted within their category.
