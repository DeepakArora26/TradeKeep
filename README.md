# TradeKeep v2

A pro trading-desk **journal, Excel/CSV analyzer, edge matrix, and gamified discipline OS** with optional auto-created **Google Sheets + Google Drive sync**.

- **Themes:** Carbon Terminal (Dark: Charcoal / Amber-Gold / Emerald / Vermilion) & Financial Ledger (Light).
- **Privacy:** Runs locally in your browser (`localStorage`) by default; connect [app-script.gs](./app-script.gs) anytime for private cloud sync.

## Quick Start

- Open [index.html](./index.html) directly in a browser, **or** serve locally for full PWA/service-worker support:
  ```bash
  cd tradekeep && python3 -m http.server 8080
  ```

## Auto-Created Google Sheets & Drive Sync (3 Steps)

No manual Sheet or Folder IDs needed — [app-script.gs](./app-script.gs) auto-creates **`TradeKeep Data`** (with `Store` + `Users` tabs) and **`TradeKeep Files`** (and moves the sheet inside it):

1. Open `https://script.google.com` → **New Project**, paste [app-script.gs](./app-script.gs) into `Code.gs`, and save.
2. **Deploy → New deployment → Web App** (`Execute as: Me`, `Who has access: Anyone`) and approve permissions once.
3. Click **Local** in TradeKeep's top bar (or **More → Cloud Sync** on mobile), paste the Web App URL, click **Save & Test**, and sign in (first login creates your admin account).

> Uses **chunked keys** (`tk_meta`, `tk_trades_YYYY_MM`, `tk_logs_YYYY_MM`) so you never hit Google Sheets' 50,000-character cell limit.

## Features

- **Command Center:** Daily Net P&L hero, **Max-Loss Circuit Breaker Banner**, **Pre-Market Game Plan**, live XP/Rank/Streak, **Charges Drag %**, and **Equity Curve vs linear Mon–Fri Target Pace line**.
- **Edge Analytics:** **CE vs PE Showdown**, **CE/PE × Time-Slot Heatmap Matrix**, **Brokerage & Charges Drag** (Gross vs Charges vs Net + flipped-red count), **Expiry vs Non-Expiry Days**, **Revenge-Trade (≤10m after loss) & Overtrading Detector**, **Avg Hold Time (Winners vs Losers)**, **Setup Grade (`A+ / B / C / Impulse`)**, Day of Week, Instrument, Mood, and Rules impact.
- **Smart Excel / CSV Importer:** Auto-scans first 25 rows to skip broker preamble rows, splits combined Date+Time columns, supports `BUY` & `SELL` (Short options/intraday), includes **FIFO Orderbook Leg Pairing**, keeps paise decimals, skips optional duplicates, and archives raw files privately in Google Drive (`Imports/YYYY/MM/`).
- **5-Year & Custom Targets:** Automatically excludes **Saturdays & Sundays** + custom market holidays, handles negative YTD deficit catch-up, and includes a **What-If Edge Simulator**.
- **Rules & Streaks:** 3-state checklist (`Unmarked → Followed → Broken`), custom XP rewards/penalties applied dynamically, 14-weekday dot matrix, and ₹ P&L impact per rule.
- **Tradebook & Extras:** Chart screenshot attachments (Drive-synced when connected), **Position Size & Risk Calculator**, **Undo toasts** on deletes, **CSV Export**, **JSON Backup & Restore**, and customizable Risk Settings (Max Loss, Max Trades/Day, Expiry Weekday, Default Lot Size).
