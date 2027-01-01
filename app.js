/* TradeKeep v2 — Complete Trading Journal, Edge Analyzer, Discipline OS & Chunked Google Sync */
(function () {
  'use strict';

  const STORE_KEY = 'tk_state_v1';
  const URL_KEY = 'tk_script_url';
  const TOKEN_KEY = 'tk_token';
  const TOKEN_AT_KEY = 'tk_token_at';
  const USER_KEY = 'tk_user';
  const REV_KEY = 'tk_store_rev';
  const PEND_KEY = 'tk_pending_sync';
  const DEFAULT_APPS_SCRIPT_URL = ''; // Optional: paste deployed Web App URL here or in-app Sync modal

  const RANKS = [
    { lv: 1, name: 'Rookie Trader', xp: 0, ico: 'fa-seedling' },
    { lv: 2, name: 'Chart Watcher', xp: 300, ico: 'fa-eye' },
    { lv: 3, name: 'Disciplined', xp: 750, ico: 'fa-shield-halved' },
    { lv: 4, name: 'Setup Sniper', xp: 1400, ico: 'fa-crosshairs' },
    { lv: 5, name: 'Risk Master', xp: 2300, ico: 'fa-scale-balanced' },
    { lv: 6, name: 'Consistent', xp: 3500, ico: 'fa-wave-square' },
    { lv: 7, name: 'Funded Pro', xp: 5000, ico: 'fa-award' },
    { lv: 8, name: 'Market Wizard', xp: 7000, ico: 'fa-wand-magic-sparkles' },
    { lv: 9, name: 'Apex Trader', xp: 9500, ico: 'fa-crown' },
    { lv: 10, name: 'Trading Legend', xp: 13000, ico: 'fa-gem' }
  ];

  const TIME_SLOTS = [
    { id: 's1', label: '09:15–09:45', desc: 'Opening Bell', start: 555, end: 585 },
    { id: 's2', label: '09:45–10:30', desc: 'Morning Drive', start: 585, end: 630 },
    { id: 's3', label: '10:30–12:00', desc: 'Mid Morning', start: 630, end: 720 },
    { id: 's4', label: '12:00–13:30', desc: 'Lunch Chop', start: 720, end: 810 },
    { id: 's5', label: '13:30–14:30', desc: 'Afternoon Move', start: 810, end: 870 },
    { id: 's6', label: '14:30–15:30', desc: 'Closing Hour', start: 870, end: 930 }
  ];

  const DEFAULT_RULES = [
    { id: 'r1', title: 'Stop-loss placed before entry', cat: 'Risk', xp: 25, penalty: 40 },
    { id: 'r2', title: 'Max 3 trades per day (No overtrading)', cat: 'Risk', xp: 25, penalty: 30 },
    { id: 'r3', title: 'Wait for setup confirmation (No FOMO)', cat: 'Entry', xp: 20, penalty: 25 },
    { id: 'r4', title: 'No revenge trade after a red trade', cat: 'Psychology', xp: 30, penalty: 45 },
    { id: 'r5', title: 'Stop trading at daily max loss', cat: 'Risk', xp: 30, penalty: 50 },
    { id: 'r6', title: 'Avoid lunch chop (12:00–1:30 PM)', cat: 'Timing', xp: 15, penalty: 20 }
  ];

  const DEFAULT_REWARDS = [
    { id: 'rw1', title: 'Specialty coffee treat', req: '3-day rule streak', kind: 'reward', unlocked: false },
    { id: 'rw2', title: 'Weekend dinner out', req: '7-day rule streak', kind: 'reward', unlocked: false },
    { id: 'rw3', title: 'Trading book / monitor upgrade', req: 'Hit Level 5 (Risk Master)', kind: 'reward', unlocked: false },
    { id: 'rw4', title: 'Break Max Loss rule → Sit out next session', req: 'Penalty rule', kind: 'penalty' },
    { id: 'rw5', title: 'Overtrade → 30 min chart replay review', req: 'Penalty rule', kind: 'penalty' }
  ];

  const DECISIONS = ['Planned', 'Impulsive', 'FOMO', 'Revenge', 'Boredom', 'Averaged Down'];
  const MISTAKES = ['None', 'Entered Early', 'No Stop-Loss', 'Cut Winner Early', 'Held Loser Too Long', 'Over-sized', 'Traded Lunch Chop', 'Chased Candle', 'Revenge Entry', 'Fought Trend'];
  const MISTAKE_FIXES = {
    'Entered Early': 'Wait for candle close confirmation before clicking Buy/Sell.',
    'No Stop-Loss': 'Place a hard system SL immediately on entry — never mental SL.',
    'Cut Winner Early': 'Trail SL to breakeven at 1R and let winners reach at least 1:2.',
    'Held Loser Too Long': 'Respect initial SL strictly; never hope a red option comes back.',
    'Over-sized': 'Use the Risk Calculator before entry so max loss stays ≤1.5% capital.',
    'Traded Lunch Chop': 'Set an alarm lock from 12:00–1:30 PM — step away from the screen.',
    'Chased Candle': 'Never buy extended green/red spikes; wait for VWAP/EMA pullback.',
    'Revenge Entry': 'Mandatory 15-min walk away after any red trade before re-entering.',
    'Fought Trend': 'Only trade with higher-timeframe (15m) trend & VWAP side.'
  };
  function isUnreviewed(t) { return !t.decision && (!t.mistake || t.mistake === '') && !(t.reason || '').trim(); }
  function getSheetTrades(imp) {
    return state.trades.filter(t => (imp.id && t.importId === imp.id) || (imp.name && t.source === imp.name));
  }
  function calcMistakeStats(trades) {
    const map = {};
    trades.forEach(t => {
      const mk = t.mistake && t.mistake !== 'None' ? t.mistake : null;
      if (mk) { (map[mk] = map[mk] || []).push(t); }
    });
    return Object.keys(map).map(k => Object.assign({ name: k, fix: MISTAKE_FIXES[k] || 'Tag this carefully and write a pre-entry rule.' }, calcStats(map[k]))).sort((a, b) => a.net - b.net);
  }
  function calcDecisionStats(trades) {
    const map = {};
    trades.forEach(t => { const d = t.decision || 'Unreviewed'; (map[d] = map[d] || []).push(t); });
    return Object.keys(map).map(k => Object.assign({ name: k }, calcStats(map[k]))).sort((a, b) => b.net - a.net);
  }

  const HOL_AUTO_KEY = 'tk_nse_auto_try_v1';
  const MP_CACHE_KEY = 'tk_market_pulse_cache_v1';
  const MV_CACHE_KEY = 'tk_index_movers_cache_v1';
  function loadMvCache(idx) { try { var c = JSON.parse(localStorage.getItem(MV_CACHE_KEY) || '{}'); return c[idx || 'NIFTY'] || null; } catch (e) { return null; } }
  function saveMvCache(idx, d) { try { var c = JSON.parse(localStorage.getItem(MV_CACHE_KEY) || '{}'); c[idx || 'NIFTY'] = d; localStorage.setItem(MV_CACHE_KEY, JSON.stringify(c)); } catch (e) {} }
  function loadMpCache(u) { try { var c = JSON.parse(localStorage.getItem(MP_CACHE_KEY) || '{}'); return c[u || 'NIFTY'] || null; } catch (e) { return null; } }
  function saveMpCache(u, d) { try { var c = JSON.parse(localStorage.getItem(MP_CACHE_KEY) || '{}'); c[u || 'NIFTY'] = d; localStorage.setItem(MP_CACHE_KEY, JSON.stringify(c)); } catch (e) {} }
  // Official NSE Equity Derivatives (F&O) weekday trading holidays (verified circulars)
  const NSE_FALLBACK_HOLIDAYS = {
    '2025-02-26': 'Mahashivratri',
    '2025-03-14': 'Holi',
    '2025-03-31': 'Id-Ul-Fitr (Ramadan Eid)',
    '2025-04-10': 'Shri Mahavir Jayanti',
    '2025-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
    '2025-04-18': 'Good Friday',
    '2025-05-01': 'Maharashtra Day',
    '2025-08-15': 'Independence Day',
    '2025-08-27': 'Ganesh Chaturthi',
    '2025-10-02': 'Mahatma Gandhi Jayanti / Dussehra',
    '2025-10-21': 'Diwali Laxmi Pujan (Muhurat)',
    '2025-10-22': 'Diwali-Balipratipada',
    '2025-11-05': 'Prakash Gurpurb Sri Guru Nanak Dev',
    '2025-12-25': 'Christmas',
    '2026-01-26': 'Republic Day',
    '2026-03-03': 'Holi',
    '2026-03-26': 'Shri Ram Navami',
    '2026-03-31': 'Shri Mahavir Jayanti',
    '2026-04-03': 'Good Friday',
    '2026-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
    '2026-05-01': 'Maharashtra Day',
    '2026-05-28': 'Bakri Id',
    '2026-06-26': 'Muharram',
    '2026-09-14': 'Ganesh Chaturthi',
    '2026-10-02': 'Mahatma Gandhi Jayanti',
    '2026-10-20': 'Dussehra',
    '2026-11-10': 'Diwali-Balipratipada',
    '2026-11-24': 'Prakash Gurpurb Sri Guru Nanak Dev',
    '2026-12-25': 'Christmas',
    '2027-01-26': 'Republic Day',
    '2027-03-10': 'Id-Ul-Fitr (Ramadan Eid)',
    '2027-03-22': 'Holi',
    '2027-03-26': 'Good Friday',
    '2027-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
    '2027-04-15': 'Shri Ram Navami',
    '2027-04-19': 'Shri Mahavir Jayanti',
    '2027-05-17': 'Bakri Id',
    '2027-06-16': 'Muharram',
    '2027-10-29': 'Diwali Laxmi Pujan (Muhurat)'
  };

  const ui = {
    view: 'home',
    range: 'ALL',
    calMonth: null,
    ruleDate: localDay(),
    jFilter: 'all',
    jQuery: '',
    selectedIds: {},
    reviewImportId: null,
    search: '',
    pendingRawRows: null,
    pendingRows: null,
    pendingHeaders: [],
    pendingFileName: '',
    pendingFileMeta: null,
    pendingShot: null,
    charts: {},
    holYear: new Date().getFullYear(),
    holFetching: false,
    market: { loading: false, data: null, err: '', underlying: 'NIFTY', fvgTf: (function(){ try { return localStorage.getItem('tk_fvg_tf') || '15min'; } catch (e) { return '15min'; } })(), fvgLoading: false, tab: (function(){ try { return localStorage.getItem('tk_mp_tab') || 'desk'; } catch (e) { return 'desk'; } })(), auto15m: (function(){ try { return localStorage.getItem('tk_market_auto15m') === '1'; } catch (e) { return false; } })(), lastAutoSlot: '' },
    movers: { loading: false, data: null, err: '', index: 'NIFTY', tab: (function(){ try { return localStorage.getItem('tk_mv_tab') || 'pd'; } catch (e) { return 'pd'; } })(), mode: 'fast', filter: 'all', sort: 'pts', q: '', auto2m: false, pdSortCol: 'pts', pdSortDir: 'desc', calcSym: '', calcPct: 1.5, newsQuery: 'NIFTY', newsFilter: 'all', newsData: null, newsLoading: false, newsErr: '' },
    kotak: { configured: false, connected: false, maskedMobile: '', maskedUcc: '', loggedInAt: null, syncing: false, lastSyncAt: null, lastMsg: '', editSetup: false, positions: [], posAt: null, archDates: [], archDate: '', archLoading: false },
    sim: { capital: 200000, riskPct: 1.5, winRate: 56, rr: 1.8, tradesPerDay: 2, holidays: Object.keys(NSE_FALLBACK_HOLIDAYS).filter(d => d.startsWith(String(new Date().getFullYear()))).length || 15 }
  };

  let state = loadState();
  let _pushTimer = null;

  /* ===================== Utilities ===================== */
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function localDay(d) {
    const dt = d ? new Date(d) : new Date();
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
  function fmtINR(n, sign) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    const hasPaise = Math.abs(abs - Math.round(abs)) >= 0.01;
    const txt = hasPaise ? abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Math.round(abs).toLocaleString('en-IN');
    if (v < 0) return `-₹${txt}`;
    if (v > 0 && sign) return `+₹${txt}`;
    return `₹${txt}`;
  }
  function fmtShortINR(n) {
    const v = Number(n) || 0, s = v < 0 ? '-' : '', a = Math.abs(v);
    if (a >= 10000000) return `${s}₹${(a / 10000000).toFixed(2)}Cr`;
    if (a >= 100000) return `${s}₹${(a / 100000).toFixed(2)}L`;
    if (a >= 1000) return `${s}₹${(a / 1000).toFixed(1)}k`;
    return `${s}₹${Math.round(a)}`;
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(String(str || ''));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function parseTimeMins(t) {
    if (!t) return null;
    const m = String(t).trim().match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!m) return null;
    let hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    const ap = (m[3] || '').toUpperCase();
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    return hh * 60 + mm;
  }
  function splitDateTime(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return { date: localDay(), time: '' };
    const tm = s.match(/(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)/i);
    const time = tm ? tm[1].replace(/:\d{2}(?=\s|$)/, '') : '';
    const dm = s.replace(tm ? tm[0] : '', '').trim();
    return { date: normalizeDate(dm || s), time };
  }
  function calcHoldMins(entryTime, exitTime) {
    const a = parseTimeMins(entryTime), b = parseTimeMins(exitTime);
    if (a == null || b == null || b < a) return null;
    return b - a;
  }
  function getTimeSlot(timeStr) {
    const mins = parseTimeMins(timeStr);
    if (mins == null) return { id: 'unk', label: 'Unknown', desc: 'No time logged' };
    for (const s of TIME_SLOTS) if (mins >= s.start && mins < s.end) return s;
    return TIME_SLOTS[TIME_SLOTS.length - 1];
  }
  function detectOptType(symbol, explicit) {
    const ex = String(explicit || '').trim().toUpperCase();
    if (ex === 'CE' || ex === 'CALL') return 'CE';
    if (ex === 'PE' || ex === 'PUT') return 'PE';
    if (ex === 'EQ' || ex === 'STOCK' || ex === 'EQUITY') return 'EQ';
    if (ex === 'FUT' || ex === 'FUTURE') return 'FUT';
    const sym = String(symbol || '').toUpperCase();
    if (/\bCE\b|\d+CE$|CALL/.test(sym)) return 'CE';
    if (/\bPE\b|\d+PE$|PUT/.test(sym)) return 'PE';
    if (/\bFUT\b|FUT$/.test(sym)) return 'FUT';
    return 'EQ';
  }
  function detectIndex(symbol) {
    const s = String(symbol || '').toUpperCase();
    if (s.includes('BANKNIFTY')) return 'BANKNIFTY';
    if (s.includes('FINNIFTY')) return 'FINNIFTY';
    if (s.includes('MIDCPNIFTY')) return 'MIDCPNIFTY';
    if (s.includes('SENSEX')) return 'SENSEX';
    if (s.includes('NIFTY')) return 'NIFTY';
    return s.split(/\s|\d/)[0] || 'OTHER';
  }
  function calcTradePnl(side, qty, entry, exit, charges) {
    const q = Math.abs(Number(qty) || 0);
    const en = Number(entry) || 0;
    const ex = Number(exit) || 0;
    const ch = Math.abs(Number(charges) || 0);
    const gross = side === 'SELL' ? (en - ex) * q : (ex - en) * q;
    return { gross: round2(gross), net: round2(gross - ch) };
  }
  function isWeekday(iso) { const wd = new Date(iso + 'T00:00:00').getDay(); return wd !== 0 && wd !== 6; }
  const _MONTH_MAP = { JAN:0, FEB:1, MAR:2, APR:3, MAY:4, JUN:5, JUL:6, AUG:7, SEP:8, OCT:9, NOV:10, DEC:11 };
  const _NSE_M_CODE = { '1':0,'2':1,'3':2,'4':3,'5':4,'6':5,'7':6,'8':7,'9':8,'O':9,'N':10,'D':11 };
  function _lastWeekdayOfMonth(year, monthIdx, targetDow) {
    const last = new Date(year, monthIdx + 1, 0);
    while (last.getDay() !== targetDow) last.setDate(last.getDate() - 1);
    return localDay(last);
  }
  // Auto-reads exact expiry date embedded in NIFTY / BANKNIFTY / FINNIFTY / SENSEX option symbol names!
  function parseExpiryFromSymbol(symbol, tradeDate) {
    const s = String(symbol || '').toUpperCase().replace(/[-_]/g, ' ');
    if (!s) return null;
    const refYear = tradeDate && /^\d{4}/.test(tradeDate) ? parseInt(tradeDate.slice(0, 4), 10) : new Date().getFullYear();
    const expDow = (state && state.settings && Array.isArray(state.settings.expiryDays) && state.settings.expiryDays.length) ? state.settings.expiryDays[0] : 2;
    const pad2 = n => String(n).padStart(2, '0');
    // 1. Human format: "30 DEC 2026" or "30DEC26" or "29 Dec 26"
    let m = s.match(/\b(\d{1,2})\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*(\d{2,4})\b/);
    if (m) {
      const dd = parseInt(m[1], 10), mm = _MONTH_MAP[m[2]], yy = m[3].length === 2 ? 2000 + parseInt(m[3], 10) : parseInt(m[3], 10);
      if (dd >= 1 && dd <= 31) return `${yy}-${pad2(mm + 1)}-${pad2(dd)}`;
    }
    // 2. Human format without year: "NIFTY 30 DEC 24800 PE"
    m = s.match(/\b(\d{1,2})\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/);
    if (m) {
      const dd = parseInt(m[1], 10), mm = _MONTH_MAP[m[2]];
      if (dd >= 1 && dd <= 31) return `${refYear}-${pad2(mm + 1)}-${pad2(dd)}`;
    }
    // 3. Numeric YYMMDD (check BEFORE compact 1-char month code!): "NIFTY26122924800PE"
    m = s.match(/[A-Z]+\s*(\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{4,6}(?:CE|PE)\b/);
    if (m) {
      return `${2000 + parseInt(m[1], 10)}-${m[2]}-${m[3]}`;
    }
    // 4. Zerodha/NSE compact weekly: "NIFTY26D2924800PE" or "NIFTY2650524800CE" (YY + [1-9OND] + DD + strike + CE/PE)
    m = s.match(/[A-Z]+\s*(\d{2})([1-9OND])(0[1-9]|[12]\d|3[01])\d{4,6}(?:CE|PE)\b/);
    if (m) {
      const yy = 2000 + parseInt(m[1], 10), mm = _NSE_M_CODE[m[2]], dd = parseInt(m[3], 10);
      if (mm != null && dd >= 1 && dd <= 31) return `${yy}-${pad2(mm + 1)}-${pad2(dd)}`;
    }
    // 5. Monthly format: "NIFTY26DEC24800PE" -> resolves to last configured expiry weekday (default Tuesday)
    m = s.match(/[A-Z]+\s*(\d{2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\d+(?:CE|PE)\b/);
    if (m) {
      const yy = 2000 + parseInt(m[1], 10), mm = _MONTH_MAP[m[2]];
      return _lastWeekdayOfMonth(yy, mm, expDow);
    }
    return null;
  }
  function isExpiryDay(iso) {
    const all = (state && Array.isArray(state.trades)) ? state.trades : [];
    // 1. Exact match: any trade (even imported earlier or bought days before!) whose symbol expires on `iso`
    if (all.some(t => (t.expiryDate || parseExpiryFromSymbol(t.symbol, t.date)) === iso)) return true;
    // 2. If this ISO is a fallback weekday (e.g. Tue), skip marking it EXP if a trade in the SAME week
    //    already has an exact symbol expiry on another day (handles holiday-shifted Monday expiries!).
    const d = new Date(iso + 'T00:00:00');
    const expDays = (state.settings && Array.isArray(state.settings.expiryDays)) ? state.settings.expiryDays : [2];
    if (!expDays.includes(d.getDay())) return false;
    const wkStart = new Date(d); wkStart.setDate(d.getDate() - d.getDay());
    const wkEnd = new Date(wkStart); wkEnd.setDate(wkStart.getDate() + 6);
    const sIso = localDay(wkStart), eIso = localDay(wkEnd);
    const otherSymExpInWeek = all.some(t => {
      const ex = t.expiryDate || parseExpiryFromSymbol(t.symbol, t.date);
      return ex && ex >= sIso && ex <= eIso && ex !== iso;
    });
    return !otherSymExpInWeek;
  }
  function getHolidayMap() {
    return (typeof state !== 'undefined' && state && state.holidays && typeof state.holidays === 'object') ? state.holidays : {};
  }
  function isHoliday(iso) {
    const map = getHolidayMap();
    return Object.prototype.hasOwnProperty.call(map, iso) ? (map[iso] || 'Market Holiday') : '';
  }
  function isTradingDay(iso) { return isWeekday(iso) && !isHoliday(iso); }
  function holidaysForYear(year) {
    const prefix = String(year) + '-';
    const map = getHolidayMap();
    return Object.keys(map)
        .filter(iso => iso.startsWith(prefix) && isWeekday(iso))
        .sort()
        .map(iso => ({ date: iso, name: map[iso] || 'Market Holiday' }));
  }
  function countWeekdays(startDate, endDate) {
    const s = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const e = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    if (e < s) return 0;
    let cnt = 0; const cur = new Date(s);
    while (cur <= e) { if (cur.getDay() !== 0 && cur.getDay() !== 6) cnt++; cur.setDate(cur.getDate() + 1); }
    return cnt;
  }
  function countTradingDays(startDate, endDate) {
    const s = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const e = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    if (e < s) return 0;
    const map = getHolidayMap();
    let cnt = 0; const cur = new Date(s);
    while (cur <= e) {
      const dow = cur.getDay();
      if (dow !== 0 && dow !== 6) {
        const iso = localDay(cur);
        if (!Object.prototype.hasOwnProperty.call(map, iso)) cnt++;
      }
      cur.setDate(cur.getDate() + 1);
    }
    return cnt;
  }
  function yearTradingDays(year, fallbackHolidays) {
    const yr = Number(year);
    const yStart = new Date(yr, 0, 1), yEnd = new Date(yr, 11, 31);
    const totalRaw = countWeekdays(yStart, yEnd);
    const exactList = holidaysForYear(yr);
    const today = new Date(), curYear = today.getFullYear(), todayIso = localDay(today);
    if (exactList.length > 0) {
      const total = Math.max(1, totalRaw - exactList.length);
      let remaining = 0;
      if (yr > curYear) remaining = total;
      else if (yr === curYear) remaining = countTradingDays(today, yEnd);
      const upcomingHolidays = yr > curYear ? exactList.length : (yr === curYear ? exactList.filter(x => x.date >= todayIso).length : 0);
      return { total, remaining, elapsed: Math.max(0, total - remaining), totalRaw, holidays: exactList.length, upcomingHolidays, exact: true };
    }
    const h = Math.max(0, Number(fallbackHolidays) || 0);
    const total = Math.max(1, totalRaw - h);
    let remaining = 0;
    if (yr > curYear) remaining = total;
    else if (yr === curYear) {
      const remRaw = countWeekdays(today, yEnd);
      remaining = Math.max(0, Math.round(remRaw - h * (totalRaw ? remRaw / totalRaw : 0)));
    }
    return { total, remaining, elapsed: Math.max(0, total - remaining), totalRaw, holidays: h, upcomingHolidays: h, exact: false };
  }
  function normalizeDate(raw) {
    if (raw == null || raw === '') return localDay();
    if (typeof raw === 'number' && raw > 25000) return localDay(new Date(Math.round((raw - 25569) * 86400 * 1000)));
    const s = String(raw).trim();
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmy) {
      const yy = dmy[3].length === 2 ? '20' + dmy[3] : dmy[3];
      return `${yy}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    const d = new Date(s);
    return isNaN(d) ? localDay() : localDay(d);
  }

  /* ===================== Demo State & Storage ===================== */
  function defaultSettings() {
    return { dailyMaxLoss: 3000, maxTradesPerDay: 3, expiryDays: [2], defaultLotSize: 75, niftyTueMigrated: true, kotakAutoPoll: false, kotakEstCharges: true };
  }
  function ensureStateShape(st) {
    if (!st || typeof st !== 'object') return buildDemoState();
    st.trades = Array.isArray(st.trades) ? st.trades : [];
    st.rules = Array.isArray(st.rules) ? st.rules : DEFAULT_RULES.map(r => Object.assign({}, r));
    st.ruleLogs = st.ruleLogs && typeof st.ruleLogs === 'object' ? st.ruleLogs : {};
    st.dayNotes = st.dayNotes && typeof st.dayNotes === 'object' ? st.dayNotes : {};
    st.prePlans = st.prePlans && typeof st.prePlans === 'object' ? st.prePlans : {};
    st.targets = Array.isArray(st.targets) ? st.targets : [];
    st.rewards = Array.isArray(st.rewards) ? st.rewards : DEFAULT_REWARDS.map(r => Object.assign({}, r));
    st.imports = Array.isArray(st.imports) ? st.imports : [];
    if (!st.holidays || typeof st.holidays !== 'object') {
      st.holidays = Object.assign({}, NSE_FALLBACK_HOLIDAYS);
      st.holidaysMeta = { source: 'builtin-nse', segment: 'FO', fetchedAt: null };
    }
    st.pcrHistory = st.pcrHistory && typeof st.pcrHistory === 'object' ? st.pcrHistory : {};
    if (!st.paper || typeof st.paper !== 'object') {
      st.paper = { capital: 100000, slippage: true, open: [], closed: [] };
    }
    st.paper.capital = Number(st.paper.capital) > 0 ? Number(st.paper.capital) : 100000;
    st.paper.slippage = st.paper.slippage !== false;
    st.paper.open = Array.isArray(st.paper.open) ? st.paper.open : [];
    st.paper.closed = Array.isArray(st.paper.closed) ? st.paper.closed : [];
    if (!st.bots || typeof st.bots !== 'object') {
      st.bots = { capital: 50000, enabled: { pcr_trend: true, hw_flip: true, vol_mom: true, trap_fade: true, consensus: true, smc_sniper: true, hl_sweep: true }, open: {}, closed: [] };
    }
    st.bots.capital = Number(st.bots.capital) > 0 ? Number(st.bots.capital) : 50000;
    st.bots.enabled = st.bots.enabled && typeof st.bots.enabled === 'object' ? st.bots.enabled : { pcr_trend: true, hw_flip: true, vol_mom: true, trap_fade: true, consensus: true, smc_sniper: true, hl_sweep: true };
    if (st.bots.enabled.smc_sniper == null) st.bots.enabled.smc_sniper = true;
    if (st.bots.enabled.hl_sweep == null) st.bots.enabled.hl_sweep = true;
    st.bots.open = st.bots.open && typeof st.bots.open === 'object' ? st.bots.open : {};
    st.bots.closed = Array.isArray(st.bots.closed) ? st.bots.closed : [];
    if (!st.holidaysMeta || typeof st.holidaysMeta !== 'object') {
      st.holidaysMeta = { source: 'manual', segment: 'FO', fetchedAt: null };
    }
    const _hadTueMig = !!(st.settings && st.settings.niftyTueMigrated);
    st.settings = Object.assign(defaultSettings(), st.settings || {});
    if (!_hadTueMig) {
      if (Array.isArray(st.settings.expiryDays) && st.settings.expiryDays.length === 1 && st.settings.expiryDays[0] === 4) {
        st.settings.expiryDays = [2];
      }
      st.settings.niftyTueMigrated = true;
    }
    if (st.dailyMaxLoss && !st.settings.dailyMaxLoss) st.settings.dailyMaxLoss = st.dailyMaxLoss;
    return st;
  }

  function buildDemoState() {
    const curYear = new Date().getFullYear();
    const trades = [], ruleLogs = {}, dayNotes = {}, prePlans = {};
    const setups = ['ORB Breakout', 'VWAP Pullback', 'PDH/PDL Reversal', 'Support Bounce', 'Trend Continuation'];
    const patterns = [
      { sym: 'NIFTY 24800 PE', opt: 'PE', side: 'BUY', t1: '09:24', t2: '09:58', pnl: 4650, setup: 'PDH/PDL Reversal', mood: 'Calm', grade: 'A+', ok: true },
      { sym: 'BANKNIFTY 52400 PE', opt: 'PE', side: 'BUY', t1: '09:50', t2: '10:26', pnl: 3820, setup: 'VWAP Pullback', mood: 'Confident', grade: 'A+', ok: true },
      { sym: 'NIFTY 24900 CE', opt: 'CE', side: 'BUY', t1: '12:34', t2: '13:38', pnl: -2150, setup: 'ORB Breakout', mood: 'FOMO', grade: 'Impulse', ok: false },
      { sym: 'NIFTY 24650 PE', opt: 'PE', side: 'BUY', t1: '10:06', t2: '10:35', pnl: 2940, setup: 'Trend Continuation', mood: 'Calm', grade: 'B', ok: true },
      { sym: 'BANKNIFTY 52100 CE', opt: 'CE', side: 'BUY', t1: '09:32', t2: '09:59', pnl: 2280, setup: 'ORB Breakout', mood: 'Confident', grade: 'B', ok: true },
      { sym: 'FINNIFTY 23600 CE', opt: 'CE', side: 'BUY', t1: '12:52', t2: '13:55', pnl: -1890, setup: 'Support Bounce', mood: 'FOMO', grade: 'C', ok: false },
      { sym: 'NIFTY 24700 PE', opt: 'PE', side: 'BUY', t1: '13:48', t2: '14:15', pnl: 3150, setup: 'VWAP Pullback', mood: 'Calm', grade: 'A+', ok: true },
      { sym: 'NIFTY 24750 CE', opt: 'CE', side: 'SELL', t1: '14:35', t2: '15:10', pnl: 1480, setup: 'PDH/PDL Reversal', mood: 'Calm', grade: 'B', ok: true },
      { sym: 'BANKNIFTY 52600 PE', opt: 'PE', side: 'BUY', t1: '09:20', t2: '09:49', pnl: 5400, setup: 'PDH/PDL Reversal', mood: 'Confident', grade: 'A+', ok: true },
      { sym: 'NIFTY 24850 CE', opt: 'CE', side: 'BUY', t1: '12:58', t2: '13:50', pnl: -1580, setup: 'Support Bounce', mood: 'Revenge', grade: 'Impulse', ok: false }
    ];

    const today = new Date(), dates = [];
    for (let i = 48; i >= 0; i--) {
      const d = new Date(today); d.setDate(today.getDate() - i);
      if (d.getDay() !== 0 && d.getDay() !== 6) dates.push(localDay(d));
    }

    let tid = 1, pIdx = 0;
    dates.forEach((iso, idx) => {
      const count = (idx % 6 === 0) ? 4 : (idx % 4 === 0 ? 2 : 1); // Include a couple >3 overtrading days!
      const dayGood = idx >= dates.length - 6 || (idx % 3 !== 1);
      for (let k = 0; k < count; k++) {
        const base = patterns[(pIdx++) % patterns.length];
        let pnl = base.pnl + ((idx * 173 + k * 91) % 680) - 340;
        let t1 = base.t1, t2 = base.t2, mood = base.mood, grade = base.grade, followed = dayGood ? true : base.ok;
        // Simulate a classic revenge trade 6 min after a loss on an overtrading day
        if (count === 4 && k === 3) {
          t1 = '13:44'; t2 = '14:18'; pnl = -1720; mood = 'Revenge'; grade = 'Impulse'; followed = false;
        }
        if (idx >= dates.length - 5) {
          pnl = k === 0 ? Math.abs(pnl) : Math.round(pnl * 0.5);
          mood = k === 0 ? 'Calm' : 'Confident'; grade = 'A+'; followed = true;
        }
        const qty = base.sym.startsWith('BANKNIFTY') ? 30 : base.sym.startsWith('FINNIFTY') ? 65 : 75;
        const entry = 120 + ((idx * 19 + k * 13) % 140);
        const dir = base.side === 'SELL' ? -1 : 1;
        const exit = Math.max(5, round2(entry + (pnl / qty) * dir));
        const charges = round2(62 + qty * 0.45);
        const gross = round2((exit - entry) * qty * dir);
        trades.push({
          id: 't_demo_' + (tid++), date: iso, time: t1, exitTime: t2,
          holdMins: calcHoldMins(t1, t2), symbol: base.sym, optType: base.opt,
          side: base.side, qty, entry, exit, charges, grossPnl: gross,
          pnl: round2(gross - charges), setup: setups[(idx + k) % setups.length],
          grade, mood, notes: followed ? 'Executed cleanly with SL in system.' : 'Chased move outside plan.',
          source: 'demo'
        });
      }
      ruleLogs[iso] = {};
      DEFAULT_RULES.forEach((r, ri) => {
        if (idx >= dates.length - 6) ruleLogs[iso][r.id] = true;
        else ruleLogs[iso][r.id] = dayGood ? true : (ri % 2 === 0);
      });
      if (idx >= dates.length - 3) {
        dayNotes[iso] = { mood: 'Calm', note: 'Respected morning momentum, avoided lunch chop, locked green.' };
        prePlans[iso] = { bias: 'Bearish below PDH', levels: 'Support 24650 · Resistance 24920', focus: 'VWAP Pullback PE', maxLoss: 3000 };
      }
    });

    const targets = [
      { id: 'tg_' + curYear, year: curYear, label: 'Build consistent edge', target: 400000, capital: 200000, holidays: 15 },
      { id: 'tg_' + (curYear + 1), year: curYear + 1, label: 'Scale lot size safely', target: 900000, capital: 550000, holidays: 15 },
      { id: 'tg_' + (curYear + 2), year: curYear + 2, label: 'Full-time income buffer', target: 1800000, capital: 1200000, holidays: 15 },
      { id: 'tg_' + (curYear + 3), year: curYear + 3, label: 'Systematic portfolio', target: 3200000, capital: 2600000, holidays: 15 },
      { id: 'tg_' + (curYear + 4), year: curYear + 4, label: '₹1 Cr milestone year', target: 5000000, capital: 5000000, holidays: 15 }
    ];

    return {
      trades, rules: DEFAULT_RULES.map(r => Object.assign({}, r)), ruleLogs, dayNotes, prePlans, targets,
      rewards: DEFAULT_REWARDS.map(r => Object.assign({}, r)),
      imports: [{ id: 'imp_demo', name: 'Demo_NIFTY_Options_Sample.xlsx', at: new Date().toISOString(), rows: trades.length, pnl: round2(trades.reduce((s, t) => s + t.pnl, 0)) }],
      settings: defaultSettings(),
      holidays: Object.assign({}, NSE_FALLBACK_HOLIDAYS),
      holidaysMeta: { source: 'builtin-nse', segment: 'FO', fetchedAt: null },
      xpBonus: 120, xpPenalty: 0, theme: 'dark', isDemo: true
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.trades)) return ensureStateShape(parsed);
      }
    } catch (e) {}
    const demo = ensureStateShape(buildDemoState());
    try { localStorage.setItem(STORE_KEY, JSON.stringify(demo)); } catch (e) {}
    return demo;
  }
  function saveState(next, skipCloud) {
    if (next) state = ensureStateShape(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { toast('Browser storage nearly full — export a JSON backup!', 'loss'); }
    if (!skipCloud) scheduleCloudPush();
  }

  /* ===================== Chunked Google Sheets + Drive Sync ===================== */
  function getScriptUrl() {
    try { return (localStorage.getItem(URL_KEY) || DEFAULT_APPS_SCRIPT_URL || '').trim(); } catch (e) { return DEFAULT_APPS_SCRIPT_URL; }
  }
  function isCloudConfigured() { return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/i.test(getScriptUrl()); }

  const TK_API = {
    get token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } },
    setToken(t) { try { localStorage.setItem(TOKEN_KEY, t || ''); localStorage.setItem(TOKEN_AT_KEY, String(Date.now())); } catch (e) {} },
    clearToken() { try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_AT_KEY); } catch (e) {} },
    async call(action, params, postBody, timeoutMs) {
      const raw = getScriptUrl();
      if (!raw) throw new Error('No Apps Script URL configured');
      const cleanBase = raw.split('?')[0].trim();
      const url = new URL(cleanBase);
      url.searchParams.set('action', action);
      if (this.token) url.searchParams.set('token', this.token);
      if (params) Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));
      const opts = { redirect: 'follow', credentials: 'omit' };
      if (postBody) { opts.method = 'POST'; opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' }; opts.body = JSON.stringify(postBody); }
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 35000) : null;
      if (ctrl) opts.signal = ctrl.signal;
      let resp;
      try {
        resp = await fetch(url.toString(), opts);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          if (action === 'kotakIndexMovers') throw new Error('Index Movers timed out. Deploy app-script.gs v19 and use Kotak 50 mode for fast direct broker quotes.');
          if (action === 'kotakMarketPulse') throw new Error('Market Pulse timed out — Kotak Neo took too long to respond. Try again.');
          if (action === 'kotakNewsCatalysts') throw new Error('News feed timed out — try again in a moment.');
          if (action === 'loginAndGetAll' || action === 'getAll') throw new Error('Request timed out — Apps Script may still be creating your Sheet/Drive folder. Try again.');
          throw new Error('Request timed out (' + action + '). Please try again.');
        }
        throw new Error('Failed to reach Apps Script (CORS/permission block). Verify: (1) URL ends in /exec, (2) Who has access = Anyone, (3) Click "Open ?action=ping" below to check in a new tab.');
      } finally { if (timer) clearTimeout(timer); }
      const text = await resp.text();
      try { return JSON.parse(text); }
      catch (e) {
        throw new Error('Apps Script returned HTML instead of JSON — run setupTradeKeep() once in Apps Script editor to approve permissions, and redeploy Web App with access = Anyone.');
      }
    },
    ping() { return this.call('ping', null, null, 15000); },
    loginAndGetAll(u, p) { return this.call('loginAndGetAll', null, { username: u, password: p }, 45000); },
    refreshToken() { return this.call('refreshToken', null, { token: this.token }, 15000); },
    logout() { return this.token ? this.call('logout', null, { token: this.token }, 8000) : Promise.resolve({ success: true }); },
    getAll(ifRev) { return this.call('getAll', (ifRev != null && ifRev !== '') ? { ifRev: String(ifRev) } : null, null, 35000); },
    setKeys(entries) { return this.call('setKeys', null, { entries }, 60000); },
    uploadFile(payload) { return this.call('uploadFile', null, payload, 90000); },
    getFile(fileId) { return this.call('getFile', { fileId }, null, 45000); },
    fetchNseHolidays(force) { return this.call('nse_holidays', force ? { force: '1' } : null, null, 30000); },
    kotakStatus() { return this.call('kotakStatus', null, null, 15000); },
    kotakSaveConfig(cfg) { return this.call('kotakSaveConfig', null, cfg, 20000); },
    kotakClearConfig() { return this.call('kotakClearConfig', null, {}, 15000); },
    kotakConnect(totp) { return this.call('kotakConnect', null, { totp }, 25000); },
    kotakDisconnect() { return this.call('kotakDisconnect', null, {}, 15000); },
    kotakFetchTrades() { return this.call('kotakFetchTrades', null, null, 30000); },
    kotakArchivedDates() { return this.call('kotakArchivedDates', null, null, 15000); },
    kotakFetchDateTrades(date) { return this.call('kotakFetchDateTrades', { date }, null, 25000); },
    kotakFetchPositions() { return this.call('kotakFetchPositions', null, null, 20000); },
    kotakMarketPulse(underlying, interval) { return this.call('kotakMarketPulse', { underlying: underlying || 'NIFTY', interval: interval || '15min' }, null, 30000); },
    kotakFvgCandles(underlying, interval) { return this.call('kotakFvgCandles', { underlying: underlying || 'NIFTY', interval: interval || '15min' }, null, 20000); },
    kotakBacktestCandles(underlying, interval, days, endDate) { return this.call('kotakBacktestCandles', Object.assign({ underlying: underlying || 'NIFTY', interval: interval || '15min', days: Number(days) || 60 }, endDate ? { endDate } : {}), null, 45000); },
    kotakPcrHistory(date) { return this.call('kotakPcrHistory', date ? { date } : null, null, 15000); },
    kotakIndexMovers(index, mode) { return this.call('kotakIndexMovers', { index: index || 'NIFTY', mode: mode || 'fast' }, null, mode === 'nse' ? 35000 : 25000); },
    kotakRefreshMaster() { return this.call('kotakRefreshMaster', null, {}, 25000); },
    kotakGlobalCues() { return this.call('kotakGlobalCues', null, null, 20000); },
    kotakNewsCatalysts(query) { return this.call('kotakNewsCatalysts', { query: query || 'NIFTY' }, null, 20000); }
  };

  // FIX #1 + v46: Split state by month AND auto-shard any key > 38k chars so Google Sheets' 50,000-char cell limit can NEVER break sync!
  const SHEET_SHARD_LEN = 38000;
  function putSharded(entries, shards, baseKey, strVal) {
    if (strVal.length <= SHEET_SHARD_LEN) {
      entries[baseKey] = strVal;
      return;
    }
    const parts = Math.ceil(strVal.length / SHEET_SHARD_LEN);
    for (let i = 0; i < parts; i++) {
      entries[baseKey + '__p' + i] = strVal.slice(i * SHEET_SHARD_LEN, (i + 1) * SHEET_SHARD_LEN);
    }
    shards[baseKey] = parts;
  }
  function getSharded(data, shards, baseKey) {
    const cnt = shards && Number(shards[baseKey]);
    if (cnt && cnt > 0) {
      let out = '';
      for (let i = 0; i < cnt; i++) out += String(data[baseKey + '__p' + i] || '');
      return out;
    }
    return data[baseKey] != null ? (typeof data[baseKey] === 'string' ? data[baseKey] : JSON.stringify(data[baseKey])) : '';
  }

  function serializeChunkedEntries(st) {
    const entries = {};
    const shards = {};
    const meta = {
      rules: st.rules, targets: st.targets, rewards: st.rewards, imports: st.imports,
      dayNotes: st.dayNotes, prePlans: st.prePlans, settings: st.settings,
      holidays: st.holidays || {}, holidaysMeta: st.holidaysMeta || { source: 'manual', segment: 'FO', fetchedAt: null },
      xpBonus: st.xpBonus || 0, xpPenalty: st.xpPenalty || 0, theme: st.theme || 'dark', isDemo: !!st.isDemo
    };
    putSharded(entries, shards, 'tk_meta', JSON.stringify(meta));
    // Keep pcrHistory separate from tk_meta (and slimmed to last 7 keys) so meta stays tiny
    const pcrSlim = {};
    const pKeys = Object.keys(st.pcrHistory || {}).sort().slice(-7);
    pKeys.forEach(k => {
      const arr = Array.isArray(st.pcrHistory[k]) ? st.pcrHistory[k] : [];
      pcrSlim[k] = arr.slice(-28).map(h => ({
        slot: h.slot, spot: h.spot, pcrOi: h.pcrOi, pcrVol: h.pcrVol,
        atmPcrVol: h.atmPcrVol, ceVol: h.ceVol, peVol: h.peVol,
        netOiDiff: h.netOiDiff, atmStraddle: h.atmStraddle
      }));
    });
    putSharded(entries, shards, 'tk_pcr_history', JSON.stringify(pcrSlim));
    if (st.paper) putSharded(entries, shards, 'tk_paper', JSON.stringify(st.paper));
    if (st.bots) putSharded(entries, shards, 'tk_bots', JSON.stringify(st.bots));

    const tMonths = {};
    (st.trades || []).forEach(t => {
      const ym = String(t.date || localDay()).slice(0, 7).replace('-', '_');
      if (!tMonths[ym]) tMonths[ym] = [];
      // Omit large inline base64 previews from Sheets cell (Drive IDs stay small!)
      const slim = Object.assign({}, t);
      if (slim.shotData && slim.shotDriveId) delete slim.shotData;
      tMonths[ym].push(slim);
    });
    Object.keys(tMonths).forEach(ym => { putSharded(entries, shards, 'tk_trades_' + ym, JSON.stringify(tMonths[ym])); });
    const lMonths = {};
    Object.keys(st.ruleLogs || {}).forEach(iso => {
      const ym = iso.slice(0, 7).replace('-', '_');
      if (!lMonths[ym]) lMonths[ym] = {};
      lMonths[ym][iso] = st.ruleLogs[iso];
    });
    Object.keys(lMonths).forEach(ym => { putSharded(entries, shards, 'tk_logs_' + ym, JSON.stringify(lMonths[ym])); });
    entries.tk_months = JSON.stringify({ trades: Object.keys(tMonths), logs: Object.keys(lMonths) });
    entries.tk_shards = JSON.stringify(shards);
    return entries;
  }

  function deserializeChunkedData(data) {
    if (!data || typeof data !== 'object') return null;
    // Backward compatibility with legacy single tk_state cell
    if (!data.tk_meta && !data.tk_meta__p0 && data.tk_state) {
      const old = typeof data.tk_state === 'string' ? JSON.parse(data.tk_state) : data.tk_state;
      return old && Array.isArray(old.trades) ? ensureStateShape(old) : null;
    }
    const shards = data.tk_shards ? (typeof data.tk_shards === 'string' ? JSON.parse(data.tk_shards) : data.tk_shards) : {};
    const metaRaw = getSharded(data, shards, 'tk_meta');
    if (!metaRaw) return null;
    const meta = JSON.parse(metaRaw);
    const pcrRaw = getSharded(data, shards, 'tk_pcr_history');
    if (pcrRaw) {
      try { meta.pcrHistory = JSON.parse(pcrRaw); } catch (e) {}
    }
    const paperRaw = getSharded(data, shards, 'tk_paper');
    if (paperRaw) {
      try { meta.paper = JSON.parse(paperRaw); } catch (e) {}
    }
    const botsRaw = getSharded(data, shards, 'tk_bots');
    if (botsRaw) {
      try { meta.bots = JSON.parse(botsRaw); } catch (e) {}
    }
    const trades = [], ruleLogs = {};
    const manifest = data.tk_months ? (typeof data.tk_months === 'string' ? JSON.parse(data.tk_months) : data.tk_months) : null;
    const tKeys = manifest && Array.isArray(manifest.trades)
        ? manifest.trades.map(ym => 'tk_trades_' + ym)
        : Array.from(new Set(Object.keys(data).filter(k => k.startsWith('tk_trades_')).map(k => k.replace(/__p\d+$/, ''))));
    const lKeys = manifest && Array.isArray(manifest.logs)
        ? manifest.logs.map(ym => 'tk_logs_' + ym)
        : Array.from(new Set(Object.keys(data).filter(k => k.startsWith('tk_logs_')).map(k => k.replace(/__p\d+$/, ''))));
    tKeys.forEach(k => {
      const raw = getSharded(data, shards, k);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) trades.push.apply(trades, arr);
    });
    lKeys.forEach(k => {
      const raw = getSharded(data, shards, k);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') Object.assign(ruleLogs, obj);
    });
    return ensureStateShape(Object.assign({}, meta, { trades, ruleLogs }));
  }

  function setSyncUI(status, text) {
    const dot = document.getElementById('topSyncDot');
    const lbl = document.getElementById('topSyncLbl');
    if (dot) dot.className = 's-dot ' + status;
    if (lbl) lbl.textContent = text || (status === 'synced' ? 'Synced' : status === 'saving' ? 'Saving…' : status === 'error' ? 'Pending' : 'Local');
  }
  function refreshSyncBadge() {
    if (!isCloudConfigured()) { setSyncUI('local', 'Local'); return; }
    if (!TK_API.token) { setSyncUI('error', 'Sign in'); return; }
    setSyncUI(localStorage.getItem(PEND_KEY) === '1' ? 'error' : 'synced', localStorage.getItem(PEND_KEY) === '1' ? 'Pending' : 'Synced');
  }
  let _pushInFlight = false;
  let _pushAgain = false;
  function scheduleCloudPush() {
    if (!isCloudConfigured() || !TK_API.token || state.isDemo) { refreshSyncBadge(); return; }
    try { localStorage.setItem(PEND_KEY, '1'); } catch (e) {}
    setSyncUI('saving', 'Saving…');
    clearTimeout(_pushTimer);
    _pushTimer = setTimeout(() => pushToCloud(true), 250);
  }
  async function pushToCloud(silent) {
    if (!isCloudConfigured() || !TK_API.token) { if (!silent) openSyncModal(); return false; }
    if (navigator.onLine === false) { setSyncUI('error', 'Offline'); return false; }
    if (_pushInFlight) { _pushAgain = true; return true; }
    _pushInFlight = true;
    setSyncUI('saving', 'Saving…');
    try {
      const entries = serializeChunkedEntries(state);
      const res = await TK_API.setKeys(entries);
      if (res && res.success) {
        if (res.rev != null) try { localStorage.setItem(REV_KEY, String(res.rev)); } catch (e) {}
        try { localStorage.removeItem(PEND_KEY); } catch (e) {}
        setSyncUI('synced', 'Synced');
        if (!silent) toast(`Synced ${Object.keys(entries).length} chunked keys to Google Sheets!`, 'win');
        return true;
      }
      if (res && /unauthorized/i.test(res.error || '')) { TK_API.clearToken(); setSyncUI('error', 'Sign in'); if (!silent) toast('Session expired — please sign in', 'loss'); return false; }
      throw new Error((res && res.error) || 'Sync failed');
    } catch (e) {
      setSyncUI('error', 'Pending');
      if (!silent) toast('Sync paused: ' + (e.message || 'error'), 'loss');
      return false;
    } finally {
      _pushInFlight = false;
      if (_pushAgain) { _pushAgain = false; pushToCloud(true); }
    }
  }
  async function pullFromCloud(silent, forceFull, forceOverwrite) {
    if (!isCloudConfigured() || !TK_API.token) { if (!silent) openSyncModal(); return false; }
    if (_pushInFlight) return false;
    // CRITICAL: Never let a background pull wipe unsaved local edits / newly synced Kotak trades!
    if (!forceOverwrite && localStorage.getItem(PEND_KEY) === '1' && !state.isDemo) {
      return pushToCloud(true);
    }
    const ifRev = (silent && !forceFull) ? (localStorage.getItem(REV_KEY) || '') : '';
    try {
      const res = await TK_API.getAll(ifRev);
      if (res && res.unchanged) { refreshSyncBadge(); if (!silent) toast('Already up to date!', 'win'); return true; }
      if (res && res.success && res.data) {
        if (res.rev != null) try { localStorage.setItem(REV_KEY, String(res.rev)); } catch (e) {}
        const parsed = deserializeChunkedData(res.data);
        if (parsed) {
          state = parsed;
          saveState(state, true);
          try { localStorage.removeItem(PEND_KEY); } catch (e) {}
          document.body.classList.toggle('light', state.theme === 'light');
          nav(ui.view);
          setSyncUI('synced', 'Synced');
          if (!silent) toast('Pulled latest journal from Google Sheets!', 'win');
          return true;
        }
        setSyncUI('synced', 'Synced');
        if (!silent) toast('Cloud sheet empty — click Push Local → Cloud', 'xp');
        return true;
      }
      if (res && /unauthorized/i.test(res.error || '')) { TK_API.clearToken(); setSyncUI('error', 'Sign in'); }
      return false;
    } catch (e) {
      if (!silent) toast('Pull failed: ' + (e.message || 'error'), 'loss');
      setSyncUI('error', 'Pending');
      return false;
    }
  }
  // FIX #9: Automatic sliding session token refresh every 24h
  async function maybeRefreshToken() {
    if (!isCloudConfigured() || !TK_API.token || navigator.onLine === false) return;
    const at = Number(localStorage.getItem(TOKEN_AT_KEY) || '0');
    if (Date.now() - at < 24 * 60 * 60 * 1000) return;
    try {
      const res = await TK_API.refreshToken();
      if (res && res.success && res.token) TK_API.setToken(res.token);
    } catch (e) {}
  }

  async function downloadDriveFile(fileId, fileName) {
    if (!isCloudConfigured() || !TK_API.token) { toast('Sign in to Cloud Sync first', 'loss'); return; }
    toast('Fetching from Google Drive…', 'xp');
    try {
      const res = await TK_API.getFile(fileId);
      if (!res || !res.success || !res.base64) throw new Error((res && res.error) || 'Failed');
      const bin = atob(res.base64), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([arr], { type: res.mimeType || 'application/octet-stream' }));
      a.download = fileName || res.name || 'TradeKeep_file';
      a.click();
      toast('Downloaded from Drive!', 'win');
    } catch (e) { toast('Drive download failed: ' + (e.message || 'error'), 'loss'); }
  }
  async function viewShot(tradeId) {
    const t = state.trades.find(x => x.id === tradeId);
    if (!t) return;
    const img = document.getElementById('imgModalEl');
    if (t.shotData) { img.src = t.shotData; document.getElementById('imgModal').classList.add('show'); return; }
    if (t.shotDriveId && isCloudConfigured() && TK_API.token) {
      toast('Loading chart from Drive…', 'xp');
      try {
        const res = await TK_API.getFile(t.shotDriveId);
        if (res && res.success && res.base64) {
          img.src = `data:${res.mimeType || 'image/jpeg'};base64,${res.base64}`;
          document.getElementById('imgModal').classList.add('show');
        }
      } catch (e) { toast('Could not load screenshot', 'loss'); }
    }
  }

  /* ===================== Analytics & Trader Edge Engines ===================== */
  function filterTradesByRange(list, range) {
    if (!range || range === 'ALL') return list.slice();
    const days = range === '7D' ? 7 : range === '30D' ? 30 : range === '90D' ? 90 : 365;
    const cut = Date.now() - days * 86400000;
    return list.filter(t => new Date(t.date + 'T00:00:00').getTime() >= cut);
  }
  function groupByDay(trades) {
    const map = {};
    trades.forEach(t => {
      if (!map[t.date]) map[t.date] = { date: t.date, pnl: 0, gross: 0, charges: 0, trades: [] };
      map[t.date].pnl = round2(map[t.date].pnl + (Number(t.pnl) || 0));
      map[t.date].charges = round2(map[t.date].charges + (Number(t.charges) || 0));
      map[t.date].gross = round2(map[t.date].gross + (t.grossPnl != null ? Number(t.grossPnl) : (Number(t.pnl) || 0) + (Number(t.charges) || 0)));
      map[t.date].trades.push(t);
    });
    return map;
  }
  function calcStats(trades) {
    const n = trades.length;
    if (!n) return { n: 0, net: 0, gross: 0, charges: 0, flippedRed: 0, wins: 0, losses: 0, wr: 0, pf: 0, avgWin: 0, avgLoss: 0, expectancy: 0, maxDD: 0, bestDay: null, worstDay: null, days: 0, greenDays: 0, avgHoldWin: null, avgHoldLoss: null };
    let net = 0, gross = 0, charges = 0, flippedRed = 0, grossWin = 0, grossLoss = 0, wins = 0, losses = 0;
    let hwSum = 0, hwN = 0, hlSum = 0, hlN = 0;
    trades.forEach(t => {
      const p = Number(t.pnl) || 0;
      const ch = Number(t.charges) || 0;
      const g = t.grossPnl != null ? Number(t.grossPnl) : p + ch;
      net += p; gross += g; charges += ch;
      if (g > 0 && p < 0) flippedRed++;
      const hold = t.holdMins != null ? t.holdMins : calcHoldMins(t.time, t.exitTime);
      if (p > 0) { wins++; grossWin += p; if (hold != null) { hwSum += hold; hwN++; } }
      else if (p < 0) { losses++; grossLoss += Math.abs(p); if (hold != null) { hlSum += hold; hlN++; } }
    });
    const wr = (wins / n) * 100;
    const pf = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 9.99 : 0);
    const avgWin = wins ? grossWin / wins : 0;
    const avgLoss = losses ? grossLoss / losses : 0;
    const expectancy = (wr / 100) * avgWin - (1 - wr / 100) * avgLoss;
    const byDay = Object.values(groupByDay(trades)).sort((a, b) => a.date.localeCompare(b.date));
    let eq = 0, peak = 0, maxDD = 0, bestDay = null, worstDay = null, greenDays = 0;
    byDay.forEach(d => {
      eq += d.pnl; if (eq > peak) peak = eq; if (peak - eq > maxDD) maxDD = peak - eq;
      if (d.pnl > 0) greenDays++;
      if (!bestDay || d.pnl > bestDay.pnl) bestDay = d;
      if (!worstDay || d.pnl < worstDay.pnl) worstDay = d;
    });
    return {
      n, net: round2(net), gross: round2(gross), charges: round2(charges), flippedRed,
      wins, losses, wr, pf, avgWin, avgLoss, expectancy, maxDD, bestDay, worstDay,
      days: byDay.length, greenDays,
      avgHoldWin: hwN ? Math.round(hwSum / hwN) : null,
      avgHoldLoss: hlN ? Math.round(hlSum / hlN) : null
    };
  }
  function calcCePe(trades) {
    const ceS = calcStats(trades.filter(t => t.optType === 'CE'));
    const peS = calcStats(trades.filter(t => t.optType === 'PE'));
    let winner = null;
    if (ceS.n && peS.n) winner = peS.net > ceS.net ? 'PE' : ceS.net > peS.net ? 'CE' : (peS.wr >= ceS.wr ? 'PE' : 'CE');
    else if (peS.n) winner = 'PE'; else if (ceS.n) winner = 'CE';
    return { ce: ceS, pe: peS, winner };
  }
  function calcTimeSlots(trades) {
    return TIME_SLOTS.map(s => {
      const list = trades.filter(t => getTimeSlot(t.time).id === s.id);
      return Object.assign({}, s, calcStats(list));
    });
  }
  function calcCePeMatrix(trades) {
    return TIME_SLOTS.map(s => ({
      label: s.label, desc: s.desc,
      ce: calcStats(trades.filter(t => t.optType === 'CE' && getTimeSlot(t.time).id === s.id)),
      pe: calcStats(trades.filter(t => t.optType === 'PE' && getTimeSlot(t.time).id === s.id))
    }));
  }
  function calcDow(trades) {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return [1, 2, 3, 4, 5].map(i => Object.assign({ dow: i, name: names[i] }, calcStats(trades.filter(t => new Date(t.date + 'T00:00:00').getDay() === i))));
  }
  // NEW: Expiry-Day vs Non-Expiry-Day Edge
  function calcExpiryEdge(trades) {
    const isTradeExp = t => {
      const symExp = t.expiryDate || parseExpiryFromSymbol(t.symbol, t.date);
      if (symExp) return symExp === t.date;
      return isExpiryDay(t.date);
    };
    return {
      expiry: calcStats(trades.filter(isTradeExp)),
      normal: calcStats(trades.filter(t => !isTradeExp(t)))
    };
  }
  // NEW: Revenge-Trade (<=10 min after a loss) & Overtrading Detector
  function detectEmotionalLeaks(trades) {
    const maxT = (state.settings && state.settings.maxTradesPerDay) || 3;
    const byDay = groupByDay(trades);
    const revenge = [], overtradeDays = [];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1], cur = sorted[i];
        const pm = parseTimeMins(prev.exitTime || prev.time), cm = parseTimeMins(cur.time);
        if (prev.pnl < 0 && pm != null && cm != null && cm - pm >= 0 && cm - pm <= 10) revenge.push(cur);
      }
      if (sorted.length > maxT) overtradeDays.push(d);
    });
    return {
      maxT,
      revengeCount: revenge.length,
      revengePnl: round2(revenge.reduce((s, t) => s + t.pnl, 0)),
      overDays: overtradeDays.length,
      overPnl: round2(overtradeDays.reduce((s, d) => s + d.pnl, 0))
    };
  }
  // NEW: Circuit Breaker status for TODAY
  function checkCircuitBreaker() {
    const today = localDay();
    const maxLoss = Math.abs((state.settings && state.settings.dailyMaxLoss) || 3000);
    const maxT = (state.settings && state.settings.maxTradesPerDay) || 3;
    const list = state.trades.filter(t => t.date === today).sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
    const pnl = round2(list.reduce((s, t) => s + t.pnl, 0));
    const lastTwoRed = list.length >= 2 && list[list.length - 1].pnl < 0 && list[list.length - 2].pnl < 0;
    if (pnl <= -maxLoss) return { level: 'stop', title: `DAILY MAX-LOSS HIT (${fmtINR(pnl)})`, body: `You passed your -${fmtINR(maxLoss)} limit. Close your broker terminal and review tomorrow.` };
    if (lastTwoRed) return { level: 'warn', title: '2 Consecutive Red Trades — Take a 15-Min Breather', body: 'Step away before taking another trade to avoid revenge trading.' };
    if (list.length > maxT) return { level: 'warn', title: `Overtrading Alert (${list.length}/${maxT} trades today)`, body: 'Stop adding new positions — protect your mental capital.' };
    return null;
  }

  function isDayAllRules(iso) {
    if (!state.rules.length) return false;
    const log = state.ruleLogs[iso] || {};
    return state.rules.every(r => log[r.id] === true);
  }
  function calcRuleStreak(ruleId) {
    const days = Object.keys(state.ruleLogs || {}).sort();
    let cur = 0, best = 0, run = 0, followed = 0, total = 0;
    days.forEach(d => {
      const v = state.ruleLogs[d][ruleId];
      if (v === undefined) return;
      total++; if (v) { followed++; run++; if (run > best) best = run; } else run = 0;
    });
    for (let i = days.length - 1; i >= 0; i--) {
      const v = state.ruleLogs[days[i]][ruleId];
      if (v === undefined) continue;
      if (v) cur++; else break;
    }
    return { cur, best, pct: total ? Math.round((followed / total) * 100) : 0, followed, total };
  }
  function calcOverallStreak() {
    const days = Object.keys(state.ruleLogs || {}).sort();
    let cur = 0, best = 0, run = 0;
    days.forEach(d => { if (isDayAllRules(d)) { run++; if (run > best) best = run; } else run = 0; });
    for (let i = days.length - 1; i >= 0; i--) { if (isDayAllRules(days[i])) cur++; else break; }
    return { cur, best };
  }
  function calcRuleImpact(trades, ruleId) {
    const byDay = groupByDay(trades);
    let okSum = 0, okCnt = 0, noSum = 0, noCnt = 0;
    Object.keys(byDay).forEach(iso => {
      const log = state.ruleLogs[iso] || {};
      const val = ruleId ? log[ruleId] : isDayAllRules(iso);
      if (val === undefined) return;
      if (val) { okSum += byDay[iso].pnl; okCnt++; } else { noSum += byDay[iso].pnl; noCnt++; }
    });
    return { okCnt, okSum: round2(okSum), okAvg: okCnt ? okSum / okCnt : 0, noCnt, noSum: round2(noSum), noAvg: noCnt ? noSum / noCnt : 0 };
  }

  // FIX #5: Use EACH RULE's actual custom r.xp and r.penalty in calcXP()!
  function calcXP() {
    let xp = state.xpBonus || 0;
    xp += state.trades.length * 15;
    xp += state.trades.filter(t => (t.notes || '').trim().length > 6).length * 10;
    Object.keys(state.ruleLogs || {}).forEach(iso => {
      const log = state.ruleLogs[iso] || {};
      let okAll = state.rules.length > 0;
      state.rules.forEach(r => {
        if (log[r.id] === true) xp += (Number(r.xp) || 20);
        else { okAll = false; if (log[r.id] === false) xp -= (Number(r.penalty) || 30); }
      });
      if (okAll) xp += 50;
    });
    const ov = calcOverallStreak();
    xp += ov.cur * 20;
    xp -= (state.xpPenalty || 0);
    xp = Math.max(0, Math.round(xp));
    let rank = RANKS[0], next = RANKS[1] || null;
    for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) { rank = RANKS[i]; next = RANKS[i + 1] || null; }
    const pct = next ? Math.min(100, Math.max(4, Math.round(((xp - rank.xp) / (next.xp - rank.xp)) * 100))) : 100;
    return { xp, rank, next, pct, streak: ov.cur, bestStreak: ov.best };
  }
  function calcBadges() {
    const s = calcStats(state.trades), cp = calcCePe(state.trades), ov = calcOverallStreak();
    const curYear = new Date().getFullYear(), yt = state.targets.find(t => t.year === curYear);
    const yrPnl = state.trades.filter(t => t.date.startsWith(String(curYear))).reduce((a, b) => a + b.pnl, 0);
    return [
      { ico: 'fa-flag', title: 'First Log', desc: 'Log your first trade', ok: s.n >= 1 },
      { ico: 'fa-fire', title: '5-Day Flame', desc: '5-day all-rules streak', ok: ov.best >= 5 },
      { ico: 'fa-fire-flame-curved', title: 'Iron Discipline', desc: '10-day all-rules streak', ok: ov.best >= 10 },
      { ico: 'fa-clock', title: 'Golden Hour', desc: 'Profitable opening slots', ok: calcTimeSlots(state.trades).slice(0, 2).some(x => x.net > 0) },
      { ico: 'fa-bolt', title: 'CE/PE Edge', desc: '3+ trades on both CE & PE', ok: cp.ce.n >= 3 && cp.pe.n >= 3 },
      { ico: 'fa-file-excel', title: 'Data Analyst', desc: 'Import a trading sheet', ok: state.imports.length > 0 },
      { ico: 'fa-chart-line', title: 'Green Machine', desc: 'Win rate 55%+ (10+ trades)', ok: s.n >= 10 && s.wr >= 55 },
      { ico: 'fa-scale-balanced', title: 'Profit Factor 1.5+', desc: 'Strong risk-reward edge', ok: s.n >= 10 && s.pf >= 1.5 },
      { ico: 'fa-trophy', title: '50 Trades Club', desc: 'Log 50+ trades', ok: s.n >= 50 },
      { ico: 'fa-bullseye', title: 'Halfway Hero', desc: 'Hit 50% of yearly target', ok: yt && yrPnl >= yt.target * 0.5 },
      { ico: 'fa-crown', title: 'Target Crusher', desc: 'Complete a yearly goal', ok: yt && yrPnl >= yt.target },
      { ico: 'fa-gem', title: 'Rule Profit', desc: 'Positive P&L on rule days', ok: calcRuleImpact(state.trades).okSum > 0 }
    ];
  }


  /* ===================== FORENSIC AUTO-ANALYZER (Averaging, Whipsaw Loops, Tilt, Giveback) ===================== */
  function detectAveraging(trades) {
    const seqs = [];
    // Group same-day, same-symbol, same-side entries sorted chronologically
    const groups = {};
    trades.forEach(t => {
      const side = t.side || 'BUY';
      const k = `${t.date}|${String(t.symbol || '').trim().toUpperCase()}|${side}`;
      (groups[k] = groups[k] || []).push(t);
    });
    const usedIds = new Set();

    // First include explicit multi-leg averaging captured during FIFO import
    trades.forEach(t => {
      if (t.avgEntries && t.avgEntries.length >= 2) {
        usedIds.add(t.id);
        const dir = t.side === 'SELL' ? -1 : 1;
        const ents = t.avgEntries;
        const drops = [];
        for (let i = 1; i < ents.length; i++) drops.push(round2((ents[i - 1].price - ents[i].price) * dir));
        const avgDrop = drops.length ? round2(drops.reduce((a, b) => a + b, 0) / drops.length) : 0;
        const first = ents[0];
        const noAvgGross = round2((t.exit - first.price) * first.qty * dir);
        const noAvgNet = round2(noAvgGross - (t.charges || 0) * (first.qty / Math.max(1, t.qty)));
        const slPts = Math.max(10, Math.round(Math.abs(avgDrop) || 15));
        const hardSlNet = round2(-slPts * first.qty - (t.charges || 0) * (first.qty / Math.max(1, t.qty)));
        const lateAvgNet = round2(t.pnl + Math.abs(avgDrop) * Math.max(0, t.qty - first.qty) * 0.5);
        seqs.push({
          date: t.date, symbol: t.symbol, side: t.side || 'BUY', optType: t.optType,
          avgCount: ents.length - 1, entries: ents, drops, avgDropPts: avgDrop,
          exitPrice: t.exit, totalQty: t.qty, actualPnl: t.pnl,
          noAvgPnl: noAvgNet, hardSlPnl: hardSlNet, lateAvgPnl: lateAvgNet,
          savedNoAvg: round2(noAvgNet - t.pnl), savedHardSl: round2(hardSlNet - t.pnl),
          source: 'FIFO exact'
        });
      }
    });

    // Heuristic detector for pre-paired Excel sheets / manual trades on same day + symbol + side
    Object.keys(groups).forEach(k => {
      const list = groups[k].filter(t => !usedIds.has(t.id)).sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      if (list.length < 2) return;
      const side = list[0].side || 'BUY';
      const dir = side === 'SELL' ? -1 : 1;
      let run = [list[0]];
      const flushRun = () => {
        if (run.length < 2) return;
        const drops = [];
        for (let i = 1; i < run.length; i++) {
          drops.push(round2((run[i - 1].entry - run[i].entry) * dir));
        }
        const avgDrop = drops.length ? round2(drops.reduce((a, b) => a + b, 0) / drops.length) : 0;
        const totalQty = run.reduce((s, x) => s + (Number(x.qty) || 0), 0);
        const actualPnl = round2(run.reduce((s, x) => s + (Number(x.pnl) || 0), 0));
        const first = run[0];
        const avgExit = totalQty ? run.reduce((s, x) => s + (Number(x.exit) || 0) * (Number(x.qty) || 0), 0) / totalQty : first.exit;
        const noAvgNet = (first.entry > 0 && avgExit > 0)
            ? round2((avgExit - first.entry) * first.qty * dir - (first.charges || 0))
            : round2(first.pnl);
        const slPts = Math.max(10, Math.round(Math.abs(avgDrop) || 15));
        const hardSlNet = round2(-slPts * first.qty - (first.charges || 0));
        const addQty = Math.max(0, totalQty - first.qty);
        const lateAvgNet = round2(actualPnl + Math.max(0, Math.abs(avgDrop) * addQty * 0.45));
        seqs.push({
          date: first.date, symbol: first.symbol, side, optType: first.optType,
          avgCount: run.length - 1,
          entries: run.map(x => ({ price: x.entry, qty: x.qty, time: x.time, pnl: x.pnl })),
          drops, avgDropPts: avgDrop, exitPrice: round2(avgExit), totalQty, actualPnl,
          noAvgPnl: noAvgNet, hardSlPnl: hardSlNet, lateAvgPnl: lateAvgNet,
          savedNoAvg: round2(noAvgNet - actualPnl), savedHardSl: round2(hardSlNet - actualPnl),
          source: 'Detected'
        });
      };
      for (let i = 1; i < list.length; i++) {
        const prev = run[run.length - 1], cur = list[i];
        const pm = parseTimeMins(prev.time), cm = parseTimeMins(cur.time);
        const closeInTime = (pm == null || cm == null) ? true : (cm - pm <= 120);
        const worsePrice = (prev.entry > 0 && cur.entry > 0) ? ((dir === 1 && cur.entry < prev.entry) || (dir === -1 && cur.entry > prev.entry)) : (cur.decision === 'Averaged Down');
        const taggedAvg = cur.decision === 'Averaged Down';
        if ((closeInTime && worsePrice) || taggedAvg) {
          run.push(cur);
        } else {
          flushRun();
          run = [cur];
        }
      }
      flushRun();
    });

    const totalActual = round2(seqs.reduce((s, x) => s + x.actualPnl, 0));
    const totalNoAvg = round2(seqs.reduce((s, x) => s + x.noAvgPnl, 0));
    const totalHardSl = round2(seqs.reduce((s, x) => s + x.hardSlPnl, 0));
    const avgWins = seqs.filter(x => x.actualPnl > 0).length;
    const avgAddons = seqs.length ? round2(seqs.reduce((s, x) => s + x.avgCount, 0) / seqs.length) : 0;
    const allDrops = seqs.reduce((a, x) => a.concat(x.drops.filter(d => d !== 0)), []);
    const meanDropPts = allDrops.length ? round2(allDrops.reduce((a, b) => a + b, 0) / allDrops.length) : 0;
    return {
      seqs: seqs.sort((a, b) => a.actualPnl - b.actualPnl),
      count: seqs.length,
      winRate: seqs.length ? Math.round((avgWins / seqs.length) * 100) : 0,
      avgAddons,
      meanDropPts,
      totalActual,
      totalNoAvg,
      totalHardSl,
      deltaNoAvg: round2(totalNoAvg - totalActual),
      deltaHardSl: round2(totalHardSl - totalActual)
    };
  }

  function detectWhipsawLoops(trades) {
    const byDay = groupByDay(trades);
    const loops = [];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      let i = 0;
      while (i < sorted.length - 1) {
        const start = sorted[i];
        if (!['CE', 'PE'].includes(start.optType) || start.pnl >= 0) { i++; continue; }
        const idx = detectIndex(start.symbol);
        const chain = [start];
        let j = i + 1;
        while (j < sorted.length) {
          const prev = chain[chain.length - 1], cur = sorted[j];
          const sameIdx = detectIndex(cur.symbol) === idx;
          const flipped = ['CE', 'PE'].includes(cur.optType) && cur.optType !== prev.optType;
          const pm = parseTimeMins(prev.exitTime || prev.time), cm = parseTimeMins(cur.time);
          const quick = (pm != null && cm != null) ? (cm - pm >= 0 && cm - pm <= 30) : true;
          if (sameIdx && flipped && quick && prev.pnl < 0) {
            chain.push(cur);
            j++;
          } else break;
        }
        if (chain.length >= 2) {
          const totalPnl = round2(chain.reduce((s, t) => s + t.pnl, 0));
          const afterFirst = round2(totalPnl - chain[0].pnl);
          loops.push({
            date: d.date, index: idx, legs: chain, count: chain.length,
            totalPnl, afterFirst, savedIfStopped: round2(-afterFirst)
          });
          i = j;
        } else i++;
      }
    });
    const totalPnl = round2(loops.reduce((s, l) => s + l.totalPnl, 0));
    const totalSaved = round2(loops.reduce((s, l) => s + Math.max(0, l.savedIfStopped), 0));
    return { loops: loops.sort((a, b) => a.totalPnl - b.totalPnl), count: loops.length, totalPnl, totalSaved };
  }

  function detectSizeTilt(trades) {
    const byDay = groupByDay(trades);
    const tilted = [], normal = [];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1], cur = sorted[i];
        if (prev.pnl < 0 && prev.qty > 0 && cur.qty >= prev.qty * 1.25) tilted.push(cur);
        else normal.push(cur);
      }
    });
    return { tilted: calcStats(tilted), normal: calcStats(normal) };
  }

  function detectGreenToRed(trades) {
    const byDay = groupByDay(trades);
    const days = [];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      let run = 0, peak = 0;
      sorted.forEach(t => { run = round2(run + t.pnl); if (run > peak) peak = run; });
      if (peak >= 1000 && d.pnl < peak * 0.4) {
        days.push({ date: d.date, peak, close: d.pnl, giveback: round2(peak - d.pnl), turnedRed: d.pnl < 0 });
      }
    });
    return {
      days: days.sort((a, b) => b.giveback - a.giveback),
      count: days.length,
      turnedRed: days.filter(x => x.turnedRed).length,
      totalGiveback: round2(days.reduce((s, x) => s + x.giveback, 0))
    };
  }

  function detectStrikeObsession(trades) {
    const map = {};
    trades.forEach(t => {
      const k = `${t.date}|${String(t.symbol || '').trim().toUpperCase()}`;
      (map[k] = map[k] || []).push(t);
    });
    const list = Object.keys(map).filter(k => map[k].length >= 3).map(k => {
      const [date, symbol] = k.split('|');
      return Object.assign({ date, symbol }, calcStats(map[k]));
    }).sort((a, b) => a.net - b.net);
    return { list, count: list.length, net: round2(list.reduce((s, x) => s + x.net, 0)) };
  }

  function detectFirstTradeAndDecay(trades) {
    const byDay = groupByDay(trades);
    const firstGreen = [], firstRed = [];
    const buckets = [[], [], []]; // After 0 losses, 1 loss, 2+ losses
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      if (!sorted.length) return;
      if (sorted[0].pnl > 0) firstGreen.push(d.pnl);
      else if (sorted[0].pnl < 0) firstRed.push(d.pnl);
      let redStreak = 0;
      sorted.forEach(t => {
        buckets[Math.min(2, redStreak)].push(t);
        if (t.pnl < 0) redStreak++; else redStreak = 0;
      });
    });
    const avg = arr => arr.length ? round2(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
    return {
      firstGreen: { n: firstGreen.length, avg: avg(firstGreen), greenDayPct: firstGreen.length ? Math.round((firstGreen.filter(x => x > 0).length / firstGreen.length) * 100) : 0 },
      firstRed: { n: firstRed.length, avg: avg(firstRed), greenDayPct: firstRed.length ? Math.round((firstRed.filter(x => x > 0).length / firstRed.length) * 100) : 0 },
      decay: [
        Object.assign({ label: 'After 0 Losses' }, calcStats(buckets[0])),
        Object.assign({ label: 'After 1 Loss' }, calcStats(buckets[1])),
        Object.assign({ label: 'After 2+ Losses' }, calcStats(buckets[2]))
      ]
    };
  }


  /* ===================== RE-ENTRY & BEHAVIORAL TREND DETECTORS (v20) ===================== */
  function detectSameSideReentries(trades, windowMins) {
    const winM = Number(windowMins) || 5;
    const byDay = groupByDay(trades);
    const events = [];
    const byId = {};
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const cur = sorted[i];
        // Strictly back-to-back (consecutive) trades, same index, same option type (PE->PE / CE->CE), same side
        if (!['CE', 'PE'].includes(prev.optType) || !['CE', 'PE'].includes(cur.optType)) continue;
        if (prev.optType !== cur.optType) continue;
        const curSide = cur.side || 'BUY';
        if ((prev.side || 'BUY') !== curSide) continue;
        const curIdx = detectIndex(cur.symbol);
        if (detectIndex(prev.symbol) !== curIdx) continue;
        // Require explicit exit time on previous trade & entry time on next trade so we never guess false positives
        const prevEnd = parseTimeMins(prev.exitTime);
        const curStart = parseTimeMins(cur.time);
        if (prevEnd == null || curStart == null) continue;
        const gap = curStart - prevEnd;
        if (gap < 0 || gap > winM) continue;
        const sameSym = String(prev.symbol || '').trim().toUpperCase() === String(cur.symbol || '').trim().toUpperCase();
        let chasePts = null;
        if (sameSym && prev.exit > 0 && cur.entry > 0) {
          // For BUY: re-entering HIGHER than exit = chased worse (+pts worse)
          // For SELL: re-entering LOWER than exit = chased worse (+pts worse)
          chasePts = round2(curSide === 'SELL' ? (prev.exit - cur.entry) : (cur.entry - prev.exit));
        }
        const ev = {
          date: d.date, index: curIdx, optType: cur.optType, side: curSide,
          prev, cur, gapMins: gap, sameSym, chasePts,
          afterWin: prev.pnl > 0, afterLoss: prev.pnl < 0,
          chased: chasePts != null && chasePts > 0.5,
          extraCharges: round2(Number(cur.charges) || 0)
        };
        events.push(ev);
        byId[cur.id] = ev;
      }
    });
    const curTrades = events.map(e => e.cur);
    const afterWinEvs = events.filter(e => e.afterWin);
    const afterLossEvs = events.filter(e => e.afterLoss);
    const rapidEvs = events.filter(e => e.gapMins != null && e.gapMins <= 2);
    const chasedEvs = events.filter(e => e.chased);
    return {
      events: events.sort((a, b) => a.cur.pnl - b.cur.pnl),
      byId,
      count: events.length,
      stats: calcStats(curTrades),
      afterWin: Object.assign({ count: afterWinEvs.length }, calcStats(afterWinEvs.map(e => e.cur))),
      afterLoss: Object.assign({ count: afterLossEvs.length }, calcStats(afterLossEvs.map(e => e.cur))),
      rapid: Object.assign({ count: rapidEvs.length }, calcStats(rapidEvs.map(e => e.cur))),
      chasedCount: chasedEvs.length,
      avgChasePts: chasedEvs.length ? round2(chasedEvs.reduce((s, e) => s + e.chasePts, 0) / chasedEvs.length) : 0,
      extraCharges: round2(events.reduce((s, e) => s + e.extraCharges, 0)),
      sameSymCount: events.filter(e => e.sameSym).length
    };
  }

  function detectCooldownEdge(trades) {
    const byDay = groupByDay(trades);
    const b = { le5: [], m6_15: [], m16_30: [], gt30: [] };
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b2) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b2.time) || 0));
      for (let i = 1; i < sorted.length; i++) {
        const pm = parseTimeMins(sorted[i - 1].exitTime || sorted[i - 1].time);
        const cm = parseTimeMins(sorted[i].time);
        if (pm == null || cm == null) continue;
        const g = cm - pm;
        if (g < 0) continue;
        if (g <= 5) b.le5.push(sorted[i]);
        else if (g <= 15) b.m6_15.push(sorted[i]);
        else if (g <= 30) b.m16_30.push(sorted[i]);
        else b.gt30.push(sorted[i]);
      }
    });
    const rows = [
      Object.assign({ id: 'le5', label: '≤ 5 min' }, calcStats(b.le5)),
      Object.assign({ id: 'm6_15', label: '6–15 min' }, calcStats(b.m6_15)),
      Object.assign({ id: 'm16_30', label: '16–30 min' }, calcStats(b.m16_30)),
      Object.assign({ id: 'gt30', label: '> 30 min' }, calcStats(b.gt30))
    ];
    const withData = rows.filter(r => r.n >= 2);
    const best = withData.length ? withData.slice().sort((a, x) => (x.net / x.n) - (a.net / a.n))[0] : null;
    const worst = withData.length ? withData.slice().sort((a, x) => (a.net / a.n) - (x.net / x.n))[0] : null;
    return { rows, best, worst, total: rows.reduce((s, r) => s + r.n, 0) };
  }

  function detectAfterWinBehavior(trades) {
    const wins = trades.filter(t => t.pnl > 0);
    const avgWin = wins.length ? wins.reduce((s, t) => s + t.pnl, 0) / wins.length : 0;
    const byDay = groupByDay(trades);
    const after1Win = [], after2Win = [], afterBigWin = [], upsized = [];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      let streak = 0;
      for (let i = 0; i < sorted.length; i++) {
        const cur = sorted[i];
        if (i > 0) {
          const prev = sorted[i - 1];
          if (streak >= 1) after1Win.push(cur);
          if (streak >= 2) after2Win.push(cur);
          if (avgWin > 0 && prev.pnl >= avgWin * 1.5) afterBigWin.push(cur);
          if (prev.pnl > 0 && prev.qty > 0 && cur.qty >= prev.qty * 1.25) upsized.push(cur);
        }
        if (cur.pnl > 0) streak++; else streak = 0;
      }
    });
    return {
      after1Win: calcStats(after1Win),
      after2Win: calcStats(after2Win),
      afterBigWin: calcStats(afterBigWin),
      upsized: calcStats(upsized),
      avgWin: round2(avgWin)
    };
  }

  function detectPrevDayHangover(trades) {
    const days = Object.values(groupByDay(trades)).sort((a, b) => a.date.localeCompare(b.date));
    const afterGreen = [], afterRed = [], afterBigLoss = [];
    let greenCnt = 0, redCnt = 0, bigLossCnt = 0;
    for (let i = 1; i < days.length; i++) {
      const prev = days[i - 1], cur = days[i];
      if (prev.pnl > 0) { afterGreen.push(cur); greenCnt += cur.trades.length; }
      else if (prev.pnl < 0) {
        afterRed.push(cur); redCnt += cur.trades.length;
        if (prev.pnl <= -2500) { afterBigLoss.push(cur); bigLossCnt += cur.trades.length; }
      }
    }
    const summarize = (arr, trCnt) => ({
      days: arr.length,
      net: round2(arr.reduce((s, d) => s + d.pnl, 0)),
      avgDay: arr.length ? round2(arr.reduce((s, d) => s + d.pnl, 0) / arr.length) : 0,
      greenPct: arr.length ? Math.round((arr.filter(d => d.pnl > 0).length / arr.length) * 100) : 0,
      avgTrades: arr.length ? round2(trCnt / arr.length) : 0
    });
    return {
      afterGreen: summarize(afterGreen, greenCnt),
      afterRed: summarize(afterRed, redCnt),
      afterBigLoss: summarize(afterBigLoss, bigLossCnt)
    };
  }

  function detectSessionReversal(trades) {
    const cutoff = 11 * 60 + 30; // 11:30 AM split
    const byDay = groupByDay(trades);
    const amGreen = [], amRed = [];
    let givebackDays = 0, comebackDays = 0;
    Object.values(byDay).forEach(d => {
      let am = 0, pm = 0, hasAm = false, hasPm = false;
      d.trades.forEach(t => {
        const m = parseTimeMins(t.time);
        if (m == null) return;
        if (m < cutoff) { am += t.pnl; hasAm = true; }
        else { pm += t.pnl; hasPm = true; }
      });
      if (!hasAm || !hasPm) return;
      if (am > 0) { amGreen.push(round2(pm)); if (pm < 0) givebackDays++; }
      else if (am < 0) { amRed.push(round2(pm)); if (pm > 0) comebackDays++; }
    });
    const avg = arr => arr.length ? round2(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
    return {
      amGreen: { days: amGreen.length, pmNet: round2(amGreen.reduce((a, b) => a + b, 0)), pmAvg: avg(amGreen), givebackDays },
      amRed: { days: amRed.length, pmNet: round2(amRed.reduce((a, b) => a + b, 0)), pmAvg: avg(amRed), comebackDays }
    };
  }

  function detectWeeklyCycle(trades) {
    const byDay = groupByDay(trades);
    const expDay = [], expEve = [], other = [];
    Object.values(byDay).forEach(d => {
      const dt = new Date(d.date + 'T00:00:00');
      const nxt = new Date(dt); nxt.setDate(nxt.getDate() + 1);
      // Skip weekend to find next trading day
      while (nxt.getDay() === 0 || nxt.getDay() === 6) nxt.setDate(nxt.getDate() + 1);
      const nextIso = localDay(nxt);
      if (isExpiryDay(d.date)) expDay.push(d);
      else if (isExpiryDay(nextIso)) expEve.push(d);
      else other.push(d);
    });
    const sum = arr => ({
      days: arr.length,
      net: round2(arr.reduce((s, d) => s + d.pnl, 0)),
      avgDay: arr.length ? round2(arr.reduce((s, d) => s + d.pnl, 0) / arr.length) : 0,
      greenPct: arr.length ? Math.round((arr.filter(d => d.pnl > 0).length / arr.length) * 100) : 0
    });
    return { expEve: sum(expEve), expDay: sum(expDay), other: sum(other) };
  }

  /* ===================== LOSING-PATTERN & LIVE DAY SIGNAL ENGINE (v22) ===================== */
  function detectLossSizeAsymmetry(trades) {
    const lot = Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 75));
    const wins = (trades || []).filter(t => t.pnl > 0 && Number(t.qty) > 0);
    const losses = (trades || []).filter(t => t.pnl < 0 && Number(t.qty) > 0);
    const avgQ = arr => arr.length ? Math.round(arr.reduce((s, t) => s + Number(t.qty), 0) / arr.length) : 0;
    const avgQtyWin = avgQ(wins);
    const avgQtyLoss = avgQ(losses);
    const ratio = (avgQtyWin > 0 && avgQtyLoss > 0) ? round2(avgQtyLoss / avgQtyWin) : 1;
    const b1 = [], b2 = [], b3 = [];
    (trades || []).forEach(t => {
      const lots = (Number(t.qty) || 0) / lot;
      if (lots <= 1.2) b1.push(t);
      else if (lots <= 3.2) b2.push(t);
      else b3.push(t);
    });
    const avgT = (trades || []).filter(t => Number(t.avgEntries) > 1);
    const singleT = (trades || []).filter(t => !(Number(t.avgEntries) > 1));
    return {
      lot,
      avgQtyWin, avgQtyLoss,
      avgLotsWin: round2(avgQtyWin / lot),
      avgLotsLoss: round2(avgQtyLoss / lot),
      ratio,
      danger: avgQtyWin > 0 && avgQtyLoss > 0 && ratio >= 1.15,
      buckets: [
        Object.assign({ label: '≤ 1 Lot' }, calcStats(b1)),
        Object.assign({ label: '2–3 Lots' }, calcStats(b2)),
        Object.assign({ label: '4+ Lots' }, calcStats(b3))
      ],
      avgDownStats: calcStats(avgT),
      singleStats: calcStats(singleT)
    };
  }

  function detectSidewaysChopDays(trades) {
    const byDay = groupByDay(trades);
    const days = [];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      if (sorted.length < 3) return;
      let flips = 0;
      const chain = [];
      let prevOpt = '';
      let redCount = 0;
      const gaps = [];
      for (let i = 0; i < sorted.length; i++) {
        const t = sorted[i];
        if (t.pnl < 0) redCount++;
        if (['CE', 'PE'].includes(t.optType)) {
          chain.push(t.optType);
          if (prevOpt && t.optType !== prevOpt) flips++;
          prevOpt = t.optType;
        }
        if (i > 0) {
          const pm = parseTimeMins(sorted[i - 1].exitTime || sorted[i - 1].time);
          const cm = parseTimeMins(t.time);
          if (pm != null && cm != null && cm >= pm) gaps.push(cm - pm);
        }
      }
      gaps.sort((a, b) => a - b);
      const medGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
      const wr = Math.round(((sorted.length - redCount) / sorted.length) * 100);
      const isChop = (flips >= 2 && (d.pnl < 0 || redCount >= 2)) || (sorted.length >= 4 && d.pnl < 0 && wr <= 35 && (medGap == null || medGap <= 25));
      if (!isChop) return;
      days.push({
        date: d.date,
        trades: sorted.length,
        flips,
        wr,
        redCount,
        medGap,
        pnl: d.pnl,
        charges: round2(sorted.reduce((s, t) => s + (Number(t.charges) || 0), 0)),
        pattern: chain.slice(0, 6).join('→')
      });
    });
    return {
      days: days.sort((a, b) => a.pnl - b.pnl),
      count: days.length,
      totalPnl: round2(days.reduce((s, x) => s + x.pnl, 0)),
      totalCharges: round2(days.reduce((s, x) => s + x.charges, 0))
    };
  }

  function buildLiveDaySignals(isoArg) {
    const iso = isoArg || localDay();
    const isToday = iso === localDay();
    const signals = [];
    const maxLoss = Math.abs((state.settings && state.settings.dailyMaxLoss) || 3000);
    const maxT = (state.settings && state.settings.maxTradesPerDay) || 3;
    const dayTrades = state.trades.filter(t => t.date === iso).sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
    const dayPnl = round2(dayTrades.reduce((s, t) => s + t.pnl, 0));

    const hist = state.trades.filter(t => t.date !== iso);
    const basePool = hist.length >= 5 ? hist : state.trades;
    const sizeAsym = detectLossSizeAsymmetry(basePool);
    const chopAll = detectSidewaysChopDays(dayTrades);
    const wlDay = detectWhipsawLoops(dayTrades);
    const reDay = detectSameSideReentries(dayTrades);
    const avDay = detectAveraging(dayTrades);
    const pmsDay = dayTrades.map(t => ({ t, v: validateTradeAgainstPlan(t) })).filter(x => x.v.status === 'against');

    if (dayPnl <= -maxLoss && dayTrades.length) {
      signals.push({ level: 'stop', ico: 'fa-hand', title: `Daily Max-Loss Hit (${fmtINR(dayPnl)})`, body: `Crossed your -${fmtINR(maxLoss)} limit. Close your broker terminal and review tomorrow.` });
    }
    if (wlDay.count > 0 || chopAll.count > 0) {
      const pat = chopAll.days[0]?.pattern || wlDay.loops[0]?.legs.map(l => l.optType).join('→') || 'CE↔PE';
      signals.push({ level: 'stop', ico: 'fa-rotate', title: `Sideways Chop / Whipsaw Loop (${pat})`, body: `Market is chopping — switching PE↔CE back-and-forth burned ${fmtINR(dayPnl, true)} across ${dayTrades.length} trades. Stop & wait for a clean breakout.` });
    }

    if (avDay.count > 0 && avDay.totalActual < 0) {
      signals.push({ level: 'warn', ico: 'fa-layer-group', title: `Averaging Down on Losing Position (${avDay.count}x)`, body: `Added lots while red (actual ${fmtINR(avDay.totalActual)} vs 1st-entry-only ${fmtINR(avDay.totalNoAvg, true)}). Cut losers instead of adding size.` });
    }
    if (reDay.count > 0) {
      signals.push({ level: 'warn', ico: 'fa-repeat', title: `${reDay.count} Back-to-Back Re-Entr${reDay.count === 1 ? 'y' : 'ies'} (≤5 min)`, body: `Jumped right back into the same option side within 5m${reDay.chasedCount ? ' · chased worse price ' + reDay.chasedCount + 'x' : ''}. Take a 10–15m reset.` });
    }
    if (pmsDay.length > 0) {
      signals.push({ level: 'warn', ico: 'fa-compass', title: `Went Against Morning Plan (${pmsDay.length}x)`, body: pmsDay[0].v.reason + '.' });
    }
    const lastTwoRed = dayTrades.length >= 2 && dayTrades[dayTrades.length - 1].pnl < 0 && dayTrades[dayTrades.length - 2].pnl < 0;
    if (lastTwoRed && dayPnl > -maxLoss) {
      signals.push({ level: 'warn', ico: 'fa-fire', title: '2 Consecutive Red Trades', body: 'Step away for 15 minutes before taking another entry to break tilt.' });
    }
    if (dayTrades.length > maxT) {
      signals.push({ level: 'warn', ico: 'fa-gauge-high', title: `Overtrading Alert (${dayTrades.length}/${maxT} trades)`, body: 'You passed your daily trade cap — protect your mental capital.' });
    }
    const dayRedBig = sizeAsym.avgQtyWin > 0 && dayTrades.some(t => t.pnl < 0 && t.qty >= sizeAsym.avgQtyWin * 1.35);
    if (dayRedBig) {
      signals.push({ level: 'warn', ico: 'fa-scale-unbalanced-flip', title: 'Heavy Lots Held on a Losing Trade', body: `Took a losing trade ≥1.35× your typical winning size (${sizeAsym.avgQtyWin} qty). Cap max lots until green.` });
    }

    if (isToday) {
      const prevDays = Object.values(groupByDay(hist)).sort((a, b) => b.date.localeCompare(a.date));
      const yDay = prevDays[0];
      if (yDay && yDay.pnl < 0) {
        signals.push({ level: 'info', ico: 'fa-calendar-day', title: `Watchout: Yesterday Was Red (${fmtINR(yDay.pnl)})`, body: 'Avoid revenge sizing at the open — start with half size or 1 clean A+ setup.' });
      }
      if (isExpiryDay(iso) && isWeekday(iso)) {
        signals.push({ level: 'info', ico: 'fa-bolt', title: 'Expiry Day Watchout ⚡', body: 'Fast gamma & theta decay today — avoid averaging down or holding chop past 11:30 AM.' });
      }
      if (sizeAsym.danger && !dayRedBig) {
        signals.push({ level: 'info', ico: 'fa-scale-unbalanced', title: `Habit Watch: Your Losers Average ${sizeAsym.ratio}× Bigger Size`, body: `History shows ${sizeAsym.avgLotsLoss} lots on losers vs ${sizeAsym.avgLotsWin} lots on winners. Stick to fixed lot size today.` });
      }
      if (dayTrades.length === 0 && !signals.some(s => s.level === 'stop' || s.level === 'warn')) {
        signals.push({ level: 'ok', ico: 'fa-shield-halved', title: 'Fresh Session — Risk Guard Active', body: `Max loss -${fmtINR(maxLoss)} · Max ${maxT} trades · Wait 10m after any exit before re-entering.` });
      }
    }
    return signals;
  }

  function renderSignalList(signals, compact) {
    if (!signals || !signals.length) return '';
    return `<div class="sig-stack ${compact ? 'compact' : ''}">${signals.map(s => `<div class="sig-item ${s.level}"><i class="fas ${s.ico}"></i><div><b>${esc(s.title)}</b><span>${esc(s.body)}</span></div></div>`).join('')}</div>`;
  }

  /* ===================== INSTITUTIONAL PROP DESK AUDIT (8 Quantitative Edge Detectors) ===================== */
  function calcPropDeskAudit(trades) {
    const s = calcStats(trades);
    if (!trades.length) return null;

    // 1. Right-Tail / Outlier Concentration (Ex-Top-2 & Ex-Top-10% wins)
    const sortedDesc = trades.slice().sort((a, b) => b.pnl - a.pnl);
    const dropTop2 = sortedDesc.slice(2);
    const exTop2Pnl = round2(dropTop2.reduce((a, t) => a + t.pnl, 0));
    const top2Sum = round2(sortedDesc.slice(0, 2).reduce((a, t) => a + t.pnl, 0));
    const dropN10 = Math.max(1, Math.floor(trades.filter(t => t.pnl > 0).length * 0.1));
    const exTop10 = calcStats(sortedDesc.slice(dropN10));
    const lotteryRisk = s.net > 0 && exTop2Pnl < 0;

    // 2. Payoff Asymmetry, Break-Even WR & Half-Kelly Optimal Risk %
    const payoff = s.avgLoss > 0 ? s.avgWin / s.avgLoss : (s.avgWin > 0 ? 3 : 0);
    const breakEvenWR = payoff > 0 ? (1 / (1 + payoff)) * 100 : 50;
    const edgeMargin = s.wr - breakEvenWR;
    const pWin = s.wr / 100;
    const rawKelly = payoff > 0 ? (pWin - ((1 - pWin) / payoff)) * 100 : 0;
    const halfKelly = Math.max(0, Math.min(2.5, round2(rawKelly * 0.5)));

    // 3. Van Tharp System Quality Number (SQN)
    const pnls = trades.map(t => Number(t.pnl) || 0);
    const mean = pnls.reduce((a, b) => a + b, 0) / pnls.length;
    const variance = pnls.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, pnls.length);
    const std = Math.sqrt(variance);
    const sqn = std > 0 ? round2((mean / std) * Math.sqrt(Math.min(pnls.length, 100))) : 0;
    const sqnLabel = sqn >= 5 ? 'Superb' : sqn >= 3 ? 'Excellent' : sqn >= 2 ? 'Good' : sqn >= 1 ? 'Average' : 'Poor / Negative';

    // 4. Capital Turnover & Fee-to-Turnover Churn Ratio
    const turnover = trades.reduce((sum, t) => sum + Math.abs((Number(t.entry) || 0) * (Number(t.qty) || 0)), 0);
    const retPer1kTurn = turnover > 0 ? round2((s.net / turnover) * 1000) : 0;
    const feePer100 = round2((s.charges / trades.length) * 100);
    const byDay = groupByDay(trades);
    const churnDays = Object.values(byDay).filter(d => d.charges >= Math.abs(d.pnl) && d.trades.length >= 3).length;

    // 5. Monte Carlo Bootstrap (1,000 runs over next 60 trades — pure client-side!)
    const runs = 1000, horizon = Math.min(60, Math.max(20, trades.length));
    const drawdowns = [], finals = [];
    let profitableRuns = 0;
    // Seeded-ish lightweight PRNG so metrics stay stable inside a render pass
    let seed = (trades.length * 9301 + Math.abs(Math.round(s.net)) * 49297 + 233280) % 2147483647;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (let r = 0; r < runs; r++) {
      let eq = 0, pk = 0, mdd = 0;
      for (let k = 0; k < horizon; k++) {
        eq += pnls[Math.floor(rnd() * pnls.length)];
        if (eq > pk) pk = eq;
        if (pk - eq > mdd) mdd = pk - eq;
      }
      if (eq > 0) profitableRuns++;
      drawdowns.push(mdd);
      finals.push(eq);
    }
    drawdowns.sort((a, b) => a - b);
    finals.sort((a, b) => a - b);
    const mc = {
      horizon,
      p95DD: Math.round(drawdowns[Math.floor(runs * 0.95)]),
      medianNet: Math.round(finals[Math.floor(runs * 0.5)]),
      winProb: Math.round((profitableRuns / runs) * 100)
    };

    // 6. Option Premium-Bucket Edge (Cheap OTM Lotto vs ATM vs Deep ITM)
    const premDefs = [
      { label: '₹0–40 (Lotto OTM)', test: p => p > 0 && p < 40 },
      { label: '₹40–100 (Mid OTM)', test: p => p >= 40 && p < 100 },
      { label: '₹100–200 (Sweet ATM)', test: p => p >= 100 && p < 200 },
      { label: '₹200+ (Deep ITM)', test: p => p >= 200 }
    ];
    const premBuckets = premDefs.map(b => Object.assign({ label: b.label }, calcStats(trades.filter(t => ['CE', 'PE'].includes(t.optType) && b.test(Number(t.entry) || 0)))));

    // 7. Profit Factor by Trade Sequence # of the Day (Trade #1 vs #2 vs #3 vs #4+)
    const seqBuckets = [[], [], [], []];
    Object.values(byDay).forEach(d => {
      const sorted = d.trades.slice().sort((a, b) => (parseTimeMins(a.time) || 0) - (parseTimeMins(b.time) || 0));
      sorted.forEach((t, i) => seqBuckets[Math.min(3, i)].push(t));
    });
    const seqStats = ['Trade #1', 'Trade #2', 'Trade #3', 'Trade #4+'].map((lbl, i) => Object.assign({ label: lbl }, calcStats(seqBuckets[i])));

    // 8. Cutoff Time Counterfactual ("What if I closed my desk at X:XX?")
    const cutoffs = [
      { label: 'Stop @ 10:30 AM', maxMin: 630 },
      { label: 'Stop @ 11:30 AM', maxMin: 690 },
      { label: 'Stop @ 12:30 PM', maxMin: 750 },
      { label: 'Stop @ 01:30 PM', maxMin: 810 },
      { label: 'Full Day (3:30 PM)', maxMin: 9999 }
    ].map(c => {
      const sub = trades.filter(t => (parseTimeMins(t.time) || 0) < c.maxMin);
      return Object.assign({ label: c.label }, calcStats(sub));
    });
    const bestCutoff = cutoffs.slice().sort((a, b) => b.net - a.net)[0];

    return {
      exTop2Pnl, top2Sum, exTop10, lotteryRisk,
      payoff: round2(payoff), breakEvenWR: Math.round(breakEvenWR), edgeMargin: Math.round(edgeMargin), halfKelly,
      sqn, sqnLabel,
      turnover: Math.round(turnover), retPer1kTurn, feePer100, churnDays,
      mc, premBuckets, seqStats, cutoffs, bestCutoff
    };
  }

  /* ===================== Pre-Market Game Plan Validator ===================== */
  const PM_DIRS = [
    { id: 'BULLISH', label: 'Bullish (CE Buy / PE Sell)', short: 'BULLISH', cls: 'win', ico: 'fa-arrow-trend-up' },
    { id: 'BEARISH', label: 'Bearish (PE Buy / CE Sell)', short: 'BEARISH', cls: 'loss', ico: 'fa-arrow-trend-down' },
    { id: 'RANGE', label: 'Range-bound (Both OK)', short: 'RANGE', cls: 'sky', ico: 'fa-arrows-left-right' },
    { id: 'NO_TRADE', label: 'No Trade (Sit Out)', short: 'NO TRADE', cls: 'amber', ico: 'fa-hand' }
  ];
  function getPmMeta(dirId) {
    return PM_DIRS.find(d => d.id === dirId) || null;
  }
  function inferPlanDirection(plan) {
    if (!plan || typeof plan !== 'object') return '';
    if (plan.direction && getPmMeta(plan.direction)) return plan.direction;
    const txt = ((plan.bias || '') + ' ' + (plan.focus || '')).toLowerCase();
    if (!txt.trim()) return '';
    if (/\b(no\s*trade|sit\s*out|avoid|skip|stay\s*out)\b/.test(txt)) return 'NO_TRADE';
    if (/\b(range|sideways|neutral|chop|both\s*sides|consolidat)\b/.test(txt)) return 'RANGE';
    const bull = /\b(bull|bullish|long|upward|upside|ce\s*only|call\s*only|buy\s*ce|ce\b)\b/.test(txt);
    const bear = /\b(bear|bearish|short|downward|downside|pe\s*only|put\s*only|buy\s*pe|pe\b)\b/.test(txt);
    if (bull && !bear) return 'BULLISH';
    if (bear && !bull) return 'BEARISH';
    return '';
  }
  function getTradeDirection(t) {
    if (!t) return '';
    const opt = String(t.optType || '').toUpperCase();
    const side = String(t.side || 'BUY').toUpperCase();
    if (opt === 'CE') return side === 'SELL' ? 'BEARISH' : 'BULLISH';
    if (opt === 'PE') return side === 'SELL' ? 'BULLISH' : 'BEARISH';
    return side === 'SELL' ? 'BEARISH' : 'BULLISH';
  }
  function validateTradeAgainstPlan(t, planArg) {
    if (!t) return { status: 'noplan', planDir: '', tradeDir: '', setupMatch: null, reason: '' };
    const plan = planArg !== undefined ? planArg : (state.prePlans && state.prePlans[t.date]);
    if (!plan || (!plan.direction && !plan.bias && !plan.levels && !plan.focus)) {
      return { status: 'noplan', planDir: '', tradeDir: '', setupMatch: null, reason: '' };
    }
    const planDir = inferPlanDirection(plan);
    const tradeDir = getTradeDirection(t);
    const focusTxt = String(plan.focus || '').trim().toLowerCase();
    const setupTxt = String(t.setup || '').trim().toLowerCase();
    let setupMatch = null;
    if (focusTxt && setupTxt && setupTxt !== 'discretionary') {
      const fWords = focusTxt.replace(/\b(only|setup|trade|trades|ce|pe|buy|sell)\b/g, '').trim().split(/\s+/).filter(w => w.length >= 3);
      if (fWords.length) setupMatch = fWords.some(w => setupTxt.includes(w)) || focusTxt.includes(setupTxt);
    }
    if (!planDir) {
      return { status: 'noted', planDir: '', tradeDir, setupMatch, reason: 'Plan logged (no clear direction)' };
    }
    if (planDir === 'NO_TRADE') {
      return { status: 'against', planDir, tradeDir, setupMatch: false, reason: 'Morning plan was NO TRADE (sit out day)' };
    }
    if (planDir === 'RANGE') {
      return { status: 'aligned', planDir, tradeDir, setupMatch, reason: 'Within RANGE-bound morning plan' };
    }
    const legDesc = `${t.optType || 'EQ'} ${t.side || 'BUY'}`;
    if (planDir !== tradeDir) {
      return { status: 'against', planDir, tradeDir, setupMatch: false, reason: `Plan was ${planDir}, took ${legDesc} (${tradeDir})` };
    }
    return {
      status: 'aligned', planDir, tradeDir, setupMatch,
      reason: setupMatch === false ? `Direction matched (${planDir}), but setup differed from "${plan.focus}"` : `Aligned with ${planDir} morning plan`
    };
  }
  function calcPrePlanStats(trades) {
    const aligned = [], against = [], noted = [];
    const byDay = {};
    let setupMatchCnt = 0, setupMismatchCnt = 0;
    (trades || []).forEach(t => {
      const plan = state.prePlans && state.prePlans[t.date];
      if (!plan || (!plan.direction && !plan.bias && !plan.levels && !plan.focus)) return;
      const v = validateTradeAgainstPlan(t, plan);
      if (!byDay[t.date]) byDay[t.date] = { date: t.date, plan, dir: inferPlanDirection(plan), aligned: 0, against: 0, pnl: 0, total: 0 };
      byDay[t.date].total++;
      byDay[t.date].pnl = round2(byDay[t.date].pnl + t.pnl);
      if (v.status === 'aligned') { aligned.push(t); byDay[t.date].aligned++; }
      else if (v.status === 'against') { against.push(t); byDay[t.date].against++; }
      else noted.push(t);
      if (v.setupMatch === true) setupMatchCnt++;
      else if (v.setupMatch === false) setupMismatchCnt++;
    });
    const plannedDays = Object.keys(state.prePlans || {}).filter(d => {
      const p = state.prePlans[d];
      return p && (p.direction || p.bias || p.levels || p.focus);
    }).length;
    const alS = calcStats(aligned), agS = calcStats(against);
    const violations = against.slice().map(t => ({ trade: t, check: validateTradeAgainstPlan(t) })).sort((a, b) => a.trade.pnl - b.trade.pnl);
    return {
      plannedDays, aligned, against, noted,
      alignedStats: alS, againstStats: agS,
      setupMatchCnt, setupMismatchCnt,
      byDay, violations,
      adherencePct: (aligned.length + against.length) ? Math.round((aligned.length / (aligned.length + against.length)) * 100) : null
    };
  }
  function getDayPlanStatus(iso) {
    const p = state.prePlans && state.prePlans[iso];
    if (!p || (!p.direction && !p.bias && !p.levels && !p.focus)) return null;
    const dayTrades = state.trades.filter(t => t.date === iso);
    let aligned = 0, against = 0;
    dayTrades.forEach(t => {
      const v = validateTradeAgainstPlan(t, p);
      if (v.status === 'aligned') aligned++;
      else if (v.status === 'against') against++;
    });
    return { plan: p, dir: inferPlanDirection(p), total: dayTrades.length, aligned, against, pnl: round2(dayTrades.reduce((a, b) => a + b.pnl, 0)) };
  }

  function buildInsights(trades) {
    const out = [];
    if (!trades.length) return [{ ico: 'fa-rocket', col: 'accent', title: 'Start logging trades', body: 'Add a trade or import an Excel/CSV sheet to unlock personalized edge insights.' }];
    const s = calcStats(trades);
    const slots = calcTimeSlots(trades).filter(x => x.n > 0);
    if (slots.length) {
      const best = slots.slice().sort((a, b) => b.net - a.net)[0];
      const worst = slots.slice().sort((a, b) => a.net - b.net)[0];
      out.push({ ico: 'fa-clock', col: 'win', title: `Golden Hour: ${best.label} (${best.desc})`, body: `${fmtINR(best.net, true)} net · ${Math.round(best.wr)}% WR across ${best.n} trades.` });
      if (worst.id !== best.id && worst.net < 0) out.push({ ico: 'fa-triangle-exclamation', col: 'loss', title: `Avoid ${worst.label} (${worst.desc})`, body: `Lost ${fmtINR(worst.net)} (${Math.round(worst.wr)}% WR). Skip this chop zone.` });
    }
    const cp = calcCePe(trades);
    if (cp.winner) {
      const w = cp.winner === 'PE' ? cp.pe : cp.ce, l = cp.winner === 'PE' ? cp.ce : cp.pe;
      out.push({ ico: 'fa-bolt', col: 'sky', title: `${cp.winner} Option Buying is stronger`, body: `${cp.winner}: ${fmtINR(w.net, true)} (${Math.round(w.wr)}% WR) vs ${cp.winner === 'PE' ? 'CE' : 'PE'}: ${fmtINR(l.net, true)} (${Math.round(l.wr)}% WR).` });
    }
    if (s.gross > 0 && s.charges > 0) {
      const drag = Math.round((s.charges / s.gross) * 100);
      out.push({ ico: 'fa-receipt', col: drag > 25 ? 'loss' : 'amber', title: `Charges drag: ${drag}% of gross profit`, body: `Paid ${fmtINR(s.charges)} in brokerage/STT/taxes${s.flippedRed ? ` · ${s.flippedRed} trade(s) flipped red after charges` : ''}.` });
    }
    const leak = detectEmotionalLeaks(trades);
    if (leak.revengeCount > 0) out.push({ ico: 'fa-fire', col: 'loss', title: `${leak.revengeCount} possible revenge trade(s)`, body: `Taken ≤10 min after a loss · Net impact: ${fmtINR(leak.revengePnl, true)}.` });
    if (s.avgHoldWin != null && s.avgHoldLoss != null && s.avgHoldLoss > s.avgHoldWin * 1.25) {
      out.push({ ico: 'fa-hourglass-half', col: 'amber', title: 'Holding losers longer than winners', body: `Avg win hold: ${s.avgHoldWin} min vs avg loss hold: ${s.avgHoldLoss} min. Cut losers faster!` });
    }
    const av = detectAveraging(trades);
    if (av.count > 0 && av.totalActual < 0) {
      out.push({ ico: 'fa-layer-group', col: 'loss', title: `Averaging-down leak (${av.count} seq · avg ${av.avgAddons} add-ons)`, body: `Actual ${fmtINR(av.totalActual)} vs 1st-entry-only ${fmtINR(av.totalNoAvg, true)} (avg drop ${av.meanDropPts} pts).` });
    }
    const wl = detectWhipsawLoops(trades);
    if (wl.count > 0 && wl.totalSaved > 0) {
      out.push({ ico: 'fa-rotate', col: 'loss', title: `${wl.count} CE↔PE whipsaw loop(s) detected`, body: `Stopping after 1st red leg would have saved ${fmtINR(wl.totalSaved)}.` });
    }
    const pd = calcPropDeskAudit(trades);
    if (pd && pd.lotteryRisk) {
      out.push({ ico: 'fa-dice', col: 'loss', title: 'Lottery-dependency warning', body: `Top 2 trades made ${fmtINR(pd.top2Sum, true)}; without them net is ${fmtINR(pd.exTop2Pnl, true)}.` });
    } else if (pd && pd.bestCutoff && pd.bestCutoff.net > s.net + 500) {
      out.push({ ico: 'fa-stopwatch', col: 'amber', title: `Prop Desk Tip: ${pd.bestCutoff.label}`, body: `Closing earlier turns net P&L from ${fmtINR(s.net, true)} → ${fmtINR(pd.bestCutoff.net, true)}!` });
    }
    const sa = detectLossSizeAsymmetry(trades);
    if (sa.danger) {
      out.push({
        ico: 'fa-scale-unbalanced-flip', col: 'loss',
        title: `Holding ${sa.ratio}× bigger size on losers`,
        body: `Avg losing trade: ${sa.avgLotsLoss} lots (${sa.avgQtyLoss} qty) vs winning trade: ${sa.avgLotsWin} lots (${sa.avgQtyWin} qty). Cap max lots!`
      });
    }
    const ch = detectSidewaysChopDays(trades);
    if (ch.count > 0) {
      out.push({
        ico: 'fa-wave-square', col: 'loss',
        title: `${ch.count} sideways chop-loop day(s) detected`,
        body: `Burned ${fmtINR(ch.totalPnl)} (+${fmtINR(ch.totalCharges)} fees) flipping PE↔CE / over-trading flat days.`
      });
    }
    const re = detectSameSideReentries(trades);
    if (re.count > 0 && (re.stats.net < 0 || re.chasedCount > 0)) {
      out.push({
        ico: 'fa-repeat', col: re.stats.net < 0 ? 'loss' : 'amber',
        title: `${re.count} back-to-back re-entr${re.count === 1 ? 'y' : 'ies'} (≤5m · PE→PE / CE→CE)`,
        body: `Net ${fmtINR(re.stats.net, true)} · ${re.afterWin.count} after win, ${re.afterLoss.count} after loss${re.chasedCount ? ` · chased worse ${re.chasedCount}x (avg ${re.avgChasePts}p)` : ''}.`
      });
    }
    const cd = detectCooldownEdge(trades);
    if (cd.best && cd.worst && cd.best.id !== cd.worst.id && (cd.worst.net / cd.worst.n) < 0) {
      out.push({
        ico: 'fa-hourglass-start', col: 'amber',
        title: `Best cooldown gap: ${cd.best.label} between trades`,
        body: `${cd.best.label}: ${fmtINR(cd.best.net / cd.best.n, true)}/trade vs ${cd.worst.label}: ${fmtINR(cd.worst.net / cd.worst.n, true)}/trade.`
      });
    }
    const pms = calcPrePlanStats(trades);
    if (pms.against.length > 0) {
      out.push({
        ico: 'fa-compass', col: pms.againstStats.net < 0 ? 'loss' : 'amber',
        title: `Went against morning plan ${pms.against.length}x`,
        body: `Against plan: ${fmtINR(pms.againstStats.net, true)} (${Math.round(pms.againstStats.wr)}% WR) vs aligned: ${pms.aligned.length ? fmtINR(pms.alignedStats.net, true) + ' (' + Math.round(pms.alignedStats.wr) + '% WR)' : '0 trades'}.`
      });
    }
    return out;
  }

  /* ===================== Animations & Undo Toasts ===================== */
  function fireConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.getElementById('confettiCanvas'); if (!c) return;
    const ctx = c.getContext('2d'); c.width = window.innerWidth; c.height = window.innerHeight;
    const cols = ['#10b981', '#f59e0b', '#fbbf24', '#06b6d4', '#fb923c', '#ffffff'];
    const parts = Array.from({ length: 85 }, () => ({
      x: c.width / 2 + (Math.random() - 0.5) * 240, y: c.height * 0.28,
      vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 11 - 4,
      sz: Math.random() * 7 + 4, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.25,
      col: cols[Math.floor(Math.random() * cols.length)], life: 1
    }));
    let frame = 0;
    (function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      let alive = false;
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.34; p.rot += p.vr; p.life -= 0.013;
        if (p.life > 0) {
          alive = true; ctx.save(); ctx.globalAlpha = p.life; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.col; ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.65); ctx.restore();
        }
      });
      if (alive && ++frame < 130) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
    })();
  }
  function toast(msg, kind = 'xp', undoFn) {
    const stack = document.getElementById('toastStack'); if (!stack) return;
    const ico = kind === 'win' ? 'fa-circle-check txt-win' : kind === 'loss' ? 'fa-triangle-exclamation txt-loss' : 'fa-bolt txt-amber';
    const el = document.createElement('div'); el.className = 'toast ' + kind;
    el.innerHTML = `<i class="fas ${ico}"></i><span>${esc(msg)}</span>`;
    if (typeof undoFn === 'function') {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'toast-act'; btn.textContent = 'Undo';
      btn.onclick = () => { el.remove(); undoFn(); };
      el.appendChild(btn);
    }
    stack.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 260); }, undoFn ? 5200 : 3200);
  }
  function shakeShell() { const r = document.getElementById('viewRoot'); if (!r) return; r.classList.remove('shake'); void r.offsetWidth; r.classList.add('shake'); }

  /* ===================== Navigation Shell ===================== */
  function playDeskChime(kind) {
    try {
      if (localStorage.getItem('tk_desk_sound') !== '1') return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = kind === 'bull' ? 660 : kind === 'bear' ? 390 : 520;
      g.gain.setValueAtTime(0.06, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.23);
    } catch (e) {}
  }
  function updateLiveDocTitle() {
    try {
      const u = ui.view === 'movers' ? (ui.movers.index || 'NIFTY') : (ui.market.underlying || 'NIFTY');
      const mp = loadMpCache(u), mv = loadMvCache(u);
      const spot = (ui.view === 'movers' && mv && mv.spot) ? mv.spot : (mp && mp.spot && mp.spot.ltp ? mp.spot : (mv && mv.spot ? mv.spot : null));
      if (!spot || !spot.ltp) { document.title = 'TradeKeep — Options Desk Terminal'; return; }
      const pct = Number(spot.changePct != null ? spot.changePct : spot.pChange || 0);
      const pcr = mp && mp.optionChain ? ` · PCR ${mp.optionChain.pcrOi.toFixed(2)}` : '';
      document.title = `${u} ${Math.round(spot.ltp).toLocaleString('en-IN')} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)${pcr} | TradeKeep`;
    } catch (e) {}
  }
  function jumpToSec(id) {
    try {
      const el = document.getElementById(id);
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {}
  }
  function openHotkeysModal() {
    openModal(`<div class="modal-head"><h2><i class="fas fa-keyboard txt-amber"></i> Desk Keyboard Shortcuts</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="hk-grid">
        <div><kbd>1</kbd><span>Overview</span></div>
        <div><kbd>2</kbd><span>Market Pulse (Options Desk)</span></div>
        <div><kbd>3</kbd><span>Index Movers (Pullers &amp; Draggers)</span></div>
        <div><kbd>4</kbd><span>P&amp;L Calendar</span></div>
        <div><kbd>5</kbd><span>Insights &amp; Edge</span></div>
        <div><kbd>R</kbd><span>Refresh active live feed (Pulse / Movers)</span></div>
        <div><kbd>N</kbd><span>Log New Trade</span></div>
        <div><kbd>P</kbd><span>Paper Trading Desk</span></div>
        <div><kbd>G</kbd><span>Pre-Trade "Should I Buy?" Gate</span></div>
        <div><kbd>C</kbd><span>Position Size &amp; Risk Calculator</span></div>
        <div><kbd>T</kbd><span>Toggle Dark / Light Theme</span></div>
        <div><kbd>?</kbd><span>Show this shortcut sheet</span></div>
      </div>
      <div class="modal-foot"><button type="button" class="btn prim" onclick="TK.closeModal()">Got it</button></div>`);
  }
  function renderRail() {
    const xp = calcXP();
    const mktOpen = isMarketHoursIST();
    const unrev = state.trades.filter(isUnreviewed).length;
    const deskItems = [
      { id: 'home', label: 'Overview', ico: 'fa-house', col: 'accent' },
      { id: 'market', label: 'Market Pulse', ico: 'fa-wave-square', col: 'amber', badge: mktOpen ? 'LIVE' : 'PCR', hot: mktOpen },
      { id: 'movers', label: 'Index Movers', ico: 'fa-scale-balanced', col: 'sky', badge: '50', hot: false },
      { id: 'paper', label: 'Paper Trading', ico: 'fa-flask', col: 'emerald', badge: (function(){var n=(state.paper&&state.paper.open||[]).length;return n?n+' open':'SIM';})(), hot: (state.paper&&state.paper.open||[]).length > 0 }
    ];
    const perfItems = [
      { id: 'calendar', label: 'P&L Calendar', ico: 'fa-calendar-days', col: 'win' },
      { id: 'analytics', label: 'CE/PE & Time Edge', ico: 'fa-chart-line', col: 'sky' },
      { id: 'journal', label: 'Tradebook', ico: 'fa-book-open', col: 'win', badge: String(state.trades.length) },
      { id: 'import', label: 'Import Excel', ico: 'fa-file-excel', col: 'emerald' }
    ];
    const discItems = [
      { id: 'coach', label: 'Mistake Coach', ico: 'fa-brain', col: 'loss', badge: unrev ? unrev + ' new' : '', hot: !!unrev },
      { id: 'rules', label: 'Rules & Streaks', ico: 'fa-shield-halved', col: 'amber', badge: xp.streak ? `🔥 ${xp.streak}d` : '', hot: !!xp.streak },
      { id: 'targets', label: '5-Year Targets', ico: 'fa-bullseye', col: 'pink' },
      { id: 'rewards', label: 'XP & Rewards', ico: 'fa-trophy', col: 'amber', badge: `LV ${xp.rank.lv}` }
    ];
    const btnHtml = i => `<button type="button" class="r-item ${ui.view === i.id ? 'active' : ''}" onclick="nav('${i.id}')"><span class="r-ic ${i.col}"><i class="fas ${i.ico}"></i></span><span>${i.label}</span>${i.badge ? `<span class="r-badge ${i.hot ? 'hot' : ''}">${i.badge}</span>` : ''}</button>`;
    document.getElementById('rail').innerHTML = `
      <button type="button" class="brand" onclick="nav('home')">
        <img src="./assets/tradekeep-logo.svg" alt="TradeKeep">
        <div><b>TradeKeep</b><small><span class="mkt-dot ${mktOpen ? 'live' : ''}"></span>${mktOpen ? 'NSE LIVE' : 'Market Closed'}</small></div>
      </button>
      <div class="r-grp">
        <div class="r-lbl">Live Desk</div>
        ${deskItems.map(btnHtml).join('')}
      </div>
      <div class="r-grp">
        <div class="r-lbl">Performance</div>
        ${perfItems.map(btnHtml).join('')}
      </div>
      <div class="r-grp">
        <div class="r-lbl">Discipline</div>
        ${discItems.map(btnHtml).join('')}
      </div>
      <div class="r-rank" onclick="nav('rewards')">
        <div class="r-rank-top"><b><i class="fas ${xp.rank.ico} txt-amber"></i> ${esc(xp.rank.name)}</b><span>LV ${xp.rank.lv}</span></div>
        <div class="xp-track"><i style="width:${xp.pct}%"></i></div>
        <span>${xp.xp.toLocaleString('en-IN')} XP ${xp.next ? `· ${xp.next.xp - xp.xp} to ${xp.next.name}` : '· Max Rank!'}</span>
      </div>`;
    const lvEl = document.getElementById('topLvlBadge'), fillEl = document.getElementById('topXpFill'), stEl = document.getElementById('topStreakBadge');
    if (lvEl) lvEl.textContent = `LV ${xp.rank.lv}`;
    if (fillEl) fillEl.style.width = xp.pct + '%';
    if (stEl) stEl.innerHTML = `<i class="fas fa-fire"></i> ${xp.streak}d`;
  }
  function syncBnav() {
    document.querySelectorAll('#bnav .bn[data-v]').forEach(b => {
      const v = b.getAttribute('data-v');
      b.classList.toggle('active', v === ui.view || (v === 'more' && ['paper', 'calendar', 'analytics', 'import', 'targets', 'coach', 'rules', 'rewards', 'journal'].includes(ui.view)));
    });
  }
  function destroyCharts() { destroyTvChart(); Object.keys(ui.charts).forEach(k => { try { ui.charts[k].destroy(); } catch (e) {} }); ui.charts = {}; }
  const VALID_VIEWS = ['home', 'market', 'movers', 'paper', 'calendar', 'analytics', 'import', 'targets', 'coach', 'rules', 'rewards', 'journal'];
  function getRouteFromHash() {
    try {
      const h = String(window.location.hash || '').replace(/^#\/?/, '').trim();
      if (h) {
        const parts = h.split('/');
        const v = parts[0].toLowerCase();
        const sub = (parts[1] || '').toUpperCase();
        if (VALID_VIEWS.includes(v)) return { view: v, sub: (sub === 'NIFTY' || sub === 'BANKNIFTY') ? sub : '' };
      }
      const saved = localStorage.getItem('tk_last_view') || '';
      if (VALID_VIEWS.includes(saved)) return { view: saved, sub: '' };
    } catch (e) {}
    return { view: 'home', sub: '' };
  }
  function syncRouteHash(view, sub, replaceOnly) {
    try {
      const target = '#' + view + (sub ? '/' + sub : '');
      localStorage.setItem('tk_last_view', view);
      if (window.location.hash !== target) {
        if (replaceOnly && window.history && window.history.replaceState) window.history.replaceState(null, '', target);
        else if (window.history && window.history.pushState) window.history.pushState(null, '', target);
        else window.location.hash = target;
      }
    } catch (e) {}
  }
  function nav(view, opts) {
    if (!VALID_VIEWS.includes(view)) view = 'home';
    ui.view = view; ui.search = '';
    const sub = (view === 'market') ? (ui.market.underlying || 'NIFTY') : (view === 'movers') ? (ui.movers.index || 'NIFTY') : '';
    if (!opts || !opts.fromHash) syncRouteHash(view, sub, !!(opts && opts.replace));
    const sInp = document.getElementById('globalSearch'); if (sInp && document.activeElement !== sInp) sInp.value = '';
    destroyCharts(); renderRail(); syncBnav();
    const root = document.getElementById('viewRoot');
    if (view === 'home') renderHome(root);
    else if (view === 'market') { if (!ui.market.data) ui.market.data = loadMpCache(ui.market.underlying || 'NIFTY'); renderMarketPulse(root); }
    else if (view === 'movers') { if (!ui.movers.data) ui.movers.data = loadMvCache(ui.movers.index || 'NIFTY'); renderIndexMovers(root); }
    else if (view === 'paper') renderPaperDesk(root);
    else if (view === 'calendar') renderCalendar(root);
    else if (view === 'analytics') renderAnalytics(root);
    else if (view === 'import') renderImport(root);
    else if (view === 'targets') renderTargets(root);
    else if (view === 'rules') renderRules(root);
    else if (view === 'rewards') renderRewards(root);
    else if (view === 'coach') renderCoach(root);
    else if (view === 'journal') renderJournal(root);
    window.scrollTo(0, 0);
  }

  /* ===================== 1. HOME / COMMAND CENTER ===================== */
  function renderHome(root) {
    const filtered = filterTradesByRange(state.trades, ui.range);
    const s = calcStats(filtered);
    const today = localDay(), todayTrades = state.trades.filter(t => t.date === today);
    const todayPnl = round2(todayTrades.reduce((a, b) => a + b.pnl, 0));
    const xp = calcXP();
    const curYear = new Date().getFullYear(), curTarget = state.targets.find(t => t.year === curYear) || state.targets[0];
    const yrPnl = curTarget ? round2(state.trades.filter(t => t.date.startsWith(String(curTarget.year))).reduce((a, b) => a + b.pnl, 0)) : 0;
    const td = curTarget ? yearTradingDays(curTarget.year, curTarget.holidays) : { remaining: 1, total: 245, holidays: 15, upcomingHolidays: 0, exact: false };
    const needPerDay = curTarget && td.remaining > 0 ? Math.max(0, Math.round((curTarget.target - yrPnl) / td.remaining)) : 0;
    const daySignals = buildLiveDaySignals(today);
    const plan = state.prePlans[today] || {};
    const insights = buildInsights(filtered);
    const recent = state.trades.slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 6);

    root.innerHTML = `
      <div class="ph">
        <div>
          <h1>Trading Command Center</h1>
          <p>${state.isDemo ? 'Preloaded demo option trades — import your Excel/CSV or clear to start fresh.' : 'Live P&L, charges drag, circuit breaker, Golden Hour & CE/PE edge.'}</p>
        </div>
        <div class="ph-actions">
          <div class="chips">${['7D', '30D', '90D', '1Y', 'ALL'].map(r => `<button type="button" class="chip ${ui.range === r ? 'active' : ''}" onclick="TK.setRange('${r}')">${r}</button>`).join('')}</div>
          <button type="button" class="btn" onclick="TK.openPreMarketModal()"><i class="fas fa-compass txt-amber"></i> Game Plan</button>
          <button type="button" class="btn" onclick="TK.openKotakModal()"><i class="fas fa-plug-circle-bolt ${ui.kotak.connected ? 'txt-win' : 'txt-amber'}"></i> ${ui.kotak.connected ? 'Kotak Live' : 'Kotak Neo'}</button>
          <button type="button" class="btn" onclick="TK.nav('import')"><i class="fas fa-file-excel txt-win"></i> Import Sheet</button>
        </div>
      </div>

      ${state.isDemo ? `<div class="breaker warn" style="justify-content:space-between;flex-wrap:wrap"><div style="display:flex;align-items:center;gap:12px"><i class="fas fa-flask txt-amber"></i><div><b>Viewing Demo Data</b><span>These sample trades are only for previewing charts. Click Start Clean to wipe them (and sync cleanly to Google Sheets).</span></div></div><button type="button" class="btn prim sm" onclick="TK.clearAllData()"><i class="fas fa-broom"></i> Start Clean</button></div>` : ''}

      ${renderLivePositionsCard(today, todayPnl)}
      ${daySignals.length ? `<div class="sig-wrap"><div class="sig-head"><i class="fas fa-tower-broadcast"></i> Today’s Signals &amp; Risk Alerts <span class="tag">${daySignals.filter(x => x.level === 'stop' || x.level === 'warn').length ? daySignals.filter(x => x.level === 'stop' || x.level === 'warn').length + ' active' : 'Guard active'}</span></div>${renderSignalList(daySignals)}</div>` : ''}

      <section class="hero-banner ${todayPnl > 0 ? 'is-win' : todayPnl < 0 ? 'is-loss' : 'is-flat'}">
        <div>
          <div class="hero-pnl-lbl"><i class="fas fa-circle" style="font-size:.5rem;color:var(${todayPnl > 0 ? '--win' : todayPnl < 0 ? '--loss' : '--accent'})"></i> Today’s Net P&amp;L · ${fmtDate(today)}</div>
          <div class="hero-pnl tabular ${todayPnl > 0 ? 'txt-win' : todayPnl < 0 ? 'txt-loss' : ''}">${fmtINR(todayPnl, true)}</div>
          <div class="hero-sub">
            <span class="tag ${xp.streak ? 'amber' : ''}"><i class="fas fa-fire"></i> ${xp.streak}-day streak</span>
            <span class="tag accent"><i class="fas ${xp.rank.ico}"></i> LV ${xp.rank.lv} · ${esc(xp.rank.name)}</span>
            ${plan.bias ? `<span class="tag sky"><i class="fas fa-compass"></i> ${esc(plan.bias)}</span>` : ''}
          </div>
        </div>
        <div class="hero-pace">
          <div class="hero-pace-row"><span class="txt-dim">${curTarget ? curTarget.year + ' Target Pace' : 'Target Pace'}</span><button type="button" class="sec-link" onclick="TK.nav('targets')">Edit plan</button></div>
          <div class="hero-pace-row"><span>Required / trading day</span><b class="txt-amber tabular">${fmtINR(needPerDay)}</b></div>
          <div class="yr-prog"><i style="width:${curTarget ? Math.max(0, Math.min(100, Math.round((yrPnl / Math.max(1, curTarget.target)) * 100))) : 0}%"></i></div>
          <div class="hero-pace-row"><span class="${yrPnl < 0 ? 'txt-loss' : 'txt-dim'}">${fmtShortINR(yrPnl)} of ${curTarget ? fmtShortINR(curTarget.target) : '—'}</span><span class="txt-dim" title="Excludes weekends &amp; ${td.exact ? td.upcomingHolidays + ' upcoming NSE holidays' : 'est. holidays'}">${td.remaining} trading days left${td.exact && td.upcomingHolidays ? ' · ' + td.upcomingHolidays + ' hol off' : ''}</span></div>
        </div>
      </section>

      ${(function () {
      const dp = getDayPlanStatus(today);
      const totalPlans = Object.keys(state.prePlans || {}).filter(d => { const p = state.prePlans[d]; return p && (p.direction || p.bias || p.levels || p.focus); }).length;
      if (!dp) {
        return `<div class="pm-card empty-pm">
            <div style="display:flex;align-items:center;gap:12px;min-width:0">
              <span class="ico sm amber"><i class="fas fa-compass"></i></span>
              <div style="min-width:0"><b style="font-size:.86rem">Today’s Pre-Market Game Plan not set</b><div class="txt-dim" style="font-size:.73rem">Lock your bias, S/R levels &amp; A+ setup before trading — TradeKeep validates every trade against it.</div></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;flex-shrink:0">
              ${totalPlans ? `<button type="button" class="btn sm" onclick="TK.openPrePlanHistory()"><i class="fas fa-clock-rotate-left"></i> History (${totalPlans})</button>` : ''}
              <button type="button" class="btn sm prim" onclick="TK.openPreMarketModal('${today}')"><i class="fas fa-plus"></i> Set Game Plan</button>
            </div>
          </div>`;
      }
      const meta = getPmMeta(dp.dir);
      const complianceTag = dp.against > 0
          ? `<span class="tag loss"><i class="fas fa-triangle-exclamation"></i> ${dp.against} vs plan</span>`
          : (dp.aligned > 0 ? `<span class="tag win"><i class="fas fa-circle-check"></i> ${dp.aligned}/${dp.total} aligned</span>` : `<span class="tag">0 trades yet</span>`);
      return `<div class="pm-card ${dp.against > 0 ? 'is-bad' : (meta ? 'dir-' + meta.id.toLowerCase() : '')}">
          <div class="pm-head">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="ico sm ${meta ? meta.cls : 'accent'}"><i class="fas ${meta ? meta.ico : 'fa-compass'}"></i></span>
              <b style="font-size:.88rem">Today’s Game Plan</b>
              ${meta ? `<span class="tag ${meta.cls}">${esc(meta.short)}</span>` : ''}
              ${complianceTag}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn sm" onclick="TK.openPrePlanHistory()"><i class="fas fa-clock-rotate-left"></i> History (${totalPlans})</button>
              <button type="button" class="btn sm" onclick="TK.openPreMarketModal('${today}')"><i class="fas fa-pen"></i> Edit</button>
            </div>
          </div>
          <div class="pm-grid">
            <div><span>Market Bias</span><b>${esc(dp.plan.bias || '—')}</b></div>
            <div><span>Key Levels (S / R)</span><b>${esc(dp.plan.levels || '—')}</b></div>
            <div><span>A+ Focus Setup</span><b>${esc(dp.plan.focus || '—')}</b></div>
            <div><span>Plan Limits</span><b>${dp.plan.maxTrades ? dp.plan.maxTrades + ' trades' : state.settings.maxTradesPerDay + ' trades'} · ${fmtShortINR(dp.plan.maxLoss || state.settings.dailyMaxLoss)}</b></div>
          </div>
        </div>`;
    })()}

      <div class="kpi-grid">
        <div class="kpi"><span class="ico ${s.net >= 0 ? 'win' : 'loss'}"><i class="fas fa-wallet"></i></span><div><div class="kpi-val tabular ${s.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(s.net)}</div><div class="kpi-lbl">Net P&amp;L (${ui.range})</div></div></div>
        <div class="kpi"><span class="ico sky"><i class="fas fa-crosshairs"></i></span><div><div class="kpi-val tabular">${Math.round(s.wr)}%</div><div class="kpi-lbl">Win Rate (${s.wins}W / ${s.losses}L)</div></div></div>
        <div class="kpi"><span class="ico amber"><i class="fas fa-receipt"></i></span><div><div class="kpi-val tabular">${fmtShortINR(s.charges)}</div><div class="kpi-lbl">Charges (${s.gross > 0 ? Math.round((s.charges / s.gross) * 100) + '% drag' : 'STT/Brok.'})</div></div></div>
        <div class="kpi"><span class="ico loss"><i class="fas fa-arrow-trend-down"></i></span><div><div class="kpi-val tabular">${fmtShortINR(s.maxDD)}</div><div class="kpi-lbl">Max Drawdown · PF ${s.pf.toFixed(2)}</div></div></div>
      </div>

      <div class="split-2">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Equity Curve vs Target Pace <span class="sub">${s.days} days</span></h2><button type="button" class="sec-link" onclick="TK.nav('analytics')">Deep Analytics →</button></div>
          <div class="chart-box"><canvas id="equityChart"></canvas></div>
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Auto-Insights</h2></div>
          <div class="ins-list">${insights.map(i => `<div class="ins-item"><span class="ico sm ${i.col}"><i class="fas ${i.ico}"></i></span><div><b>${esc(i.title)}</b><span>${esc(i.body)}</span></div></div>`).join('')}</div>
        </div>
      </div>

      <div class="sec-h"><h2>Recent Trades</h2><button type="button" class="sec-link" onclick="TK.nav('journal')">View all (${state.trades.length}) →</button></div>
      <div class="card" style="padding:10px 14px">
        ${recent.length ? `<div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Date &amp; Time</th><th>Symbol</th><th>Side / Type</th><th>Grade</th><th>Hold</th><th style="text-align:right">Net P&amp;L</th></tr></thead>
          <tbody>${recent.map(t => {
      const hm = t.holdMins != null ? t.holdMins : calcHoldMins(t.time, t.exitTime);
      return `<tr style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')">
              <td class="tabular">${fmtDate(t.date)} <span class="txt-dim">${esc(t.time || '')}</span></td>
              <td><b>${esc(t.symbol)}</b> ${(t.shotData || t.shotDriveId) ? '<i class="fas fa-image txt-amber" style="margin-left:4px" title="Has screenshot"></i>' : ''}</td>
              <td><span class="tag ${t.optType === 'PE' ? 'pink' : t.optType === 'CE' ? 'sky' : ''}">${esc(t.side || 'BUY')} ${esc(t.optType)}</span></td>
              <td><span class="tag ${t.grade === 'A+' ? 'win' : t.grade === 'Impulse' ? 'loss' : ''}">${esc(t.grade || '—')}</span></td>
              <td class="tabular txt-dim">${hm != null ? hm + 'm' : '—'}</td>
              <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
            </tr>`;
    }).join('')}</tbody></table></div>` : `<div class="empty"><i class="fas fa-chart-simple"></i><h3>No trades yet</h3><p>Log a trade or import an Excel/CSV sheet.</p></div>`}
      </div>`;
    drawEquityChart(filtered, curTarget);
  }

  function drawEquityChart(trades, curTarget) {
    const el = document.getElementById('equityChart'); if (!el || typeof Chart === 'undefined') return;
    const days = Object.values(groupByDay(trades)).sort((a, b) => a.date.localeCompare(b.date));
    let sum = 0;
    const labels = days.map(d => d.date.slice(5));
    const vals = days.map(d => { sum += d.pnl; return round2(sum); });
    const isLight = document.body.classList.contains('light');
    const col = (vals[vals.length - 1] || 0) >= 0 ? '#10b981' : '#ef4444';
    const ctx = el.getContext('2d'), grad = ctx.createLinearGradient(0, 0, 0, 240);
    grad.addColorStop(0, col + '44'); grad.addColorStop(1, col + '00');
    const datasets = [{ label: 'Actual Equity', data: vals, borderColor: col, backgroundColor: grad, fill: true, tension: 0.3, borderWidth: 2.5, pointRadius: vals.length > 30 ? 0 : 3 }];
    // NEW: Linear Mon–Fri target pace overlay line!
    if (curTarget && days.length >= 2) {
      const dailyPace = curTarget.target / yearTradingDays(curTarget.year, curTarget.holidays).total;
      datasets.push({
        label: 'Target Pace', data: days.map((_, i) => Math.round(dailyPace * (i + 1))),
        borderColor: '#f59e0b', borderDash: [6, 5], borderWidth: 1.8, pointRadius: 0, fill: false, tension: 0
      });
    }
    ui.charts.eq = new Chart(ctx, {
      type: 'line', data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: datasets.length > 1, labels: { color: isLight ? '#4b5550' : '#9aa5a0', boxWidth: 12 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtINR(c.parsed.y, true)}` } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: isLight ? '#64748b' : '#7b879e', maxTicksLimit: 8 } },
          y: { grid: { color: isLight ? 'rgba(24,24,20,.06)' : 'rgba(255,255,255,.06)' }, ticks: { color: isLight ? '#64748b' : '#7b879e', callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  /* ===================== MARKET PULSE: NIFTY 15-MIN PCR & OPTION-BUYER LAB ===================== */
  function fmtOI(n) {
    const v = Number(n) || 0, a = Math.abs(v);
    if (a >= 1e7) return (v / 1e7).toFixed(2) + ' Cr';
    if (a >= 1e5) return (v / 1e5).toFixed(2) + ' L';
    if (a >= 1e3) return (v / 1e3).toFixed(1) + ' K';
    return String(Math.round(v));
  }
  function mergePcrHistory(a, b) {
    const map = {};
    (Array.isArray(a) ? a : []).forEach(h => { if (h && h.slot) map[h.slot] = h; });
    (Array.isArray(b) ? b : []).forEach(h => { if (h && h.slot) map[h.slot] = h; });
    return Object.keys(map).sort().map(k => map[k]).slice(-32);
  }
  function getIstSlotNow() {
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const mins = ist.getHours() * 60 + ist.getMinutes();
    const b = Math.floor(mins / 15) * 15;
    const nxt = b + 15;
    return {
      iso: localDay(ist),
      slot: `${String(Math.floor(b / 60)).padStart(2, '0')}:${String(b % 60).padStart(2, '0')}`,
      nextSlot: `${String(Math.floor(nxt / 60) % 24).padStart(2, '0')}:${String(nxt % 60).padStart(2, '0')}`,
      secIntoSlot: (mins - b) * 60 + ist.getSeconds()
    };
  }
  function classifyPcrMove(cur, prev) {
    if (!prev) return { label: 'Opening', cls: '' };
    const dp = round2(cur.pcrOi - prev.pcrOi);
    const ds = round2((cur.spot || 0) - (prev.spot || 0));
    if (ds > 15 && dp < -0.04) return { label: 'Bearish Trap!', cls: 'loss' };
    if (ds < -15 && dp > 0.04) return { label: 'Support Bounce', cls: 'win' };
    if (dp >= 0.05) return { label: 'Put Writing ↑', cls: 'win' };
    if (dp <= -0.05) return { label: 'Call Writing ↓', cls: 'loss' };
    return { label: 'Sideways / Flat', cls: 'amber' };
  }
  /* ===================== SMART OPTION-BUYER BRAIN (CONTEXTUAL MARKET + PERSONAL HISTORY) ===================== */
  function buildSmartMarketBrief(mp, hist) {
    const oc = mp && mp.optionChain, spot = (mp && mp.spot) || {}, tech = mp && mp.technicals, piv = mp && mp.pivots;
    if (!mp || !oc) return null;
    const cf = buildOptionsConfluence(mp, hist);
    const notes = [];
    const avoids = [];
    const triggers = [];
    const today = localDay();
    const prev = hist && hist.length >= 2 ? hist[hist.length - 2] : null;
    const first = hist && hist.length >= 2 ? hist[0] : null;
    const d15 = prev ? round2(oc.pcrOi - prev.pcrOi) : null;
    const dSpot15 = (prev && prev.spot) ? round2((spot.ltp || 0) - prev.spot) : null;
    const dOpen = first ? round2(oc.pcrOi - first.pcrOi) : null;
    const nearRes = oc.maxCeStrike && spot.ltp ? Math.round(oc.maxCeStrike - spot.ltp) : null;
    const nearSup = oc.maxPeStrike && spot.ltp ? Math.round(spot.ltp - oc.maxPeStrike) : null;
    const dayRange = (spot.high > spot.low) ? round2(spot.high - spot.low) : 0;
    const rangePos = dayRange > 0 ? Math.round(((spot.ltp - spot.low) / dayRange) * 100) : 50;
    const expStraddle = oc.atmStraddle ? Math.round(oc.atmStraddle) : 0;

    // 1. Live Option Structure & Trap Reading (NOT just raw PCR!)
    const mvCache = loadMvCache(mp.underlying || 'NIFTY');
    const vf = mvCache && mvCache.volumeFlow && mvCache.volumeFlow.available ? mvCache.volumeFlow : null;
    const fut = oc.metaFuture || null;
    let headline = '';
    let tone = 'amber';
    if (d15 != null && dSpot15 != null && dSpot15 > 15 && d15 < -0.04) {
      tone = 'loss';
      headline = 'Trap Warning: Price Rising While Call Writers Are Dominating';
      notes.push(`Spot climbed +${dSpot15} pts since ${prev.slot}, but PCR fell ${d15.toFixed(2)} — smart money is writing Calls into strength instead of supporting the move.`);
      avoids.push('Do not chase breakout CEs blindly at highs. Wait for PCR to flatten/rise first.');
    } else if (d15 != null && dSpot15 != null && dSpot15 < -15 && d15 > 0.04) {
      tone = 'win';
      headline = 'Absorption / Bounce Signal: Put Writers Stepping In On Dips';
      notes.push(`Spot slipped ${dSpot15} pts since ${prev.slot}, yet PCR jumped +${d15.toFixed(2)} — Put writers are absorbing the dip.`);
      avoids.push('Avoid panic-buying PEs right into support unless PCR breaks lower.');
    } else if (cf.bias === 'CE') {
      tone = 'win';
      headline = `Bullish Alignment (${cf.bull} vs ${cf.bear}) — Look for CE Pullbacks`;
      notes.push(`Price structure and option flow lean upward (PCR ${oc.pcrOi.toFixed(2)}${dOpen != null ? `, ${dOpen >= 0 ? '+' : ''}${dOpen.toFixed(2)} vs open` : ''}).`);
      avoids.push('Avoid chasing green candles far from support/VWAP — enter on controlled dips.');
    } else if (cf.bias === 'PE') {
      tone = 'loss';
      headline = `Bearish Alignment (${cf.bear} vs ${cf.bull}) — Look for PE Pullbacks`;
      notes.push(`Call writers & downward momentum dominate (PCR ${oc.pcrOi.toFixed(2)}${dOpen != null ? `, ${dOpen >= 0 ? '+' : ''}${dOpen.toFixed(2)} vs open` : ''}).`);
      avoids.push('Avoid bottom-picking CEs just because premiums look "cheap".');
    } else {
      tone = 'amber';
      headline = 'Theta-Burn Chop Zone — Patience Beats Activity Here';
      notes.push(`Signals are conflicted (Bull ${cf.bull} : Bear ${cf.bear}, PCR ${oc.pcrOi.toFixed(2)}). Option buyers lose fastest in range-bound pinning.`);
      avoids.push('Skip rapid PE↔CE flipping. Sitting out preserves capital for clean trend legs.');
    }

    // 2. Wall Proximity & Max Pain Gravity
    if (nearRes != null && nearRes >= -10 && nearRes <= 45) {
      triggers.push(`<b>Resistance Wall (${oc.maxCeStrike}):</b> Only ${Math.max(0, nearRes)} pts above Spot. Watch for rejection (PE) or strong short-covering squeeze if NIFTY holds above ${oc.maxCeStrike} with falling CE OI.`);
    } else if (nearSup != null && nearSup >= -10 && nearSup <= 45) {
      triggers.push(`<b>Support Floor (${oc.maxPeStrike}):</b> Only ${Math.max(0, nearSup)} pts below Spot. Watch for bounce (CE) or sharp long-unwinding drop if ${oc.maxPeStrike} cracks.`);
    } else {
      triggers.push(`<b>Key Breakout Zones:</b> Bullish momentum expands above <b>${oc.maxCeStrike || (piv && piv.r1) || '—'}</b> · Bearish expands below <b>${oc.maxPeStrike || (piv && piv.s1) || '—'}</b>.`);
    }
    if (oc.maxPain && spot.ltp) {
      const mpDiff = Math.round(spot.ltp - oc.maxPain);
      if (Math.abs(mpDiff) <= 45) {
        notes.push(`Spot is hugging <b>Max Pain (${oc.maxPain})</b> (${mpDiff >= 0 ? '+' : ''}${mpDiff} pts) — writers typically defend this pin zone, creating choppy fakeouts.`);
      } else {
        notes.push(`Spot is ${Math.abs(mpDiff)} pts ${mpDiff > 0 ? 'above' : 'below'} Max Pain (${oc.maxPain}). On expiry/afternoon sessions, pull-back risk toward ${oc.maxPain} rises if momentum stalls.`);
      }
    }
    if (expStraddle > 0 && dayRange > 0) {
      const used = Math.round((dayRange / expStraddle) * 100);
      if (used >= 80) {
        notes.push(`<b>Move Mostly Spent:</b> Today's range (${Math.round(dayRange)}p) already used <b>${used}%</b> of the ATM straddle (±${expStraddle}p). Late breakouts often reverse or lose IV.`);
      } else {
        notes.push(`<b>Range Room Left:</b> Day range (${Math.round(dayRange)}p) is ${used}% of the ATM straddle (±${expStraddle}p) — room exists if direction confirms.`);
      }
    }
    if (rangePos >= 88) notes.push(`Spot is near <b>day highs (${rangePos}%)</b> — tight risk management matters if buying CEs here.`);
    else if (rangePos <= 12) notes.push(`Spot is near <b>day lows (${rangePos}%)</b> — avoid chasing extended red candles.`);

    // 2b. Equity Volume Pressure & Futures Buildup
    if (vf) {
      if (vf.signal === 'DISTRIBUTION') {
        avoids.push(`<b>Selling Volume Trap (${mp.underlying}):</b> Equity turnover shows <b>${vf.sellPressurePct}% sell pressure</b> even though the index is up${vf.delta ? ` (fresh ${vf.delta.mins}m Δ: ${100 - vf.delta.buyPct}% sell)` : ''}. Avoid chasing CE breakouts!`);
      } else if (vf.signal === 'ABSORPTION') {
        notes.push(`<b>Dip Absorption Detected:</b> Despite red index price, weighted equity turnover shows <b>${vf.buyPressurePct}% buy pressure</b>${vf.delta ? ` (fresh ${vf.delta.mins}m Δ: ${vf.delta.buyPct}% buy)` : ''}.`);
        avoids.push('Avoid panic-buying PEs while heavyweights are absorbing selling near highs.');
      } else if (vf.signal === 'BUY_SIGNAL') {
        notes.push(`<b>Index Buying Volume:</b> <b>${vf.buyPressurePct}%</b> weighted buy turnover (₹${vf.buyTurnoverCr.toFixed(0)} Cr buy vs ₹${vf.sellTurnoverCr.toFixed(0)} Cr sell) supports CE momentum.`);
      } else if (vf.signal === 'SELL_SIGNAL') {
        notes.push(`<b>Index Selling Volume:</b> <b>${vf.sellPressurePct}%</b> weighted sell turnover (₹${vf.sellTurnoverCr.toFixed(0)} Cr sell vs ₹${vf.buyTurnoverCr.toFixed(0)} Cr buy) supports PE momentum.`);
      }
    }
    if (fut && fut.buildup && fut.buildup !== 'NEUTRAL') {
      notes.push(`<b>Futures Flow (${fut.buildup}):</b> Fut ₹${fut.ltp.toLocaleString('en-IN')} (${fut.change >= 0 ? '+' : ''}${fut.change}), OI Δ ${fmtOI(fut.oiChg)}.`);
    }
    if (oc.maxCeVolStrike || oc.maxPeVolStrike) {
      notes.push(`<b>Hot Option Volume Strikes:</b> CE ${oc.maxCeVolStrike || '—'} (${fmtOI(oc.maxCeVol || 0)}${oc.maxCeVolOiRatio ? `, ${oc.maxCeVolOiRatio}× OI` : ''}) · PE ${oc.maxPeVolStrike || '—'} (${fmtOI(oc.maxPeVol || 0)}${oc.maxPeVolOiRatio ? `, ${oc.maxPeVolOiRatio}× OI` : ''}).`);
    }

    // 3. Time-of-Day & Expiry Context (IST)
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const istMins = ist.getHours() * 60 + ist.getMinutes();
    const curSlotStr = `${String(ist.getHours()).padStart(2, '0')}:${String(ist.getMinutes()).padStart(2, '0')}`;
    const isExp = oc.expiryDt === today || isExpiryDay(today);
    if (isExp && istMins >= 13 * 60 && istMins <= 15 * 60 + 30) {
      avoids.push('<b>Expiry Afternoon Theta Crush:</b> Option premiums decay aggressively after 1:00 PM — keep holds short, no averaging down!');
    } else if (istMins >= 9 * 60 + 15 && istMins < 9 * 60 + 30) {
      avoids.push('<b>Opening 15m Volatility:</b> Spreads & spikes trap early entries — let the first 15m candle close first.');
    }

    // 4. Personalize With YOUR OWN TradeKeep History!
    const slots = calcTimeSlots(state.trades).filter(s => s.n >= 2);
    const curSlot = slots.find(s => {
      const m = s.desc.match(/(\d{2}:\d{2})[–-](\d{2}:\d{2})/);
      if (!m) return false;
      const a = parseTimeMins(m[1]), b = parseTimeMins(m[2]);
      return a != null && b != null && istMins >= a && istMins <= b;
    });
    if (curSlot) {
      if (curSlot.net < 0 && curSlot.wr < 45) {
        avoids.push(`<b>Your Personal History (${curSlot.label}):</b> You lost <b>${fmtINR(curSlot.net)}</b> (${Math.round(curSlot.wr)}% WR across ${curSlot.n} trades) in this exact window — be extra selective!`);
      } else if (curSlot.net > 0 && curSlot.wr >= 55) {
        notes.push(`<b>Your Edge Window (${curSlot.label}):</b> Historically strong for you (<b>${fmtINR(curSlot.net, true)}</b>, ${Math.round(curSlot.wr)}% WR).`);
      }
    }
    const todayTrades = state.trades.filter(t => t.date === today);
    const todayPnl = round2(todayTrades.reduce((s, t) => s + t.pnl, 0));
    const maxLoss = Math.abs((state.settings && state.settings.dailyMaxLoss) || 3000);
    const remRisk = round2(maxLoss + Math.min(0, todayPnl));
    if (todayTrades.length) {
      triggers.push(`<b>Your Risk Budget Today:</b> P&amp;L so far <b>${fmtINR(todayPnl, true)}</b> (${todayTrades.length} trade${todayTrades.length === 1 ? '' : 's'}) · Safe remaining risk cap: <b>${fmtINR(Math.max(0, remRisk))}</b>.`);
    }
    const plan = state.prePlans && state.prePlans[today];
    if (plan) {
      const pDir = inferPlanDirection(plan);
      if (pDir && cf.bias !== 'WAIT' && ((pDir === 'BULLISH' && cf.bias === 'PE') || (pDir === 'BEARISH' && cf.bias === 'CE'))) {
        avoids.push(`<b>Plan Conflict:</b> Your morning Game Plan was <b>${pDir}</b>, but live market flow now leans <b>${cf.bias}</b>. Pause and update your plan consciously before flipping sides!`);
      }
    }

    // Check latest personal mistake/sizing habit
    const sa = detectLossSizeAsymmetry(state.trades);
    if (sa.danger) {
      avoids.push(`<b>Sizing Reminder:</b> Your historical losers average <b>${sa.ratio}× bigger size</b> than winners. Trade fixed lots (max ${state.settings.defaultLotSize || 65} qty/lot discipline).`);
    }

    const bestMove = cf.bias === 'WAIT'
        ? 'Stay flat / wait for a clean breakout beyond ORB or OI wall with matching ΔPCR.'
        : `Look for a controlled <b>${cf.bias}</b> pullback entry (never chase) with pre-set SL. Prefer ${cf.picks[0] ? `${mp.underlying} ${cf.picks[0].strike} ${cf.bias}` : `ATM / 1-ITM ${cf.bias}`}.`;

    return { headline, tone, timeLabel: curSlotStr, notes, avoids, triggers, bestMove };
  }

  function buildOptionsConfluence(mp, hist, mvOverride) {
    const oc = mp && mp.optionChain, spot = (mp && mp.spot) || {}, tech = mp && mp.technicals, piv = mp && mp.pivots;
    const prev = hist && hist.length >= 2 ? hist[hist.length - 2] : null;
    const d15 = (oc && prev) ? round2(oc.pcrOi - prev.pcrOi) : null;
    const factors = [];
    let bull = 0, bear = 0;
    const add = (name, val, vote, note) => {
      if (vote === 'CE') bull++; else if (vote === 'PE') bear++;
      factors.push({ name, val, vote, note });
    };
    if (tech && tech.ema9 != null && tech.ema21 != null) {
      add('EMA 9 / 21 (15m)', `${tech.ema9} / ${tech.ema21}`, tech.emaState === 'BULLISH' ? 'CE' : tech.emaState === 'BEARISH' ? 'PE' : 'WAIT', tech.emaState === 'BULLISH' ? 'Short-term momentum up' : tech.emaState === 'BEARISH' ? 'Short-term momentum down' : 'Flat / crossover chop');
    }
    if (tech && tech.rsi14 != null) {
      const v = tech.rsi14 >= 58 ? 'CE' : tech.rsi14 <= 42 ? 'PE' : 'WAIT';
      const note = tech.rsi14 >= 72 ? 'Strong bull (watch overbought)' : tech.rsi14 <= 28 ? 'Strong bear (watch bounce)' : v === 'WAIT' ? 'Neutral 42–58 chop band' : 'Directional momentum';
      add('RSI (14 · 15m)', String(tech.rsi14), v, note);
    }
    if (tech && tech.vwap != null && spot.ltp) {
      const diff = round2(spot.ltp - tech.vwap);
      add('Spot vs VWAP', `${diff >= 0 ? '+' : ''}${diff} pts`, diff > 10 ? 'CE' : diff < -10 ? 'PE' : 'WAIT', `VWAP ${tech.vwap}`);
    }
    if (tech && tech.orbHigh != null && tech.orbLow != null && spot.ltp) {
      const v = spot.ltp > tech.orbHigh ? 'CE' : spot.ltp < tech.orbLow ? 'PE' : 'WAIT';
      add('Opening Range (ORB)', `${tech.orbLow} – ${tech.orbHigh}`, v, v === 'CE' ? 'Breakout above ORB High' : v === 'PE' ? 'Breakdown below ORB Low' : 'Inside range (chop!)');
    }
    if (tech && tech.fvgs && (tech.fvgs.activeHit || (tech.fvgs.bull && tech.fvgs.bull.length) || (tech.fvgs.bear && tech.fvgs.bear.length))) {
      const f = tech.fvgs;
      const val = f.activeHit ? `${f.activeHit.type} RETEST` : `${(f.bull || []).length}↑ / ${(f.bear || []).length}↓ Open`;
      const note = f.activeHit ? f.activeHit.note : (f.bull && f.bull[0] ? `Nearest Bull ${f.bull[0].low}–${f.bull[0].high}` : f.bear && f.bear[0] ? `Nearest Bear ${f.bear[0].low}–${f.bear[0].high}` : 'Tracking imbalances');
      add('FVG Zones (15m)', val, f.bias || 'WAIT', note);
    }
    if (oc) {
      add('PCR (OI)', oc.pcrOi.toFixed(2), oc.pcrOi >= 1.15 ? 'CE' : oc.pcrOi <= 0.85 ? 'PE' : 'WAIT', oc.pcrOi >= 1.15 ? 'Put writers dominating' : oc.pcrOi <= 0.85 ? 'Call writers dominating' : 'Balanced 0.85–1.15');
      if (d15 != null) {
        add('15m ΔPCR Slope', `${d15 >= 0 ? '+' : ''}${d15.toFixed(2)}`, d15 >= 0.04 ? 'CE' : d15 <= -0.04 ? 'PE' : 'WAIT', d15 >= 0.04 ? 'Rising PCR (fresh puts)' : d15 <= -0.04 ? 'Falling PCR (fresh calls)' : 'Flat last 15m');
      }
      add('Net OI Flow (PE−CE Δ)', fmtOI(oc.netOiDiff), oc.netOiDiff > 100000 ? 'CE' : oc.netOiDiff < -100000 ? 'PE' : 'WAIT', oc.netOiDiff > 0 ? 'More put buildup today' : 'More call buildup today');
      if (oc.atmPcrVol) {
        add('ATM±3 Volume PCR', oc.atmPcrVol.toFixed(2), oc.atmPcrVol >= 1.2 ? 'CE' : oc.atmPcrVol <= 0.8 ? 'PE' : 'WAIT', `ATM±3 PE ${fmtOI(oc.atmPeVol || 0)} vs CE ${fmtOI(oc.atmCeVol || 0)}`);
      }
      if (oc.metaFuture && oc.metaFuture.buildup && oc.metaFuture.buildup !== 'NEUTRAL') {
        const fb = oc.metaFuture.buildup;
        const fv = (fb === 'LONG BUILDUP' || fb === 'SHORT COVERING') ? 'CE' : 'PE';
        add('Futures Buildup', fb, fv, `OI Δ ${fmtOI(oc.metaFuture.oiChg)} · ${oc.metaFuture.change >= 0 ? '+' : ''}${oc.metaFuture.change}p`);
      }
    }
    const mvCache = (arguments.length >= 3) ? mvOverride : loadMvCache((mp && mp.underlying) || 'NIFTY');
    if (mvCache && mvCache.volumeFlow && mvCache.volumeFlow.available) {
      const vf = mvCache.volumeFlow;
      const vv = (vf.signal === 'BUY_SIGNAL' || vf.signal === 'ABSORPTION') ? 'CE' : (vf.signal === 'SELL_SIGNAL' || vf.signal === 'DISTRIBUTION') ? 'PE' : 'WAIT';
      const vNote = vf.delta ? `Fresh ${vf.delta.mins}m Δ: ${vf.delta.buyPct}% buy` : `₹${vf.buyTurnoverCr.toFixed(0)}Cr buy / ₹${vf.sellTurnoverCr.toFixed(0)}Cr sell`;
      add(`${mp.underlying} Vol Pressure`, `${vf.buyPressurePct}% Buy`, vv, vf.signal === 'DISTRIBUTION' ? 'Trap: selling into strength!' : vf.signal === 'ABSORPTION' ? 'Dip buyers absorbing!' : vNote);
    }
    if (piv && piv.p && spot.ltp) {
      const d = round2(spot.ltp - piv.p);
      add('Spot vs Pivot (P)', `${d >= 0 ? '+' : ''}${d} pts`, d > 15 ? 'CE' : d < -15 ? 'PE' : 'WAIT', `Pivot ${piv.p}`);
    }
    const diff = bull - bear;
    let bias = 'WAIT', conviction = 'Chop / Mixed';
    if (diff >= 2 && bull >= 3) { bias = 'CE'; conviction = diff >= 4 ? 'Strong Confluence' : 'Moderate Confluence'; }
    else if (diff <= -2 && bear >= 3) { bias = 'PE'; conviction = diff <= -4 ? 'Strong Confluence' : 'Moderate Confluence'; }

    // Build rule-based CE / PE strike candidates from live option chain
    const picks = [];
    if (oc && Array.isArray(oc.chain) && (bias === 'CE' || bias === 'PE')) {
      const step = oc.strikeStep || 50;
      const lot = Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));
      const maxLoss = Math.abs((state.settings && state.settings.dailyMaxLoss) || 3000);
      const wanted = bias === 'CE'
          ? [{ label: 'Safer (1-ITM)', strike: oc.atmStrike - step }, { label: 'Standard (ATM)', strike: oc.atmStrike }, { label: 'Momentum (1-OTM)', strike: oc.atmStrike + step }]
          : [{ label: 'Safer (1-ITM)', strike: oc.atmStrike + step }, { label: 'Standard (ATM)', strike: oc.atmStrike }, { label: 'Momentum (1-OTM)', strike: oc.atmStrike - step }];
      wanted.forEach(w => {
        const row = oc.chain.find(r => r.strike === w.strike);
        if (!row) return;
        const leg = bias === 'CE' ? row.ce : row.pe;
        if (!leg || !leg.ltp || leg.ltp <= 0) return;
        const entry = round2(leg.ltp);
        const sl = round2(entry * 0.75); // 25% premium SL rule
        const riskPt = Math.max(1, entry - sl);
        const t1 = round2(entry + riskPt * 1.5);
        const t2 = round2(entry + riskPt * 2.5);
        const maxLots = Math.max(1, Math.floor(maxLoss / (riskPt * lot)));
        picks.push({ label: w.label, strike: w.strike, type: bias, entry, sl, t1, t2, iv: leg.iv || 0, oi: leg.oi || 0, oiChg: leg.oiChg || 0, maxLots, lot });
      });
    }
    return { bull, bear, bias, conviction, factors, picks, tech };
  }

  function computeMarketVerdict(mp, hist) {
    const oc = mp && mp.optionChain, spot = (mp && mp.spot) || {};
    if (!oc) return { regime: 'UNKNOWN', cls: 'amber', title: 'Waiting for Option Chain', desc: 'Fetch live data from Kotak Neo to compute PCR & regime.' };
    const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
    const dPcr = prev ? round2(oc.pcrOi - prev.pcrOi) : 0;
    const rangePct = (spot.high > spot.low) ? Math.round(((spot.ltp - spot.low) / (spot.high - spot.low)) * 100) : 50;
    let score = 0;
    if (oc.pcrOi >= 1.15) score += 1; else if (oc.pcrOi <= 0.85) score -= 1;
    if (oc.netOiDiff > 0) score += 1; else if (oc.netOiDiff < 0) score -= 1;
    if (dPcr >= 0.04) score += 1; else if (dPcr <= -0.04) score -= 1;
    if (spot.changePct >= 0.35) score += 1; else if (spot.changePct <= -0.35) score -= 1;
    if (score >= 2) return { regime: 'BULLISH', cls: 'win', title: 'Trending Bullish — Favor CE Pullbacks', desc: `PCR ${oc.pcrOi.toFixed(2)} (${dPcr >= 0 ? '+' : ''}${dPcr.toFixed(2)} / 15m) · Put writers active · Spot at ${rangePct}% of day range.` };
    if (score <= -2) return { regime: 'BEARISH', cls: 'loss', title: 'Trending Bearish — Favor PE Pullbacks', desc: `PCR ${oc.pcrOi.toFixed(2)} (${dPcr >= 0 ? '+' : ''}${dPcr.toFixed(2)} / 15m) · Call writers active · Spot at ${rangePct}% of day range.` };
    return { regime: 'SIDEWAYS', cls: 'amber', title: 'Sideways / Chop Zone — Protect Capital!', desc: `Mixed PCR (${oc.pcrOi.toFixed(2)}) & OI flow. Avoid rapid PE↔CE flipping until NIFTY breaks ${oc.maxCeStrike || 'R'} or ${oc.maxPeStrike || 'S'}.` };
  }

  async function fetchMarketPulse(silent) {
    if (!isCloudConfigured() || !TK_API.token) {
      if (!silent) toast('Connect Cloud Sync first (uses Kotak Access Token via app-script.gs v6).', 'loss');
      return false;
    }
    if (ui.market.loading) return false;
    ui.market.loading = true; ui.market.err = '';
    if (!silent && ui.view === 'market') renderMarketPulse(document.getElementById('viewRoot'));
    try {
      const res = await TK_API.kotakMarketPulse(ui.market.underlying || 'NIFTY', ui.market.fvgTf || '15min');
      if (!res || !res.success) {
        const msg = (res && res.error) || 'Could not fetch Market Pulse (deploy app-script.gs v6).';
        ui.market.err = msg;
        if (!silent) toast(msg, 'loss');
        return false;
      }
      if (res.warnings && res.warnings.length) {
        const hw = res.warnings.find(w => /candle|historical/i.test(w));
        ui.market.fvgErr = hw || '';
      } else ui.market.fvgErr = '';
      ui.market.data = res;
      if (res.technicals && res.technicals.interval === '15min') res.technicals15m = res.technicals;
      else {
        const prevMp = loadMpCache(res.underlying || ui.market.underlying || 'NIFTY');
        if (prevMp && prevMp.technicals15m && prevMp.technicals15m.interval === '15min') res.technicals15m = prevMp.technicals15m;
      }
      saveMpCache(res.underlying || ui.market.underlying || 'NIFTY', res);
      if (Array.isArray(res.history) && res.history.length) {
        if (!state.pcrHistory) state.pcrHistory = {};
        const hKey = `${res.underlying || 'NIFTY'}_${res.date}`;
        const existing = state.pcrHistory[hKey] || (res.underlying === 'NIFTY' ? state.pcrHistory[res.date] : []) || [];
        const merged = mergePcrHistory(existing, res.history);
        state.pcrHistory[hKey] = merged;
        res.history = merged;
        saveMpCache(res.underlying || ui.market.underlying || 'NIFTY', res);
        // Keep only last 10 keys locally (do NOT trigger full Sheets push — Apps Script already stores PCR in PropertiesService!)
        const keys = Object.keys(state.pcrHistory).sort();
        while (keys.length > 10) delete state.pcrHistory[keys.shift()];
        saveState(null, true);
      }
      ui.market.lastAutoSlot = res.slot || '';
      updateLiveDocTitle();
      markPaperPositionsFromPulse(res);
      runTradingBots(res, false);
      if (!silent) toast(`${res.underlying} Pulse updated (${res.slot})!`, 'win');
      return true;
    } catch (e) {
      ui.market.err = e.message || 'Market Pulse error';
      if (!silent) toast(ui.market.err, 'loss');
      return false;
    } finally {
      ui.market.loading = false;
      if (ui.view === 'market') renderMarketPulse(document.getElementById('viewRoot'));
    }
  }

  function fillPlanFromPulse() {
    const mp = ui.market.data;
    if (!mp || !mp.optionChain) { toast('Fetch live pulse first!', 'loss'); return; }
    const oc = mp.optionChain, hist = (state.pcrHistory && state.pcrHistory[mp.date]) || mp.history || [];
    const v = computeMarketVerdict(mp, hist);
    const iso = localDay();
    state.prePlans[iso] = Object.assign({}, state.prePlans[iso] || {}, {
      direction: v.regime === 'BULLISH' ? 'BULLISH' : v.regime === 'BEARISH' ? 'BEARISH' : 'RANGE',
      bias: `${v.regime} · PCR ${oc.pcrOi.toFixed(2)} · Max Pain ${oc.maxPain}`,
      levels: `S: ${oc.maxPeStrike} (PE OI) · R: ${oc.maxCeStrike} (CE OI)`,
      focus: v.regime === 'SIDEWAYS' ? 'Wait for breakout' : (v.regime === 'BULLISH' ? 'VWAP Pullback CE' : 'VWAP Pullback PE'),
      updatedAt: new Date().toISOString()
    });
    saveState();
    toast('Pre-Market Game Plan pre-filled from live NIFTY Pulse!', 'win');
    openPreMarketModal(iso);
  }

  function drawPcrChart(hist) {
    const el = document.getElementById('pcrChart');
    if (!el || typeof Chart === 'undefined' || !hist || hist.length < 1) return;
    const isLight = document.body.classList.contains('light');
    ui.charts.pcr = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels: hist.map(h => h.slot),
        datasets: [
          { label: 'PCR (OI)', data: hist.map(h => h.pcrOi), borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,.15)', yAxisID: 'y', tension: 0.28, fill: true, borderWidth: 2.5, pointRadius: 3.5 },
          { label: 'NIFTY Spot', data: hist.map(h => h.spot), borderColor: '#06b6d4', yAxisID: 'y1', tension: 0.25, fill: false, borderWidth: 2, borderDash: [4, 3], pointRadius: 2.5 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: isLight ? '#4b5550' : '#9aa5a0', boxWidth: 12 } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: isLight ? '#64748b' : '#7b879e' } },
          y: { position: 'left', grid: { color: isLight ? 'rgba(24,24,20,.06)' : 'rgba(255,255,255,.06)' }, ticks: { color: '#f59e0b' } },
          y1: { position: 'right', grid: { display: false }, ticks: { color: '#06b6d4' } }
        }
      }
    });
  }

  /* ===================== BLOOMBERG TERMINAL: SECTORS, TREND LOG & TICKER STRIP ===================== */
  const MV_TREND_KEY = 'tk_mv_trend_v1';
  const HW_HIST_KEY = 'tk_hw_hist_v1';
  const SECTOR_MAP = {
    HDFCBANK: 'Banks', ICICIBANK: 'Banks', SBIN: 'Banks', KOTAKBANK: 'Banks', AXISBANK: 'Banks',
    INDUSINDBK: 'Banks', FEDERALBNK: 'Banks', BANKBARODA: 'Banks', PNB: 'Banks', AUBANK: 'Banks', IDFCFIRSTB: 'Banks', BANDHANBNK: 'Banks',
    INFY: 'IT', TCS: 'IT', HCLTECH: 'IT', TECHM: 'IT', WIPRO: 'IT',
    RELIANCE: 'Energy', ONGC: 'Energy', NTPC: 'Energy', POWERGRID: 'Energy', COALINDIA: 'Energy',
    'M&M': 'Auto', MARUTI: 'Auto', 'BAJAJ-AUTO': 'Auto', EICHERMOT: 'Auto', HEROMOTOCO: 'Auto', TATAMOTORS: 'Auto', TMPV: 'Auto',
    BAJFINANCE: 'FinServ', BAJAJFINSV: 'FinServ', SHRIRAMFIN: 'FinServ', HDFCLIFE: 'FinServ', SBILIFE: 'FinServ', JIOFIN: 'FinServ',
    ITC: 'FMCG', HINDUNILVR: 'FMCG', NESTLEIND: 'FMCG', TATACONSUM: 'FMCG',
    BHARTIARTL: 'Telecom',
    LT: 'Infra/Cem', ULTRACEMCO: 'Infra/Cem', GRASIM: 'Infra/Cem', ADANIPORTS: 'Infra/Cem', ADANIENT: 'Infra/Cem', BEL: 'Infra/Cem',
    SUNPHARMA: 'Pharma', CIPLA: 'Pharma', DRREDDY: 'Pharma', APOLLOHOSP: 'Pharma',
    TATASTEEL: 'Metals', HINDALCO: 'Metals', JSWSTEEL: 'Metals',
    TITAN: 'Consumer', TRENT: 'Consumer', ASIANPAINT: 'Consumer', ETERNAL: 'Consumer', ZOMATO: 'Consumer', INDIGO: 'Consumer'
  };
  function getSectorForSymbol(sym) { return SECTOR_MAP[String(sym || '').toUpperCase()] || 'Others'; }
  function computeSectorBreakdown(stocks) {
    if (!Array.isArray(stocks) || !stocks.length) return { list: [], lead: null, lag: null, summary: '' };
    const map = {};
    stocks.forEach(r => {
      const sec = getSectorForSymbol(r.symbol);
      if (!map[sec]) map[sec] = { sector: sec, pts: 0, count: 0, adv: 0, dec: 0, turnCr: 0, buySum: 0 };
      const s = map[sec];
      s.pts += Number(r.pts || 0);
      s.count++;
      if ((r.pChange || 0) > 0.05) s.adv++;
      else if ((r.pChange || 0) < -0.05) s.dec++;
      const t = Number(r.turnoverCr || 0);
      s.turnCr += t;
      s.buySum += t * (Number(r.buyPct != null ? r.buyPct : 50) / 100);
    });
    const list = Object.keys(map).map(k => {
      const s = map[k];
      return { sector: s.sector, pts: round2(s.pts), count: s.count, adv: s.adv, dec: s.dec, turnCr: round2(s.turnCr), buyPct: s.turnCr > 0 ? Math.round((s.buySum / s.turnCr) * 100) : 50 };
    }).sort((a, b) => b.pts - a.pts);
    const lead = list[0] || null;
    const lag = list[list.length - 1] || null;
    let summary = '';
    if (lead && lag && lead.pts > 0 && lag.pts < 0 && lead.sector !== lag.sector) {
      summary = `${lead.sector} pulling (+${lead.pts.toFixed(1)}p) vs ${lag.sector} dragging (${lag.pts.toFixed(1)}p)`;
    } else if (lead && lead.pts > 0) {
      summary = `Broad lift led by ${lead.sector} (+${lead.pts.toFixed(1)}p)`;
    } else if (lag && lag.pts < 0) {
      summary = `Broad pressure led by ${lag.sector} (${lag.pts.toFixed(1)}p)`;
    }
    return { list, lead, lag, summary };
  }
  function loadMvTrend(idx) {
    try {
      const store = JSON.parse(localStorage.getItem(MV_TREND_KEY) || '{}');
      return Array.isArray(store[(idx || 'NIFTY') + '_' + localDay()]) ? store[(idx || 'NIFTY') + '_' + localDay()] : [];
    } catch (e) { return []; }
  }
  function recordMvTrend(idx, mv) {
    if (!mv || !mv.totals) return;
    try {
      const store = JSON.parse(localStorage.getItem(MV_TREND_KEY) || '{}');
      const today = localDay();
      const k = (idx || 'NIFTY') + '_' + today;
      const arr = Array.isArray(store[k]) ? store[k] : [];
      const nowMs = Date.now();
      const tLbl = new Date(nowMs).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
      const last = arr[arr.length - 1];
      const pt = {
        at: nowMs, t: tLbl,
        netPts: round2(mv.totals.netPts || 0),
        buyPct: (mv.volumeFlow && mv.volumeFlow.available) ? mv.volumeFlow.buyPressurePct : 50,
        spot: mv.spot ? mv.spot.ltp : 0
      };
      if (!last || (nowMs - (last.at || 0)) >= 45000) arr.push(pt);
      else arr[arr.length - 1] = pt;
      store[k] = arr.slice(-60);
      // Prune entries older than 3 days
      const cut = new Date(nowMs - 3 * 86400000).toISOString().slice(0, 10);
      Object.keys(store).forEach(sk => { const dPart = sk.slice(-10); if (/^\d{4}-\d{2}-\d{2}$/.test(dPart) && dPart < cut) delete store[sk]; });
      localStorage.setItem(MV_TREND_KEY, JSON.stringify(store));
    } catch (e) {}
  }

  /* ===================== TOP 10 HEAVYWEIGHT FLIP & REVERSAL RADAR ===================== */
  function loadHwHist(idx) {
    try {
      const store = JSON.parse(localStorage.getItem(HW_HIST_KEY) || '{}');
      return Array.isArray(store[(idx || 'NIFTY') + '_' + localDay()]) ? store[(idx || 'NIFTY') + '_' + localDay()] : [];
    } catch (e) { return []; }
  }
  function recordHwSnapshot(idx, mv) {
    if (!mv || !Array.isArray(mv.stocks) || !mv.stocks.length) return [];
    try {
      const store = JSON.parse(localStorage.getItem(HW_HIST_KEY) || '{}');
      const today = localDay();
      const k = (idx || 'NIFTY') + '_' + today;
      const arr = Array.isArray(store[k]) ? store[k] : [];
      const nowMs = Date.now();
      const tLbl = new Date(nowMs).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
      const top10 = mv.stocks.slice().sort((a, b) => (b.weight || 0) - (a.weight || 0)).slice(0, 10);
      const map = {};
      top10.forEach(s => {
        map[s.symbol] = {
          p: round2(s.pChange || 0),
          pts: round2(s.pts || 0),
          bp: s.buyPct != null ? s.buyPct : 50,
          sig: s.volSignal || 'FLAT',
          ltp: round2(s.ltp || 0)
        };
      });
      const last = arr[arr.length - 1];
      const snap = { at: nowMs, t: tLbl, map };
      if (!last || (nowMs - (last.at || 0)) >= 45000) arr.push(snap);
      else arr[arr.length - 1] = snap;
      store[k] = arr.slice(-30);
      const cut = new Date(nowMs - 3 * 86400000).toISOString().slice(0, 10);
      Object.keys(store).forEach(sk => { const dPart = sk.slice(-10); if (/^\d{4}-\d{2}-\d{2}$/.test(dPart) && dPart < cut) delete store[sk]; });
      localStorage.setItem(HW_HIST_KEY, JSON.stringify(store));
      return store[k];
    } catch (e) { return []; }
  }
  function detectHeavyweightFlips(idx, mv) {
    if (!mv || !Array.isArray(mv.stocks) || !mv.stocks.length) return null;
    const hist = loadHwHist(idx);
    const top10 = mv.stocks.slice().sort((a, b) => (b.weight || 0) - (a.weight || 0)).slice(0, 10);
    // Baseline: prefer snapshot ~3-30 min ago (so small ticks don't spam), else previous snapshot
    let base = null;
    if (hist.length >= 2) {
      const latestAt = hist[hist.length - 1].at || Date.now();
      for (let i = hist.length - 2; i >= 0; i--) {
        if ((latestAt - (hist[i].at || 0)) >= 120000) { base = hist[i]; break; }
      }
      if (!base) base = hist[hist.length - 2];
    }
    const bullVol = s => s === 'BUY VOL' || s === 'ABSORB';
    const bearVol = s => s === 'SELL VOL' || s === 'REJECT';
    let bullFlips = 0, bearFlips = 0, turningBull = 0, turningBear = 0, swingPts = 0;
    const rows = top10.map(s => {
      const pv = base && base.map ? base.map[s.symbol] : null;
      const curP = round2(s.pChange || 0);
      const curPts = round2(s.pts || 0);
      const curBp = s.buyPct != null ? s.buyPct : 50;
      const curSig = s.volSignal || 'FLAT';
      let dPct = null, dPts = null, dBp = null;
      let status = 'WAIT', label = 'Baseline', cls = '';
      if (pv) {
        dPct = round2(curP - pv.p);
        dPts = round2(curPts - pv.pts);
        dBp = curBp - pv.bp;
        swingPts += dPts;
        const wasRed = pv.p < -0.05 || bearVol(pv.sig);
        const wasGreen = pv.p > 0.05 || bullVol(pv.sig);
        const isGreen = curP > 0.05;
        const isRed = curP < -0.05;
        if ((pv.p < -0.05 && isGreen) || (bearVol(pv.sig) && bullVol(curSig))) {
          status = 'FLIP_BULL'; label = 'BEAR → BULL'; cls = 'win'; bullFlips++;
        } else if ((pv.p > 0.05 && isRed) || (bullVol(pv.sig) && bearVol(curSig))) {
          status = 'FLIP_BEAR'; label = 'BULL → BEAR'; cls = 'loss'; bearFlips++;
        } else if (dPct >= 0.25 || dPts >= 4 || (dBp >= 20 && dPct >= 0.05)) {
          status = 'TURN_BULL'; label = 'Turning Bull ↑'; cls = 'win'; turningBull++;
        } else if (dPct <= -0.25 || dPts <= -4 || (dBp <= -20 && dPct <= -0.05)) {
          status = 'TURN_BEAR'; label = 'Turning Bear ↓'; cls = 'loss'; turningBear++;
        } else if (isGreen && !bearVol(curSig)) {
          status = 'STEADY_BULL'; label = 'Steady Bull'; cls = '';
        } else if (isRed && !bullVol(curSig)) {
          status = 'STEADY_BEAR'; label = 'Steady Bear'; cls = '';
        } else if (wasRed && curBp >= 60) {
          status = 'TURN_BULL'; label = 'Absorbing ↑'; cls = 'win'; turningBull++;
        } else if (wasGreen && curBp <= 40) {
          status = 'TURN_BEAR'; label = 'Fading ↓'; cls = 'loss'; turningBear++;
        } else {
          status = 'FLAT'; label = 'Flat'; cls = '';
        }
      } else {
        if (curSig === 'ABSORB') { status = 'TURN_BULL'; label = 'Absorbing ↑'; cls = 'win'; turningBull++; }
        else if (curSig === 'REJECT') { status = 'TURN_BEAR'; label = 'Fading ↓'; cls = 'loss'; turningBear++; }
        else if (curP > 0.05) { status = 'STEADY_BULL'; label = 'Bullish'; cls = ''; }
        else if (curP < -0.05) { status = 'STEADY_BEAR'; label = 'Bearish'; cls = ''; }
        else { status = 'FLAT'; label = 'Flat'; cls = ''; }
      }
      return {
        symbol: s.symbol, weight: s.weight || 0, ltp: s.ltp || 0,
        prevP: pv ? pv.p : null, curP, dPct,
        prevPts: pv ? pv.pts : null, curPts, dPts,
        prevBp: pv ? pv.bp : null, curBp, dBp,
        curSig, status, label, cls
      };
    });
    swingPts = round2(swingPts);
    let summary = 'Tracking Top 10 heavyweights — fetch again in 2+ min (or enable Auto 2m) to detect BEAR↔BULL flips.';
    let bias = 'FLAT', biasCls = 'amber';
    if (base) {
      if ((bullFlips > bearFlips && swingPts >= -2) || (bullFlips + turningBull >= 2 && swingPts >= 6)) {
        bias = 'CE'; biasCls = 'win';
        summary = `${bullFlips} Bear→Bull flip(s) & ${turningBull} turning up (${swingPts >= 0 ? '+' : ''}${swingPts.toFixed(1)} NIFTY pts swing since ${base.t}) — upside push building!`;
      } else if ((bearFlips > bullFlips && swingPts <= 2) || (bearFlips + turningBear >= 2 && swingPts <= -6)) {
        bias = 'PE'; biasCls = 'loss';
        summary = `${bearFlips} Bull→Bear flip(s) & ${turningBear} turning down (${swingPts >= 0 ? '+' : ''}${swingPts.toFixed(1)} NIFTY pts swing since ${base.t}) — downside drag building!`;
      } else if (bullFlips > 0 && bearFlips > 0) {
        bias = 'CHOP'; biasCls = 'amber';
        summary = `Heavyweight tug-of-war: ${bullFlips} Bear→Bull vs ${bearFlips} Bull→Bear since ${base.t} (Δ ${swingPts >= 0 ? '+' : ''}${swingPts.toFixed(1)} pts). Wait for winner!`;
      } else {
        summary = `No major Top 10 flips since ${base.t} (Δ ${swingPts >= 0 ? '+' : ''}${swingPts.toFixed(1)} pts).`;
      }
    }
    return { baseTime: base ? base.t : null, hasBaseline: !!base, samples: hist.length, bullFlips, bearFlips, turningBull, turningBear, swingPts, bias, biasCls, summary, rows };
  }
  function renderTermStrip(underlying) {
    const u = underlying === 'BANKNIFTY' ? 'BANKNIFTY' : 'NIFTY';
    const mp = loadMpCache(u);
    const mv = loadMvCache(u);
    const oc = mp && mp.optionChain;
    const spot = (mp && mp.spot && mp.spot.ltp) ? mp.spot : (mv && mv.spot ? { ltp: mv.spot.ltp, changePct: mv.spot.pChange, change: mv.spot.change } : null);
    const vf = mv && mv.volumeFlow && mv.volumeFlow.available ? mv.volumeFlow : null;
    const sec = mv && mv.stocks ? computeSectorBreakdown(mv.stocks) : null;
    const fut = oc && oc.metaFuture;
    const items = [
      { k: u, v: spot && spot.ltp ? spot.ltp.toLocaleString('en-IN') : '—', cls: spot ? (spot.changePct >= 0 ? 'txt-win' : 'txt-loss') : '', sub: spot ? `${spot.changePct >= 0 ? '+' : ''}${Number(spot.changePct || 0).toFixed(2)}%` : '' },
      { k: 'PCR(OI)', v: oc ? oc.pcrOi.toFixed(2) : '—', cls: oc ? (oc.pcrOi >= 1.15 ? 'txt-win' : oc.pcrOi <= 0.85 ? 'txt-loss' : 'txt-amber') : '' },
      { k: 'VOL PCR', v: oc ? (oc.atmPcrVol || oc.pcrVol || 0).toFixed(2) : '—', cls: oc && (oc.atmPcrVol || oc.pcrVol) >= 1.2 ? 'txt-win' : oc && (oc.atmPcrVol || oc.pcrVol) <= 0.8 ? 'txt-loss' : '' },
      { k: 'STRADDLE', v: oc && oc.atmStraddle ? '±' + Math.round(oc.atmStraddle) + 'p' : '—', cls: 'txt-amber' },
      { k: 'MAX PAIN', v: oc && oc.maxPain ? String(oc.maxPain) : '—', cls: '' },
      { k: 'FUTURES', v: fut && fut.buildup ? fut.buildup.replace('BUILDUP', 'BLD').replace('COVERING', 'COV').replace('UNWINDING', 'UNW') : '—', cls: fut ? ((fut.buildup === 'LONG BUILDUP' || fut.buildup === 'SHORT COVERING') ? 'txt-win' : (fut.buildup === 'SHORT BUILDUP' || fut.buildup === 'LONG UNWINDING') ? 'txt-loss' : '') : '' },
      { k: 'MOVERS', v: mv && mv.totals ? `${mv.totals.netPts >= 0 ? '+' : ''}${mv.totals.netPts.toFixed(0)}p` : '—', cls: mv && mv.totals ? (mv.totals.netPts >= 0 ? 'txt-win' : 'txt-loss') : '' },
      { k: 'BUY VOL', v: vf ? `${vf.buyPressurePct}%` : '—', cls: vf ? (vf.buyPressurePct >= 58 ? 'txt-win' : vf.buyPressurePct <= 42 ? 'txt-loss' : 'txt-amber') : '' },
      { k: 'LEAD SEC', v: sec && sec.lead ? `${sec.lead.sector} ${sec.lead.pts >= 0 ? '+' : ''}${sec.lead.pts.toFixed(0)}p` : '—', cls: sec && sec.lead ? (sec.lead.pts >= 0 ? 'txt-win' : 'txt-loss') : '' }
    ];
    return `<div class="term-strip" role="region" aria-label="Live terminal ticker">${items.map(it => `<div class="ts-cell"><span>${esc(it.k)}</span><b class="tabular ${it.cls}">${esc(it.v)}</b>${it.sub ? `<small class="${it.cls}">${esc(it.sub)}</small>` : ''}</div>`).join('')}</div>`;
  }

  /* ===================== BLOOMBERG ANALYST CALL TICKET ===================== */
  function buildAnalystCallTicket(mp, hist, mvOverride, hwFlipsOverride) {
    const oc = mp && mp.optionChain, spot = (mp && mp.spot) || {}, tech = mp && mp.technicals, piv = mp && mp.pivots;
    if (!mp || !oc) return null;
    const hasMvArg = arguments.length >= 3;
    const hasHwArg = arguments.length >= 4;
    const cf = hasMvArg ? buildOptionsConfluence(mp, hist, mvOverride) : buildOptionsConfluence(mp, hist);
    const mv = hasMvArg ? mvOverride : loadMvCache(mp.underlying || 'NIFTY');
    const vf = mv && mv.volumeFlow && mv.volumeFlow.available ? mv.volumeFlow : null;
    const sec = mv && mv.stocks ? computeSectorBreakdown(mv.stocks) : null;
    const prev = hist && hist.length >= 2 ? hist[hist.length - 2] : null;
    const d15 = prev ? round2(oc.pcrOi - prev.pcrOi) : null;
    const dSpot15 = (prev && prev.spot) ? round2((spot.ltp || 0) - prev.spot) : null;
    const isTrapBear = d15 != null && dSpot15 != null && dSpot15 > 15 && d15 < -0.04;
    const isTrapBull = d15 != null && dSpot15 != null && dSpot15 < -15 && d15 > 0.04;
    const dayRange = (spot.high > spot.low) ? round2(spot.high - spot.low) : 0;
    const rangeUsed = (oc.atmStraddle > 0 && dayRange > 0) ? Math.round((dayRange / oc.atmStraddle) * 100) : 0;

    // Cross-desk confidence score (0-100)
    const totalFactors = Math.max(1, cf.factors.length);
    const alignedCnt = cf.bias === 'CE' ? cf.bull : cf.bias === 'PE' ? cf.bear : Math.max(cf.bull, cf.bear);
    const opposeCnt = cf.bias === 'CE' ? cf.bear : cf.bias === 'PE' ? cf.bull : Math.min(cf.bull, cf.bear);
    let conf = Math.round(((alignedCnt - opposeCnt * 0.5) / totalFactors) * 100);
    if (rangeUsed >= 85) conf -= 15;
    if (isTrapBear || isTrapBull) conf = Math.min(conf, 48);
    if (vf && vf.signal === 'DISTRIBUTION' && cf.bias === 'CE') conf -= 22;
    if (vf && vf.signal === 'ABSORPTION' && cf.bias === 'PE') conf -= 22;
    // Check sector agreement (Banks + IT + Energy)
    let secNote = '';
    const hwFlips = hasHwArg ? hwFlipsOverride : (mv ? detectHeavyweightFlips(mp.underlying || 'NIFTY', mv) : null);
    if (hwFlips && hwFlips.hasBaseline) {
      if (hwFlips.bias === 'CE') {
        if (cf.bias === 'CE') conf += 8;
        secNote = (secNote ? secNote + ' · ' : '') + `Top10 flipping UP (${hwFlips.bullFlips} flip, ${hwFlips.swingPts >= 0 ? '+' : ''}${hwFlips.swingPts.toFixed(0)}p)`;
      } else if (hwFlips.bias === 'PE') {
        if (cf.bias === 'PE') conf += 8;
        secNote = (secNote ? secNote + ' · ' : '') + `Top10 flipping DOWN (${hwFlips.bearFlips} flip, ${hwFlips.swingPts >= 0 ? '+' : ''}${hwFlips.swingPts.toFixed(0)}p)`;
      }
    }
    if (sec && sec.list.length >= 2) {
      const posSec = sec.list.filter(x => x.pts > 3).length;
      const negSec = sec.list.filter(x => x.pts < -3).length;
      if (cf.bias === 'CE' && posSec >= 3 && negSec <= 1) { conf += 10; secNote = `Broad sector alignment (${posSec} sectors pulling up)`; }
      else if (cf.bias === 'PE' && negSec >= 3 && posSec <= 1) { conf += 10; secNote = `Broad sector selloff (${negSec} sectors dragging down)`; }
      else if (posSec >= 2 && negSec >= 2) { conf -= 10; secNote = `Sector split (${sec.summary || 'mixed'}) — chop risk!`; }
    }
    conf = Math.max(5, Math.min(92, conf));

    let action = 'WAIT', actionCls = 'amber', setup = 'Theta Chop — Stand Aside';
    let spotSl = null;
    if (isTrapBear || (vf && vf.signal === 'DISTRIBUTION' && cf.bias !== 'PE')) {
      action = 'TRAP'; actionCls = 'loss'; setup = 'Distribution Trap — Do NOT Chase CE';
    } else if (isTrapBull && cf.bias !== 'CE') {
      action = 'ABSORB'; actionCls = 'win'; setup = 'Dip Absorption — Do NOT Panic-Buy PE';
    } else if (cf.bias === 'CE' && conf >= 45) {
      action = 'CE'; actionCls = 'win';
      setup = (oc.metaFuture && oc.metaFuture.buildup === 'SHORT COVERING') ? 'Short-Covering Squeeze (CE)' : 'Bullish Trend Pullback (CE)';
      const anchors = [tech && tech.vwap, oc.maxPeStrike, piv && piv.p, spot.low].filter(v => v && v < spot.ltp);
      spotSl = anchors.length ? Math.round(Math.max.apply(null, anchors)) : null;
    } else if (cf.bias === 'PE' && conf >= 45) {
      action = 'PE'; actionCls = 'loss';
      setup = (oc.metaFuture && oc.metaFuture.buildup === 'LONG UNWINDING') ? 'Long-Unwinding Breakdown (PE)' : 'Bearish Trend Pullback (PE)';
      const anchors = [tech && tech.vwap, oc.maxCeStrike, piv && piv.p, spot.high].filter(v => v && v > spot.ltp);
      spotSl = anchors.length ? Math.round(Math.min.apply(null, anchors)) : null;
    }

    const bestPick = (action === 'CE' || action === 'PE') ? (cf.picks.find(p => p.label.indexOf('ATM') !== -1) || cf.picks[0] || null) : null;
    const checks = cf.factors.map(f => ({
      name: f.name, val: f.val, vote: f.vote,
      state: (action === 'CE' || action === 'PE') ? (f.vote === action ? 'ok' : f.vote === 'WAIT' ? 'neu' : 'bad') : (f.vote === 'WAIT' ? 'neu' : 'ok')
    }));
    return { action, actionCls, setup, conf, rangeUsed, secNote, spotSl, bestPick, checks, bull: cf.bull, bear: cf.bear, cf };
  }

  /* ===================== BLOOMBERG CHARTS: MARKET PULSE & INDEX MOVERS ===================== */
  function makeVLinePlugin(markers) {
    return {
      id: 'tkVLines_' + Math.random().toString(36).slice(2, 6),
      afterDatasetsDraw(chart) {
        if (!markers || !markers.length) return;
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales || !scales.x) return;
        markers.forEach(m => {
          if (m.idx < 0 || m.idx >= chart.data.labels.length) return;
          const x = scales.x.getPixelForValue(m.idx);
          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = m.color || '#f59e0b';
          ctx.lineWidth = 1.6;
          ctx.moveTo(x, chartArea.top);
          ctx.lineTo(x, chartArea.bottom);
          ctx.stroke();
          ctx.fillStyle = m.color || '#f59e0b';
          ctx.font = '700 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(m.label, x, Math.max(10, chartArea.top - 4));
          ctx.restore();
        });
      }
    };
  }

  function drawPulseTerminalCharts(mp, hist) {
    if (typeof Chart === 'undefined') return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';
    const oc = mp && mp.optionChain;

    // 1) OI Wall Profile (ATM±8) with Spot & Max Pain markers
    if (oc && Array.isArray(oc.chain) && oc.chain.length) {
      const labels = oc.chain.map(r => String(r.strike));
      const atmIdx = oc.chain.findIndex(r => r.strike === oc.atmStrike);
      const mpIdx = oc.chain.findIndex(r => r.strike === oc.maxPain);
      const markers = [];
      if (atmIdx >= 0) markers.push({ idx: atmIdx, color: '#f59e0b', label: 'SPOT' });
      if (mpIdx >= 0 && mpIdx !== atmIdx) markers.push({ idx: mpIdx, color: '#06b6d4', label: 'MP' });

      const elOi = document.getElementById('oiWallChart');
      if (elOi) {
        ui.charts.oiWall = new Chart(elOi.getContext('2d'), {
          type: 'bar',
          data: {
            labels,
            datasets: [
              { label: 'Call OI (Res)', data: oc.chain.map(r => r.ce.oi || 0), backgroundColor: 'rgba(239,68,68,.75)', borderRadius: 4 },
              { label: 'Put OI (Sup)', data: oc.chain.map(r => r.pe.oi || 0), backgroundColor: 'rgba(16,185,129,.75)', borderRadius: 4 }
            ]
          },
          plugins: [makeVLinePlugin(markers)],
          options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: { top: 14 } },
            plugins: { legend: { labels: { color: tickC, boxWidth: 11 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtOI(c.parsed.y)}` } } },
            scales: { x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } }, y: { grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtOI(v) } } }
          }
        });
      }

      // 2) Fresh Intraday OI Δ by Strike
      const elChg = document.getElementById('oiChgChart');
      if (elChg) {
        ui.charts.oiChg = new Chart(elChg.getContext('2d'), {
          type: 'bar',
          data: {
            labels,
            datasets: [
              { label: 'Call OI Δ', data: oc.chain.map(r => r.ce.oiChg || 0), backgroundColor: 'rgba(239,68,68,.78)', borderRadius: 4 },
              { label: 'Put OI Δ', data: oc.chain.map(r => r.pe.oiChg || 0), backgroundColor: 'rgba(16,185,129,.78)', borderRadius: 4 }
            ]
          },
          plugins: [makeVLinePlugin(atmIdx >= 0 ? [{ idx: atmIdx, color: '#f59e0b', label: 'SPOT' }] : [])],
          options: {
            responsive: true, maintainAspectRatio: false,
            layout: { padding: { top: 14 } },
            plugins: { legend: { labels: { color: tickC, boxWidth: 11 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtOI(c.parsed.y)}` } } },
            scales: { x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } }, y: { grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtOI(v) } } }
          }
        });
      }

      // 3) IV Skew / Smile Curve (if IV exists)
      const hasIv = oc.chain.some(r => (r.ce.iv || 0) > 0 || (r.pe.iv || 0) > 0);
      const elIv = document.getElementById('ivSmileChart');
      if (elIv && hasIv) {
        ui.charts.ivSmile = new Chart(elIv.getContext('2d'), {
          type: 'line',
          data: {
            labels,
            datasets: [
              { label: 'Call IV %', data: oc.chain.map(r => r.ce.iv || null), borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,.08)', tension: 0.3, spanGaps: true, borderWidth: 2, pointRadius: 2.5 },
              { label: 'Put IV %', data: oc.chain.map(r => r.pe.iv || null), borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,.08)', tension: 0.3, spanGaps: true, borderWidth: 2, pointRadius: 2.5 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: tickC, boxWidth: 11 } } },
            scales: { x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } }, y: { grid: { color: gridC }, ticks: { color: tickC, callback: v => v + '%' } } }
          }
        });
      }
    }

    // 4) ATM Straddle Decay Curve (15m)
    if (hist && hist.length) {
      const elStr = document.getElementById('straddleChart');
      if (elStr && hist.some(h => h.atmStraddle > 0)) {
        ui.charts.straddle = new Chart(elStr.getContext('2d'), {
          type: 'line',
          data: {
            labels: hist.map(h => h.slot),
            datasets: [
              { label: 'ATM Straddle (₹)', data: hist.map(h => h.atmStraddle || null), borderColor: '#a855f7', backgroundColor: 'rgba(168,85,247,.14)', fill: true, yAxisID: 'y', tension: 0.25, borderWidth: 2.4, pointRadius: 3 },
              { label: 'Spot', data: hist.map(h => h.spot || null), borderColor: '#06b6d4', yAxisID: 'y1', tension: 0.25, borderDash: [4, 3], borderWidth: 2, pointRadius: 2 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: tickC, boxWidth: 11 } } },
            scales: {
              x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } },
              y: { position: 'left', grid: { color: gridC }, ticks: { color: '#a855f7', callback: v => '₹' + Math.round(v) } },
              y1: { position: 'right', grid: { display: false }, ticks: { color: '#06b6d4' } }
            }
          }
        });
      }

      // 5) 15-Min CE vs PE Option Volume Δ Bars
      const elVd = document.getElementById('volDeltaChart');
      if (elVd && hist.length >= 2) {
        const vLabels = [], dCe = [], dPe = [];
        for (let i = 1; i < hist.length; i++) {
          const cur = hist[i], pv = hist[i - 1];
          const cv = (cur.ceVol && pv.ceVol && cur.ceVol >= pv.ceVol) ? (cur.ceVol - pv.ceVol) : 0;
          const pvD = (cur.peVol && pv.peVol && cur.peVol >= pv.peVol) ? (cur.peVol - pv.peVol) : 0;
          vLabels.push(cur.slot); dCe.push(cv); dPe.push(pvD);
        }
        ui.charts.volDelta = new Chart(elVd.getContext('2d'), {
          type: 'bar',
          data: {
            labels: vLabels,
            datasets: [
              { label: 'Δ CE Vol', data: dCe, backgroundColor: 'rgba(239,68,68,.78)', borderRadius: 4 },
              { label: 'Δ PE Vol', data: dPe, backgroundColor: 'rgba(16,185,129,.78)', borderRadius: 4 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: tickC, boxWidth: 11 } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtOI(c.parsed.y)}` } } },
            scales: { x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } }, y: { grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtOI(v) } } }
          }
        });
      }
    }
  }

  function drawMoversCharts(mv, trend, sec) {
    if (typeof Chart === 'undefined' || !mv || !Array.isArray(mv.stocks) || !mv.stocks.length) return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';

    // 1) Diverging Pullers vs Draggers Bar Chart
    const elPts = document.getElementById('mvPtsChart');
    if (elPts) {
      const pulls = (mv.topPullers || []).slice(0, 7);
      const drags = (mv.topDraggers || []).slice(0, 7).slice().reverse();
      const combined = pulls.concat(drags).sort((a, b) => b.pts - a.pts);
      ui.charts.mvPts = new Chart(elPts.getContext('2d'), {
        type: 'bar',
        data: {
          labels: combined.map(x => x.symbol),
          datasets: [{
            label: 'Index Pts',
            data: combined.map(x => x.pts),
            backgroundColor: combined.map(x => x.pts >= 0 ? 'rgba(16,185,129,.82)' : 'rgba(239,68,68,.82)'),
            borderRadius: 4
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.parsed.x >= 0 ? '+' : ''}${c.parsed.x.toFixed(2)} pts` } } },
          scales: {
            x: { grid: { color: gridC }, ticks: { color: tickC, callback: v => (v > 0 ? '+' : '') + v } },
            y: { grid: { display: false }, ticks: { color: tickC, font: { size: 10, weight: '600' } } }
          }
        }
      });
    }

    // 2) Sector Tug-of-War Chart
    const elSec = document.getElementById('mvSectorChart');
    if (elSec && sec && sec.list.length) {
      ui.charts.mvSec = new Chart(elSec.getContext('2d'), {
        type: 'bar',
        data: {
          labels: sec.list.map(x => x.sector),
          datasets: [{
            label: 'Sector Pts',
            data: sec.list.map(x => x.pts),
            backgroundColor: sec.list.map(x => x.pts >= 0 ? 'rgba(16,185,129,.8)' : 'rgba(239,68,68,.8)'),
            borderRadius: 4
          }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.parsed.x >= 0 ? '+' : ''}${c.parsed.x.toFixed(1)} pts (${sec.list[c.dataIndex].adv}↑/${sec.list[c.dataIndex].dec}↓)` } } },
          scales: {
            x: { grid: { color: gridC }, ticks: { color: tickC, callback: v => (v > 0 ? '+' : '') + v } },
            y: { grid: { display: false }, ticks: { color: tickC, font: { size: 10, weight: '600' } } }
          }
        }
      });
    }

    // 3) Volume Pressure Bubble Plot (X = Day %, Y = Buy Pressure %, r = Turnover)
    const elBub = document.getElementById('mvVolBubbleChart');
    if (elBub && mv.stocks.some(s => (s.turnoverCr || 0) > 0)) {
      const maxT = Math.max(1, ...mv.stocks.map(s => s.turnoverCr || 0));
      const pts = mv.stocks.slice(0, 35).map(s => ({
        x: round2(s.pChange || 0),
        y: s.buyPct != null ? s.buyPct : 50,
        r: Math.max(4, Math.min(18, Math.sqrt((s.turnoverCr || 1) / maxT) * 18)),
        sym: s.symbol, turn: s.turnoverCr || 0, sig: s.volSignal || 'FLAT'
      }));
      ui.charts.mvBub = new Chart(elBub.getContext('2d'), {
        type: 'bubble',
        data: {
          datasets: [{
            label: 'Stocks',
            data: pts,
            backgroundColor: pts.map(p => (p.sig === 'BUY VOL' || p.sig === 'ABSORB') ? 'rgba(16,185,129,.58)' : (p.sig === 'SELL VOL' || p.sig === 'REJECT') ? 'rgba(239,68,68,.58)' : 'rgba(245,158,11,.55)'),
            borderColor: pts.map(p => (p.sig === 'BUY VOL' || p.sig === 'ABSORB') ? '#10b981' : (p.sig === 'SELL VOL' || p.sig === 'REJECT') ? '#ef4444' : '#f59e0b'),
            borderWidth: 1.2
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: c => { const d = c.raw; return `${d.sym}: ${d.x >= 0 ? '+' : ''}${d.x}% · Buy ${d.y}% · ₹${d.turn.toFixed(0)}Cr (${d.sig})`; } } }
          },
          scales: {
            x: { title: { display: true, text: 'Day % Change', color: tickC, font: { size: 10 } }, grid: { color: gridC }, ticks: { color: tickC, callback: v => v + '%' } },
            y: { min: 0, max: 100, title: { display: true, text: 'Buy Pressure % (CLV)', color: tickC, font: { size: 10 } }, grid: { color: gridC }, ticks: { color: tickC, callback: v => v + '%' } }
          }
        }
      });
    }

    // 4) Intraday Net Points vs Buy % Trend
    const elTr = document.getElementById('mvTrendChart');
    if (elTr && Array.isArray(trend) && trend.length >= 2) {
      ui.charts.mvTr = new Chart(elTr.getContext('2d'), {
        type: 'line',
        data: {
          labels: trend.map(t => t.t),
          datasets: [
            { label: 'Net Pts', data: trend.map(t => t.netPts), borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,.12)', fill: true, yAxisID: 'y', tension: 0.28, borderWidth: 2.2, pointRadius: 2.5 },
            { label: 'Buy Vol %', data: trend.map(t => t.buyPct), borderColor: '#10b981', yAxisID: 'y1', tension: 0.28, borderDash: [4, 3], borderWidth: 2, pointRadius: 2 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: tickC, boxWidth: 11 } } },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } },
            y: { position: 'left', grid: { color: gridC }, ticks: { color: '#06b6d4', callback: v => (v > 0 ? '+' : '') + v } },
            y1: { position: 'right', min: 0, max: 100, grid: { display: false }, ticks: { color: '#10b981', callback: v => v + '%' } }
          }
        }
      });
    }
  }

  function drawSizePnlScatter(trades) {
    const el = document.getElementById('sizePnlChart');
    if (!el || typeof Chart === 'undefined' || !trades || !trades.length) return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';
    const lot = Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));
    const pts = trades.filter(t => t.qty > 0).map(t => ({
      x: round2(t.qty / lot),
      y: round2(t.pnl || 0),
      sym: t.symbol, dt: t.date
    }));
    if (!pts.length) return;
    ui.charts.sizePnl = new Chart(el.getContext('2d'), {
      type: 'scatter',
      data: {
        datasets: [{
          label: 'Trades',
          data: pts,
          pointRadius: 5,
          backgroundColor: pts.map(p => p.y >= 0 ? 'rgba(16,185,129,.72)' : 'rgba(239,68,68,.72)')
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => `${c.raw.sym} (${c.raw.dt}): ${c.raw.x} lot(s) → ${fmtINR(c.raw.y, true)}` } }
        },
        scales: {
          x: { title: { display: true, text: 'Position Size (Lots)', color: tickC, font: { size: 10 } }, grid: { color: gridC }, ticks: { color: tickC } },
          y: { title: { display: true, text: 'Net P&L (₹)', color: tickC, font: { size: 10 } }, grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  /* ===================== INDIA VIX & GLOBAL CUES + TRADE GATE + MULTI-DAY PCR ===================== */
  const CUES_CACHE_KEY = 'tk_global_cues_cache_v1';
  function loadCuesCache() { try { return JSON.parse(localStorage.getItem(CUES_CACHE_KEY) || 'null'); } catch (e) { return null; } }
  async function fetchGlobalCues(silent) {
    if (!isCloudConfigured() || !TK_API.token) {
      if (!silent) toast('Connect Cloud Sync first (uses app-script.gs v21).', 'loss');
      return false;
    }
    if (ui.market.cuesLoading) return false;
    ui.market.cuesLoading = true;
    try {
      const res = await TK_API.kotakGlobalCues();
      if (!res || !res.success) {
        if (!silent) toast((res && res.error) || 'Could not load VIX/Global cues (deploy app-script.gs v21).', 'loss');
        return false;
      }
      try { localStorage.setItem(CUES_CACHE_KEY, JSON.stringify(res)); } catch (e) {}
      if (!silent) toast('India VIX & Global Cues updated!', 'win');
      return true;
    } catch (e) {
      if (!silent) toast(e.message || 'Global cues error', 'loss');
      return false;
    } finally {
      ui.market.cuesLoading = false;
      if (ui.view === 'market') renderMarketPulse(document.getElementById('viewRoot'));
    }
  }
  function renderGlobalCuesStrip() {
    const c = loadCuesCache();
    const loading = !!ui.market.cuesLoading;
    if (!c) {
      return `<div class="cues-strip" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="txt-dim" style="font-size:.75rem"><i class="fas fa-globe txt-sky"></i> <b>India VIX &amp; Global Cues</b> — load S&amp;P Fut, Nasdaq Fut, USD/INR, Crude &amp; Gold (needs <b>app-script.gs v21</b>).</span>
        <button type="button" class="btn sm" onclick="TK.fetchGlobalCues(false)" ${loading ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${loading ? 'fa-spin' : ''}"></i> Load VIX &amp; Cues</button>
      </div>`;
    }
    const biasCls = c.bias === 'SUPPORTIVE' ? 'win' : c.bias === 'HEADWIND' ? 'loss' : 'amber';
    const tile = (it, invert) => {
      const pct = Number(it.pChange || 0);
      const cls = invert ? (pct > 0 ? 'txt-loss' : pct < 0 ? 'txt-win' : '') : (pct > 0 ? 'txt-win' : pct < 0 ? 'txt-loss' : '');
      return `<div class="cue-tile"><span>${esc(it.label)}</span><b class="tabular">${Number(it.ltp).toLocaleString('en-IN')}</b><small class="tabular ${cls}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</small></div>`;
    };
    return `<div class="cues-strip">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:7px">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span class="txt-dim" style="font-size:.66rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em"><i class="fas fa-globe txt-sky"></i> VIX &amp; Global Macro</span>
          <span class="tag ${biasCls}" style="font-size:.56rem">${esc(c.bias || 'NEUTRAL')}</span>
          ${c.vixNote ? `<small class="txt-dim" style="font-size:.68rem">${esc(c.vixNote)}</small>` : ''}
        </div>
        <button type="button" class="btn sm" style="padding:3px 9px;font-size:.68rem" onclick="TK.fetchGlobalCues(false)" ${loading ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${loading ? 'fa-spin' : ''}"></i></button>
      </div>
      <div class="cues-row">
        ${c.vix ? tile(c.vix, false) : ''}
        ${(c.cues || []).map(it => tile(it, it.symbol === 'INR=X' || it.symbol === 'BZ=F')).join('')}
      </div>
    </div>`;
  }

  function evaluateTradeGate(sideRaw, lotsRaw) {
    const side = sideRaw === 'PE' ? 'PE' : 'CE';
    const lots = Math.max(1, Number(lotsRaw) || 1);
    const u = ui.market.underlying || 'NIFTY';
    const mp = loadMpCache(u), mv = loadMvCache(u);
    const today = localDay();
    const todayTrades = state.trades.filter(t => t.date === today);
    const todayPnl = round2(todayTrades.reduce((s, t) => s + t.pnl, 0));
    const maxLoss = Math.abs((state.settings && state.settings.dailyMaxLoss) || 3000);
    const remRisk = round2(maxLoss + Math.min(0, todayPnl));
    const checks = [];
    let stops = 0, warns = 0, gos = 0;
    const add = (lvl, title, detail) => {
      if (lvl === 'stop') stops++; else if (lvl === 'warn') warns++; else gos++;
      checks.push({ lvl, title, detail });
    };

    // 1) Market Desk & Trap check
    if (mp && mp.optionChain) {
      const h = (mp.history || []);
      const tk = buildAnalystCallTicket(mp, h);
      if (tk && tk.action === 'TRAP' && side === 'CE') add('stop', 'Trap Warning Active!', 'Live PCR/Volume flags selling into strength — avoid chasing CE.');
      else if (tk && tk.action === 'ABSORB' && side === 'PE') add('stop', 'Dip Absorption Active!', 'Buyers are absorbing dips — avoid panic-buying PE.');
      else if (tk && tk.action === side) add('go', `Desk Ticket Aligns (${side})`, `${tk.setup} · Confidence ${tk.conf}/100.`);
      else if (tk && tk.action === 'WAIT') add('warn', 'Chop / Mixed Regime', 'Desk says Stand Aside — lower size or wait for breakout.');
      else if (tk) add('stop', `Fighting Live Desk (${tk.action})`, `Market flows lean ${tk.action}, opposite to your ${side} BUY.`);
    } else add('warn', 'No Live Pulse Data', 'Fetch Market Pulse first for PCR/OI verification.');

    // 2) Equity Volume Pressure
    const vf = mv && mv.volumeFlow && mv.volumeFlow.available ? mv.volumeFlow : null;
    if (vf) {
      if ((side === 'CE' && (vf.signal === 'BUY_SIGNAL' || vf.signal === 'ABSORPTION')) || (side === 'PE' && (vf.signal === 'SELL_SIGNAL' || vf.signal === 'DISTRIBUTION'))) {
        add('go', `Volume Confirms ${side}`, `${vf.buyPressurePct}% buy pressure (${u} Movers).`);
      } else if (vf.signal === 'CHOP') add('warn', 'Volume Balanced (Chop)', `${vf.buyPressurePct}% buy vs ${vf.sellPressurePct}% sell.`);
      else add('stop', `Volume Opposes ${side}`, `Signal is ${vf.label}.`);
    }

    // 3) Top 10 Heavyweight Flip Radar
    const fl = mv ? detectHeavyweightFlips(u, mv) : null;
    if (fl && fl.hasBaseline) {
      if (fl.bias === side) add('go', 'Heavyweights Flipping With You', fl.summary);
      else if (fl.bias === 'CHOP' || fl.bias === 'FLAT') add('warn', 'No Clear Heavyweight Flip', fl.summary);
      else add('stop', 'Heavyweights Flipping Against You', fl.summary);
    }

    // 4) Daily Max-Loss Budget
    if (remRisk <= 0) add('stop', 'Daily Max Loss Reached!', `Today P&L ${fmtINR(todayPnl, true)} hit your ₹${maxLoss} cap — close terminal!`);
    else if (remRisk < maxLoss * 0.35) add('warn', 'Low Risk Budget Remaining', `Only ${fmtINR(remRisk)} safe risk left today.`);
    else add('go', 'Risk Budget Healthy', `${fmtINR(remRisk)} remaining today (P&L: ${fmtINR(todayPnl, true)}).`);

    // 5) Cooldown / Revenge Check
    const timed = todayTrades.filter(t => t.exitTime || t.time).sort((a, b) => (parseTimeMins(a.exitTime || a.time) || 0) - (parseTimeMins(b.exitTime || b.time) || 0));
    const last = timed[timed.length - 1];
    if (last && last.pnl < 0) {
      const now = new Date();
      const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
      const minsAgo = (ist.getHours() * 60 + ist.getMinutes()) - (parseTimeMins(last.exitTime || last.time) || 0);
      if (minsAgo >= 0 && minsAgo <= 10) add('stop', `Cooldown Active (${minsAgo}m since loss)`, 'Wait 10+ minutes after a losing trade to avoid revenge entries.');
      else add('go', 'Cooldown Clear', `Last loss was ${minsAgo}m ago.`);
    } else add('go', 'No Recent Loss Tilt', 'Clear headspace for a planned entry.');

    // 6) Morning Game Plan
    const plan = state.prePlans && state.prePlans[today];
    if (plan) {
      const pDir = inferPlanDirection(plan);
      if ((pDir === 'BULLISH' && side === 'PE') || (pDir === 'BEARISH' && side === 'CE')) {
        add('warn', `Against Morning Game Plan (${pDir})`, 'Only flip bias consciously if live structure broke your invalidation.');
      } else if (pDir === 'NO_TRADE') add('stop', 'Plan Said NO TRADE Today', 'Honor your morning discipline.');
      else add('go', `Aligned With Game Plan (${pDir || 'Set'})`, plan.bias || 'Matches morning view.');
    }

    // 7) Personal Historical Time-Slot Edge
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const istMins = ist.getHours() * 60 + ist.getMinutes();
    const curSlot = calcTimeSlots(state.trades).filter(s => s.n >= 2).find(s => {
      const m = s.desc.match(/(\d{2}:\d{2})[–-](\d{2}:\d{2})/);
      return m && istMins >= parseTimeMins(m[1]) && istMins <= parseTimeMins(m[2]);
    });
    if (curSlot) {
      if (curSlot.net < 0 && curSlot.wr < 45) add('warn', `Weak Personal Window (${curSlot.label})`, `${fmtINR(curSlot.net)} (${Math.round(curSlot.wr)}% WR across ${curSlot.n}t).`);
      else if (curSlot.net > 0) add('go', `Strong Personal Window (${curSlot.label})`, `${fmtINR(curSlot.net, true)} (${Math.round(curSlot.wr)}% WR).`);
    }

    // 8) Lot Size Check
    const sa = detectLossSizeAsymmetry(state.trades);
    if (sa.danger && lots > 2) add('warn', `Size Watch (${lots} lots)`, `Your historical losers average ${sa.ratio}× bigger size than winners — stick to 1–2 lots.`);
    else add('go', `Lot Size OK (${lots} lot${lots === 1 ? '' : 's'})`, 'Keep fixed sizing with pre-set stop-loss.');

    let verdict = 'GREEN LIGHT', vCls = 'win', vDesc = 'Conditions align well — enter only with a pre-set stop-loss.';
    if (stops >= 2 || (remRisk <= 0)) { verdict = 'RED LIGHT — DO NOT TRADE'; vCls = 'loss'; vDesc = `${stops} blocker(s) triggered. Sitting flat protects your capital and streak.`; }
    else if (stops === 1 || warns >= 3) { verdict = 'CAUTION — WAIT OR CUT SIZE'; vCls = 'amber'; vDesc = 'Mixed signals — wait for clean confirmation or halve your size.'; }
    return { side, lots, checks, stops, warns, gos, verdict, vCls, vDesc };
  }

  function openTradeGateModal(sideArg, lotsArg) {
    const side = sideArg === 'PE' ? 'PE' : 'CE';
    const lots = Math.max(1, Number(lotsArg) || 1);
    const ev = evaluateTradeGate(side, lots);
    openModal(`
      <div class="modal-head">
        <div><h2><i class="fas fa-shield-halved txt-amber"></i> Should I Take This Trade?</h2><div class="txt-dim" style="font-size:.72rem">8-point pre-trade gate using live desk + your TradeKeep history</div></div>
        <button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <div class="chips">
          <button type="button" class="chip ${side === 'CE' ? 'active' : ''}" onclick="TK.openTradeGateModal('CE', ${lots})">CE BUY</button>
          <button type="button" class="chip ${side === 'PE' ? 'active' : ''}" onclick="TK.openTradeGateModal('PE', ${lots})">PE BUY</button>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:.75rem;margin-left:auto"><span class="txt-dim">Planned Lots:</span><input type="number" min="1" max="50" value="${lots}" style="width:62px;padding:5px 8px;border-radius:8px;border:1px solid var(--line-s);background:var(--chip);color:var(--text)" onchange="TK.openTradeGateModal('${side}', this.value)"></label>
      </div>
      <div class="sig-item ${ev.vCls === 'win' ? 'ok' : ev.vCls === 'loss' ? 'stop' : 'warn'}" style="margin-bottom:8px">
        <i class="fas ${ev.vCls === 'win' ? 'fa-circle-check' : ev.vCls === 'loss' ? 'fa-ban' : 'fa-triangle-exclamation'}"></i>
        <div><b>${esc(ev.verdict)}</b><span>${esc(ev.vDesc)} (${ev.gos} GO · ${ev.warns} Warn · ${ev.stops} Stop)</span></div>
      </div>
      <div class="gate-list">${ev.checks.map(c => `<div class="gate-row ${c.lvl}"><i class="fas ${c.lvl === 'go' ? 'fa-circle-check txt-win' : c.lvl === 'stop' ? 'fa-circle-xmark txt-loss' : 'fa-circle-exclamation txt-amber'}"></i><div><b>${esc(c.title)}</b><span>${esc(c.detail)}</span></div></div>`).join('')}</div>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="TK.closeModal()">Stand Aside</button>
        <button type="button" class="btn prim" onclick="TK.closeModal();TK.openTradeModal()">Proceed to Log Trade</button>
      </div>
    `);
  }

  function getMultiDayPcrData(underlying) {
    const u = underlying === 'BANKNIFTY' ? 'BANKNIFTY' : 'NIFTY';
    const today = localDay();
    const store = state.pcrHistory || {};
    const days = [];
    Object.keys(store).forEach(k => {
      const m = k.match(/^(NIFTY|BANKNIFTY)_(\d{4}-\d{2}-\d{2})$/);
      if (m && m[1] === u && Array.isArray(store[k]) && store[k].length) days.push({ date: m[2], hist: store[k] });
      else if (u === 'NIFTY' && /^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(store[k]) && store[k].length) {
        if (!days.some(d => d.date === k)) days.push({ date: k, hist: store[k] });
      }
    });
    days.sort((a, b) => a.date.localeCompare(b.date));
    const prevDay = days.filter(d => d.date < today).slice(-1)[0] || null;
    // Match saved PCR days against user's actual trades (Regime Backtest)
    const buckets = {
      bull: { label: 'Bullish PCR (≥ 1.10)', days: 0, net: 0, trades: 0 },
      chop: { label: 'Chop PCR (0.90–1.10)', days: 0, net: 0, trades: 0 },
      bear: { label: 'Bearish PCR (≤ 0.90)', days: 0, net: 0, trades: 0 }
    };
    days.forEach(d => {
      const dTrades = state.trades.filter(t => t.date === d.date);
      if (!dTrades.length) return;
      const avgPcr = d.hist.reduce((s, h) => s + (Number(h.pcrOi) || 0), 0) / d.hist.length;
      const bk = avgPcr >= 1.10 ? buckets.bull : avgPcr <= 0.90 ? buckets.bear : buckets.chop;
      bk.days++;
      bk.trades += dTrades.length;
      bk.net += dTrades.reduce((s, t) => s + t.pnl, 0);
    });
    return { prevDay, totalSavedDays: days.length, buckets };
  }

  function drawPcrCompareChart(todayHist, prevDay) {
    const el = document.getElementById('pcrCompareChart');
    if (!el || typeof Chart === 'undefined' || !prevDay || !todayHist || !todayHist.length) return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';
    const slotSet = {};
    todayHist.forEach(h => { if (h.slot) slotSet[h.slot] = true; });
    prevDay.hist.forEach(h => { if (h.slot) slotSet[h.slot] = true; });
    const labels = Object.keys(slotSet).sort();
    const mapT = {}, mapP = {};
    todayHist.forEach(h => { mapT[h.slot] = h.pcrOi; });
    prevDay.hist.forEach(h => { mapP[h.slot] = h.pcrOi; });
    ui.charts.pcrCmp = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Today PCR', data: labels.map(l => mapT[l] != null ? mapT[l] : null), borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,.12)', spanGaps: true, borderWidth: 2.5, tension: 0.25, pointRadius: 2.5 },
          { label: `Prev (${prevDay.date})`, data: labels.map(l => mapP[l] != null ? mapP[l] : null), borderColor: '#64748b', borderDash: [4, 4], spanGaps: true, borderWidth: 2, tension: 0.25, pointRadius: 2 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickC, boxWidth: 11 } } },
        scales: { x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } }, y: { grid: { color: gridC }, ticks: { color: tickC } } }
      }
    });
  }

  /* ===================== PRO 15m SMC SNIPER ENGINE (TRAPS, FVG, OB, BOS & NEXT-DAY PLAN) ===================== */
  function getNextTradingDayIso(fromIso) {
    let d = new Date((fromIso || localDay()) + 'T12:00:00');
    for (let i = 0; i < 10; i++) {
      d = new Date(d.getTime() + 86400000);
      const iso = localDay(d);
      if (d.getDay() !== 0 && d.getDay() !== 6 && !isHoliday(iso)) return iso;
    }
    return localDay(d);
  }
  function analyzeSmc15m(mp) {
    const tech = mp && mp.technicals;
    const candles = tech && Array.isArray(tech.recentCandles) ? tech.recentCandles : [];
    const fvgs = (tech && tech.fvgs) || { bull: [], bear: [], activeHit: null };
    if (candles.length < 5) return null;
    const spot = (mp.spot && mp.spot.ltp) || candles[candles.length - 1].c;
    const pdh = tech.pdh || null;
    const pdl = tech.pdl || null;
    const pdc = tech.pdc || null;

    // 1) Local 3-bar swing highs (BSL) & swing lows (SSL)
    const swingHighs = [], swingLows = [];
    for (let i = 1; i < candles.length - 1; i++) {
      if (candles[i].h > candles[i - 1].h && candles[i].h >= candles[i + 1].h) swingHighs.push({ idx: i, price: candles[i].h, ts: candles[i].ts || '' });
      if (candles[i].l < candles[i - 1].l && candles[i].l <= candles[i + 1].l) swingLows.push({ idx: i, price: candles[i].l, ts: candles[i].ts || '' });
    }
    const lastSH = swingHighs.length ? swingHighs[swingHighs.length - 1] : null;
    const lastSL = swingLows.length ? swingLows[swingLows.length - 1] : null;

    // 2) Bull Traps (sweep above BSL/PDH then close back below) & Bear Traps (sweep below SSL/PDL then close back above)
    const traps = [];
    const bslLevels = [];
    if (pdh) bslLevels.push({ name: 'PDH', price: pdh });
    swingHighs.slice(-3).forEach(s => bslLevels.push({ name: 'SwingH', price: s.price, idx: s.idx }));
    const sslLevels = [];
    if (pdl) sslLevels.push({ name: 'PDL', price: pdl });
    swingLows.slice(-3).forEach(s => sslLevels.push({ name: 'SwingL', price: s.price, idx: s.idx }));

    const scanStart = Math.max(2, candles.length - 14);
    for (let i = scanStart; i < candles.length; i++) {
      const c = candles[i];
      for (const lv of bslLevels) {
        if (lv.idx != null && lv.idx >= i - 1) continue;
        if (c.h > lv.price + 2 && c.c < lv.price - 1) {
          traps.push({ type: 'BULL_TRAP', idx: i, ts: c.ts || '', price: c.h, level: lv.price, levelName: lv.name, note: `Swept ${lv.name} (${Math.round(lv.price)}) to ${Math.round(c.h)} & closed back below → Smart Money Selling (PE)!` });
          break;
        }
      }
      for (const lv of sslLevels) {
        if (lv.idx != null && lv.idx >= i - 1) continue;
        if (c.l < lv.price - 2 && c.c > lv.price + 1) {
          traps.push({ type: 'BEAR_TRAP', idx: i, ts: c.ts || '', price: c.l, level: lv.price, levelName: lv.name, note: `Swept ${lv.name} (${Math.round(lv.price)}) to ${Math.round(c.l)} & reclaimed above → Smart Money Buying (CE)!` });
          break;
        }
      }
    }
    const latestTrap = traps.length ? traps[traps.length - 1] : null;
    // Strictly fresh for bot entries: trap must be within the last 2 candles (<=30m on 15m), older traps remain on chart markers only!
    const recentTrapFresh = latestTrap && latestTrap.idx >= candles.length - 2;

    // 3) Order Blocks (last opposite candle before FVG displacement)
    let bullOB = null, bearOB = null;
    for (let i = candles.length - 2; i >= 2; i--) {
      const c0 = candles[i - 2], c1 = candles[i - 1], c2 = candles[i];
      if (!bullOB && c2.l > c0.h && (c2.l - c0.h) >= 6 && c0.c < c0.o && c1.c > c1.o) {
        bullOB = { type: 'BULL_OB', low: round2(c0.l), high: round2(c0.h), ts: c0.ts || '' };
      }
      if (!bearOB && c2.h < c0.l && (c0.l - c2.h) >= 6 && c0.c > c0.o && c1.c < c1.o) {
        bearOB = { type: 'BEAR_OB', low: round2(c0.l), high: round2(c0.h), ts: c0.ts || '' };
      }
      if (bullOB && bearOB) break;
    }

    // 4) Market Structure Shift (BOS / CHoCH)
    const lastC = candles[candles.length - 1];
    let structure = 'RANGE';
    if (lastSH && lastC.c > lastSH.price && lastSH.idx < candles.length - 1) structure = 'BULLISH_BOS';
    else if (lastSL && lastC.c < lastSL.price && lastSL.idx < candles.length - 1) structure = 'BEARISH_BOS';

    // 5) Next-Day Sniper Trade Plan (BOTH CE & PE exact levels!)
    const nearBullFvg = (fvgs.bull && fvgs.bull[0]) || null;
    const nearBearFvg = (fvgs.bear && fvgs.bear[0]) || null;
    const ceZone = nearBullFvg ? { low: nearBullFvg.low, high: nearBullFvg.high, src: `Bull FVG (${nearBullFvg.status})` }
        : bullOB ? { low: bullOB.low, high: bullOB.high, src: 'Bull Order Block' }
            : pdl ? { low: round2(pdl - 12), high: round2(pdl + 12), src: 'PDL Bear-Trap Sweep Zone' }
                : { low: round2(spot - 60), high: round2(spot - 30), src: 'Intraday Demand' };
    const ceSl = round2(ceZone.low - 10);
    const ceT1 = round2(Math.max(spot + 45, (pdh && pdh > ceZone.high + 25) ? pdh : (lastSH ? lastSH.price : ceZone.high + 70)));
    const ceT2 = round2(ceT1 + Math.max(45, (ceT1 - ceZone.high) * 0.6));

    const peZone = nearBearFvg ? { low: nearBearFvg.low, high: nearBearFvg.high, src: `Bear FVG (${nearBearFvg.status})` }
        : bearOB ? { low: bearOB.low, high: bearOB.high, src: 'Bear Order Block' }
            : pdh ? { low: round2(pdh - 12), high: round2(pdh + 12), src: 'PDH Bull-Trap Sweep Zone' }
                : { low: round2(spot + 30), high: round2(spot + 60), src: 'Intraday Supply' };
    const peSl = round2(peZone.high + 10);
    const peT1 = round2(Math.min(spot - 45, (pdl && pdl < peZone.low - 25) ? pdl : (lastSL ? lastSL.price : peZone.low - 70)));
    const peT2 = round2(peT1 - Math.max(45, (peZone.low - peT1) * 0.6));

    // Overall SMC Bias & Active Sniper Signal
    let bias = 'WAIT', biasCls = 'amber', headline = 'Wait Inside Range — Let Liquidity Sweep First';
    let sniperSignal = null;
    if (recentTrapFresh && latestTrap.type === 'BEAR_TRAP') {
      bias = 'CE'; biasCls = 'win'; headline = `BEAR TRAP Reclaim (${latestTrap.levelName}) — Sniper CE Setup!`;
      sniperSignal = { side: 'CE', why: latestTrap.note, sigKey: `smc|BEAR_TRAP|${candles[latestTrap.idx].fullTs || latestTrap.ts}|${Math.round(latestTrap.level)}` };
    } else if (recentTrapFresh && latestTrap.type === 'BULL_TRAP') {
      bias = 'PE'; biasCls = 'loss'; headline = `BULL TRAP Reject (${latestTrap.levelName}) — Sniper PE Setup!`;
      sniperSignal = { side: 'PE', why: latestTrap.note, sigKey: `smc|BULL_TRAP|${candles[latestTrap.idx].fullTs || latestTrap.ts}|${Math.round(latestTrap.level)}` };
    } else if (fvgs.activeHit) {
      if (fvgs.activeHit.type === 'BULL' && structure !== 'BEARISH_BOS') {
        bias = 'CE'; biasCls = 'win'; headline = 'Price Retesting Bullish FVG — Sniper CE Pullback!';
        sniperSignal = { side: 'CE', why: fvgs.activeHit.note, sigKey: `smc|FVG_BULL|${lastC.fullTs || lastC.ts}|${Math.round((nearBullFvg && nearBullFvg.low) || spot)}` };
      } else if (fvgs.activeHit.type === 'BEAR' && structure !== 'BULLISH_BOS') {
        bias = 'PE'; biasCls = 'loss'; headline = 'Price Retesting Bearish FVG — Sniper PE Rejection!';
        sniperSignal = { side: 'PE', why: fvgs.activeHit.note, sigKey: `smc|FVG_BEAR|${lastC.fullTs || lastC.ts}|${Math.round((nearBearFvg && nearBearFvg.high) || spot)}` };
      }
    } else if (structure === 'BULLISH_BOS') {
      bias = 'CE'; biasCls = 'win'; headline = 'Bullish BOS — Wait for Pullback to Bull FVG / OB for CE';
    } else if (structure === 'BEARISH_BOS') {
      bias = 'PE'; biasCls = 'loss'; headline = 'Bearish BOS — Wait for Pullback to Bear FVG / OB for PE';
    }

    return {
      spot, pdh, pdl, pdc, structure, bullOB, bearOB, traps: traps.slice(-6), latestTrap,
      lastSH, lastSL, bias, biasCls, headline, sniperSignal,
      nextDay: getNextTradingDayIso(mp.date || localDay()),
      cePlan: { zone: ceZone, sl: ceSl, t1: ceT1, t2: ceT2 },
      pePlan: { zone: peZone, sl: peSl, t1: peT1, t2: peT2 }
    };
  }

  let _tvChartInst = null;
  let _tvResizeObs = null;
  let _tvSeries = null;
  let _tvBars = [];
  let _tvLoadingOlder = false;
  let _tvLastRange = null;
  let _tvReachedStart = {};
  let _tvTfCache = {};
  // Chart state kept across redraws, keyed by SYMBOL_timeframe
  const _tvHist = {};      // every dated candle loaded so far
  const _tvView = {};      // last viewport, anchored to a candle time
  const _tvCursor = {};    // next older end date to request
  const _tvRetryAt = {};   // back-off after a failed request
  const _tvBusy = {};
  let _tvKey = '', _tvApply = null;
  const hasFullDate = c => /^\d{4}-\d{2}-\d{2}/.test(String((c && c.fullTs) || ''));

  function rememberCandles(key, fresh) {
    if (!fresh.length || !fresh.every(hasFullDate)) return fresh;
    // Newest response wins for the same timestamp; older history is kept
    _tvHist[key] = mergeOlderCandles(fresh, _tvHist[key] || []).merged;
    return _tvHist[key];
  }
  let _tvMagnet = false;

  function destroyTvChart() {
    try { if (_tvResizeObs) { _tvResizeObs.disconnect(); _tvResizeObs = null; } } catch (e) {}
    try { if (_tvChartInst) { _tvChartInst.remove(); _tvChartInst = null; } } catch (e) {}
    _tvSeries = null;
    _tvApply = null;
    _tvKey = '';
  }

  function calcEmaLine(bars, period) {
    if (!bars || bars.length < period) return [];
    const k = 2 / (period + 1);
    let ema = bars[0].close;
    const out = [];
    for (let i = 0; i < bars.length; i++) {
      ema = i === 0 ? bars[i].close : (bars[i].close * k + ema * (1 - k));
      if (i >= period - 1) out.push({ time: bars[i].time, value: round2(ema) });
    }
    return out;
  }

  function calcVwapLine(bars) {
    if (!bars || !bars.length) return [];
    const out = [];
    let curDay = '', pvSum = 0, vSum = 0, tpSum = 0, cnt = 0;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      const dayKey = new Date(b.time * 1000).toISOString().slice(0, 10);
      if (dayKey !== curDay) { curDay = dayKey; pvSum = 0; vSum = 0; tpSum = 0; cnt = 0; }
      const tp = (b.high + b.low + b.close) / 3;
      const vol = Number(b.volume || 0);
      tpSum += tp; cnt++;
      if (vol > 0) { pvSum += tp * vol; vSum += vol; }
      const vwap = vSum > 0 ? (pvSum / vSum) : (tpSum / cnt);
      out.push({ time: b.time, value: round2(vwap) });
    }
    return out;
  }

  function formatTvEpochIst(sec, tf) {
    try {
      const d = new Date(sec * 1000);
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mo = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()];
      if (tf === 'D') return `${dd} ${mo} ${d.getUTCFullYear()}`;
      const hh = String(d.getUTCHours()).padStart(2, '0');
      const mm = String(d.getUTCMinutes()).padStart(2, '0');
      return `${dd} ${mo} ${hh}:${mm}`;
    } catch (e) { return ''; }
  }

  function toIstBarParts(raw) {
    if (raw == null || raw === '') return { date: '', hm: '', fullTs: '' };
    const s = String(raw).trim();
    // 1) Pure numeric Unix timestamp (seconds or ms) → convert to IST wall clock!
    if (/^\d{10,13}$/.test(s)) {
      const n = Number(s);
      const d = new Date((n > 1e12 ? n : n * 1000) + 5.5 * 3600000);
      if (!isNaN(d.getTime())) {
        const iso = d.toISOString();
        return { date: iso.slice(0, 10), hm: iso.slice(11, 16), fullTs: `${iso.slice(0, 19)}+05:30` };
      }
    }
    // 2) Full ISO timestamp with explicit timezone (Z / +00:00 / +05:30) — convert to IST with mislabeled-Z guard!
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
      const ms = Date.parse(s.replace(' ', 'T'));
      if (!isNaN(ms)) {
        const d = new Date(ms + 5.5 * 3600000);
        const iso = d.toISOString();
        const convHm = iso.slice(11, 16);
        // Guard against Indian broker APIs mislabeling IST times with trailing 'Z' (e.g., 12:30Z -> 18:00 IST!)
        const rm = s.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/);
        if (rm && /Z$/i.test(s)) {
          const convM = Number(convHm.slice(0, 2)) * 60 + Number(convHm.slice(3, 5));
          const rawM = Number(rm[2]) * 60 + Number(rm[3]);
          const inNse = m => m >= (9 * 60) && m <= (15 * 60 + 45);
          if (!inNse(convM) && inNse(rawM)) {
            return { date: rm[1], hm: `${rm[2]}:${rm[3]}`, fullTs: `${rm[1]}T${rm[2]}:${rm[3]}:${rm[4] || '00'}+05:30` };
          }
        }
        return { date: iso.slice(0, 10), hm: convHm, fullTs: `${iso.slice(0, 19)}+05:30` };
      }
    }
    // 3) Naive YYYY-MM-DD HH:MM(:SS) → treat as IST wall clock
    const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const hm = m[2] || '09:15';
      const ss = m[3] || '00';
      return { date: m[1], hm, fullTs: `${m[1]}T${hm}:${ss}+05:30` };
    }
    // 4) HH:MM only
    const h = s.match(/^(\d{1,2}):(\d{2})$/);
    if (h) return { date: '', hm: `${h[1].padStart(2, '0')}:${h[2]}`, fullTs: '' };
    return { date: '', hm: s.slice(-5), fullTs: s };
  }

  function mergeOlderCandles(existing, older) {
    const map = {};
    const keyOf = c => (c.fullTs && String(c.fullTs).trim()) ? String(c.fullTs).trim() : String(c.ts || '');
    (older || []).forEach(c => {
      const tp = toIstBarParts(c.fullTs || c.ts || '');
      const norm = {
        ts: tp.hm || String(c.ts || ''),
        fullTs: tp.fullTs || '',
        o: Number(c.o), h: Number(c.h), l: Number(c.l), c: Number(c.c), v: Math.round(Number(c.v) || 0)
      };
      const k = keyOf(norm);
      if (k && !map[k]) map[k] = norm;
    });
    const prevCount = Object.keys(map).length;
    (existing || []).forEach(c => {
      const k = keyOf(c);
      if (k) map[k] = c;
    });
    const merged = Object.values(map).sort((a, b) => String(a.fullTs || a.ts).localeCompare(String(b.fullTs || b.ts)));
    return { merged, added: Math.max(0, merged.length - (existing || []).length), rawOlder: prevCount };
  }

  function setTvStatus(key, text) {
    const pill = document.getElementById('tvLoadStatus');
    if (pill && key === _tvKey) pill.textContent = text;
  }

  // "No data in this window" is different from a real failure
  function isEmptyWindow(res) {
    if (res && res.success) return !(res.candles || []).length;
    const parts = String((res && res.error) || '').split(' · ').filter(Boolean);
    return parts.length > 0 && parts.every(p => /: empty$|^No historical candles/.test(p));
  }

  async function loadOlderTvCandles(tf) {
    const key = _tvKey;
    const u = key.split('_')[0];
    if (!key || _tvBusy[key] || _tvReachedStart[key] || Date.now() < (_tvRetryAt[key] || 0)) return;
    if (!isCloudConfigured() || !TK_API.token) { setTvStatus(key, 'Sign in to Cloud Sync to load history'); return; }
    const chunkDays = tf === '5min' ? 20 : tf === '10min' || tf === '15min' ? 45 : 60;
    const shiftDay = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

    _tvBusy[key] = true;
    setTvStatus(key, `Loading older ${tf} bars…`);
    try {
      // Old cache without dates: fetch dated candles first
      if (!_tvHist[key]) {
        const fresh = await TK_API.kotakFvgCandles(u, tf);
        const list = (fresh && fresh.technicals && fresh.technicals.recentCandles) || [];
        if (!list.length || !list.every(hasFullDate)) throw new Error((fresh && fresh.error) || 'Candles have no dates');
        rememberCandles(key, list);
        if (key === _tvKey && _tvApply) _tvApply(_tvHist[key]);
      }
      // Try up to 3 windows so one empty gap does not end the history
      for (let tries = 0; tries < 3; tries++) {
        const end = _tvCursor[key] || shiftDay(_tvHist[key][0].fullTs.slice(0, 10), 1);
        const res = await TK_API.kotakBacktestCandles(u, tf, chunkDays, end);
        const empty = isEmptyWindow(res);
        if (!empty && !(res && res.success)) throw new Error((res && res.error) || 'Request failed');
        _tvCursor[key] = shiftDay(end, chunkDays + 1);
        if (empty) continue;
        const { merged, added } = mergeOlderCandles(_tvHist[key], res.candles);
        if (added <= 0) continue;
        _tvHist[key] = merged;
        if (key === _tvKey && _tvApply) _tvApply(merged); // stale symbol/timeframe is only stored
        setTvStatus(key, `${merged.length} bars · pan left for more`);
        return;
      }
      _tvReachedStart[key] = true;
      setTvStatus(key, `${_tvHist[key].length} bars · start reached`);
      if (key === _tvKey && _tvChartInst) _tvChartInst.timeScale().applyOptions({ fixLeftEdge: true });
    } catch (e) {
      _tvRetryAt[key] = Date.now() + 15000;
      setTvStatus(key, `Older bars failed: ${String(e.message || 'error').slice(0, 80)} · pan again in 15s`);
    } finally {
      _tvBusy[key] = false;
    }
  }
  function parseCandleEpochIst(raw, fallbackDate, prevMins, dayState) {
    // Returns Unix seconds shifted so Lightweight Charts (UTC axis) displays EXACT IST clock time!
    const istShift = 5.5 * 3600;
    const s = String(raw || '').trim();
    // 1) Pure numeric Unix timestamp (seconds or ms)
    if (/^\d{10,13}$/.test(s)) {
      const n = Number(s);
      return { t: Math.floor((n > 1e12 ? n / 1000 : n) + istShift), mins: null };
    }
    // 2) Full date+time string (e.g. "2027-01-01T10:30:00+05:30" or "2027-01-01 10:30:00" or "2027-01-01")
    const fullM = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (fullM) {
      const dt = fullM[1];
      const hh = Number(fullM[2] || 9);
      const mm = Number(fullM[3] || 15);
      const ss = Number(fullM[4] || 0);
      // Treat exact wall-clock date/time as UTC directly for Lightweight Charts display (no double-shift!)
      const hasTz = /[Z+-]\d{2}:?\d{2}$|Z$/i.test(s);
      const epoch = hasTz
          ? Math.floor(Date.parse(s) / 1000) + istShift
          : Math.floor(Date.UTC(Number(dt.slice(0, 4)), Number(dt.slice(5, 7)) - 1, Number(dt.slice(8, 10)), hh, mm, ss) / 1000);
      return { t: epoch, mins: hh * 60 + mm };
    }
    // 3) HH:MM only (legacy cached candles before v27): walk backward across real day breaks
    const hm = s.match(/^(\d{1,2}):(\d{2})$/);
    if (hm) {
      const hh = Number(hm[1]), mm = Number(hm[2]);
      const mins = hh * 60 + mm;
      const dStr = dayState.curDate || fallbackDate || localDay();
      return { t: Math.floor(Date.UTC(Number(dStr.slice(0, 4)), Number(dStr.slice(5, 7)) - 1, Number(dStr.slice(8, 10)), hh, mm, 0) / 1000), mins };
    }
    return { t: 0, mins: null };
  }

  function buildTvBars(candles, tf, baseDateIso) {
    const stepMap = { '5min': 300, '10min': 600, '15min': 900, '30min': 1800, '60min': 3600, 'D': 86400 };
    const step = stepMap[tf] || 900;
    const anchorDate = baseDateIso || localDay();
    const hasFull = candles.some(c => c.fullTs && /\d{4}-\d{2}-\d{2}|\d{10,13}/.test(String(c.fullTs)));

    // For legacy HH:MM-only candles, assign dates walking BACKWARD from anchorDate so 09:15..15:15 match exact IST clock!
    const assignedDates = new Array(candles.length).fill(anchorDate);
    if (!hasFull) {
      let curD = new Date(anchorDate + 'T12:00:00');
      const prevDayWeekday = dt => {
        const nd = new Date(dt.getTime() - 86400000);
        while (nd.getDay() === 0 || nd.getDay() === 6) nd.setTime(nd.getTime() - 86400000);
        return nd;
      };
      let nextMins = null;
      for (let i = candles.length - 1; i >= 0; i--) {
        const hm = String(candles[i].ts || '').match(/^(\d{1,2}):(\d{2})$/);
        const mins = hm ? (Number(hm[1]) * 60 + Number(hm[2])) : null;
        if (nextMins != null && mins != null && mins >= nextMins) {
          curD = prevDayWeekday(curD);
        }
        assignedDates[i] = localDay(curD);
        nextMins = mins;
      }
    }

    const out = [];
    let lastT = 0;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const raw = (c.fullTs && /\d{4}-\d{2}-\d{2}|\d{10,13}/.test(String(c.fullTs))) ? c.fullTs : c.ts;
      const p = parseCandleEpochIst(raw, assignedDates[i], null, { curDate: assignedDates[i] });
      let t = p.t || (lastT ? lastT + step : Math.floor(Date.now() / 1000));
      if (t <= lastT) t = lastT + step;
      lastT = t;
      out.push({
        time: t,
        open: Number(c.o),
        high: Number(c.h),
        low: Number(c.l),
        close: Number(c.c),
        volume: Math.round(Number(c.v) || 0),
        rawTs: c.ts || ''
      });
    }
    return out;
  }

  /* ===================== DAY HIGH / DAY LOW LIQUIDITY GRAB REVERSAL ANALYZER ===================== */
  function analyzeDayHLSweep(mp) {
    const tech = mp && mp.technicals;
    const spot = (mp && mp.spot) || {};
    const candles = tech && Array.isArray(tech.recentCandles) ? tech.recentCandles : [];
    const curLtp = Number(spot.ltp || (candles.length ? candles[candles.length - 1].c : 0));
    if (!curLtp) return null;
    const dayH = Number(spot.high || (candles.length ? Math.max.apply(null, candles.map(c => c.h)) : 0));
    const dayL = Number(spot.low || (candles.length ? Math.min.apply(null, candles.map(c => c.l)) : 0));
    const pdh = tech && tech.pdh ? Number(tech.pdh) : null;
    const pdl = tech && tech.pdl ? Number(tech.pdl) : null;
    const vwap = tech && tech.vwap ? Number(tech.vwap) : null;
    const mid = (dayH > dayL) ? round2((dayH + dayL) / 2) : curLtp;

    const sweeps = [];
    // 1) Scan latest 14 candles for BOTH 1-candle wick rejects AND 2-candle sweep-then-close-back reversals!
    if (candles.length >= 4) {
      const startScan = Math.max(2, candles.length - 14);
      for (let i = startScan; i < candles.length; i++) {
        const c = candles[i];
        const cp = candles[i - 1];
        const prior = candles.slice(Math.max(0, i - 18), i - 1);
        if (!prior.length) continue;
        const priorH = Math.max.apply(null, prior.map(x => x.h));
        const priorL = Math.min.apply(null, prior.map(x => x.l));
        const range = Math.max(0.1, c.h - c.l);
        const body = Math.abs(c.c - c.o);
        const upWick = c.h - Math.max(c.o, c.c);
        const dnWick = Math.min(c.o, c.c) - c.l;

        // Day High / PDH Liquidity Grab -> Reverse PE Buy (1-candle reject OR 2-candle engulf back below)
        const refHigh = (pdh && Math.abs(Math.max(c.h, cp.h) - pdh) < 45 && Math.max(c.h, cp.h) > pdh) ? pdh : priorH;
        const refHighLbl = (pdh && refHigh === pdh) ? 'PDH' : 'Day High';
        const oneBarHighGrab = (c.h > refHigh + 2 && c.c < refHigh && upWick >= range * 0.30 && upWick >= body * 0.65);
        const twoBarHighGrab = (cp.h > refHigh + 2 && c.c < refHigh - 1 && c.c < c.o && cp.c >= refHigh - 2);
        if (oneBarHighGrab || twoBarHighGrab) {
          const extH = Math.max(c.h, twoBarHighGrab ? cp.h : c.h);
          sweeps.push({
            type: 'HIGH_SWEEP', side: 'PE', idx: i, ts: c.ts || '',
            sweptLvl: round2(refHigh), sweptLbl: refHighLbl, extreme: round2(extH),
            wickPts: round2(twoBarHighGrab ? (extH - c.c) : upWick), spotSl: round2(extH + 6),
            t1: vwap && vwap < c.c - 10 ? round2(vwap) : mid,
            t2: round2(dayL),
            mode: twoBarHighGrab ? '2-bar' : '1-bar',
            note: `${refHighLbl} (${Math.round(refHigh)}) grabbed to ${Math.round(extH)} (${twoBarHighGrab ? '2-bar reclaim down' : Math.round(upWick) + 'p wick'}) → Reverse PE!`
          });
        }
        // Day Low / PDL Liquidity Grab -> Reverse CE Buy (1-candle reject OR 2-candle reclaim back above)
        const refLow = (pdl && Math.abs(Math.min(c.l, cp.l) - pdl) < 45 && Math.min(c.l, cp.l) < pdl) ? pdl : priorL;
        const refLowLbl = (pdl && refLow === pdl) ? 'PDL' : 'Day Low';
        const oneBarLowGrab = (c.l < refLow - 2 && c.c > refLow && dnWick >= range * 0.30 && dnWick >= body * 0.65);
        const twoBarLowGrab = (cp.l < refLow - 2 && c.c > refLow + 1 && c.c > c.o && cp.c <= refLow + 2);
        if (oneBarLowGrab || twoBarLowGrab) {
          const extL = Math.min(c.l, twoBarLowGrab ? cp.l : c.l);
          sweeps.push({
            type: 'LOW_SWEEP', side: 'CE', idx: i, ts: c.ts || '',
            sweptLvl: round2(refLow), sweptLbl: refLowLbl, extreme: round2(extL),
            wickPts: round2(twoBarLowGrab ? (c.c - extL) : dnWick), spotSl: round2(extL - 6),
            t1: vwap && vwap > c.c + 10 ? round2(vwap) : mid,
            t2: round2(dayH),
            mode: twoBarLowGrab ? '2-bar' : '1-bar',
            note: `${refLowLbl} (${Math.round(refLow)}) grabbed to ${Math.round(extL)} (${twoBarLowGrab ? '2-bar reclaim up' : Math.round(dnWick) + 'p wick'}) → Reverse CE!`
          });
        }
      }
    }

    // 2) Live quote fallback: if no fresh candle sweep, detect sharp bounce off today's extreme (within 35 pts of Day H/L)
    const distHigh = dayH ? round2(dayH - curLtp) : null;
    const distLow = dayL ? round2(curLtp - dayL) : null;
    const lastSweep = sweeps.length ? sweeps[sweeps.length - 1] : null;
    // STRICT freshness for bot entries: candle sweep MUST be in the last 2 bars (<=30m on 15m), never 3.5h old!
    const freshCandleSweep = (lastSweep && candles.length >= 4 && lastSweep.idx >= candles.length - 2) ? lastSweep : null;
    let active = freshCandleSweep;
    if (!active && dayH > dayL && (dayH - dayL) >= 40) {
      if (distLow != null && distLow >= 12 && distLow <= 32 && pdl && dayL <= pdl - 2 && curLtp > pdl) {
        active = {
          type: 'LOW_SWEEP', side: 'CE', idx: -1, ts: 'LIVE',
          sweptLvl: round2(pdl), sweptLbl: 'PDL+DayL', extreme: round2(dayL),
          wickPts: round2(curLtp - dayL), spotSl: round2(dayL - 6),
          t1: vwap && vwap > curLtp + 10 ? round2(vwap) : mid, t2: round2(dayH),
          note: `Live bounce off Day Low (${Math.round(dayL)}) back above PDL (${Math.round(pdl)}) → Reverse CE!`
        };
      } else if (distHigh != null && distHigh >= 12 && distHigh <= 32 && pdh && dayH >= pdh + 2 && curLtp < pdh) {
        active = {
          type: 'HIGH_SWEEP', side: 'PE', idx: -1, ts: 'LIVE',
          sweptLvl: round2(pdh), sweptLbl: 'PDH+DayH', extreme: round2(dayH),
          wickPts: round2(dayH - curLtp), spotSl: round2(dayH + 6),
          t1: vwap && vwap < curLtp - 10 ? round2(vwap) : mid, t2: round2(dayL),
          note: `Live reject off Day High (${Math.round(dayH)}) back below PDH (${Math.round(pdh)}) → Reverse PE!`
        };
      }
    }

    const sigKey = active
      ? (active.idx >= 0
          ? `hl|${active.type}|${(candles[active.idx] && candles[active.idx].fullTs) || active.ts}|${Math.round(active.sweptLvl)}`
          : `hl|LIVE_${active.type}|${mp.date || ''}|${Math.round(active.extreme)}`)
      : '';
    return {
      dayH, dayL, distHigh, distLow, pdh, pdl, curLtp,
      sweeps: sweeps.slice(-4),
      lastSweep,
      active,
      signal: active ? { side: active.side, why: active.note, sigKey } : null
    };
  }

  function drawFvgCandleCanvas(mp) {
    destroyTvChart();
    const wrap = document.getElementById('tvFvgChart');
    const tech = mp && mp.technicals;
    let candles = tech && Array.isArray(tech.recentCandles) ? tech.recentCandles : [];
    const fvgs = (tech && tech.fvgs) || { bull: [], bear: [] };
    if (!wrap || !candles.length) return;
    if (typeof LightweightCharts === 'undefined' || !LightweightCharts.createChart) {
      wrap.innerHTML = '<div class="empty" style="padding:36px"><p>Interactive chart library failed to load (check internet/CDN) — refresh once.</p></div>';
      return;
    }
    const tf = (tech && tech.interval) || ui.market.fvgTf || '15min';
    const key = `${mp.underlying || ui.market.underlying || 'NIFTY'}_${tf}`;
    candles = rememberCandles(key, candles);
    const withCandles = list => Object.assign({}, mp, { technicals: Object.assign({}, tech, { recentCandles: list }) });
    let view = withCandles(candles);
    const smc = analyzeSmc15m(view);
    let bars = buildTvBars(candles, tf, mp.date || localDay());
    _tvBars = bars;
    const hasVol = bars.some(b => b.volume > 0);
    const setters = []; // refill each series when older bars arrive
    const ov = ui.market.tvOv || (ui.market.tvOv = (function () {
      try {
        const s = JSON.parse(localStorage.getItem('tk_tv_ov_v1') || 'null');
        if (s && typeof s === 'object') return s;
      } catch (e) {}
      return { fvg: true, ema: false, vol: true, traps: false, sweeps: false, liq: false, ob: false, vwap: false };
    })());
    const isLight = document.body.classList.contains('light');
    wrap.innerHTML = '';

    const chart = LightweightCharts.createChart(wrap, {
      width: Math.max(300, wrap.clientWidth || 720),
      height: wrap.clientHeight || 440,
      layout: {
        background: { color: isLight ? '#ffffff' : '#0d1110' },
        textColor: isLight ? '#334155' : '#9aa5a0',
        fontFamily: 'Inter, sans-serif',
        fontSize: 11
      },
      grid: {
        vertLines: { color: isLight ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.045)' },
        horzLines: { color: isLight ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.045)' }
      },
      crosshair: {
        mode: LightweightCharts.CrosshairMode ? (_tvMagnet ? LightweightCharts.CrosshairMode.Magnet : LightweightCharts.CrosshairMode.Normal) : 0,
        vertLine: { labelBackgroundColor: '#1f2937' },
        horzLine: { labelBackgroundColor: '#1f2937' }
      },
      rightPriceScale: { borderColor: isLight ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.1)', scaleMargins: { top: 0.08, bottom: hasVol && ov.vol !== false ? 0.22 : 0.1 } },
      timeScale: {
        borderColor: isLight ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.1)',
        timeVisible: tf !== 'D',
        secondsVisible: false,
        rightOffset: 6,
        minBarSpacing: 1.5
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    });
    _tvChartInst = chart;
    _tvKey = key;

    // Optional Volume Histogram (bottom pane overlay, auto-skipped if index spot has 0 volume)
    if (hasVol && ov.vol !== false && chart.addHistogramSeries) {
      const volS = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: '',
        scaleMargins: { top: 0.8, bottom: 0 }
      });
      setters.push(() => volS.setData(bars.map(b => ({
        time: b.time,
        value: b.volume,
        color: b.close >= b.open ? 'rgba(34,197,94,.28)' : 'rgba(239,68,68,.28)'
      }))));
    }

    const series = chart.addCandlestickSeries({
      upColor: '#16a34a', downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#22c55e', wickDownColor: '#f87171'
    });
    _tvSeries = series;
    setters.push(() => series.setData(bars.map(b => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close }))));

    // Optional EMA 9 & EMA 21 real line series
    if (ov.ema && chart.addLineSeries) {
      {
        const s9 = chart.addLineSeries({ color: '#38bdf8', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, title: 'EMA9' });
        setters.push(() => s9.setData(calcEmaLine(bars, 9)));
      }
      {
        const s21 = chart.addLineSeries({ color: '#f59e0b', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, title: 'EMA21' });
        setters.push(() => s21.setData(calcEmaLine(bars, 21)));
      }
    }

    // Optional real intraday VWAP line series (resets every trading day!)
    if (ov.vwap && chart.addLineSeries) {
      {
        const sv = chart.addLineSeries({ color: '#eab308', lineWidth: 1.6, lineStyle: 2, priceLineVisible: false, lastValueVisible: true, title: 'VWAP' });
        setters.push(() => sv.setData(calcVwapLine(bars)));
      }
    }

    // FVG / PDH / PDL / OB Price Lines
    const addLine = (price, title, color, style, width) => {
      if (!price || isNaN(price)) return;
      try {
        series.createPriceLine({ price: Number(price), color, lineWidth: width || 1, lineStyle: style != null ? style : 2, axisLabelVisible: true, title });
      } catch (e) {}
    };
    if (ov.liq && smc) {
      if (smc.pdh) addLine(smc.pdh, 'PDH/BSL', '#f87171', 2, 1);
      if (smc.pdl) addLine(smc.pdl, 'PDL/SSL', '#34d399', 2, 1);
    }
    if (ov.fvg) {
      (fvgs.bull || []).slice(0, 1).forEach(z => {
        addLine(z.high, 'Bull FVG Hi', 'rgba(16,185,129,.85)', 2, 1);
        addLine(z.low, 'Bull FVG Lo', 'rgba(16,185,129,.85)', 2, 1);
      });
      (fvgs.bear || []).slice(0, 1).forEach(z => {
        addLine(z.high, 'Bear FVG Hi', 'rgba(239,68,68,.85)', 2, 1);
        addLine(z.low, 'Bear FVG Lo', 'rgba(239,68,68,.85)', 2, 1);
      });
    }
    if (ov.ob && smc) {
      if (smc.bullOB) addLine(smc.bullOB.low, 'Bull OB', '#06b6d4', 3, 1);
      if (smc.bearOB) addLine(smc.bearOB.high, 'Bear OB', '#a855f7', 3, 1);
    }

    // Bull Trap (BT▼), Bear Trap (BR▲) & Day H/L Liquidity Grab (DH▼ / DL▲) markers!
    setters.push(() => {
      const marks = [];
      const smc = analyzeSmc15m(view);
      if (ov.traps && smc && Array.isArray(smc.traps) && smc.traps.length) {
        smc.traps.forEach(tr => {
          const bar = bars[tr.idx];
          if (!bar) return;
          marks.push(tr.type === 'BULL_TRAP'
              ? { time: bar.time, position: 'aboveBar', color: '#ef4444', shape: 'arrowDown', text: 'BT' }
              : { time: bar.time, position: 'belowBar', color: '#10b981', shape: 'arrowUp', text: 'BR' });
        });
      }
      if (ov.sweeps) {
        const hl = analyzeDayHLSweep(view);
        if (hl && Array.isArray(hl.sweeps)) {
          hl.sweeps.forEach(sw => {
            const bar = bars[sw.idx];
            if (!bar) return;
            marks.push(sw.type === 'HIGH_SWEEP'
                ? { time: bar.time, position: 'aboveBar', color: '#f97316', shape: 'arrowDown', text: 'DH' }
                : { time: bar.time, position: 'belowBar', color: '#06b6d4', shape: 'arrowUp', text: 'DL' });
          });
        }
      }
      marks.sort((a, b) => a.time - b.time);
      try { series.setMarkers(marks); } catch (e) {}
    });

    // Live Hover OHLC + Exact IST Time Readout in HUD
    const hud = document.getElementById('tvOhlcHud');
    let barByTime = {};
    setters.push(() => { barByTime = {}; bars.forEach(b => { barByTime[b.time] = b; }); _tvBars = bars; });
    const showBar = b => {
      if (!hud || !b) return;
      const pct = b.open ? round2(((b.close - b.open) / b.open) * 100) : 0;
      const cls = b.close >= b.open ? 'txt-win' : 'txt-loss';
      const tLbl = formatTvEpochIst(b.time, tf);
      hud.innerHTML = `<b class="txt-amber">${esc(mp.underlying || 'NIFTY')} · ${esc(tf)}</b> ${tLbl ? `<small class="txt-dim">${tLbl}</small>` : ''} <span>O:<b>${b.open.toFixed(1)}</b></span> <span>H:<b class="txt-win">${b.high.toFixed(1)}</b></span> <span>L:<b class="txt-loss">${b.low.toFixed(1)}</b></span> <span>C:<b class="${cls}">${b.close.toFixed(1)}</b></span> <small class="${cls}">(${pct >= 0 ? '+' : ''}${pct}%)</small>`;
    };
    setters.forEach(fn => fn());
    showBar(bars[bars.length - 1]);
    chart.subscribeCrosshairMove(param => {
      if (!param || !param.seriesData) { showBar(bars[bars.length - 1]); return; }
      const d = param.seriesData.get(series);
      if (d) showBar(barByTime[d.time] || d);
    });

    // Restore the previous viewport for this symbol/timeframe, else show the latest ~85 bars
    const tsApi = chart.timeScale();
    const saved = _tvView[key];
    const idx = saved && !saved.live ? bars.findIndex(b => b.time >= saved.time) : -1;
    try {
      if (saved && saved.live) tsApi.setVisibleLogicalRange({ from: bars.length + saved.offset - saved.span, to: bars.length + saved.offset });
      else if (idx >= 0) tsApi.setVisibleLogicalRange({ from: idx + saved.delta, to: idx + saved.delta + saved.span });
      else if (bars.length > 90) tsApi.setVisibleLogicalRange({ from: bars.length - 85, to: bars.length + 4 });
      else tsApi.fitContent();
    } catch (e) { tsApi.fitContent(); }
    if (_tvReachedStart[key]) tsApi.applyOptions({ fixLeftEdge: true });
    setTvStatus(key, _tvBusy[key] ? `Loading older ${tf} bars…`
        : `${bars.length} bars · ${_tvReachedStart[key] ? 'start reached' : 'pan left for more'}`);

    tsApi.subscribeVisibleLogicalRangeChange(range => {
      if (!range || !bars.length) return;
      const at = Math.max(0, Math.min(bars.length - 1, Math.round(range.from)));
      _tvView[key] = { live: range.to >= bars.length - 1, offset: range.to - bars.length, span: range.to - range.from, time: bars[at].time, delta: range.from - at };
      if (range.from < 8 && tf !== 'D') loadOlderTvCandles(tf);
    });

    _tvApply = list => {
      view = withCandles(list);
      bars = buildTvBars(list, tf, mp.date || localDay());
      setters.forEach(fn => fn()); // chart is not recreated, so a drag keeps working
    };

    if (typeof ResizeObserver !== 'undefined') {
      _tvResizeObs = new ResizeObserver(() => {
        if (!wrap || !_tvChartInst) return;
        try { _tvChartInst.applyOptions({ width: Math.max(280, wrap.clientWidth), height: wrap.clientHeight || 440 }); } catch (e) {}
      });
      _tvResizeObs.observe(wrap);
    }
  }

  function renderMarketPulse(root) {
    destroyCharts();
    const today = localDay();
    if (!ui.market.data) ui.market.data = loadMpCache(ui.market.underlying || 'NIFTY');
    const mp = ui.market.data;
    const oc = mp && mp.optionChain;
    const spot = (mp && mp.spot) || {};
    const u = ui.market.underlying || 'NIFTY';
    const localHist = (state.pcrHistory && (state.pcrHistory[`${u}_${today}`] || (u === 'NIFTY' ? state.pcrHistory[today] : null))) || [];
    const hist = mergePcrHistory(localHist, (mp && mp.history) || []);
    const slNow = getIstSlotNow();
    const cur = hist[hist.length - 1] || null;
    const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
    const first = hist.length ? hist[0] : null;
    const d15 = (cur && prev) ? round2(cur.pcrOi - prev.pcrOi) : null;
    const dOpen = (cur && first && hist.length > 1) ? round2(cur.pcrOi - first.pcrOi) : null;
    const verdict = computeMarketVerdict(mp, hist);
    const chopHist = detectSidewaysChopDays(state.trades);

    root.innerHTML = `
      <div class="ph">
        <div>
          <h1>Options Desk Terminal <span class="tag accent" style="vertical-align:middle;font-size:.58rem">LIVE</span></h1>
          <p>Live <b>${esc(ui.market.underlying)}</b> Analyst Call Ticket, OI walls, Straddle decay, Option Volume Δ &amp; 15m PCR tracker${mp && mp.fetchedAt ? ` · <span class="txt-amber">Updated ${new Date(mp.fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>` : ''}.</p>
        </div>
        <div class="ph-actions">
          <div class="chips">${['NIFTY', 'BANKNIFTY'].map(u => `<button type="button" class="chip ${ui.market.underlying === u ? 'active' : ''}" onclick="TK.setMarketUnderlying('${u}')">${u}</button>`).join('')}</div>
          <label class="toggle-row" style="margin:0;padding:6px 10px"><input type="checkbox" ${ui.market.auto15m ? 'checked' : ''} onchange="TK.toggleMarketAuto(this.checked)"><span>Auto 15m</span></label>
          ${oc ? `<button type="button" class="btn" onclick="TK.openTradeGateModal()"><i class="fas fa-shield-halved txt-amber"></i> Should I Buy?</button>` : ''}
          ${oc ? `<button type="button" class="btn" onclick="TK.fillPlanFromPulse()"><i class="fas fa-compass txt-amber"></i> Fill Game Plan</button>` : ''}
          <button type="button" class="btn prim" onclick="TK.fetchMarketPulse(false)" ${ui.market.loading ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${ui.market.loading ? 'fa-spin' : ''}"></i> ${ui.market.loading ? 'Fetching…' : 'Fetch Live Pulse'}</button>
        </div>
      </div>

      ${renderTermStrip(ui.market.underlying)}
      ${(function () {
      const mTab = ui.market.tab || 'desk';
      const tabs = [
        ['desk', 'Desk', 'fa-compass'],
        ['chain', 'Strikes & Chain', 'fa-layer-group', oc && oc.chain ? oc.chain.length : ''],
        ['charts', 'Charts', 'fa-chart-area', '6'],
        ['log', 'PCR Log', 'fa-clock-rotate-left', hist.length ? String(hist.length) : '']
      ];
      return `<div class="sub-tabs" role="tablist">
          ${tabs.map(t => `<button type="button" role="tab" class="sub-tab ${mTab === t[0] ? 'on' : ''}" onclick="TK.setMarketTab('${t[0]}')"><i class="fas ${t[2]}"></i><span>${t[1]}</span>${t[3] ? `<small>${t[3]}</small>` : ''}</button>`).join('')}
          <button type="button" class="sub-tab icon-only" onclick="TK.openHotkeysModal()" title="Keyboard shortcuts"><i class="fas fa-keyboard"></i></button>
        </div>`;
    })()}
      <div class="tk-tab-pane ${(ui.market.tab || 'desk') === 'desk' ? 'on' : ''}">${renderGlobalCuesStrip()}</div>

      ${ui.market.err ? `<div class="breaker" style="margin-bottom:14px"><i class="fas fa-triangle-exclamation txt-loss"></i><div><b>Market Data Notice</b><span>${esc(ui.market.err)}</span></div></div>` : ''}
      ${mp && mp.warnings && mp.warnings.length ? `<div class="breaker warn" style="margin-bottom:14px"><i class="fas fa-circle-info txt-amber"></i><div><b>Partial Feed Warning</b><span>${esc(mp.warnings.join(' · '))}</span></div></div>` : ''}

      ${!mp ? `<div class="card" style="margin-bottom:16px">
        <div class="empty" style="padding:26px">
          <i class="fas fa-wave-square txt-amber"></i>
          <h3>No live ${esc(ui.market.underlying)} snapshot fetched yet</h3>
          <p>Click <b>Fetch Live Pulse</b> to pull Spot, Option Chain, PCR, OI Flow &amp; ATM Straddle from Kotak Neo.<br><span class="txt-dim" style="font-size:.73rem">Only needs your Kotak Access Token in <b>Kotak Neo → Edit Creds</b> + deployed <b>app-script.gs v6</b> (no static IP required).</span></p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="btn prim" onclick="TK.fetchMarketPulse(false)"><i class="fas fa-bolt"></i> Fetch Live Pulse</button>
            <button type="button" class="btn" onclick="TK.openKotakModal()"><i class="fas fa-plug-circle-bolt"></i> Kotak Neo Setup</button>
          </div>
        </div>
      </div>` : `
        <div class="tk-tab-pane ${(ui.market.tab || 'desk') === 'desk' ? 'on' : ''}">
        <div class="sig-item ${verdict.cls === 'win' ? 'ok' : verdict.cls === 'loss' ? 'stop' : 'warn'}" style="margin-bottom:14px">
          <i class="fas ${verdict.cls === 'win' ? 'fa-arrow-trend-up' : verdict.cls === 'loss' ? 'fa-arrow-trend-down' : 'fa-wave-square'}"></i>
          <div>
            <b>${esc(verdict.title)}</b>
            <span>${esc(verdict.desc)}${verdict.regime === 'SIDEWAYS' && chopHist.count ? ` · Your past ${chopHist.count} chop day(s) cost <b>${fmtINR(chopHist.totalPnl)}</b>.` : ''}</span>
          </div>
        </div>

        ${(function () {
      const tk = buildAnalystCallTicket(mp, hist);
      if (!tk) return '';
      const actLabel = tk.action === 'CE' ? 'CALL BUY (CE)' : tk.action === 'PE' ? 'PUT BUY (PE)' : tk.action === 'TRAP' ? 'TRAP — AVOID CE' : tk.action === 'ABSORB' ? 'ABSORB — AVOID PE' : 'STAND ASIDE';
      return `<div id="mpTicket" class="analyst-ticket ${tk.actionCls}">
            <div class="at-top">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="tag ${tk.actionCls}" style="font-size:.66rem;letter-spacing:.04em">${actLabel}</span>
                  <b style="font-size:.98rem">${esc(tk.setup)}</b>
                </div>
                <div class="txt-dim" style="font-size:.71rem;margin-top:3px">Multi-desk conviction: Options OI + ΔPCR + Futures + Volume + Sectors${tk.secNote ? ' · <b>' + esc(tk.secNote) + '</b>' : ''}</div>
              </div>
              <div class="at-conf">
                <span>CONFIDENCE</span>
                <b class="tabular ${tk.actionCls === 'win' ? 'txt-win' : tk.actionCls === 'loss' ? 'txt-loss' : 'txt-amber'}">${tk.conf}<small>/100</small></b>
                <div class="at-meter"><i class="${tk.actionCls}" style="width:${tk.conf}%"></i></div>
              </div>
            </div>
            ${tk.bestPick ? `<div class="at-exec">
              <div><span>Best Strike</span><b class="tabular">${esc(mp.underlying)} ${tk.bestPick.strike} ${tk.bestPick.type}</b></div>
              <div><span>Est. Entry (LTP)</span><b class="tabular">₹${tk.bestPick.entry}</b></div>
              <div><span>Opt SL (-25%)</span><b class="tabular txt-loss">₹${tk.bestPick.sl}</b></div>
              <div><span>Spot SL Level</span><b class="tabular txt-amber">${tk.spotSl ? tk.spotSl.toLocaleString('en-IN') : 'Key Swing'}</b></div>
              <div><span>Target 1 / T2</span><b class="tabular txt-win">₹${tk.bestPick.t1} / ₹${tk.bestPick.t2}</b></div>
              <div><span>Max Safe Lots</span><b class="tabular">${tk.bestPick.maxLots} lot${tk.bestPick.maxLots === 1 ? '' : 's'}</b></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
              <button type="button" class="btn sm prim" onclick="TK.openPaperWithPreset('${esc(mp.underlying)}',${tk.bestPick.strike},'${tk.bestPick.type}',${tk.bestPick.entry},${tk.bestPick.sl},${tk.bestPick.t1})"><i class="fas fa-flask"></i> Paper Buy ${tk.bestPick.strike} ${tk.bestPick.type}</button>
              <button type="button" class="btn sm" onclick="TK.openTradeGateModal('${tk.bestPick.type}',1)"><i class="fas fa-shield-halved txt-amber"></i> Check Trade Gate</button>
            </div>` : ''}
            <div class="at-checks">${tk.checks.map(c => `<span class="at-chk ${c.state}"><i class="fas ${c.state === 'ok' ? 'fa-circle-check' : c.state === 'bad' ? 'fa-circle-xmark' : 'fa-circle-minus'}"></i> ${esc(c.name)}</span>`).join('')}</div>
            <div class="txt-dim" style="font-size:.64rem;margin-top:8px">Analyst desk model from live Kotak Neo data — rule-based confluence, NOT SEBI-registered investment advice. Always honor your stop-loss.</div>
          </div>`;
    })()}

        ${(function () {
      const br = buildSmartMarketBrief(mp, hist);
      if (!br) return '';
      return `<div id="mpBrief" class="ai-brief ${br.tone}">
            <div class="pm-head" style="margin-bottom:8px">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="ico sm ${br.tone === 'win' ? 'win' : br.tone === 'loss' ? 'loss' : 'amber'}"><i class="fas fa-brain"></i></span>
                <b style="font-size:.9rem">Smart Desk Briefing</b>
                <span class="tag accent">Market + Your History</span>
              </div>
              <span class="txt-dim" style="font-size:.7rem">${esc(br.timeLabel)} IST</span>
            </div>
            <div class="ai-headline ${br.tone === 'win' ? 'txt-win' : br.tone === 'loss' ? 'txt-loss' : 'txt-amber'}">${esc(br.headline)}</div>
            <div class="ai-best"><span>BEST MOVE RIGHT NOW:</span> ${br.bestMove}</div>
            <div class="ai-cols">
              <div>
                <div class="ai-sub"><i class="fas fa-eye txt-sky"></i> What’s Actually Happening</div>
                <ul>${br.notes.map(x => `<li>${x}</li>`).join('')}</ul>
              </div>
              <div>
                <div class="ai-sub"><i class="fas fa-shield-halved txt-loss"></i> What to Avoid / Risks</div>
                <ul>${br.avoids.map(x => `<li>${x}</li>`).join('')}</ul>
              </div>
            </div>
            ${br.triggers.length ? `<div class="ai-trig">${br.triggers.map(x => `<div><i class="fas fa-crosshairs txt-amber"></i> ${x}</div>`).join('')}</div>` : ''}
          </div>`;
    })()}

        <div class="prop-kpis" style="margin-bottom:16px">
          <div class="prop-tile"><span>${esc(mp.underlying)} Spot</span><b class="tabular">${spot.ltp ? spot.ltp.toLocaleString('en-IN') : '—'}</b><small class="${spot.changePct >= 0 ? 'txt-win' : 'txt-loss'}">${spot.changePct >= 0 ? '+' : ''}${spot.changePct}% · H:${spot.high || '—'} L:${spot.low || '—'}</small></div>
          <div class="prop-tile"><span>PCR (OI) · ${esc(mp.slot)}</span><b class="tabular ${oc && oc.pcrOi >= 1.1 ? 'txt-win' : oc && oc.pcrOi <= 0.85 ? 'txt-loss' : 'txt-amber'}">${oc ? oc.pcrOi.toFixed(2) : '—'}</b><small>${d15 != null ? `<b class="${d15 >= 0 ? 'txt-win' : 'txt-loss'}">${d15 >= 0 ? '+' : ''}${d15.toFixed(2)}</b> vs 15m` : '1st slot'}${dOpen != null ? ` · ${dOpen >= 0 ? '+' : ''}${dOpen.toFixed(2)} vs open` : ''}</small></div>
          <div class="prop-tile"><span>PCR (Volume)</span><b class="tabular ${oc && (oc.atmPcrVol || oc.pcrVol) >= 1.2 ? 'txt-win' : oc && (oc.atmPcrVol || oc.pcrVol) <= 0.8 ? 'txt-loss' : ''}">${oc ? (oc.atmPcrVol ? oc.atmPcrVol.toFixed(2) : oc.pcrVol.toFixed(2)) : '—'}</b><small>${oc && oc.atmPcrVol ? `ATM±3 · All ${oc.pcrVol.toFixed(2)}` : 'Intraday activity bias'}${oc && oc.metaFuture && oc.metaFuture.buildup && oc.metaFuture.buildup !== 'NEUTRAL' ? ` · <b>${esc(oc.metaFuture.buildup)}</b>` : ''}</small></div>
          <div class="prop-tile"><span>Net OI Flow (PE−CE Δ)</span><b class="tabular ${oc && oc.netOiDiff >= 0 ? 'txt-win' : 'txt-loss'}">${oc ? fmtOI(oc.netOiDiff) : '—'}</b><small>CEΔ ${oc ? fmtOI(oc.ceOiChg) : '—'} · PEΔ ${oc ? fmtOI(oc.peOiChg) : '—'}</small></div>
          <div class="prop-tile"><span>Support / Resistance</span><b class="tabular" style="font-size:1rem">${oc ? `${oc.maxPeStrike} / ${oc.maxCeStrike}` : '—'}</b><small>Fresh walls: PE+${oc ? oc.maxPeChgStrike : '—'} · CE+${oc ? oc.maxCeChgStrike : '—'}</small></div>
          <div class="prop-tile"><span>ATM Straddle / Max Pain</span><b class="tabular txt-amber">${oc ? '±' + Math.round(oc.atmStraddle) + 'p' : '—'}</b><small>Max Pain: ${oc ? oc.maxPain : '—'} · ATM ${oc ? oc.atmStrike : '—'}</small></div>
        </div>
        </div>
      `}

      <div class="tk-tab-pane ${(ui.market.tab || 'desk') === 'chain' ? 'on' : ''}">
      ${mp ? (function () {
      const cf = buildOptionsConfluence(mp, hist);
      const tc = cf.tech;
      return `
          <div id="mpConfl" class="card" style="margin-bottom:16px;border-color:${cf.bias === 'CE' ? 'rgba(var(--win-rgb),.45)' : cf.bias === 'PE' ? 'rgba(var(--loss-rgb),.45)' : 'rgba(var(--amber-rgb),.42)'}">
            <div class="sec-h" style="margin-top:0">
              <h2><i class="fas fa-crosshairs ${cf.bias === 'CE' ? 'txt-win' : cf.bias === 'PE' ? 'txt-loss' : 'txt-amber'}"></i> Live CE / PE Confluence &amp; Strike Board</h2>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <span class="tag ${cf.bias === 'CE' ? 'win' : cf.bias === 'PE' ? 'loss' : 'amber'}">${cf.bias === 'WAIT' ? 'WAIT / NO TRADE' : 'FAVOR ' + cf.bias + ' (' + cf.conviction + ')'}</span>
                <span class="tag">Bull ${cf.bull} : Bear ${cf.bear}</span>
              </div>
            </div>
            <div class="txt-dim" style="font-size:.71rem;margin-bottom:10px">Rule-based technical + OI analysis from live Kotak data (not SEBI investment advice — always confirm on chart &amp; honor your stop-loss).</div>

            ${tc ? `<div class="wf-grid" style="margin-bottom:12px">
              <div class="wf-box"><span>EMA 9 / 21 (15m)</span><b class="${tc.emaState === 'BULLISH' ? 'txt-win' : tc.emaState === 'BEARISH' ? 'txt-loss' : 'txt-amber'} tabular">${tc.ema9 ?? '—'} / ${tc.ema21 ?? '—'}</b><small class="txt-dim">${tc.emaState}</small></div>
              <div class="wf-box"><span>RSI (14) / ATR (14)</span><b class="tabular">${tc.rsi14 ?? '—'} <span class="txt-dim" style="font-size:.78rem">/ ${tc.atr14 ? tc.atr14 + 'p' : '—'}</span></b><small class="txt-dim">15m momentum &amp; volatility</small></div>
              <div class="wf-box"><span>VWAP / ORB (30m)</span><b class="tabular" style="font-size:.95rem">${tc.vwap ?? '—'}</b><small class="txt-dim">ORB: ${tc.orbLow ?? '—'}–${tc.orbHigh ?? '—'}</small></div>
            </div>` : ''}

            ${cf.bias === 'WAIT' ? `
              <div class="sig-item warn" style="margin-bottom:12px"><i class="fas fa-hand"></i><div><b>NO TRADE / Wait for Confirmation</b><span>Live signals are split (Bull ${cf.bull} vs Bear ${cf.bear}). Taking forced CE/PE trades in chop burns premiums &amp; brokerage — wait until Spot breaks ORB / Pivot with rising OI flow.</span></div></div>
            ` : cf.picks.length ? `
              <div class="grid-3" style="margin-bottom:12px">${cf.picks.map(pk => `
                <div class="pick-card ${pk.type === 'CE' ? 'ce' : 'pe'}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <span class="tag ${pk.type === 'CE' ? 'win' : 'loss'}">${pk.type} · ${esc(pk.label)}</span>
                    ${pk.iv ? `<small class="txt-dim">IV ${Number(pk.iv).toFixed(1)}%</small>` : ''}
                  </div>
                  <b class="tabular" style="font-size:1.18rem;margin:6px 0 4px">${esc(mp.underlying)} ${pk.strike} ${pk.type}</b>
                  <div class="pick-rows">
                    <div><span>Est. Entry (LTP)</span><b class="tabular">₹${pk.entry}</b></div>
                    <div><span>Suggested SL (-25%)</span><b class="tabular txt-loss">₹${pk.sl}</b></div>
                    <div><span>Target 1 (1:1.5)</span><b class="tabular txt-win">₹${pk.t1}</b></div>
                    <div><span>Target 2 (1:2.5)</span><b class="tabular txt-win">₹${pk.t2}</b></div>
                  </div>
                  <div class="txt-dim" style="font-size:.67rem;margin:6px 0">Max lots for daily risk cap: <b>${pk.maxLots} lot${pk.maxLots === 1 ? '' : 's'}</b> (${pk.maxLots * pk.lot} qty) · OI Δ: ${fmtOI(pk.oiChg)}</div>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn sm prim" style="flex:1;justify-content:center" onclick="TK.openPaperWithPreset('${esc(mp.underlying)}',${pk.strike},'${pk.type}',${pk.entry},${pk.sl},${pk.t1})"><i class="fas fa-flask"></i> Paper Buy</button>
                    <button type="button" class="btn sm" style="flex:1;justify-content:center" onclick="TK.prefillSuggestedTrade('${esc(mp.underlying)}',${pk.strike},'${pk.type}',${pk.entry},${pk.lot},${pk.sl},${pk.t1})"><i class="fas fa-plus"></i> Log Real</button>
                  </div>
                </div>`).join('')}
              </div>
            ` : ''}

            <div class="cf-grid">${cf.factors.map(f => `<div class="cf-row"><span class="cf-name">${esc(f.name)}</span><b class="tabular">${esc(f.val)}</b><span class="tag ${f.vote === 'CE' ? 'win' : f.vote === 'PE' ? 'loss' : 'amber'}" style="font-size:.58rem">${f.vote === 'WAIT' ? 'WAIT' : f.vote}</span><small class="txt-dim">${esc(f.note)}</small></div>`).join('')}</div>
          </div>
        `;
    })() : ''}
      </div>

      <div class="tk-tab-pane ${(ui.market.tab || 'desk') === 'charts' ? 'on' : ''}">
      ${(function () {
      const tech = mp && mp.technicals;
      const fv = tech && tech.fvgs;
      const tf = ui.market.fvgTf || (tech && tech.interval) || '15min';
      const allZones = fv ? (fv.bull || []).concat(fv.bear || []) : [];
      const tfOpts = [['5min', '5m'], ['10min', '10m'], ['15min', '15m'], ['30min', '30m'], ['60min', '1h'], ['D', '1D']];
      return `<div class="card" style="margin-bottom:16px">
          <div class="sec-h" style="margin-top:0">
            <h2><i class="fas fa-chart-simple txt-amber"></i> ${esc(tf)} Candles &amp; Fair Value Gaps (FVG)</h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <div class="chips">${tfOpts.map(o => `<button type="button" class="chip ${tf === o[0] ? 'active' : ''}" ${ui.market.fvgLoading ? 'disabled' : ''} onclick="TK.setFvgTf('${o[0]}')">${o[1]}</button>`).join('')}</div>
              ${ui.market.fvgLoading ? `<span class="tag amber"><i class="fas fa-spinner fa-spin"></i> Loading</span>` : fv && fv.activeHit ? `<span class="tag ${fv.activeHit.type === 'BULL' ? 'win' : 'loss'}">${fv.activeHit.type} FVG RETEST</span>` : `<span class="tag">${fv ? allZones.length + ' open zone(s)' : 'Need v25 candles'}</span>`}
            </div>
          </div>
          ${tech && tech.recentCandles && tech.recentCandles.length ? `
            ${fv && fv.activeHit ? `<div class="sig-item ${fv.activeHit.type === 'BULL' ? 'ok' : 'stop'}" style="margin-bottom:10px"><i class="fas fa-crosshairs"></i><div><b>${fv.activeHit.type === 'BULL' ? 'Bullish FVG Retest — Watch CE Bounce!' : 'Bearish FVG Retest — Watch PE Rejection!'}</b><span>${esc(fv.activeHit.note)}</span></div></div>` : ''}
            <div id="tvWrap" class="tv-wrap ${ui.market.tvFull ? 'tv-full' : ''}">
              <div class="tv-hud">
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                  <div id="tvOhlcHud" class="tv-ohlc">Hover candles for OHLC · Drag left for older history · Scroll/pinch to zoom</div>
                  <span id="tvLoadStatus" class="tag" style="font-size:.55rem">${(tech && tech.recentCandles) ? tech.recentCandles.length + ' bars' : ''}</span>
                </div>
                <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">
                  ${(function(){const ov=ui.market.tvOv||(function(){try{const s=JSON.parse(localStorage.getItem('tk_tv_ov_v1')||'null');if(s&&typeof s==='object')return s;}catch(e){}return{fvg:true,ema:false,vol:true,traps:false,sweeps:false,liq:false,ob:false,vwap:false};})();return `<button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.setTvPreset('none')" title="Clean candles only">Clean</button>` + [['fvg','FVG'],['ema','EMA'],['traps','Traps'],['sweeps','H/L Sweep'],['liq','PDH/PDL'],['ob','OB'],['vwap','VWAP']].map(x=>`<button type="button" class="chip ${ov[x[0]]?'active':''}" style="padding:2px 7px;font-size:.62rem" onclick="TK.toggleTvOv('${x[0]}')">${x[1]}</button>`).join('') + `<button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.setTvPreset('all')" title="Show all indicators">All</button>`;})()}
                  <button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.zoomTvChart(-1)" title="Zoom out">−</button>
                  <button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.zoomTvChart(1)" title="Zoom in">+</button>
                  <button type="button" class="chip ${_tvMagnet ? 'active' : ''}" style="padding:2px 7px;font-size:.62rem" onclick="TK.toggleTvMagnet()" title="Snap crosshair to OHLC">Mag</button>
                  <button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.scrollTvLive()" title="Jump to latest candle">↦ Live</button>
                  <button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.fitTvChart()" title="Fit all loaded bars"><i class="fas fa-compress"></i> Fit</button>
                  <button type="button" class="chip" style="padding:2px 7px;font-size:.62rem" onclick="TK.toggleTvFull()" title="Toggle fullscreen"><i class="fas ${ui.market.tvFull ? 'fa-minimize' : 'fa-maximize'}"></i></button>
                </div>
              </div>
              <div id="tvFvgChart" class="tv-box"></div>
            </div>
            ${(function () {
        const smc = analyzeSmc15m(mp);
        if (!smc) return '';
        return `<div class="smc-plan-box">
                <div class="pm-head" style="margin-bottom:8px">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span class="tag ${smc.biasCls}">${esc(smc.structure.replace('_', ' '))}</span>
                    <b style="font-size:.86rem">${esc(smc.headline)}</b>
                  </div>
                  <button type="button" class="btn sm prim" onclick="TK.copySmcToNextDayPlan()"><i class="fas fa-compass"></i> Save to ${esc(smc.nextDay)} Plan</button>
                </div>
                <div class="grid-2" style="gap:10px">
                  <div class="pick-card ce" style="padding:10px">
                    <b class="txt-win" style="font-size:.8rem">Next-Day CE Sniper Plan (Bullish)</b>
                    <div class="pick-rows" style="margin-top:6px">
                      <div><span>Entry Zone</span><b class="tabular">${smc.cePlan.zone.low}–${smc.cePlan.zone.high}</b></div>
                      <div><span>Spot SL</span><b class="tabular txt-loss">${smc.cePlan.sl}</b></div>
                      <div><span>TP1 (BSL)</span><b class="tabular txt-win">${smc.cePlan.t1}</b></div>
                      <div><span>TP2 (Ext)</span><b class="tabular txt-win">${smc.cePlan.t2}</b></div>
                    </div>
                    <small class="txt-dim" style="margin-top:5px">${esc(smc.cePlan.zone.src)} · Wait for Bear-Trap reclaim / green wick!</small>
                  </div>
                  <div class="pick-card pe" style="padding:10px">
                    <b class="txt-loss" style="font-size:.8rem">Next-Day PE Sniper Plan (Bearish)</b>
                    <div class="pick-rows" style="margin-top:6px">
                      <div><span>Entry Zone</span><b class="tabular">${smc.pePlan.zone.low}–${smc.pePlan.zone.high}</b></div>
                      <div><span>Spot SL</span><b class="tabular txt-loss">${smc.pePlan.sl}</b></div>
                      <div><span>TP1 (SSL)</span><b class="tabular txt-win">${smc.pePlan.t1}</b></div>
                      <div><span>TP2 (Ext)</span><b class="tabular txt-win">${smc.pePlan.t2}</b></div>
                    </div>
                    <small class="txt-dim" style="margin-top:5px">${esc(smc.pePlan.zone.src)} · Wait for Bull-Trap reject / red wick!</small>
                  </div>
                </div>
                <div class="txt-dim" style="font-size:.66rem;margin-top:8px">Chart legend: <b>Green Box</b>=Bull FVG · <b>Red Box</b>=Bear FVG · <b>BT▼</b>=Bull Trap · <b>BR▲</b>=Bear Trap · <b>PDH/PDL</b>=Liquidity · <b>Dashed Cyan/Purple</b>=Order Blocks.</div>
                ${smc.traps.length ? `<div style="margin-top:8px;display:grid;gap:4px">${smc.traps.slice(-3).reverse().map(t => `<div style="font-size:.71rem"><span class="tag ${t.type === 'BEAR_TRAP' ? 'win' : 'loss'}" style="font-size:.55rem">${t.type === 'BEAR_TRAP' ? 'BEAR TRAP (CE)' : 'BULL TRAP (PE)'}</span> ${esc(t.note)} <small class="txt-dim">(${esc(t.ts)})</small></div>`).join('')}</div>` : ''}
              </div>`;
      })()}
            ${(function () {
        const hl = analyzeDayHLSweep(mp);
        if (!hl) return '';
        const a = hl.active;
        return `<div class="smc-plan-box" style="margin-top:8px;border-color:${a ? (a.side === 'CE' ? 'rgba(var(--win-rgb),.45)' : 'rgba(var(--loss-rgb),.45)') : 'var(--line-s)'}">
                <div class="pm-head" style="margin-bottom:6px">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span class="tag ${a ? (a.side === 'CE' ? 'win' : 'loss') : 'amber'}">${a ? (a.side === 'CE' ? 'DAY LOW GRAB → CE' : 'DAY HIGH GRAB → PE') : 'WATCHING DAY H/L'}</span>
                    <b style="font-size:.82rem">Day High / Low Liquidity Grab Reversal</b>
                  </div>
                  <span class="txt-dim tabular" style="font-size:.69rem">DH: ${Math.round(hl.dayH || 0)} (${hl.distHigh != null ? hl.distHigh.toFixed(0) + 'p away' : '—'}) · DL: ${Math.round(hl.dayL || 0)} (${hl.distLow != null ? hl.distLow.toFixed(0) + 'p away' : '—'})</span>
                </div>
                ${a ? `<div style="font-size:.76rem;margin-bottom:6px">${esc(a.note)}</div>
                  <div class="pick-rows" style="grid-template-columns:repeat(4,minmax(0,1fr))">
                    <div><span>Swept Level</span><b class="tabular">${esc(a.sweptLbl)} ${a.sweptLvl}</b></div>
                    <div><span>Wick Grab</span><b class="tabular txt-amber">${a.wickPts} pts</b></div>
                    <div><span>Spot SL</span><b class="tabular txt-loss">${a.spotSl}</b></div>
                    <div><span>Rev Target</span><b class="tabular txt-win">${a.t1} / ${a.t2}</b></div>
                  </div>` : `<div class="txt-dim" style="font-size:.73rem">No 1-bar wick reject or 2-bar sweep-and-close-back grab of Day H/L or PDH/PDL in the last 14 candles. Bot #7 waits for liquidity grabs before reversing.</div>`}
              </div>`;
      })()}
            ${allZones.length ? `<div class="tbl-wrap"><table class="tbl">
              <thead><tr><th>Type</th><th style="text-align:right">Zone Range</th><th style="text-align:right">Gap Size</th><th>Status</th><th>Formed</th></tr></thead>
              <tbody>${allZones.map(z => `<tr>
                <td><span class="tag ${z.type === 'BULL' ? 'win' : 'loss'}" style="font-size:.58rem">${z.type === 'BULL' ? 'BULL FVG (CE)' : 'BEAR FVG (PE)'}</span></td>
                <td style="text-align:right" class="tabular"><b>${z.low} – ${z.high}</b></td>
                <td style="text-align:right" class="tabular">${z.size} pts</td>
                <td><span class="tag ${z.status === 'OPEN' ? 'amber' : ''}" style="font-size:.56rem">${esc(z.status)}</span></td>
                <td class="txt-dim tabular"><small>${esc((z.ts || '').slice(5, 16).replace('T', ' '))}</small></td>
              </tr>`).join('')}</tbody>
            </table></div>` : `<div class="txt-dim" style="font-size:.75rem">No unmitigated FVGs (min ${fv ? fv.minGap : 8} pts) on the current <b>${esc(tf)}</b> chart.</div>`}
          ` : `<div class="empty" style="padding:20px">${ui.market.fvgErr ? `<p class="txt-loss" style="font-weight:700;margin-bottom:6px">${esc(ui.market.fvgErr)}</p><p class="txt-dim" style="font-size:.73rem">Share this exact message so I can fix the Kotak historical endpoint immediately.</p>` : `<p>Deploy <b>app-script.gs v25</b> and click a timeframe chip (<b>5m / 15m / 1h / 1D</b>) or <b>Fetch Live Pulse</b> to draw real candlesticks with shaded Bullish (green) &amp; Bearish (red) FVG zones.</p>`}</div>`}
        </div>`;
    })()}
      ${oc && oc.chain && oc.chain.length ? `
        <div id="mpCharts" class="grid-2" style="margin-bottom:16px">
          <div class="card">
            <div class="sec-h" style="margin-top:0"><h2>OI Build-Up Profile (ATM ± 8)</h2><span class="tag amber">SPOT &amp; MP Lines</span></div>
            <div class="chart-box sm"><canvas id="oiWallChart"></canvas></div>
          </div>
          <div class="card">
            <div class="sec-h" style="margin-top:0"><h2>Fresh Intraday OI Δ (Today)</h2><span class="tag">Writing vs Unwinding</span></div>
            <div class="chart-box sm"><canvas id="oiChgChart"></canvas></div>
          </div>
        </div>
      ` : ''}

      <div class="grid-2" style="margin-bottom:16px">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>15-Min PCR vs ${esc(ui.market.underlying)} Spot</h2><span class="tag">${hist.length} bar(s) · Next ${esc(slNow.nextSlot)}</span></div>
          ${hist.length ? `<div class="chart-box sm"><canvas id="pcrChart"></canvas></div><div class="txt-dim" style="font-size:.66rem;margin-top:5px">1 entry per 15m IST slot (refreshes inside <b>${esc(slNow.slot)}</b> update that bar). ${ui.market.auto15m ? '<b>Auto 15m ON</b> (logs at slot rollover while tab is open).' : 'Turn <b>Auto 15m ON</b> or run <code>setupPcr15MinTrigger()</code> for background logging.'}</div>` : `<div class="empty" style="padding:26px"><p>Each 15-min snapshot builds your intraday PCR curve here.</p></div>`}
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>ATM Straddle Decay (Theta Watch)</h2><span class="tag">${oc && oc.atmStraddle ? '±' + Math.round(oc.atmStraddle) + 'p' : '—'}</span></div>
          ${hist.some(h => h.atmStraddle > 0) ? `<div class="chart-box sm"><canvas id="straddleChart"></canvas></div>` : `<div class="empty" style="padding:26px"><p>Falling straddle price warns buyers of IV/theta crush.</p></div>`}
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>15-Min CE vs PE Option Volume Δ</h2><span class="tag">Burst Detector</span></div>
          ${hist.length >= 2 ? `<div class="chart-box sm"><canvas id="volDeltaChart"></canvas></div>` : `<div class="empty" style="padding:24px"><p>Logs fresh Call vs Put volume spikes after 2+ snapshots.</p></div>`}
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>IV Skew / Smile Curve</h2><span class="tag">${oc && oc.avgAtmIv ? 'ATM ' + oc.avgAtmIv + '%' : 'Live'}</span></div>
          ${(oc && oc.chain && oc.chain.some(r => (r.ce.iv || 0) > 0 || (r.pe.iv || 0) > 0)) ? `<div class="chart-box sm"><canvas id="ivSmileChart"></canvas></div>` : `<div class="empty" style="padding:24px"><p>Kotak did not return non-zero Greeks/IV on this expiry snapshot.</p></div>`}
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="sec-h" style="margin-top:0"><h2>Intraday Pivots &amp; Straddle Range</h2></div>
        ${mp && mp.pivots ? `
          <div class="yr-meta" style="margin-bottom:10px">
            <div><span>Pivot (P)</span><b class="tabular">${mp.pivots.p}</b></div>
            <div><span>R1 / R2</span><b class="tabular txt-loss">${mp.pivots.r1} / ${mp.pivots.r2}</b></div>
            <div><span>S1 / S2</span><b class="tabular txt-win">${mp.pivots.s1} / ${mp.pivots.s2}</b></div>
            <div><span>Expected Range</span><b class="tabular txt-amber">${oc && spot.ltp ? Math.round(spot.ltp - oc.atmStraddle) + ' – ' + Math.round(spot.ltp + oc.atmStraddle) : '—'}</b></div>
          </div>
        ` : ''}
        <div class="ins-item"><span class="ico sm sky"><i class="fas fa-clock"></i></span><div><b>Background 15-Min Recording (Optional)</b><span>In Apps Script editor, run <code>setupPcr15MinTrigger()</code> once to log NIFTY PCR every 15 min (Mon–Fri 09:15–15:35 IST) even while your browser is closed!</span></div></div>
      </div>
      </div>

      <div class="tk-tab-pane ${(ui.market.tab || 'desk') === 'log' ? 'on' : ''}">
      <div class="grid-2" style="margin-bottom:16px">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Today vs Previous Day PCR</h2><span class="tag">${(function(){var md=getMultiDayPcrData(ui.market.underlying);return md.prevDay?md.prevDay.date:md.totalSavedDays+' day(s)';})()}</span></div>
          ${(function(){var md=getMultiDayPcrData(ui.market.underlying);return md.prevDay && hist.length ? `<div class="chart-box sm"><canvas id="pcrCompareChart"></canvas></div>` : `<div class="empty" style="padding:20px"><p>Collects automatically across trading days — once 2+ days are saved, today’s PCR curve overlays directly over yesterday’s.</p></div>`;})()}
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Your P&amp;L by PCR Regime</h2><span class="tag">Personal Backtest</span></div>
          ${(function(){
      const md = getMultiDayPcrData(ui.market.underlying);
      const rows = [md.buckets.bull, md.buckets.chop, md.buckets.bear];
      const any = rows.some(r => r.days > 0);
      if (!any) return `<div class="empty" style="padding:20px"><p>As you log trades alongside saved PCR days, this shows exactly how you perform on <b>Bullish</b>, <b>Chop</b>, and <b>Bearish</b> PCR days.</p></div>`;
      return rows.map(r => `<div class="row-item" style="padding:9px 11px"><div class="ri-m"><b>${r.label}</b><small>${r.days} day(s) · ${r.trades} trade(s)</small></div><b class="tabular ${r.days ? (r.net >= 0 ? 'txt-win' : 'txt-loss') : 'txt-dim'}">${r.days ? fmtINR(r.net, true) : '—'}</b></div>`).join('');
    })()}
        </div>
      </div>

      <div id="mpLog" class="card" style="margin-bottom:16px">
        <div class="sec-h" style="margin-top:0"><h2>15-Minute PCR &amp; Volume Log</h2><span class="txt-dim" style="font-size:.72rem">Compares every 15m slot vs previous PCR &amp; option volume</span></div>
        ${hist.length ? `<div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Time</th><th style="text-align:right">Spot</th><th style="text-align:right">PCR (OI)</th><th style="text-align:right">Δ PCR (15m)</th><th style="text-align:right">PCR (Vol)</th><th style="text-align:right">Δ CE / PE Vol</th><th style="text-align:right">Net OI Flow</th><th>Signal</th></tr></thead>
          <tbody>${hist.slice().reverse().map((h, i, arr) => {
      const p = arr[i + 1] || null;
      const d = p ? round2(h.pcrOi - p.pcrOi) : null;
      const mv = classifyPcrMove(h, p);
      const dCeV = (p && h.ceVol && p.ceVol && h.ceVol >= p.ceVol) ? (h.ceVol - p.ceVol) : null;
      const dPeV = (p && h.peVol && p.peVol && h.peVol >= p.peVol) ? (h.peVol - p.peVol) : null;
      const vHtml = (dCeV != null || dPeV != null)
          ? `<span class="${(dPeV || 0) > (dCeV || 0) * 1.12 ? 'txt-win' : (dCeV || 0) > (dPeV || 0) * 1.12 ? 'txt-loss' : 'txt-dim'}">P:${fmtOI(dPeV || 0)} · C:${fmtOI(dCeV || 0)}</span>`
          : `<span class="txt-dim">—</span>`;
      return `<tr>
              <td class="tabular"><b>${esc(h.slot)}</b></td>
              <td style="text-align:right" class="tabular">${h.spot ? h.spot.toLocaleString('en-IN') : '—'}</td>
              <td style="text-align:right;font-weight:800" class="tabular">${Number(h.pcrOi).toFixed(2)}</td>
              <td style="text-align:right;font-weight:700" class="tabular ${d == null ? 'txt-dim' : d > 0 ? 'txt-win' : d < 0 ? 'txt-loss' : ''}">${d == null ? '—' : (d >= 0 ? '+' : '') + d.toFixed(2)}</td>
              <td style="text-align:right" class="tabular txt-dim">${Number(h.atmPcrVol || h.pcrVol || 0).toFixed(2)}</td>
              <td style="text-align:right;font-size:.71rem" class="tabular">${vHtml}</td>
              <td style="text-align:right" class="tabular ${h.netOiDiff >= 0 ? 'txt-win' : 'txt-loss'}">${fmtOI(h.netOiDiff)}</td>
              <td><span class="tag ${mv.cls}">${esc(mv.label)}</span></td>
            </tr>`;
    }).join('')}</tbody>
        </table></div>` : `<div class="empty" style="padding:20px"><p>No 15-min PCR readings saved today yet. Click <b>Fetch Live Pulse</b> to log your first slot.</p></div>`}
      </div>
      </div>

      <div class="tk-tab-pane ${(ui.market.tab || 'desk') === 'chain' ? 'on' : ''}">
      ${oc && oc.chain && oc.chain.length ? `<div id="mpChain" class="card">
        <div class="sec-h" style="margin-top:0"><h2>ATM ± 8 Option Chain (OI Walls)</h2><span class="tag amber">ATM ${oc.atmStrike}</span></div>
        ${(function () {
      const maxOi = Math.max(1, ...oc.chain.map(r => Math.max(r.ce.oi || 0, r.pe.oi || 0)));
      return `<div class="tbl-wrap"><table class="tbl">
            <thead><tr><th style="text-align:right">CE LTP</th><th style="text-align:right">CE OI Δ</th><th>CE OI</th><th style="text-align:center">Strike</th><th>PE OI</th><th>PE OI Δ</th><th>PE LTP</th></tr></thead>
            <tbody>${oc.chain.map(r => {
        const isAtm = r.strike === oc.atmStrike;
        const ceW = Math.round(((r.ce.oi || 0) / maxOi) * 100);
        const peW = Math.round(((r.pe.oi || 0) / maxOi) * 100);
        return `<tr class="${isAtm ? 'atm-row' : ''}">
                <td style="text-align:right" class="tabular">${r.ce.ltp ? '₹' + r.ce.ltp : '—'}</td>
                <td style="text-align:right" class="tabular ${r.ce.oiChg > 0 ? 'txt-loss' : 'txt-win'}">${fmtOI(r.ce.oiChg)}</td>
                <td style="min-width:110px"><div class="oi-bar ce"><i style="width:${ceW}%"></i><span>${fmtOI(r.ce.oi)}</span></div></td>
                <td style="text-align:center;font-weight:800" class="tabular">${r.strike}${r.strike === oc.maxCeStrike ? ' <small class="txt-loss">R</small>' : r.strike === oc.maxPeStrike ? ' <small class="txt-win">S</small>' : ''}</td>
                <td style="min-width:110px"><div class="oi-bar pe"><i style="width:${peW}%"></i><span>${fmtOI(r.pe.oi)}</span></div></td>
                <td class="tabular ${r.pe.oiChg > 0 ? 'txt-win' : 'txt-loss'}">${fmtOI(r.pe.oiChg)}</td>
                <td class="tabular">${r.pe.ltp ? '₹' + r.pe.ltp : '—'}</td>
              </tr>`;
      }).join('')}</tbody>
          </table></div>`;
    })()}
      </div>` : ''}</div>`;
    const _mTab = ui.market.tab || 'desk';
    if (_mTab === 'charts') {
      if (hist.length) drawPcrChart(hist);
      drawPulseTerminalCharts(mp, hist);
      drawFvgCandleCanvas(mp);
    } else if (_mTab === 'log') {
      const _md = getMultiDayPcrData(ui.market.underlying);
      if (_md.prevDay && hist.length) drawPcrCompareChart(hist, _md.prevDay);
    }
  }

  /* ===================== INDEX MOVERS: NIFTY 50 & BANKNIFTY PULLERS / DRAGGERS ===================== */
  async function fetchIndexMovers(silent) {
    if (!isCloudConfigured() || !TK_API.token) {
      if (!silent) toast('Connect Cloud Sync first (uses app-script.gs v15).', 'loss');
      return false;
    }
    if (ui.movers.loading) return false;
    ui.movers.loading = true; ui.movers.err = '';
    if (!silent && ui.view === 'movers') renderIndexMovers(document.getElementById('viewRoot'));
    try {
      const idx = ui.movers.index || 'NIFTY';
      const mode = ui.movers.mode || 'fast';
      const res = await TK_API.kotakIndexMovers(idx, mode);
      if (!res || !res.success) {
        ui.movers.err = (res && res.error) || 'Could not fetch Index Movers (deploy app-script.gs v19).';
        if (!silent) toast(ui.movers.err, 'loss');
        return false;
      }
      ui.movers.data = res;
      saveMvCache(idx, res);
      recordMvTrend(idx, res);
      recordHwSnapshot(idx, res);
      updateLiveDocTitle();
      if (!silent) {
        const fl = detectHeavyweightFlips(idx, res);
        const fB = fl ? fl.rows.filter(r => r.status === 'FLIP_BULL').map(r => r.symbol) : [];
        const fR = fl ? fl.rows.filter(r => r.status === 'FLIP_BEAR').map(r => r.symbol) : [];
        if (fB.length) { playDeskChime('bull'); toast(`Flip Alert ↑: ${fB.join(', ')} turned BEAR → BULL!`, 'win'); }
        else if (fR.length) { playDeskChime('bear'); toast(`Flip Alert ↓: ${fR.join(', ')} turned BULL → BEAR!`, 'loss'); }
        else toast(`${idx === 'BANKNIFTY' ? 'BANKNIFTY' : 'NIFTY 50'} movers updated!`, 'win');
      }
      return true;
    } catch (e) {
      ui.movers.err = e.message || 'Index Movers fetch failed';
      if (!silent) toast(ui.movers.err, 'loss');
      return false;
    } finally {
      ui.movers.loading = false;
      if (ui.view === 'movers') renderIndexMovers(document.getElementById('viewRoot'));
    }
  }

  async function fetchNewsCatalysts(queryArg) {
    const q = String(queryArg || ui.movers.newsQuery || ui.movers.index || 'NIFTY').trim().toUpperCase();
    ui.movers.newsQuery = q;
    if (!isCloudConfigured() || !TK_API.token) {
      toast('Connect Cloud Sync first (uses app-script.gs v16).', 'loss');
      return false;
    }
    ui.movers.newsLoading = true; ui.movers.newsErr = '';
    if (ui.view === 'movers') renderIndexMovers(document.getElementById('viewRoot'));
    try {
      const res = await TK_API.kotakNewsCatalysts(q);
      if (!res || !res.success) {
        ui.movers.newsErr = (res && res.error) || 'Could not load news (deploy app-script.gs v16).';
        return false;
      }
      ui.movers.newsData = res;
      return true;
    } catch (e) {
      ui.movers.newsErr = e.message || 'News fetch failed';
      return false;
    } finally {
      ui.movers.newsLoading = false;
      if (ui.view === 'movers') renderIndexMovers(document.getElementById('viewRoot'));
    }
  }

  async function openStockNewsModal(symbol) {
    const sym = String(symbol || 'NIFTY').toUpperCase();
    openModal(`<div class="modal-head"><h2><i class="fas fa-newspaper txt-amber"></i> ${esc(sym)} — News &amp; Results Catalysts</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div><div class="empty" style="padding:26px"><i class="fas fa-spinner fa-spin txt-amber"></i><p>Scanning latest headlines &amp; earnings for <b>${esc(sym)}</b>…</p></div>`);
    if (!isCloudConfigured() || !TK_API.token) {
      openModal(`<div class="modal-head"><h2><i class="fas fa-newspaper txt-amber"></i> ${esc(sym)} News</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div><p class="txt-dim">Connect Cloud Sync (with <code>app-script.gs</code> v16) to load live news &amp; results.</p>`);
      return;
    }
    try {
      const res = await TK_API.kotakNewsCatalysts(sym);
      if (!res || !res.success) throw new Error((res && res.error) || 'Failed (deploy app-script.gs v16)');
      openModal(`<div class="modal-head"><div><h2><i class="fas fa-newspaper txt-amber"></i> ${esc(sym)} — Live Catalysts</h2><div class="txt-dim" style="font-size:.73rem">${res.counts.total} headline(s) · Tone: <b class="${res.tone === 'BULLISH' ? 'txt-win' : res.tone === 'BEARISH' ? 'txt-loss' : 'txt-amber'}">${res.tone}</b> · Results hits: <b>${res.counts.results}</b></div></div><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
        <div class="hol-list" style="max-height:58vh">${res.items.length ? res.items.map(it => `<a class="news-item ${it.bias.toLowerCase()}" href="${esc(it.link)}" target="_blank" rel="noopener">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:4px">
            <span class="tag ${it.bias === 'BULLISH' ? 'win' : it.bias === 'BEARISH' ? 'loss' : ''}" style="font-size:.56rem">${esc(it.bias)}</span>
            <span class="tag amber" style="font-size:.56rem">${esc(it.category)}</span>
            ${it.source ? `<small class="txt-dim">${esc(it.source)}</small>` : ''}
          </div>
          <b>${esc(it.title)}</b>
        </a>`).join('') : '<div class="empty" style="padding:20px"><p>No major headlines in the last 3 days.</p></div>'}</div>
        <div class="modal-foot"><button type="button" class="btn prim" onclick="TK.closeModal()">Close</button></div>`);
    } catch (e) {
      openModal(`<div class="modal-head"><h2><i class="fas fa-newspaper txt-loss"></i> ${esc(sym)} News Error</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div><p class="txt-dim">${esc(e.message || e)}</p><div class="modal-foot"><button type="button" class="btn prim" onclick="TK.closeModal()">Close</button></div>`);
    }
  }

  function volSigBadge(sig) {
    if (sig === 'BUY VOL') return '<span class="tag win" style="font-size:.55rem">BUY VOL</span>';
    if (sig === 'SELL VOL') return '<span class="tag loss" style="font-size:.55rem">SELL VOL</span>';
    if (sig === 'ABSORB') return '<span class="tag win" style="font-size:.55rem" title="Red day, yet trading near highs on turnover — dip buying!">ABSORB ↑</span>';
    if (sig === 'REJECT') return '<span class="tag loss" style="font-size:.55rem" title="Green day, yet pushed down near lows on turnover — selling!">REJECT ↓</span>';
    return '<span class="tag" style="font-size:.55rem">FLAT</span>';
  }

  function sortPdList(list, col, dir, isDrag) {
    const mul = dir === 'asc' ? 1 : -1;
    return list.slice().sort((a, b) => {
      if (col === 'sym') return mul * a.symbol.localeCompare(b.symbol);
      if (col === 'rate') return mul * ((a.ltp || 0) - (b.ltp || 0));
      if (col === 'chg') return mul * ((a.pChange || 0) - (b.pChange || 0));
      // W Point: by default Pullers highest +pts first, Draggers most-negative -pts first
      if (isDrag && dir === 'desc') return (a.pts || 0) - (b.pts || 0);
      return mul * ((a.pts || 0) - (b.pts || 0));
    });
  }
  function buildPdGaugeSvg(adv, dec, pullPts, dragPts) {
    const total = Math.max(1, (adv || 0) + (dec || 0));
    const advFrac = Math.max(0.03, Math.min(0.97, (adv || 0) / total));
    const cx = 170, cy = 158, r = 110;
    const angle = Math.PI * (1 - advFrac); // PI (left) -> 0 (right)
    const mx = cx + r * Math.cos(angle);
    const my = cy - r * Math.sin(angle);
    // Label midpoints along left (green) and right (red) arcs
    const lAng = Math.PI * (1 - advFrac * 0.5);
    const rAng = Math.PI * ((1 - advFrac) * 0.5);
    const lx = cx + r * Math.cos(lAng), ly = cy - r * Math.sin(lAng);
    const rx = cx + r * Math.cos(rAng), ry = cy - r * Math.sin(rAng);
    return `<svg viewBox="0 0 340 176" class="pd-gauge-svg" role="img" aria-label="Pullers ${adv} vs Draggers ${dec}">
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${mx.toFixed(2)} ${my.toFixed(2)}" fill="none" stroke="#16a34a" stroke-width="58" stroke-linecap="butt">
        <title>Pullers: ${adv} stocks (+${Number(pullPts || 0).toFixed(1)} pts)</title>
      </path>
      <path d="M ${mx.toFixed(2)} ${my.toFixed(2)} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="#dc3f4b" stroke-width="58" stroke-linecap="butt">
        <title>Draggers: ${dec} stocks (${Number(dragPts || 0).toFixed(1)} pts)</title>
      </path>
      <line x1="${cx + (r - 29) * Math.cos(angle)}" y1="${cy - (r - 29) * Math.sin(angle)}" x2="${cx + (r + 29) * Math.cos(angle)}" y2="${cy - (r + 29) * Math.sin(angle)}" stroke="var(--bg)" stroke-width="3"/>
      ${adv > 0 ? `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="#fff" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="middle">Pullers</text>` : ''}
      ${dec > 0 ? `<text x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" fill="#fff" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="middle">Draggers</text>` : ''}
      <text x="${cx}" y="${cy - 18}" fill="var(--text)" font-size="24" font-weight="800" text-anchor="middle" class="tabular">${adv}/${dec}</text>
      <text x="${cx}" y="${cy + 4}" fill="var(--dim)" font-size="10.5" font-weight="700" text-anchor="middle">+${Number(pullPts || 0).toFixed(0)}p / ${Number(dragPts || 0).toFixed(0)}p</text>
    </svg>`;
  }

  function calcBreakoutPreview() {
    const mv = ui.movers.data;
    const out = document.getElementById('pdCalcOut');
    if (!mv || !Array.isArray(mv.stocks) || !mv.stocks.length || !out) return;
    const sym = ui.movers.calcSym || mv.stocks[0].symbol;
    const st = mv.stocks.find(s => s.symbol === sym) || mv.stocks[0];
    const pct = Number(ui.movers.calcPct);
    const mvPct = isNaN(pct) ? 0 : pct;
    const baseIdx = (mv.spot && mv.spot.prevClose) ? mv.spot.prevClose : (mv.spot && mv.spot.ltp) || 25500;
    const impactPts = round2(baseIdx * ((st.weight || 0) / 100) * (mvPct / 100));
    const newStock = round2((st.ltp || 0) * (1 + mvPct / 100));
    const projIdx = round2(((mv.spot && mv.spot.ltp) || baseIdx) + impactPts);
    out.innerHTML = `
      <div><span>Stock Wt</span><b class="tabular">${Number(st.weight || 0).toFixed(2)}%</b></div>
      <div><span>Stock Target</span><b class="tabular">₹${newStock.toLocaleString('en-IN')}</b></div>
      <div><span>Index W Point Impact</span><b class="tabular ${impactPts >= 0 ? 'txt-win' : 'txt-loss'}">${impactPts >= 0 ? '+' : ''}${impactPts.toFixed(2)} pts</b></div>
      <div><span>Projected ${esc(mv.index || ui.movers.index)}</span><b class="tabular">${projIdx.toLocaleString('en-IN')}</b></div>
    `;
  }

  function renderIndexMovers(root) {
    destroyCharts();
    const idx = ui.movers.index || 'NIFTY';
    if (!ui.movers.data) ui.movers.data = loadMvCache(idx);
    const mv = ui.movers.data;
    const label = idx === 'BANKNIFTY' ? 'BANKNIFTY' : 'NIFTY 50';
    const vf = mv && mv.volumeFlow && mv.volumeFlow.available ? mv.volumeFlow : null;
    const sec = mv && Array.isArray(mv.stocks) ? computeSectorBreakdown(mv.stocks) : null;
    const trend = loadMvTrend(idx);
    const hwFlips = mv ? detectHeavyweightFlips(idx, mv) : null;

    let rows = (mv && Array.isArray(mv.stocks)) ? mv.stocks.slice() : [];
    const q = (ui.movers.q || '').trim().toLowerCase();
    if (ui.movers.filter === 'pull') rows = rows.filter(r => r.pts > 0);
    else if (ui.movers.filter === 'drag') rows = rows.filter(r => r.pts < 0);
    else if (ui.movers.filter === 'top10') rows = rows.slice().sort((a, b) => b.weight - a.weight).slice(0, 10);
    else if (ui.movers.filter === 'buyvol') rows = rows.filter(r => r.volSignal === 'BUY VOL' || r.volSignal === 'ABSORB');
    else if (ui.movers.filter === 'sellvol') rows = rows.filter(r => r.volSignal === 'SELL VOL' || r.volSignal === 'REJECT');
    else if (ui.movers.filter === 'trap') rows = rows.filter(r => r.volSignal === 'ABSORB' || r.volSignal === 'REJECT');
    else if (ui.movers.filter === 'highvol') rows = rows.slice().sort((a, b) => (b.turnoverCr || 0) - (a.turnoverCr || 0)).slice(0, 10);
    if (q) rows = rows.filter(r => r.symbol.toLowerCase().includes(q));
    if (ui.movers.sort === 'pct') rows.sort((a, b) => b.pChange - a.pChange);
    else if (ui.movers.sort === 'wt') rows.sort((a, b) => b.weight - a.weight);
    else if (ui.movers.sort === 'vol') rows.sort((a, b) => (b.turnoverCr || 0) - (a.turnoverCr || 0));
    else rows.sort((a, b) => b.pts - a.pts);

    const maxAbsPts = mv ? Math.max(1, ...(mv.stocks || []).map(x => Math.abs(x.pts || 0))) : 1;
    const pullPct = (mv && (Math.abs(mv.totals.pullPts) + Math.abs(mv.totals.dragPts)) > 0)
        ? Math.round((Math.abs(mv.totals.pullPts) / (Math.abs(mv.totals.pullPts) + Math.abs(mv.totals.dragPts))) * 100)
        : 50;

    root.innerHTML = `
      <div class="ph">
        <div>
          <h1><span class="txt-win">Pullers</span> &amp; <span class="txt-loss">Draggers</span> <span class="tag accent" style="vertical-align:middle;font-size:.58rem">${label}</span></h1>
          <p>Live side-by-side <b>W Point</b> contributors, Breakout Calculator, Volume Flow &amp; Top 10 Flip Radar.${mv && mv.fetchedAt ? ` · <span class="txt-amber">As on ${new Date(mv.fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>` : ''}</p>
        </div>
        <div class="ph-actions">
          <div class="chips">
            <button type="button" class="chip ${idx === 'NIFTY' ? 'active' : ''}" onclick="TK.setMoversIndex('NIFTY')">NIFTY 50</button>
            <button type="button" class="chip ${idx === 'BANKNIFTY' ? 'active' : ''}" onclick="TK.setMoversIndex('BANKNIFTY')">BANKNIFTY</button>
          </div>
          <div class="chips" title="Kotak 50 loads all 50 NIFTY / 12 BANKNIFTY stocks directly from Kotak Neo API (2 fast batch calls). Sync NSE Wts optionally updates exact free-float weights.">
            <button type="button" class="chip ${(ui.movers.mode || 'fast') === 'fast' ? 'active' : ''}" onclick="TK.setMoversMode('fast')"><i class="fas fa-bolt"></i> Kotak ${idx === 'BANKNIFTY' ? '12' : '50'}</button>
            <button type="button" class="chip ${ui.movers.mode === 'nse' ? 'active' : ''}" onclick="TK.setMoversMode('nse')">Sync NSE Wts</button>
          </div>
          <label class="toggle-row" style="margin:0;padding:6px 10px"><input type="checkbox" ${ui.movers.auto2m ? 'checked' : ''} onchange="TK.toggleMoversAuto(this.checked)"><span>Auto 2m</span></label>
          <button type="button" class="icon-btn" title="Toggle audio chime on Bear→Bull / Bull→Bear flips" onclick="TK.toggleDeskSound()"><i class="fas ${(function(){try{return localStorage.getItem('tk_desk_sound')==='1'?'fa-bell txt-amber':'fa-bell-slash';}catch(e){return 'fa-bell-slash';}})()}"></i></button>
          <button type="button" class="btn prim" onclick="TK.fetchIndexMovers(false)" ${ui.movers.loading ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${ui.movers.loading ? 'fa-spin' : ''}"></i> ${ui.movers.loading ? 'Fetching…' : 'Fetch Live Movers'}</button>
        </div>
      </div>

      ${renderTermStrip(idx)}
      ${(function () {
      const mvTab = ui.movers.tab || 'pd';
      const tabs = [
        ['pd', 'Pullers & Draggers', 'fa-scale-balanced', mv && mv.stocks ? String(mv.stocks.length) : ''],
        ['flow', 'Volume & Flips', 'fa-right-left', hwFlips && (hwFlips.bullFlips + hwFlips.bearFlips) ? String(hwFlips.bullFlips + hwFlips.bearFlips) : ''],
        ['charts', 'Charts & Calc', 'fa-chart-column', '4'],
        ['all', 'All 50 & News', 'fa-newspaper', ui.movers.newsData ? String(ui.movers.newsData.counts.total) : '']
      ];
      return `<div class="sub-tabs" role="tablist">
          ${tabs.map(t => `<button type="button" role="tab" class="sub-tab ${mvTab === t[0] ? 'on' : ''}" onclick="TK.setMoversTab('${t[0]}')"><i class="fas ${t[2]}"></i><span>${t[1]}</span>${t[3] ? `<small>${t[3]}</small>` : ''}</button>`).join('')}
          <button type="button" class="sub-tab icon-only" onclick="TK.openHotkeysModal()" title="Keyboard shortcuts"><i class="fas fa-keyboard"></i></button>
        </div>`;
    })()}
      ${ui.movers.err ? `<div class="breaker" style="margin-bottom:14px"><i class="fas fa-triangle-exclamation txt-loss"></i><div><b>Movers Error</b><span>${esc(ui.movers.err)}</span></div></div>` : ''}
      ${!mv ? `<div class="card"><div class="empty" style="padding:28px"><i class="fas fa-scale-balanced txt-sky"></i><h3>No ${label} snapshot fetched yet</h3><p>Click <b>Fetch Live Movers</b> to load all ${idx === 'BANKNIFTY' ? '12 BANKNIFTY' : '50 NIFTY 50'} stocks directly from <b>Kotak Neo API</b> — live price, volume pressure, buy/sell signal &amp; point contribution.<br><span class="txt-dim" style="font-size:.73rem">Auto-resolves all tokens from Kotak's <code>nse_cm</code> scrip master (cached 7 days). Needs <b>app-script.gs v19</b>.</span></p><button type="button" class="btn prim" style="margin-top:12px" onclick="TK.fetchIndexMovers(false)"><i class="fas fa-bolt"></i> Fetch Live Movers</button></div></div>` : `
        <div class="tk-tab-pane ${(ui.movers.tab || 'pd') === 'pd' ? 'on' : ''}">
        <div class="sig-item ${mv.verdict.cls === 'win' ? 'ok' : mv.verdict.cls === 'loss' ? 'stop' : 'warn'}" style="margin-bottom:14px">
          <i class="fas ${mv.verdict.cls === 'win' ? 'fa-arrow-trend-up' : mv.verdict.cls === 'loss' ? 'fa-arrow-trend-down' : 'fa-scale-balanced'}"></i>
          <div><b>${esc(mv.verdict.label)}</b><span>${esc(mv.verdict.desc)} · Source: <b>${esc(mv.source)}</b>${mv.approxNote ? ' · ' + esc(mv.approxNote) : ''}</span></div>
        </div>

        <div class="pd-hero-wrap">
          <div class="pd-hero-title">${label}</div>
          <div class="pd-hero-pill ${mv.spot.pChange >= 0 ? 'up' : 'dn'} tabular">₹${mv.spot.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div class="pd-hero-chg ${mv.spot.pChange >= 0 ? 'txt-win' : 'txt-loss'} tabular">${mv.spot.change >= 0 ? '▲ +' : '▼ '}${mv.spot.change.toFixed(1)} (${mv.spot.pChange >= 0 ? '+' : ''}${mv.spot.pChange.toFixed(2)}%)</div>
          <div class="pd-hero-ts">As on ${new Date(mv.fetchedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })} · ${esc(mv.source)}${mv.approxNote ? ' · ' + esc(mv.approxNote) : ''}</div>
          ${buildPdGaugeSvg(mv.totals.adv, mv.totals.dec, mv.totals.pullPts, mv.totals.dragPts)}
          <div class="pd-hero-stats">
            <div><span class="txt-dim">Pullers</span><b class="txt-win tabular">+${mv.totals.pullPts.toFixed(2)} pts</b></div>
            <div><span class="txt-dim">Draggers</span><b class="txt-loss tabular">${mv.totals.dragPts.toFixed(2)} pts</b></div>
            <div><span class="txt-dim">Net W Pts</span><b class="${mv.totals.netPts >= 0 ? 'txt-win' : 'txt-loss'} tabular">${mv.totals.netPts >= 0 ? '+' : ''}${mv.totals.netPts.toFixed(2)} pts</b></div>
            <div><span class="txt-dim">Dominance</span><b class="txt-amber tabular">${mv.totals.dominancePct}%</b></div>
          </div>
          <div class="mv-bar" style="max-width:520px;margin:10px auto 0"><i class="pull" style="width:${pullPct}%"></i><i class="drag" style="width:${100 - pullPct}%"></i></div>
        </div>

        ${(function () {
      const pdCol = ui.movers.pdSortCol || 'pts';
      const pdDir = ui.movers.pdSortDir || 'desc';
      const pullAll = sortPdList((mv.stocks || []).filter(r => r.pts >= 0), pdCol, pdDir, false);
      const dragAll = sortPdList((mv.stocks || []).filter(r => r.pts < 0), pdCol, pdDir, true);
      const sArrow = c => pdCol === c ? (pdDir === 'desc' ? ' ▼' : ' ▲') : ' ⇅';
      const thBtn = (c, txt, align) => `<th style="${align ? 'text-align:' + align : ''}"><button type="button" class="pd-sort-btn ${pdCol === c ? 'on' : ''}" onclick="TK.sortPdTables('${c}')">${txt}${sArrow(c)}</button></th>`;
      const renderSide = (list, isPull) => `
            <div class="pd-card ${isPull ? 'pd-green' : 'pd-red'}">
              <div class="pd-head">
                <b>${isPull ? 'Pullers' : 'Draggers'} (${list.length})</b>
                <span class="tabular">${isPull ? '+' + mv.totals.pullPts.toFixed(2) : mv.totals.dragPts.toFixed(2)} W Pts</span>
              </div>
              <div class="tbl-wrap">
                <table class="tbl pd-tbl">
                  <thead><tr>${thBtn('sym', 'Symbol', '')}${thBtn('rate', 'Rate', '')}${thBtn('chg', 'Change', '')}${thBtn('pts', 'W Point', 'right')}</tr></thead>
                  <tbody>${list.length ? list.map(r => {
        const barW = Math.min(100, Math.round((Math.abs(r.pts || 0) / maxAbsPts) * 100));
        return `<tr class="pd-tr" onclick="TK.openStockNewsModal('${esc(r.symbol)}')" title="Click for ${esc(r.symbol)} news &amp; results · Wt ${r.weight.toFixed(2)}%">
                      <td><b>${esc(r.symbol)}</b><small class="pd-wt">${r.weight.toFixed(2)}%${r.volSignal && r.volSignal !== 'FLAT' ? ' · ' + esc(r.volSignal) : ''}</small></td>
                      <td class="tabular">₹${r.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td class="tabular pd-chg">${r.change >= 0 ? '' : ''}${r.change.toFixed(1)}(${r.pChange >= 0 ? '' : ''}${r.pChange.toFixed(2)}%)</td>
                      <td style="text-align:right;position:relative;min-width:74px" class="tabular"><span class="pd-heat ${isPull ? 'up' : 'dn'}" style="width:${barW}%"></span><b style="position:relative;z-index:1">${r.pts.toFixed(2)}</b></td>
                    </tr>`;
      }).join('') : `<tr><td colspan="4" class="txt-dim" style="text-align:center;padding:18px">No ${isPull ? 'pullers' : 'draggers'} right now.</td></tr>`}</tbody>
                </table>
              </div>
            </div>`;
      return `<div id="mvPd" class="pd-compare">${renderSide(pullAll, true)}${renderSide(dragAll, false)}</div>`;
    })()}
        </div>

        <div class="tk-tab-pane ${(ui.movers.tab || 'pd') === 'flow' ? 'on' : ''}">
        ${vf ? `<div id="mvVol" class="card vol-card ${vf.cls}" style="margin-bottom:16px">
          <div class="sec-h" style="margin-top:0;margin-bottom:10px">
            <h2><i class="fas fa-chart-column ${vf.cls === 'win' ? 'txt-win' : vf.cls === 'loss' ? 'txt-loss' : 'txt-amber'}"></i> Buying vs Selling Volume Flow</h2>
            <span class="tag ${vf.cls}">${esc(vf.label)}</span>
          </div>
          <p style="font-size:.79rem;margin:0 0 12px;line-height:1.4">${esc(vf.desc)}</p>
          <div class="vf-kpis">
            <div class="vf-tile"><span>Est. Buy Turnover</span><b class="tabular txt-win">₹${vf.buyTurnoverCr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr</b><small>Up-stock share: ${vf.upTurnPct}%</small></div>
            <div class="vf-tile"><span>Est. Sell Turnover</span><b class="tabular txt-loss">₹${vf.sellTurnoverCr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr</b><small>Total: ₹${vf.totalTurnoverCr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr</small></div>
            <div class="vf-tile"><span>Weighted Pressure</span><b class="tabular ${vf.buyPressurePct >= 58 ? 'txt-win' : vf.buyPressurePct <= 42 ? 'txt-loss' : 'txt-amber'}">${vf.buyPressurePct}% Buy</b><small>${vf.absorbCount} absorbing · ${vf.rejectCount} rejecting</small></div>
            ${vf.delta ? `<div class="vf-tile"><span>Fresh Δ (${vf.delta.mins}m)</span><b class="tabular ${vf.delta.buyPct >= 60 ? 'txt-win' : vf.delta.buyPct <= 40 ? 'txt-loss' : 'txt-amber'}">${vf.delta.buyPct}% Buy</b><small>₹${vf.delta.buyCr.toFixed(0)}Cr↑ / ₹${vf.delta.sellCr.toFixed(0)}Cr↓ (${vf.delta.spotChg >= 0 ? '+' : ''}${vf.delta.spotChg}p)</small></div>`
        : vf.hasDepth ? `<div class="vf-tile"><span>Orderbook Depth</span><b class="tabular ${vf.depthRatio >= 1.15 ? 'txt-win' : vf.depthRatio <= 0.85 ? 'txt-loss' : ''}">${vf.depthRatio ? vf.depthRatio.toFixed(2) + '×' : '—'}</b><small>Bid ${fmtOI(vf.bidQty)} / Ask ${fmtOI(vf.askQty)}</small></div>`
            : `<div class="vf-tile"><span>Fresh Δ Volume</span><b class="tabular txt-dim">Waiting…</b><small>Fetch again in 1–2 min (or enable Auto 2m)</small></div>`}
          </div>
          <div class="mv-bar" style="height:13px;margin:11px 0 5px"><i class="pull" style="width:${vf.buyPressurePct}%"></i><i class="drag" style="width:${vf.sellPressurePct}%"></i></div>
          <div style="display:flex;justify-content:space-between;font-size:.68rem;margin-bottom:11px" class="txt-dim"><span>Buy Volume Pressure: <b class="txt-win">${vf.buyPressurePct}%</b></span><span>Sell Volume Pressure: <b class="txt-loss">${vf.sellPressurePct}%</b></span></div>
          ${vf.topVolume && vf.topVolume.length ? `<div class="vf-top-wrap">
            <span class="txt-dim" style="font-size:.66rem;font-weight:700;text-transform:uppercase">Highest Turnover Now:</span>
            <div class="vf-top-list">${vf.topVolume.slice(0, 5).map(tv => `<button type="button" class="vf-pill" title="Click for ${esc(tv.symbol)} news &amp; results" onclick="TK.openStockNewsModal('${esc(tv.symbol)}')"><b>${esc(tv.symbol)}</b><span class="tabular txt-dim">₹${Number(tv.turnoverCr || 0).toFixed(0)}Cr</span>${volSigBadge(tv.volSignal)}</button>`).join('')}</div>
          </div>` : ''}
          <div class="txt-dim" style="font-size:.66rem;margin-top:9px">Model note: NSE/Kotak equity APIs provide aggregate turnover, candle high/low (CLV) &amp; snapshot Δ volume (not tick-by-tick buy/sell tags). Rule-based analysis, not SEBI investment advice.</div>
        </div>` : `<div class="ins-item" style="margin-bottom:16px"><span class="ico sm sky"><i class="fas fa-chart-column"></i></span><div><b>Buying / Selling Volume Flow Ready</b><span>Click <b>Fetch Live Movers</b> after deploying <b>app-script.gs v17</b> to load live turnover, buy/sell pressure, absorption/rejection signals &amp; fresh Δ volume.</span></div></div>`}

        <div class="sec-h" style="margin-top:4px"><h2>Top 5 Heavyweights <span class="sub">Watch these first before buying CE/PE</span></h2></div>
        <div class="mv-hw-grid">${mv.heavyweights.map(h => `<div class="mv-hw ${h.pts >= 0 ? 'up' : 'dn'}" style="cursor:pointer" title="Click for live ${esc(h.symbol)} news &amp; results" onclick="TK.openStockNewsModal('${esc(h.symbol)}')"><div style="display:flex;justify-content:space-between;align-items:center"><b>${esc(h.symbol)}</b><span class="tag" style="font-size:.58rem">${h.weight.toFixed(1)}% wt</span></div><div class="tabular ${h.pts >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.18rem;font-weight:800;margin:4px 0">${h.pts >= 0 ? '+' : ''}${h.pts.toFixed(1)} pts</div><div class="txt-dim tabular" style="font-size:.71rem">₹${h.ltp.toLocaleString('en-IN')} · <b class="${h.pChange >= 0 ? 'txt-win' : 'txt-loss'}">${h.pChange >= 0 ? '+' : ''}${h.pChange.toFixed(2)}%</b></div></div>`).join('')}</div>

        ${hwFlips ? `<div id="mvFlip" class="card flip-card ${hwFlips.biasCls}" style="margin-bottom:16px">
          <div class="sec-h" style="margin-top:0;margin-bottom:8px">
            <h2><i class="fas fa-right-left ${hwFlips.biasCls === 'win' ? 'txt-win' : hwFlips.biasCls === 'loss' ? 'txt-loss' : 'txt-amber'}"></i> Top 10 Heavyweight Flip Radar <span class="sub">Early Bear→Bull &amp; Bull→Bear reversals</span></h2>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${hwFlips.hasBaseline ? `<span class="tag ${hwFlips.biasCls}">Δ ${hwFlips.swingPts >= 0 ? '+' : ''}${hwFlips.swingPts.toFixed(1)} pts vs ${esc(hwFlips.baseTime)}</span>` : `<span class="tag">${hwFlips.samples} snap</span>`}
              ${hwFlips.bullFlips ? `<span class="tag win">${hwFlips.bullFlips} Bear→Bull</span>` : ''}
              ${hwFlips.bearFlips ? `<span class="tag loss">${hwFlips.bearFlips} Bull→Bear</span>` : ''}
            </div>
          </div>
          <p style="font-size:.78rem;margin:0 0 10px;line-height:1.4">${esc(hwFlips.summary)}</p>
          <div class="tbl-wrap"><table class="tbl">
            <thead><tr><th>Heavyweight</th><th style="text-align:right">Wt %</th><th style="text-align:right">Prev → Now %</th><th style="text-align:right">Δ Pts</th><th style="text-align:right">Buy Vol %</th><th>Shift Status</th></tr></thead>
            <tbody>${hwFlips.rows.map(r => `<tr class="${r.status === 'FLIP_BULL' ? 'flip-row-bull' : r.status === 'FLIP_BEAR' ? 'flip-row-bear' : ''}">
              <td><button type="button" class="sec-link" style="font-weight:700;color:var(--text)" onclick="TK.openStockNewsModal('${esc(r.symbol)}')">${esc(r.symbol)} <i class="fas fa-newspaper txt-amber" style="font-size:.62rem;opacity:.7"></i></button></td>
              <td style="text-align:right" class="tabular txt-dim">${r.weight.toFixed(1)}%</td>
              <td style="text-align:right" class="tabular">${r.prevP != null ? `<span class="txt-dim">${r.prevP >= 0 ? '+' : ''}${r.prevP.toFixed(2)}%</span> → ` : ''}<b class="${r.curP >= 0 ? 'txt-win' : 'txt-loss'}">${r.curP >= 0 ? '+' : ''}${r.curP.toFixed(2)}%</b>${r.dPct != null ? ` <small class="${r.dPct >= 0 ? 'txt-win' : 'txt-loss'}">(${r.dPct >= 0 ? '+' : ''}${r.dPct.toFixed(2)})</small>` : ''}</td>
              <td style="text-align:right;font-weight:700" class="tabular ${r.dPts == null ? 'txt-dim' : r.dPts > 0 ? 'txt-win' : r.dPts < 0 ? 'txt-loss' : ''}">${r.dPts != null ? (r.dPts >= 0 ? '+' : '') + r.dPts.toFixed(1) : (r.curPts >= 0 ? '+' : '') + r.curPts.toFixed(1)}</td>
              <td style="text-align:right" class="tabular">${r.prevBp != null ? `<span class="txt-dim">${r.prevBp}%</span> → ` : ''}<b class="${r.curBp >= 58 ? 'txt-win' : r.curBp <= 42 ? 'txt-loss' : ''}">${r.curBp}%</b></td>
              <td><span class="tag ${r.cls}" style="font-size:.58rem">${esc(r.label)}</span></td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>` : ''}
        </div>

        <div class="tk-tab-pane ${(ui.movers.tab || 'pd') === 'charts' ? 'on' : ''}">
        <div id="mvCharts" class="grid-2" style="margin-bottom:16px">
          <div class="card">
            <div class="sec-h" style="margin-top:0"><h2>Pullers vs Draggers (Points)</h2><span class="tag">Top 14 Movers</span></div>
            <div class="chart-box md"><canvas id="mvPtsChart"></canvas></div>
          </div>
          <div class="card">
            <div class="sec-h" style="margin-top:0"><h2>Sector Tug-of-War</h2>${sec && sec.lead ? `<span class="tag ${sec.lead.pts >= 0 ? 'win' : 'loss'}">${esc(sec.lead.sector)}</span>` : ''}</div>
            ${sec && sec.summary ? `<div class="txt-dim" style="font-size:.72rem;margin:-4px 0 6px">${esc(sec.summary)}</div>` : ''}
            <div class="chart-box md"><canvas id="mvSectorChart"></canvas></div>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:16px">
          <div class="card">
            <div class="sec-h" style="margin-top:0"><h2>Volume Pressure Bubble Map</h2><span class="tag">Size = ₹ Cr</span></div>
            ${mv.stocks.some(s => (s.turnoverCr || 0) > 0) ? `<div class="chart-box sm"><canvas id="mvVolBubbleChart"></canvas></div><div class="txt-dim" style="font-size:.66rem;margin-top:5px">Top-left green = <b>ABSORB</b> (dip buying) · Bottom-right red = <b>REJECT</b> (selling into strength).</div>` : `<div class="empty" style="padding:20px"><p>Fetch fresh Kotak data to map turnover pressure.</p></div>`}
          </div>
          <div class="card">
            <div class="sec-h" style="margin-top:0"><h2>Intraday Net Pts &amp; Buy Vol %</h2><span class="tag">${trend.length} pt(s)</span></div>
            ${trend.length >= 2 ? `<div class="chart-box sm"><canvas id="mvTrendChart"></canvas></div>` : `<div class="empty" style="padding:20px"><p>Keep <b>Auto 2m</b> ON (or fetch again after 1 min) to plot today's live breadth &amp; volume trend.</p></div>`}
          </div>
        </div>

        ${(function () {
      const hwOpts = mv.stocks.slice().sort((a, b) => (b.weight || 0) - (a.weight || 0));
      const selSym = ui.movers.calcSym || (hwOpts[0] && hwOpts[0].symbol) || '';
      return `<div id="mvCalc" class="card" style="margin-bottom:16px">
            <div class="sec-h" style="margin-top:0;margin-bottom:10px">
              <h2><i class="fas fa-calculator txt-amber"></i> Breakout Move Calculator <span class="sub">Estimate ${label} point impact if a heavyweight moves</span></h2>
              <span class="tag">${label} Live: ₹${mv.spot.ltp.toLocaleString('en-IN')}</span>
            </div>
            <div class="pd-calc-bar">
              <label><span>Script Name</span><select id="pdCalcSym" onchange="TK.setPdCalc(this.value, null)">${hwOpts.map(s => `<option value="${esc(s.symbol)}" ${s.symbol === selSym ? 'selected' : ''}>${esc(s.symbol)} (${s.weight.toFixed(2)}% wt)</option>`).join('')}</select></label>
              <label><span>Move % (+ or -)</span><input type="number" step="0.25" value="${esc(String(ui.movers.calcPct))}" oninput="TK.setPdCalc(null, this.value)"></label>
              <div class="chips" style="align-self:flex-end">${[-2, -1, 1, 2, 3].map(v => `<button type="button" class="chip" onclick="TK.setPdCalc(null, ${v})">${v > 0 ? '+' : ''}${v}%</button>`).join('')}</div>
            </div>
            <div class="pd-calc-out" id="pdCalcOut"></div>
          </div>`;
    })()}
        </div>

        <div class="tk-tab-pane ${(ui.movers.tab || 'pd') === 'all' ? 'on' : ''}">
        <div class="card">
          <div class="sec-h" style="margin-top:0">
            <h2>All ${mv.stocks.length} Constituents (${rows.length} shown)</h2>
            <div class="chips">${[['all', 'All'], ['pull', 'Pullers'], ['drag', 'Draggers'], ['buyvol', 'Buy Vol'], ['sellvol', 'Sell Vol'], ['trap', 'Absorb/Reject'], ['highvol', 'High Vol'], ['top10', 'Top 10 Wt']].map(f => `<button type="button" class="chip ${ui.movers.filter === f[0] ? 'active' : ''}" onclick="TK.setMoversFilter('${f[0]}')">${f[1]}</button>`).join('')}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
            <div class="chips">${[['pts', 'Sort: Points'], ['vol', 'Sort: Volume'], ['pct', 'Sort: % Chg'], ['wt', 'Sort: Weight']].map(s => `<button type="button" class="chip ${ui.movers.sort === s[0] ? 'active' : ''}" onclick="TK.setMoversSort('${s[0]}')">${s[1]}</button>`).join('')}</div>
            <input type="search" value="${esc(ui.movers.q)}" placeholder="Search stock…" oninput="TK.setMoversQ(this.value)" style="margin-left:auto;min-width:170px;padding:6px 12px;border-radius:999px;border:1px solid var(--line-s);background:var(--surface-2);font-size:.78rem;outline:none">
          </div>
          <div class="tbl-wrap"><table class="tbl">
            <thead><tr><th>Stock</th><th style="text-align:right">Weight</th><th style="text-align:right">LTP</th><th style="text-align:right">Day %</th><th style="text-align:right">Turnover</th><th>Vol Signal</th><th style="text-align:right">Pts Impact</th></tr></thead>
            <tbody>${rows.map(r => `<tr>
              <td><button type="button" class="sec-link" style="font-weight:700;color:var(--text)" title="Check ${esc(r.symbol)} news &amp; results" onclick="TK.openStockNewsModal('${esc(r.symbol)}')">${esc(r.symbol)} <i class="fas fa-newspaper txt-amber" style="font-size:.66rem;opacity:.75"></i></button></td>
              <td style="text-align:right" class="tabular txt-dim">${r.weight.toFixed(2)}%</td>
              <td style="text-align:right" class="tabular">₹${r.ltp.toLocaleString('en-IN')}</td>
              <td style="text-align:right" class="tabular ${r.pChange >= 0 ? 'txt-win' : 'txt-loss'}">${r.pChange >= 0 ? '+' : ''}${r.pChange.toFixed(2)}%</td>
              <td style="text-align:right" class="tabular txt-dim">${r.turnoverCr ? '₹' + r.turnoverCr.toFixed(0) + 'Cr' : '—'}</td>
              <td>${r.volSignal ? volSigBadge(r.volSignal) : '<span class="txt-dim" style="font-size:.68rem">—</span>'}</td>
              <td style="text-align:right;font-weight:800" class="tabular ${r.pts >= 0 ? 'txt-win' : 'txt-loss'}">${r.pts >= 0 ? '+' : ''}${r.pts.toFixed(2)}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>
        </div>
      `}

      <div class="tk-tab-pane ${(ui.movers.tab || 'pd') === 'all' ? 'on' : ''}">
      <div id="mvNews" class="card" style="margin-top:16px">
        ${(function () {
      const nd = ui.movers.newsData;
      const nf = ui.movers.newsFilter || 'all';
      let items = (nd && Array.isArray(nd.items)) ? nd.items.slice() : [];
      if (nf === 'RESULTS') items = items.filter(x => x.category === 'RESULTS');
      else if (nf === 'MACRO') items = items.filter(x => x.category === 'MACRO');
      else if (nf === 'BULLISH') items = items.filter(x => x.bias === 'BULLISH');
      else if (nf === 'BEARISH') items = items.filter(x => x.bias === 'BEARISH');
      return `
            <div class="sec-h" style="margin-top:0">
              <h2><i class="fas fa-newspaper txt-amber"></i> News, Results &amp; Catalysts <span class="sub">Why stocks &amp; ${label} are moving</span></h2>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                ${nd ? `<span class="tag ${nd.tone === 'BULLISH' ? 'win' : nd.tone === 'BEARISH' ? 'loss' : 'amber'}">${esc(nd.query)} Tone: ${nd.tone}</span>` : ''}
                <button type="button" class="btn sm prim" onclick="TK.fetchNewsCatalysts('${esc(idx)}')" ${ui.movers.newsLoading ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${ui.movers.newsLoading ? 'fa-spin' : ''}"></i> ${ui.movers.newsLoading ? 'Scanning…' : 'Load ' + label + ' News'}</button>
              </div>
            </div>
            ${ui.movers.newsErr ? `<div class="breaker" style="margin-bottom:10px;padding:9px 12px"><i class="fas fa-triangle-exclamation txt-loss"></i><div><b>News Notice</b><span>${esc(ui.movers.newsErr)}</span></div></div>` : ''}
            ${nd ? `
              <div class="chips" style="margin-bottom:10px">
                ${[['all', `All (${nd.counts.total})`], ['RESULTS', `Results (${nd.counts.results})`], ['BULLISH', `Bullish (${nd.counts.bullish})`], ['BEARISH', `Bearish (${nd.counts.bearish})`], ['MACRO', 'Macro / RBI']].map(c => `<button type="button" class="chip ${nf === c[0] ? 'active' : ''}" onclick="TK.setNewsFilter('${c[0]}')">${c[1]}</button>`).join('')}
              </div>
              <div class="news-grid">${items.length ? items.slice(0, 12).map(it => `<a class="news-item ${it.bias.toLowerCase()}" href="${esc(it.link)}" target="_blank" rel="noopener">
                <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-bottom:4px">
                  <span class="tag ${it.bias === 'BULLISH' ? 'win' : it.bias === 'BEARISH' ? 'loss' : ''}" style="font-size:.55rem">${esc(it.bias)}</span>
                  <span class="tag amber" style="font-size:.55rem">${esc(it.category)}</span>
                  ${it.source ? `<small class="txt-dim" style="font-size:.63rem">${esc(it.source)}</small>` : ''}
                </div>
                <b>${esc(it.title)}</b>
              </a>`).join('') : '<p class="txt-dim" style="font-size:.76rem">No headlines match this filter.</p>'}</div>
            ` : `<p class="txt-dim" style="font-size:.76rem">Click <b>Load ${label} News</b> for index catalysts, or click <b>any stock name</b> above (HDFCBANK, RELIANCE, INFY…) to check its earnings, deals &amp; rating news right away.</p>`}
          `;
    })()}
      </div>
      </div>
`;
    if (mv) {
      const _mvTab = ui.movers.tab || 'pd';
      if (_mvTab === 'charts') { drawMoversCharts(mv, trend, sec); calcBreakoutPreview(); }
    }
  }

  /* ===================== PAPER TRADING DESK (LIVE KOTAK LTP, ZERO REAL-MONEY RISK) ===================== */
  function getLiveOptionLtp(underlying, strike, optType) {
    const mp = loadMpCache(underlying || 'NIFTY');
    const oc = mp && mp.optionChain;
    if (!oc || !Array.isArray(oc.chain)) return 0;
    const row = oc.chain.find(r => Number(r.strike) === Number(strike));
    if (!row) return 0;
    const leg = optType === 'PE' ? row.pe : row.ce;
    return leg && Number(leg.ltp) > 0 ? round2(Number(leg.ltp)) : 0;
  }
  function getPaperStats() {
    const pp = state.paper || { capital: 100000, open: [], closed: [] };
    const deployed = round2((pp.open || []).reduce((s, p) => s + (p.entry * p.qty), 0));
    const openMtm = round2((pp.open || []).reduce((s, p) => s + (((p.ltp || p.entry) - p.entry) * p.qty), 0));
    const realized = round2((pp.closed || []).reduce((s, t) => s + (Number(t.pnl) || 0), 0));
    const today = localDay();
    const todayRealized = round2((pp.closed || []).filter(t => t.date === today).reduce((s, t) => s + (Number(t.pnl) || 0), 0));
    const charges = round2((pp.closed || []).reduce((s, t) => s + (Number(t.charges) || 0), 0));
    const wins = (pp.closed || []).filter(t => (t.pnl || 0) > 0).length;
    const totalClosed = (pp.closed || []).length;
    const wr = totalClosed ? Math.round((wins / totalClosed) * 100) : 0;
    const cash = round2((Number(pp.capital) || 100000) + realized - deployed);
    const equity = round2(cash + deployed + openMtm);
    return { capital: Number(pp.capital) || 100000, deployed, openMtm, realized, todayRealized, charges, wins, totalClosed, wr, cash, equity };
  }
  function closePaperPositionInternal(id, exitPrice, reason) {
    const idx = (state.paper.open || []).findIndex(p => p.id === id);
    if (idx < 0) return null;
    const pos = state.paper.open[idx];
    const slip = state.paper.slippage ? Math.max(0.25, round2(exitPrice * 0.005)) : 0;
    const fillExit = round2(Math.max(0.05, exitPrice - slip));
    const gross = round2((fillExit - pos.entry) * pos.qty);
    const chgExit = estimateFnOCharges('SELL', pos.qty, fillExit);
    const totChg = round2((pos.entryCharges || 0) + chgExit);
    const netPnl = round2(gross - totChg);
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const rec = {
      id: 'pc_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      date: localDay(ist),
      time: pos.time,
      exitTime: `${String(ist.getHours()).padStart(2, '0')}:${String(ist.getMinutes()).padStart(2, '0')}`,
      underlying: pos.underlying,
      symbol: pos.symbol,
      strike: pos.strike,
      optType: pos.optType,
      qty: pos.qty,
      lots: pos.lots,
      entry: pos.entry,
      exit: fillExit,
      gross,
      charges: totChg,
      pnl: netPnl,
      reason: reason || 'Manual Exit',
      note: pos.note || ''
    };
    state.paper.open.splice(idx, 1);
    state.paper.closed.unshift(rec);
    saveState();
    return rec;
  }
  function markPaperPositionsFromPulse(mp) {
    if (!state.paper || !Array.isArray(state.paper.open) || !state.paper.open.length || !mp || !mp.optionChain) return;
    let changed = false;
    const toAutoClose = [];
    state.paper.open.forEach(p => {
      if (p.underlying !== mp.underlying) return;
      const ltp = getLiveOptionLtp(p.underlying, p.strike, p.optType);
      if (!ltp) return;
      if (p.ltp !== ltp) { p.ltp = ltp; p.mtmAt = new Date().toISOString(); changed = true; }
      if (p.sl && p.sl > 0 && ltp <= p.sl) toAutoClose.push({ id: p.id, price: ltp, reason: `Auto SL Hit (₹${p.sl})` });
      else if (p.target && p.target > 0 && ltp >= p.target) toAutoClose.push({ id: p.id, price: ltp, reason: `Auto Target Hit (₹${p.target})` });
    });
    toAutoClose.forEach(ac => {
      const rec = closePaperPositionInternal(ac.id, ac.price, ac.reason);
      if (rec) {
        if (rec.pnl > 0) { fireConfetti(); playDeskChime('bull'); toast(`Paper ${ac.reason}: ${rec.symbol} ${fmtINR(rec.pnl, true)}`, 'win'); }
        else { playDeskChime('bear'); toast(`Paper ${ac.reason}: ${rec.symbol} ${fmtINR(rec.pnl, true)}`, 'loss'); }
      }
    });
    if (changed && !toAutoClose.length) saveState(null, true);
    if (ui.view === 'paper' && (changed || toAutoClose.length)) renderPaperDesk(document.getElementById('viewRoot'));
  }
  function openPaperWithPreset(underlying, strike, optType, entry, sl, target) {
    ui.paperPreset = { underlying: underlying || 'NIFTY', strike: Number(strike) || 0, optType: optType === 'PE' ? 'PE' : 'CE', entry: Number(entry) || 0, sl: Number(sl) || 0, target: Number(target) || 0 };
    ui.paperTab = 'manual';
    nav('paper');
  }
  function placePaperOrder() {
    if (!state.paper || typeof state.paper !== 'object') state.paper = { capital: 100000, slippage: true, open: [], closed: [] };
    const u = document.getElementById('pp_u').value;
    const strike = Number(document.getElementById('pp_strike').value);
    const optType = document.getElementById('pp_opt').value === 'PE' ? 'PE' : 'CE';
    const lots = Math.max(1, Math.floor(Number(document.getElementById('pp_lots').value) || 1));
    const lotSz = u === 'BANKNIFTY' ? 30 : Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));
    const qty = lots * lotSz;
    const rawPrice = Number(document.getElementById('pp_price').value);
    const sl = Number(document.getElementById('pp_sl').value) || 0;
    const target = Number(document.getElementById('pp_tgt').value) || 0;
    const note = (document.getElementById('pp_note').value || '').trim();
    if (!strike || !rawPrice || rawPrice <= 0) { toast('Enter a valid strike and live option premium!', 'loss'); return; }
    const slip = state.paper.slippage ? Math.max(0.25, round2(rawPrice * 0.005)) : 0;
    const fillEntry = round2(rawPrice + slip);
    const cost = round2(fillEntry * qty);
    const stats = getPaperStats();
    if (cost > stats.cash) {
      toast(`Insufficient paper cash! Need ${fmtINR(cost)}, available ${fmtINR(stats.cash)}.`, 'loss');
      return;
    }
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const pos = {
      id: 'po_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      date: localDay(ist),
      time: `${String(ist.getHours()).padStart(2, '0')}:${String(ist.getMinutes()).padStart(2, '0')}`,
      underlying: u,
      strike,
      optType,
      symbol: `${u} ${strike} ${optType}`,
      lots, lotSz, qty,
      entry: fillEntry,
      ltp: rawPrice,
      sl: sl > 0 ? round2(sl) : 0,
      target: target > 0 ? round2(target) : 0,
      entryCharges: estimateFnOCharges('BUY', qty, fillEntry),
      note
    };
    state.paper.open.push(pos);
    ui.paperPreset = null;
    saveState();
    playDeskChime('bull');
    toast(`Paper BUY filled: ${pos.symbol} × ${qty} @ ₹${fillEntry}${slip ? ` (incl. ₹${slip} slip)` : ''}`, 'win');
    renderRail();
    renderPaperDesk(document.getElementById('viewRoot'));
  }
  /* ===================== 7-BOT NIFTY OPTION-BUYING PAPER ARENA (₹50K EACH) ===================== */
  const BOT_DEFS = [
    { id: 'pcr_trend', name: 'PCR + OI Trend', ico: 'fa-wave-square', col: 'amber', slPct: 0.22, tgtPct: 0.40, strikeMode: 'ATM', rule: 'PCR ≥ 1.15 + Net OI↑ + ΔPCR↑ (CE) or PCR ≤ 0.85 + OI↓ (PE)' },
    { id: 'hw_flip', name: 'Heavyweight Flip', ico: 'fa-right-left', col: 'sky', slPct: 0.20, tgtPct: 0.35, strikeMode: 'ATM', rule: 'Top 10 Bear→Bull flip (+4p swing) for CE, or Bull→Bear (-4p) for PE' },
    { id: 'vol_mom', name: 'Volume Momentum', ico: 'fa-chart-column', col: 'emerald', slPct: 0.25, tgtPct: 0.45, strikeMode: 'ATM', rule: '50-stock BUY_SIGNAL (≥58% buy turnover) for CE, SELL_SIGNAL for PE' },
    { id: 'trap_fade', name: 'Trap Reversal Fade', ico: 'fa-bolt', col: 'pink', slPct: 0.20, tgtPct: 0.50, strikeMode: 'ATM', rule: 'Buys PE on Distribution Trap / CE on Dip Absorption' },
    { id: 'consensus', name: 'Analyst Sniper', ico: 'fa-crosshairs', col: 'accent', slPct: 0.25, tgtPct: 0.60, strikeMode: 'ITM1', rule: 'High-conviction only: Analyst Ticket Conf ≥ 60 & range < 85% spent' },
    { id: 'smc_sniper', name: 'SMC Trap+FVG Sniper', ico: 'fa-bolt-lightning', col: 'win', slPct: 0.20, tgtPct: 0.65, strikeMode: 'ITM1', rule: 'Strict 15m: fresh Bull/Bear Trap (≤2 bars) OR FVG retest (BOS-filtered)' },
    { id: 'hl_sweep', name: 'Day H/L Sweep Rev', ico: 'fa-arrows-up-down', col: 'pink', slPct: 0.18, tgtPct: 0.55, strikeMode: 'ITM1', rule: 'Strict 15m: fresh Day H/PDH sweep → PE or Day L/PDL sweep → CE (≤2 bars)' }
  ];
  function ensureBotsState() {
    if (!state.bots || typeof state.bots !== 'object') {
      state.bots = { capital: 50000, enabled: { pcr_trend: true, hw_flip: true, vol_mom: true, trap_fade: true, consensus: true, smc_sniper: true, hl_sweep: true }, open: {}, closed: [], lastSigKey: {} };
    }
    state.bots.capital = Number(state.bots.capital) > 0 ? Number(state.bots.capital) : 50000;
    state.bots.enabled = state.bots.enabled || {};
    if (state.bots.enabled.smc_sniper == null) state.bots.enabled.smc_sniper = true;
    if (state.bots.enabled.hl_sweep == null) state.bots.enabled.hl_sweep = true;
    state.bots.open = state.bots.open || {};
    state.bots.closed = Array.isArray(state.bots.closed) ? state.bots.closed : [];
    state.bots.lastSigKey = state.bots.lastSigKey && typeof state.bots.lastSigKey === 'object' ? state.bots.lastSigKey : {};
    return state.bots;
  }
  function getStrict15mMp(mp) {
    if (!mp) return null;
    if (mp.technicals15m && mp.technicals15m.interval === '15min' && Array.isArray(mp.technicals15m.recentCandles) && mp.technicals15m.recentCandles.length) {
      return Object.assign({}, mp, { technicals: mp.technicals15m });
    }
    if (mp.technicals && mp.technicals.interval === '15min' && Array.isArray(mp.technicals.recentCandles) && mp.technicals.recentCandles.length) {
      return mp;
    }
    return null;
  }
  function pickBotStrike(oc, side, mode) {
    if (!oc || !Array.isArray(oc.chain) || !oc.chain.length) return null;
    const step = oc.strikeStep || 50;
    const targetStrike = mode === 'ITM1' ? (side === 'CE' ? oc.atmStrike - step : oc.atmStrike + step) : oc.atmStrike;
    let row = oc.chain.find(r => Number(r.strike) === Number(targetStrike));
    if (!row) row = oc.chain.find(r => Number(r.strike) === Number(oc.atmStrike));
    if (!row) return null;
    const leg = side === 'PE' ? row.pe : row.ce;
    if (!leg || !(Number(leg.ltp) > 0)) return null;
    return { strike: row.strike, ltp: round2(Number(leg.ltp)) };
  }
  function evalBotSignal(botId, mp, hist, mv, hwFlips, ticket) {
    const oc = mp && mp.optionChain;
    const prev = hist && hist.length >= 2 ? hist[hist.length - 2] : null;
    const curHist = hist && hist.length ? hist[hist.length - 1] : null;
    const d15 = (oc && prev) ? round2(oc.pcrOi - prev.pcrOi) : 0;
    const spot = (mp && mp.spot) || {};
    const dSpot15 = (prev && prev.spot) ? round2((spot.ltp || 0) - prev.spot) : 0;
    const vf = mv && mv.volumeFlow && mv.volumeFlow.available ? mv.volumeFlow : null;
    const dayKey = (mp && mp.date) || localDay();
    const slotKey = (mp && mp.slot) || (curHist && curHist.slot) || '';

    if (botId === 'pcr_trend') {
      if (!oc) return null;
      if (oc.pcrOi >= 1.15 && (oc.netOiDiff || 0) > 100000 && d15 >= 0.02 && !(dSpot15 > 15 && d15 < -0.04)) {
        return { side: 'CE', why: `PCR ${oc.pcrOi.toFixed(2)} (Δ+${d15.toFixed(2)}), OI ${fmtOI(oc.netOiDiff)}`, sigKey: `pcr|${dayKey}|${slotKey}|CE` };
      }
      if (oc.pcrOi <= 0.85 && (oc.netOiDiff || 0) < -100000 && d15 <= -0.02 && !(dSpot15 < -15 && d15 > 0.04)) {
        return { side: 'PE', why: `PCR ${oc.pcrOi.toFixed(2)} (Δ${d15.toFixed(2)}), OI ${fmtOI(oc.netOiDiff)}`, sigKey: `pcr|${dayKey}|${slotKey}|PE` };
      }
    } else if (botId === 'hw_flip') {
      if (hwFlips && hwFlips.hasBaseline) {
        if (hwFlips.bullFlips >= 1 && hwFlips.swingPts >= 4) return { side: 'CE', why: `${hwFlips.bullFlips} Bear→Bull flip (+${hwFlips.swingPts.toFixed(1)}p)`, sigKey: `hw|${dayKey}|${slotKey}|CE|${hwFlips.bullFlips}` };
        if (hwFlips.bearFlips >= 1 && hwFlips.swingPts <= -4) return { side: 'PE', why: `${hwFlips.bearFlips} Bull→Bear flip (${hwFlips.swingPts.toFixed(1)}p)`, sigKey: `hw|${dayKey}|${slotKey}|PE|${hwFlips.bearFlips}` };
      }
    } else if (botId === 'vol_mom') {
      if (vf) {
        if (vf.signal === 'BUY_SIGNAL') return { side: 'CE', why: `Buy Vol ${vf.buyPressurePct}% (₹${(vf.buyTurnoverCr || 0).toFixed(0)}Cr)`, sigKey: `vol|${dayKey}|${slotKey}|CE` };
        if (vf.signal === 'SELL_SIGNAL') return { side: 'PE', why: `Sell Vol ${vf.sellPressurePct}% (₹${(vf.sellTurnoverCr || 0).toFixed(0)}Cr)`, sigKey: `vol|${dayKey}|${slotKey}|PE` };
      }
    } else if (botId === 'trap_fade') {
      if ((oc && dSpot15 > 15 && d15 < -0.04) || (vf && vf.signal === 'DISTRIBUTION')) {
        return { side: 'PE', why: 'Bearish Trap / Distribution detected', sigKey: `tfade|${dayKey}|${slotKey}|PE|${vf && vf.signal === 'DISTRIBUTION' ? 'DIST' : 'PCR'}` };
      }
      if ((oc && dSpot15 < -15 && d15 > 0.04) || (vf && vf.signal === 'ABSORPTION')) {
        return { side: 'CE', why: 'Dip Absorption / Put Bounce detected', sigKey: `tfade|${dayKey}|${slotKey}|CE|${vf && vf.signal === 'ABSORPTION' ? 'ABS' : 'PCR'}` };
      }
    } else if (botId === 'consensus') {
      if (ticket && (ticket.action === 'CE' || ticket.action === 'PE') && ticket.conf >= 60 && (ticket.rangeUsed || 0) < 85) {
        return { side: ticket.action, why: `${ticket.setup} (Conf ${ticket.conf}/100)`, sigKey: `cons|${dayKey}|${slotKey}|${ticket.action}` };
      }
    } else if (botId === 'smc_sniper') {
      const mp15 = getStrict15mMp(mp);
      if (!mp15) return null;
      const smc = analyzeSmc15m(mp15);
      if (smc && smc.sniperSignal) return smc.sniperSignal;
    } else if (botId === 'hl_sweep') {
      const mp15 = getStrict15mMp(mp);
      if (!mp15) return null;
      const hl = analyzeDayHLSweep(mp15);
      if (hl && hl.signal) return hl.signal;
    }
    return null;
  }
  function closeBotPosition(botId, exitPrice, reason, exitSpotArg) {
    const bots = ensureBotsState();
    const pos = bots.open[botId];
    if (!pos) return null;
    const slip = Math.max(0.25, round2(exitPrice * 0.005));
    const fillExit = round2(Math.max(0.05, exitPrice - slip));
    const gross = round2((fillExit - pos.entry) * pos.qty);
    const chgExit = estimateFnOCharges('SELL', pos.qty, fillExit);
    const totChg = round2((pos.entryCharges || 0) + chgExit);
    const netPnl = round2(gross - totChg);
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const exitTime = `${String(ist.getHours()).padStart(2, '0')}:${String(ist.getMinutes()).padStart(2, '0')}:${String(ist.getSeconds()).padStart(2, '0')}`;
    const rec = {
      id: 'bt_' + botId + '_' + Date.now(),
      botId, botName: pos.botName,
      date: pos.date || localDay(ist),
      exitDate: localDay(ist),
      time: pos.time,
      exitTime,
      symbol: pos.symbol, optType: pos.optType, qty: pos.qty,
      entry: pos.entry, exit: fillExit,
      sl: pos.sl != null ? round2(pos.sl) : null,
      target: pos.target != null ? round2(pos.target) : null,
      entrySpot: pos.entrySpot != null ? round2(pos.entrySpot) : null,
      exitSpot: exitSpotArg != null ? round2(exitSpotArg) : null,
      charges: totChg, pnl: netPnl,
      reason: reason || 'Bot Exit', why: pos.why || '',
      isTestRun: !!pos.isTestRun, sigBarTime: pos.sigBarTime || ''
    };
    delete bots.open[botId];
    bots.closed.unshift(rec);
    if (bots.closed.length > 200) bots.closed = bots.closed.slice(0, 200);
    return rec;
  }
  function runTradingBots(mpArg, ignoreClock) {
    const bots = ensureBotsState();
    const mp = mpArg || loadMpCache('NIFTY');
    if (!mp || !mp.optionChain) return { entered: 0, exited: 0, updated: 0 };
    if (mp.underlying && mp.underlying !== 'NIFTY') return { entered: 0, exited: 0, updated: 0 }; // Fair NIFTY-only benchmark!
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const istMins = ist.getHours() * 60 + ist.getMinutes();
    const today = localDay(ist);
    const inEntryWindow = ignoreClock || (ist.getDay() >= 1 && ist.getDay() <= 5 && !isHoliday(today) && istMins >= (9 * 60 + 20) && istMins <= (15 * 60 + 10));
    const eodSquareOff = !ignoreClock && istMins >= (15 * 60 + 20);
    const oc = mp.optionChain;
    const localHist = (state.pcrHistory && (state.pcrHistory['NIFTY_' + today] || state.pcrHistory[today])) || [];
    const hist = mergePcrHistory(localHist, mp.history || []);
    const mv = loadMvCache('NIFTY');
    const hwFlips = mv ? detectHeavyweightFlips('NIFTY', mv) : null;
    const ticket = buildAnalystCallTicket(mp, hist, mv, hwFlips);
    const mp15Ref = getStrict15mMp(mp);
    const latest15Bar = (mp15Ref && mp15Ref.technicals && Array.isArray(mp15Ref.technicals.recentCandles) && mp15Ref.technicals.recentCandles.length)
      ? mp15Ref.technicals.recentCandles[mp15Ref.technicals.recentCandles.length - 1] : null;
    const barTimeFor = id => (id === 'smc_sniper' || id === 'hl_sweep')
      ? (latest15Bar ? (toIstBarParts(latest15Bar.fullTs || latest15Bar.ts).hm || latest15Bar.ts || '') : '')
      : (mp.slot || (hist.length ? hist[hist.length - 1].slot : '') || '');
    const lotSz = Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));

    let entered = 0, exited = 0, updated = 0;
    const reasons = {};
    const prevBar = hist && hist.length >= 2 ? hist[hist.length - 2] : null;
    const d15Now = prevBar ? round2(oc.pcrOi - prevBar.pcrOi) : 0;
    const vfNow = mv && mv.volumeFlow && mv.volumeFlow.available ? mv.volumeFlow : null;
    BOT_DEFS.forEach(def => {
      // 1) Mark & auto-exit any open position for this bot first
      const op = bots.open[def.id];
      if (op) {
        const ltp = getLiveOptionLtp('NIFTY', op.strike, op.optType) || op.ltp;
        const curSpot = (mp.spot && Number(mp.spot.ltp)) || null;
        if (ltp !== op.ltp) { op.ltp = ltp; updated++; }
        if (eodSquareOff) {
          closeBotPosition(def.id, ltp, 'EOD Square-Off 15:20', curSpot); exited++; reasons[def.id] = 'Closed at EOD 15:20';
        } else if (op.sl > 0 && ltp <= op.sl) {
          closeBotPosition(def.id, ltp, `Auto SL (-${Math.round(def.slPct * 100)}%)`, curSpot); exited++; reasons[def.id] = 'Auto SL hit';
        } else if (op.target > 0 && ltp >= op.target) {
          closeBotPosition(def.id, ltp, `Auto Target (+${Math.round(def.tgtPct * 100)}%)`, curSpot); exited++; reasons[def.id] = 'Auto Target hit';
        } else {
          reasons[def.id] = `Holding ${op.symbol} (LTP ₹${ltp} · SL ₹${op.sl} · Tgt ₹${op.target})`;
        }
        return;
      }
      // 2) Check new entry if enabled, inside window, and < 3 trades today
      if (!bots.enabled[def.id]) { reasons[def.id] = 'Paused (toggle ON to run)'; return; }
      if (!inEntryWindow) { reasons[def.id] = 'Outside 09:20–15:10 IST (use Test-Run)'; return; }
      const todayCnt = bots.closed.filter(t => t.botId === def.id && t.date === today).length;
      if (todayCnt >= 3) { reasons[def.id] = 'Max 3 trades/day reached'; return; }
      const sig = evalBotSignal(def.id, mp, hist, mv, hwFlips, ticket);
      if (!sig) {
        const mp15 = getStrict15mMp(mp);
        const curTf = (mp.technicals && mp.technicals.interval) || 'none';
        if (def.id === 'pcr_trend') reasons[def.id] = `No trigger — PCR ${oc.pcrOi.toFixed(2)} (need ≥1.15/≤0.85), OI ${fmtOI(oc.netOiDiff)}, ΔPCR ${d15Now >= 0 ? '+' : ''}${d15Now.toFixed(2)}`;
        else if (def.id === 'hw_flip') reasons[def.id] = !hwFlips ? 'No Index Movers data cached' : !hwFlips.hasBaseline ? 'Need 2+ Movers snapshots for flip baseline' : `No flip — ${hwFlips.bullFlips}↑/${hwFlips.bearFlips}↓, Δ${hwFlips.swingPts.toFixed(1)}p`;
        else if (def.id === 'vol_mom') reasons[def.id] = !vfNow ? 'No Volume Flow data (fetch Index Movers)' : `Volume ${vfNow.signal} (${vfNow.buyPressurePct}% buy, need ≥58% directional)`;
        else if (def.id === 'trap_fade') reasons[def.id] = 'No Bearish Trap / Distribution / Absorption right now';
        else if (def.id === 'consensus') reasons[def.id] = !ticket ? 'No Analyst Ticket data' : `Ticket ${ticket.action} (Conf ${ticket.conf}/100, need ≥60 & range <85%)`;
        else if (def.id === 'smc_sniper') {
          if (!mp15) { reasons[def.id] = `Waiting for 15m candles (chart is on ${curTf} — click 15m or Fetch Live Pulse)`; return; }
          const _s = analyzeSmc15m(mp15);
          reasons[def.id] = !_s ? 'Need 5+ 15m candles' : `No fresh trap (≤2 bars) or FVG retest (${_s.structure})`;
        } else if (def.id === 'hl_sweep') {
          if (!mp15) { reasons[def.id] = `Waiting for 15m candles (chart is on ${curTf} — click 15m or Fetch Live Pulse)`; return; }
          const _h = analyzeDayHLSweep(mp15);
          reasons[def.id] = !_h ? 'No live Spot/15m candle data' : `No fresh H/L sweep in last 2 bars (≤30m) (DH ${Math.round(_h.dayH || 0)}, ${_h.distHigh != null ? Math.round(_h.distHigh) + 'p away' : '—'} · DL ${Math.round(_h.dayL || 0)}, ${_h.distLow != null ? Math.round(_h.distLow) + 'p away' : '—'})`;
        }
        return;
      }
      if (sig.sigKey && bots.lastSigKey[def.id] === sig.sigKey) {
        reasons[def.id] = `Already traded this exact signal — waiting for a fresh setup (${sig.why})`;
        return;
      }
      const pick = pickBotStrike(oc, sig.side, def.strikeMode);
      if (!pick) { reasons[def.id] = `Signal ${sig.side}, but no valid live option LTP found`; return; }
      const slip = Math.max(0.25, round2(pick.ltp * 0.005));
      const fillEntry = round2(pick.ltp + slip);
      const qty = lotSz; // Fair fixed 1-lot per bot!
      const realized = bots.closed.filter(t => t.botId === def.id).reduce((s, t) => s + t.pnl, 0);
      const cash = bots.capital + realized;
      if (fillEntry * qty > cash) { reasons[def.id] = `Need ₹${Math.round(fillEntry * qty)} > cash ₹${Math.round(cash)}`; return; }
      if (sig.sigKey) bots.lastSigKey[def.id] = sig.sigKey;
      bots.open[def.id] = {
        botId: def.id, botName: def.name,
        date: today,
        time: `${String(ist.getHours()).padStart(2, '0')}:${String(ist.getMinutes()).padStart(2, '0')}:${String(ist.getSeconds()).padStart(2, '0')}`,
        strike: pick.strike, optType: sig.side,
        symbol: `NIFTY ${pick.strike} ${sig.side}`,
        qty, entry: fillEntry, ltp: pick.ltp,
        entrySpot: (mp.spot && Number(mp.spot.ltp)) ? round2(Number(mp.spot.ltp)) : null,
        sl: round2(fillEntry * (1 - def.slPct)),
        target: round2(fillEntry * (1 + def.tgtPct)),
        entryCharges: estimateFnOCharges('BUY', qty, fillEntry),
        why: sig.why, sigKey: sig.sigKey || '',
        isTestRun: !!ignoreClock, sigBarTime: barTimeFor(def.id)
      };
      reasons[def.id] = `ENTERED ${sig.side} ${pick.strike} @ ₹${fillEntry} (SL ₹${bots.open[def.id].sl} · Tgt ₹${bots.open[def.id].target} · ${sig.why})`;
      entered++;
    });
    ui.botLastEval = { at: new Date().toISOString(), entered, exited, updated, reasons, ignoreClock: !!ignoreClock };
    if (entered || exited || updated) saveState(null, !(entered || exited));
    return { entered, exited, updated, reasons };
  }
  function getBotLeaderboard() {
    const bots = ensureBotsState();
    const rows = BOT_DEFS.map(def => {
      const closed = bots.closed.filter(t => t.botId === def.id);
      const op = bots.open[def.id] || null;
      const realized = round2(closed.reduce((s, t) => s + t.pnl, 0));
      const openMtm = op ? round2(((op.ltp || op.entry) - op.entry) * op.qty) : 0;
      const totalPnl = round2(realized + openMtm);
      const wins = closed.filter(t => t.pnl > 0).length;
      const fees = round2(closed.reduce((s, t) => s + (t.charges || 0), 0));
      return {
        id: def.id, name: def.name, ico: def.ico, col: def.col, rule: def.rule,
        enabled: !!bots.enabled[def.id], isBot: true,
        trades: closed.length, wins, wr: closed.length ? Math.round((wins / closed.length) * 100) : 0,
        openPos: op, openMtm, realized, net: totalPnl, fees,
        roiPct: round2((totalPnl / bots.capital) * 100),
        equity: round2(bots.capital + totalPnl)
      };
    });
    // Benchmark: YOU (Manual Paper Trading)
    const ps = getPaperStats();
    rows.push({
      id: 'you_paper', name: 'YOU (Manual Paper)', ico: 'fa-user', col: 'win', rule: 'Your manual Paper Desk trades',
      enabled: true, isBot: false, isYou: true,
      trades: ps.totalClosed, wins: ps.wins, wr: ps.wr,
      openPos: null, openMtm: ps.openMtm, realized: ps.realized, net: round2(ps.realized + ps.openMtm), fees: ps.charges,
      roiPct: round2(((ps.realized + ps.openMtm) / Math.max(1, ps.capital)) * 100),
      equity: ps.equity
    });
    // Benchmark: YOU (Real Journal)
    const rs = calcStats(state.trades || []);
    const refCap = (state.settings && state.settings.defaultCapital) || 50000;
    if (rs.n > 0) {
      rows.push({
        id: 'you_real', name: 'YOU (Real Trades)', ico: 'fa-crown', col: 'amber', rule: 'Your actual TradeKeep journal P&L',
        enabled: true, isBot: false, isYou: true,
        trades: rs.n, wins: Math.round((rs.wr / 100) * rs.n), wr: Math.round(rs.wr),
        openPos: null, openMtm: 0, realized: rs.net, net: rs.net, fees: rs.charges,
        roiPct: round2((rs.net / Math.max(1, refCap)) * 100),
        equity: round2(refCap + rs.net)
      });
    }
    return rows.sort((a, b) => b.net - a.net);
  }
  function drawBotLeaderChart(rows) {
    const el = document.getElementById('botLeaderChart');
    if (!el || typeof Chart === 'undefined' || !rows.length) return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';
    ui.charts.botLb = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: {
        labels: rows.map(r => r.name),
        datasets: [{
          label: 'Net P&L (₹)',
          data: rows.map(r => r.net),
          backgroundColor: rows.map(r => r.isYou ? 'rgba(245,158,11,.88)' : (r.net >= 0 ? 'rgba(16,185,129,.78)' : 'rgba(239,68,68,.78)')),
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmtINR(c.parsed.x, true) } } },
        scales: { x: { grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtShortINR(v) } }, y: { grid: { display: false }, ticks: { color: tickC, font: { size: 11, weight: '600' } } } }
      }
    });
  }
  function detectReplayFvgs(candles, spot) {
    const bull = [], bear = [];
    for (let i = 2; i < candles.length; i++) {
      const c0 = candles[i - 2], c2 = candles[i];
      if (c2.l > c0.h && (c2.l - c0.h) >= 4) {
        const low = round2(c0.h), high = round2(c2.l);
        const broken = spot < low;
        if (!broken) bull.push({ type: 'BULL', low, high, mid: round2((low + high) / 2), status: (spot >= low && spot <= high) ? 'RETEST' : 'OPEN', ts: c2.ts || '' });
      } else if (c2.h < c0.l && (c0.l - c2.h) >= 4) {
        const low = round2(c2.h), high = round2(c0.l);
        const broken = spot > high;
        if (!broken) bear.push({ type: 'BEAR', low, high, mid: round2((low + high) / 2), status: (spot >= low && spot <= high) ? 'RETEST' : 'OPEN', ts: c2.ts || '' });
      }
    }
    const nearBull = bull.length ? bull[bull.length - 1] : null;
    const nearBear = bear.length ? bear[bear.length - 1] : null;
    let activeHit = null;
    if (nearBull && spot >= nearBull.low - 2 && spot <= nearBull.high + 2) activeHit = { type: 'BULL', note: `Retesting Bull FVG ${Math.round(nearBull.low)}–${Math.round(nearBull.high)}` };
    else if (nearBear && spot >= nearBear.low - 2 && spot <= nearBear.high + 2) activeHit = { type: 'BEAR', note: `Retesting Bear FVG ${Math.round(nearBear.low)}–${Math.round(nearBear.high)}` };
    return { bull: nearBull ? [nearBull] : [], bear: nearBear ? [nearBear] : [], activeHit };
  }

  function assignReplayCandleDates(candles, anchorDateIso) {
    const anchor = anchorDateIso || localDay();
    const out = new Array(candles.length).fill(anchor);
    const hasFull = candles.some(c => c.fullTs && /\d{4}-\d{2}-\d{2}/.test(String(c.fullTs)));
    if (hasFull) {
      candles.forEach((c, i) => {
        const m = String(c.fullTs || '').match(/^(\d{4}-\d{2}-\d{2})/);
        if (m) out[i] = m[1];
      });
      return out;
    }
    let curD = new Date(anchor + 'T12:00:00');
    const prevWeekday = dt => {
      const nd = new Date(dt.getTime() - 86400000);
      while (nd.getDay() === 0 || nd.getDay() === 6) nd.setTime(nd.getTime() - 86400000);
      return nd;
    };
    let nextMins = null;
    for (let i = candles.length - 1; i >= 0; i--) {
      const hm = String(candles[i].ts || '').match(/^(\d{1,2}):(\d{2})$/);
      const mins = hm ? (Number(hm[1]) * 60 + Number(hm[2])) : null;
      if (nextMins != null && mins != null && mins >= nextMins) curD = prevWeekday(curD);
      out[i] = localDay(curD);
      nextMins = mins;
    }
    return out;
  }

  function getReplayableDates() {
    const store = state.pcrHistory || {};
    const seen = {};
    Object.keys(store).forEach(k => {
      const m = k.match(/^NIFTY_(\d{4}-\d{2}-\d{2})$/);
      if (m && Array.isArray(store[k]) && store[k].length >= 1) seen[m[1]] = store[k];
      else if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(store[k]) && store[k].length >= 1 && !seen[k]) seen[k] = store[k];
    });
    const mp = loadMpCache('NIFTY');
    const allCandles = (mp && mp.technicals && Array.isArray(mp.technicals.recentCandles)) ? mp.technicals.recentCandles : [];
    const candleByDate = {};
    if (allCandles.length >= 5) {
      const datesArr = assignReplayCandleDates(allCandles, mp.date || localDay());
      allCandles.forEach((c, i) => {
        const d = datesArr[i];
        candleByDate[d] = (candleByDate[d] || 0) + 1;
      });
      Object.keys(candleByDate).forEach(d => {
        if (candleByDate[d] >= 3 && !seen[d]) seen[d] = [];
      });
    }
    return Object.keys(seen)
        .filter(d => (seen[d].length >= 2) || ((candleByDate[d] || 0) >= 3))
        .sort().reverse()
        .map(d => ({
          date: d,
          hist: seen[d].slice().sort((a, b) => a.slot.localeCompare(b.slot)),
          candleCount: candleByDate[d] || 0
        }));
  }

  function runBotDayReplay(dateArg) {
    const dates = getReplayableDates();
    const chosen = dates.find(d => d.date === dateArg) || dates[0];
    if (!chosen) return null;
    const date = chosen.date;
    const hist = chosen.hist || [];
    const mp = loadMpCache('NIFTY');
    // Strictly use 15m candles for SMC/H&L bots inside Replay (never chart's 5m/30m/1D!)
    const mp15 = getStrict15mMp(mp);
    const allCandles = mp15 && mp15.technicals && Array.isArray(mp15.technicals.recentCandles) ? mp15.technicals.recentCandles : [];
    const candleDates = allCandles.length >= 5 ? assignReplayCandleDates(allCandles, mp15.date || localDay()) : [];
    const dayCandleIdxs = [];
    for (let k = 0; k < allCandles.length; k++) {
      if (candleDates[k] === date) dayCandleIdxs.push(k);
    }
    const useCandles = dayCandleIdxs.length >= 3;
    if (!useCandles && hist.length < 2) return null;

    const lotSz = Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));
    const cap = ensureBotsState().capital || 50000;
    const isExp = isExpiryDay(date);
    const thetaPerBar = isExp ? 0.85 : 0.35; // Realistic 15m theta decay proxy (₹/option)

    // Optional Intraday Trend & Heavyweight snapshots for that exact day
    let mvTrend = [], hwHist = [];
    try { mvTrend = (JSON.parse(localStorage.getItem(MV_TREND_KEY) || '{}'))['NIFTY_' + date] || []; } catch (e) {}
    try { hwHist = (JSON.parse(localStorage.getItem(HW_HIST_KEY) || '{}'))['NIFTY_' + date] || []; } catch (e) {}

    const findNearest = (arr, slotStr, keyName) => {
      if (!arr || !arr.length) return null;
      const tM = parseTimeMins(slotStr);
      if (tM == null) return null;
      const fld = keyName || 't';
      let best = null, bestD = 9999;
      arr.forEach(x => {
        const xm = parseTimeMins(x[fld] || '');
        if (xm == null) return;
        const d = Math.abs(xm - tM);
        if (d <= 20 && d < bestD) { bestD = d; best = x; }
      });
      return best;
    };

    // Build unified replay timeline: prefer 15m candles (so SMC Sniper & Day H/L Sweep match live Test-Run!), fallback to PCR bars
    const timeline = [];
    if (useCandles) {
      let runH = -Infinity, runL = Infinity;
      dayCandleIdxs.forEach(idx => {
        const c = allCandles[idx];
        if (c.h > runH) runH = c.h;
        if (c.l < runL) runL = c.l;
        const slot = String(c.ts || '').slice(0, 5);
        const pcrCur = findNearest(hist, slot, 'slot');
        const pcrIdx = pcrCur ? hist.indexOf(pcrCur) : -1;
        const pcrPrev = pcrIdx > 0 ? hist[pcrIdx - 1] : null;
        timeline.push({
          slot, spot: Number(c.c) || 0, dayH: runH, dayL: runL,
          candleIdx: idx, pcrCur, pcrPrev, isCandle: true
        });
      });
    } else {
      hist.forEach((h, idx) => {
        timeline.push({
          slot: h.slot, spot: Number(h.spot) || 0, dayH: null, dayL: null,
          candleIdx: -1, pcrCur: h, pcrPrev: idx > 0 ? hist[idx - 1] : null, isCandle: false
        });
      });
    }

    // Prior-day levels (without future lookahead) for 15m candle replay
    const pdhRef = (mp15 && mp15.technicals && mp15.technicals.pdh) ? Number(mp15.technicals.pdh) : null;
    const pdlRef = (mp15 && mp15.technicals && mp15.technicals.pdl) ? Number(mp15.technicals.pdl) : null;
    const pdcRef = (mp15 && mp15.technicals && mp15.technicals.pdc) ? Number(mp15.technicals.pdc) : null;

    const botState = {};
    BOT_DEFS.forEach(d => {
      botState[d.id] = { def: d, open: null, closed: [], equityCurve: [cap], equity: cap, fees: 0, peak: cap, maxDD: 0, lastSigKey: '' };
    });

    const labels = timeline.map(b => b.slot);
    let smcHits = 0, hlHits = 0, pcrChecked = 0;

    for (let i = 0; i < timeline.length; i++) {
      const bar = timeline[i];
      const prevBar = i > 0 ? timeline[i - 1] : null;
      const spot = bar.spot;
      if (!spot) continue;
      const cur = bar.pcrCur;
      if (cur) pcrChecked++;
      const strad = (cur && Number(cur.atmStraddle) > 0) ? Number(cur.atmStraddle) : ((mp && mp.optionChain && Number(mp.optionChain.atmStraddle) > 0) ? Number(mp.optionChain.atmStraddle) : 180);
      const atmStep = 50;
      const atmStrike = Math.round(spot / atmStep) * atmStep;
      const trPt = findNearest(mvTrend, bar.slot, 't');
      const hwPt = findNearest(hwHist, bar.slot, 't');
      const hwPrev = prevBar ? findNearest(hwHist, prevBar.slot, 't') : null;
      const isLast = (i === timeline.length - 1);

      // Build honest point-in-time inputs matching LIVE evalBotSignal() verbatim — NO fake proxy rules!
      const sliceHist = hist.filter(h => h.slot <= bar.slot);
      const slice = (bar.isCandle && bar.candleIdx >= 4) ? allCandles.slice(Math.max(0, bar.candleIdx - 59), bar.candleIdx + 1) : null;
      const sliceOc = cur ? {
        pcrOi: Number(cur.pcrOi || 0),
        netOiDiff: Number(cur.netOiDiff || 0),
        atmStraddle: strad,
        atmStrike,
        strikeStep: atmStep
      } : null;
      const sliceMp = {
        underlying: 'NIFTY',
        date,
        slot: bar.slot,
        spot: { ltp: spot, high: bar.dayH || spot, low: bar.dayL || spot },
        optionChain: sliceOc,
        technicals: slice ? {
          interval: '15min',
          recentCandles: slice,
          pdh: pdhRef, pdl: pdlRef, pdc: pdcRef,
          fvgs: detectReplayFvgs(slice, spot)
        } : null,
        technicals15m: slice ? {
          interval: '15min',
          recentCandles: slice,
          pdh: pdhRef, pdl: pdlRef, pdc: pdcRef,
          fvgs: detectReplayFvgs(slice, spot)
        } : null
      };

      // Build Volume Flow ONLY when a real saved Movers trend snapshot exists for this bar
      let sliceMv = null;
      if (trPt && trPt.buyPct != null) {
        const bp = Number(trPt.buyPct);
        const sigName = trPt.signal || (bp >= 58 ? 'BUY_SIGNAL' : bp <= 42 ? 'SELL_SIGNAL' : 'NEUTRAL');
        sliceMv = { volumeFlow: { available: true, buyPressurePct: bp, sellPressurePct: round2(100 - bp), buyTurnoverCr: Number(trPt.buyCr || 0), sellTurnoverCr: Number(trPt.sellCr || 0), signal: sigName } };
      }

      // Build Heavyweight Flip delta ONLY when 2 real saved HW snapshots exist
      let sliceHwFlips = null;
      if (hwPt && hwPrev && hwPt.map && hwPrev.map) {
        let bullFlips = 0, bearFlips = 0, swingPts = 0;
        Object.keys(hwPt.map).forEach(sym => {
          const c = hwPt.map[sym], p = hwPrev.map[sym];
          if (!c || !p) return;
          swingPts += (c.pts - p.pts);
          if (p.p < -0.05 && c.p > 0.05) bullFlips++;
          else if (p.p > 0.05 && c.p < -0.05) bearFlips++;
        });
        sliceHwFlips = { hasBaseline: true, bullFlips, bearFlips, swingPts: round2(swingPts) };
      }

      // Build Analyst Ticket using the EXACT live function — passing explicit sliceMv & sliceHwFlips so NO live cache leaks into Replay!
      const sliceTicket = (sliceOc && sliceHist.length) ? buildAnalystCallTicket(sliceMp, sliceHist, sliceMv, sliceHwFlips) : null;

      BOT_DEFS.forEach(def => {
        const bs = botState[def.id];
        const delta = def.strikeMode === 'ITM1' ? 0.62 : 0.50;

        // 1) Update / auto-close open trade using Delta-Theta pricing proxy
        if (bs.open) {
          const op = bs.open;
          const move = op.side === 'CE' ? (spot - op.entrySpot) : (op.entrySpot - spot);
          const barsHeld = i - op.entryIdx;
          const estLtp = Math.max(0.5, round2(op.entryRaw + move * delta - barsHeld * thetaPerBar));
          let exitReason = '';
          if (estLtp <= op.sl) exitReason = `SL (-${Math.round(def.slPct * 100)}%)`;
          else if (estLtp >= op.target) exitReason = `Target (+${Math.round(def.tgtPct * 100)}%)`;
          else if (isLast || bar.slot >= '15:15') exitReason = 'EOD Close';

          if (exitReason) {
            const slip = Math.max(0.25, round2(estLtp * 0.005));
            const fillExit = Math.max(0.05, round2(estLtp - slip));
            const gross = round2((fillExit - op.entry) * op.qty);
            const chg = round2(op.entryCharges + estimateFnOCharges('SELL', op.qty, fillExit));
            const pnl = round2(gross - chg);
            bs.equity = round2(bs.equity + pnl);
            bs.fees = round2(bs.fees + chg);
            bs.closed.push({
              botId: def.id, botName: def.name, date, time: op.time, exitTime: bar.slot,
              symbol: op.symbol, side: op.side, qty: op.qty, entry: op.entry, exit: fillExit,
              sl: op.sl, target: op.target, entrySpot: op.entrySpot, exitSpot: round2(spot),
              charges: chg, pnl, reason: exitReason, why: op.why
            });
            bs.open = null;
          } else {
            const mtm = round2((estLtp - op.entry) * op.qty);
            bs.equityCurve[i] = round2(bs.equity + mtm);
            return;
          }
        }

        // 2) Check new entry using the EXACT live evalBotSignal() + repeat-signal sigKey guard!
        const allowEntryBar = !isLast && bar.slot < '15:15' && bs.closed.length < 3 && (bar.isCandle || i > 0);
        if (!bs.open && allowEntryBar) {
          const sig = evalBotSignal(def.id, sliceMp, sliceHist, sliceMv, sliceHwFlips, sliceTicket);
          if (sig && def.id === 'smc_sniper') smcHits++;
          if (sig && def.id === 'hl_sweep') hlHits++;

          if (sig && !(sig.sigKey && bs.lastSigKey === sig.sigKey)) {
            const strike = def.strikeMode === 'ITM1' ? (sig.side === 'CE' ? atmStrike - atmStep : atmStrike + atmStep) : atmStrike;
            const entryRaw = Math.max(15, round2((strad / 2) + (def.strikeMode === 'ITM1' ? 28 : 0)));
            const slip = Math.max(0.25, round2(entryRaw * 0.005));
            const fillEntry = round2(entryRaw + slip);
            if (fillEntry * lotSz <= bs.equity) {
              if (sig.sigKey) bs.lastSigKey = sig.sigKey;
              bs.open = {
                time: bar.slot, entryIdx: i, entrySpot: spot,
                strike, side: sig.side, symbol: `NIFTY ${strike} ${sig.side}`,
                qty: lotSz, entryRaw, entry: fillEntry,
                sl: round2(fillEntry * (1 - def.slPct)),
                target: round2(fillEntry * (1 + def.tgtPct)),
                entryCharges: estimateFnOCharges('BUY', lotSz, fillEntry),
                why: sig.why
              };
            }
          }
        }
        bs.equityCurve[i] = bs.equity;
        if (bs.equity > bs.peak) bs.peak = bs.equity;
        const dd = bs.peak - bs.equity;
        if (dd > bs.maxDD) bs.maxDD = dd;
      });
    }

    const summary = BOT_DEFS.map(def => {
      const bs = botState[def.id];
      const net = round2(bs.equity - cap);
      const wins = bs.closed.filter(t => t.pnl > 0).length;
      return {
        id: def.id, name: def.name, ico: def.ico, col: def.col,
        trades: bs.closed.length, wins, wr: bs.closed.length ? Math.round((wins / bs.closed.length) * 100) : 0,
        net, roiPct: round2((net / cap) * 100), maxDD: round2(bs.maxDD), fees: bs.fees,
        curve: bs.equityCurve.map(v => round2(v - cap)), closed: bs.closed
      };
    }).sort((a, b) => b.net - a.net);

    const allTrades = summary.reduce((acc, s) => acc.concat(s.closed), []).sort((a, b) => a.time.localeCompare(b.time));
    const userDayTrades = state.trades.filter(t => t.date === date);
    const userDayNet = round2(userDayTrades.reduce((s, t) => s + t.pnl, 0));
    let zeroReason = '';
    if (!allTrades.length) {
      if (!useCandles && hist.length <= 2) zeroReason = `Only ${hist.length} PCR snapshot(s) saved and no 15m candles cached for ${date}. Save 3+ PCR bars (Auto 15m ON) or fetch Market Pulse candles for ${date}.`;
      else if (!useCandles) zeroReason = `Replayed ${hist.length} PCR bar(s) only (no 15m candles cached for ${date}, so SMC Sniper & Day H/L Sweep could not run).`;
      else if (!pcrChecked) zeroReason = `Replayed ${timeline.length} 15m candles with 0 PCR snapshots for ${date} — SMC/H&L bots saw ${smcHits}/${hlHits} raw signal hits (skipped on final bar or choppy range).`;
      else zeroReason = `Evaluated ${timeline.length} candles + ${hist.length} PCR bars — no bot hit entry criteria before 15:15 IST (choppy/flat session).`;
    }
    return {
      date, bars: timeline.length, candleBars: useCandles ? timeline.length : 0, pcrBars: hist.length,
      source: useCandles ? (hist.length ? 'candles+pcr' : 'candles') : 'pcr',
      zeroReason, isExp,
      spotOpen: timeline[0].spot, spotClose: timeline[timeline.length - 1].spot,
      labels, summary, allTrades, userDayNet, userDayCount: userDayTrades.length,
      hasMvTrend: mvTrend.length > 0, hasHwHist: hwHist.length > 1
    };
  }

  function drawReplayChart(rep) {
    const el = document.getElementById('botReplayChart');
    if (!el || typeof Chart === 'undefined' || !rep) return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';
    const colors = { pcr_trend: '#f59e0b', hw_flip: '#06b6d4', vol_mom: '#10b981', trap_fade: '#ec4899', consensus: '#a855f7', smc_sniper: '#22c55e', hl_sweep: '#f97316' };
    ui.charts.botRep = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels: rep.labels,
        datasets: rep.summary.map(s => ({
          label: s.name,
          data: s.curve,
          borderColor: colors[s.id] || '#94a3b8',
          borderWidth: 2.2,
          tension: 0.22,
          pointRadius: 2.5,
          fill: false
        }))
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickC, boxWidth: 11, font: { size: 10 } } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtINR(c.parsed.y, true)}` } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 } } },
          y: { grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  function fmtHoldMins(tIn, tOut, dIn, dOut) {
    const a = parseTimeMins(String(tIn || '').slice(0, 5));
    const b = parseTimeMins(String(tOut || '').slice(0, 5));
    if (a == null || b == null) return '';
    let dayDiff = 0;
    if (dIn && dOut && dOut !== dIn) {
      const msA = Date.parse(dIn + 'T00:00:00Z'), msB = Date.parse(dOut + 'T00:00:00Z');
      if (!isNaN(msA) && !isNaN(msB)) dayDiff = Math.round((msB - msA) / 86400000);
    }
    const m = dayDiff * 1440 + (b - a);
    if (m < 0) return '';
    if (m >= 1440) return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  }

  function runKotakMultiDayBacktest(candles, opts) {
    if (!Array.isArray(candles) || candles.length < 10) return null;
    const o = opts || {};
    const tf = o.interval || '15min';
    const slipPct = Math.max(0.001, Number(o.slipPct != null ? o.slipPct : 0.005));
    const profile = o.slProfile || 'default';
    const presetMap = {
      default: { smc_sniper: { sl: 0.20, tgt: 0.65 }, hl_sweep: { sl: 0.18, tgt: 0.55 } },
      tight:   { smc_sniper: { sl: 0.15, tgt: 0.45 }, hl_sweep: { sl: 0.15, tgt: 0.45 } },
      wide:    { smc_sniper: { sl: 0.25, tgt: 0.75 }, hl_sweep: { sl: 0.22, tgt: 0.70 } },
      scalp:   { smc_sniper: { sl: 0.12, tgt: 0.30 }, hl_sweep: { sl: 0.12, tgt: 0.30 } }
    };
    const cfgP = presetMap[profile] || presetMap.default;
    const underlying = o.underlying || 'NIFTY';
    const atmStep = underlying === 'BANKNIFTY' ? 100 : 50;
    const lotSz = underlying === 'BANKNIFTY' ? 30 : Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));
    const cap = ensureBotsState().capital || 50000;
    const barMins = tf === '5min' ? 5 : tf === '10min' ? 10 : tf === '30min' ? 30 : tf === '60min' ? 60 : 15;
    const thetaPerMinBase = (0.35 / 15);
    const thetaPerMinExp = (0.85 / 15);

    // Group chronologically by IST YYYY-MM-DD (handles UTC ISO, Unix epoch, or naive IST strings!)
    const norm = candles.map(c => {
      const tp = toIstBarParts(c.fullTs || c.ts || '');
      return {
        date: tp.date,
        hm: tp.hm,
        fullTs: tp.fullTs || String(c.ts || ''),
        o: Number(c.o), h: Number(c.h), l: Number(c.l), c: Number(c.c), v: Number(c.v || 0)
      };
    }).filter(c => c.date && c.hm && c.c > 0);
    if (norm.length < 10) return null;

    const dayOrder = [];
    const dayMap = {};
    norm.forEach((c, i) => {
      if (!dayMap[c.date]) { dayMap[c.date] = []; dayOrder.push(c.date); }
      dayMap[c.date].push({ bar: c, globalIdx: i });
    });

    // Helper slice objects compatible with analyzeSmc15m & analyzeDayHLSweep
    const targetBots = BOT_DEFS.filter(d => d.id === 'smc_sniper' || d.id === 'hl_sweep');
    const bsMap = {};
    targetBots.forEach(def => {
      const p = cfgP[def.id] || { sl: def.slPct, tgt: def.tgtPct };
      bsMap[def.id] = {
        def, slPct: p.sl, tgtPct: p.tgt,
        equity: cap, peak: cap, maxDD: 0, fees: 0,
        open: null, closed: [], dayPnl: {}, lastSigKey: '',
        expNet: 0, expTrades: 0, nonExpNet: 0, nonExpTrades: 0
      };
    });

    const dailyLabels = [];
    const dailyCurves = { smc_sniper: [], hl_sweep: [] };
    let prevDayH = null, prevDayL = null, prevDayC = null, prevRange = 180;

    for (let di = 0; di < dayOrder.length; di++) {
      const dt = dayOrder[di];
      const rows = dayMap[dt];
      const isExp = isExpiryDay(dt);
      const thetaPerBar = (isExp ? thetaPerMinExp : thetaPerMinBase) * barMins;
      // Scale estimated ATM straddle realistically from prior day's spot range (clamped)
      const stradBase = underlying === 'BANKNIFTY'
          ? Math.max(280, Math.min(820, round2(prevRange * 0.9)))
          : Math.max(120, Math.min(340, round2(prevRange * 0.95)));
      let runH = -Infinity, runL = Infinity;
      targetBots.forEach(def => { bsMap[def.id].dayTrades = 0; bsMap[def.id].dayNet = 0; });

      for (let bi = 0; bi < rows.length; bi++) {
        const cur = rows[bi].bar;
        const gIdx = rows[bi].globalIdx;
        if (cur.h > runH) runH = cur.h;
        if (cur.l < runL) runL = cur.l;
        const isLastBar = (bi === rows.length - 1);
        const spot = cur.c;
        const atmStrike = Math.round(spot / atmStep) * atmStep;

        // Progressive slice (max 60 bars back for fast, accurate no-lookahead evaluation)
        const sStart = Math.max(0, gIdx - 59);
        const slice = [];
        for (let k = sStart; k <= gIdx; k++) {
          const x = norm[k];
          slice.push({ ts: x.hm, fullTs: x.fullTs, o: x.o, h: x.h, l: x.l, c: x.c });
        }

        let smcSig = null, hlSig = null;
        if (slice.length >= 5) {
          const sliceMp = {
            date: dt,
            spot: { ltp: spot, high: runH, low: runL },
            technicals: {
              recentCandles: slice,
              pdh: prevDayH, pdl: prevDayL, pdc: prevDayC,
              fvgs: detectReplayFvgs(slice, spot)
            }
          };
          const sr = analyzeSmc15m(sliceMp);
          if (sr && sr.sniperSignal) smcSig = sr.sniperSignal;
          const hr = analyzeDayHLSweep(sliceMp);
          if (hr && hr.signal) hlSig = hr.signal;
        }

        targetBots.forEach(def => {
          const bs = bsMap[def.id];
          const delta = def.strikeMode === 'ITM1' ? 0.62 : 0.50;

          if (bs.open) {
            const op = bs.open;
            const barsHeld = bi - op.entryBi;
            const thetaCost = barsHeld * thetaPerBar;
            // Conservative intra-bar SL/Target check using candle High/Low (SL wins if both touched in same bar!)
            const advSpot = op.side === 'CE' ? cur.l : cur.h;
            const favSpot = op.side === 'CE' ? cur.h : cur.l;
            const advMove = op.side === 'CE' ? (advSpot - op.entrySpot) : (op.entrySpot - advSpot);
            const favMove = op.side === 'CE' ? (favSpot - op.entrySpot) : (op.entrySpot - favSpot);
            const closeMove = op.side === 'CE' ? (spot - op.entrySpot) : (op.entrySpot - spot);
            const advLtp = Math.max(0.5, round2(op.entryRaw + advMove * delta - thetaCost));
            const favLtp = Math.max(0.5, round2(op.entryRaw + favMove * delta - thetaCost));
            const closeLtp = Math.max(0.5, round2(op.entryRaw + closeMove * delta - thetaCost));
            let exitReason = '', estLtp = closeLtp, exitSpotVal = spot;
            if (advLtp <= op.sl) { exitReason = `SL (-${Math.round(bs.slPct * 100)}%)`; estLtp = op.sl; exitSpotVal = advSpot; }
            else if (favLtp >= op.target) { exitReason = `Target (+${Math.round(bs.tgtPct * 100)}%)`; estLtp = op.target; exitSpotVal = favSpot; }
            else if (isLastBar || cur.hm >= '15:15') { exitReason = 'EOD Close'; estLtp = closeLtp; exitSpotVal = spot; }

            if (exitReason) {
              const slip = Math.max(0.25, round2(estLtp * slipPct));
              const fillExit = Math.max(0.05, round2(estLtp - slip));
              const gross = round2((fillExit - op.entry) * op.qty);
              const chg = round2(op.entryCharges + estimateFnOCharges('SELL', op.qty, fillExit));
              const pnl = round2(gross - chg);
              bs.equity = round2(bs.equity + pnl);
              bs.fees = round2(bs.fees + chg);
              bs.dayNet = round2(bs.dayNet + pnl);
              if (isExp) { bs.expNet = round2(bs.expNet + pnl); bs.expTrades++; }
              else { bs.nonExpNet = round2(bs.nonExpNet + pnl); bs.nonExpTrades++; }
              bs.closed.push({
                botId: def.id, botName: def.name, date: dt, isExp,
                time: op.time, exitTime: cur.hm, holdMins: barsHeld * barMins,
                symbol: op.symbol, side: op.side, qty: op.qty,
                entry: op.entry, exit: fillExit, sl: op.sl, target: op.target,
                entrySpot: round2(op.entrySpot), exitSpot: round2(exitSpotVal),
                charges: chg, pnl, reason: exitReason, why: op.why
              });
              bs.open = null;
              if (bs.equity > bs.peak) bs.peak = bs.equity;
              const dd = bs.peak - bs.equity;
              if (dd > bs.maxDD) bs.maxDD = dd;
            }
          }

          if (!bs.open && !isLastBar && cur.hm >= '09:20' && cur.hm <= '15:10' && bs.dayTrades < 3) {
            const sig = def.id === 'smc_sniper' ? smcSig : hlSig;
            if (sig && !(sig.sigKey && bs.lastSigKey === sig.sigKey)) {
              const strike = def.strikeMode === 'ITM1' ? (sig.side === 'CE' ? atmStrike - atmStep : atmStrike + atmStep) : atmStrike;
              const entryRaw = Math.max(18, round2((stradBase / 2) + (def.strikeMode === 'ITM1' ? 28 : 0)));
              const slip = Math.max(0.25, round2(entryRaw * slipPct));
              const fillEntry = round2(entryRaw + slip);
              if (fillEntry * lotSz <= bs.equity) {
                if (sig.sigKey) bs.lastSigKey = sig.sigKey;
                bs.dayTrades++;
                bs.open = {
                  time: cur.hm, entryBi: bi, entrySpot: spot,
                  strike, side: sig.side, symbol: `${underlying} ${strike} ${sig.side}`,
                  qty: lotSz, entryRaw, entry: fillEntry,
                  sl: round2(fillEntry * (1 - bs.slPct)),
                  target: round2(fillEntry * (1 + bs.tgtPct)),
                  entryCharges: estimateFnOCharges('BUY', lotSz, fillEntry),
                  why: sig.why
                };
              }
            }
          }
        });
      }

      // Track daily summaries & update previous-day levels
      dailyLabels.push(dt.slice(5));
      targetBots.forEach(def => {
        const bs = bsMap[def.id];
        bs.dayPnl[dt] = bs.dayNet;
        dailyCurves[def.id].push(round2(bs.equity - cap));
      });
      if (runH > runL && isFinite(runH) && isFinite(runL)) {
        prevDayH = runH; prevDayL = runL; prevDayC = rows[rows.length - 1].bar.c;
        prevRange = Math.max(80, runH - runL);
      }
    }

    const summary = targetBots.map(def => {
      const bs = bsMap[def.id];
      const net = round2(bs.equity - cap);
      const winsArr = bs.closed.filter(t => t.pnl > 0);
      const lossArr = bs.closed.filter(t => t.pnl <= 0);
      const grossWin = winsArr.reduce((s, t) => s + t.pnl, 0);
      const grossLoss = Math.abs(lossArr.reduce((s, t) => s + t.pnl, 0));
      const pf = grossLoss > 0 ? round2(grossWin / grossLoss) : (grossWin > 0 ? 99 : 0);
      const exp = bs.closed.length ? round2(net / bs.closed.length) : 0;
      const avgHold = bs.closed.length ? Math.round(bs.closed.reduce((s, t) => s + (t.holdMins || 0), 0) / bs.closed.length) : 0;
      const dayVals = Object.keys(bs.dayPnl).map(d => ({ d, v: bs.dayPnl[d] })).sort((a, b) => b.v - a.v);
      return {
        id: def.id, name: def.name, ico: def.ico, slPct: bs.slPct, tgtPct: bs.tgtPct,
        trades: bs.closed.length, wins: winsArr.length, losses: lossArr.length,
        wr: bs.closed.length ? Math.round((winsArr.length / bs.closed.length) * 100) : 0,
        pf, exp, avgHold, net, roiPct: round2((net / cap) * 100), maxDD: round2(bs.maxDD), fees: bs.fees,
        expNet: bs.expNet, expTrades: bs.expTrades, nonExpNet: bs.nonExpNet, nonExpTrades: bs.nonExpTrades,
        bestDay: dayVals.length ? dayVals[0] : null,
        worstDay: dayVals.length ? dayVals[dayVals.length - 1] : null,
        curve: dailyCurves[def.id], closed: bs.closed
      };
    }).sort((a, b) => b.net - a.net);

    const allTrades = summary.reduce((acc, s) => acc.concat(s.closed), []).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    return {
      underlying, interval: tf, slProfile: profile, slipPct,
      tradingDays: dayOrder.length, candlesCount: norm.length,
      fromDate: dayOrder[0], toDate: dayOrder[dayOrder.length - 1],
      labels: dailyLabels, summary, allTrades
    };
  }

  function drawBacktestChart(bt) {
    const el = document.getElementById('botBtChart');
    if (!el || typeof Chart === 'undefined' || !bt) return;
    const isLight = document.body.classList.contains('light');
    const tickC = isLight ? '#525e58' : '#8b9893';
    const gridC = isLight ? 'rgba(24,24,20,.07)' : 'rgba(255,255,255,.06)';
    const colors = { smc_sniper: '#22c55e', hl_sweep: '#f97316' };
    ui.charts.botBt = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels: bt.labels,
        datasets: bt.summary.map(s => ({
          label: `${s.name} (-${Math.round(s.slPct * 100)}/+${Math.round(s.tgtPct * 100)})`,
          data: s.curve,
          borderColor: colors[s.id] || '#38bdf8',
          borderWidth: 2.3,
          tension: 0.2,
          pointRadius: bt.labels.length > 35 ? 0 : 2.5,
          fill: false
        }))
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickC, boxWidth: 11, font: { size: 10 } } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtINR(c.parsed.y, true)}` } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: tickC, font: { size: 10 }, maxTicksLimit: 12 } },
          y: { grid: { color: gridC }, ticks: { color: tickC, callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  function renderBotArenaHTML() {
    const bots = ensureBotsState();
    const lb = getBotLeaderboard();
    const bf = ui.botFilter || 'all';
    const openList = BOT_DEFS.map(d => bots.open[d.id]).filter(Boolean);
    const logs = (bf === 'all' ? bots.closed : bots.closed.filter(t => t.botId === bf)).slice(0, 60);
    const btCfg = ui.botBtCfg || { interval: '15min', days: 60, slProfile: 'default', slipPct: 0.005, filter: 'all' };
    const bt = ui.botBt;
    const btLogs = bt ? (btCfg.filter === 'all' ? bt.allTrades : bt.allTrades.filter(t => t.botId === btCfg.filter)).slice(0, 120) : [];
    return `
      <div class="card" style="margin-bottom:16px">
        <div class="sec-h" style="margin-top:0">
          <div><h2><i class="fas fa-robot txt-sky"></i> 7-Bot NIFTY Options Arena vs You</h2><div class="txt-dim" style="font-size:.72rem">Each bot starts with <b>${fmtINR(bots.capital)}</b> · Fixed 1 lot · Max 3 trades/day · Same 0.5% slippage + real F&amp;O charges · Strictly paper (₹0 risk).</div></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm prim" onclick="TK.runBotsNow(false)"><i class="fas fa-play"></i> Run Bots Now</button>
            <button type="button" class="btn sm" onclick="TK.runBotsNow(true)" title="Test entry rules even outside 09:20–15:10 IST"><i class="fas fa-vial txt-amber"></i> Test-Run</button>
            <button type="button" class="btn sm loss-btn" onclick="TK.resetBots()">Reset Bots</button>
          </div>
        </div>
        <div class="chart-box sm" style="margin-bottom:14px"><canvas id="botLeaderChart"></canvas></div>
        ${(function () {
      const ev = ui.botLastEval;
      if (!ev || !ev.reasons) return '';
      return `<div class="ins-item" style="margin-bottom:12px;flex-direction:column;align-items:stretch;gap:6px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <b style="font-size:.78rem"><i class="fas fa-stethoscope txt-amber"></i> Last ${ev.ignoreClock ? 'Test-Run' : 'Bot Check'} (${new Date(ev.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})</b>
              <span class="tag ${ev.entered ? 'win' : 'amber'}" style="font-size:.58rem">${ev.entered} entered · ${ev.exited} exited · ${ev.updated} repriced</span>
            </div>
            <div style="display:grid;gap:3px;font-size:.71rem">${BOT_DEFS.map(d => `<div><b>${esc(d.name)}:</b> <span class="${String(ev.reasons[d.id] || '').indexOf('ENTERED') === 0 ? 'txt-win' : 'txt-dim'}">${esc(ev.reasons[d.id] || '—')}</span></div>`).join('')}</div>
          </div>`;
    })()}
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Rank / Trader</th><th style="text-align:right">Equity</th><th style="text-align:right">Net P&amp;L</th><th style="text-align:right">ROI %</th><th style="text-align:right">Win Rate</th><th style="text-align:right">Open MTM</th><th>Status</th><th>Active</th></tr></thead>
          <tbody>${lb.map((r, i) => `<tr class="${r.isYou ? 'atm-row' : ''}">
            <td><b>#${i + 1} <i class="fas ${r.ico} txt-${r.col === 'win' ? 'win' : r.col === 'amber' ? 'amber' : 'sky'}"></i> ${esc(r.name)}</b><small class="txt-dim" style="display:block;font-size:.63rem">${esc(r.rule)}</small></td>
            <td style="text-align:right" class="tabular">${fmtINR(r.equity)}</td>
            <td style="text-align:right;font-weight:800" class="tabular ${r.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(r.net, true)}</td>
            <td style="text-align:right" class="tabular ${r.roiPct >= 0 ? 'txt-win' : 'txt-loss'}">${r.roiPct >= 0 ? '+' : ''}${r.roiPct}%</td>
            <td style="text-align:right" class="tabular">${r.wr}% <small class="txt-dim">(${r.wins}/${r.trades})</small></td>
            <td style="text-align:right" class="tabular ${r.openMtm > 0 ? 'txt-win' : r.openMtm < 0 ? 'txt-loss' : 'txt-dim'}">${r.openPos || r.openMtm ? fmtINR(r.openMtm, true) : '—'}</td>
            <td>${r.openPos ? `<span class="tag win" style="font-size:.57rem">${esc(r.openPos.symbol)}</span>` : r.isYou ? '<span class="tag amber" style="font-size:.57rem">BENCHMARK</span>' : '<span class="tag" style="font-size:.57rem">WAITING</span>'}</td>
            <td>${r.isBot ? `<input type="checkbox" ${r.enabled ? 'checked' : ''} onchange="TK.toggleBot('${r.id}',this.checked)">` : '—'}</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>

      ${openList.length ? `<div class="card" style="margin-bottom:16px;border-color:rgba(16,185,129,.35)">
        <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-bolt txt-win"></i> Open Bot Positions (${openList.length})</h2><span class="tag win" style="font-size:.58rem">LIVE PAPER</span></div>
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Entered</th><th>Bot</th><th>Option</th><th style="text-align:right">Entry → LTP</th><th style="text-align:right">SL / Target</th><th style="text-align:right">Open MTM</th><th>Entry Reason</th></tr></thead>
          <tbody>${openList.map(op => {
      const mtm = round2(((op.ltp || op.entry) - op.entry) * op.qty);
      return `<tr>
              <td class="tabular"><small>${esc(op.date || '')}<br><b>${esc(op.time || '—')}</b>${op.isTestRun ? ` <span class="tag amber" style="font-size:.46rem;padding:1px 4px">TEST</span>` : ''}${op.sigBarTime ? `<br><span class="txt-dim">bar ${esc(op.sigBarTime)}</span>` : ''}</small></td>
              <td><b>${esc(op.botName)}</b></td>
              <td class="tabular"><b>${esc(op.symbol)}</b><small class="txt-dim" style="display:block;font-size:.6rem">Qty ${op.qty}${op.entrySpot ? ` · Spot ${op.entrySpot}` : ''}</small></td>
              <td style="text-align:right" class="tabular">₹${op.entry} → ₹${op.ltp || op.entry}</td>
              <td style="text-align:right" class="tabular"><span class="txt-loss">SL ₹${op.sl != null ? op.sl : '—'}</span><small style="display:block" class="txt-win">Tgt ₹${op.target != null ? op.target : '—'}</small></td>
              <td style="text-align:right;font-weight:800" class="tabular ${mtm >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(mtm, true)}</td>
              <td><small class="txt-dim">${esc(op.why || '—')}</small></td>
            </tr>`;
    }).join('')}</tbody>
        </table></div>
      </div>` : ''}

      <div class="card">
        <div class="sec-h" style="margin-top:0">
          <h2>Bot Trade Log (${logs.length})</h2>
          <div class="chips">${[['all', 'All Bots']].concat(BOT_DEFS.map(d => [d.id, d.name])).map(c => `<button type="button" class="chip ${bf === c[0] ? 'active' : ''}" onclick="TK.setBotFilter('${c[0]}')">${esc(c[1])}</button>`).join('')}</div>
        </div>
        ${logs.length ? `<div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Date · Entry → Exit</th><th>Bot</th><th>Option</th><th style="text-align:right">Entry → Exit ₹</th><th style="text-align:right">SL / Target</th><th style="text-align:right">Fees</th><th style="text-align:right">Net P&amp;L</th><th>Entry Reason</th><th>Exit Reason</th></tr></thead>
          <tbody>${logs.map(t => {
      const hold = fmtHoldMins(t.time, t.exitTime, t.date, t.exitDate || t.date);
      const xDay = t.exitDate && t.date && t.exitDate !== t.date;
      const eMins = parseTimeMins(String(t.time || '').slice(0, 5));
      const xMins = parseTimeMins(String(t.exitTime || '').slice(0, 5));
      const isAfterHrs = t.isTestRun || (eMins != null && (eMins < 555 || eMins > 935)) || (xMins != null && (xMins < 555 || xMins > 935));
      return `<tr>
              <td class="tabular"><small>${esc(t.date || '—')}${xDay ? ` → ${esc(t.exitDate.slice(5))}` : ''}${isAfterHrs ? ` <span class="tag amber" style="font-size:.46rem;padding:1px 4px" title="Taken or closed outside 09:15–15:30 IST (manual Test-Run or after-hours check)">${t.isTestRun ? 'TEST' : 'AFTER-HRS'}</span>` : ''}<br><b>${esc(t.time || '—')}</b> → <b>${esc(t.exitTime || '—')}</b>${hold ? ` <span class="txt-dim">(${hold})</span>` : ''}${t.sigBarTime ? `<br><span class="txt-dim">signal bar ${esc(t.sigBarTime)}</span>` : ''}</small></td>
              <td><b>${esc(t.botName)}</b></td>
              <td class="tabular">${esc(t.symbol)}${t.entrySpot ? `<small class="txt-dim" style="display:block;font-size:.58rem">Spot ${t.entrySpot}${t.exitSpot ? `→${t.exitSpot}` : ''}</small>` : ''}</td>
              <td style="text-align:right" class="tabular">₹${t.entry} → ₹${t.exit}</td>
              <td style="text-align:right" class="tabular"><small class="txt-loss">SL ${t.sl != null ? '₹' + t.sl : '—'}</small><small class="txt-win" style="display:block">Tgt ${t.target != null ? '₹' + t.target : '—'}</small></td>
              <td style="text-align:right" class="tabular txt-dim">₹${t.charges}</td>
              <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
              <td style="max-width:210px"><small class="txt-dim">${esc(t.why || '—')}</small></td>
              <td><span class="tag ${String(t.reason || '').indexOf('Target') >= 0 ? 'win' : String(t.reason || '').indexOf('SL') >= 0 ? 'loss' : ''}" style="font-size:.56rem">${esc(t.reason || '—')}</span></td>
            </tr>`;
    }).join('')}</tbody>
        </table></div>` : `<div class="empty" style="padding:20px"><p>No bot trades closed yet. Bots auto-evaluate on every <b>Market Pulse</b> refresh during market hours (09:20–15:10 IST) — or click <b>Test-Run</b> to simulate immediately using current cached signals!</p></div>`}
      </div>

      <div class="card" style="margin-top:16px">
        <div class="sec-h" style="margin-top:0">
          <div>
            <h2><i class="fas fa-chart-area txt-win"></i> Multi-Day Kotak Candle Backtester <span class="tag sky" style="font-size:.56rem;vertical-align:middle">SMC + H/L SWEEP</span></h2>
            <div class="txt-dim" style="font-size:.72rem">Pulls up to <b>60–180 days</b> of real NIFTY historical candles from Kotak Neo (auto-chunked) and backtests <b>SMC Trap+FVG Sniper</b> &amp; <b>Day H/L Sweep Rev</b> with <b>no lookahead</b>.</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <select id="bt_tf" style="padding:6px 8px;border-radius:9px;border:1px solid var(--line-s);background:var(--chip);color:var(--text);font-size:.76rem">
              ${['5min', '10min', '15min', '30min'].map(tf => `<option value="${tf}" ${btCfg.interval === tf ? 'selected' : ''}>${tf}</option>`).join('')}
            </select>
            <select id="bt_days" style="padding:6px 8px;border-radius:9px;border:1px solid var(--line-s);background:var(--chip);color:var(--text);font-size:.76rem">
              ${[[30, '30 days'], [60, '60 days'], [120, '120 days (chunked)'], [180, '180 days (chunked)']].map(x => `<option value="${x[0]}" ${Number(btCfg.days) === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}
            </select>
            <select id="bt_sl" onchange="TK.rerunBacktestCached()" title="Instant re-run using cached candles" style="padding:6px 8px;border-radius:9px;border:1px solid var(--line-s);background:var(--chip);color:var(--text);font-size:.76rem">
              ${[['default', 'Default SL/Tgt'], ['tight', 'Tight -15/+45'], ['wide', 'Wide -25/+75'], ['scalp', 'Scalp -12/+30']].map(x => `<option value="${x[0]}" ${btCfg.slProfile === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}
            </select>
            <select id="bt_slip" onchange="TK.rerunBacktestCached()" title="Slippage stress test" style="padding:6px 8px;border-radius:9px;border:1px solid var(--line-s);background:var(--chip);color:var(--text);font-size:.76rem">
              ${[[0.005, 'Slip 0.5%'], [0.01, 'Slip 1.0%'], [0.015, 'Slip 1.5%']].map(x => `<option value="${x[0]}" ${Number(btCfg.slipPct) === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}
            </select>
            <button type="button" class="btn sm prim" id="btRunBtn" onclick="TK.runKotakBacktest()" ${ui.botBtLoading ? 'disabled' : ''}><i class="fas ${ui.botBtLoading ? 'fa-spinner fa-spin' : 'fa-play'}"></i> ${ui.botBtLoading ? 'Fetching…' : 'Run Backtest'}</button>
          </div>
        </div>
        ${ui.botBtErr ? `<div class="ins-item" style="border-color:rgba(239,68,68,.4);margin-bottom:10px"><small class="txt-loss"><b>Backtest Error:</b> ${esc(ui.botBtErr)}</small></div>` : ''}
        ${bt ? `
          <div class="txt-dim" style="font-size:.72rem;margin-bottom:10px">
            <b>${esc(bt.fromDate)} → ${esc(bt.toDate)}</b> · <span class="tag win" style="font-size:.55rem">${bt.tradingDays} trading days · ${bt.candlesCount} ${esc(bt.interval)} candles</span> · <b>Delta–Theta proxy</b> (ATR-scaled ATM straddle, 0.62 1-ITM delta, ${(bt.slipPct * 100).toFixed(1)}% slippage, real F&amp;O charges).${ui.botBtNote ? ` <span class="txt-amber">· ${esc(ui.botBtNote)}</span>` : ''}
          </div>
          <div class="chart-box sm" style="margin-bottom:14px"><canvas id="botBtChart"></canvas></div>
          <div class="tbl-wrap" style="margin-bottom:12px"><table class="tbl">
            <thead><tr><th>Bot (SL / Target)</th><th style="text-align:right">Net P&amp;L</th><th style="text-align:right">ROI</th><th style="text-align:right">Trades / WR</th><th style="text-align:right">Profit Factor</th><th style="text-align:right">Expectancy</th><th style="text-align:right">Max DD</th><th style="text-align:right">Expiry / Normal</th><th style="text-align:right">Avg Hold</th><th>Best / Worst</th></tr></thead>
            <tbody>${bt.summary.map(s => `<tr>
              <td><b>${esc(s.name)}</b><small class="txt-dim" style="display:block;font-size:.6rem">-${Math.round(s.slPct * 100)}% SL / +${Math.round(s.tgtPct * 100)}% Tgt · Fees ₹${s.fees}</small></td>
              <td style="text-align:right;font-weight:800" class="tabular ${s.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(s.net, true)}</td>
              <td style="text-align:right" class="tabular ${s.roiPct >= 0 ? 'txt-win' : 'txt-loss'}">${s.roiPct >= 0 ? '+' : ''}${s.roiPct}%</td>
              <td style="text-align:right" class="tabular">${s.wr}% <small class="txt-dim">(${s.wins}W/${s.losses}L)</small></td>
              <td style="text-align:right" class="tabular"><b>${s.pf >= 99 ? '∞' : s.pf}</b></td>
              <td style="text-align:right" class="tabular ${s.exp >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(s.exp, true)}</td>
              <td style="text-align:right" class="tabular txt-loss">-${fmtINR(s.maxDD)}</td>
              <td style="text-align:right" class="tabular"><small><span class="${s.expNet >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(s.expNet)}</span> (${s.expTrades}t) / <span class="${s.nonExpNet >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(s.nonExpNet)}</span> (${s.nonExpTrades}t)</small></td>
              <td style="text-align:right" class="tabular">${s.avgHold}m</td>
              <td><small class="txt-win">${s.bestDay ? fmtShortINR(s.bestDay.v) : '—'}</small> / <small class="txt-loss">${s.worstDay ? fmtShortINR(s.worstDay.v) : '—'}</small></td>
            </tr>`).join('')}</tbody>
          </table></div>
          <div class="sec-h" style="margin:6px 0 8px">
            <b style="font-size:.82rem">Backtest Trade Log (${bt.allTrades.length} total${btLogs.length < bt.allTrades.length ? `, showing ${btLogs.length}` : ''})</b>
            <div class="chips">${[['all', 'All'], ['smc_sniper', 'SMC Sniper'], ['hl_sweep', 'Day H/L Sweep']].map(c => `<button type="button" class="chip ${btCfg.filter === c[0] ? 'active' : ''}" onclick="TK.setBtFilter('${c[0]}')">${c[1]}</button>`).join('')}</div>
          </div>
          ${btLogs.length ? `<div class="tbl-wrap"><table class="tbl">
            <thead><tr><th>Date · Entry → Exit</th><th>Bot</th><th>Option</th><th style="text-align:right">Entry → Exit ₹</th><th style="text-align:right">SL / Target</th><th style="text-align:right">Fees</th><th style="text-align:right">Net P&amp;L</th><th>Entry Reason</th><th>Exit Reason</th></tr></thead>
            <tbody>${btLogs.map(t => `<tr>
              <td class="tabular"><small>${esc(t.date)}${t.isExp ? ' <span class="tag amber" style="font-size:.48rem;padding:1px 4px">EXP</span>' : ''}<br><b>${esc(t.time)}</b> → <b>${esc(t.exitTime)}</b> <span class="txt-dim">(${t.holdMins}m)</span></small></td>
              <td><b>${esc(t.botName)}</b></td>
              <td class="tabular">${esc(t.symbol)}<small class="txt-dim" style="display:block;font-size:.58rem">Spot ${t.entrySpot}→${t.exitSpot}</small></td>
              <td style="text-align:right" class="tabular">₹${t.entry} → ₹${t.exit}</td>
              <td style="text-align:right" class="tabular"><small class="txt-loss">SL ₹${t.sl}</small><small class="txt-win" style="display:block">Tgt ₹${t.target}</small></td>
              <td style="text-align:right" class="tabular txt-dim">₹${t.charges}</td>
              <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
              <td style="max-width:210px"><small class="txt-dim">${esc(t.why || '—')}</small></td>
              <td><span class="tag ${String(t.reason).indexOf('Target') >= 0 ? 'win' : String(t.reason).indexOf('SL') >= 0 ? 'loss' : ''}" style="font-size:.55rem">${esc(t.reason)}</span></td>
            </tr>`).join('')}</tbody>
          </table></div>` : `<div class="txt-dim" style="font-size:.76rem">No trades triggered across ${bt.tradingDays} days with current settings.</div>`}
        ` : `<div class="empty" style="padding:18px"><p>Click <b>Run Backtest</b> to fetch real multi-day NIFTY candles from Kotak Neo (requires <code>app-script.gs</code> <b>v29</b>) and evaluate <b>SMC Trap+FVG Sniper</b> &amp; <b>Day H/L Sweep Rev</b> across 30–180 days! Change SL/Target or Slippage anytime for an <b>instant zero-API re-test</b>.</p></div>`}
      </div>

      ${(function () {
      const dates = getReplayableDates();
      const rep = ui.botReplay;
      return `<div class="card" style="margin-top:16px">
          <div class="sec-h" style="margin-top:0">
            <div>
              <h2><i class="fas fa-clock-rotate-left txt-amber"></i> Single-Day Replay (All 7 Bots)</h2>
              <div class="txt-dim" style="font-size:.72rem">Replay any saved session bar-by-bar (15m candles + PCR snapshots) using the exact live bot rules — no future cache leaks. <b>Note:</b> <i>Test-Run</i> evaluates only <b>now's single live snapshot</b> (real LTP, stays open); <i>Day Replay</i> simulates <b>09:15→15:15</b> bar-by-bar (Delta–Theta proxy, closes by EOD).</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              ${dates.length ? `<select id="rep_date" style="padding:6px 10px;border-radius:9px;border:1px solid var(--line-s);background:var(--chip);color:var(--text);font-size:.78rem">${dates.map(d => `<option value="${esc(d.date)}" ${rep && rep.date === d.date ? 'selected' : ''}>${esc(d.date)} (${d.candleCount >= 3 ? `${d.candleCount}c` : ''}${d.candleCount >= 3 && d.hist.length ? '+' : ''}${d.hist.length ? `${d.hist.length}p` : ''})</option>`).join('')}</select>
              <button type="button" class="btn sm prim" onclick="TK.runBotReplay()"><i class="fas fa-play"></i> Replay Day</button>` : `<span class="tag">Need 3+ candles or 2+ PCR bars</span>`}
            </div>
          </div>
          ${rep ? `
            <div class="txt-dim" style="font-size:.72rem;margin-bottom:10px">
              Replayed <b>${esc(rep.date)}</b> · <span class="tag ${rep.candleBars ? 'win' : 'amber'}" style="font-size:.55rem">${rep.source === 'candles+pcr' ? `${rep.candleBars} 15m candles + ${rep.pcrBars} PCR bars` : rep.source === 'candles' ? `${rep.candleBars} 15m candles (no PCR bars)` : `${rep.pcrBars} PCR bars only`}</span> · Spot ${rep.spotOpen} → ${rep.spotClose}${rep.isExp ? ' · <b>Expiry theta</b>' : ''} · <b>Delta-Theta proxy</b> (0.50 ATM / 0.62 1-ITM + 0.5% slippage + real F&amp;O charges).
              ${rep.userDayCount ? ` · <b>Your actual P&amp;L that day: <span class="${rep.userDayNet >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(rep.userDayNet, true)}</span> (${rep.userDayCount}t)</b>` : ''}
            </div>
            <div class="chart-box sm" style="margin-bottom:14px"><canvas id="botReplayChart"></canvas></div>
            <div class="tbl-wrap" style="margin-bottom:12px"><table class="tbl">
              <thead><tr><th>Rank / Bot</th><th style="text-align:right">Sim Net P&amp;L</th><th style="text-align:right">ROI (₹50K)</th><th style="text-align:right">Win Rate</th><th style="text-align:right">Max DD</th><th style="text-align:right">Fees</th></tr></thead>
              <tbody>${rep.summary.map((s, i) => `<tr>
                <td><b>#${i + 1} ${esc(s.name)}</b></td>
                <td style="text-align:right;font-weight:800" class="tabular ${s.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(s.net, true)}</td>
                <td style="text-align:right" class="tabular ${s.roiPct >= 0 ? 'txt-win' : 'txt-loss'}">${s.roiPct >= 0 ? '+' : ''}${s.roiPct}%</td>
                <td style="text-align:right" class="tabular">${s.wr}% <small class="txt-dim">(${s.wins}/${s.trades})</small></td>
                <td style="text-align:right" class="tabular txt-loss">-${fmtINR(s.maxDD)}</td>
                <td style="text-align:right" class="tabular txt-dim">₹${s.fees}</td>
              </tr>`).join('')}</tbody>
            </table></div>
            ${rep.allTrades.length ? `<div class="tbl-wrap"><table class="tbl">
              <thead><tr><th>Entry → Exit</th><th>Bot</th><th>Option</th><th style="text-align:right">Entry → Exit ₹</th><th style="text-align:right">SL / Target</th><th style="text-align:right">Fees</th><th style="text-align:right">P&amp;L</th><th>Entry Reason</th><th>Exit Reason</th></tr></thead>
              <tbody>${rep.allTrades.map(t => {
        const hold = fmtHoldMins(t.time, t.exitTime);
        return `<tr>
                  <td class="tabular"><small><b>${esc(t.time)}</b> → <b>${esc(t.exitTime)}</b>${hold ? `<br><span class="txt-dim">${hold}</span>` : ''}</small></td>
                  <td><b>${esc(t.botName)}</b></td>
                  <td class="tabular">${esc(t.symbol)}${t.entrySpot ? `<small class="txt-dim" style="display:block;font-size:.58rem">Spot ${t.entrySpot}→${t.exitSpot}</small>` : ''}</td>
                  <td style="text-align:right" class="tabular">₹${t.entry} → ₹${t.exit}</td>
                  <td style="text-align:right" class="tabular"><small class="txt-loss">SL ₹${t.sl != null ? t.sl : '—'}</small><small class="txt-win" style="display:block">Tgt ₹${t.target != null ? t.target : '—'}</small></td>
                  <td style="text-align:right" class="tabular txt-dim">₹${t.charges}</td>
                  <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
                  <td style="max-width:210px"><small class="txt-dim">${esc(t.why || '—')}</small></td>
                  <td><span class="tag ${String(t.reason).indexOf('Target') >= 0 ? 'win' : String(t.reason).indexOf('SL') >= 0 ? 'loss' : ''}" style="font-size:.55rem">${esc(t.reason)}</span></td>
                </tr>`;
      }).join('')}</tbody>
            </table></div>` : `<div class="txt-dim" style="font-size:.76rem">${esc(rep.zeroReason || `No bots triggered entries on ${rep.date} (choppy/flat bars).`)}</div>`}
          ` : `<div class="empty" style="padding:18px"><p>${dates.length ? 'Select a saved date and click <b>Replay Day</b> to simulate every 15-minute bar across all 7 bots!' : 'Fetch Market Pulse candles (3+ 15m bars) or log 2+ 15-min PCR snapshots (turn <b>Auto 15m ON</b>) — then replay the entire day anytime!'}</p></div>`}
        </div>`;
    })()}
    `;
  }

  function renderPaperDesk(root) {
    destroyCharts();
    const pTab = ui.paperTab || 'arena';
    const pp = state.paper || { capital: 100000, slippage: true, open: [], closed: [] };
    const st = getPaperStats();
    const pre = ui.paperPreset || {};
    const u = pre.underlying || ui.market.underlying || 'NIFTY';
    const mp = loadMpCache(u);
    const oc = mp && mp.optionChain;
    const strikes = (oc && Array.isArray(oc.chain)) ? oc.chain.map(r => r.strike) : [];
    const defStrike = pre.strike || (oc && oc.atmStrike) || (strikes[0] || (u === 'BANKNIFTY' ? 54000 : 25500));
    const defOpt = pre.optType || 'CE';
    const defPrice = pre.entry || getLiveOptionLtp(u, defStrike, defOpt) || 100;
    const defSl = pre.sl || round2(defPrice * 0.75);
    const defTgt = pre.target || round2(defPrice * 1.40);
    const lotSz = u === 'BANKNIFTY' ? 30 : Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 65));

    root.innerHTML = `
      <div class="ph">
        <div>
          <h1><i class="fas fa-flask txt-emerald"></i> Paper Trading &amp; Bot Arena <span class="tag win" style="vertical-align:middle;font-size:.58rem">₹0 RISK</span></h1>
          <p>Trade manually or race <b>7 live NIFTY option-buying bots (₹50K each)</b> against yourself using real Kotak Neo LTPs — realistic slippage &amp; charges included.</p>
        </div>
        <div class="ph-actions">
          <button type="button" class="btn" onclick="TK.refreshPaperLive()"><i class="fas fa-arrows-rotate"></i> Refresh Live LTP</button>
          <button type="button" class="btn" onclick="TK.openTradeGateModal()"><i class="fas fa-shield-halved txt-amber"></i> Trade Gate</button>
          <button type="button" class="btn sm loss-btn" onclick="TK.resetPaperAccount()"><i class="fas fa-rotate-left"></i> Reset Manual</button>
        </div>
      </div>

      <div class="sub-tabs" role="tablist">
        <button type="button" class="sub-tab ${pTab === 'arena' ? 'on' : ''}" onclick="TK.setPaperTab('arena')"><i class="fas fa-robot"></i><span>7-Bot Arena vs You</span><small>7×₹50K</small></button>
        <button type="button" class="sub-tab ${pTab === 'manual' ? 'on' : ''}" onclick="TK.setPaperTab('manual')"><i class="fas fa-hand-pointer"></i><span>Manual Paper Desk</span>${pp.open.length ? `<small>${pp.open.length}</small>` : ''}</button>
      </div>

      <div class="tk-tab-pane ${pTab === 'arena' ? 'on' : ''}">${renderBotArenaHTML()}</div>
      <div class="tk-tab-pane ${pTab === 'manual' ? 'on' : ''}">

      <div class="prop-kpis" style="margin-bottom:16px">
        <div class="prop-tile"><span>Virtual Equity</span><b class="tabular ${st.equity >= st.capital ? 'txt-win' : 'txt-loss'}">${fmtINR(st.equity)}</b><small>Start: ${fmtINR(st.capital)} · Cash: ${fmtINR(st.cash)}</small></div>
        <div class="prop-tile"><span>Open MTM P&amp;L</span><b class="tabular ${st.openMtm >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(st.openMtm, true)}</b><small>${pp.open.length} open · Deployed ${fmtINR(st.deployed)}</small></div>
        <div class="prop-tile"><span>Today Realized</span><b class="tabular ${st.todayRealized >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(st.todayRealized, true)}</b><small>Total closed: ${fmtINR(st.realized, true)}</small></div>
        <div class="prop-tile"><span>Paper Win Rate</span><b class="tabular">${st.wr}%</b><small>${st.wins}/${st.totalClosed} wins · Fees ${fmtINR(st.charges)}</small></div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;align-items:start">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Simulated Option Buy Ticket</h2><span class="tag amber">Option Buyer</span></div>
          <div class="frow">
            <div class="fg"><label>Index</label><select id="pp_u" onchange="TK.paperPickSync()"><option value="NIFTY" ${u === 'NIFTY' ? 'selected' : ''}>NIFTY (${lotSz}/lot)</option><option value="BANKNIFTY" ${u === 'BANKNIFTY' ? 'selected' : ''}>BANKNIFTY (30/lot)</option></select></div>
            <div class="fg"><label>Option Side</label><select id="pp_opt" onchange="TK.paperPickSync()"><option value="CE" ${defOpt === 'CE' ? 'selected' : ''}>CE (Call Buy)</option><option value="PE" ${defOpt === 'PE' ? 'selected' : ''}>PE (Put Buy)</option></select></div>
          </div>
          <div class="frow">
            <div class="fg"><label>Strike</label>${strikes.length ? `<select id="pp_strike" onchange="TK.paperPickSync()">${strikes.map(s => `<option value="${s}" ${Number(s) === Number(defStrike) ? 'selected' : ''}>${s}${oc && s === oc.atmStrike ? ' (ATM)' : ''}</option>`).join('')}</select>` : `<input id="pp_strike" type="number" value="${defStrike}">`}</div>
            <div class="fg"><label>Lots</label><input id="pp_lots" type="number" min="1" max="50" value="1"></div>
          </div>
          <div class="frow-3">
            <div class="fg"><label>Buy Price (LTP ₹)</label><input id="pp_price" type="number" step="0.05" value="${defPrice}"></div>
            <div class="fg"><label>Auto SL (₹)</label><input id="pp_sl" type="number" step="0.05" value="${defSl}"></div>
            <div class="fg"><label>Auto Target (₹)</label><input id="pp_tgt" type="number" step="0.05" value="${defTgt}"></div>
          </div>
          <div class="fg"><label>Setup / Reason</label><input id="pp_note" placeholder="e.g. VWAP pullback + PCR rising" value="${esc(pre.note || '')}"></div>
          <label class="toggle-row" style="margin-bottom:12px"><input type="checkbox" ${pp.slippage ? 'checked' : ''} onchange="TK.togglePaperSlippage(this.checked)"><span><b>Simulate realistic slippage (~0.5% / ₹0.25)</b> so results stay honest</span></label>
          <button type="button" class="btn prim" style="width:100%;justify-content:center" onclick="TK.placePaperOrder()"><i class="fas fa-bolt"></i> Execute Paper BUY</button>
          ${!oc ? `<div class="txt-dim" style="font-size:.69rem;margin-top:8px">Tip: Fetch live data in <b>Market Pulse</b> once to auto-fill real Kotak Option Chain strikes &amp; LTPs!</div>` : ''}
        </div>

        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Open Paper Positions (${pp.open.length})</h2><span class="tag ${st.openMtm >= 0 ? 'win' : 'loss'}">${fmtINR(st.openMtm, true)}</span></div>
          ${pp.open.length ? pp.open.map(p => {
      const mtm = round2(((p.ltp || p.entry) - p.entry) * p.qty);
      const pct = p.entry ? round2((((p.ltp || p.entry) - p.entry) / p.entry) * 100) : 0;
      return `<div class="row-item" style="flex-direction:column;align-items:stretch;gap:8px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <div><b>${esc(p.symbol)}</b> <span class="tag ${p.optType === 'PE' ? 'loss' : 'win'}" style="font-size:.55rem">${p.lots}L (${p.qty})</span><div class="txt-dim" style="font-size:.7rem">Entry ₹${p.entry} · LTP <b>₹${p.ltp || p.entry}</b> · ${p.sl ? 'SL ₹' + p.sl : 'No SL'} · ${p.target ? 'T ₹' + p.target : 'No Tgt'}</div></div>
                <div style="text-align:right"><b class="tabular ${mtm >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.02rem">${fmtINR(mtm, true)}</b><div class="tabular txt-dim" style="font-size:.68rem">${pct >= 0 ? '+' : ''}${pct}%</div></div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                <button type="button" class="btn sm loss-btn" onclick="TK.exitPaperPosition('${esc(p.id)}')">Exit @ ₹${p.ltp || p.entry}</button>
                <button type="button" class="btn sm" onclick="TK.exitPaperPositionCustom('${esc(p.id)}')">Custom Exit</button>
              </div>
            </div>`;
    }).join('') : `<div class="empty" style="padding:26px"><i class="fas fa-flask txt-dim"></i><p>No open paper trades. Place a simulated CE/PE buy on the left or tap <b>Paper Buy</b> on Market Pulse.</p></div>`}
        </div>
      </div>

      <div class="card">
        <div class="sec-h" style="margin-top:0"><h2>Paper Trade History (${pp.closed.length})</h2><span class="txt-dim" style="font-size:.72rem">Includes estimated ₹20/leg + STT + GST</span></div>
        ${pp.closed.length ? `<div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Date / Time</th><th>Option</th><th style="text-align:right">Qty</th><th style="text-align:right">Entry → Exit</th><th style="text-align:right">Fees</th><th style="text-align:right">Net P&amp;L</th><th>Reason</th><th></th></tr></thead>
          <tbody>${pp.closed.slice(0, 60).map(t => `<tr>
            <td class="tabular"><small>${esc(t.date)} · ${esc(t.time)}→${esc(t.exitTime || '')}</small></td>
            <td><b>${esc(t.symbol)}</b></td>
            <td style="text-align:right" class="tabular">${t.qty}</td>
            <td style="text-align:right" class="tabular">₹${t.entry} → ₹${t.exit}</td>
            <td style="text-align:right" class="tabular txt-dim">₹${t.charges}</td>
            <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
            <td><span class="tag" style="font-size:.58rem">${esc(t.reason || 'Manual')}</span></td>
            <td><button type="button" class="btn sm" style="padding:3px 7px;font-size:.66rem" title="Copy to real journal" onclick="TK.copyPaperToJournal('${esc(t.id)}')">→ Log</button></td>
          </tr>`).join('')}</tbody>
        </table></div>` : `<div class="empty" style="padding:20px"><p>Closed paper trades appear here so you can review your discipline before risking real money.</p></div>`}
      </div>
      </div>
    `;
    if (pTab === 'arena') {
      drawBotLeaderChart(getBotLeaderboard());
      if (ui.botBt) drawBacktestChart(ui.botBt);
      if (ui.botReplay) drawReplayChart(ui.botReplay);
    }
  }

  /* ===================== 2. CALENDAR HEATMAP ===================== */
  function renderCalendar(root) {
    if (!ui.calMonth) { const d = new Date(); ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    const [yy, mm] = ui.calMonth.split('-').map(Number);
    const first = new Date(yy, mm - 1, 1), last = new Date(yy, mm, 0);
    const byDay = groupByDay(state.trades), today = localDay();
    const ms = calcStats(state.trades.filter(t => t.date.startsWith(ui.calMonth)));
    const cells = [];
    for (let p = 0; p < first.getDay(); p++) cells.push(`<div class="cal-cell empty"></div>`);
    for (let day = 1; day <= last.getDate(); day++) {
      const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const wd = new Date(yy, mm - 1, day).getDay(), wknd = wd === 0 || wd === 6, holName = !wknd ? isHoliday(iso) : '', info = byDay[iso];
      let cls = '';
      if (info) {
        if (info.pnl > 0) cls = info.pnl > 6000 ? 'g3' : info.pnl > 2500 ? 'g2' : 'g1';
        else if (info.pnl < 0) cls = info.pnl < -5000 ? 'r3' : info.pnl < -2000 ? 'r2' : 'r1';
      }
      cells.push(`<button type="button" class="cal-cell ${wknd ? 'wknd' : ''} ${holName && !info ? 'hol' : ''} ${iso === today ? 'today' : ''} ${cls}" ${holName ? `title="NSE Holiday: ${esc(holName)}"` : ''} onclick="TK.openDayDrawer('${iso}')">
        <div class="cal-d-top"><span>${day}</span><span style="display:inline-flex;align-items:center;gap:3px">${(function(){var dp=getDayPlanStatus(iso);return dp?`<i class="fas fa-compass cal-pm ${dp.against?'bad':dp.aligned?'ok':'neu'}" title="Game Plan: ${esc(dp.dir||dp.plan.bias||'Set')}${dp.against?' · '+dp.against+' vs plan':dp.aligned?' · Aligned':''}"></i>`:'';})()}${holName ? '<span class="hol-badge">HOL</span>' : ''}${isExpiryDay(iso) && !wknd && !holName ? '<span style="font-size:.54rem;color:var(--amber);font-weight:800">EXP</span>' : ''}${info && isDayAllRules(iso) ? '<i class="fas fa-star cal-star"></i>' : ''}</span></div>
        ${info ? `<div class="cal-pnl ${info.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(info.pnl)}</div><div class="cal-tr">${info.trades.length} trade${info.trades.length > 1 ? 's' : ''}</div>` : (holName ? `<div class="hol-name">${esc(holName)}</div>` : (wknd ? '<div class="cal-tr">Off</div>' : ''))}
      </button>`);
    }
    root.innerHTML = `
      <div class="ph">
        <div><h1>Daily P&amp;L Calendar</h1><p>Click any date for trades, pre-market plan, rules checklist &amp; reflections. <b>EXP</b> marks expiry days, <b>HOL</b> marks NSE holidays, ★ marks all rules followed.</p></div>
        <div class="ph-actions"><span class="tag ${ms.net >= 0 ? 'win' : 'loss'}">Month: ${fmtINR(ms.net, true)}</span><span class="tag">${ms.greenDays}/${ms.days} Green</span></div>
      </div>
      <div class="card">
        <div class="cal-head">
          <div class="cal-nav"><button type="button" class="icon-btn" onclick="TK.shiftMonth(-1)"><i class="fas fa-chevron-left"></i></button><h2>${first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2><button type="button" class="icon-btn" onclick="TK.shiftMonth(1)"><i class="fas fa-chevron-right"></i></button></div>
          <div class="chips"><button type="button" class="chip" onclick="TK.openHolidaysModal()"><i class="fas fa-calendar-xmark"></i> NSE Holidays</button><button type="button" class="chip" onclick="TK.shiftMonth(0)">Today</button><button type="button" class="chip active" onclick="TK.openTradeModal()">+ Log Trade</button></div>
        </div>
        <div class="cal-grid">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="cal-dow">${d}</div>`).join('')}${cells.join('')}</div>
      </div>`;
  }

  function openDayDrawer(iso) {
    const trades = state.trades.filter(t => t.date === iso);
    const total = round2(trades.reduce((a, b) => a + b.pnl, 0));
    const note = state.dayNotes[iso] || { mood: 'Calm', note: '' };
    const plan = state.prePlans[iso] || {};
    const log = state.ruleLogs[iso] || {}, holName = isHoliday(iso);
    document.getElementById('dayDrawerInner').innerHTML = `
      <div class="modal-head"><div><h2>${fmtDate(iso)}</h2><div class="txt-dim" style="font-size:.77rem">${!isWeekday(iso) ? 'Weekend' : holName ? ('Market Holiday · ' + esc(holName)) : (isExpiryDay(iso) ? 'Expiry Day ⚡' : 'Market Day')} · ${trades.length} trade${trades.length === 1 ? '' : 's'}</div></div><button type="button" class="icon-btn" onclick="closeDayDrawer()"><i class="fas fa-xmark"></i></button></div>
      ${isWeekday(iso) ? `<div style="display:flex;justify-content:flex-end;margin-top:-6px;margin-bottom:6px"><button type="button" class="btn sm ${holName ? 'loss-btn' : ''}" onclick="TK.toggleHoliday('${iso}')"><i class="fas ${holName ? 'fa-calendar-check' : 'fa-calendar-xmark'}"></i> ${holName ? 'Remove Holiday' : 'Mark as Holiday'}</button></div>` : ''}
      <div class="card" style="background:${total > 0 ? 'var(--t-win)' : total < 0 ? 'var(--t-loss)' : 'var(--chip)'};display:flex;justify-content:space-between;align-items:center">
        <div><span class="txt-dim" style="font-size:.7rem;font-weight:700;text-transform:uppercase">Day Net P&amp;L</span><div class="hero-pnl tabular ${total >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.75rem">${fmtINR(total, true)}</div></div>
        <button type="button" class="btn prim sm" onclick="TK.openTradeModal(null,'${iso}')"><i class="fas fa-plus"></i> Add</button>
      </div>
      ${(function () {
      const dp = getDayPlanStatus(iso);
      const meta = dp ? getPmMeta(dp.dir) : null;
      if (!dp) {
        return `<div class="ins-item" style="justify-content:space-between;align-items:center"><div style="display:flex;gap:10px;align-items:center"><span class="ico sm amber"><i class="fas fa-compass"></i></span><div><b>No Pre-Market Plan</b><span>Add your morning view to validate these trades.</span></div></div><button type="button" class="btn sm" onclick="TK.openPreMarketModal('${iso}')">+ Plan</button></div>`;
      }
      return `<div class="pm-card ${dp.against > 0 ? 'is-bad' : ''}" style="margin:0;padding:11px 12px">
          <div class="pm-head" style="margin-bottom:8px">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><i class="fas fa-compass txt-amber"></i><b style="font-size:.82rem">Game Plan</b>${meta ? `<span class="tag ${meta.cls}">${esc(meta.short)}</span>` : ''}${dp.against > 0 ? `<span class="tag loss">${dp.against} vs plan</span>` : dp.aligned > 0 ? `<span class="tag win">${dp.aligned}/${dp.total} aligned</span>` : ''}</div>
            <button type="button" class="btn sm" style="padding:4px 9px;font-size:.7rem" onclick="TK.openPreMarketModal('${iso}')"><i class="fas fa-pen"></i> Edit</button>
          </div>
          <div style="font-size:.74rem;display:grid;gap:3px">
            ${dp.plan.bias ? `<div><span class="txt-dim">Bias:</span> <b>${esc(dp.plan.bias)}</b></div>` : ''}
            ${dp.plan.levels ? `<div><span class="txt-dim">Levels:</span> <b>${esc(dp.plan.levels)}</b></div>` : ''}
            ${dp.plan.focus ? `<div><span class="txt-dim">Setup:</span> <b>${esc(dp.plan.focus)}</b></div>` : ''}
          </div>
        </div>`;
    })()}
      ${(function(){ var ds = buildLiveDaySignals(iso).filter(x => x.level === 'stop' || x.level === 'warn'); return ds.length ? `<div style="margin-bottom:8px">${renderSignalList(ds, true)}</div>` : ''; })()}
      <div><h3 style="font-size:.82rem;margin-bottom:8px">Trades</h3>
        ${trades.length ? trades.map(t => {
      const pv = validateTradeAgainstPlan(t, plan);
      const pTag = pv.status === 'against' ? ` <span class="tag loss" style="font-size:.58rem" title="${esc(pv.reason)}">Vs Plan ✗</span>` : pv.status === 'aligned' ? ` <span class="tag win" style="font-size:.58rem" title="${esc(pv.reason)}">Plan ✓</span>` : '';
      return `<div class="row-item" style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')"><span class="ico sm ${t.optType === 'PE' ? 'pink' : 'sky'}">${esc(t.optType)}</span><div class="ri-m"><b>${esc(t.symbol)}${pTag}</b><small>${esc(t.side || 'BUY')} · ${esc(t.time || '—')}${t.exitTime ? '→' + esc(t.exitTime) : ''} · ${esc(t.grade || '')}</small></div><b class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</b></div>`;
    }).join('') : '<p class="txt-dim" style="font-size:.79rem">No trades logged.</p>'}
      </div>
      <div><h3 style="font-size:.82rem;margin-bottom:4px">Daily Rule Checklist</h3><div class="txt-dim" style="font-size:.69rem;margin-bottom:8px">Tap to cycle: Unmarked → Followed ✓ → Broken ✗</div>
        ${state.rules.map(r => `<div class="rule-card ${log[r.id] === true ? 'checked' : log[r.id] === false ? 'broken' : ''}" style="padding:9px 11px;margin-bottom:6px;cursor:pointer" onclick="TK.cycleRule('${iso}','${r.id}')"><span class="rule-chk"><i class="fas ${log[r.id] === false ? 'fa-xmark' : 'fa-check'}"></i></span><div style="flex:1;min-width:0"><b style="font-size:.8rem">${esc(r.title)}</b><small class="txt-dim" style="display:block;font-size:.67rem">${esc(r.cat)} · +${r.xp} / -${r.penalty} XP</small></div></div>`).join('')}
      </div>
      <div class="fg"><label>End-of-Day Reflection</label><select id="dn_mood" style="margin-bottom:8px">${['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'].map(m => `<option ${note.mood === m ? 'selected' : ''}>${m}</option>`).join('')}</select><textarea id="dn_note" placeholder="What went well? Lessons for tomorrow?">${esc(note.note || '')}</textarea><button type="button" class="btn prim sm" style="margin-top:8px" onclick="TK.saveDayNote('${iso}')"><i class="fas fa-save"></i> Save Reflection</button></div>`;
    document.getElementById('dayDrawer').classList.add('show');
  }
  function closeDayDrawer() { document.getElementById('dayDrawer').classList.remove('show'); }

  /* ===================== 3. DEEP ANALYTICS ===================== */
  function renderAnalytics(root) {
    const trades = filterTradesByRange(state.trades, ui.range);
    const s = calcStats(trades), cp = calcCePe(trades), slots = calcTimeSlots(trades), mx = calcCePeMatrix(trades);
    const dows = calcDow(trades), ri = calcRuleImpact(trades), exp = calcExpiryEdge(trades), leak = detectEmotionalLeaks(trades);
    const cePct = cp.ce.n + cp.pe.n ? Math.round((cp.ce.n / (cp.ce.n + cp.pe.n)) * 100) : 50;
    const grades = {}; trades.forEach(t => { const g = t.grade || 'Ungraded'; (grades[g] = grades[g] || []).push(t); });
    const inst = {}; trades.forEach(t => { const k = detectIndex(t.symbol); (inst[k] = inst[k] || []).push(t); });
    const moods = {}; trades.forEach(t => { const k = t.mood || 'Unknown'; (moods[k] = moods[k] || []).push(t); });
    const dragPct = s.gross > 0 ? Math.round((s.charges / s.gross) * 100) : 0;

    root.innerHTML = `
      <div class="ph">
        <div><h1>Edge &amp; Performance Analytics</h1><p>CE/PE × Time Matrix, Charges Drag, Expiry Days, Hold Time, Setup Grades &amp; Revenge-Trade Leaks.</p></div>
        <div class="chips">${['7D', '30D', '90D', '1Y', 'ALL'].map(r => `<button type="button" class="chip ${ui.range === r ? 'active' : ''}" onclick="TK.setRange('${r}')">${r}</button>`).join('')}</div>
      </div>

      <div class="card" style="margin-bottom:15px">
        <div class="sec-h" style="margin-top:0"><h2>CE Buy vs PE Buy Showdown</h2>${cp.winner ? `<span class="tag win"><i class="fas fa-crown"></i> Edge: ${cp.winner}</span>` : ''}</div>
        <div class="vs-wrap">
          <div style="display:flex;justify-content:space-between;font-size:.75rem;font-weight:700"><span style="color:var(--sky)">CE Calls · ${cePct}%</span><span style="color:var(--pink)">PE Puts · ${100 - cePct}%</span></div>
          <div class="vs-bar-track"><div class="vs-bar-ce" style="width:${cePct}%"></div><div class="vs-bar-pe" style="width:${100 - cePct}%"></div></div>
          <div class="vs-cards">
            <div class="vs-card ${cp.winner === 'CE' ? 'winner' : ''}"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><b style="color:var(--sky)">CE Calls</b><span class="tag">${cp.ce.n} trades</span></div><div class="hero-pnl tabular ${cp.ce.net >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.55rem">${fmtINR(cp.ce.net, true)}</div><small class="txt-dim">WR ${Math.round(cp.ce.wr)}% · PF ${cp.ce.pf.toFixed(2)} · AvgW ${fmtINR(cp.ce.avgWin)}</small></div>
            <div class="vs-card ${cp.winner === 'PE' ? 'winner' : ''}"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><b style="color:var(--pink)">PE Puts</b><span class="tag">${cp.pe.n} trades</span></div><div class="hero-pnl tabular ${cp.pe.net >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.55rem">${fmtINR(cp.pe.net, true)}</div><small class="txt-dim">WR ${Math.round(cp.pe.wr)}% · PF ${cp.pe.pf.toFixed(2)} · AvgW ${fmtINR(cp.pe.avgWin)}</small></div>
          </div>
        </div>
      </div>


      ${(function () {
      const sa = detectLossSizeAsymmetry(trades);
      const chop = detectSidewaysChopDays(trades);
      const av = detectAveraging(trades);
      const wl = detectWhipsawLoops(trades);
      const re = detectSameSideReentries(trades);
      const pms = calcPrePlanStats(trades);
      const gtr = detectGreenToRed(trades);
      const todaySigs = buildLiveDaySignals(localDay());
      const holdBad = s.avgHoldWin != null && s.avgHoldLoss != null && s.avgHoldLoss > s.avgHoldWin * 1.15;
      return `
          <div class="sec-h" style="margin-top:4px">
            <h2><i class="fas fa-triangle-exclamation txt-loss"></i> Losing Pattern Radar &amp; Live Signals <span class="sub">Auto-detected from your trade history</span></h2>
            <button type="button" class="sec-link" onclick="TK.nav('coach')">Open Full Mistake Coach →</button>
          </div>

          ${todaySigs.length ? `<div class="card" style="margin-bottom:15px;padding:12px 14px"><div class="sig-head" style="margin-bottom:8px"><i class="fas fa-bolt txt-amber"></i> Today’s Live Signals (${fmtDate(localDay())})</div>${renderSignalList(todaySigs, true)}</div>` : ''}

          <div class="grid-2" style="margin-bottom:15px">
            <div class="card">
              <div class="sec-h" style="margin-top:0">
                <h2><i class="fas fa-scale-unbalanced-flip ${sa.danger ? 'txt-loss' : 'txt-win'}"></i> Lot-Size Asymmetry</h2>
                <span class="tag ${sa.danger ? 'loss' : 'win'}">${sa.avgQtyWin && sa.avgQtyLoss ? (sa.danger ? sa.ratio + '× BIGGER on losers' : 'Balanced ✓') : 'Need data'}</span>
              </div>
              <div class="wf-grid" style="margin-bottom:10px">
                <div class="wf-box"><span>Avg Win Size</span><b class="txt-win tabular">${sa.avgLotsWin} lots</b><small class="txt-dim">${sa.avgQtyWin} qty</small></div>
                <div class="wf-box"><span>Avg Loss Size</span><b class="${sa.danger ? 'txt-loss' : 'txt-amber'} tabular">${sa.avgLotsLoss} lots</b><small class="txt-dim">${sa.avgQtyLoss} qty</small></div>
                <div class="wf-box"><span>Avg-Down Trades</span><b class="${sa.avgDownStats.net < 0 ? 'txt-loss' : 'txt-win'} tabular">${sa.avgDownStats.n ? fmtShortINR(sa.avgDownStats.net) : '0'}</b><small class="txt-dim">${sa.avgDownStats.n} seq(s)</small></div>
              </div>
              ${sa.buckets.map(b => `<div class="row-item" style="padding:7px 10px"><div class="ri-m"><b>${b.label}</b><small>${b.n} trade(s) · ${Math.round(b.wr)}% WR</small></div><b class="tabular ${b.net >= 0 ? 'txt-win' : 'txt-loss'}">${b.n ? fmtINR(b.net, true) : '—'}</b></div>`).join('')}
            </div>

            <div class="card">
              <div class="sec-h" style="margin-top:0">
                <h2><i class="fas fa-wave-square ${chop.count ? 'txt-loss' : 'txt-win'}"></i> Sideways / Chop-Loop Days</h2>
                <span class="tag ${chop.count ? 'loss' : 'win'}">${chop.count ? chop.count + ' day(s) · ' + fmtShortINR(chop.totalPnl) : 'Clean!'}</span>
              </div>
              ${chop.count ? `
                <div class="txt-dim" style="font-size:.73rem;margin-bottom:8px">Days with repeated <b>PE↔CE</b> switching or losing churn instead of waiting. Total fees wasted: <b class="txt-loss">${fmtINR(chop.totalCharges)}</b>.</div>
                ${chop.days.slice(0, 5).map(d => `<div class="row-item" style="padding:8px 10px;cursor:pointer" onclick="TK.openDayDrawer('${d.date}')"><div class="ri-m"><b>${fmtDate(d.date)} <span class="tag loss" style="font-size:.58rem">${d.flips} flip${d.flips === 1 ? '' : 's'}</span></b><small>${esc(d.pattern || d.trades + ' trades')} · ${d.wr}% WR · ${d.trades}t</small></div><b class="tabular txt-loss">${fmtINR(d.pnl)}</b></div>`).join('')}
              ` : '<div class="empty" style="padding:20px"><i class="fas fa-circle-check txt-win"></i><h3>No sideways chop loops!</h3><p>You avoided flipping PE↔CE repeatedly on flat days.</p></div>'}
            </div>
          </div>

          <div class="pat-grid" style="margin-bottom:16px">
            <button type="button" class="pat-tile ${av.count && av.totalActual < 0 ? 'bad' : ''}" onclick="TK.nav('coach')"><span>Averaging Down</span><b class="${av.totalActual < 0 ? 'txt-loss' : ''}">${av.count ? fmtShortINR(av.totalActual) : 'Clean'}</b><small>${av.count} seq · avg ${av.avgAddons} add-ons</small></button>
            <button type="button" class="pat-tile ${wl.count ? 'bad' : ''}" onclick="TK.nav('coach')"><span>CE↔PE Whipsaws</span><b class="${wl.count ? 'txt-loss' : ''}">${wl.count ? fmtShortINR(wl.totalPnl) : 'Clean'}</b><small>${wl.count} loop(s) · save ${fmtShortINR(wl.totalSaved)}</small></button>
            <button type="button" class="pat-tile ${re.count && re.stats.net < 0 ? 'bad' : ''}" onclick="TK.setJFilter('reentry');TK.nav('journal')"><span>≤5m Re-Entries</span><b class="${re.stats.net < 0 ? 'txt-loss' : ''}">${re.count ? fmtShortINR(re.stats.net) : 'Clean'}</b><small>${re.count} back-to-back</small></button>
            <button type="button" class="pat-tile ${pms.against.length && pms.againstStats.net < 0 ? 'bad' : ''}" onclick="TK.setJFilter('vsplan');TK.nav('journal')"><span>Against Plan</span><b class="${pms.againstStats.net < 0 ? 'txt-loss' : ''}">${pms.against.length ? fmtShortINR(pms.againstStats.net) : 'Clean'}</b><small>${pms.against.length} trade(s) vs view</small></button>
            <button type="button" class="pat-tile ${gtr.count ? 'bad' : ''}" onclick="TK.nav('coach')"><span>Profit Givebacks</span><b class="${gtr.count ? 'txt-loss' : ''}">${gtr.count ? '-' + fmtShortINR(gtr.totalGiveback) : 'Clean'}</b><small>${gtr.count} day(s) · ${gtr.turnedRed} red</small></button>
            <button type="button" class="pat-tile ${holdBad ? 'bad' : ''}" onclick="TK.nav('coach')"><span>Hold Win / Loss</span><b class="${holdBad ? 'txt-loss' : ''}">${s.avgHoldWin != null ? s.avgHoldWin + 'm' : '—'} / ${s.avgHoldLoss != null ? s.avgHoldLoss + 'm' : '—'}</b><small>${holdBad ? 'Holding losers longer!' : 'Healthy hold ratio'}</small></button>
          </div>
        `;
    })()}

      <div class="card" style="margin-bottom:15px">
        <div class="sec-h" style="margin-top:0"><h2>CE vs PE × Time-Slot Matrix <span class="sub">Pinpoint your exact sweet spot</span></h2></div>
        <div class="mx-grid">
          <div class="mx-hd" style="text-align:left">Slot</div><div class="mx-hd" style="color:var(--sky)">CE Calls</div><div class="mx-hd" style="color:var(--pink)">PE Puts</div>
          ${mx.map(r => `
            <div class="mx-lbl">${r.label}<small>${r.desc}</small></div>
            <div class="mx-cell ${r.ce.n ? (r.ce.net >= 0 ? 'pos' : 'neg') : ''}"><b class="${r.ce.n ? (r.ce.net >= 0 ? 'txt-win' : 'txt-loss') : 'txt-dim'}">${r.ce.n ? fmtShortINR(r.ce.net) : '—'}</b><span>${r.ce.n ? `${Math.round(r.ce.wr)}% · ${r.ce.n}t` : ''}</span></div>
            <div class="mx-cell ${r.pe.n ? (r.pe.net >= 0 ? 'pos' : 'neg') : ''}"><b class="${r.pe.n ? (r.pe.net >= 0 ? 'txt-win' : 'txt-loss') : 'txt-dim'}">${r.pe.n ? fmtShortINR(r.pe.net) : '—'}</b><span>${r.pe.n ? `${Math.round(r.pe.wr)}% · ${r.pe.n}t` : ''}</span></div>
          `).join('')}
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:15px">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Charges Drag</h2><span class="tag ${dragPct > 25 ? 'loss' : 'amber'}">${dragPct}%</span></div>
          <div class="row-item"><div class="ri-m"><b>Gross P&amp;L</b><small>Before brokerage/STT</small></div><b class="tabular ${s.gross >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(s.gross, true)}</b></div>
          <div class="row-item"><div class="ri-m"><b>Total Charges</b><small>${s.flippedRed} trade(s) flipped red</small></div><b class="tabular txt-loss">-${fmtINR(s.charges)}</b></div>
          <div class="row-item"><div class="ri-m"><b>Net Take-Home</b><small>After all taxes</small></div><b class="tabular ${s.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(s.net, true)}</b></div>
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Expiry vs Normal Days</h2></div>
          <div class="row-item"><div class="ri-m"><b>Expiry Days</b><small>${exp.expiry.n} trades · ${Math.round(exp.expiry.wr)}% WR</small></div><b class="tabular ${exp.expiry.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(exp.expiry.net, true)}</b></div>
          <div class="row-item"><div class="ri-m"><b>Non-Expiry Days</b><small>${exp.normal.n} trades · ${Math.round(exp.normal.wr)}% WR</small></div><b class="tabular ${exp.normal.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(exp.normal.net, true)}</b></div>
          <div class="txt-dim" style="font-size:.7rem;margin-top:6px">Auto-detected from option symbol expiry date (fallback: <b>Tue</b> NIFTY expiry in Settings).</div>
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Discipline &amp; Hold Leaks</h2></div>
          <div class="row-item"><div class="ri-m"><b>Revenge Trades</b><small>${leak.revengeCount} trade(s) ≤10m after loss</small></div><b class="tabular ${leak.revengePnl >= 0 ? 'txt-win' : 'txt-loss'}">${leak.revengeCount ? fmtINR(leak.revengePnl, true) : 'Clean!'}</b></div>
          <div class="row-item"><div class="ri-m"><b>Overtrading Days</b><small>${leak.overDays} day(s) &gt;${leak.maxT} trades</small></div><b class="tabular ${leak.overPnl >= 0 ? 'txt-win' : 'txt-loss'}">${leak.overDays ? fmtINR(leak.overPnl, true) : 'Clean!'}</b></div>
          <div class="row-item"><div class="ri-m"><b>Avg Hold Time</b><small>Winners vs Losers</small></div><b class="tabular">${s.avgHoldWin != null ? s.avgHoldWin + 'm' : '—'} / ${s.avgHoldLoss != null ? s.avgHoldLoss + 'm' : '—'}</b></div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:15px">
        <div class="card"><div class="sec-h" style="margin-top:0"><h2>Best Trading Hours</h2></div><div class="chart-box sm"><canvas id="timeChart"></canvas></div></div>
        <div class="card"><div class="sec-h" style="margin-top:0"><h2>Lot Size vs Trade P&amp;L</h2><span class="tag">Sizing Leak Check</span></div><div class="chart-box sm"><canvas id="sizePnlChart"></canvas></div></div>
      </div>
      <div class="card" style="margin-bottom:15px"><div class="sec-h" style="margin-top:0"><h2>Day of Week (Mon–Fri)</h2></div><div class="chart-box sm"><canvas id="dowChart"></canvas></div></div>

      <div class="grid-3">
        <div class="card"><div class="sec-h" style="margin-top:0"><h2>By Setup Grade</h2></div>${Object.keys(grades).map(k => { const g = calcStats(grades[k]); return `<div class="row-item"><div class="ri-m"><b>${esc(k)}</b><small>${g.n}t · ${Math.round(g.wr)}% WR</small></div><b class="tabular ${g.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(g.net, true)}</b></div>`; }).join('')}</div>
        <div class="card"><div class="sec-h" style="margin-top:0"><h2>By Instrument</h2></div>${Object.keys(inst).map(k => { const g = calcStats(inst[k]); return `<div class="row-item"><div class="ri-m"><b>${esc(k)}</b><small>${g.n}t · PF ${g.pf.toFixed(2)}</small></div><b class="tabular ${g.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(g.net, true)}</b></div>`; }).join('')}</div>
        <div class="card"><div class="sec-h" style="margin-top:0"><h2>By Mood / Rules</h2></div>
          <div class="row-item"><div class="ri-m"><b>All Rules Followed</b><small>${ri.okCnt} days avg</small></div><b class="tabular txt-win">${fmtINR(ri.okAvg, true)}</b></div>
          <div class="row-item"><div class="ri-m"><b>1+ Rule Broken</b><small>${ri.noCnt} days avg</small></div><b class="tabular txt-loss">${fmtINR(ri.noAvg, true)}</b></div>
          ${Object.keys(moods).slice(0, 3).map(k => { const g = calcStats(moods[k]); return `<div class="row-item"><div class="ri-m"><b>${esc(k)}</b><small>${g.n}t · ${Math.round(g.wr)}% WR</small></div><b class="tabular ${g.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(g.net)}</b></div>`; }).join('')}
        </div>
      </div>

      ${(function () {
      const pd = calcPropDeskAudit(trades);
      if (!pd) return '';
      return `
          <div class="sec-h" style="margin-top:26px"><h2><i class="fas fa-building-columns txt-amber"></i> Institutional Prop Desk Audit <span class="sub">Van Tharp SQN · Half-Kelly · Monte Carlo · Execution Quality</span></h2></div>

          <div class="prop-kpis">
            <div class="prop-tile"><span>System Quality (SQN)</span><b class="${pd.sqn >= 2 ? 'txt-win' : pd.sqn >= 1 ? 'txt-amber' : 'txt-loss'} tabular">${pd.sqn.toFixed(2)}</b><small>${pd.sqnLabel}</small></div>
            <div class="prop-tile"><span>Payoff / Break-Even WR</span><b class="tabular">${pd.payoff.toFixed(2)}x <span class="txt-dim" style="font-size:.82rem">/ ${pd.breakEvenWR}%</span></b><small>${pd.edgeMargin >= 0 ? `<b class="txt-win">+${pd.edgeMargin}% edge above BE</b>` : `<b class="txt-loss">${pd.edgeMargin}% below BE</b>`}</small></div>
            <div class="prop-tile"><span>Half-Kelly Optimal Risk</span><b class="txt-amber tabular">${pd.halfKelly.toFixed(2)}%</b><small>Safe max risk / trade</small></div>
            <div class="prop-tile"><span>Ex-Top-2 Outlier P&amp;L</span><b class="${pd.exTop2Pnl >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtShortINR(pd.exTop2Pnl)}</b><small>${pd.lotteryRisk ? '⚠️ Lottery-dependent!' : 'Core edge holds ✓'}</small></div>
          </div>

          <div class="grid-2" style="margin-bottom:15px">
            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-dice txt-sky"></i> Monte Carlo Risk (${pd.mc.horizon} Trades × 1,000)</h2><span class="tag ${pd.mc.winProb >= 65 ? 'win' : pd.mc.winProb >= 50 ? 'amber' : 'loss'}">${pd.mc.winProb}% profitable</span></div>
              <div class="wf-grid">
                <div class="wf-box"><span>Median Net</span><b class="${pd.mc.medianNet >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtShortINR(pd.mc.medianNet)}</b></div>
                <div class="wf-box"><span>95th-%ile Max DD</span><b class="txt-loss tabular">-${fmtShortINR(pd.mc.p95DD)}</b></div>
                <div class="wf-box"><span>Win Probability</span><b class="tabular">${pd.mc.winProb}%</b></div>
              </div>
              <div class="txt-dim" style="font-size:.73rem;margin-top:10px">Keep at least <b>${fmtShortINR(pd.mc.p95DD * 1.5)}</b> free risk buffer so a normal 95th-percentile drawdown never forces you to quit or tilt.</div>
            </div>

            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-stopwatch txt-amber"></i> Desk Cutoff Counterfactual</h2><span class="tag win">${pd.bestCutoff ? pd.bestCutoff.label : '—'}</span></div>
              ${pd.cutoffs.map(c => `<div class="row-item" style="padding:7px 11px;${pd.bestCutoff && c.label === pd.bestCutoff.label ? 'border-color:rgba(var(--win-rgb),.45);background:var(--t-win)' : ''}"><div class="ri-m"><b>${c.label}</b><small>${c.n} trades · ${Math.round(c.wr)}% WR</small></div><b class="tabular ${c.net >= 0 ? 'txt-win' : 'txt-loss'}">${c.n ? fmtINR(c.net, true) : '—'}</b></div>`).join('')}
            </div>
          </div>

          <div class="grid-3">
            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2>By Trade # of the Day</h2></div>
              ${pd.seqStats.map(q => `<div class="row-item" style="padding:8px 11px"><div class="ri-m"><b>${q.label}</b><small>${q.n}t · ${Math.round(q.wr)}% WR · PF ${q.pf.toFixed(2)}</small></div><b class="tabular ${q.net >= 0 ? 'txt-win' : 'txt-loss'}">${q.n ? fmtShortINR(q.net) : '—'}</b></div>`).join('')}
            </div>
            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2>Option Premium Bucket</h2></div>
              ${pd.premBuckets.map(b => `<div class="row-item" style="padding:8px 11px"><div class="ri-m"><b>${b.label}</b><small>${b.n}t · ${Math.round(b.wr)}% WR</small></div><b class="tabular ${b.net >= 0 ? 'txt-win' : 'txt-loss'}">${b.n ? fmtShortINR(b.net) : '—'}</b></div>`).join('')}
            </div>
            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2>Turnover &amp; Churn Efficiency</h2></div>
              <div class="row-item"><div class="ri-m"><b>Total Notional Turnover</b><small>Entry × Qty across trades</small></div><b class="tabular">${fmtShortINR(pd.turnover)}</b></div>
              <div class="row-item"><div class="ri-m"><b>Edge / ₹1,000 Turnover</b><small>Institutional efficiency</small></div><b class="tabular ${pd.retPer1kTurn >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(pd.retPer1kTurn, true)}</b></div>
              <div class="row-item"><div class="ri-m"><b>Avg Fees / 100 Trades</b><small>${pd.churnDays} high-churn day(s)</small></div><b class="tabular txt-amber">${fmtShortINR(pd.feePer100)}</b></div>
            </div>
          </div>
        `;
    })()}`;
    drawBarChart('timeChart', slots.map(x => x.label), slots.map(x => round2(x.net)));
    drawBarChart('dowChart', dows.map(x => x.name), dows.map(x => round2(x.net)));
    drawSizePnlScatter(state.trades);
  }

  function drawBarChart(canvasId, labels, data) {
    const el = document.getElementById(canvasId); if (!el || typeof Chart === 'undefined') return;
    const isLight = document.body.classList.contains('light');
    ui.charts[canvasId] = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: { labels, datasets: [{ data, borderRadius: 8, backgroundColor: data.map(v => v >= 0 ? 'rgba(16,185,129,.78)' : 'rgba(239,68,68,.78)') }] },
      options: {
        responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmtINR(c.parsed.y, true) } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: isLight ? '#64748b' : '#7b879e', font: { size: 11 } } },
          y: { grid: { color: isLight ? 'rgba(24,24,20,.06)' : 'rgba(255,255,255,.06)' }, ticks: { color: isLight ? '#64748b' : '#7b879e', callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  /* ===================== 4. SMART EXCEL / CSV IMPORTER (HEADER SCAN + FIFO) ===================== */
  function renderImport(root) {
    root.innerHTML = `
      <div class="ph">
        <div><h1>Import Trading Excel / CSV</h1><p>Auto-skips broker preamble rows, splits combined Date+Time columns, supports <b>BUY/SELL</b>, and can <b>auto-pair raw orderbook legs (FIFO)</b>.</p></div>
        <div class="ph-actions"><button type="button" class="btn" onclick="TK.downloadSampleCSV()"><i class="fas fa-download"></i> Sample CSV</button><button type="button" class="btn" onclick="TK.loadDemoAgain()"><i class="fas fa-wand-magic-sparkles"></i> Load Demo</button></div>
      </div>
      <div class="dropzone" onclick="document.getElementById('sheetFile').click()" ondragover="event.preventDefault();this.classList.add('drag')" ondragleave="this.classList.remove('drag')" ondrop="event.preventDefault();this.classList.remove('drag');TK.handleFile(event.dataTransfer.files[0])">
        <i class="fas fa-file-excel"></i><h3>Drop your Zerodha / Angel One / Upstox / Groww / Dhan sheet</h3><p>.xlsx, .xls, or .csv · Auto-archived to Google Drive when Cloud Sync is connected</p>
        <span class="btn prim"><i class="fas fa-upload"></i> Choose File</span>
        <input id="sheetFile" type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TK.handleFile(this.files[0])">
      </div>
      ${ui.pendingHeaders.length ? renderMapperHTML() : ''}
      <div class="card">
        <div class="sec-h" style="margin-top:0"><h2>Import History</h2></div>
        ${state.imports.length ? state.imports.map(i => {
      const stList = getSheetTrades(i);
      const unrev = stList.filter(isUnreviewed).length;
      return `<div class="row-item" style="flex-wrap:wrap"><span class="ico sm emerald"><i class="fas fa-file-excel"></i></span><div class="ri-m"><b>${esc(i.name)} ${i.driveFileId ? '<span class="tag win" style="margin-left:4px"><i class="fab fa-google-drive"></i> Drive</span>' : ''} ${unrev ? `<span class="tag amber">${unrev} to tag</span>` : stList.length ? '<span class="tag win">Reviewed ✓</span>' : ''}</b><small>${stList.length || i.rows} trades · ${fmtDate((i.at || '').split('T')[0])}${i.folderPath ? ' · ' + esc(i.folderPath) : ''}</small></div><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button type="button" class="btn prim sm" onclick="TK.openSheetReview('${esc(i.id)}')"><i class="fas fa-pen-to-square"></i> Edit Sheet</button>${i.driveFileId ? `<button type="button" class="icon-btn" style="width:30px;height:30px;font-size:.74rem" title="Download from Drive" onclick="TK.downloadDriveFile('${esc(i.driveFileId)}','${esc(i.name)}')"><i class="fas fa-download"></i></button>` : ''}<button type="button" class="icon-btn" style="width:30px;height:30px;font-size:.72rem" title="Delete sheet & trades" onclick="TK.deleteImportSheet('${esc(i.id)}')"><i class="fas fa-trash"></i></button><b class="tabular ${i.pnl >= 0 ? 'txt-win' : 'txt-loss'}" style="min-width:74px;text-align:right">${fmtINR(i.pnl, true)}</b></div></div>`;
    }).join('') : '<p class="txt-dim">No sheets imported yet.</p>'}
      </div>`;
  }

  // FIX #2: Auto-detect header row even if broker sheet puts metadata in rows 1–15!
  function findHeaderRow(matrix) {
    const keys = ['symbol', 'tradingsymbol', 'instrument', 'scrip', 'tradedate', 'date', 'orderexecutiontime', 'pnl', 'profit', 'qty', 'quantity', 'buyprice', 'sellprice', 'price', 'side', 'tradetype'];
    let bestIdx = 0, bestScore = -1;
    for (let i = 0; i < Math.min(25, matrix.length); i++) {
      const row = matrix[i] || [];
      let score = 0;
      row.forEach(cell => {
        const clean = String(cell || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (clean && keys.some(k => clean.includes(k))) score++;
      });
      if (score > bestScore && row.filter(c => String(c || '').trim()).length >= 2) { bestScore = score; bestIdx = i; }
    }
    return bestIdx;
  }
  function matrixToObjects(matrix) {
    const hi = findHeaderRow(matrix);
    const hdr = (matrix[hi] || []).map((c, idx) => String(c || '').trim() || `Col_${idx + 1}`);
    const rows = [];
    for (let r = hi + 1; r < matrix.length; r++) {
      const arr = matrix[r] || [];
      if (!arr.some(c => String(c || '').trim())) continue;
      const obj = {};
      hdr.forEach((h, c) => obj[h] = arr[c] != null ? arr[c] : '');
      rows.push(obj);
    }
    return { hdr, rows, headerRowNum: hi + 1 };
  }
  function parseCSVMatrix(text) {
    return text.split(/\r?\n/).filter(l => l.trim()).map(line => {
      const out = []; let cur = '', q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') q = !q;
        else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim()); return out;
    });
  }
  function guessCol(headers, patterns) {
    const low = headers.map(h => String(h).toLowerCase().replace(/[^a-z0-9]/g, ''));
    for (const p of patterns) { const idx = low.findIndex(h => h.includes(p)); if (idx >= 0) return headers[idx]; }
    return '';
  }
  function renderMapperHTML() {
    const h = ui.pendingHeaders;
    const opts = sel => `<option value="">— Skip —</option>` + h.map(col => `<option value="${esc(col)}" ${col === sel ? 'selected' : ''}>${esc(col)}</option>`).join('');
    const auto = {
      date: guessCol(h, ['tradedate', 'orderexecutiontime', 'datetime', 'date', 'orderdate']),
      time: guessCol(h, ['entrytime', 'time', 'exectime']),
      exitTime: guessCol(h, ['exittime', 'selltime']),
      symbol: guessCol(h, ['tradingsymbol', 'symbol', 'instrument', 'scrip', 'contract']),
      optType: guessCol(h, ['optiontype', 'opttype', 'cepe']),
      side: guessCol(h, ['tradetype', 'side', 'buysell', 'action', 'type']),
      qty: guessCol(h, ['quantity', 'qty', 'lots']),
      price: guessCol(h, ['price', 'rate', 'avgprice']),
      entry: guessCol(h, ['buyprice', 'entryprice', 'buyrate', 'entry']),
      exit: guessCol(h, ['sellprice', 'exitprice', 'sellrate', 'exit']),
      pnl: guessCol(h, ['netpnl', 'realizedpnl', 'pnl', 'profit', 'pl']),
      charges: guessCol(h, ['charges', 'brokerage', 'tax', 'fee'])
    };
    return `
      <div class="card pop" style="margin-bottom:18px;border-color:rgba(var(--sky-rgb),.45)">
        <div class="sec-h" style="margin-top:0"><h2>Map Columns: ${esc(ui.pendingFileName)} <span class="sub">${ui.pendingRows.length} rows (header row #${ui.pendingHeaderRow || 1})</span></h2><button type="button" class="btn sm" onclick="TK.cancelImport()">Cancel</button></div>
        <div class="map-grid">
          <div class="fg"><label>Date / DateTime *</label><select id="mp_date">${opts(auto.date)}</select></div>
          <div class="fg"><label>Entry Time (auto-splits if DateTime)</label><select id="mp_time">${opts(auto.time)}</select></div>
          <div class="fg"><label>Exit Time (optional)</label><select id="mp_exitTime">${opts(auto.exitTime)}</select></div>
          <div class="fg"><label>Symbol *</label><select id="mp_symbol">${opts(auto.symbol)}</select></div>
          <div class="fg"><label>Side (BUY/SELL)</label><select id="mp_side">${opts(auto.side)}</select></div>
          <div class="fg"><label>Option Type (CE/PE)</label><select id="mp_opt">${opts(auto.optType)}</select></div>
          <div class="fg"><label>Qty</label><select id="mp_qty">${opts(auto.qty)}</select></div>
          <div class="fg"><label>Buy / Entry / Trade Price</label><select id="mp_entry">${opts(auto.entry || auto.price)}</select></div>
          <div class="fg"><label>Sell / Exit Price</label><select id="mp_exit">${opts(auto.exit)}</select></div>
          <div class="fg"><label>Net P&amp;L (₹)</label><select id="mp_pnl">${opts(auto.pnl)}</select></div>
          <div class="fg"><label>Charges / Brokerage</label><select id="mp_charges">${opts(auto.charges)}</select></div>
        </div>
        <label class="toggle-row"><input id="mp_fifo" type="checkbox" ${!auto.pnl && auto.side && !auto.exit ? 'checked' : ''}><span><b>Auto-pair BUY / SELL orderbook legs (FIFO)</b> — check this for raw Zerodha/Upstox tradebooks that list Entry &amp; Exit on separate rows.</span></label>
        <label class="toggle-row"><input id="mp_dedup" type="checkbox" checked><span>Skip exact duplicate trades (Date + Time + Symbol + Qty + P&amp;L)</span></label>
        <div class="tbl-wrap" style="margin-bottom:12px"><table class="tbl"><thead><tr>${h.slice(0, 7).map(col => `<th>${esc(col)}</th>`).join('')}</tr></thead><tbody>${ui.pendingRows.slice(0, 4).map(r => `<tr>${h.slice(0, 7).map(col => `<td>${esc(r[col])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <button type="button" class="btn win-btn" onclick="TK.confirmImport()"><i class="fas fa-bolt"></i> Import &amp; Analyze</button>
      </div>`;
  }

  function handleFile(file) {
    if (!file) return;
    const isCSV = /\.csv$/i.test(file.name), reader = new FileReader();
    reader.onload = function (e) {
      try {
        let matrix = [];
        if (isCSV && typeof XLSX === 'undefined') matrix = parseCSVMatrix(e.target.result);
        else if (typeof XLSX !== 'undefined') {
          const wb = XLSX.read(e.target.result, { type: isCSV ? 'string' : 'array' });
          matrix = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
        } else { toast('Excel parser CDN unavailable offline — upload CSV instead', 'loss'); return; }
        const parsed = matrixToObjects(matrix);
        if (!parsed.rows.length) { toast('No data rows found in sheet', 'loss'); return; }
        ui.pendingRows = parsed.rows; ui.pendingHeaders = parsed.hdr; ui.pendingHeaderRow = parsed.headerRowNum;
        ui.pendingFileName = file.name;
        ui.pendingFileMeta = {
          name: file.name,
          mimeType: file.type || (isCSV ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
          base64: isCSV ? utf8ToB64(e.target.result) : bufToB64(e.target.result)
        };
        renderImport(document.getElementById('viewRoot'));
        toast(`Loaded ${parsed.rows.length} rows (header row #${parsed.headerRowNum})`, 'xp');
      } catch (err) { toast('Could not parse file: ' + (err.message || 'error'), 'loss'); }
    };
    if (isCSV) reader.readAsText(file); else reader.readAsArrayBuffer(file);
  }

  // NEW: FIFO Orderbook Leg Matcher
  function pairOrdersFIFO(legs, fileName) {
    const sorted = legs.slice().sort((a, b) => (a.date + ' ' + a.time).localeCompare(b.date + ' ' + b.time));
    const books = {}, paired = [];
    sorted.forEach(leg => {
      const sym = leg.symbol;
      if (!books[sym]) books[sym] = [];
      const queue = books[sym];
      let qtyLeft = leg.qty;
      while (qtyLeft > 0 && queue.length && queue[0].side !== leg.side) {
        const open = queue[0];
        const mQty = Math.min(qtyLeft, open.qty);
        const dir = open.side === 'SELL' ? -1 : 1;
        const gross = round2((leg.price - open.price) * mQty * dir);
        const ch = round2((open.charges * (mQty / open.origQty)) + (leg.charges * (mQty / leg.qty)));
        const stacked = open.avgEntries && open.avgEntries.length >= 2 ? open.avgEntries.slice() : null;
        paired.push({
          id: 'fifo_' + Date.now() + '_' + paired.length,
          date: open.date, time: open.time, exitTime: leg.time,
          holdMins: open.date === leg.date ? calcHoldMins(open.time, leg.time) : null,
          symbol: sym, optType: detectOptType(sym, leg.optType), side: open.side,
          qty: mQty, entry: open.price, exit: leg.price, charges: ch, grossPnl: gross,
          pnl: round2(gross - ch), setup: 'Imported (FIFO)', grade: 'B', mood: 'Calm',
          decision: stacked ? 'Averaged Down' : '',
          mistake: stacked && (gross - ch) < 0 ? 'Over-sized' : '',
          avgEntries: stacked || undefined,
          notes: stacked ? `Auto-detected ${stacked.length - 1} avg add-on(s) from ${fileName}` : `Paired from ${fileName}`,
          source: fileName
        });
        open.qty -= mQty; qtyLeft -= mQty;
        if (open.qty <= 0) queue.shift();
      }
      if (qtyLeft > 0) {
        const entryRec = { side: leg.side, qty: qtyLeft, origQty: leg.qty, price: leg.price, date: leg.date, time: leg.time, charges: leg.charges };
        if (queue.length && queue[0].side === leg.side) {
          // Track exact stacked same-side averaging legs onto the active position!
          const head = queue[0];
          head.avgEntries = head.avgEntries || [{ price: head.price, qty: head.qty, time: head.time }];
          head.avgEntries.push({ price: leg.price, qty: qtyLeft, time: leg.time });
          entryRec.avgEntries = head.avgEntries.slice();
        }
        queue.push(entryRec);
      }
    });
    return paired;
  }

  function confirmImport() {
    const get = id => document.getElementById(id)?.value || '';
    const map = { date: get('mp_date'), time: get('mp_time'), exitTime: get('mp_exitTime'), symbol: get('mp_symbol'), side: get('mp_side'), opt: get('mp_opt'), qty: get('mp_qty'), entry: get('mp_entry'), exit: get('mp_exit'), pnl: get('mp_pnl'), charges: get('mp_charges') };
    if (!map.symbol) { toast('Map at least the Symbol column', 'loss'); return; }
    const useFIFO = !!document.getElementById('mp_fifo')?.checked;
    const skipDup = !!document.getElementById('mp_dedup')?.checked;
    const existKeys = new Set(state.trades.map(t => `${t.date}|${t.time}|${t.symbol}|${t.qty}|${t.pnl}`));
    let candidate = [];
    if (useFIFO) {
      const legs = [];
      ui.pendingRows.forEach(r => {
        const sym = String(r[map.symbol] || '').trim(); if (!sym) return;
        const dt = splitDateTime(map.date ? r[map.date] : '');
        const sideRaw = String(map.side ? r[map.side] : 'BUY').toUpperCase();
        legs.push({
          symbol: sym, optType: map.opt ? r[map.opt] : '', side: sideRaw.includes('S') ? 'SELL' : 'BUY',
          qty: Math.abs(parseFloat(String(r[map.qty] || 1).replace(/,/g, ''))) || 1,
          price: parseFloat(String(r[map.entry] || 0).replace(/[,₹]/g, '')) || 0,
          date: dt.date, time: map.time ? String(r[map.time] || dt.time).trim() : (dt.time || '09:30'),
          charges: Math.abs(parseFloat(String(r[map.charges] || 0).replace(/[,₹]/g, '')) || 0)
        });
      });
      candidate = pairOrdersFIFO(legs, ui.pendingFileName);
    } else {
      ui.pendingRows.forEach((r, idx) => {
        const sym = String(r[map.symbol] || '').trim(); if (!sym) return;
        const dt = splitDateTime(map.date ? r[map.date] : '');
        const time = map.time && r[map.time] ? String(r[map.time]).trim() : (dt.time || '09:30');
        const exitTime = map.exitTime && r[map.exitTime] ? String(r[map.exitTime]).trim() : '';
        const sideRaw = String(map.side ? r[map.side] : 'BUY').toUpperCase();
        const side = sideRaw.includes('SELL') || sideRaw === 'S' ? 'SELL' : 'BUY';
        const qty = Math.abs(parseFloat(String(r[map.qty] || 1).replace(/,/g, ''))) || 1;
        const entry = parseFloat(String(r[map.entry] || 0).replace(/[,₹]/g, '')) || 0;
        const exit = parseFloat(String(r[map.exit] || 0).replace(/[,₹]/g, '')) || 0;
        const charges = Math.abs(parseFloat(String(r[map.charges] || 0).replace(/[,₹]/g, '')) || 0);
        const calc = calcTradePnl(side, qty, entry, exit, charges);
        const hasPnl = map.pnl && r[map.pnl] !== '' && r[map.pnl] != null;
        const pnl = hasPnl ? round2(parseFloat(String(r[map.pnl]).replace(/[,₹]/g, '')) || 0) : calc.net;
        candidate.push({
          id: 'imp_' + Date.now() + '_' + idx, date: dt.date, time, exitTime, holdMins: calcHoldMins(time, exitTime),
          symbol: sym, optType: detectOptType(sym, map.opt ? r[map.opt] : ''), side, qty, entry, exit, charges,
          grossPnl: hasPnl ? round2(pnl + charges) : calc.gross, pnl,
          setup: 'Imported', grade: 'B', mood: 'Calm', notes: `Imported from ${ui.pendingFileName}`, source: ui.pendingFileName
        });
      });
    }
    const newImpId = 'imp_' + Date.now();
    let added = 0, skipped = 0, totalPnl = 0;
    candidate.forEach(t => {
      const k = `${t.date}|${t.time}|${t.symbol}|${t.qty}|${t.pnl}`;
      if (skipDup && existKeys.has(k)) { skipped++; return; }
      t.importId = newImpId; t.decision = t.decision || ''; t.mistake = t.mistake || ''; t.reason = t.reason || '';
      existKeys.add(k); state.trades.push(t); added++; totalPnl = round2(totalPnl + t.pnl);
    });
    const impEntry = { id: newImpId, name: ui.pendingFileName, at: new Date().toISOString(), rows: added, pnl: totalPnl };
    const rawMeta = ui.pendingFileMeta;
    state.imports.unshift(impEntry); state.xpBonus = (state.xpBonus || 0) + Math.min(200, added * 5); state.isDemo = false;
    saveState(); ui.pendingRows = null; ui.pendingHeaders = []; ui.pendingFileMeta = null;
    if (rawMeta && isCloudConfigured() && TK_API.token && navigator.onLine !== false) {
      TK_API.uploadFile({ name: rawMeta.name, mimeType: rawMeta.mimeType, base64: rawMeta.base64, category: 'Imports', uploadedAt: impEntry.at })
          .then(res => { if (res && res.success && res.fileId) { impEntry.driveFileId = res.fileId; impEntry.folderPath = res.folderPath || ''; saveState(); toast('Sheet archived to Google Drive!', 'win'); } }).catch(() => {});
    }
    fireConfetti();
    toast(`Imported ${added} ${useFIFO ? 'paired ' : ''}trades — tag decisions below!`, 'win');
    nav('import');
    if (added > 0) setTimeout(() => openSheetReview(newImpId), 120);
  }
  function downloadSampleCSV() {
    const csv = ['Date,Entry Time,Exit Time,Symbol,Side,Option Type,Qty,Buy Price,Sell Price,Charges,Net P&L',
      `${localDay()},09:24,09:56,NIFTY25DEC24800PE,BUY,PE,75,112,168,85,4115`,
      `${localDay()},10:05,10:34,BANKNIFTY25DEC52500PE,BUY,PE,30,240,320,95,2305`,
      `${localDay()},12:42,13:38,NIFTY25DEC24900CE,BUY,CE,75,148,122,85,-2035`].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'TradeKeep_Sample_Template.csv'; a.click();
  }

  /* ===================== 5. 5-YEAR TARGETS & SIMULATOR ===================== */
  function renderTargets(root) {
    const sorted = state.targets.slice().sort((a, b) => a.year - b.year), curYear = new Date().getFullYear();
    const totalGoal = sorted.reduce((s, t) => s + Number(t.target || 0), 0);
    const totalDone = round2(sorted.reduce((s, t) => s + state.trades.filter(x => x.date.startsWith(String(t.year))).reduce((a, b) => a + b.pnl, 0), 0));
    const sim = ui.sim, riskPerTrade = sim.capital * (sim.riskPct / 100);
    const expPerTrade = ((sim.winRate / 100) * riskPerTrade * sim.rr) - ((1 - sim.winRate / 100) * riskPerTrade);
    const tdYr = Math.max(1, yearTradingDays(curYear, sim.holidays).total);
    const projYr = expPerTrade * sim.tradesPerDay * tdYr;

    root.innerHTML = `
      <div class="ph"><div><h1>5-Year Roadmap &amp; Daily Targets</h1><p>Calculates <b>profit needed per trading day</b> (Sat, Sun &amp; exact NSE holidays excluded). Negative YTD automatically adjusts catch-up pace.</p></div><div class="ph-actions"><button type="button" class="btn" onclick="TK.openHolidaysModal()"><i class="fas fa-calendar-xmark txt-amber"></i> NSE Holidays (${holidaysForYear(curYear).length})</button><button type="button" class="btn" onclick="TK.fetchNseHolidays(false)" ${ui.holFetching ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${ui.holFetching ? 'fa-spin' : ''}"></i> ${ui.holFetching ? 'Fetching…' : 'Sync NSE'}</button><button type="button" class="btn prim" onclick="TK.openTargetModal()"><i class="fas fa-plus"></i> Add Custom Year</button></div></div>
      <div class="card" style="margin-bottom:18px;background:var(--t-accent);border-color:rgba(var(--accent-rgb),.35)">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div><span class="txt-dim" style="font-size:.7rem;text-transform:uppercase;font-weight:700">Combined ${sorted.length}-Year Target</span><div class="hero-pnl tabular" style="font-size:2rem">${fmtShortINR(totalGoal)}</div></div>
          <div style="text-align:right"><span class="txt-dim" style="font-size:.7rem;text-transform:uppercase;font-weight:700">Achieved</span><div class="hero-pnl tabular ${totalDone >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.7rem">${fmtShortINR(totalDone)}</div></div>
        </div>
        <div class="yr-prog" style="margin-top:11px"><i style="width:${Math.max(0, Math.min(100, Math.round((totalDone / Math.max(1, totalGoal)) * 100)))}%"></i></div>
      </div>
      <div class="grid-3" style="margin-bottom:18px">${sorted.map(t => {
      const td = yearTradingDays(t.year, t.holidays);
      const done = round2(state.trades.filter(x => x.date.startsWith(String(t.year))).reduce((a, b) => a + b.pnl, 0));
      const pct = Math.max(0, Math.min(100, Math.round((done / Math.max(1, t.target)) * 100)));
      const leftAmt = Math.max(0, t.target - done);
      const dailyRem = td.remaining > 0 ? Math.round(leftAmt / td.remaining) : Math.round(t.target / td.total);
      const remMonths = Math.max(1, td.remaining / 21.6);
      return `<div class="yr-card ${t.year === curYear ? 'current' : ''} ${pct >= 100 ? 'done' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start">
            <div><div style="display:flex;align-items:center;gap:6px"><h2 style="font-size:1.3rem">${t.year}</h2>${t.year === curYear ? '<span class="tag accent">CURRENT</span>' : pct >= 100 ? '<span class="tag win">HIT!</span>' : ''}${done < 0 ? '<span class="tag loss">DEFICIT</span>' : ''}</div><div class="txt-dim" style="font-size:.75rem">${esc(t.label || 'Annual goal')}</div></div>
            <div style="display:flex;gap:4px"><button type="button" class="icon-btn" style="width:29px;height:29px;font-size:.7rem" onclick="TK.openTargetModal('${t.id}')"><i class="fas fa-pen"></i></button><button type="button" class="icon-btn" style="width:29px;height:29px;font-size:.7rem" onclick="TK.deleteTarget('${t.id}')"><i class="fas fa-trash"></i></button></div>
          </div>
          <div><div style="display:flex;justify-content:space-between;font-size:.77rem;margin-bottom:4px"><b>${fmtShortINR(t.target)}</b><span class="${done < 0 ? 'txt-loss' : 'txt-dim'}">${pct}% (${fmtShortINR(done)})</span></div><div class="yr-prog"><i style="width:${pct}%"></i></div></div>
          <div class="yr-meta">
            <div><span>Need / Trading Day</span><b class="txt-amber tabular">${fmtINR(dailyRem)}</b></div>
            <div><span>Need / Week (5d)</span><b class="tabular">${fmtShortINR(dailyRem * 5)}</b></div>
            <div><span>Need / Month</span><b class="tabular">${fmtShortINR(Math.round(leftAmt / remMonths))}</b></div>
            <div><span>Trading Days Left</span><b class="tabular">${td.remaining} / ${td.total}d</b></div>
          </div>
          <div class="txt-dim" style="font-size:.69rem;display:flex;justify-content:space-between;align-items:center;gap:6px"><span>${td.exact ? `Exact NSE list · ${td.holidays} hol (${td.upcomingHolidays} left)` : `Est. ${td.holidays} holidays (no NSE list for ${t.year})`}</span><button type="button" class="sec-link" style="font-size:.67rem" onclick="TK.openHolidaysModal(${t.year})">${td.exact ? 'View' : 'Add'}</button></div>
        </div>`;
    }).join('')}</div>
      <div class="card">
        <div class="sec-h" style="margin-top:0"><h2>What-If Edge Simulator</h2><span class="tag ${projYr >= 0 ? 'win' : 'loss'}">Projected: ${fmtShortINR(projYr)} / yr</span></div>
        <div class="grid-3">
          <div class="fg"><label>Capital (₹)</label><input type="number" value="${sim.capital}" onchange="TK.setSim('capital',this.value)"></div>
          <div class="fg"><label>Risk / Trade: <b>${sim.riskPct}%</b></label><input type="range" min="0.5" max="5" step="0.25" value="${sim.riskPct}" oninput="TK.setSim('riskPct',this.value)"></div>
          <div class="fg"><label>Win Rate: <b>${sim.winRate}%</b></label><input type="range" min="25" max="80" step="1" value="${sim.winRate}" oninput="TK.setSim('winRate',this.value)"></div>
          <div class="fg"><label>Risk:Reward: <b>1:${sim.rr}</b></label><input type="range" min="0.8" max="4" step="0.1" value="${sim.rr}" oninput="TK.setSim('rr',this.value)"></div>
          <div class="fg"><label>Trades / Day: <b>${sim.tradesPerDay}</b></label><input type="range" min="1" max="6" step="1" value="${sim.tradesPerDay}" oninput="TK.setSim('tradesPerDay',this.value)"></div>
          <div class="fg"><label>Market Holidays / yr</label><input type="number" value="${sim.holidays}" onchange="TK.setSim('holidays',this.value)"></div>
        </div>
      </div>`;
  }

  /* ===================== 6. RULES & STREAKS ===================== */
  function renderRules(root) {
    const iso = ui.ruleDate, log = state.ruleLogs[iso] || {}, ov = calcOverallStreak(), ri = calcRuleImpact(state.trades);
    const recentDays = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - i); if (d.getDay() !== 0 && d.getDay() !== 6) recentDays.push(localDay(d)); }
    root.innerHTML = `
      <div class="ph"><div><h1>Rules &amp; Discipline Streaks</h1><p>Track custom XP rewards &amp; penalties per rule and prove in rupees what discipline earns.</p></div><div class="ph-actions"><input type="date" value="${iso}" style="padding:7px 10px;border-radius:10px;border:1px solid var(--line-s);background:var(--surface)" onchange="TK.setRuleDate(this.value)"><button type="button" class="btn prim" onclick="TK.openRuleModal()"><i class="fas fa-plus"></i> Add Rule</button></div></div>
      <div class="kpi-grid">
        <div class="kpi"><span class="ico amber"><i class="fas fa-fire"></i></span><div><div class="kpi-val tabular txt-amber">${ov.cur} days</div><div class="kpi-lbl">Current Streak</div></div></div>
        <div class="kpi"><span class="ico accent"><i class="fas fa-trophy"></i></span><div><div class="kpi-val tabular">${ov.best} days</div><div class="kpi-lbl">Best Streak</div></div></div>
        <div class="kpi"><span class="ico win"><i class="fas fa-circle-check"></i></span><div><div class="kpi-val tabular txt-win">${fmtINR(ri.okAvg, true)}</div><div class="kpi-lbl">Avg Day (Followed)</div></div></div>
        <div class="kpi"><span class="ico loss"><i class="fas fa-circle-xmark"></i></span><div><div class="kpi-val tabular txt-loss">${fmtINR(ri.noAvg, true)}</div><div class="kpi-lbl">Avg Day (Broken)</div></div></div>
      </div>
      <div class="sec-h" style="margin-top:4px"><h2>Checklist for ${fmtDate(iso)}</h2><button type="button" class="chip" onclick="TK.markAllRules('${iso}',true)">Check All ✓</button></div>
      ${state.rules.map(r => {
      const st = calcRuleStreak(r.id), imp = calcRuleImpact(state.trades, r.id), v = log[r.id];
      return `<div class="rule-card ${v === true ? 'checked' : v === false ? 'broken' : ''}">
          <button type="button" class="rule-chk" onclick="TK.cycleRule('${iso}','${r.id}')"><i class="fas ${v === false ? 'fa-xmark' : 'fa-check'}"></i></button>
          <div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b style="font-size:.88rem">${esc(r.title)}</b><span class="tag">${esc(r.cat)}</span><span class="tag amber"><i class="fas fa-fire"></i> ${st.cur}d</span><span class="tag">${st.pct}%</span></div>
            <div class="txt-dim" style="font-size:.72rem;margin-top:3px">+${r.xp} / -${r.penalty} XP · Followed: <b class="txt-win">${imp.okCnt ? fmtINR(imp.okAvg, true) + '/d' : '—'}</b> · Broken: <b class="txt-loss">${imp.noCnt ? fmtINR(imp.noAvg, true) + '/d' : '—'}</b></div>
            <div class="rule-dots">${recentDays.map(d => { const rv = state.ruleLogs?.[d]?.[r.id]; return `<i class="${rv === true ? 'ok' : rv === false ? 'no' : ''}" title="${d}"></i>`; }).join('')}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0"><button type="button" class="btn win-btn sm" onclick="TK.setRuleStatus('${iso}','${r.id}',true)">Followed</button><button type="button" class="btn loss-btn sm" onclick="TK.setRuleStatus('${iso}','${r.id}',false)">Broke</button><button type="button" class="icon-btn" style="width:29px;height:29px;font-size:.7rem" onclick="TK.deleteRule('${r.id}')"><i class="fas fa-trash"></i></button></div>
        </div>`;
    }).join('')}`;
  }

  /* ===================== 7. REWARDS & GAMIFICATION ===================== */
  function renderRewards(root) {
    const xp = calcXP(), badges = calcBadges(), unlocked = badges.filter(b => b.ok).length;
    root.innerHTML = `
      <div class="ph"><div><h1>XP, Ranks &amp; Rewards</h1><p>XP dynamically calculates every custom rule reward and penalty.</p></div><div class="ph-actions"><button type="button" class="btn prim" onclick="TK.openRewardModal('reward')"><i class="fas fa-gift"></i> Add Reward</button><button type="button" class="btn loss-btn" onclick="TK.openRewardModal('penalty')"><i class="fas fa-ban"></i> Add Penalty</button></div></div>
      <div class="hero-banner is-flat">
        <div><div class="hero-pnl-lbl"><i class="fas ${xp.rank.ico} txt-amber"></i> Trader Rank</div><div class="hero-pnl" style="font-size:2.1rem">LV ${xp.rank.lv} · ${esc(xp.rank.name)}</div><div class="hero-sub"><span class="tag amber">${xp.xp.toLocaleString('en-IN')} XP</span><span class="tag win">${unlocked}/${badges.length} Badges</span><span class="tag"><i class="fas fa-fire txt-amber"></i> ${xp.streak}d Streak</span></div></div>
        <div class="hero-pace"><div class="hero-pace-row"><span>Next Rank</span><b>${xp.next ? esc(xp.next.name) : 'Maxed Out!'}</b></div><div class="yr-prog"><i style="width:${xp.pct}%"></i></div><div class="hero-pace-row"><span class="txt-dim">${xp.pct}%</span><span class="txt-dim">${xp.next ? (xp.next.xp - xp.xp) + ' XP needed' : 'Legend'}</span></div></div>
      </div>
      <div class="grid-2" style="margin-bottom:20px">
        <div class="card"><div class="sec-h" style="margin-top:0"><h2><i class="fas fa-gift txt-win"></i> Personal Rewards</h2></div>${state.rewards.filter(r => r.kind === 'reward').map(r => `<div class="row-item" style="${r.unlocked ? 'border-color:rgba(var(--win-rgb),.45);background:var(--t-win)' : ''}"><span class="ico sm ${r.unlocked ? 'win' : 'amber'}"><i class="fas ${r.unlocked ? 'fa-check' : 'fa-gift'}"></i></span><div class="ri-m"><b>${esc(r.title)}</b><small>${esc(r.req)}</small></div><button type="button" class="btn sm ${r.unlocked ? '' : 'win-btn'}" onclick="TK.claimReward('${r.id}')">${r.unlocked ? 'Claimed' : 'Claim'}</button><button type="button" class="icon-btn" style="width:28px;height:28px;font-size:.7rem" onclick="TK.deleteReward('${r.id}')"><i class="fas fa-xmark"></i></button></div>`).join('')}</div>
        <div class="card"><div class="sec-h" style="margin-top:0"><h2><i class="fas fa-ban txt-loss"></i> Loss &amp; Rule Consequences</h2></div>${state.rewards.filter(r => r.kind === 'penalty').map(r => `<div class="row-item" style="border-color:rgba(var(--loss-rgb),.3);background:var(--t-loss)"><span class="ico sm loss"><i class="fas fa-triangle-exclamation"></i></span><div class="ri-m"><b>${esc(r.title)}</b><small>${esc(r.req)}</small></div><button type="button" class="icon-btn" style="width:28px;height:28px;font-size:.7rem" onclick="TK.deleteReward('${r.id}')"><i class="fas fa-xmark"></i></button></div>`).join('')}</div>
      </div>
      <div class="sec-h"><h2>Achievement Badges (${unlocked}/${badges.length})</h2></div>
      <div class="badge-grid">${badges.map(b => `<div class="bdg ${b.ok ? 'unlocked' : 'locked'}"><div class="bdg-ic"><i class="fas ${b.ico}"></i></div><b>${esc(b.title)}</b><small>${esc(b.desc)}</small><span class="tag ${b.ok ? 'amber' : ''}">${b.ok ? 'UNLOCKED' : 'LOCKED'}</span></div>`).join('')}</div>`;
  }

  /* ===================== 8. TRADEBOOK + RESTORE JSON ===================== */
  function renderJournal(root) {
    const q = (ui.jQuery || ui.search || '').trim().toLowerCase();
    const _reMap = detectSameSideReentries(state.trades).byId;
    let list = state.trades.slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    if (ui.jFilter === 'win') list = list.filter(t => t.pnl > 0);
    else if (ui.jFilter === 'loss') list = list.filter(t => t.pnl < 0);
    else if (ui.jFilter === 'review') list = list.filter(isUnreviewed);
    else if (ui.jFilter === 'impulsive') list = list.filter(t => ['Impulsive', 'FOMO', 'Revenge', 'Boredom'].includes(t.decision) || (t.mistake && t.mistake !== 'None'));
    else if (ui.jFilter === 'vsplan') list = list.filter(t => validateTradeAgainstPlan(t).status === 'against');
    else if (ui.jFilter === 'reentry') list = list.filter(t => !!_reMap[t.id]);
    else if (['CE', 'PE', 'SELL'].includes(ui.jFilter)) list = list.filter(t => ui.jFilter === 'SELL' ? t.side === 'SELL' : t.optType === ui.jFilter);
    if (q) list = list.filter(t => [t.symbol, t.setup, t.grade, t.mood, t.decision, t.mistake, t.reason, t.notes, t.optType, t.side, t.date, t.source].join(' ').toLowerCase().includes(q));
    const selIds = Object.keys(ui.selectedIds).filter(id => ui.selectedIds[id]);
    const unrevN = state.trades.filter(isUnreviewed).length;
    const reEntryN = Object.keys(_reMap).length;
    const vsPlanN = state.trades.filter(t => validateTradeAgainstPlan(t).status === 'against').length;
    root.innerHTML = `
      <div class="ph"><div><h1>Tradebook Journal</h1><p>${list.length} of ${state.trades.length} trades shown · Check boxes to bulk-edit decisions/mistakes, or click any row.</p></div>
        <div class="ph-actions">
          <button type="button" class="btn" onclick="TK.nav('coach')"><i class="fas fa-brain txt-loss"></i> Mistake Coach</button>
          <button type="button" class="btn" onclick="TK.exportCSV()"><i class="fas fa-download"></i> CSV</button>
          <button type="button" class="btn" onclick="TK.exportJSON()"><i class="fas fa-database"></i> Backup</button>
          <button type="button" class="btn" onclick="document.getElementById('restoreFile').click()"><i class="fas fa-upload"></i> Restore</button>
          <input id="restoreFile" type="file" accept=".json" style="display:none" onchange="TK.restoreJSON(this.files[0])">
          <button type="button" class="btn loss-btn" onclick="TK.confirmClearAll()"><i class="fas fa-trash"></i> Clear</button>
          <button type="button" class="btn prim" onclick="TK.openTradeModal()"><i class="fas fa-plus"></i> Log</button>
        </div>
      </div>
      ${selIds.length ? `<div class="bulk-bar pop">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <b><i class="fas fa-check-double txt-amber"></i> ${selIds.length} trade(s) selected — Bulk Edit</b>
          <div style="display:flex;gap:6px"><button type="button" class="btn sm loss-btn" onclick="TK.deleteSelectedTrades()"><i class="fas fa-trash"></i> Delete Selected</button><button type="button" class="btn sm" onclick="TK.clearSelection()">Cancel</button></div>
        </div>
        <div class="bulk-grid">
          <div class="fg"><label>Decision</label><select id="jb_dec"><option value="">— No change —</option>${DECISIONS.map(d => `<option>${d}</option>`).join('')}</select></div>
          <div class="fg"><label>Mistake Tag</label><select id="jb_mis"><option value="">— No change —</option>${MISTAKES.map(m => `<option>${m}</option>`).join('')}</select></div>
          <div class="fg"><label>Grade</label><select id="jb_grd"><option value="">— No change —</option>${['A+', 'B', 'C', 'Impulse'].map(g => `<option>${g}</option>`).join('')}</select></div>
          <div class="fg"><label>Mood</label><select id="jb_mood"><option value="">— No change —</option>${['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'].map(m => `<option>${m}</option>`).join('')}</select></div>
          <div class="fg"><label>Shared Reason</label><input id="jb_rsn" placeholder="Optional reason for all"></div>
          <button type="button" class="btn prim sm" style="height:34px" onclick="TK.applyJournalBulk()"><i class="fas fa-bolt"></i> Apply</button>
        </div>
      </div>` : ''}
      <div class="card" style="margin-bottom:13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 14px">
        <div class="chips">${[['all', 'All'], ['review', `Needs Review (${unrevN})`], ['impulsive', 'Impulsive / Mistakes'], ['vsplan', `Vs Plan (${vsPlanN})`], ['reentry', `Re-Entry (${reEntryN})`], ['win', 'Winners'], ['loss', 'Losers'], ['CE', 'CE'], ['PE', 'PE'], ['SELL', 'Short']].map(f => `<button type="button" class="chip ${ui.jFilter === f[0] ? 'active' : ''}" onclick="TK.setJFilter('${f[0]}')">${f[1]}</button>`).join('')}</div>
        <input id="jSearchInp" type="search" value="${esc(ui.jQuery)}" placeholder="Filter symbol, mistake, reason…" oninput="TK.setJQuery(this.value)" style="margin-left:auto;min-width:200px;padding:7px 12px;border-radius:999px;border:1px solid var(--line-s);background:var(--surface-2);font-size:.8rem;outline:none">
      </div>
      <div class="card" style="padding:10px 14px">${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:28px"><input type="checkbox" class="row-chk" ${list.length && list.every(t => ui.selectedIds[t.id]) ? 'checked' : ''} onchange="TK.toggleSelectAll(this.checked)"></th><th>Date</th><th>Symbol</th><th>Decision / Mistake</th><th>Grade</th><th>Reason / Note</th><th style="text-align:right">Net P&amp;L</th></tr></thead><tbody>${list.map(t => {
      const badDec = ['Impulsive', 'FOMO', 'Revenge', 'Boredom', 'Averaged Down'].includes(t.decision);
      return `<tr>
          <td><input type="checkbox" class="row-chk" ${ui.selectedIds[t.id] ? 'checked' : ''} onchange="TK.toggleSelectOne('${t.id}',this.checked)"></td>
          <td class="tabular" style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')">${fmtDate(t.date)}<div class="txt-dim" style="font-size:.66rem">${esc(t.time || '—')}</div></td>
          <td style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')"><b>${esc(t.symbol)}</b><div><span class="tag ${t.optType === 'PE' ? 'pink' : t.optType === 'CE' ? 'sky' : ''}" style="font-size:.6rem;padding:1px 6px">${esc(t.side || 'BUY')} ${esc(t.optType)}</span>${(function(){var e=t.expiryDate||parseExpiryFromSymbol(t.symbol,t.date);return e?` <span class="tag amber" style="font-size:.58rem;padding:1px 5px">Exp ${e.slice(5)}</span>`:'';})()} ${(t.shotData || t.shotDriveId) ? '<i class="fas fa-image txt-amber" style="margin-left:4px"></i>' : ''}</div></td>
          <td style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')">${t.decision ? `<span class="tag ${badDec ? 'loss' : 'win'}">${esc(t.decision)}</span>` : '<span class="tag amber">Tag?</span>'}${t.mistake && t.mistake !== 'None' ? `<div style="margin-top:3px"><span class="tag loss" style="font-size:.6rem">${esc(t.mistake)}</span></div>` : ''}${Array.isArray(t.rulesBroken) && t.rulesBroken.length ? `<div style="margin-top:3px"><span class="tag loss" style="font-size:.59rem" title="${esc(t.rulesBroken.map(rid => (state.rules.find(r => r.id === rid) || {}).title || rid).join(', '))}"><i class="fas fa-ban"></i> ${t.rulesBroken.length} rule${t.rulesBroken.length > 1 ? 's' : ''} broke</span></div>` : ''}${(function(){var pv=validateTradeAgainstPlan(t);return pv.status==='against'?`<div style="margin-top:3px"><span class="tag loss" style="font-size:.58rem" title="${esc(pv.reason)}"><i class="fas fa-compass"></i> Vs Plan</span></div>`:pv.status==='aligned'?`<div style="margin-top:3px"><span class="tag win" style="font-size:.58rem" title="${esc(pv.reason)}"><i class="fas fa-compass"></i> Plan ✓</span></div>`:'';})()}${(function(){var rv=_reMap[t.id];if(!rv)return '';var msg=`Re-entered ${rv.optType} ${rv.gapMins!=null?rv.gapMins+'m':'soon'} after ${rv.afterWin?'WIN':'LOSS'}${rv.chased?' · chased '+rv.chasePts+'p worse':''}`;return `<div style="margin-top:3px"><span class="tag ${t.pnl<0||rv.chased?'loss':'amber'}" style="font-size:.58rem" title="${esc(msg)}"><i class="fas fa-repeat"></i> Re-entry${rv.gapMins!=null?' '+rv.gapMins+'m':''}</span></div>`;})()}</td>
          <td style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')"><span class="tag ${t.grade === 'A+' ? 'win' : t.grade === 'Impulse' ? 'loss' : ''}">${esc(t.grade || '—')}</span></td>
          <td style="cursor:pointer;max-width:210px;font-size:.73rem;color:var(--dim)" onclick="TK.openTradeModal('${t.id}')">${esc((t.reason || t.notes || '—').slice(0, 70))}</td>
          <td style="text-align:right;font-weight:800;cursor:pointer" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}" onclick="TK.openTradeModal('${t.id}')">${fmtINR(t.pnl, true)}</td>
        </tr>`;
    }).join('')}</tbody></table></div>` : '<div class="empty"><i class="fas fa-book-open"></i><h3>No matching trades</h3></div>'}</div>`;
  }


  /* ===================== SHEET REVIEW & BULK EDITOR ===================== */
  function openSheetReview(importId) {
    const imp = state.imports.find(x => x.id === importId);
    if (!imp) { toast('Sheet not found', 'loss'); return; }
    ui.reviewImportId = importId;
    const rows = getSheetTrades(imp);
    const s = calcStats(rows);
    const unrev = rows.filter(isUnreviewed).length;
    openModal(`
      <div class="modal-head">
        <div><h2><i class="fas fa-table-list txt-amber"></i> Review Sheet: ${esc(imp.name)}</h2><div class="txt-dim" style="font-size:.76rem">${rows.length} trades · Net <b class="${s.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(s.net, true)}</b> · WR ${Math.round(s.wr)}% · ${unrev} need tagging</div></div>
        <button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="bulk-bar">
        <div style="font-size:.78rem;font-weight:700"><i class="fas fa-wand-magic-sparkles txt-amber"></i> Apply to <u>ALL ${rows.length} trades</u> in this sheet at once (leave blank to skip a field):</div>
        <div class="bulk-grid">
          <div class="fg"><label>Decision</label><select id="sr_dec"><option value="">— Skip —</option>${DECISIONS.map(d => `<option>${d}</option>`).join('')}</select></div>
          <div class="fg"><label>Mistake Tag</label><select id="sr_mis"><option value="">— Skip —</option>${MISTAKES.map(m => `<option>${m}</option>`).join('')}</select></div>
          <div class="fg"><label>Grade</label><select id="sr_grd"><option value="">— Skip —</option>${['A+', 'B', 'C', 'Impulse'].map(g => `<option>${g}</option>`).join('')}</select></div>
          <div class="fg"><label>Mood</label><select id="sr_mood"><option value="">— Skip —</option>${['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'].map(m => `<option>${m}</option>`).join('')}</select></div>
          <div class="fg"><label>Shared Reason / Note</label><input id="sr_rsn" placeholder="e.g. Morning expiry session"></div>
          <button type="button" class="btn prim sm" style="height:34px" onclick="TK.applySheetBulk('${esc(importId)}')"><i class="fas fa-bolt"></i> Apply All</button>
        </div>
      </div>
      <div class="tbl-wrap sr-tbl" style="max-height:52vh;overflow-y:auto">
        <table class="tbl">
          <thead><tr><th>Date / Sym</th><th style="text-align:right">P&amp;L</th><th>Decision</th><th>Mistake</th><th>Grade</th><th>Why / Reason</th></tr></thead>
          <tbody>
            ${rows.map(t => `<tr>
              <td style="min-width:140px"><b>${esc(t.symbol)}</b><div class="txt-dim" style="font-size:.66rem">${fmtDate(t.date)} · ${esc(t.time || '—')}</div></td>
              <td style="text-align:right;font-weight:800;white-space:nowrap" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
              <td><select onchange="TK.inlineEdit('${t.id}','decision',this.value)"><option value="">Select…</option>${DECISIONS.map(d => `<option ${t.decision === d ? 'selected' : ''}>${d}</option>`).join('')}</select></td>
              <td><select onchange="TK.inlineEdit('${t.id}','mistake',this.value)"><option value="">Select…</option>${MISTAKES.map(m => `<option ${t.mistake === m ? 'selected' : ''}>${m}</option>`).join('')}</select></td>
              <td><select style="min-width:76px" onchange="TK.inlineEdit('${t.id}','grade',this.value)">${['A+', 'B', 'C', 'Impulse'].map(g => `<option ${t.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></td>
              <td><input type="text" value="${esc(t.reason || '')}" placeholder="Why did I take this?" onchange="TK.inlineEdit('${t.id}','reason',this.value)"></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="modal-foot" style="justify-content:space-between">
        <button type="button" class="btn" onclick="TK.closeModal();TK.nav('coach')"><i class="fas fa-brain txt-loss"></i> Analyze Mistakes</button>
        <button type="button" class="btn win-btn" onclick="TK.closeModal();TK.nav(ui.view);toast('Sheet changes saved & synced!','win')"><i class="fas fa-check"></i> Done</button>
      </div>
    `);
    document.getElementById('mainModalInner').classList.add('wide');
  }

  /* ===================== MISTAKE COACH & TARGET ACTION PLAN ===================== */
  function renderCoach(root) {
    const trades = filterTradesByRange(state.trades, ui.range);
    const s = calcStats(trades);
    const mistakes = calcMistakeStats(trades);
    const decs = calcDecisionStats(trades);
    const planned = calcStats(trades.filter(t => t.decision === 'Planned'));
    const impulsive = calcStats(trades.filter(t => ['Impulsive', 'FOMO', 'Revenge', 'Boredom', 'Averaged Down'].includes(t.decision)));
    const top2Loss = mistakes.slice(0, 2).reduce((sum, m) => sum + (m.net < 0 ? Math.abs(m.net) : 0), 0);
    const improvedNet = round2(s.net + top2Loss);
    const unrev = state.trades.filter(isUnreviewed).length;

    // Target Gap & Top 3 Concrete Levers
    const curYear = new Date().getFullYear();
    const curTarget = state.targets.find(t => t.year === curYear) || state.targets[0];
    const yrPnl = curTarget ? round2(state.trades.filter(t => t.date.startsWith(String(curTarget.year))).reduce((a, b) => a + b.pnl, 0)) : 0;
    const td = curTarget ? yearTradingDays(curTarget.year, curTarget.holidays) : { remaining: 1, total: 245, holidays: 15, upcomingHolidays: 0, exact: false };
    const reqDaily = curTarget && td.remaining > 0 ? Math.max(0, Math.round((curTarget.target - yrPnl) / td.remaining)) : 0;
    const actualAvgDaily = s.days ? Math.round(s.net / s.days) : 0;

    const slots = calcTimeSlots(trades).filter(x => x.n > 0);
    const worstSlot = slots.slice().sort((a, b) => a.net - b.net)[0];
    const bestSlot = slots.slice().sort((a, b) => b.net - a.net)[0];
    const cp = calcCePe(trades);
    const leak = detectEmotionalLeaks(trades);
    const levers = [];
    if (mistakes.length && mistakes[0].net < 0) {
      levers.push({ cls: 'loss', title: `1. Stop "${mistakes[0].name}"`, desc: mistakes[0].fix, gain: `+${fmtINR(Math.abs(mistakes[0].net))} saved` });
    } else if (leak.revengeCount > 0 && leak.revengePnl < 0) {
      levers.push({ cls: 'loss', title: '1. Eliminate Revenge Trades', desc: `You took ${leak.revengeCount} trade(s) within 10 min of a loss. Take a forced 15-min break after red trades.`, gain: `+${fmtINR(Math.abs(leak.revengePnl))} saved` });
    } else {
      levers.push({ cls: 'win', title: '1. Tag Your Mistakes', desc: 'Label trades inside Sheet Review or Tradebook so TradeKeep can quantify exact rupee leaks.', gain: `${unrev} untagged` });
    }
    const _reTop = detectSameSideReentries(trades);
    if (_reTop.count >= 2 && _reTop.stats.net < 0) {
      levers.push({ cls: 'loss', title: 'Wait 10+ Min Before Re-Entering', desc: `You exited and re-entered the same option side (PE→PE / CE→CE) ${_reTop.count}x back-to-back within 5 min${_reTop.chasedCount ? ', chasing worse prices ' + _reTop.chasedCount + 'x' : ''}. Force a 10–15 min wait.`, gain: `+${fmtINR(Math.abs(_reTop.stats.net))} saved` });
    }
    if (worstSlot && worstSlot.net < 0) {
      levers.push({ cls: 'loss', title: `2. Skip ${worstSlot.label} (${worstSlot.desc})`, desc: `Only ${Math.round(worstSlot.wr)}% win rate here across ${worstSlot.n} trades. Lock broker during this window.`, gain: `+${fmtINR(Math.abs(worstSlot.net))} saved` });
    }
    if (cp.winner && bestSlot) {
      levers.push({ cls: 'win', title: `3. Double Down: ${cp.winner} @ ${bestSlot.label}`, desc: `Your strongest combo is ${cp.winner} buying during ${bestSlot.desc} (${fmtINR(bestSlot.net, true)}). Prioritize A+ setups here.`, gain: `Avg ${fmtINR(bestSlot.net / Math.max(1, bestSlot.n), true)}/trade` });
    }

    root.innerHTML = `
      <div class="ph">
        <div><h1>Mistake Coach &amp; Action Plan</h1><p>Turns your real trades into exact lessons so you stop bleeding money and hit your yearly targets.</p></div>
        <div class="ph-actions">
          <div class="chips">${['7D', '30D', '90D', '1Y', 'ALL'].map(r => `<button type="button" class="chip ${ui.range === r ? 'active' : ''}" onclick="TK.setRange('${r}')">${r}</button>`).join('')}</div>
          ${unrev ? `<button type="button" class="btn prim sm" onclick="TK.setJFilter('review');TK.nav('journal')"><i class="fas fa-tags"></i> Tag ${unrev} Trades</button>` : ''}
        </div>
      </div>

      <section class="hero-banner ${top2Loss > 0 ? 'is-loss' : 'is-win'}">
        <div>
          <div class="hero-pnl-lbl"><i class="fas fa-brain"></i> If You Cut Your Top 2 Mistakes</div>
          <div class="hero-pnl tabular txt-win">${fmtINR(improvedNet, true)}</div>
          <div class="hero-sub">
            <span class="tag">Current Net: ${fmtINR(s.net, true)}</span>
            <span class="tag loss">Recoverable Leak: +${fmtINR(top2Loss)}</span>
          </div>
        </div>
        <div class="hero-pace">
          <div class="hero-pace-row"><span>Your Actual Avg / Day</span><b class="${actualAvgDaily >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(actualAvgDaily, true)}</b></div>
          <div class="hero-pace-row"><span>Required / Trading Day</span><b class="txt-amber tabular">${fmtINR(reqDaily)}</b></div>
          <div class="hero-pace-row"><span class="txt-dim">Daily Target Gap</span><b class="${actualAvgDaily >= reqDaily ? 'txt-win' : 'txt-loss'} tabular">${actualAvgDaily >= reqDaily ? 'ON PACE ✓' : fmtINR(reqDaily - actualAvgDaily) + ' short'}</b></div>
        </div>
      </section>


      ${(function () {
      const av = detectAveraging(trades);
      const wl = detectWhipsawLoops(trades);
      const tilt = detectSizeTilt(trades);
      const gtr = detectGreenToRed(trades);
      const obs = detectStrikeObsession(trades);
      const ft = detectFirstTradeAndDecay(trades);
      return `
          <div class="sec-h"><h2>Auto-Detected Behavioral Patterns <span class="sub">Zero manual tagging required</span></h2></div>

          <div class="card" style="margin-bottom:16px">
            ${(function () {
        const pms = calcPrePlanStats(trades);
        const totalP = pms.aligned.length + pms.against.length;
        return `
                <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-compass txt-amber"></i> Pre-Market Plan vs Actual Execution</h2><div style="display:flex;gap:6px;flex-wrap:wrap">${pms.adherencePct != null ? `<span class="tag ${pms.adherencePct >= 75 ? 'win' : 'loss'}">${pms.adherencePct}% Adherence</span>` : ''}<button type="button" class="btn sm" onclick="TK.openPrePlanHistory()">Plan History (${pms.plannedDays})</button></div></div>
                ${totalP ? `
                  <div class="wf-grid" style="margin-bottom:12px">
                    <div class="wf-box"><span>Followed Plan (${pms.aligned.length})</span><b class="${pms.alignedStats.net >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(pms.alignedStats.net, true)}</b><small class="txt-dim">${Math.round(pms.alignedStats.wr)}% WR</small></div>
                    <div class="wf-box"><span>Against Plan (${pms.against.length})</span><b class="${pms.againstStats.net >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(pms.againstStats.net, true)}</b><small class="txt-dim">${Math.round(pms.againstStats.wr)}% WR</small></div>
                    <div class="wf-box"><span>Setup Match</span><b class="tabular">${(pms.setupMatchCnt + pms.setupMismatchCnt) ? Math.round((pms.setupMatchCnt / (pms.setupMatchCnt + pms.setupMismatchCnt)) * 100) + '%' : '—'}</b><small class="txt-dim">${pms.setupMatchCnt} matched · ${pms.setupMismatchCnt} off</small></div>
                  </div>
                  ${pms.violations.length ? `<div class="txt-dim" style="font-size:.74rem;margin-bottom:8px"><b>Trades that fought your morning view</b> (worst first):</div>${pms.violations.slice(0, 6).map(v => `<div class="ins-item" style="margin-bottom:7px;border-color:rgba(var(--loss-rgb),.32);cursor:pointer" onclick="TK.openTradeModal('${v.trade.id}')"><span class="ico sm loss"><i class="fas fa-compass"></i></span><div style="flex:1;min-width:0"><b>${esc(v.trade.symbol)} · ${fmtDate(v.trade.date)}</b><span>${esc(v.check.reason)}</span></div><b class="tabular ${v.trade.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(v.trade.pnl, true)}</b></div>`).join('')}` : `<div class="ins-item" style="border-color:rgba(var(--win-rgb),.35)"><span class="ico sm win"><i class="fas fa-circle-check"></i></span><div><b>100% faithful to your morning plans!</b><span>Every trade taken on planned days respected your pre-market direction.</span></div></div>`}
                ` : `<div class="empty" style="padding:20px"><i class="fas fa-compass"></i><h3>No planned-day trades to validate yet</h3><p>Save a Pre-Market Game Plan (on Home or any date in Calendar) and TradeKeep will automatically compare your trades against your morning bias.</p><button type="button" class="btn sm prim" style="margin-top:8px" onclick="TK.openPreMarketModal()">+ Set Today’s Game Plan</button></div>`}
              `;
      })()}
            ${(function () {
        const hl = analyzeDayHLSweep(mp);
        if (!hl) return '';
        const a = hl.active;
        return `<div class="smc-plan-box" style="margin-top:8px;border-color:${a ? (a.side === 'CE' ? 'rgba(var(--win-rgb),.45)' : 'rgba(var(--loss-rgb),.45)') : 'var(--line-s)'}">
                <div class="pm-head" style="margin-bottom:6px">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <span class="tag ${a ? (a.side === 'CE' ? 'win' : 'loss') : 'amber'}">${a ? (a.side === 'CE' ? 'DAY LOW GRAB → CE' : 'DAY HIGH GRAB → PE') : 'WATCHING DAY H/L'}</span>
                    <b style="font-size:.82rem">Day High / Low Liquidity Grab Reversal</b>
                  </div>
                  <span class="txt-dim tabular" style="font-size:.69rem">DH: ${Math.round(hl.dayH || 0)} (${hl.distHigh != null ? hl.distHigh.toFixed(0) + 'p away' : '—'}) · DL: ${Math.round(hl.dayL || 0)} (${hl.distLow != null ? hl.distLow.toFixed(0) + 'p away' : '—'})</span>
                </div>
                ${a ? `<div style="font-size:.76rem;margin-bottom:6px">${esc(a.note)}</div>
                  <div class="pick-rows" style="grid-template-columns:repeat(4,minmax(0,1fr))">
                    <div><span>Swept Level</span><b class="tabular">${esc(a.sweptLbl)} ${a.sweptLvl}</b></div>
                    <div><span>Wick Grab</span><b class="tabular txt-amber">${a.wickPts} pts</b></div>
                    <div><span>Spot SL</span><b class="tabular txt-loss">${a.spotSl}</b></div>
                    <div><span>Rev Target</span><b class="tabular txt-win">${a.t1} / ${a.t2}</b></div>
                  </div>` : `<div class="txt-dim" style="font-size:.73rem">No 1-bar wick reject or 2-bar sweep-and-close-back grab of Day H/L or PDH/PDL in the last 14 candles. Bot #7 waits for liquidity grabs before reversing.</div>`}
              </div>`;
      })()}
          </div>

          <div class="grid-2" style="margin-bottom:16px">
            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-layer-group txt-amber"></i> Averaging-Down Analyzer</h2><span class="tag ${av.count ? (av.totalActual >= 0 ? 'win' : 'loss') : ''}">${av.count} sequence(s)</span></div>
              ${av.count ? `
                <div class="wf-grid" style="margin-bottom:12px">
                  <div class="wf-box"><span>Actual Avg P&amp;L</span><b class="${av.totalActual >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(av.totalActual, true)}</b></div>
                  <div class="wf-box"><span>If No Averaging</span><b class="${av.totalNoAvg >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(av.totalNoAvg, true)}</b></div>
                  <div class="wf-box"><span>If Hard SL on #1</span><b class="txt-amber tabular">${fmtINR(av.totalHardSl, true)}</b></div>
                </div>
                <div class="txt-dim" style="font-size:.75rem;margin-bottom:10px">Avg <b>${av.avgAddons} add-on(s)</b> per sequence · spaced every <b>${Math.abs(av.meanDropPts)} pts</b> · Win rate: <b>${av.winRate}%</b>. ${av.deltaNoAvg > 0 ? `<b class="txt-loss">No averaging saves ${fmtINR(av.deltaNoAvg)}!</b>` : `<b class="txt-win">Averaging added ${fmtINR(Math.abs(av.deltaNoAvg))} net.</b>`}</div>
                ${av.seqs.slice(0, 5).map(sq => `
                  <div class="ins-item" style="margin-bottom:8px;flex-direction:column;gap:5px">
                    <div style="display:flex;justify-content:space-between;width:100%;gap:8px;flex-wrap:wrap">
                      <b>${esc(sq.symbol)} <span class="tag">${sq.avgCount} avg · ${fmtDate(sq.date)}</span></b>
                      <b class="tabular ${sq.actualPnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(sq.actualPnl, true)}</b>
                    </div>
                    <div class="loop-chain">
                      ${sq.entries.map((en, i) => `<span class="loop-leg">${i ? 'Avg#' + i : 'In'}: ₹${en.price} (${en.qty})</span>`).join('<span class="loop-arr">→</span>')}
                      <span class="loop-arr">⇒</span>
                      <span class="loop-leg ${sq.actualPnl >= 0 ? 'grn' : 'red'}">Exit ₹${sq.exitPrice}</span>
                    </div>
                    <span class="txt-dim" style="font-size:.71rem">Spaced every <b>${sq.drops.map(d => Math.abs(d) + 'p').join(' / ')}</b> · No-avg: <b>${fmtINR(sq.noAvgPnl, true)}</b> · Avg-later (2×): <b>${fmtINR(sq.lateAvgPnl, true)}</b> · Hard SL: <b>${fmtINR(sq.hardSlPnl, true)}</b></span>
                  </div>`).join('')}
              ` : '<div class="empty" style="padding:20px"><i class="fas fa-layer-group"></i><h3>No averaging-down detected</h3><p>Import a raw orderbook (FIFO) or multiple same-side entries on the same symbol to see exact spacing &amp; what-if scenarios.</p></div>'}
            </div>

            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-rotate txt-loss"></i> CE ↔ PE Whipsaw Loops</h2><span class="tag ${wl.count ? 'loss' : 'win'}">${wl.count ? wl.count + ' loop(s)' : 'Clean!'}</span></div>
              ${wl.count ? `
                <div class="wf-grid" style="margin-bottom:12px">
                  <div class="wf-box"><span>Loop Count</span><b>${wl.count}</b></div>
                  <div class="wf-box"><span>Total Burned</span><b class="txt-loss tabular">${fmtINR(wl.totalPnl)}</b></div>
                  <div class="wf-box"><span>Stop After #1 Saves</span><b class="txt-win tabular">+${fmtINR(wl.totalSaved)}</b></div>
                </div>
                ${wl.loops.slice(0, 5).map(lp => `
                  <div class="ins-item" style="margin-bottom:8px;flex-direction:column;gap:5px;border-color:rgba(var(--loss-rgb),.32)">
                    <div style="display:flex;justify-content:space-between;width:100%;gap:8px">
                      <b>${esc(lp.index)} · ${fmtDate(lp.date)} (${lp.count} flips)</b>
                      <b class="txt-loss tabular">${fmtINR(lp.totalPnl)}</b>
                    </div>
                    <div class="loop-chain">
                      ${lp.legs.map(lg => `<span class="loop-leg ${lg.pnl >= 0 ? 'grn' : 'red'}">${lg.optType} ${fmtShortINR(lg.pnl)}</span>`).join('<span class="loop-arr">→</span>')}
                    </div>
                    <span class="txt-dim" style="font-size:.71rem">Fix: After 1st red leg, pause 20 min before flipping CE↔PE. Would have saved <b class="txt-win">+${fmtINR(Math.max(0, lp.savedIfStopped))}</b>.</span>
                  </div>`).join('')}
              ` : '<div class="empty" style="padding:20px"><i class="fas fa-circle-check txt-win"></i><h3>No CE↔PE revenge loops!</h3><p>Awesome self-control — you did not rapidly flip directions chasing losses.</p></div>'}
            </div>
          </div>

          <div class="grid-3" style="margin-bottom:16px">
            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-chart-line txt-loss"></i> Loss-Streak Win Decay</h2></div>
              ${ft.decay.map(d => `<div class="decay-row"><span class="decay-lbl">${d.label}</span><div class="decay-track"><i style="width:${d.n ? Math.round(d.wr) : 0}%;background:${d.wr >= 50 ? 'var(--win)' : 'var(--loss)'}"></i></div><span class="decay-val ${d.net >= 0 ? 'txt-win' : 'txt-loss'}">${d.n ? Math.round(d.wr) + '% (' + d.n + ')' : '—'}</span></div>`).join('')}
              <div class="txt-dim" style="font-size:.72rem;margin-top:8px">Day 1st Trade Green → <b>${ft.firstGreen.greenDayPct}%</b> green days (avg ${fmtINR(ft.firstGreen.avg, true)})<br>Day 1st Trade Red → <b>${ft.firstRed.greenDayPct}%</b> green days (avg ${fmtINR(ft.firstRed.avg, true)})</div>
            </div>

            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-arrow-up-right-dots txt-amber"></i> Size Tilt &amp; Giveback</h2></div>
              <div class="row-item"><div class="ri-m"><b>Post-Loss Upsizing (≥1.25× Qty)</b><small>${tilt.tilted.n} trade(s) · ${Math.round(tilt.tilted.wr)}% WR</small></div><b class="tabular ${tilt.tilted.net >= 0 ? 'txt-win' : 'txt-loss'}">${tilt.tilted.n ? fmtINR(tilt.tilted.net, true) : 'Clean!'}</b></div>
              <div class="row-item"><div class="ri-m"><b>Normal-Size Trades</b><small>${tilt.normal.n} trade(s) · ${Math.round(tilt.normal.wr)}% WR</small></div><b class="tabular ${tilt.normal.net >= 0 ? 'txt-win' : 'txt-loss'}">${tilt.normal.n ? fmtINR(tilt.normal.net, true) : '—'}</b></div>
              <div class="row-item"><div class="ri-m"><b>Profit Giveback Days</b><small>${gtr.count} day(s) · ${gtr.turnedRed} turned red</small></div><b class="tabular txt-loss">${gtr.count ? '-' + fmtINR(gtr.totalGiveback) : 'Clean!'}</b></div>
            </div>

            <div class="card">
              <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-bullseye txt-sky"></i> Same-Strike Obsession</h2></div>
              ${obs.count ? obs.list.slice(0, 4).map(o => `<div class="row-item"><div class="ri-m"><b>${esc(o.symbol)}</b><small>${fmtDate(o.date)} · ${o.n} re-entries · ${Math.round(o.wr)}% WR</small></div><b class="tabular ${o.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(o.net, true)}</b></div>`).join('') : '<div class="empty" style="padding:18px"><i class="fas fa-circle-check txt-win"></i><p>No 3+ same-contract loops detected.</p></div>'}
            </div>
          </div>
          ${(function () {
        const re = detectSameSideReentries(trades);
        const cd = detectCooldownEdge(trades);
        const aw = detectAfterWinBehavior(trades);
        const hg = detectPrevDayHangover(trades);
        const sr = detectSessionReversal(trades);
        const wc = detectWeeklyCycle(trades);
        const maxCdWr = Math.max(100, ...cd.rows.map(r => r.wr || 0));
        return `
              <div class="card" style="margin-bottom:16px">
                <div class="sec-h" style="margin-top:0">
                  <h2><i class="fas fa-repeat txt-amber"></i> Quick Same-Side Re-Entry Analyzer <span class="sub">Back-to-back PE → PE / CE → CE within 5 min</span></h2>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <span class="tag ${re.count ? (re.stats.net >= 0 ? 'win' : 'loss') : ''}">${re.count} re-entr${re.count === 1 ? 'y' : 'ies'}</span>
                    ${re.count ? `<button type="button" class="btn sm" onclick="TK.setJFilter('reentry');TK.nav('journal')">View All</button>` : ''}
                  </div>
                </div>
                ${re.count ? `
                  <div class="wf-grid" style="margin-bottom:12px">
                    <div class="wf-box"><span>All Re-Entries (${re.count})</span><b class="${re.stats.net >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(re.stats.net, true)}</b><small class="txt-dim">${Math.round(re.stats.wr)}% WR · ₹${Math.round(re.extraCharges)} fees</small></div>
                    <div class="wf-box"><span>After a WIN (${re.afterWin.count})</span><b class="${re.afterWin.net >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(re.afterWin.net, true)}</b><small class="txt-dim">${Math.round(re.afterWin.wr)}% WR</small></div>
                    <div class="wf-box"><span>After a LOSS (${re.afterLoss.count})</span><b class="${re.afterLoss.net >= 0 ? 'txt-win' : 'txt-loss'} tabular">${fmtINR(re.afterLoss.net, true)}</b><small class="txt-dim">${Math.round(re.afterLoss.wr)}% WR</small></div>
                  </div>
                  <div class="txt-dim" style="font-size:.74rem;margin-bottom:10px">
                    Same exact contract: <b>${re.sameSymCount}</b> · Instant (≤2 min): <b>${re.rapid.count}</b> (${fmtINR(re.rapid.net, true)}) · Chased worse entry price: <b class="${re.chasedCount ? 'txt-loss' : ''}">${re.chasedCount}x${re.chasedCount ? ' (avg ' + re.avgChasePts + ' pts worse)' : ''}</b>.
                  </div>
                  ${re.events.slice(0, 5).map(ev => `
                    <div class="ins-item" style="margin-bottom:8px;flex-direction:column;gap:5px;border-color:${ev.cur.pnl < 0 || ev.chased ? 'rgba(var(--loss-rgb),.32)' : 'var(--line)'};cursor:pointer" onclick="TK.openTradeModal('${ev.cur.id}')">
                      <div style="display:flex;justify-content:space-between;width:100%;gap:8px;flex-wrap:wrap">
                        <b>${esc(ev.index)} ${ev.optType} · ${fmtDate(ev.date)} ${ev.gapMins != null ? `<span class="tag amber">${ev.gapMins}m gap</span>` : ''} ${ev.sameSym ? '<span class="tag">Same strike</span>' : ''} ${ev.chased ? `<span class="tag loss">Chased +${ev.chasePts}p</span>` : ''}</b>
                        <b class="tabular ${ev.cur.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(ev.cur.pnl, true)}</b>
                      </div>
                      <div class="loop-chain">
                        <span class="loop-leg ${ev.prev.pnl >= 0 ? 'grn' : 'red'}">Exit ${ev.prev.optType} ${fmtShortINR(ev.prev.pnl)}${ev.prev.exit ? ' @ ₹' + ev.prev.exit : ''}</span>
                        <span class="loop-arr">→ ${ev.gapMins != null ? ev.gapMins + 'm' : 'soon'} →</span>
                        <span class="loop-leg ${ev.cur.pnl >= 0 ? 'grn' : 'red'}">Re-enter ${ev.cur.optType} ${fmtShortINR(ev.cur.pnl)}${ev.cur.entry ? ' @ ₹' + ev.cur.entry : ''}</span>
                      </div>
                    </div>`).join('')}
                ` : '<div class="empty" style="padding:18px"><i class="fas fa-circle-check txt-win"></i><h3>No quick PE→PE / CE→CE re-entries!</h3><p>No back-to-back same-side re-entries within 5 minutes of exit.</p></div>'}
              </div>

              <div class="grid-2" style="margin-bottom:16px">
                <div class="card">
                  <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-hourglass-start txt-sky"></i> Cooldown Gap Sweet Spot</h2>${cd.best ? `<span class="tag win">Best: ${esc(cd.best.label)}</span>` : ''}</div>
                  ${cd.total ? cd.rows.map(r => `<div class="decay-row"><span class="decay-lbl" style="width:74px">${esc(r.label)}</span><div class="decay-track"><i style="width:${r.n ? Math.round((r.wr / maxCdWr) * 100) : 0}%;background:${r.net >= 0 ? 'var(--win)' : 'var(--loss)'}"></i></div><span class="decay-val ${r.net >= 0 ? 'txt-win' : 'txt-loss'}" style="width:128px">${r.n ? Math.round(r.wr) + '% · ' + fmtShortINR(r.net) + ' (' + r.n + ')' : '—'}</span></div>`).join('') + `<div class="txt-dim" style="font-size:.72rem;margin-top:8px">${cd.best && cd.worst && cd.best.id !== cd.worst.id ? `Avg/trade in <b>${esc(cd.best.label)}</b>: <b class="txt-win">${fmtINR(cd.best.net / cd.best.n, true)}</b> vs <b>${esc(cd.worst.label)}</b>: <b class="${cd.worst.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(cd.worst.net / cd.worst.n, true)}</b>.` : 'More multi-trade days will reveal your optimal pause timer.'}</div>` : '<div class="empty" style="padding:18px"><p>Need trades with entry &amp; exit times to calculate pause gaps.</p></div>'}
                </div>

                <div class="card">
                  <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-champagne-glasses txt-amber"></i> Post-Win Euphoria Check</h2><span class="tag">Avg win ${fmtShortINR(aw.avgWin)}</span></div>
                  <div class="row-item"><div class="ri-m"><b>Next Trade After 1 Win</b><small>${aw.after1Win.n} trade(s) · ${Math.round(aw.after1Win.wr)}% WR</small></div><b class="tabular ${aw.after1Win.net >= 0 ? 'txt-win' : 'txt-loss'}">${aw.after1Win.n ? fmtINR(aw.after1Win.net, true) : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>After 2+ Wins in a Row</b><small>${aw.after2Win.n} trade(s) · ${Math.round(aw.after2Win.wr)}% WR</small></div><b class="tabular ${aw.after2Win.net >= 0 ? 'txt-win' : 'txt-loss'}">${aw.after2Win.n ? fmtINR(aw.after2Win.net, true) : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>After Big Win (≥1.5× avg)</b><small>${aw.afterBigWin.n} trade(s) · ${Math.round(aw.afterBigWin.wr)}% WR</small></div><b class="tabular ${aw.afterBigWin.net >= 0 ? 'txt-win' : 'txt-loss'}">${aw.afterBigWin.n ? fmtINR(aw.afterBigWin.net, true) : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>Post-Win Upsizing (≥1.25× Qty)</b><small>${aw.upsized.n} trade(s) · ${Math.round(aw.upsized.wr)}% WR</small></div><b class="tabular ${aw.upsized.net >= 0 ? 'txt-win' : 'txt-loss'}">${aw.upsized.n ? fmtINR(aw.upsized.net, true) : 'Clean!'}</b></div>
                </div>
              </div>

              <div class="grid-3" style="margin-bottom:16px">
                <div class="card">
                  <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-calendar-day txt-loss"></i> Previous-Day Hangover</h2></div>
                  <div class="row-item"><div class="ri-m"><b>After Green Day</b><small>${hg.afterGreen.days}d · ${hg.afterGreen.greenPct}% green · ${hg.afterGreen.avgTrades} tr/d</small></div><b class="tabular ${hg.afterGreen.avgDay >= 0 ? 'txt-win' : 'txt-loss'}">${hg.afterGreen.days ? fmtINR(hg.afterGreen.avgDay, true) + '/d' : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>After Red Day</b><small>${hg.afterRed.days}d · ${hg.afterRed.greenPct}% green · ${hg.afterRed.avgTrades} tr/d</small></div><b class="tabular ${hg.afterRed.avgDay >= 0 ? 'txt-win' : 'txt-loss'}">${hg.afterRed.days ? fmtINR(hg.afterRed.avgDay, true) + '/d' : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>After Big Loss (≤-₹2.5k)</b><small>${hg.afterBigLoss.days}d · ${hg.afterBigLoss.greenPct}% green · ${hg.afterBigLoss.avgTrades} tr/d</small></div><b class="tabular ${hg.afterBigLoss.avgDay >= 0 ? 'txt-win' : 'txt-loss'}">${hg.afterBigLoss.days ? fmtINR(hg.afterBigLoss.avgDay, true) + '/d' : '—'}</b></div>
                </div>

                <div class="card">
                  <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-sun txt-amber"></i> 11:30 AM Session Split</h2></div>
                  <div class="row-item"><div class="ri-m"><b>AM Green → PM Result</b><small>${sr.amGreen.days}d · ${sr.amGreen.givebackDays} PM giveback(s)</small></div><b class="tabular ${sr.amGreen.pmAvg >= 0 ? 'txt-win' : 'txt-loss'}">${sr.amGreen.days ? fmtINR(sr.amGreen.pmAvg, true) + '/d' : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>AM Red → PM Result</b><small>${sr.amRed.days}d · ${sr.amRed.comebackDays} PM comeback(s)</small></div><b class="tabular ${sr.amRed.pmAvg >= 0 ? 'txt-win' : 'txt-loss'}">${sr.amRed.days ? fmtINR(sr.amRed.pmAvg, true) + '/d' : '—'}</b></div>
                  <div class="txt-dim" style="font-size:.7rem;margin-top:6px">Shows whether trading after 11:30 AM adds profit or hands morning gains back.</div>
                </div>

                <div class="card">
                  <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-bolt txt-sky"></i> Expiry Cycle Edge</h2></div>
                  <div class="row-item"><div class="ri-m"><b>Day Before Expiry</b><small>${wc.expEve.days}d · ${wc.expEve.greenPct}% green</small></div><b class="tabular ${wc.expEve.avgDay >= 0 ? 'txt-win' : 'txt-loss'}">${wc.expEve.days ? fmtINR(wc.expEve.avgDay, true) + '/d' : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>Expiry Day ⚡</b><small>${wc.expDay.days}d · ${wc.expDay.greenPct}% green</small></div><b class="tabular ${wc.expDay.avgDay >= 0 ? 'txt-win' : 'txt-loss'}">${wc.expDay.days ? fmtINR(wc.expDay.avgDay, true) + '/d' : '—'}</b></div>
                  <div class="row-item"><div class="ri-m"><b>Other Weekdays</b><small>${wc.other.days}d · ${wc.other.greenPct}% green</small></div><b class="tabular ${wc.other.avgDay >= 0 ? 'txt-win' : 'txt-loss'}">${wc.other.days ? fmtINR(wc.other.avgDay, true) + '/d' : '—'}</b></div>
                </div>
              </div>
            `;
      })()}

        `;
    })()}

      <div class="sec-h" style="margin-top:4px"><h2>Top 3 Levers to Hit Your Target</h2></div>
      <div class="lever-grid">${levers.slice(0, 3).map(l => `<div class="lever-card ${l.cls}"><b>${esc(l.title)}</b><p>${esc(l.desc)}</p><div class="lever-gain ${l.cls === 'loss' ? 'txt-loss' : 'txt-win'}">${esc(l.gain)}</div></div>`).join('')}</div>

      <div class="grid-2" style="margin-bottom:16px">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Planned vs Impulsive Trades</h2></div>
          <div class="vs-cards">
            <div class="vs-card winner"><span class="tag win">Planned</span><div class="hero-pnl tabular txt-win" style="font-size:1.45rem;margin-top:8px">${fmtINR(planned.net, true)}</div><small class="txt-dim">${planned.n} trades · ${Math.round(planned.wr)}% WR · Avg ${fmtINR(planned.n ? planned.net / planned.n : 0, true)}</small></div>
            <div class="vs-card" style="border-color:rgba(var(--loss-rgb),.4);background:var(--t-loss)"><span class="tag loss">Impulsive / FOMO</span><div class="hero-pnl tabular txt-loss" style="font-size:1.45rem;margin-top:8px">${fmtINR(impulsive.net, true)}</div><small class="txt-dim">${impulsive.n} trades · ${Math.round(impulsive.wr)}% WR · Avg ${fmtINR(impulsive.n ? impulsive.net / impulsive.n : 0, true)}</small></div>
          </div>
          <div style="margin-top:12px">
            ${decs.map(d => `<div class="row-item"><div class="ri-m"><b>${esc(d.name)}</b><small>${d.n} trades · ${Math.round(d.wr)}% WR</small></div><b class="tabular ${d.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(d.net, true)}</b></div>`).join('')}
          </div>
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Past Mistakes Ranked by ₹ Cost</h2></div>
          ${mistakes.length ? mistakes.map(m => `<div class="ins-item" style="margin-bottom:8px;border-color:rgba(var(--loss-rgb),.28)"><span class="ico sm loss"><i class="fas fa-triangle-exclamation"></i></span><div style="flex:1"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(m.name)}</b><b class="tabular ${m.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(m.net, true)}</b></div><span>${m.n} trade(s) · ${Math.round(m.wr)}% WR — <b>Fix:</b> ${esc(m.fix)}</span></div></div>`).join('') : '<div class="empty" style="padding:22px"><i class="fas fa-tags"></i><h3>No mistakes tagged yet</h3><p>Open any imported sheet via <b>Import Excel → Edit Sheet</b> or click a trade in Tradebook to tag Decision &amp; Mistake.</p></div>'}
        </div>
      </div>
    `;
  }

  /* ===================== MODALS ===================== */
  function openModal(html) { document.getElementById('mainModalInner').innerHTML = html; document.getElementById('mainModal').classList.add('show'); }
  function closeModal() { document.getElementById('mainModal').classList.remove('show'); document.getElementById('mainModalInner').classList.remove('wide'); ui.pendingShot = null; }

  function openTradeModal(editId, presetDate) {
    const t = editId ? state.trades.find(x => x.id === editId) : null;
    ui.pendingShot = null;
    openModal(`
      <div class="modal-head"><h2><i class="fas fa-bolt txt-win"></i> ${t ? 'Edit Trade' : 'Log Trade'}</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      ${(function(){var pd=t?t.date:(presetDate||localDay()),pp=state.prePlans&&state.prePlans[pd];if(!pp||(!pp.direction&&!pp.bias&&!pp.levels&&!pp.focus))return '';var pv=t?validateTradeAgainstPlan(t,pp):null,m=getPmMeta(inferPlanDirection(pp));return `<div class="pm-strip ${pv&&pv.status==='against'?'bad':''}"><i class="fas fa-compass"></i><span><b>Morning Plan (${fmtDate(pd)}):</b> ${m?esc(m.short)+' · ':''}${esc(pp.bias||pp.levels||pp.focus||'')}${pv&&pv.status==='against'?` — <b>${esc(pv.reason)}</b>`:pv&&pv.status==='aligned'?` — <b>Aligned ✓</b>`:''}</span></div>`;})()}
      <div class="frow-3">
        <div class="fg"><label>Date</label><input id="tm_date" type="date" value="${t ? t.date : (presetDate || localDay())}"></div>
        <div class="fg"><label>Entry Time</label><input id="tm_time" type="time" value="${t ? (t.time || '09:30') : '09:30'}"></div>
        <div class="fg"><label>Exit Time</label><input id="tm_exitTime" type="time" value="${t ? (t.exitTime || '') : ''}"></div>
      </div>
      <div class="frow-3">
        <div class="fg"><label>Symbol *</label><input id="tm_sym" placeholder="NIFTY 24800 PE" value="${esc(t ? t.symbol : '')}"></div>
        <div class="fg"><label>Side</label><select id="tm_side"><option value="BUY" ${!t || t.side !== 'SELL' ? 'selected' : ''}>BUY (Long)</option><option value="SELL" ${t && t.side === 'SELL' ? 'selected' : ''}>SELL (Short)</option></select></div>
        <div class="fg"><label>Type</label><select id="tm_opt">${['CE', 'PE', 'FUT', 'EQ'].map(o => `<option ${t && t.optType === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
      </div>
      <div class="frow-3">
        <div class="fg"><label>Qty</label><input id="tm_qty" type="number" value="${t ? t.qty : (state.settings.defaultLotSize || 75)}"></div>
        <div class="fg"><label>Entry Price</label><input id="tm_entry" type="number" step="0.05" value="${t ? t.entry : ''}"></div>
        <div class="fg"><label>Exit Price</label><input id="tm_exit" type="number" step="0.05" value="${t ? t.exit : ''}"></div>
      </div>
      <div class="frow">
        <div class="fg"><label>Net P&amp;L (₹, optional override)</label><input id="tm_pnl" type="number" step="0.01" value="${t ? t.pnl : ''}" placeholder="Auto from Side/Entry/Exit"></div>
        <div class="fg"><label>Charges / STT (₹)</label><input id="tm_chg" type="number" step="0.01" value="${t ? (t.charges || 0) : 75}"></div>
      </div>
      <div class="frow-3">
        <div class="fg"><label>Setup <span class="hint">Strategy name</span></label><input id="tm_setup" value="${esc(t ? t.setup || '' : '')}" placeholder="ORB, VWAP…"></div>
        <div class="fg"><label>Setup Grade <span class="hint">How clean the chart was</span></label><select id="tm_grade">${['A+', 'B', 'C', 'Impulse'].map(g => `<option ${t && t.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
        <div class="fg"><label>Mood <span class="hint">Your emotion at entry</span></label><select id="tm_mood">${['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'].map(m => `<option ${t && t.mood === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      </div>
      <div class="fg"><label>Trade Decision <span class="hint">How you pulled the trigger (planned vs impulsive)</span></label>
        <input id="tm_decision" type="hidden" value="${esc(t ? (t.decision || '') : '')}">
        <div class="dec-pills" id="tm_dec_pills">
          ${DECISIONS.map(d => {
      const bad = d !== 'Planned';
      return `<button type="button" class="dec-pill ${bad ? 'bad' : ''} ${t && t.decision === d ? 'on' : ''}" onclick="TK.pickDecision('${d}',this)">${d}</button>`;
    }).join('')}
        </div>
      </div>
      <div class="frow">
        <div class="fg"><label>Mistake Tag <span class="hint">Execution error (used in Mistake Coach)</span></label><select id="tm_mistake">${MISTAKES.map(m => `<option ${t && t.mistake === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="fg"><label>Entry Reason / Logic <span class="hint">Why did you take this trade?</span></label><input id="tm_reason" value="${esc(t ? t.reason || '' : '')}" placeholder="e.g. VWAP rejection + volume spike"></div>
      </div>
      <div class="fg"><label><i class="fas fa-shield-halved txt-loss"></i> Rules Broken on This Trade <span class="hint">Auto-updates your daily rule checklist, streak &amp; XP penalty</span></label>
        <div class="rule-break-grid">
          ${state.rules.length ? state.rules.map(r => {
      const chk = t && Array.isArray(t.rulesBroken) && t.rulesBroken.includes(r.id);
      return `<label class="rb-opt ${chk ? 'on' : ''}"><input type="checkbox" class="tm_rb" value="${esc(r.id)}" ${chk ? 'checked' : ''} onchange="this.parentNode.classList.toggle('on',this.checked)"><span>${esc(r.title)}</span><small>-${r.penalty} XP</small></label>`;
    }).join('') : '<span class="txt-dim" style="font-size:.74rem">No rules created yet — add some in Rules &amp; Streaks.</span>'}
        </div>
      </div>
      <div class="fg"><label>Post-Trade Lesson / Notes</label><textarea id="tm_notes" placeholder="What happened after entry? What would you do better next time?">${esc(t ? t.notes || '' : '')}</textarea></div>
      <div class="fg"><label>Chart Screenshot (Drive-synced when connected)</label><input id="tm_shot" type="file" accept="image/*" onchange="TK.pickShot(this.files[0])">${t && t.shotData ? `<img class="shot-thumb" src="${t.shotData}" onclick="TK.viewShot('${t.id}')" alt="Chart">` : (t && t.shotDriveId ? `<button type="button" class="btn sm" style="margin-top:6px" onclick="TK.viewShot('${t.id}')"><i class="fab fa-google-drive"></i> View Chart from Drive</button>` : '')}<div id="tm_shot_prev"></div></div>
      <div class="modal-foot" style="justify-content:${t ? 'space-between' : 'flex-end'}">
        ${t ? `<button type="button" class="btn loss-btn" onclick="TK.deleteTrade('${t.id}')"><i class="fas fa-trash"></i> Delete</button>` : ''}
        <div style="display:flex;gap:8px"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveTrade('${t ? t.id : ''}')"><i class="fas fa-check"></i> Save Trade</button></div>
      </div>`);
  }

  function pickShot(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas'), maxW = 1100;
        const sc = img.width > maxW ? maxW / img.width : 1;
        cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const dataUrl = cv.toDataURL('image/jpeg', 0.78);
        ui.pendingShot = { dataUrl, name: file.name || 'chart.jpg', mimeType: 'image/jpeg', base64: dataUrl.split(',')[1] };
        const p = document.getElementById('tm_shot_prev');
        if (p) p.innerHTML = `<img class="shot-thumb" src="${dataUrl}" alt="Preview">`;
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function saveTrade(editId) {
    const sym = document.getElementById('tm_sym').value.trim();
    if (!sym) { toast('Enter a symbol name', 'loss'); return; }
    const side = document.getElementById('tm_side').value;
    const qty = Number(document.getElementById('tm_qty').value) || 1;
    const entry = Number(document.getElementById('tm_entry').value) || 0;
    const exit = Number(document.getElementById('tm_exit').value) || 0;
    const charges = Math.abs(Number(document.getElementById('tm_chg').value) || 0);
    const calc = calcTradePnl(side, qty, entry, exit, charges);
    const rawPnl = document.getElementById('tm_pnl').value;
    const pnl = rawPnl !== '' ? round2(Number(rawPnl)) : calc.net;
    const time = document.getElementById('tm_time').value || '09:30';
    const exitTime = document.getElementById('tm_exitTime').value || '';
    const existing = editId ? state.trades.find(x => x.id === editId) : null;
    const data = Object.assign({}, existing || {}, {
      id: editId || ('t_' + Date.now()), date: document.getElementById('tm_date').value || localDay(),
      time, exitTime, holdMins: calcHoldMins(time, exitTime), symbol: sym,
      optType: detectOptType(sym, document.getElementById('tm_opt').value), expiryDate: parseExpiryFromSymbol(sym, document.getElementById('tm_date').value || localDay()) || undefined, side, qty, entry, exit, charges,
      grossPnl: rawPnl !== '' ? round2(pnl + charges) : calc.gross, pnl,
      setup: document.getElementById('tm_setup').value.trim() || 'Discretionary',
      grade: document.getElementById('tm_grade').value, mood: document.getElementById('tm_mood').value,
      decision: document.getElementById('tm_decision')?.value || '',
      mistake: document.getElementById('tm_mistake')?.value || 'None',
      reason: (document.getElementById('tm_reason')?.value || '').trim(),
      rulesBroken: Array.from(document.querySelectorAll('.tm_rb:checked')).map(c => c.value),
      notes: document.getElementById('tm_notes').value.trim()
    });
    // Auto-sync broken rules directly into that day's ruleLogs (updates streaks & XP penalty!)
    const prevBroken = (existing && Array.isArray(existing.rulesBroken)) ? existing.rulesBroken : [];
    const targetDate = data.date;
    if (!state.ruleLogs[targetDate]) state.ruleLogs[targetDate] = {};
    data.rulesBroken.forEach(rid => { state.ruleLogs[targetDate][rid] = false; });
    prevBroken.forEach(rid => {
      if (!data.rulesBroken.includes(rid)) {
        const stillBroken = state.trades.some(x => x.id !== data.id && x.date === targetDate && Array.isArray(x.rulesBroken) && x.rulesBroken.includes(rid));
        if (!stillBroken && state.ruleLogs[targetDate][rid] === false) delete state.ruleLogs[targetDate][rid];
      }
    });
    const shot = ui.pendingShot;
    if (shot) {
      data.shotData = shot.dataUrl;
      if (isCloudConfigured() && TK_API.token && navigator.onLine !== false) {
        TK_API.uploadFile({ name: shot.name, mimeType: shot.mimeType, base64: shot.base64, category: 'Screenshots', uploadedAt: data.date })
            .then(res => { if (res && res.success && res.fileId) { data.shotDriveId = res.fileId; saveState(); toast('Screenshot uploaded to Drive!', 'win'); } }).catch(() => {});
      }
    }
    if (editId) state.trades = state.trades.map(x => x.id === editId ? data : x);
    else {
      state.trades.push(data); state.isDemo = false;
      if (pnl > 0) { fireConfetti(); toast(`Green trade ${fmtINR(pnl, true)}! +25 XP`, 'win'); }
      else if (pnl < 0) { shakeShell(); toast(`Logged ${fmtINR(pnl)} — review notes & stay calm`, 'loss'); }
      else toast('Trade logged · +15 XP', 'xp');
    }
    saveState(); closeModal(); closeDayDrawer(); nav(ui.view);
  }

  function openPreMarketModal(isoArg) {
    const iso = (isoArg && /^\d{4}-\d{2}-\d{2}$/.test(isoArg)) ? isoArg : localDay();
    const p = (state.prePlans && state.prePlans[iso]) || {};
    const curDir = p.direction || inferPlanDirection(p) || '';
    const hasPlan = !!(p.direction || p.bias || p.levels || p.focus);
    openModal(`<div class="modal-head"><div><h2><i class="fas fa-compass txt-amber"></i> Pre-Market Game Plan</h2><div class="txt-dim" style="font-size:.75rem">${fmtDate(iso)}${iso === localDay() ? ' (Today)' : ''} · Used to validate trades taken on this day</div></div><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="fg"><label>Morning Direction Bias <span class="hint">Used to flag trades that go against your view</span></label>
        <input id="pm_dir" type="hidden" value="${esc(curDir)}">
        <div class="pm-dir-grid" id="pm_dir_grid">
          ${PM_DIRS.map(d => `<button type="button" class="pm-dir-btn ${curDir === d.id ? 'on ' + d.cls : ''}" data-dir="${d.id}" onclick="TK.pickPmDir('${d.id}',this)"><i class="fas ${d.ico}"></i><span>${esc(d.short)}</span><small>${d.id === 'BULLISH' ? 'CE Buy / PE Sell' : d.id === 'BEARISH' ? 'PE Buy / CE Sell' : d.id === 'RANGE' ? 'Both sides OK' : 'Sit out day'}</small></button>`).join('')}
        </div>
      </div>
      <div class="fg"><label>Bias Condition / Thesis</label><input id="pm_bias" value="${esc(p.bias || '')}" placeholder="e.g. Bearish below 24850 · wait for rejection"></div>
      <div class="frow">
        <div class="fg"><label>Key Support / Resistance Levels</label><input id="pm_lvl" value="${esc(p.levels || '')}" placeholder="S: 24650 · R: 24920"></div>
        <div class="fg"><label>A+ Focus Setup</label><input id="pm_focus" value="${esc(p.focus || '')}" placeholder="e.g. VWAP Pullback"></div>
      </div>
      <div class="frow">
        <div class="fg"><label>Max Trades Allowed (optional)</label><input id="pm_mt" type="number" min="0" value="${p.maxTrades != null ? p.maxTrades : ''}" placeholder="Default: ${state.settings.maxTradesPerDay}"></div>
        <div class="fg"><label>Max Loss Limit ₹ (optional)</label><input id="pm_ml" type="number" min="0" value="${p.maxLoss != null ? p.maxLoss : ''}" placeholder="Default: ${state.settings.dailyMaxLoss}"></div>
      </div>
      <div class="modal-foot" style="justify-content:${hasPlan ? 'space-between' : 'flex-end'}">
        ${hasPlan ? `<button type="button" class="btn loss-btn" onclick="TK.deletePrePlan('${iso}')"><i class="fas fa-trash"></i> Delete Plan</button>` : ''}
        <div style="display:flex;gap:8px"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.savePrePlan('${iso}')"><i class="fas fa-check"></i> Save Plan</button></div>
      </div>`);
  }
  function openPrePlanHistory() {
    const dates = Object.keys(state.prePlans || {}).filter(d => {
      const p = state.prePlans[d]; return p && (p.direction || p.bias || p.levels || p.focus);
    }).sort((a, b) => b.localeCompare(a));
    openModal(`<div class="modal-head"><h2><i class="fas fa-clock-rotate-left txt-amber"></i> Pre-Market Game Plan History</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="hol-list" style="max-height:58vh">
        ${dates.length ? dates.map(d => {
      const dp = getDayPlanStatus(d), m = dp ? getPmMeta(dp.dir) : null;
      return `<div class="hol-row" style="cursor:pointer;align-items:flex-start" onclick="TK.openPreMarketModal('${d}')">
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b class="tabular">${fmtDate(d)}</b>${m ? `<span class="tag ${m.cls}">${esc(m.short)}</span>` : ''}${dp.against > 0 ? `<span class="tag loss">${dp.against} vs plan</span>` : dp.aligned > 0 ? `<span class="tag win">${dp.aligned}/${dp.total} aligned</span>` : '<span class="tag">No trades</span>'}</div>
              <div class="txt-dim" style="font-size:.73rem;margin-top:3px">${esc(dp.plan.bias || '—')}${dp.plan.levels ? ' · ' + esc(dp.plan.levels) : ''}${dp.plan.focus ? ' · Setup: ' + esc(dp.plan.focus) : ''}</div>
            </div>
            <div style="text-align:right;flex-shrink:0"><b class="tabular ${dp.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${dp.total ? fmtINR(dp.pnl, true) : '—'}</b><div class="txt-dim" style="font-size:.66rem">${dp.total} trade${dp.total === 1 ? '' : 's'}</div></div>
          </div>`;
    }).join('') : `<div class="empty" style="padding:20px"><i class="fas fa-compass"></i><h3>No saved plans yet</h3><p>Add your first morning plan to track plan-vs-execution discipline.</p></div>`}
      </div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.openPreMarketModal()">+ Add Today’s Plan</button><button type="button" class="btn prim" onclick="TK.closeModal()">Done</button></div>`);
  }
  function openSettingsModal() {
    const s = state.settings;
    const days = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri']];
    openModal(`<div class="modal-head"><h2><i class="fas fa-sliders txt-amber"></i> Risk &amp; Trading Settings</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="frow-3">
        <div class="fg"><label>Daily Max Loss (₹)</label><input id="st_ml" type="number" value="${s.dailyMaxLoss}"></div>
        <div class="fg"><label>Max Trades / Day</label><input id="st_mt" type="number" value="${s.maxTradesPerDay}"></div>
        <div class="fg"><label>Default Lot Size</label><input id="st_lot" type="number" value="${s.defaultLotSize}"></div>
      </div>
      <div class="fg"><label>Fallback Expiry Weekday (NIFTY default: Tue — auto-reads from symbol names first!)</label><div class="chips">${days.map(d => `<label class="toggle-row" style="margin:0;padding:6px 10px"><input type="checkbox" class="st_exp" value="${d[0]}" ${(s.expiryDays || [2]).includes(d[0]) ? 'checked' : ''}><span>${d[1]}</span></label>`).join('')}</div></div>
      <div class="fg" style="border-top:1px solid var(--line);padding-top:12px;margin-top:4px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><b style="font-size:.82rem"><i class="fas fa-calendar-xmark txt-amber"></i> NSE Trading Holidays</b><div class="txt-dim" style="font-size:.71rem">${holidaysForYear(new Date().getFullYear()).length} weekday holidays loaded for ${new Date().getFullYear()} (${esc(state.holidaysMeta?.source || 'manual')})</div></div><button type="button" class="btn sm" onclick="TK.openHolidaysModal()">Manage / Sync NSE</button></div></div>
      <div class="fg" style="border-top:1px solid var(--line);padding-top:12px;margin-top:4px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><b style="font-size:.82rem"><i class="fas fa-plug-circle-bolt ${ui.kotak.connected ? 'txt-win' : 'txt-amber'}"></i> Kotak Neo Auto-Sync (Read-Only)</b><div class="txt-dim" style="font-size:.71rem">${ui.kotak.connected ? 'Connected · 1-tap TOTP session active' : 'Pull trades directly via Kotak Neo API v2 — no static IP needed'}</div></div><button type="button" class="btn sm" onclick="TK.openKotakModal()">Configure / Sync</button></div></div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveSettings()">Save Settings</button></div>`);
  }
  function openHolidaysModal(yearArg) {
    const yr = Number(yearArg) || ui.holYear || new Date().getFullYear();
    ui.holYear = yr;
    const list = holidaysForYear(yr);
    const td = yearTradingDays(yr, 15);
    const meta = state.holidaysMeta || {};
    const srcLbl = meta.source === 'nse-live' ? `NSE Live (${meta.segment || 'FO'})` : meta.source === 'builtin-nse' ? 'Built-in NSE F&O (2025–2027)' : 'Custom / Manual';
    const fetchedTxt = meta.fetchedAt ? `Updated ${new Date(meta.fetchedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}` : 'Not fetched live yet';
    const curY = new Date().getFullYear();
    const yrTabs = Array.from(new Set([curY - 1, curY, curY + 1, yr, ...Object.keys(state.holidays || {}).map(d => Number(d.slice(0, 4))).filter(Boolean)])).sort((a, b) => a - b);
    openModal(`<div class="modal-head"><h2><i class="fas fa-calendar-xmark txt-amber"></i> NSE Trading Holidays</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="card" style="padding:12px;margin-bottom:12px;background:var(--chip)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div><b style="font-size:.82rem">${esc(srcLbl)}</b><div class="txt-dim" style="font-size:.7rem">${esc(fetchedTxt)} · <b>${td.total}</b> trading days in ${yr} (${td.exact ? `${td.holidays} holidays excl.` : `no exact list yet`})</div></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn sm prim" onclick="TK.fetchNseHolidays(false,true)" ${ui.holFetching ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${ui.holFetching ? 'fa-spin' : ''}"></i> ${ui.holFetching ? 'Fetching…' : 'Fetch Live from NSE'}</button>
            <button type="button" class="btn sm" onclick="TK.loadBuiltinHolidays()"><i class="fas fa-download"></i> Built-in 2025–27</button>
          </div>
        </div>
        ${!isCloudConfigured() ? `<div class="txt-dim" style="font-size:.69rem;margin-top:8px"><i class="fas fa-circle-info txt-amber"></i> Live fetch from nseindia.com runs through your Apps Script URL (bypasses browser CORS). Using built-in official NSE F&O list (2025–2027) for now.</div>` : ''}
      </div>
      <div class="chips" style="margin-bottom:10px">${yrTabs.map(y => `<button type="button" class="chip ${y === yr ? 'active' : ''}" onclick="TK.openHolidaysModal(${y})">${y} (${holidaysForYear(y).length})</button>`).join('')}</div>
      <div class="frow" style="margin-bottom:10px;align-items:end">
        <div class="fg" style="margin:0"><label>Add Custom Holiday Date</label><input id="hol_date" type="date" value="${yr}-01-26"></div>
        <div class="fg" style="margin:0"><label>Occasion / Name</label><div style="display:flex;gap:6px"><input id="hol_name" placeholder="e.g. Special Closure" style="flex:1"><button type="button" class="btn sm prim" onclick="TK.addHoliday()"><i class="fas fa-plus"></i> Add</button></div></div>
      </div>
      <div class="hol-list">
        ${list.length ? list.map(h => {
      const dow = new Date(h.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short' });
      const past = h.date < localDay();
      return `<div class="hol-row ${past ? 'past' : ''}"><div><b class="tabular">${fmtDate(h.date)}</b> <span class="tag" style="margin-left:4px">${dow}</span><div class="txt-dim" style="font-size:.73rem">${esc(h.name)}</div></div><button type="button" class="icon-btn" style="width:28px;height:28px;font-size:.7rem" title="Remove holiday" onclick="TK.removeHoliday('${h.date}')"><i class="fas fa-trash"></i></button></div>`;
    }).join('') : `<div class="empty" style="padding:18px"><i class="fas fa-calendar-check"></i><h3>No holidays listed for ${yr}</h3><p>Click <b>Fetch Live from NSE</b> or add dates manually.</p></div>`}
      </div>
      <div class="modal-foot"><button type="button" class="btn prim" onclick="TK.closeModal()">Done</button></div>`);
  }

  async function fetchNseHolidays(silent, reopenModal) {
    if (!isCloudConfigured()) {
      if (!silent) toast('Connect Apps Script URL in Cloud Sync to fetch live from NSE (using built-in 2025–2027 list)', 'xp');
      return false;
    }
    if (ui.holFetching) return false;
    ui.holFetching = true;
    if (reopenModal) openHolidaysModal(ui.holYear);
    else if (ui.view === 'targets') renderTargets(document.getElementById('viewRoot'));
    try { localStorage.setItem(HOL_AUTO_KEY, String(Date.now())); } catch (e) {}
    try {
      const res = await TK_API.fetchNseHolidays(!silent);
      if (!res || !res.success || !Array.isArray(res.holidays)) {
        const msg = (res && res.error) || 'Deploy updated app-script.gs (v3) for live NSE holiday fetching.';
        if (!silent) toast(msg, 'loss');
        return false;
      }
      const next = Object.assign({}, state.holidays || {});
      let added = 0, totalWk = 0;
      res.holidays.forEach(h => {
        if (!h || !h.date || !isWeekday(h.date)) return;
        totalWk++;
        if (!Object.prototype.hasOwnProperty.call(next, h.date)) added++;
        next[h.date] = h.name || 'Market Holiday';
      });
      state.holidays = next;
      state.holidaysMeta = { source: 'nse-live', segment: res.segment || 'FO', fetchedAt: res.fetchedAt || new Date().toISOString() };
      const curY = new Date().getFullYear();
      const curYrHol = holidaysForYear(curY).length;
      if (curYrHol > 0) ui.sim.holidays = curYrHol;
      saveState();
      if (!silent) toast(`Synced ${totalWk} NSE ${res.segment || 'FO'} weekday holidays (${added} new)!`, 'win');
      if (ui.view === 'home' || ui.view === 'calendar' || ui.view === 'targets' || ui.view === 'coach') nav(ui.view);
      return true;
    } catch (err) {
      if (!silent) toast('Live NSE fetch failed — check Apps Script v3 deployment. Using current list.', 'loss');
      return false;
    } finally {
      ui.holFetching = false;
      if (reopenModal) openHolidaysModal(ui.holYear);
      else if (ui.view === 'targets') renderTargets(document.getElementById('viewRoot'));
    }
  }

  /* ===================== KOTAK NEO TRADE API v2 (OPTION A: 1-TAP TOTP) ===================== */
  function estimateFnOCharges(side, qty, price) {
    if (!state.settings || state.settings.kotakEstCharges === false) return 0;
    const turnover = Math.max(0, (Number(qty) || 0) * (Number(price) || 0));
    if (!turnover) return 0;
    const brokerage = 20; // Flat ₹20 per executed order leg (Kotak Neo default estimate)
    const stt = side === 'SELL' ? turnover * 0.001 : 0; // 0.1% STT on option sell value
    const exch = turnover * 0.0003503; // NSE options txn fee
    const sebi = turnover * 0.000001; // ₹10 / crore
    const stamp = side === 'BUY' ? turnover * 0.00003 : 0; // 0.003% stamp duty on buy
    const gst = (brokerage + exch + sebi) * 0.18;
    return round2(brokerage + stt + exch + sebi + stamp + gst);
  }

  function isMarketHoursIST() {
    const now = new Date();
    const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    const dow = ist.getDay();
    if (dow === 0 || dow === 6) return false;
    const iso = localDay(ist);
    if (isHoliday(iso)) return false;
    const mins = ist.getHours() * 60 + ist.getMinutes();
    return mins >= (9 * 60 + 15) && mins <= (15 * 60 + 35);
  }

  async function refreshKotakStatus(reopen) {
    if (!isCloudConfigured() || !TK_API.token) return false;
    try {
      const res = await TK_API.kotakStatus();
      if (res && res.success) {
        ui.kotak.configured = !!res.configured;
        ui.kotak.connected = !!res.connected;
        ui.kotak.maskedMobile = res.maskedMobile || '';
        ui.kotak.maskedUcc = res.maskedUcc || '';
        ui.kotak.loggedInAt = res.loggedInAt || null;
        if (reopen) renderKotakModal();
        else if (ui.view === 'home') nav('home');
        if (res.connected) refreshKotakPositions(true);
        refreshKotakArchivedDates(true);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function renderKotakModal(errMsg) {
    const cloudOk = isCloudConfigured() && !!TK_API.token;
    const k = ui.kotak;
    const totpHelp = `<div class="ins-item" style="margin-bottom:12px"><span class="ico sm sky"><i class="fas fa-key"></i></span><div><b>Where to generate your 6-digit TOTP (one-time setup)</b><span>1. Open <a href="https://www.kotaksecurities.com/platform/kotak-neo-trade-api/totp-registration" target="_blank" rel="noopener" style="color:var(--sky);text-decoration:underline">Kotak Neo TOTP Registration</a> (or Neo App → More → Trade API → TOTP Registration).<br>2. Verify mobile OTP → select UCC → scan the QR code in <b>Google Authenticator</b> or <b>Microsoft Authenticator</b>.<br>3. Every day, open that Authenticator app and enter the rolling 6-digit code below.</span></div></div>`;
    let bodyHtml = '';
    if (!cloudOk) {
      bodyHtml = `<div class="ins-item" style="margin-bottom:12px"><span class="ico sm amber"><i class="fas fa-cloud"></i></span><div><b>Connect Cloud Sync first</b><span>Kotak Neo calls run securely through your private Google Apps Script (<code>app-script.gs</code> v4) so your API token &amp; MPIN never sit in the browser and no static IP is needed for read-only tradebooks.</span></div></div><button type="button" class="btn prim" style="width:100%" onclick="TK.openSyncModal()"><i class="fas fa-cloud"></i> Open Cloud Sync</button>`;
    } else if (!k.configured || k.editSetup) {
      bodyHtml = `${totpHelp}
        <p class="txt-dim" style="font-size:.73rem;margin-bottom:10px">Stored privately in your own Apps Script <code>Script Properties</code>. TradeKeep uses <b>read-only</b> tradebook endpoints only — never places orders.</p>
        <div class="fg"><label>Kotak Neo Access Token <span class="hint">From Neo → Invest → Trade API → API Dashboard</span></label><input id="kn_token" type="password" placeholder="Paste API Dashboard access token" autocomplete="new-password" data-lpignore="true"></div>
        <div class="frow">
          <div class="fg"><label>Registered Mobile</label><input id="kn_mob" placeholder="+9198XXXXXXXX" value=""></div>
          <div class="fg"><label>UCC (Client Code)</label><input id="kn_ucc" placeholder="e.g. X1Y2Z"></div>
        </div>
        <div class="fg"><label>6-Digit Kotak Neo App MPIN <span class="hint">Your fixed login PIN — NOT the 30s Authenticator TOTP</span></label><div style="display:flex;gap:6px"><input id="kn_mpin" type="password" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="new-password" data-lpignore="true" style="flex:1"><button type="button" class="btn sm" onclick="var el=document.getElementById('kn_mpin');el.type=el.type==='password'?'text':'password';this.textContent=el.type==='password'?'Show':'Hide'">Show</button></div></div>
        <div class="modal-foot" style="justify-content:${k.configured ? 'space-between' : 'flex-end'}">
          ${k.configured ? '<button type="button" class="btn" onclick="TK.cancelKotakEdit()">Back</button>' : '<button type="button" class="btn" onclick="TK.closeModal()">Cancel</button>'}
          <button type="button" class="btn prim" onclick="TK.saveKotakConfig()"><i class="fas fa-shield-halved"></i> Save Securely</button>
        </div>`;
    } else if (!k.connected) {
      bodyHtml = `<div class="card" style="padding:12px;margin-bottom:12px;background:var(--chip)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div><b style="font-size:.82rem">Account Ready</b><div class="txt-dim" style="font-size:.71rem">UCC: <b>${esc(k.maskedUcc)}</b> · Mobile: <b>${esc(k.maskedMobile)}</b></div></div>
            <button type="button" class="btn sm" onclick="TK.editKotakSetup()"><i class="fas fa-pen"></i> Edit Creds</button>
          </div>
        </div>
        ${totpHelp}
        <div class="fg"><label>Enter 6-Digit TOTP from Google / Microsoft Authenticator</label><input id="kn_totp" type="text" inputmode="numeric" maxlength="6" placeholder="123456" style="font-size:1.25rem;letter-spacing:.28em;text-align:center;font-weight:800" onkeydown="if(event.key==='Enter')TK.connectKotak()"></div>
        <div class="modal-foot" style="justify-content:space-between">
          <button type="button" class="btn loss-btn sm" onclick="TK.clearKotakConfig()">Remove Creds</button>
          <button type="button" class="btn prim" onclick="TK.connectKotak()"><i class="fas fa-lock-open"></i> Connect Read-Only Session</button>
        </div>`;
    } else {
      bodyHtml = `<div class="card" style="background:var(--t-win);border-color:rgba(var(--win-rgb),.4);padding:13px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div><b class="txt-win"><i class="fas fa-circle-check"></i> Kotak Neo Connected (Read-Only)</b><div class="txt-dim" style="font-size:.71rem">UCC: ${esc(k.maskedUcc)}${k.loggedInAt ? ' · Session since ' + new Date(k.loggedInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}${k.positions && k.positions.length ? ' · ' + k.positions.length + ' open live' : ''}${k.lastSyncAt ? ' · Last sync ' + new Date(k.lastSyncAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}</div></div>
            <button type="button" class="btn sm loss-btn" onclick="TK.disconnectKotak()">Disconnect</button>
          </div>
        </div>
        ${k.lastMsg ? `<div class="txt-dim" style="font-size:.75rem;margin-bottom:10px">${esc(k.lastMsg)}</div>` : ''}
        <label class="toggle-row" style="margin-bottom:8px"><input type="checkbox" ${state.settings.kotakAutoPoll ? 'checked' : ''} onchange="TK.toggleKotakOption('kotakAutoPoll',this.checked)"><span><b>Auto-sync every 2 min during market hours</b> (09:15–15:35 IST, Mon–Fri) for live Chop Loop &amp; Max-Loss alerts</span></label>
        <label class="toggle-row" style="margin-bottom:12px"><input type="checkbox" ${state.settings.kotakEstCharges !== false ? 'checked' : ''} onchange="TK.toggleKotakOption('kotakEstCharges',this.checked)"><span><b>Auto-estimate F&amp;O charges</b> (₹20/leg + STT + NSE txn + GST — editable anytime)</span></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between">
          <button type="button" class="btn sm" onclick="TK.editKotakSetup()"><i class="fas fa-pen"></i> Edit Creds</button>
          <button type="button" class="btn prim" onclick="TK.syncKotakTrades(false)" ${k.syncing ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${k.syncing ? 'fa-spin' : ''}"></i> ${k.syncing ? 'Syncing…' : 'Sync Today’s Trades Now'}</button>
        </div>`;
    }
    const archBox = cloudOk ? `<div class="card" style="padding:12px;margin-top:12px;background:var(--chip)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
        <b style="font-size:.82rem"><i class="fas fa-calendar-check txt-amber"></i> Import Selected Day → Save to Sheet</b>
        <button type="button" class="btn sm" style="padding:3px 9px;font-size:.68rem" onclick="TK.closeModal();TK.nav('import')"><i class="fas fa-file-excel txt-emerald"></i> Older CSV/Excel</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="kn_arch_date" type="date" value="${esc(k.archDate || localDay())}" onchange="TK.setKotakArchDate(this.value)" style="flex:1;min-width:140px;padding:7px 10px;border-radius:9px;border:1px solid var(--line-s);background:var(--surface);color:var(--text);font-size:.8rem">
        <button type="button" class="btn prim sm" onclick="TK.importKotakByDate()" ${k.archLoading ? 'disabled' : ''}><i class="fas fa-cloud-arrow-down ${k.archLoading ? 'fa-spin' : ''}"></i> ${k.archLoading ? 'Importing…' : 'Import &amp; Save'}</button>
      </div>
      ${k.archDates && k.archDates.length ? `<div class="chips" style="margin-top:8px">${k.archDates.slice(0, 8).map(d => `<button type="button" class="chip ${(k.archDate || localDay()) === d.date ? 'active' : ''}" onclick="TK.pickKotakArchDate('${esc(d.date)}')">${esc(d.date)} (${d.count})</button>`).join('')}</div>` : `<div class="txt-dim" style="font-size:.68rem;margin-top:7px">Kotak’s API only serves today’s live fills — every sync saves a copy into your <b>KotakArchive</b> sheet tab (run <code>setupDailyKotakArchiveTrigger()</code> once for auto 15:40 IST saves).</div>`}
    </div>` : '';
    openModal(`<div class="modal-head"><h2><i class="fas fa-plug-circle-bolt txt-amber"></i> Kotak Neo Auto-Sync</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      ${errMsg ? `<div class="breaker" style="margin-bottom:12px;padding:10px 12px"><i class="fas fa-triangle-exclamation txt-loss"></i><div><b style="font-size:.8rem">Kotak Neo Error</b><span>${esc(errMsg)}</span></div></div>` : ''}
      ${bodyHtml}${archBox}`);
  }

  async function openKotakModal() {
    ui.kotak.editSetup = false;
    renderKotakModal();
    if (isCloudConfigured() && TK_API.token) await refreshKotakStatus(true);
  }

  async function refreshKotakPositions(silent) {
    if (!isCloudConfigured() || !TK_API.token || !ui.kotak.connected) return false;
    try {
      const res = await TK_API.kotakFetchPositions();
      if (!res || !res.success) {
        if (res && res.sessionExpired) { ui.kotak.connected = false; ui.kotak.positions = []; }
        if (!silent && res && res.error) toast(res.error, 'loss');
        return false;
      }
      ui.kotak.positions = (Array.isArray(res.positions) ? res.positions : []).map(p => {
        const opt = detectOptType(p.symbol, '');
        if ((opt === 'CE' || opt === 'PE') && p.ltp != null && p.avgEntry > 0 && p.avgEntry < 1500 && p.ltp > 5000) {
          return Object.assign({}, p, { ltp: null, unrealized: null });
        }
        return p;
      });
      ui.kotak.posAt = res.fetchedAt || new Date().toISOString();
      if (ui.view === 'home') nav('home');
      return true;
    } catch (e) {
      if (!silent) toast('Live positions check failed (deploy app-script.gs v5).', 'loss');
      return false;
    }
  }

  function renderLivePositionsCard(today, todayPnl) {
    const pos = ui.kotak.positions || [];
    if (!ui.kotak.connected && !pos.length) return '';
    const lot = Math.max(1, Number((state.settings && state.settings.defaultLotSize) || 75));
    const sa = detectLossSizeAsymmetry(state.trades);
    const maxLoss = Math.abs((state.settings && state.settings.dailyMaxLoss) || 3000);
    const totalUnr = pos.some(p => p.unrealized != null)
        ? round2(pos.reduce((s, p) => s + (p.unrealized != null ? p.unrealized : 0), 0))
        : null;
    const plan = state.prePlans && state.prePlans[today];
    return `<div class="live-pos-card">
      <div class="pm-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="live-dot"></span>
          <b style="font-size:.88rem">Live Open Positions</b>
          <span class="tag ${pos.length ? 'amber' : 'win'}">${pos.length} open</span>
          ${totalUnr != null ? `<span class="tag ${totalUnr >= 0 ? 'win' : 'loss'}">Open MTM: ${fmtINR(totalUnr, true)}</span>` : ''}
          ${ui.kotak.posAt ? `<span class="txt-dim" style="font-size:.68rem">Updated ${new Date(ui.kotak.posAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>` : ''}
        </div>
        <button type="button" class="btn sm" onclick="TK.refreshLiveNow()" ${ui.kotak.syncing ? 'disabled' : ''}><i class="fas fa-arrows-rotate ${ui.kotak.syncing ? 'fa-spin' : ''}"></i> Refresh Live</button>
      </div>
      ${pos.length ? pos.map(p => {
      const opt = detectOptType(p.symbol, '');
      const posLot = (p.lotSize && p.lotSize > 0) ? p.lotSize : lot;
      const lots = round2(p.qty / posLot);
      const pv = plan ? validateTradeAgainstPlan({ date: today, optType: opt, side: p.side, setup: 'Live' }, plan) : null;
      const heavy = sa.avgQtyWin > 0 && p.qty >= sa.avgQtyWin * 1.35;
      const breach = p.unrealized != null && (todayPnl + p.unrealized) <= -maxLoss;
      return `<div class="lp-row ${breach ? 'bad' : ''}">
          <div style="min-width:0;flex:1">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="tag ${p.side === 'SELL' ? 'loss' : 'win'}" style="font-size:.58rem">${p.side === 'SELL' ? 'SHORT' : 'LONG'}</span>
              <b>${esc(p.symbol)}</b>
              ${p.product ? `<span class="tag" style="font-size:.56rem">${esc(p.product)}</span>` : ''}
              ${pv && pv.status === 'against' ? `<span class="tag loss" style="font-size:.58rem" title="${esc(pv.reason)}">Vs Plan ✗</span>` : ''}
              ${heavy ? `<span class="tag amber" style="font-size:.58rem" title="Open size is ≥1.35× your typical winning trade size">Heavy ${lots} lots</span>` : ''}
              ${breach ? `<span class="tag loss" style="font-size:.58rem">Max-Loss Breach!</span>` : ''}
            </div>
            <div class="txt-dim" style="font-size:.72rem;margin-top:2px">Qty: <b>${p.qty}</b> (${lots} lot${lots === 1 ? '' : 's'}) · Avg Entry: <b>₹${p.avgEntry}</b>${p.ltp != null ? ` · LTP: <b>₹${p.ltp}</b>` : ' · LTP n/a (check Neo)'}</div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            ${p.unrealized != null ? `<b class="tabular ${p.unrealized >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.02rem">${fmtINR(p.unrealized, true)}</b><div class="txt-dim" style="font-size:.64rem">Unrealized</div>` : `<span class="tag amber">OPEN</span>`}
          </div>
        </div>`;
    }).join('') : `<div class="txt-dim" style="font-size:.75rem">Flat — no open positions right now in Kotak Neo. Closed trades appear automatically after sync.</div>`}
    </div>`;
  }

  async function refreshKotakArchivedDates(silent) {
    if (!isCloudConfigured() || !TK_API.token) return;
    try {
      const res = await TK_API.kotakArchivedDates();
      if (res && res.success && Array.isArray(res.dates)) {
        ui.kotak.archDates = res.dates;
        if (!silent && document.getElementById('kn_arch_date')) renderKotakModal();
      }
    } catch (e) {}
  }

  function ingestKotakFills(fills, srcLabel) {
    const legs = fills.map(f => ({
      date: f.date, time: f.time || '09:30', symbol: f.symbol,
      optType: detectOptType(f.symbol, ''), side: f.side, qty: Number(f.qty) || 0,
      price: Number(f.price) || 0, charges: estimateFnOCharges(f.side, f.qty, f.price)
    })).filter(l => l.symbol && l.qty > 0);
    const paired = pairOrdersFIFO(legs, srcLabel || 'Kotak Neo Live');
    const existingKeys = new Set(state.trades.map(t => t.kotakKey || `${t.date}|${t.time}|${t.symbol}|${t.qty}|${t.entry}|${t.exit}`));
    let added = 0;
    paired.forEach(p => {
      const key = `kn|${p.date}|${p.time}|${p.exitTime || ''}|${p.symbol}|${p.side}|${p.qty}|${p.entry}|${p.exit}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);
      p.id = 'kn_' + Date.now() + '_' + added;
      p.kotakKey = key;
      p.expiryDate = parseExpiryFromSymbol(p.symbol, p.date) || undefined;
      p.setup = p.decision === 'Averaged Down' ? 'Kotak Neo (Avg)' : (srcLabel || 'Kotak Neo Live');
      state.trades.push(p);
      added++;
    });
    return { pairedCount: paired.length, added };
  }

  async function importKotakByDate(dateArg) {
    const dt = String(dateArg || (document.getElementById('kn_arch_date') && document.getElementById('kn_arch_date').value) || ui.kotak.archDate || localDay()).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) { toast('Pick a valid date first.', 'loss'); return false; }
    ui.kotak.archDate = dt;
    ui.kotak.archLoading = true;
    renderKotakModal();
    try {
      const res = await TK_API.kotakFetchDateTrades(dt);
      if (!res || !res.success) {
        const msg = (res && res.error) || 'Could not import selected date (deploy app-script.gs v23).';
        renderKotakModal(msg); toast(msg, 'loss');
        return false;
      }
      const fills = Array.isArray(res.fills) ? res.fills : [];
      if (!fills.length) {
        toast(`0 fills found for ${dt}.`, 'xp');
        return true;
      }
      const { pairedCount, added } = ingestKotakFills(fills, res.source === 'archive' ? 'Kotak Archive' : 'Kotak Neo Live');
      if (added > 0) {
        state.isDemo = false;
        saveState();
        await pushToCloud(true);
        nav(ui.view);
        toast(`Imported ${added} trade(s) from ${dt} (${res.source}) & saved to Sheet!`, 'win');
      } else {
        toast(`All ${pairedCount} trade(s) from ${dt} are already saved.`, 'xp');
      }
      refreshKotakArchivedDates(true);
      return true;
    } catch (e) {
      renderKotakModal(e.message || 'Archive import error');
      return false;
    } finally {
      ui.kotak.archLoading = false;
      if (document.getElementById('kn_arch_date')) renderKotakModal();
    }
  }

  async function syncKotakTrades(silent) {
    if (!isCloudConfigured() || !TK_API.token) return false;
    if (ui.kotak.syncing) return false;
    ui.kotak.syncing = true;
    if (!silent) renderKotakModal();
    try {
      refreshKotakPositions(true);
      const res = await TK_API.kotakFetchTrades();
      if (!res || !res.success) {
        if (res && res.sessionExpired) {
          ui.kotak.connected = false;
          state.settings.kotakAutoPoll = false;
          saveState();
        }
        const msg = (res && res.error) || 'Failed to fetch Kotak Neo trades (deploy app-script.gs v4).';
        ui.kotak.lastMsg = msg;
        if (!silent) { renderKotakModal(msg); toast(msg, 'loss'); }
        return false;
      }
      const fills = Array.isArray(res.fills) ? res.fills : [];
      ui.kotak.lastSyncAt = res.fetchedAt || new Date().toISOString();
      if (!fills.length) {
        ui.kotak.lastMsg = 'No executed fills found in Kotak Neo tradebook today.';
        if (!silent) toast('Kotak connected — 0 fills today so far.', 'xp');
        return true;
      }
      const { pairedCount, added } = ingestKotakFills(fills, 'Kotak Neo Live');
      const paired = { length: pairedCount };
      if (added > 0) {
        state.isDemo = false;
        saveState(state, true);
        nav(ui.view);
        if (isCloudConfigured() && TK_API.token && navigator.onLine !== false) {
          try { localStorage.setItem(PEND_KEY, '1'); } catch (e) {}
          clearTimeout(_pushTimer);
          const pushed = await pushToCloud(true);
          ui.kotak.lastMsg = pushed
              ? `Imported ${added} new trade(s) from ${fills.length} Kotak fill(s) & saved to Google Sheets.`
              : `Imported ${added} new trade(s) locally (cloud sync pending — will retry automatically).`;
          toast(pushed ? `Kotak Neo: synced ${added} trade(s) & backed up!` : `Kotak Neo: ${added} trade(s) saved locally (cloud pending)`, pushed ? 'win' : 'xp');
        } else {
          ui.kotak.lastMsg = `Imported ${added} new trade(s) from ${fills.length} Kotak fill(s).`;
          toast(`Kotak Neo: synced ${added} new trade(s)!`, 'win');
        }
      } else {
        ui.kotak.lastMsg = `Up to date (${fills.length} fill(s) checked, 0 new paired trades).`;
        if (!silent) toast(`Kotak Neo up to date (${fills.length} fills checked).`, 'xp');
      }
      return true;
    } catch (e) {
      const msg = e.message || 'Kotak sync failed';
      ui.kotak.lastMsg = msg;
      if (!silent) renderKotakModal(msg);
      return false;
    } finally {
      ui.kotak.syncing = false;
      if (!silent && document.getElementById('mainModal')?.classList.contains('show')) renderKotakModal();
    }
  }

  function openSyncModal(errMsg) {
    const url = getScriptUrl(), cleanUrl = url ? url.split('?')[0].trim() : '';
    const user = localStorage.getItem(USER_KEY) || '', rev = localStorage.getItem(REV_KEY) || '0';
    const pend = localStorage.getItem(PEND_KEY) === '1', connected = isCloudConfigured() && !!TK_API.token;
    const driveCnt = (state.imports || []).filter(i => i.driveFileId).length + state.trades.filter(t => t.shotDriveId).length;
    const pingHref = isCloudConfigured() ? (cleanUrl + '?action=ping') : '';
    openModal(`<div class="modal-head"><h2><i class="fas fa-cloud txt-win"></i> Google Sheets &amp; Drive Sync</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <p class="txt-dim" style="font-size:.77rem;margin-bottom:12px">Chunked sync (<code>tk_meta</code> + monthly trade/log chunks — no 50k cell limit!). Auto-creates <b>TradeKeep Data</b> &amp; <b>TradeKeep Files</b> in your Drive on first run.</p>
      ${errMsg ? `<div class="breaker" style="margin-bottom:12px;padding:10px 12px"><i class="fas fa-triangle-exclamation txt-loss" style="font-size:1rem"></i><div><b style="font-size:.8rem">Connection Error</b><span>${esc(errMsg)}</span></div></div>` : ''}
      <div class="fg"><label>Apps Script Web App URL (must end with <code>/exec</code>)</label><input id="sy_url" type="url" value="${esc(url)}" placeholder="https://script.google.com/macros/s/.../exec"></div>
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap"><button type="button" class="btn sm" onclick="TK.saveScriptUrl()"><i class="fas fa-link"></i> Save &amp; Test</button>${pingHref ? `<a class="btn sm" href="${esc(pingHref)}" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i> Open ?action=ping</a>` : ''}${url ? '<button type="button" class="btn sm loss-btn" onclick="TK.disconnectCloud()">Use Local Only</button>' : ''}</div>
      ${isCloudConfigured() ? (connected ? `<div class="card" style="background:var(--t-win);border-color:rgba(var(--win-rgb),.4);padding:13px;margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center"><div><b class="txt-win"><i class="fas fa-circle-check"></i> ${esc(user || 'Trader')}</b><div class="txt-dim" style="font-size:.71rem">Rev #${esc(rev)} · ${driveCnt} Drive file(s) ${pend ? '· Pending sync' : ''}</div></div><button type="button" class="btn sm loss-btn" onclick="TK.cloudLogout()">Sign Out</button></div></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn win-btn sm" onclick="TK.pushNow()"><i class="fas fa-cloud-arrow-up"></i> Push Local → Cloud</button><button type="button" class="btn sm" onclick="TK.pullNow()"><i class="fas fa-cloud-arrow-down"></i> Pull Cloud → Local</button></div>`
        : `<div style="border-top:1px solid var(--line);padding-top:12px"><div class="frow"><div class="fg"><label>Username</label><input id="sy_user" autocomplete="username"></div><div class="fg"><label>Password</label><input id="sy_pw" type="password" autocomplete="current-password"></div></div><button type="button" class="btn prim" style="width:100%" onclick="TK.cloudLogin()"><i class="fas fa-lock-open"></i> Sign In &amp; Sync</button></div>`) : `<div class="ins-item"><span class="ico sm amber"><i class="fas fa-circle-info"></i></span><div><b>Deployment Checklist</b><span>1. Paste <code>app-script.gs</code> into Apps Script → Save.<br>2. Select <b>setupTradeKeep</b> and click <b>Run</b> once to approve permissions.<br>3. <b>Deploy → New deployment → Web App</b> (Execute as: <b>Me</b>, Access: <b>Anyone</b>).<br>4. Paste the <code>.../exec</code> URL above.</span></div></div>`}`);
  }
  function openTargetModal(id) {
    const t = id ? state.targets.find(x => x.id === id) : null, defYear = new Date().getFullYear();
    openModal(`<div class="modal-head"><h2><i class="fas fa-bullseye txt-win"></i> ${t ? 'Edit Year Target' : 'Add Custom Year Target'}</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="frow"><div class="fg"><label>Year</label><input id="tg_year" type="number" value="${t ? t.year : defYear + state.targets.length}"></div><div class="fg"><label>Profit Target (₹)</label><input id="tg_amt" type="number" value="${t ? t.target : 500000}"></div></div>
      <div class="frow"><div class="fg"><label>Starting Capital (₹)</label><input id="tg_cap" type="number" value="${t ? t.capital || 200000 : 200000}"></div><div class="fg"><label>Fallback Holidays (used if year not in NSE list)</label><input id="tg_hol" type="number" value="${t ? t.holidays : 15}"></div></div>
      <div class="fg"><label>Goal Label</label><input id="tg_lbl" value="${esc(t ? t.label : '')}"></div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveTarget('${t ? t.id : ''}')">Save Target</button></div>`);
  }
  function openRuleModal() {
    openModal(`<div class="modal-head"><h2><i class="fas fa-shield-halved txt-amber"></i> Add Trading Rule</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="fg"><label>Rule Description *</label><input id="rl_title"></div>
      <div class="frow-3"><div class="fg"><label>Category</label><select id="rl_cat"><option>Risk</option><option>Entry</option><option>Exit</option><option>Timing</option><option>Psychology</option></select></div><div class="fg"><label>XP Reward</label><input id="rl_xp" type="number" value="25"></div><div class="fg"><label>Penalty XP</label><input id="rl_pen" type="number" value="35"></div></div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveRule()">Add Rule</button></div>`);
  }
  function openRewardModal(kind) {
    openModal(`<div class="modal-head"><h2><i class="fas ${kind === 'reward' ? 'fa-gift txt-win' : 'fa-ban txt-loss'}"></i> Add ${kind === 'reward' ? 'Reward' : 'Penalty'}</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="fg"><label>Title</label><input id="rw_t"></div><div class="fg"><label>Trigger / Requirement</label><input id="rw_r"></div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveReward('${kind}')">Save</button></div>`);
  }
  function openCalcModal() {
    openModal(`<div class="modal-head"><h2><i class="fas fa-calculator txt-win"></i> Position Size &amp; Risk Calculator</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="frow"><div class="fg"><label>Capital (₹)</label><input id="cc_cap" type="number" value="200000" oninput="TK.recalc()"></div><div class="fg"><label>Max Risk (%)</label><input id="cc_risk" type="number" step="0.25" value="1.5" oninput="TK.recalc()"></div></div>
      <div class="frow-3"><div class="fg"><label>Entry</label><input id="cc_en" type="number" value="140" oninput="TK.recalc()"></div><div class="fg"><label>Stop-Loss</label><input id="cc_sl" type="number" value="120" oninput="TK.recalc()"></div><div class="fg"><label>Lot Size</label><input id="cc_lot" type="number" value="${state.settings.defaultLotSize || 75}" oninput="TK.recalc()"></div></div><div id="cc_out"></div>`);
    recalc();
  }
  function recalc() {
    const cap = Number(document.getElementById('cc_cap')?.value) || 0, rp = Number(document.getElementById('cc_risk')?.value) || 1;
    const en = Number(document.getElementById('cc_en')?.value) || 0, sl = Number(document.getElementById('cc_sl')?.value) || 0;
    const lot = Math.max(1, Number(document.getElementById('cc_lot')?.value) || 1);
    const maxLoss = cap * (rp / 100), pts = Math.max(0.01, Math.abs(en - sl)), rawQty = Math.floor(maxLoss / pts);
    const safeQty = rawQty >= lot ? Math.floor(rawQty / lot) * lot : rawQty;
    const t2 = en + (en >= sl ? pts * 2 : -pts * 2), t3 = en + (en >= sl ? pts * 3 : -pts * 3);
    const out = document.getElementById('cc_out');
    if (out) out.innerHTML = `<div class="yr-meta" style="margin-top:8px"><div><span>Max Risk</span><b class="txt-loss">${fmtINR(maxLoss)}</b></div><div><span>Recommended Qty</span><b class="txt-win">${safeQty} (${Math.floor(safeQty / lot)} lots)</b></div><div><span>1:2 Target</span><b>₹${t2.toFixed(1)} (+${fmtINR(safeQty * pts * 2)})</b></div><div><span>1:3 Target</span><b>₹${t3.toFixed(1)} (+${fmtINR(safeQty * pts * 3)})</b></div></div>`;
  }

  /* ===================== Rule Toggle (FIX #10: 3-state cycle!) ===================== */
  function setRuleStatus(iso, ruleId, val) {
    if (!state.ruleLogs[iso]) state.ruleLogs[iso] = {};
    const prev = state.ruleLogs[iso][ruleId];
    if (val === undefined) delete state.ruleLogs[iso][ruleId];
    else state.ruleLogs[iso][ruleId] = val;
    const rule = state.rules.find(r => r.id === ruleId);
    if (val === true && prev !== true) {
      toast(`Followed! +${rule ? rule.xp : 20} XP`, 'win');
      if (isDayAllRules(iso)) { fireConfetti(); toast('ALL RULES FOLLOWED! +50 Bonus XP 🎉', 'win'); }
    } else if (val === false && prev !== false) {
      shakeShell(); toast(`Broken penalty: -${rule ? rule.penalty : 30} XP`, 'loss');
    }
    saveState(); renderRail();
    if (document.getElementById('dayDrawer').classList.contains('show')) openDayDrawer(iso);
    if (ui.view === 'rules') renderRules(document.getElementById('viewRoot'));
    if (ui.view === 'calendar') renderCalendar(document.getElementById('viewRoot'));
  }

  function exportCSV() {
    const rows = ['Date,EntryTime,ExitTime,HoldMins,Symbol,Side,Type,Qty,Entry,Exit,Charges,GrossPnL,NetPnL,Setup,Grade,Mood,Notes'];
    state.trades.forEach(t => rows.push([t.date, t.time || '', t.exitTime || '', t.holdMins ?? '', `"${t.symbol}"`, t.side || 'BUY', t.optType, t.qty, t.entry, t.exit, t.charges || 0, t.grossPnl ?? '', t.pnl, `"${t.setup || ''}"`, t.grade || '', t.mood || '', `"${(t.notes || '').replace(/"/g, '""')}"`].join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = `TradeKeep_Journal_${localDay()}.csv`; a.click();
  }
  function exportJSON() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })); a.download = `TradeKeep_Backup_${localDay()}.json`; a.click();
    toast('Backup JSON downloaded!', 'win');
  }
  function restoreJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || !Array.isArray(parsed.trades)) throw new Error('Invalid backup format');
        state = ensureStateShape(parsed);
        saveState(); fireConfetti();
        toast(`Restored ${state.trades.length} trades from backup!`, 'win');
        nav(ui.view);
      } catch (err) { toast('Invalid JSON backup: ' + (err.message || 'error'), 'loss'); }
    };
    reader.readAsText(file);
  }

  function toggleTheme() { document.body.classList.toggle('light'); state.theme = document.body.classList.contains('light') ? 'light' : 'dark'; saveState(); nav(ui.view); }
  function toggleMoreSheet(open) { document.getElementById('moreSheet').classList.toggle('show', !!open); }
  function onSearch(v) {
    ui.search = v;
    if (v.trim().length >= 2) { ui.jQuery = v; nav('journal'); const gi = document.getElementById('globalSearch'); if (gi) { gi.value = v; gi.focus(); } }
    else if (!v && ui.view === 'journal') { ui.jQuery = ''; renderJournal(document.getElementById('viewRoot')); }
  }

  window.nav = nav; window.toggleTheme = toggleTheme; window.toggleMoreSheet = toggleMoreSheet;
  window.closeDayDrawer = closeDayDrawer; window.closeModal = closeModal;
  window.openTradeModal = openTradeModal; window.openCalcModal = openCalcModal; window.onSearch = onSearch;

  window.TK = {
    nav, closeModal, openTradeModal, saveTrade, pickShot, viewShot,
    deleteTrade: id => {
      const idx = state.trades.findIndex(t => t.id === id); if (idx < 0) return;
      const item = state.trades[idx]; state.trades.splice(idx, 1); saveState(); closeModal(); closeDayDrawer(); nav(ui.view);
      toast('Trade deleted', 'xp', () => { state.trades.splice(idx, 0, item); saveState(); nav(ui.view); toast('Restored!', 'win'); });
    },
    openDayDrawer, closeDayDrawer, openCalcModal, recalc,
    openPreMarketModal,
    openPrePlanHistory,
    pickPmDir: (dirId, btn) => {
      const inp = document.getElementById('pm_dir');
      if (inp) inp.value = inp.value === dirId ? '' : dirId;
      document.querySelectorAll('#pm_dir_grid .pm-dir-btn').forEach(b => {
        const active = b === btn && inp && inp.value === dirId;
        const m = getPmMeta(b.dataset.dir);
        b.className = 'pm-dir-btn' + (active && m ? ' on ' + m.cls : '');
      });
    },
    savePrePlan: isoArg => {
      const iso = (isoArg && /^\d{4}-\d{2}-\d{2}$/.test(isoArg)) ? isoArg : localDay();
      const bias = (document.getElementById('pm_bias')?.value || '').trim();
      const levels = (document.getElementById('pm_lvl')?.value || '').trim();
      const focus = (document.getElementById('pm_focus')?.value || '').trim();
      const rawDir = (document.getElementById('pm_dir')?.value || '').trim();
      const direction = rawDir || inferPlanDirection({ bias, focus });
      const mtRaw = (document.getElementById('pm_mt')?.value || '').trim();
      const mlRaw = (document.getElementById('pm_ml')?.value || '').trim();
      if (!direction && !bias && !levels && !focus) { toast('Pick a direction or enter bias/levels', 'loss'); return; }
      const obj = { direction, bias, levels, focus, updatedAt: new Date().toISOString() };
      if (mtRaw !== '') obj.maxTrades = Math.max(0, Number(mtRaw) || 0);
      if (mlRaw !== '') obj.maxLoss = Math.max(0, Number(mlRaw) || 0);
      state.prePlans[iso] = obj;
      saveState(); closeModal();
      toast(`Game plan saved for ${fmtDate(iso)}!`, 'win');
      if (document.getElementById('dayDrawer').classList.contains('show')) openDayDrawer(iso);
      nav(ui.view);
    },
    deletePrePlan: iso => {
      if (!state.prePlans || !state.prePlans[iso]) return;
      const prev = state.prePlans[iso];
      delete state.prePlans[iso];
      saveState(); closeModal();
      if (document.getElementById('dayDrawer').classList.contains('show')) openDayDrawer(iso);
      nav(ui.view);
      toast(`Game plan removed for ${fmtDate(iso)}`, 'xp', () => { state.prePlans[iso] = prev; saveState(); nav(ui.view); });
    },
    openSettingsModal,
    openKotakModal,
    editKotakSetup: () => { ui.kotak.editSetup = true; renderKotakModal(); },
    cancelKotakEdit: () => { ui.kotak.editSetup = false; renderKotakModal(); },
    saveKotakConfig: async () => {
      const accessToken = (document.getElementById('kn_token')?.value || '').trim();
      const mobile = (document.getElementById('kn_mob')?.value || '').trim();
      const ucc = (document.getElementById('kn_ucc')?.value || '').trim();
      const mpin = (document.getElementById('kn_mpin')?.value || '').trim();
      if (!accessToken || !mobile || !ucc || !mpin) { renderKotakModal('Please fill in all 4 fields.'); return; }
      if (!/^\d{6}$/.test(mpin)) { renderKotakModal('MPIN must be exactly 6 digits (numbers only).'); return; }
      try {
        const res = await TK_API.kotakSaveConfig({ accessToken, mobile, ucc, mpin });
        if (!res || !res.success) { renderKotakModal((res && res.error) || 'Failed to save credentials.'); return; }
        ui.kotak.configured = true; ui.kotak.connected = false; ui.kotak.editSetup = false;
        ui.kotak.maskedMobile = res.maskedMobile || ''; ui.kotak.maskedUcc = res.maskedUcc || '';
        toast('Saved to Apps Script! Now enter today’s Authenticator TOTP to connect.', 'win');
        renderKotakModal();
      } catch (e) { renderKotakModal(e.message || 'Save failed — deploy app-script.gs v4.'); }
    },
    clearKotakConfig: async () => {
      try { await TK_API.kotakClearConfig(); } catch (e) {}
      ui.kotak.configured = false; ui.kotak.connected = false; ui.kotak.editSetup = false;
      state.settings.kotakAutoPoll = false; saveState();
      toast('Kotak Neo credentials removed.', 'xp');
      renderKotakModal();
    },
    connectKotak: async () => {
      const totp = (document.getElementById('kn_totp')?.value || '').replace(/\D+/g, '');
      if (totp.length !== 6) { renderKotakModal('Enter the 6-digit TOTP from your Authenticator app.'); return; }
      try {
        const res = await TK_API.kotakConnect(totp);
        if (!res || !res.success) { renderKotakModal((res && res.error) || 'Kotak login failed.'); return; }
        ui.kotak.connected = true; ui.kotak.loggedInAt = res.loggedInAt || new Date().toISOString();
        toast('Kotak Neo connected! Pulling today’s trades…', 'win');
        renderKotakModal();
        await syncKotakTrades(false);
        if (ui.view === 'home') nav('home');
      } catch (e) { renderKotakModal(e.message || 'Connection failed — check app-script.gs v4.'); }
    },
    disconnectKotak: async () => {
      try { await TK_API.kotakDisconnect(); } catch (e) {}
      ui.kotak.connected = false; ui.kotak.positions = []; state.settings.kotakAutoPoll = false; saveState();
      toast('Kotak Neo session disconnected.', 'xp');
      renderKotakModal();
      if (ui.view === 'home') nav('home');
    },
    toggleKotakOption: (k, val) => {
      state.settings[k] = !!val;
      saveState();
      toast(k === 'kotakAutoPoll' ? (val ? 'Live 2-min market-hours auto-sync ON' : 'Auto-sync OFF') : (val ? 'F&O charge estimate ON' : 'F&O charge estimate OFF'), 'xp');
    },
    syncKotakTrades,
    importKotakByDate,
    setKotakArchDate: d => { ui.kotak.archDate = d; },
    pickKotakArchDate: d => { ui.kotak.archDate = d; renderKotakModal(); },
    refreshLiveNow: async () => { await refreshKotakPositions(false); await syncKotakTrades(true); },
    fetchMarketPulse,
    fillPlanFromPulse,
    setMarketUnderlying: u => { ui.market.underlying = u; ui.market.data = loadMpCache(u); syncRouteHash('market', u, true); renderMarketPulse(document.getElementById('viewRoot')); fetchMarketPulse(false); },
    setMarketTab: t => { ui.market.tab = t; try { localStorage.setItem('tk_mp_tab', t); } catch (e) {} renderMarketPulse(document.getElementById('viewRoot')); },
    toggleTvOv: k => {
      if (!ui.market.tvOv) {
        try { ui.market.tvOv = JSON.parse(localStorage.getItem('tk_tv_ov_v1') || 'null'); } catch (e) {}
        if (!ui.market.tvOv || typeof ui.market.tvOv !== 'object') ui.market.tvOv = { fvg: true, traps: false, sweeps: false, liq: false, ob: false, vwap: false };
      }
      ui.market.tvOv[k] = !ui.market.tvOv[k];
      try { localStorage.setItem('tk_tv_ov_v1', JSON.stringify(ui.market.tvOv)); } catch (e) {}
      const sy = window.scrollY || 0;
      renderMarketPulse(document.getElementById('viewRoot'));
      try { window.scrollTo(0, sy); } catch (e) {}
    },
    setTvPreset: mode => {
      const on = mode === 'all';
      ui.market.tvOv = { fvg: on, traps: on, sweeps: on, liq: on, ob: on, vwap: on };
      try { localStorage.setItem('tk_tv_ov_v1', JSON.stringify(ui.market.tvOv)); } catch (e) {}
      const sy = window.scrollY || 0;
      renderMarketPulse(document.getElementById('viewRoot'));
      try { window.scrollTo(0, sy); } catch (e) {}
    },
    fitTvChart: () => { try { if (_tvChartInst) _tvChartInst.timeScale().fitContent(); } catch (e) {} },
    scrollTvLive: () => {
      try {
        if (_tvChartInst && _tvBars.length) {
          const n = _tvBars.length;
          _tvChartInst.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 85), to: n + 4 });
        }
      } catch (e) {}
    },
    zoomTvChart: dir => {
      try {
        if (!_tvChartInst) return;
        const ts = _tvChartInst.timeScale();
        const r = ts.getVisibleLogicalRange();
        if (!r) return;
        const span = Math.max(10, r.to - r.from);
        const delta = span * 0.25 * (dir > 0 ? -1 : 1);
        ts.setVisibleLogicalRange({ from: r.from - delta * 0.7, to: r.to + delta * 0.3 });
      } catch (e) {}
    },
    toggleTvMagnet: () => {
      _tvMagnet = !_tvMagnet;
      if (ui.market.data) drawFvgCandleCanvas(ui.market.data, true);
      toast(_tvMagnet ? 'Crosshair Magnet ON (snaps to OHLC)' : 'Crosshair Normal mode', 'xp');
    },
    toggleTvFull: () => {
      ui.market.tvFull = !ui.market.tvFull;
      renderMarketPulse(document.getElementById('viewRoot'));
    },
    setFvgTf: async tf => {
      ui.market.fvgTf = tf;
      try { localStorage.setItem('tk_fvg_tf', tf); } catch (e) {}
      const u = ui.market.underlying || 'NIFTY';
      const cKey = `${u}_${tf}`;
      if (_tvTfCache[cKey] && Array.isArray(_tvTfCache[cKey].recentCandles) && _tvTfCache[cKey].recentCandles.length) {
        if (!ui.market.data) ui.market.data = loadMpCache(u) || { success: true, underlying: u, date: localDay(), slot: '—', spot: {}, history: [] };
        if (ui.market.data.technicals && ui.market.data.technicals.interval === '15min') ui.market.data.technicals15m = ui.market.data.technicals;
        ui.market.data.technicals = _tvTfCache[cKey];
        if (tf === '15min') ui.market.data.technicals15m = _tvTfCache[cKey];
        saveMpCache(u, ui.market.data);
        _tvLastRange = null;
        renderMarketPulse(document.getElementById('viewRoot'));
        return;
      }
      if (!isCloudConfigured() || !TK_API.token) { toast('Connect Cloud Sync first (app-script.gs v29).', 'loss'); return; }
      ui.market.fvgLoading = true;
      ui.market.fvgErr = '';
      renderMarketPulse(document.getElementById('viewRoot'));
      try {
        const res = await TK_API.kotakFvgCandles(u, tf);
        if (!res || !res.success || !res.technicals) {
          const msg = (res && res.error) || `Could not load ${tf} candles (check ?action=ping is version 29).`;
          ui.market.fvgErr = msg;
          toast(msg, 'loss');
          return;
        }
        if (!ui.market.data) ui.market.data = loadMpCache(u) || { success: true, underlying: u, date: localDay(), slot: '—', spot: {}, history: [] };
        _tvTfCache[cKey] = res.technicals;
        if (u !== (ui.market.underlying || 'NIFTY') || tf !== ui.market.fvgTf) return;
        if (ui.market.data.technicals && ui.market.data.technicals.interval === '15min') ui.market.data.technicals15m = ui.market.data.technicals;
        ui.market.data.technicals = res.technicals;
        if (res.technicals.interval === '15min') ui.market.data.technicals15m = res.technicals;
        _tvLastRange = null;
        ui.market.fvgErr = '';
        saveMpCache(u, ui.market.data);
        toast(`Loaded ${res.technicals.recentCandles ? res.technicals.recentCandles.length : 0} ${tf} candles!`, 'win');
      } catch (e) { ui.market.fvgErr = e.message || 'Candle fetch error'; toast(ui.market.fvgErr, 'loss'); }
      finally { ui.market.fvgLoading = false; if (ui.view === 'market') renderMarketPulse(document.getElementById('viewRoot')); }
    },
    toggleMarketAuto: v => { ui.market.auto15m = !!v; try { localStorage.setItem('tk_market_auto15m', v ? '1' : '0'); } catch (e) {} toast(v ? 'Auto 15m ON (clock-aligned to :00/:15/:30/:45 IST, saved across refreshes!)' : 'Auto 15m OFF', 'xp'); if (ui.view === 'market') renderMarketPulse(document.getElementById('viewRoot')); },
    fetchIndexMovers,
    setMoversIndex: idx => { ui.movers.index = idx; ui.movers.data = loadMvCache(idx); ui.movers.err = ''; syncRouteHash('movers', idx, true); renderIndexMovers(document.getElementById('viewRoot')); fetchIndexMovers(false); },
    setMoversTab: t => { ui.movers.tab = t; try { localStorage.setItem('tk_mv_tab', t); } catch (e) {} renderIndexMovers(document.getElementById('viewRoot')); },
    setMoversFilter: f => { ui.movers.filter = f; renderIndexMovers(document.getElementById('viewRoot')); },
    sortPdTables: col => {
      if (ui.movers.pdSortCol === col) ui.movers.pdSortDir = ui.movers.pdSortDir === 'desc' ? 'asc' : 'desc';
      else { ui.movers.pdSortCol = col; ui.movers.pdSortDir = col === 'sym' ? 'asc' : 'desc'; }
      renderIndexMovers(document.getElementById('viewRoot'));
    },
    setPdCalc: (sym, pct) => {
      if (sym != null) ui.movers.calcSym = sym;
      if (pct != null && pct !== '') ui.movers.calcPct = Number(pct);
      calcBreakoutPreview();
    },
    jumpToSec,
    openHotkeysModal,
    fetchGlobalCues,
    openTradeGateModal,
    openPaperWithPreset,
    placePaperOrder,
    setPaperTab: t => { ui.paperTab = t; renderPaperDesk(document.getElementById('viewRoot')); },
    setBotFilter: f => { ui.botFilter = f; renderPaperDesk(document.getElementById('viewRoot')); },
    setBtFilter: f => {
      ui.botBtCfg = ui.botBtCfg || { interval: '15min', days: 60, slProfile: 'default', slipPct: 0.005, filter: 'all' };
      ui.botBtCfg.filter = f;
      renderPaperDesk(document.getElementById('viewRoot'));
    },
    rerunBacktestCached: () => {
      const cfg = ui.botBtCfg || { interval: '15min', days: 60, slProfile: 'default', slipPct: 0.005, filter: 'all' };
      const slEl = document.getElementById('bt_sl');
      const slipEl = document.getElementById('bt_slip');
      if (slEl) cfg.slProfile = slEl.value;
      if (slipEl) cfg.slipPct = Number(slipEl.value) || 0.005;
      ui.botBtCfg = cfg;
      if (ui.botBtCandles && ui.botBtCandles.length) {
        ui.botBt = runKotakMultiDayBacktest(ui.botBtCandles, cfg);
        renderPaperDesk(document.getElementById('viewRoot'));
        if (ui.botBt) toast(`Re-tested ${ui.botBt.tradingDays} days instantly (${ui.botBt.allTrades.length} trades)!`, 'win');
      }
    },
    runKotakBacktest: async () => {
      const tfEl = document.getElementById('bt_tf');
      const daysEl = document.getElementById('bt_days');
      const slEl = document.getElementById('bt_sl');
      const slipEl = document.getElementById('bt_slip');
      const cfg = {
        underlying: 'NIFTY',
        interval: (tfEl && tfEl.value) || '15min',
        days: Number((daysEl && daysEl.value) || 60),
        slProfile: (slEl && slEl.value) || 'default',
        slipPct: Number((slipEl && slipEl.value) || 0.005),
        filter: (ui.botBtCfg && ui.botBtCfg.filter) || 'all'
      };
      ui.botBtCfg = cfg;
      ui.botBtLoading = true;
      ui.botBtErr = '';
      ui.botBtNote = '';
      renderPaperDesk(document.getElementById('viewRoot'));
      try {
        const res = await TK_API.kotakBacktestCandles('NIFTY', cfg.interval, cfg.days);
        if (!res || !res.success) throw new Error((res && res.error) || 'Failed to fetch historical candles. Deploy app-script.gs v28.');
        ui.botBtCandles = res.candles || [];
        ui.botBtNote = res.note || '';
        ui.botBt = runKotakMultiDayBacktest(ui.botBtCandles, cfg);
        if (!ui.botBt) throw new Error('Returned candles were insufficient to run backtest.');
        toast(`Backtested ${ui.botBt.tradingDays} days (${ui.botBt.candlesCount} candles): ${ui.botBt.allTrades.length} trades!`, 'win');
      } catch (e) {
        ui.botBtErr = e.message || String(e);
        toast(ui.botBtErr, 'loss');
      } finally {
        ui.botBtLoading = false;
        renderPaperDesk(document.getElementById('viewRoot'));
      }
    },
    runBotReplay: dateArg => {
      const d = dateArg || (document.getElementById('rep_date') && document.getElementById('rep_date').value) || '';
      const rep = runBotDayReplay(d);
      if (!rep) { toast('Need at least 3 cached 15m candles or 2 saved 15-min PCR bars to replay a day.', 'loss'); return; }
      ui.botReplay = rep;
      renderPaperDesk(document.getElementById('viewRoot'));
      toast(`Replayed ${rep.date} (${rep.candleBars ? `${rep.candleBars} candles` : `${rep.pcrBars} PCR bars`}): ${rep.allTrades.length} simulated bot trade(s)!`, rep.allTrades.length ? 'win' : 'xp');
    },
    toggleBot: (id, on) => { ensureBotsState().enabled[id] = !!on; saveState(); toast(`${id} ${on ? 'enabled' : 'paused'}`, 'xp'); },
    runBotsNow: ignoreClock => {
      const mp = loadMpCache('NIFTY');
      if (!mp || !mp.optionChain) { toast('Fetch live NIFTY data in Market Pulse first!', 'loss'); return; }
      const r = runTradingBots(mp, !!ignoreClock);
      renderPaperDesk(document.getElementById('viewRoot'));
      toast(`Bots evaluated: ${r.entered} entered · ${r.exited} exited · ${r.updated} repriced${!ignoreClock && !r.entered ? ' (outside 09:20–15:10 IST? Try Test-Run!)' : ''}`, r.entered || r.exited ? 'win' : 'xp');
    },
    copySmcToNextDayPlan: () => {
      const mp = loadMpCache(ui.market.underlying || 'NIFTY');
      const smc = analyzeSmc15m(mp);
      if (!smc) { toast('Load 15m candles first to generate the next-day SMC plan!', 'loss'); return; }
      const nxt = smc.nextDay;
      state.prePlans[nxt] = {
        direction: smc.bias === 'CE' ? 'BULLISH' : smc.bias === 'PE' ? 'BEARISH' : 'RANGE',
        bias: `SMC ${smc.structure.replace('_', ' ')} · ${smc.headline}`,
        levels: `CE: ${smc.cePlan.zone.low}–${smc.cePlan.zone.high} (SL ${smc.cePlan.sl}, T1 ${smc.cePlan.t1}) | PE: ${smc.pePlan.zone.low}–${smc.pePlan.zone.high} (SL ${smc.pePlan.sl}, T1 ${smc.pePlan.t1})`,
        focus: smc.latestTrap ? `${smc.latestTrap.type.replace('_', ' ')} + FVG Sniper` : '15m FVG / OB Pullback Sniper',
        updatedAt: new Date().toISOString()
      };
      saveState();
      toast(`Saved SMC Sniper Plan for ${nxt}!`, 'win');
      openPreMarketModal(nxt);
    },
    resetBots: () => {
      const cap = Number(prompt('Reset all 7 bots starting capital (₹ each) and clear bot logs?', String(ensureBotsState().capital || 50000)));
      if (!cap || cap < 1000) return;
      state.bots = { capital: cap, enabled: { pcr_trend: true, hw_flip: true, vol_mom: true, trap_fade: true, consensus: true, smc_sniper: true, hl_sweep: true }, open: {}, closed: [], lastSigKey: {} };
      saveState();
      renderPaperDesk(document.getElementById('viewRoot'));
      toast(`All 7 bots reset to ${fmtINR(cap)} each!`, 'xp');
    },
    togglePaperSlippage: v => { state.paper.slippage = !!v; saveState(); toast(v ? 'Slippage simulation ON (~0.5%)' : 'Slippage simulation OFF', 'xp'); },
    paperPickSync: () => {
      const u = document.getElementById('pp_u').value;
      const opt = document.getElementById('pp_opt').value;
      const stEl = document.getElementById('pp_strike');
      const strike = stEl ? Number(stEl.value) : 0;
      const ltp = getLiveOptionLtp(u, strike, opt);
      if (ltp > 0) {
        const pEl = document.getElementById('pp_price'); if (pEl) pEl.value = ltp;
        const slEl = document.getElementById('pp_sl'); if (slEl) slEl.value = round2(ltp * 0.75);
        const tEl = document.getElementById('pp_tgt'); if (tEl) tEl.value = round2(ltp * 1.40);
      }
    },
    refreshPaperLive: async () => {
      const open = (state.paper && state.paper.open) || [];
      const uList = open.length ? Array.from(new Set(open.map(p => p.underlying))) : [ui.market.underlying || 'NIFTY'];
      const prevU = ui.market.underlying;
      for (const u of uList) { ui.market.underlying = u; await fetchMarketPulse(true); }
      ui.market.underlying = prevU;
      renderPaperDesk(document.getElementById('viewRoot'));
      toast('Paper positions refreshed from live Kotak LTP!', 'win');
    },
    exitPaperPosition: id => {
      const p = (state.paper.open || []).find(x => x.id === id);
      if (!p) return;
      const rec = closePaperPositionInternal(id, p.ltp || p.entry, 'Manual Exit');
      if (rec) {
        if (rec.pnl > 0) { fireConfetti(); toast(`Paper closed: ${rec.symbol} ${fmtINR(rec.pnl, true)}`, 'win'); }
        else toast(`Paper closed: ${rec.symbol} ${fmtINR(rec.pnl, true)}`, 'loss');
      }
      renderRail();
      renderPaperDesk(document.getElementById('viewRoot'));
    },
    exitPaperPositionCustom: id => {
      const p = (state.paper.open || []).find(x => x.id === id);
      if (!p) return;
      const v = Number(prompt(`Exit price (₹) for ${p.symbol}:`, String(p.ltp || p.entry)));
      if (!v || v <= 0) return;
      const rec = closePaperPositionInternal(id, v, 'Custom Exit');
      if (rec) toast(`Paper closed @ ₹${rec.exit}: ${fmtINR(rec.pnl, true)}`, rec.pnl >= 0 ? 'win' : 'loss');
      renderRail();
      renderPaperDesk(document.getElementById('viewRoot'));
    },
    copyPaperToJournal: id => {
      const t = (state.paper.closed || []).find(x => x.id === id);
      if (!t) return;
      openTradeModal(null, t.date);
      setTimeout(() => {
        const set = (elId, val) => { const el = document.getElementById(elId); if (el) el.value = val; };
        set('tm_sym', t.symbol); set('tm_opt', t.optType); set('tm_side', 'BUY');
        set('tm_entry', t.entry); set('tm_exit', t.exit); set('tm_qty', t.qty);
        set('tm_chg', t.charges); set('tm_time', t.time); set('tm_exittime', t.exitTime || '');
        set('tm_note', `[From Paper] ${t.note || t.reason || ''}`);
      }, 40);
    },
    resetPaperAccount: () => {
      const cap = Number(prompt('Reset Paper Capital (₹) and clear all open/closed paper trades?', String((state.paper && state.paper.capital) || 100000)));
      if (!cap || cap < 1000) return;
      state.paper = { capital: cap, slippage: true, open: [], closed: [] };
      saveState();
      renderRail();
      renderPaperDesk(document.getElementById('viewRoot'));
      toast(`Paper desk reset to ${fmtINR(cap)}!`, 'xp');
    },
    toggleDeskSound: () => {
      let on = false;
      try { on = localStorage.getItem('tk_desk_sound') !== '1'; localStorage.setItem('tk_desk_sound', on ? '1' : '0'); } catch (e) {}
      if (on) playDeskChime('bull');
      toast(on ? 'Flip alert chime ON!' : 'Flip alert chime OFF', 'xp');
      if (ui.view === 'movers') renderIndexMovers(document.getElementById('viewRoot'));
    },
    prefillSuggestedTrade: (underlying, strike, type, entry, lot, sl, t1) => {
      openTradeModal(null, localDay());
      setTimeout(() => {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        set('tm_sym', `${underlying} ${strike} ${type}`);
        set('tm_opt', type);
        set('tm_side', 'BUY');
        set('tm_entry', entry);
        set('tm_qty', lot);
        set('tm_note', `Desk setup: Est. Entry ₹${entry} | SL ₹${sl} (-25%) | T1 ₹${t1}`);
      }, 40);
    },
    setMoversMode: m => { ui.movers.mode = m === 'nse' ? 'nse' : 'fast'; renderIndexMovers(document.getElementById('viewRoot')); fetchIndexMovers(false); },
    setMoversSort: s => { ui.movers.sort = s; renderIndexMovers(document.getElementById('viewRoot')); },
    setMoversQ: q => { ui.movers.q = q; renderIndexMovers(document.getElementById('viewRoot')); },
    toggleMoversAuto: v => { ui.movers.auto2m = !!v; toast(v ? 'Auto-refreshing Movers every 2 min!' : 'Auto 2m OFF', 'xp'); },
    fetchNewsCatalysts,
    openStockNewsModal,
    setNewsFilter: f => { ui.movers.newsFilter = f; renderIndexMovers(document.getElementById('viewRoot')); },
    openHolidaysModal,
    fetchNseHolidays,
    loadBuiltinHolidays: () => {
      state.holidays = Object.assign({}, NSE_FALLBACK_HOLIDAYS, state.holidays || {});
      state.holidaysMeta = Object.assign({}, state.holidaysMeta || {}, { source: state.holidaysMeta?.source === 'nse-live' ? 'nse-live' : 'builtin-nse', segment: 'FO' });
      const cy = holidaysForYear(new Date().getFullYear()).length;
      if (cy > 0) ui.sim.holidays = cy;
      saveState(); toast('Official NSE F&O holidays (2025–2027) loaded!', 'win');
      openHolidaysModal(ui.holYear);
      if (ui.view === 'home' || ui.view === 'calendar' || ui.view === 'targets' || ui.view === 'coach') nav(ui.view);
    },
    addHoliday: () => {
      const dt = (document.getElementById('hol_date')?.value || '').trim();
      const nm = (document.getElementById('hol_name')?.value || '').trim() || 'Market Holiday';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) { toast('Pick a valid date', 'loss'); return; }
      if (!isWeekday(dt)) { toast('Weekends are already excluded!', 'xp'); return; }
      if (!state.holidays) state.holidays = {};
      state.holidays[dt] = nm;
      saveState(); toast(`Added holiday: ${fmtDate(dt)}`, 'win');
      openHolidaysModal(Number(dt.slice(0, 4)));
      if (ui.view === 'home' || ui.view === 'calendar' || ui.view === 'targets' || ui.view === 'coach') nav(ui.view);
    },
    removeHoliday: iso => {
      if (!state.holidays || !Object.prototype.hasOwnProperty.call(state.holidays, iso)) return;
      const old = state.holidays[iso];
      delete state.holidays[iso];
      saveState(); openHolidaysModal(ui.holYear);
      if (ui.view === 'home' || ui.view === 'calendar' || ui.view === 'targets' || ui.view === 'coach') nav(ui.view);
      toast(`Removed ${fmtDate(iso)}`, 'xp', () => { state.holidays[iso] = old; saveState(); if (ui.view === 'home' || ui.view === 'calendar' || ui.view === 'targets' || ui.view === 'coach') nav(ui.view); });
    },
    toggleHoliday: iso => {
      if (!state.holidays) state.holidays = {};
      if (Object.prototype.hasOwnProperty.call(state.holidays, iso)) {
        delete state.holidays[iso];
        toast(`${fmtDate(iso)} restored as trading day`, 'xp');
      } else {
        state.holidays[iso] = 'Custom Holiday';
        toast(`${fmtDate(iso)} marked as market holiday`, 'win');
      }
      saveState(); openDayDrawer(iso);
      if (ui.view === 'home' || ui.view === 'calendar' || ui.view === 'targets' || ui.view === 'coach') nav(ui.view);
    },
    saveSettings: () => {
      const exp = Array.from(document.querySelectorAll('.st_exp:checked')).map(c => Number(c.value));
      state.settings = {
        dailyMaxLoss: Math.max(100, Number(document.getElementById('st_ml').value) || 3000),
        maxTradesPerDay: Math.max(1, Number(document.getElementById('st_mt').value) || 3),
        defaultLotSize: Math.max(1, Number(document.getElementById('st_lot').value) || 75),
        expiryDays: exp.length ? exp : [2], niftyTueMigrated: true
      };
      saveState(); closeModal(); toast('Trading settings saved!', 'win'); nav(ui.view);
    },
    setRange: r => { ui.range = r; nav(ui.view); },
    shiftMonth: delta => {
      if (delta === 0) { const d = new Date(); ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
      else { const [y, m] = ui.calMonth.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
      renderCalendar(document.getElementById('viewRoot'));
    },
    saveDayNote: iso => {
      state.dayNotes[iso] = { mood: document.getElementById('dn_mood').value, note: document.getElementById('dn_note').value.trim() };
      state.xpBonus = (state.xpBonus || 0) + 15; saveState(); toast('Reflection saved! +15 XP', 'win'); renderRail();
    },
    handleFile, confirmImport, cancelImport: () => { ui.pendingRows = null; ui.pendingHeaders = []; ui.pendingFileMeta = null; renderImport(document.getElementById('viewRoot')); },
    downloadSampleCSV, downloadDriveFile,
    loadDemoAgain: () => { state = buildDemoState(); saveState(); fireConfetti(); toast('Demo dataset loaded!', 'win'); nav('home'); },
    openTargetModal,
    saveTarget: id => {
      const year = parseInt(document.getElementById('tg_year').value, 10);
      const obj = { id: id || ('tg_' + year + '_' + Date.now()), year, target: Math.max(1000, Number(document.getElementById('tg_amt').value) || 100000), capital: Number(document.getElementById('tg_cap').value) || 0, holidays: Math.max(0, parseInt(document.getElementById('tg_hol').value, 10) || 0), label: document.getElementById('tg_lbl').value.trim() || `${year} Goal` };
      if (id) state.targets = state.targets.map(x => x.id === id ? obj : x); else state.targets.push(obj);
      saveState(); closeModal(); toast(`${year} target saved!`, 'win'); nav('targets');
    },
    deleteTarget: id => {
      const idx = state.targets.findIndex(t => t.id === id); if (idx < 0) return;
      const item = state.targets[idx]; state.targets.splice(idx, 1); saveState(); nav('targets');
      toast('Target removed', 'xp', () => { state.targets.splice(idx, 0, item); saveState(); nav('targets'); });
    },
    setSim: (k, v) => { ui.sim[k] = Number(v); renderTargets(document.getElementById('viewRoot')); },
    setRuleDate: d => { ui.ruleDate = d; renderRules(document.getElementById('viewRoot')); },
    openRuleModal,
    saveRule: () => {
      const title = document.getElementById('rl_title').value.trim(); if (!title) { toast('Enter rule description', 'loss'); return; }
      state.rules.push({ id: 'r_' + Date.now(), title, cat: document.getElementById('rl_cat').value, xp: Number(document.getElementById('rl_xp').value) || 20, penalty: Number(document.getElementById('rl_pen').value) || 30 });
      saveState(); closeModal(); toast('Rule added!', 'xp'); nav('rules');
    },
    deleteRule: id => {
      const idx = state.rules.findIndex(r => r.id === id); if (idx < 0) return;
      const item = state.rules[idx]; state.rules.splice(idx, 1); saveState(); nav('rules');
      toast('Rule deleted', 'xp', () => { state.rules.splice(idx, 0, item); saveState(); nav('rules'); });
    },
    cycleRule: (iso, rid) => {
      const cur = state.ruleLogs?.[iso]?.[rid];
      setRuleStatus(iso, rid, cur === undefined ? true : cur === true ? false : undefined);
    },
    setRuleStatus, markAllRules: (iso, ok) => state.rules.forEach(r => setRuleStatus(iso, r.id, ok)),
    openRewardModal,
    saveReward: kind => {
      const title = document.getElementById('rw_t').value.trim(); if (!title) return;
      state.rewards.push({ id: 'rw_' + Date.now(), title, req: document.getElementById('rw_r').value.trim() || 'Milestone', kind, unlocked: false });
      saveState(); closeModal(); toast('Saved!', 'xp'); nav('rewards');
    },
    claimReward: id => { state.rewards = state.rewards.map(r => r.id === id ? Object.assign({}, r, { unlocked: true }) : r); saveState(); fireConfetti(); toast('Reward claimed! 🎉', 'win'); nav('rewards'); },
    deleteReward: id => {
      const idx = state.rewards.findIndex(r => r.id === id); if (idx < 0) return;
      const item = state.rewards[idx]; state.rewards.splice(idx, 1); saveState(); nav('rewards');
      toast('Removed', 'xp', () => { state.rewards.splice(idx, 0, item); saveState(); nav('rewards'); });
    },
    setJFilter: f => { ui.jFilter = f; renderJournal(document.getElementById('viewRoot')); },
    setJQuery: q => {
      ui.jQuery = q; const el = document.getElementById('jSearchInp'), pos = el ? el.selectionStart : null;
      renderJournal(document.getElementById('viewRoot'));
      const nxt = document.getElementById('jSearchInp'); if (nxt) { nxt.focus(); if (pos != null) try { nxt.setSelectionRange(pos, pos); } catch (_) {} }
    },
    exportCSV, exportJSON, restoreJSON,
    confirmClearAll: () => openModal(`<div class="modal-head"><h2><i class="fas fa-triangle-exclamation txt-loss"></i> Clear All Trades?</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <p class="txt-dim" style="font-size:.82rem;margin-bottom:14px">Clears all trades, imports, rule logs, day notes, pre-market plans, and resets bonus XP. Your rules &amp; targets stay intact.</p>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn loss-btn" onclick="TK.clearAllData()"><i class="fas fa-trash"></i> Clear Journal</button></div>`),
    clearAllData: async () => {
      state.trades = []; state.imports = []; state.ruleLogs = {}; state.dayNotes = {}; state.prePlans = {};
      state.xpBonus = 0; state.xpPenalty = 0; state.isDemo = false; ui.range = 'ALL'; ui.calMonth = null;
      saveState(state, true); closeModal(); nav('home');
      if (isCloudConfigured() && TK_API.token) {
        try { localStorage.setItem(PEND_KEY, '1'); } catch (e) {}
        const ok = await pushToCloud(false);
        if (ok) toast('Clean state synced to Google Sheets!', 'win');
      } else {
        toast('Started clean — demo data removed!', 'win');
      }
    },
    openSheetReview,
    inlineEdit: (tid, field, val) => {
      const t = state.trades.find(x => x.id === tid); if (!t) return;
      t[field] = val; saveState();
      if (field === 'decision' && ['Impulsive', 'FOMO', 'Revenge'].includes(val) && (!t.mistake || t.mistake === 'None')) {
        toast(`Tagged "${val}" — review in Mistake Coach anytime`, 'xp');
      }
    },
    applySheetBulk: importId => {
      const imp = state.imports.find(x => x.id === importId); if (!imp) return;
      const dec = document.getElementById('sr_dec')?.value || '';
      const mis = document.getElementById('sr_mis')?.value || '';
      const grd = document.getElementById('sr_grd')?.value || '';
      const mood = document.getElementById('sr_mood')?.value || '';
      const rsn = (document.getElementById('sr_rsn')?.value || '').trim();
      if (!dec && !mis && !grd && !mood && !rsn) { toast('Pick at least one field to apply', 'loss'); return; }
      const list = getSheetTrades(imp);
      list.forEach(t => {
        if (dec) t.decision = dec;
        if (mis) t.mistake = mis;
        if (grd) t.grade = grd;
        if (mood) t.mood = mood;
        if (rsn) t.reason = rsn;
      });
      saveState(); toast(`Updated all ${list.length} trades in sheet!`, 'win');
      openSheetReview(importId);
    },
    deleteImportSheet: importId => {
      const imp = state.imports.find(x => x.id === importId); if (!imp) return;
      const removedTrades = getSheetTrades(imp);
      const removedIds = new Set(removedTrades.map(t => t.id));
      const oldIdx = state.imports.findIndex(x => x.id === importId);
      state.imports = state.imports.filter(x => x.id !== importId);
      state.trades = state.trades.filter(t => !removedIds.has(t.id));
      saveState(); nav(ui.view);
      toast(`Deleted sheet (${removedTrades.length} trades)`, 'xp', () => {
        state.imports.splice(oldIdx, 0, imp);
        state.trades = state.trades.concat(removedTrades);
        saveState(); nav(ui.view); toast('Sheet restored!', 'win');
      });
    },
    pickDecision: (val, btn) => {
      const inp = document.getElementById('tm_decision'); if (inp) inp.value = val;
      document.querySelectorAll('#tm_dec_pills .dec-pill').forEach(b => b.classList.remove('on'));
      if (btn) btn.classList.add('on');
    },
    toggleSelectOne: (id, checked) => { if (checked) ui.selectedIds[id] = true; else delete ui.selectedIds[id]; renderJournal(document.getElementById('viewRoot')); },
    toggleSelectAll: checked => {
      ui.selectedIds = {};
      if (checked) {
        const q = (ui.jQuery || ui.search || '').trim().toLowerCase();
        state.trades.forEach(t => {
          if (ui.jFilter === 'win' && t.pnl <= 0) return;
          if (ui.jFilter === 'loss' && t.pnl >= 0) return;
          if (ui.jFilter === 'review' && !isUnreviewed(t)) return;
          if (ui.jFilter === 'impulsive' && !['Impulsive','FOMO','Revenge','Boredom'].includes(t.decision) && (!t.mistake || t.mistake === 'None')) return;
          if (['CE','PE','SELL'].includes(ui.jFilter) && (ui.jFilter === 'SELL' ? t.side !== 'SELL' : t.optType !== ui.jFilter)) return;
          if (q && ![t.symbol,t.setup,t.grade,t.mood,t.decision,t.mistake,t.reason,t.notes,t.optType,t.side,t.date,t.source].join(' ').toLowerCase().includes(q)) return;
          ui.selectedIds[t.id] = true;
        });
      }
      renderJournal(document.getElementById('viewRoot'));
    },
    clearSelection: () => { ui.selectedIds = {}; renderJournal(document.getElementById('viewRoot')); },
    applyJournalBulk: () => {
      const ids = Object.keys(ui.selectedIds).filter(id => ui.selectedIds[id]);
      const dec = document.getElementById('jb_dec')?.value || '';
      const mis = document.getElementById('jb_mis')?.value || '';
      const grd = document.getElementById('jb_grd')?.value || '';
      const mood = document.getElementById('jb_mood')?.value || '';
      const rsn = (document.getElementById('jb_rsn')?.value || '').trim();
      if (!dec && !mis && !grd && !mood && !rsn) { toast('Pick at least one field', 'loss'); return; }
      let n = 0;
      state.trades.forEach(t => {
        if (!ui.selectedIds[t.id]) return;
        if (dec) t.decision = dec;
        if (mis) t.mistake = mis;
        if (grd) t.grade = grd;
        if (mood) t.mood = mood;
        if (rsn) t.reason = rsn;
        n++;
      });
      ui.selectedIds = {}; saveState(); toast(`Bulk updated ${n} trade(s)!`, 'win'); nav('journal');
    },
    deleteSelectedTrades: () => {
      const ids = new Set(Object.keys(ui.selectedIds).filter(id => ui.selectedIds[id]));
      if (!ids.size) return;
      const removed = state.trades.filter(t => ids.has(t.id));
      state.trades = state.trades.filter(t => !ids.has(t.id));
      ui.selectedIds = {}; saveState(); nav('journal');
      toast(`Deleted ${removed.length} trade(s)`, 'xp', () => { state.trades = state.trades.concat(removed); saveState(); nav('journal'); toast('Restored!', 'win'); });
    },
    openSyncModal,
    pushNow: async () => { await pushToCloud(false); openSyncModal(); },
    pullNow: async () => { await pullFromCloud(false); openSyncModal(); },
    saveScriptUrl: async () => {
      const v = (document.getElementById('sy_url')?.value || '').trim().split('?')[0];
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/i.test(v)) {
        openSyncModal('URL must be the deployed Web App URL ending in /exec (not /edit or /dev).');
        return;
      }
      localStorage.setItem(URL_KEY, v);
      let err = '';
      try {
        const res = await TK_API.ping();
        if (res && res.success) toast('Connected! Sheet & Drive folder ready.', 'win');
        else err = (res && res.error) || 'Unexpected response from Apps Script';
      } catch (e) { err = e.message || 'Failed to fetch'; }
      refreshSyncBadge(); openSyncModal(err);
    },
    disconnectCloud: () => { [URL_KEY, TOKEN_KEY, TOKEN_AT_KEY, REV_KEY, PEND_KEY].forEach(k => localStorage.removeItem(k)); refreshSyncBadge(); openSyncModal(); toast('Switched to Local Mode', 'xp'); },
    cloudLogin: async () => {
      const u = (document.getElementById('sy_user')?.value || '').trim().toLowerCase(), p = (document.getElementById('sy_pw')?.value || '').trim();
      if (!u || !p) { toast('Enter username & password', 'loss'); return; }
      try {
        const res = await TK_API.loginAndGetAll(u, p);
        if (!res || !res.valid) { openSyncModal((res && res.error) || 'Invalid username or password'); return; }
        TK_API.setToken(res.token); localStorage.setItem(USER_KEY, res.username || u);
        if (res.rev != null) localStorage.setItem(REV_KEY, String(res.rev));
        const parsed = deserializeChunkedData(res.data);
        if (parsed) {
          state = parsed; saveState(state, true);
        } else {
          if (state.isDemo) {
            state.trades = []; state.imports = []; state.ruleLogs = {}; state.dayNotes = {}; state.prePlans = {};
            state.xpBonus = 0; state.xpPenalty = 0; state.isDemo = false;
          }
          saveState(state, true);
          await pushToCloud(true);
        }
        refreshSyncBadge(); fireConfetti(); toast(res.created ? 'Admin created & synced!' : 'Signed in & synced!', 'win'); closeModal(); nav(ui.view);
      } catch (e) { openSyncModal(e.message || 'Failed to fetch'); }
    },
    cloudLogout: async () => { try { await TK_API.logout(); } catch (e) {} TK_API.clearToken(); localStorage.removeItem(USER_KEY); localStorage.removeItem(PEND_KEY); refreshSyncBadge(); openSyncModal(); }
  };

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('globalSearch')?.focus(); }
    if (e.key === 'Escape') { closeModal(); closeDayDrawer(); toggleMoreSheet(false); document.getElementById('imgModal')?.classList.remove('show'); }
  });
  let _lastAutoPull = 0;
  function autoSyncPull(force) {
    if (!isCloudConfigured() || !TK_API.token || navigator.onLine === false) return;
    if (document.visibilityState === 'hidden') return;
    if (!force && Date.now() - _lastAutoPull < 12000) return;
    // Never overwrite cloud with demo data; always pull first!
    if (localStorage.getItem(PEND_KEY) === '1' && !state.isDemo) { pushToCloud(true); return; }
    _lastAutoPull = Date.now();
    pullFromCloud(true);
  }
  window.addEventListener('online', () => {
    if (isCloudConfigured() && TK_API.token) {
      if (localStorage.getItem(PEND_KEY) === '1' && !state.isDemo) pushToCloud(true);
      else autoSyncPull(true);
    }
  });
  window.addEventListener('focus', () => autoSyncPull(false));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoSyncPull(false); });
  setInterval(() => autoSyncPull(false), 25000);
  setInterval(() => {
    if (ui.kotak.connected && state.settings && state.settings.kotakAutoPoll && document.visibilityState === 'visible' && navigator.onLine !== false && isMarketHoursIST()) {
      syncKotakTrades(true);
    }
    if (ui.movers.auto2m && ui.view === 'movers' && isCloudConfigured() && TK_API.token && document.visibilityState === 'visible' && navigator.onLine !== false && isMarketHoursIST()) {
      fetchIndexMovers(true);
    }
  }, 120000);
  setInterval(() => {
    if (ui.market.auto15m && isCloudConfigured() && TK_API.token && document.visibilityState === 'visible' && navigator.onLine !== false && isMarketHoursIST()) {
      const s = getIstSlotNow();
      if (s.slot !== ui.market.lastAutoSlot && s.secIntoSlot >= 20) {
        ui.market.lastAutoSlot = s.slot;
        fetchMarketPulse(true);
      }
    }
  }, 60 * 1000);

  // Bloomberg-style desk keyboard shortcuts (ignored when typing in inputs)
  window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === '1') nav('home');
    else if (k === '2') nav('market');
    else if (k === '3') nav('movers');
    else if (k === '4') nav('calendar');
    else if (k === '5') nav('analytics');
    else if (k === 'r' || k === 'R') {
      if (ui.view === 'market') fetchMarketPulse(false);
      else if (ui.view === 'movers') fetchIndexMovers(false);
    } else if (k === 'n' || k === 'N') openTradeModal();
    else if (k === 'p' || k === 'P') nav('paper');
    else if (k === 'g' || k === 'G') openTradeGateModal();
    else if (k === 'c' || k === 'C') openCalcModal();
    else if (k === 't' || k === 'T') toggleTheme();
    else if (k === '?') openHotkeysModal();
  });

  if (state.theme === 'light') document.body.classList.add('light');
  updateLiveDocTitle();
  const _initRoute = getRouteFromHash();
  if (_initRoute.view === 'market' && _initRoute.sub) ui.market.underlying = _initRoute.sub;
  if (_initRoute.view === 'movers' && _initRoute.sub) ui.movers.index = _initRoute.sub;
  window.addEventListener('hashchange', () => {
    const r = getRouteFromHash();
    if (r.view === 'market' && r.sub) ui.market.underlying = r.sub;
    if (r.view === 'movers' && r.sub) ui.movers.index = r.sub;
    if (r.view !== ui.view) nav(r.view, { fromHash: true });
  });
  nav(_initRoute.view, { replace: true }); refreshSyncBadge();
  // Silent weekly NSE holiday refresh via Apps Script (never blocks boot)
  if (isCloudConfigured() && navigator.onLine !== false) {
    const _lastHolTry = Number(localStorage.getItem(HOL_AUTO_KEY) || '0');
    if (Date.now() - _lastHolTry > 7 * 24 * 3600 * 1000) {
      setTimeout(() => fetchNseHolidays(true, false), 3500);
    }
  }
  if (isCloudConfigured() && TK_API.token) {
    maybeRefreshToken();
    refreshKotakStatus(false);
    if (localStorage.getItem(PEND_KEY) === '1' && !state.isDemo) {
      pushToCloud(true).then(ok => { if (ok) pullFromCloud(true, true); });
    } else {
      setSyncUI('saving', 'Syncing…');
      pullFromCloud(true, true);
    }
  }
})();
