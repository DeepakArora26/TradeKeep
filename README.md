# TradeKeep

A calm, gamified **trading journal, Excel/CSV analyzer, and discipline tracker** built as a lightweight offline-capable PWA. Everything runs 100% locally in your browser (`localStorage`) — your trading sheets and P&L never leave your device.

## Quick Start

1. **Open directly:** Open [index.html](./index.html) in any modern browser.
2. **Optional (for full PWA install & service worker):** Serve the `tradekeep/` folder over HTTP:
   ```bash
   cd tradekeep
   python3 -m http.server 8080
   ```
   Then visit `http://localhost:8080`.

> Demo option trades are preloaded on first launch so every chart, insight, streak, and badge is live immediately. Click **Tradebook → Clear** when you are ready to start with your real data (or import a sheet right away).

## Folder Structure

```text
tradekeep/
├── index.html             # App shell, modals, day drawer & mobile navigation
├── styles.css             # Carbon Terminal & Financial Ledger themes + animations
├── app.js                 # State engine, importer, analytics, targets, rules, XP & sync
├── app-script.gs          # Google Apps Script backend (Sheets + Drive + Auth)
├── manifest.webmanifest   # PWA manifest
├── service-worker.js      # Offline shell caching
├── assets/
│   └── tradekeep-logo.svg # TradeKeep brand mark
└── README.md              # This guide
```

## Google Drive & Google Sheets Setup (Auto-Created — 3 Steps)

TradeKeep works out of the box in **Local Mode**, and supports **private Google Sheets + Google Drive sync** using [app-script.gs](./app-script.gs). You do **not** need to create any Sheet or Drive folder manually — the script creates **`TradeKeep Data`** (Google Sheet) and **`TradeKeep Files`** (Drive folder) automatically on first run and moves the sheet inside that folder!

1. Go to `https://script.google.com` → **New Project**, paste the entire contents of [app-script.gs](./app-script.gs) into `Code.gs`, and save.
2. Click **Deploy → New deployment → Web App** (`Execute as: Me`, `Who has access: Anyone`) and approve the Google permission prompt once.
3. Copy the Web App URL, open TradeKeep, click the **Local / Sync** pill in the top bar (or **More → Cloud Sync** on mobile), paste the URL, click **Save & Test URL**, and sign in.
   - Your **first login** creates your admin account (salted SHA-256 password hash inside the sheet's `Users` tab).
   - Journal state auto-syncs to the `Store` tab (with offline pending-retry queue).
   - Uploaded `.xlsx` / `.csv` sheets are automatically archived privately in your Drive folder under `TradeKeep Files/Imports/YYYY/MM/` with a one-click download icon in **Import History**.

## Features

- **Command Center (Daily P&L & Auto-Insights)**
  - Today's Net P&L hero banner with win/loss glow, Trader Level/XP progress, rule streak flame, and current-year required daily profit pace.
  - KPIs: **Net P&L**, **Win Rate**, **Profit Factor**, **Max Drawdown**, plus interactive **Equity Curve** (`7D · 30D · 90D · 1Y · ALL`).
  - Auto-insights for your Golden Hour, danger time zone, **CE vs PE winner**, rupee impact of following rules, and strongest weekday.

- **Excel / CSV Importer (`Import Excel`)**
  - Supports `.xlsx`, `.xls`, and `.csv` via drag-and-drop or file picker (powered by SheetJS with a built-in CSV fallback).
  - Auto-suggests column mappings for common broker exports (**Zerodha**, **Angel One**, **Upstox**, **Groww**, **Dhan**, or custom sheets) and lets you adjust mapping before importing.
  - Automatically detects `CE` / `PE` / `FUT` / `EQ` from symbol names, skips duplicate rows, and keeps an **Import History**.
  - Includes **Sample CSV** download and **Load Demo (60+ trades)** buttons.

- **Edge & Performance Analytics (`CE/PE & Time Edge`)**
  - **CE Option Buying vs PE Option Buying** showdown (net P&L, win rate, profit factor, avg win, winner verdict).
  - **Best Trading Hours** bar chart & breakdown (`09:15–09:45` through `14:30–15:30`).
  - **Day of Week (Mon–Fri)**, **Instrument**, **Mood / Mindset**, and **All Rules Followed vs Broken** impact charts.

- **Daily P&L Calendar (`P&L Calendar`)**
  - Color-coded monthly heatmap (weekends dimmed as market off days; `★` marks perfect rule days).
  - Click any date to open the slide-over drawer with trades, daily rule checklist, mood, and reflection notes.

- **5-Year Roadmap & Custom Targets (`5-Year Targets`)**
  - Default 5-year editable plan plus **Add Custom Year Target** for any year/goal.
  - Calculates **Required Profit / Weekday** excluding **Saturdays & Sundays** and editable custom market holidays, plus weekly/monthly targets and remaining Mon–Fri days.
  - Interactive **What-If Edge Simulator** (capital, risk %, win rate, R:R, trades/day, holidays).

- **Rules & Discipline Streaks (`Rules & Streaks`)**
  - Add, edit, check off, or mark rules **Followed / Broke** per day.
  - Tracks current streak, best streak, compliance %, 14-weekday dot matrix, and **average daily ₹ P&L when followed vs broken**.

- **Gamification (`XP & Rewards`)**
  - Earn XP for logging trades, journaling notes, completing rules, and maintaining streaks; lose XP (with shake feedback) when breaking rules.
  - **10 Trader Ranks**, **12 achievement badges**, custom **Personal Rewards** & **Loss/Rule Consequences** board, and confetti bursts on wins/milestones.

- **Tradebook & Extras**
  - Manual **Add / Edit / Delete** trade modal, search & filters (`All · Winners · Losers · CE · PE`).
  - **Position Size & Risk Calculator** (Capital, Risk %, Entry, Stop-Loss, Lot Size → recommended qty, lots, max loss, 1:2 & 1:3 targets).
  - **CSV Export** and **Full JSON Backup** download.

## Suggested Excel / CSV Columns

Only **Symbol** is strictly required, though mapping these unlocks every insight:

| Column | Purpose |
| :--- | :--- |
| `Date` | Calendar heatmap, streaks, daily & yearly targets |
| `Entry Time` | Best trading hours / Golden Hour analysis |
| `Symbol` | Trade label & auto `CE` / `PE` detection |
| `Option Type` | Optional explicit `CE` / `PE` / `FUT` / `EQ` override |
| `Qty`, `Buy Price`, `Sell Price`, `Charges` | Auto P&L calculation if no P&L column |
| `Net P&L` | Direct realized P&L import |

## Keyboard Shortcuts

- `Cmd/Ctrl + K` — focus global search
- `Esc` — close open modal, drawer, or mobile sheet

## Data Storage & Privacy

- **Dual Mode (Local + Optional Google Sheets/Drive Cloud Sync):**
  - By default (no Apps Script URL set), data stays 100% locally in your browser under `localStorage` key `tk_state_v1`.
  - Once you connect [app-script.gs](./app-script.gs) via the top-bar **Sync** pill (or set `DEFAULT_APPS_SCRIPT_URL` in [app.js](./app.js)), TradeKeep behaves like **Homekeep**: encrypted/hashed login (`Users` tab), live revision-checked JSON sync (`Store` tab), offline pending-write retry queue, and private Google Drive archiving for uploaded Excel/CSV tradebooks (`Imports/YYYY/MM/`).
- Use **Tradebook → Backup** regularly to download a JSON copy (and **Tradebook → CSV** for a spreadsheet export).
- Chart.js, SheetJS, Font Awesome, and Google Fonts load from CDNs when online (CSV import fallback works offline once cached).
