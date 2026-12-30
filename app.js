/* TradeKeep — Complete Trading Journal, Excel Analyzer, Targets, Rules & Gamification Engine */
(function () {
  'use strict';

  const STORE_KEY = 'tk_state_v1';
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
    { id: 'r5', title: 'Stop trading at daily max loss (-₹3,000)', cat: 'Risk', xp: 30, penalty: 50 },
    { id: 'r6', title: 'Avoid lunch chop (12:00–1:30 PM)', cat: 'Timing', xp: 15, penalty: 20 }
  ];

  const DEFAULT_REWARDS = [
    { id: 'rw1', title: 'Specialty coffee treat', req: '3-day rule streak', kind: 'reward', xpCost: 0, unlocked: false },
    { id: 'rw2', title: 'Weekend dinner out', req: '7-day rule streak', kind: 'reward', xpCost: 0, unlocked: false },
    { id: 'rw3', title: 'New trading book / monitor upgrade', req: 'Hit Level 5 (Risk Master)', kind: 'reward', xpCost: 0, unlocked: false },
    { id: 'rw4', title: 'Break Max Loss rule → Sit out next session', req: 'Penalty rule', kind: 'penalty' },
    { id: 'rw5', title: 'Overtrade (>3 trades) → 30 min replay review', req: 'Penalty rule', kind: 'penalty' }
  ];

  const ui = {
    view: 'home',
    range: 'ALL',
    calMonth: null,
    ruleDate: localDay(),
    jFilter: 'all',
    jQuery: '',
    search: '',
    pendingRows: null,
    pendingHeaders: [],
    pendingFileName: '',
    charts: {},
    sim: { capital: 200000, riskPct: 1.5, winRate: 56, rr: 1.8, tradesPerDay: 2, holidays: 15 },
    targetEditYear: null
  };

  let state = loadState();

  /* ===================== Utilities ===================== */
  function localDay(d) {
    const dt = d ? new Date(d) : new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
  function fmtINR(n, sign) {
    const v = Number(n) || 0;
    const abs = Math.abs(Math.round(v)).toLocaleString('en-IN');
    if (v < 0) return `-₹${abs}`;
    if (v > 0 && sign) return `+₹${abs}`;
    return `₹${abs}`;
  }
  function fmtShortINR(n) {
    const v = Number(n) || 0;
    const s = v < 0 ? '-' : '';
    const a = Math.abs(v);
    if (a >= 10000000) return `${s}₹${(a / 10000000).toFixed(2)}Cr`;
    if (a >= 100000) return `${s}₹${(a / 100000).toFixed(2)}L`;
    if (a >= 1000) return `${s}₹${(a / 1000).toFixed(1)}k`;
    return `${s}₹${Math.round(a)}`;
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function parseTimeMins(t) {
    if (!t) return null;
    const m = String(t).trim().match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
    if (!m) return null;
    let hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    const ap = (m[3] || '').toUpperCase();
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    return hh * 60 + mm;
  }
  function getTimeSlot(timeStr) {
    const mins = parseTimeMins(timeStr);
    if (mins == null) return { id: 'unk', label: 'Unknown', desc: 'No time logged' };
    for (const s of TIME_SLOTS) {
      if (mins >= s.start && mins < s.end) return s;
    }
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
  function isWeekday(iso) {
    const d = new Date(iso + 'T00:00:00');
    const wd = d.getDay();
    return wd !== 0 && wd !== 6;
  }
  function countWeekdays(startDate, endDate) {
    const s = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const e = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    if (e < s) return 0;
    let cnt = 0;
    const cur = new Date(s);
    while (cur <= e) {
      const wd = cur.getDay();
      if (wd !== 0 && wd !== 6) cnt++;
      cur.setDate(cur.getDate() + 1);
    }
    return cnt;
  }
  function yearTradingDays(year, holidays) {
    const h = Math.max(0, Number(holidays) || 0);
    const yStart = new Date(year, 0, 1);
    const yEnd = new Date(year, 11, 31);
    const totalRaw = countWeekdays(yStart, yEnd);
    const total = Math.max(1, totalRaw - h);
    const today = new Date();
    const curYear = today.getFullYear();
    let remaining = 0;
    if (year > curYear) remaining = total;
    else if (year < curYear) remaining = 0;
    else {
      const remRaw = countWeekdays(today, yEnd);
      const frac = totalRaw ? remRaw / totalRaw : 0;
      remaining = Math.max(0, Math.round(remRaw - h * frac));
    }
    return { total, remaining, elapsed: Math.max(0, total - remaining), totalRaw };
  }

  /* ===================== Demo Data & State ===================== */
  function buildDemoState() {
    const curYear = new Date().getFullYear();
    const trades = [];
    const ruleLogs = {};
    const dayNotes = {};
    const moods = {
      calm: { mood: 'Calm', label: 'Followed plan calmly' },
      conf: { mood: 'Confident', label: 'Clean breakout confirmation' },
      fomo: { mood: 'FOMO', label: 'Chased candle late' },
      rev: { mood: 'Revenge', label: 'Tried to recover morning loss' }
    };
    const setups = ['ORB Breakout', 'VWAP Pullback', 'PDH/PDL Reversal', 'Support Bounce', 'Trend Continuation'];
    const patterns = [
      // Deterministic realistic edge: PE Buying strong, 09:15–10:30 Golden Hour, 12:00–13:30 chop weak
      { sym: 'NIFTY 24800 PE', opt: 'PE', time: '09:28', pnl: 4650, setup: 'PDH/PDL Reversal', mood: 'calm', ok: true },
      { sym: 'BANKNIFTY 52400 PE', opt: 'PE', time: '09:52', pnl: 3820, setup: 'VWAP Pullback', mood: 'conf', ok: true },
      { sym: 'NIFTY 24900 CE', opt: 'CE', time: '12:38', pnl: -2150, setup: 'ORB Breakout', mood: 'fomo', ok: false },
      { sym: 'NIFTY 24650 PE', opt: 'PE', time: '10:08', pnl: 2940, setup: 'Trend Continuation', mood: 'calm', ok: true },
      { sym: 'BANKNIFTY 52100 CE', opt: 'CE', time: '09:36', pnl: 2280, setup: 'ORB Breakout', mood: 'conf', ok: true },
      { sym: 'FINNIFTY 23600 CE', opt: 'CE', time: '12:55', pnl: -1890, setup: 'Support Bounce', mood: 'fomo', ok: false },
      { sym: 'NIFTY 24700 PE', opt: 'PE', time: '13:48', pnl: 3150, setup: 'VWAP Pullback', mood: 'calm', ok: true },
      { sym: 'NIFTY 24750 CE', opt: 'CE', time: '14:46', pnl: -1420, setup: 'ORB Breakout', mood: 'rev', ok: false },
      { sym: 'BANKNIFTY 52600 PE', opt: 'PE', time: '09:22', pnl: 5400, setup: 'PDH/PDL Reversal', mood: 'conf', ok: true },
      { sym: 'NIFTY 24850 CE', opt: 'CE', time: '10:44', pnl: 1640, setup: 'Support Bounce', mood: 'calm', ok: true }
    ];

    // Walk back 56 calendar days, creating trades on Mon–Fri
    let tid = 1;
    let pIdx = 0;
    const today = new Date();
    const dates = [];
    for (let i = 48; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      if (d.getDay() !== 0 && d.getDay() !== 6) dates.push(localDay(d));
    }

    dates.forEach((iso, idx) => {
      const count = (idx % 4 === 0) ? 2 : (idx % 7 === 0 ? 3 : 1);
      const dayGood = idx >= dates.length - 6 || (idx % 3 !== 1);
      for (let k = 0; k < count; k++) {
        const base = patterns[(pIdx++) % patterns.length];
        let pnl = base.pnl + ((idx * 173 + k * 91) % 700) - 350;
        let mood = base.mood;
        let followed = dayGood ? true : base.ok;
        if (idx >= dates.length - 5) {
          pnl = k === 0 ? Math.abs(pnl) : Math.round(pnl * 0.55);
          mood = k === 0 ? 'calm' : 'conf';
          followed = true;
        }
        const qty = base.sym.startsWith('BANKNIFTY') ? 30 : base.sym.startsWith('FINNIFTY') ? 65 : 75;
        const entry = 120 + ((idx * 19 + k * 13) % 140);
        const exit = Math.max(5, Math.round((entry + pnl / qty) * 100) / 100);
        const charges = Math.round(55 + (qty * 0.4));
        const net = Math.round((exit - entry) * qty - charges);
        trades.push({
          id: 't_demo_' + (tid++),
          date: iso,
          time: base.time,
          symbol: base.sym,
          optType: base.opt,
          side: 'BUY',
          qty,
          entry,
          exit,
          charges,
          pnl: net,
          setup: setups[(idx + k) % setups.length],
          mood: mood === 'conf' ? 'Confident' : mood === 'calm' ? 'Calm' : mood === 'fomo' ? 'FOMO' : 'Revenge',
          notes: followed ? 'Executed cleanly with SL in system.' : 'Entered impatiently outside golden zone.',
          rulesFollowed: followed ? ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'] : ['r1'],
          source: 'demo'
        });
      }
      ruleLogs[iso] = {};
      DEFAULT_RULES.forEach((r, ri) => {
        if (idx >= dates.length - 6) ruleLogs[iso][r.id] = true; // Active 6-day streak!
        else ruleLogs[iso][r.id] = dayGood ? true : (ri % 2 === 0);
      });
      if (idx >= dates.length - 3) {
        dayNotes[iso] = {
          mood: 'Calm',
          note: 'Respected morning momentum and avoided lunch chop. Locked profits cleanly.'
        };
      } else if (!dayGood) {
        dayNotes[iso] = {
          mood: 'FOMO',
          note: 'Forced a trade during 12:30 PM sideways range. Review before next session.'
        };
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
      trades,
      rules: DEFAULT_RULES.map(r => Object.assign({}, r)),
      ruleLogs,
      dayNotes,
      targets,
      rewards: DEFAULT_REWARDS.map(r => Object.assign({}, r)),
      imports: [
        { id: 'imp_demo', name: 'Demo_NIFTY_Options_Sample.xlsx', at: new Date().toISOString(), rows: trades.length, pnl: trades.reduce((s, t) => s + t.pnl, 0) }
      ],
      xpBonus: 180,
      xpPenalty: 0,
      theme: 'dark',
      dailyMaxLoss: 3000,
      isDemo: true
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.trades)) return parsed;
      }
    } catch (e) {}
    const demo = buildDemoState();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(demo)); } catch (e) {}
    return demo;
  }
  function saveState(next, skipCloud) {
    if (next) state = next;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
    if (!skipCloud) scheduleCloudPush();
  }

  /* ===================== Cloud Sync (Google Sheets + Drive — Homekeep Pattern) ===================== */
  const DEFAULT_APPS_SCRIPT_URL = ''; // Paste your deployed TradeKeep Apps Script Web App URL here (or set it in-app via the Sync button!)
  const URL_KEY = 'tk_script_url';
  const TOKEN_KEY = 'tk_token';
  const USER_KEY = 'tk_user';
  const REV_KEY = 'tk_store_rev';
  const PEND_KEY = 'tk_pending_sync';

  function getScriptUrl() {
    try { return (localStorage.getItem(URL_KEY) || DEFAULT_APPS_SCRIPT_URL || '').trim(); } catch (e) { return DEFAULT_APPS_SCRIPT_URL; }
  }
  function isCloudConfigured() { return /^https:\/\/script\.google\.com\//.test(getScriptUrl()); }
  const TK_API = {
    get token() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } },
    setToken(t) { try { localStorage.setItem(TOKEN_KEY, t || ''); } catch (e) {} },
    clearToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} },
    async call(action, params, postBody, timeoutMs) {
      const base = getScriptUrl();
      if (!base) throw new Error('No Apps Script URL configured');
      const url = new URL(base);
      url.searchParams.set('action', action);
      if (this.token) url.searchParams.set('token', this.token);
      if (params) Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));
      const opts = { redirect: 'follow' };
      if (postBody) { opts.method = 'POST'; opts.headers = { 'Content-Type': 'text/plain' }; opts.body = JSON.stringify(postBody); }
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 35000) : null;
      if (ctrl) opts.signal = ctrl.signal;
      try {
        const resp = await fetch(url.toString(), opts);
        return await resp.json();
      } finally { if (timer) clearTimeout(timer); }
    },
    ping() { return this.call('ping', null, null, 15000); },
    loginAndGetAll(u, p) { return this.call('loginAndGetAll', null, { username: u, password: p }, 45000); },
    refreshToken() { return this.call('refreshToken', null, { token: this.token }, 15000); },
    logout() { return this.token ? this.call('logout', null, { token: this.token }, 8000) : Promise.resolve({ success: true }); },
    getAll(ifRev) { return this.call('getAll', (ifRev != null && ifRev !== '') ? { ifRev: String(ifRev) } : null, null, 35000); },
    setKey(key, value) { return this.call('setKey', null, { key, value }, 45000); },
    uploadFile(payload) { return this.call('uploadFile', null, payload, 90000); },
    getFile(fileId) { return this.call('getFile', { fileId }, null, 45000); }
  };

  let _pushTimer = null;
  let _syncStatus = 'local'; // local | synced | saving | error
  function setSyncUI(status, text) {
    _syncStatus = status;
    const dot = document.getElementById('topSyncDot');
    const lbl = document.getElementById('topSyncLbl');
    if (dot) dot.className = 's-dot ' + status;
    if (lbl) lbl.textContent = text || (status === 'synced' ? 'Synced' : status === 'saving' ? 'Saving…' : status === 'error' ? 'Pending' : 'Local');
  }
  function refreshSyncBadge() {
    if (!isCloudConfigured()) { setSyncUI('local', 'Local'); return; }
    if (!TK_API.token) { setSyncUI('error', 'Sign in'); return; }
    const pend = localStorage.getItem(PEND_KEY) === '1';
    if (pend) setSyncUI('error', 'Pending');
    else setSyncUI('synced', 'Synced');
  }
  function scheduleCloudPush() {
    if (!isCloudConfigured() || !TK_API.token) { refreshSyncBadge(); return; }
    try { localStorage.setItem(PEND_KEY, '1'); } catch (e) {}
    setSyncUI('saving', 'Saving…');
    clearTimeout(_pushTimer);
    _pushTimer = setTimeout(() => pushToCloud(true), 1200);
  }
  async function pushToCloud(silent) {
    if (!isCloudConfigured() || !TK_API.token) { if (!silent) openSyncModal(); return false; }
    if (navigator.onLine === false) { setSyncUI('error', 'Offline'); return false; }
    setSyncUI('saving', 'Saving…');
    try {
      const res = await TK_API.setKey('tk_state', JSON.stringify(state));
      if (res && res.success) {
        if (res.rev != null) try { localStorage.setItem(REV_KEY, String(res.rev)); } catch (e) {}
        try { localStorage.removeItem(PEND_KEY); } catch (e) {}
        setSyncUI('synced', 'Synced');
        if (!silent) toast('Pushed to Google Sheets!', 'win');
        return true;
      }
      if (res && /unauthorized/i.test(res.error || '')) {
        TK_API.clearToken();
        setSyncUI('error', 'Sign in');
        if (!silent) toast('Session expired — please sign in again', 'loss');
        return false;
      }
      throw new Error((res && res.error) || 'Sync failed');
    } catch (e) {
      setSyncUI('error', 'Pending');
      if (!silent) toast('Sync paused: ' + (e.message || 'network error'), 'loss');
      return false;
    }
  }
  async function pullFromCloud(silent) {
    if (!isCloudConfigured() || !TK_API.token) { if (!silent) openSyncModal(); return false; }
    const ifRev = silent ? (localStorage.getItem(REV_KEY) || '') : '';
    try {
      const res = await TK_API.getAll(ifRev);
      if (res && res.unchanged) { refreshSyncBadge(); if (!silent) toast('Already up to date!', 'win'); return true; }
      if (res && res.success && res.data) {
        if (res.rev != null) try { localStorage.setItem(REV_KEY, String(res.rev)); } catch (e) {}
        if (res.data.tk_state) {
          const parsed = typeof res.data.tk_state === 'string' ? JSON.parse(res.data.tk_state) : res.data.tk_state;
          if (parsed && Array.isArray(parsed.trades)) {
            state = parsed;
            saveState(state, true);
            try { localStorage.removeItem(PEND_KEY); } catch (e) {}
            if (state.theme === 'light') document.body.classList.add('light'); else document.body.classList.remove('light');
            nav(ui.view);
            setSyncUI('synced', 'Synced');
            if (!silent) toast('Pulled latest journal from Google Sheets!', 'win');
            return true;
          }
        }
        setSyncUI('synced', 'Synced');
        if (!silent) toast('Cloud sheet is empty — click Push Local → Cloud first', 'xp');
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
  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(bin);
  }
  async function downloadDriveFile(fileId, fileName) {
    if (!isCloudConfigured() || !TK_API.token) { toast('Sign in to Cloud Sync first', 'loss'); return; }
    toast('Fetching file from Google Drive…', 'xp');
    try {
      const res = await TK_API.getFile(fileId);
      if (!res || !res.success || !res.base64) throw new Error((res && res.error) || 'Failed');
      const bin = atob(res.base64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([arr], { type: res.mimeType || 'application/octet-stream' }));
      a.download = fileName || res.name || 'TradeKeep_sheet';
      a.click();
      toast('Downloaded from Drive!', 'win');
    } catch (e) { toast('Drive download failed: ' + (e.message || 'error'), 'loss'); }
  }
  function openSyncModal() {
    const url = getScriptUrl();
    const user = localStorage.getItem(USER_KEY) || '';
    const rev = localStorage.getItem(REV_KEY) || '0';
    const pend = localStorage.getItem(PEND_KEY) === '1';
    const driveCnt = (state.imports || []).filter(i => i.driveFileId).length;
    const connected = isCloudConfigured() && !!TK_API.token;
    openModal(`
      <div class="modal-head">
        <h2><i class="fas fa-cloud txt-win"></i> Google Sheets &amp; Drive Sync</h2>
        <button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button>
      </div>
      <p class="txt-dim" style="font-size:.78rem;margin-bottom:14px">Works just like Homekeep — connect your own deployed <code>app-script.gs</code> Web App URL to sync trades, rules, targets &amp; XP to Google Sheets and archive uploaded Excel/CSV files privately in Google Drive.</p>
      <div class="fg">
        <label>Apps Script Web App URL</label>
        <input id="sy_url" type="url" value="${esc(url)}" placeholder="https://script.google.com/macros/s/.../exec">
      </div>
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
        <button type="button" class="btn sm" onclick="TK.saveScriptUrl()"><i class="fas fa-link"></i> Save &amp; Test URL</button>
        ${url ? `<button type="button" class="btn sm loss-btn" onclick="TK.disconnectCloud()"><i class="fas fa-unlink"></i> Use Local Only</button>` : ''}
      </div>
      ${isCloudConfigured() ? (connected ? `
        <div class="card" style="background:var(--t-win);border-color:rgba(var(--win-rgb),.4);padding:14px;margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div><b class="txt-win"><i class="fas fa-circle-check"></i> Connected as ${esc(user || 'Trader')}</b><div class="txt-dim" style="font-size:.72rem;margin-top:2px">Sheet rev #${esc(rev)} · ${driveCnt} sheet${driveCnt === 1 ? '' : 's'} archived in Drive ${pend ? '· <b class="txt-amber">Pending changes</b>' : ''}</div></div>
            <button type="button" class="btn sm loss-btn" onclick="TK.cloudLogout()">Sign Out</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn win-btn sm" onclick="TK.pushNow()"><i class="fas fa-cloud-arrow-up"></i> Push Local → Cloud</button>
          <button type="button" class="btn sm" onclick="TK.pullNow()"><i class="fas fa-cloud-arrow-down"></i> Pull Cloud → Local</button>
        </div>
      ` : `
        <div style="border-top:1px solid var(--line);padding-top:14px">
          <p class="txt-dim" style="font-size:.74rem;margin-bottom:10px">First login automatically creates your admin account (salted SHA-256 hash in your sheet's <b>Users</b> tab).</p>
          <div class="frow">
            <div class="fg"><label>Username</label><input id="sy_user" placeholder="e.g. deepak" autocomplete="username"></div>
            <div class="fg"><label>Password</label><input id="sy_pw" type="password" placeholder="••••••" autocomplete="current-password"></div>
          </div>
          <button type="button" class="btn prim" style="width:100%" onclick="TK.cloudLogin()"><i class="fas fa-lock-open"></i> Sign In &amp; Sync</button>
        </div>
      `) : `
        <div class="ins-item" style="margin-top:4px">
          <span class="ico sm amber"><i class="fas fa-circle-info"></i></span>
          <div><b>Currently running in Local Mode</b><span>Paste <code>tradekeep/app-script.gs</code> into a new Google Apps Script project and deploy as Web App (no Sheet/Folder IDs needed — it auto-creates <b>TradeKeep Data</b> &amp; <b>TradeKeep Files</b> in your Drive!). Then paste the Web App URL above.</span></div>
        </div>
      `}
    `);
  }

  /* ===================== Core Stats & Analytics ===================== */
  function filterTradesByRange(list, range) {
    if (!range || range === 'ALL') return list.slice();
    const days = range === '7D' ? 7 : range === '30D' ? 30 : range === '90D' ? 90 : 365;
    const cut = Date.now() - days * 86400000;
    return list.filter(t => new Date(t.date + 'T00:00:00').getTime() >= cut);
  }
  function groupByDay(trades) {
    const map = {};
    trades.forEach(t => {
      if (!map[t.date]) map[t.date] = { date: t.date, pnl: 0, trades: [] };
      map[t.date].pnl += Number(t.pnl) || 0;
      map[t.date].trades.push(t);
    });
    return map;
  }
  function calcStats(trades) {
    const n = trades.length;
    if (!n) return { n: 0, net: 0, wins: 0, losses: 0, wr: 0, pf: 0, avgWin: 0, avgLoss: 0, expectancy: 0, maxDD: 0, bestDay: null, worstDay: null, days: 0, greenDays: 0 };
    let net = 0, grossWin = 0, grossLoss = 0, wins = 0, losses = 0;
    trades.forEach(t => {
      const p = Number(t.pnl) || 0;
      net += p;
      if (p > 0) { wins++; grossWin += p; }
      else if (p < 0) { losses++; grossLoss += Math.abs(p); }
    });
    const wr = (wins / n) * 100;
    const pf = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 9.99 : 0);
    const avgWin = wins ? grossWin / wins : 0;
    const avgLoss = losses ? grossLoss / losses : 0;
    const expectancy = (wr / 100) * avgWin - (1 - wr / 100) * avgLoss;

    const byDay = Object.values(groupByDay(trades)).sort((a, b) => a.date.localeCompare(b.date));
    let eq = 0, peak = 0, maxDD = 0, bestDay = null, worstDay = null, greenDays = 0;
    byDay.forEach(d => {
      eq += d.pnl;
      if (eq > peak) peak = eq;
      if (peak - eq > maxDD) maxDD = peak - eq;
      if (d.pnl > 0) greenDays++;
      if (!bestDay || d.pnl > bestDay.pnl) bestDay = d;
      if (!worstDay || d.pnl < worstDay.pnl) worstDay = d;
    });
    return { n, net, wins, losses, wr, pf, avgWin, avgLoss, expectancy, maxDD, bestDay, worstDay, days: byDay.length, greenDays };
  }

  function calcCePe(trades) {
    const ce = trades.filter(t => t.optType === 'CE');
    const pe = trades.filter(t => t.optType === 'PE');
    const ceS = calcStats(ce), peS = calcStats(pe);
    let winner = null;
    if (ceS.n && peS.n) {
      winner = peS.net > ceS.net ? 'PE' : ceS.net > peS.net ? 'CE' : (peS.wr >= ceS.wr ? 'PE' : 'CE');
    } else if (peS.n) winner = 'PE';
    else if (ceS.n) winner = 'CE';
    return { ce: ceS, pe: peS, winner };
  }

  function calcTimeSlots(trades) {
    const buckets = TIME_SLOTS.map(s => ({ id: s.id, label: s.label, desc: s.desc, trades: [] }));
    trades.forEach(t => {
      const slot = getTimeSlot(t.time);
      const b = buckets.find(x => x.id === slot.id);
      if (b) b.trades.push(t);
    });
    return buckets.map(b => Object.assign({}, b, calcStats(b.trades)));
  }

  function calcDow(trades) {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const map = [1, 2, 3, 4, 5].map(i => ({ dow: i, name: names[i], trades: [] }));
    trades.forEach(t => {
      const wd = new Date(t.date + 'T00:00:00').getDay();
      const row = map.find(x => x.dow === wd);
      if (row) row.trades.push(t);
    });
    return map.map(m => Object.assign({}, m, calcStats(m.trades)));
  }

  function isDayAllRules(iso) {
    const rules = state.rules || [];
    if (!rules.length) return false;
    const log = (state.ruleLogs && state.ruleLogs[iso]) || {};
    return rules.every(r => log[r.id] === true);
  }
  function calcRuleStreak(ruleId) {
    const days = Object.keys(state.ruleLogs || {}).sort();
    let cur = 0, best = 0, run = 0, followed = 0, total = 0;
    days.forEach(d => {
      const v = state.ruleLogs[d][ruleId];
      if (v === undefined) return;
      total++;
      if (v) { followed++; run++; if (run > best) best = run; }
      else run = 0;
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
    days.forEach(d => {
      if (isDayAllRules(d)) { run++; if (run > best) best = run; }
      else run = 0;
    });
    for (let i = days.length - 1; i >= 0; i--) {
      if (isDayAllRules(days[i])) cur++; else break;
    }
    return { cur, best };
  }
  function calcRuleImpact(trades, ruleId) {
    const byDay = groupByDay(trades);
    let okSum = 0, okCnt = 0, noSum = 0, noCnt = 0;
    Object.keys(byDay).forEach(iso => {
      const log = (state.ruleLogs && state.ruleLogs[iso]) || {};
      const val = ruleId ? log[ruleId] : isDayAllRules(iso);
      if (val === undefined) return;
      if (val) { okSum += byDay[iso].pnl; okCnt++; }
      else { noSum += byDay[iso].pnl; noCnt++; }
    });
    return {
      okCnt, okSum, okAvg: okCnt ? okSum / okCnt : 0,
      noCnt, noSum, noAvg: noCnt ? noSum / noCnt : 0
    };
  }

  /* ===================== Gamification Engine ===================== */
  function calcXP() {
    let xp = state.xpBonus || 0;
    const tradeCount = state.trades.length;
    xp += tradeCount * 15; // Logging reward
    const noted = state.trades.filter(t => (t.notes || '').trim().length > 6).length;
    xp += noted * 10;
    const allDays = Object.keys(state.ruleLogs || {});
    allDays.forEach(iso => {
      const log = state.ruleLogs[iso] || {};
      const checked = state.rules.filter(r => log[r.id] === true).length;
      const broken = state.rules.filter(r => log[r.id] === false).length;
      if (state.rules.length && checked === state.rules.length) xp += 60;
      xp -= broken * 15;
    });
    const ov = calcOverallStreak();
    xp += ov.cur * 20;
    xp -= (state.xpPenalty || 0);
    xp = Math.max(0, Math.round(xp));
    let rank = RANKS[0], next = RANKS[1] || null;
    for (let i = 0; i < RANKS.length; i++) {
      if (xp >= RANKS[i].xp) { rank = RANKS[i]; next = RANKS[i + 1] || null; }
    }
    const pct = next ? Math.min(100, Math.max(4, Math.round(((xp - rank.xp) / (next.xp - rank.xp)) * 100))) : 100;
    return { xp, rank, next, pct, streak: ov.cur, bestStreak: ov.best };
  }
  function calcBadges() {
    const s = calcStats(state.trades);
    const cp = calcCePe(state.trades);
    const ov = calcOverallStreak();
    const imp = state.imports.length > 0;
    const curYear = new Date().getFullYear();
    const yt = state.targets.find(t => t.year === curYear);
    const yrPnl = state.trades.filter(t => t.date.startsWith(String(curYear))).reduce((a, b) => a + b.pnl, 0);
    return [
      { ico: 'fa-flag', title: 'First Log', desc: 'Log your very first trade', ok: s.n >= 1 },
      { ico: 'fa-fire', title: '5-Day Flame', desc: '5-day all-rules streak', ok: ov.best >= 5 },
      { ico: 'fa-fire-flame-curved', title: 'Iron Discipline', desc: '10-day all-rules streak', ok: ov.best >= 10 },
      { ico: 'fa-clock', title: 'Golden Hour', desc: 'Win on opening slots', ok: calcTimeSlots(state.trades).slice(0, 2).some(x => x.net > 0) },
      { ico: 'fa-bolt', title: 'CE/PE Edge', desc: 'Spot your stronger side', ok: cp.ce.n >= 3 && cp.pe.n >= 3 },
      { ico: 'fa-file-excel', title: 'Data Analyst', desc: 'Import a trading sheet', ok: imp },
      { ico: 'fa-chart-line', title: 'Green Machine', desc: 'Win rate above 55%', ok: s.n >= 10 && s.wr >= 55 },
      { ico: 'fa-scale-balanced', title: 'Profit Factor 1.5+', desc: 'Strong risk-reward edge', ok: s.n >= 10 && s.pf >= 1.5 },
      { ico: 'fa-trophy', title: '50 Trades Club', desc: 'Log 50+ trades in journal', ok: s.n >= 50 },
      { ico: 'fa-bullseye', title: 'Halfway Hero', desc: 'Hit 50% of yearly target', ok: yt && yrPnl >= yt.target * 0.5 },
      { ico: 'fa-crown', title: 'Target Crusher', desc: 'Complete a yearly goal', ok: yt && yrPnl >= yt.target },
      { ico: 'fa-gem', title: 'Rule Profit', desc: 'Positive P&L on rule days', ok: calcRuleImpact(state.trades).okSum > 0 }
    ];
  }

  /* ===================== Smart Auto-Insights ===================== */
  function buildInsights(trades) {
    const out = [];
    if (!trades.length) return [{ ico: 'fa-rocket', col: 'accent', title: 'Start logging trades', body: 'Add a trade or import an Excel/CSV sheet to unlock personalized edge insights.' }];
    const slots = calcTimeSlots(trades).filter(s => s.n > 0);
    if (slots.length) {
      const best = slots.slice().sort((a, b) => b.net - a.net)[0];
      const worst = slots.slice().sort((a, b) => a.net - b.net)[0];
      out.push({
        ico: 'fa-clock', col: 'win',
        title: `Golden Hour: ${best.label} (${best.desc})`,
        body: `${fmtINR(best.net, true)} net · ${Math.round(best.wr)}% win rate across ${best.n} trades.`
      });
      if (worst.id !== best.id && worst.net < 0) {
        out.push({
          ico: 'fa-triangle-exclamation', col: 'loss',
          title: `Avoid ${worst.label} (${worst.desc})`,
          body: `You lost ${fmtINR(worst.net)} here (${Math.round(worst.wr)}% wins). Skip this zone to save profits.`
        });
      }
    }
    const cp = calcCePe(trades);
    if (cp.winner && (cp.ce.n || cp.pe.n)) {
      const w = cp.winner === 'PE' ? cp.pe : cp.ce;
      const l = cp.winner === 'PE' ? cp.ce : cp.pe;
      out.push({
        ico: 'fa-bolt', col: 'sky',
        title: `${cp.winner} Option Buying is your edge`,
        body: `${cp.winner}: ${fmtINR(w.net, true)} (${Math.round(w.wr)}% WR) vs ${cp.winner === 'PE' ? 'CE' : 'PE'}: ${fmtINR(l.net, true)} (${Math.round(l.wr)}% WR).`
      });
    }
    const ri = calcRuleImpact(trades);
    if (ri.okCnt && ri.noCnt) {
      const diff = Math.round(ri.okAvg - ri.noAvg);
      out.push({
        ico: 'fa-shield-halved', col: diff >= 0 ? 'amber' : 'loss',
        title: `Rules save you ${fmtINR(Math.abs(diff))}/day`,
        body: `All rules followed: ${fmtINR(ri.okAvg, true)} avg/day (${ri.okCnt}d) vs broken: ${fmtINR(ri.noAvg, true)} avg/day (${ri.noCnt}d).`
      });
    }
    const dows = calcDow(trades).filter(d => d.n > 0);
    if (dows.length >= 2) {
      const bd = dows.slice().sort((a, b) => b.net - a.net)[0];
      out.push({
        ico: 'fa-calendar-check', col: 'purple',
        title: `Strongest day: ${bd.name}`,
        body: `${fmtINR(bd.net, true)} across ${bd.n} trades (${Math.round(bd.wr)}% win rate).`
      });
    }
    return out;
  }

  /* ===================== Animations: Confetti & Toasts ===================== */
  function fireConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.getElementById('confettiCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const cols = ['#10b981', '#f59e0b', '#fbbf24', '#06b6d4', '#fb923c', '#ffffff'];
    const parts = Array.from({ length: 90 }, () => ({
      x: c.width / 2 + (Math.random() - 0.5) * 260,
      y: c.height * 0.28,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 11 - 4,
      sz: Math.random() * 7 + 4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.25,
      col: cols[Math.floor(Math.random() * cols.length)],
      life: 1
    }));
    let frame = 0;
    function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      let alive = false;
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.34; p.rot += p.vr; p.life -= 0.012;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.65);
          ctx.restore();
        }
      });
      frame++;
      if (alive && frame < 140) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, c.width, c.height);
    }
    requestAnimationFrame(tick);
  }
  function toast(msg, kind = 'xp') {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const ico = kind === 'win' ? 'fa-circle-check txt-win' : kind === 'loss' ? 'fa-triangle-exclamation txt-loss' : 'fa-bolt txt-amber';
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = `<i class="fas ${ico}"></i><span>${esc(msg)}</span>`;
    stack.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 260); }, 3200);
  }
  function shakeShell() {
    const r = document.getElementById('viewRoot');
    if (!r) return;
    r.classList.remove('shake'); void r.offsetWidth; r.classList.add('shake');
  }

  /* ===================== Shell Rendering ===================== */
  function renderRail() {
    const xp = calcXP();
    const items = [
      { id: 'home', label: 'Overview', ico: 'fa-house', col: 'purple' },
      { id: 'calendar', label: 'P&L Calendar', ico: 'fa-calendar-days', col: 'teal' },
      { id: 'analytics', label: 'CE/PE & Time Edge', ico: 'fa-chart-line', col: 'sky' },
      { id: 'import', label: 'Import Excel', ico: 'fa-file-excel', col: 'emerald' },
      { id: 'targets', label: '5-Year Targets', ico: 'fa-bullseye', col: 'pink' },
      { id: 'rules', label: 'Rules & Streaks', ico: 'fa-shield-halved', col: 'amber', badge: xp.streak ? `🔥 ${xp.streak}d` : '', hot: true },
      { id: 'rewards', label: 'XP & Rewards', ico: 'fa-trophy', col: 'amber', badge: `LV ${xp.rank.lv}` },
      { id: 'journal', label: 'Tradebook', ico: 'fa-book-open', col: 'teal', badge: String(state.trades.length) }
    ];
    document.getElementById('rail').innerHTML = `
      <button type="button" class="brand" onclick="nav('home')">
        <img src="assets/tradekeep-logo.svg" alt="TradeKeep">
        <div><b>TradeKeep</b><small>Journal &amp; Edge OS</small></div>
      </button>
      <div class="r-grp">
        <div class="r-lbl">Workspace</div>
        ${items.slice(0, 4).map(i => `
          <button type="button" class="r-item ${ui.view === i.id ? 'active' : ''}" onclick="nav('${i.id}')">
            <span class="r-ic ${i.col}"><i class="fas ${i.ico}"></i></span>
            <span>${i.label}</span>
            ${i.badge ? `<span class="r-badge ${i.hot ? 'hot' : ''}">${i.badge}</span>` : ''}
          </button>`).join('')}
      </div>
      <div class="r-grp">
        <div class="r-lbl">Growth &amp; Discipline</div>
        ${items.slice(4).map(i => `
          <button type="button" class="r-item ${ui.view === i.id ? 'active' : ''}" onclick="nav('${i.id}')">
            <span class="r-ic ${i.col}"><i class="fas ${i.ico}"></i></span>
            <span>${i.label}</span>
            ${i.badge ? `<span class="r-badge ${i.hot ? 'hot' : ''}">${i.badge}</span>` : ''}
          </button>`).join('')}
      </div>
      <div class="r-rank" onclick="nav('rewards')">
        <div class="r-rank-top">
          <b><i class="fas ${xp.rank.ico} txt-amber"></i> ${esc(xp.rank.name)}</b>
          <span>LV ${xp.rank.lv}</span>
        </div>
        <div class="xp-track"><i style="width:${xp.pct}%"></i></div>
        <span>${xp.xp.toLocaleString('en-IN')} XP ${xp.next ? `· ${xp.next.xp - xp.xp} to ${xp.next.name}` : '· Max Rank!'}</span>
      </div>
    `;
    const lvEl = document.getElementById('topLvlBadge');
    const fillEl = document.getElementById('topXpFill');
    const stEl = document.getElementById('topStreakBadge');
    if (lvEl) lvEl.textContent = `LV ${xp.rank.lv}`;
    if (fillEl) fillEl.style.width = xp.pct + '%';
    if (stEl) stEl.innerHTML = `<i class="fas fa-fire"></i> ${xp.streak}d`;
  }

  function syncBnav() {
    document.querySelectorAll('#bnav .bn[data-v]').forEach(b => {
      const v = b.getAttribute('data-v');
      b.classList.toggle('active', v === ui.view || (v === 'more' && ['import', 'targets', 'rules', 'rewards', 'journal'].includes(ui.view)));
    });
  }

  function destroyCharts() {
    Object.keys(ui.charts).forEach(k => { try { ui.charts[k].destroy(); } catch (e) {} });
    ui.charts = {};
  }

  function nav(view) {
    ui.view = view;
    ui.search = '';
    const sInp = document.getElementById('globalSearch');
    if (sInp && document.activeElement !== sInp) sInp.value = '';
    destroyCharts();
    renderRail();
    syncBnav();
    const root = document.getElementById('viewRoot');
    root.scrollIntoView({ block: 'start' });
    if (view === 'home') renderHome(root);
    else if (view === 'calendar') renderCalendar(root);
    else if (view === 'analytics') renderAnalytics(root);
    else if (view === 'import') renderImport(root);
    else if (view === 'targets') renderTargets(root);
    else if (view === 'rules') renderRules(root);
    else if (view === 'rewards') renderRewards(root);
    else if (view === 'journal') renderJournal(root);
    window.scrollTo(0, 0);
  }

  /* ===================== 1. HOME / OVERVIEW ===================== */
  function renderHome(root) {
    const filtered = filterTradesByRange(state.trades, ui.range);
    const s = calcStats(filtered);
    const today = localDay();
    const todayTrades = state.trades.filter(t => t.date === today);
    const todayPnl = todayTrades.reduce((a, b) => a + b.pnl, 0);
    const xp = calcXP();
    const curYear = new Date().getFullYear();
    const curTarget = state.targets.find(t => t.year === curYear) || state.targets[0];
    const yrPnl = curTarget ? state.trades.filter(t => t.date.startsWith(String(curTarget.year))).reduce((a, b) => a + b.pnl, 0) : 0;
    const td = curTarget ? yearTradingDays(curTarget.year, curTarget.holidays) : { remaining: 1, total: 245 };
    const needPerDay = curTarget && td.remaining > 0 ? Math.max(0, Math.round((curTarget.target - yrPnl) / td.remaining)) : 0;
    const insights = buildInsights(filtered);
    const heroCls = todayPnl > 0 ? 'is-win' : todayPnl < 0 ? 'is-loss' : 'is-flat';
    const recent = state.trades.slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 6);

    root.innerHTML = `
      <div class="ph">
        <div>
          <h1>Trading Command Center</h1>
          <p>${state.isDemo ? 'Showing demo option trades so insights are live — import your Excel or add a trade anytime.' : 'Track daily P&L, discover your best hours & CE/PE edge, and build discipline streaks.'}</p>
        </div>
        <div class="ph-actions">
          <div class="chips">
            ${['7D', '30D', '90D', '1Y', 'ALL'].map(r => `<button type="button" class="chip ${ui.range === r ? 'active' : ''}" onclick="TK.setRange('${r}')">${r}</button>`).join('')}
          </div>
          <button type="button" class="btn" onclick="TK.nav('import')"><i class="fas fa-file-excel txt-win"></i> Import Sheet</button>
        </div>
      </div>

      <section class="hero-banner ${heroCls}">
        <div>
          <div class="hero-pnl-lbl"><i class="fas fa-circle" style="font-size:.5rem;color:var(${todayPnl > 0 ? '--win' : todayPnl < 0 ? '--loss' : '--accent'})"></i> Today’s Net P&amp;L · ${fmtDate(today)}</div>
          <div class="hero-pnl tabular ${todayPnl > 0 ? 'txt-win' : todayPnl < 0 ? 'txt-loss' : ''}">${fmtINR(todayPnl, true)}</div>
          <div class="hero-sub">
            <span class="tag ${xp.streak ? 'amber' : ''}"><i class="fas fa-fire"></i> ${xp.streak}-day discipline streak</span>
            <span class="tag accent"><i class="fas ${xp.rank.ico}"></i> LV ${xp.rank.lv} · ${esc(xp.rank.name)}</span>
            <span class="tag">${todayTrades.length} trade${todayTrades.length === 1 ? '' : 's'} today</span>
          </div>
        </div>
        <div class="hero-pace">
          <div class="hero-pace-row"><span class="txt-dim">${curTarget ? curTarget.year + ' Target Pace' : 'Target Pace'}</span><button type="button" class="sec-link" onclick="TK.nav('targets')">Edit plan</button></div>
          <div class="hero-pace-row"><span>Required / Mon–Fri day</span><b class="txt-amber tabular">${fmtINR(needPerDay)}</b></div>
          <div class="yr-prog"><i style="width:${curTarget ? Math.max(2, Math.min(100, Math.round((yrPnl / curTarget.target) * 100))) : 0}%"></i></div>
          <div class="hero-pace-row"><span class="txt-dim">${fmtShortINR(yrPnl)} of ${curTarget ? fmtShortINR(curTarget.target) : '—'}</span><span class="txt-dim">${td.remaining} weekdays left</span></div>
        </div>
      </section>

      <div class="kpi-grid">
        <div class="kpi">
          <span class="ico ${s.net >= 0 ? 'win' : 'loss'}"><i class="fas fa-wallet"></i></span>
          <div><div class="kpi-val tabular ${s.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(s.net)}</div><div class="kpi-lbl">Net P&amp;L (${ui.range})</div></div>
        </div>
        <div class="kpi">
          <span class="ico sky"><i class="fas fa-crosshairs"></i></span>
          <div><div class="kpi-val tabular">${Math.round(s.wr)}%</div><div class="kpi-lbl">Win Rate (${s.wins}W / ${s.losses}L)</div></div>
        </div>
        <div class="kpi">
          <span class="ico purple"><i class="fas fa-scale-balanced"></i></span>
          <div><div class="kpi-val tabular">${s.pf.toFixed(2)}</div><div class="kpi-lbl">Profit Factor</div></div>
        </div>
        <div class="kpi">
          <span class="ico amber"><i class="fas fa-arrow-trend-down"></i></span>
          <div><div class="kpi-val tabular">${fmtShortINR(s.maxDD)}</div><div class="kpi-lbl">Max Drawdown</div></div>
        </div>
      </div>

      <div class="split-2">
        <div class="card">
          <div class="sec-h" style="margin-top:0">
            <h2>Equity Curve <span class="sub">${s.days} trading days</span></h2>
            <button type="button" class="sec-link" onclick="TK.nav('analytics')">Deep Analytics →</button>
          </div>
          <div class="chart-box"><canvas id="equityChart"></canvas></div>
        </div>

        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Auto-Insights</h2></div>
          <div class="ins-list">
            ${insights.map(i => `
              <div class="ins-item">
                <span class="ico sm ${i.col}"><i class="fas ${i.ico}"></i></span>
                <div><b>${esc(i.title)}</b><span>${esc(i.body)}</span></div>
              </div>`).join('')}
          </div>
        </div>
      </div>

      <div class="sec-h">
        <h2>Recent Trades</h2>
        <button type="button" class="sec-link" onclick="TK.nav('journal')">View all (${state.trades.length}) →</button>
      </div>
      <div class="card" style="padding:10px 14px">
        ${recent.length ? `
          <div class="tbl-wrap"><table class="tbl">
            <thead><tr><th>Date &amp; Time</th><th>Symbol</th><th>Type</th><th>Setup</th><th>Mood</th><th style="text-align:right">Net P&amp;L</th></tr></thead>
            <tbody>
              ${recent.map(t => `
                <tr style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')">
                  <td class="tabular">${fmtDate(t.date)} <span class="txt-dim">${esc(t.time || '')}</span></td>
                  <td><b>${esc(t.symbol)}</b></td>
                  <td><span class="tag ${t.optType === 'PE' ? 'loss' : t.optType === 'CE' ? 'sky' : ''}">${esc(t.optType)}</span></td>
                  <td>${esc(t.setup || '—')}</td>
                  <td>${esc(t.mood || '—')}</td>
                  <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>` : `<div class="empty"><i class="fas fa-chart-simple"></i><h3>No trades yet</h3><p>Log a trade or import an Excel/CSV sheet to see insights.</p></div>`}
      </div>
    `;
    drawEquityChart(filtered);
  }

  function drawEquityChart(trades) {
    const el = document.getElementById('equityChart');
    if (!el || typeof Chart === 'undefined') return;
    const days = Object.values(groupByDay(trades)).sort((a, b) => a.date.localeCompare(b.date));
    let sum = 0;
    const labels = days.map(d => d.date.slice(5));
    const vals = days.map(d => { sum += d.pnl; return Math.round(sum); });
    const isLight = document.body.classList.contains('light');
    const col = (vals[vals.length - 1] || 0) >= 0 ? '#10b981' : '#ef4444';
    const ctx = el.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 240);
    grad.addColorStop(0, col + '44');
    grad.addColorStop(1, col + '00');
    ui.charts.eq = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{ data: vals, borderColor: col, backgroundColor: grad, fill: true, tension: 0.32, borderWidth: 2.5, pointRadius: vals.length > 30 ? 0 : 3, pointHoverRadius: 5 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmtINR(c.parsed.y, true) } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: isLight ? '#64748b' : '#7b879e', maxTicksLimit: 8 } },
          y: { grid: { color: isLight ? 'rgba(15,23,42,.06)' : 'rgba(255,255,255,.06)' }, ticks: { color: isLight ? '#64748b' : '#7b879e', callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  /* ===================== 2. P&L CALENDAR ===================== */
  function renderCalendar(root) {
    if (!ui.calMonth) { const d = new Date(); ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    const [yy, mm] = ui.calMonth.split('-').map(Number);
    const first = new Date(yy, mm - 1, 1);
    const last = new Date(yy, mm, 0);
    const startPad = first.getDay();
    const byDay = groupByDay(state.trades);
    const today = localDay();
    const monthTrades = state.trades.filter(t => t.date.startsWith(ui.calMonth));
    const ms = calcStats(monthTrades);

    const cells = [];
    for (let p = 0; p < startPad; p++) cells.push(`<div class="cal-cell empty"></div>`);
    for (let day = 1; day <= last.getDate(); day++) {
      const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const wd = new Date(yy, mm - 1, day).getDay();
      const info = byDay[iso];
      const wknd = wd === 0 || wd === 6;
      const allOk = isDayAllRules(iso);
      let cls = '';
      if (info) {
        if (info.pnl > 0) cls = info.pnl > 6000 ? 'g3' : info.pnl > 2500 ? 'g2' : 'g1';
        else if (info.pnl < 0) cls = info.pnl < -5000 ? 'r3' : info.pnl < -2000 ? 'r2' : 'r1';
      }
      cells.push(`
        <button type="button" class="cal-cell ${wknd ? 'wknd' : ''} ${iso === today ? 'today' : ''} ${cls}" onclick="TK.openDayDrawer('${iso}')">
          <div class="cal-d-top"><span>${day}</span>${info && allOk ? '<i class="fas fa-star cal-star" title="All rules followed!"></i>' : ''}</div>
          ${info ? `<div class="cal-pnl ${info.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtShortINR(info.pnl)}</div><div class="cal-tr">${info.trades.length} trade${info.trades.length > 1 ? 's' : ''}</div>` : (wknd ? '<div class="cal-tr">Off</div>' : '')}
        </button>`);
    }

    const mLabel = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    root.innerHTML = `
      <div class="ph">
        <div><h1>Daily P&amp;L Calendar</h1><p>Click any day to inspect trades, add reflections, or tick rules. ★ marks perfect discipline days.</p></div>
        <div class="ph-actions">
          <span class="tag ${ms.net >= 0 ? 'win' : 'loss'}">Month: ${fmtINR(ms.net, true)}</span>
          <span class="tag">${ms.greenDays}/${ms.days} Green Days</span>
        </div>
      </div>
      <div class="card">
        <div class="cal-head">
          <div class="cal-nav">
            <button type="button" class="icon-btn" onclick="TK.shiftMonth(-1)"><i class="fas fa-chevron-left"></i></button>
            <h2>${mLabel}</h2>
            <button type="button" class="icon-btn" onclick="TK.shiftMonth(1)"><i class="fas fa-chevron-right"></i></button>
          </div>
          <div class="chips">
            <button type="button" class="chip" onclick="TK.shiftMonth(0)">Today</button>
            <button type="button" class="chip active" onclick="TK.openTradeModal()">+ Log Trade</button>
          </div>
        </div>
        <div class="cal-grid">
          ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="cal-dow">${d}</div>`).join('')}
          ${cells.join('')}
        </div>
      </div>
    `;
  }

  function openDayDrawer(iso) {
    const trades = state.trades.filter(t => t.date === iso);
    const total = trades.reduce((a, b) => a + b.pnl, 0);
    const note = (state.dayNotes && state.dayNotes[iso]) || { mood: 'Calm', note: '' };
    const log = (state.ruleLogs && state.ruleLogs[iso]) || {};
    document.getElementById('dayDrawerInner').innerHTML = `
      <div class="modal-head">
        <div><h2>${fmtDate(iso)}</h2><div class="txt-dim" style="font-size:.78rem">${isWeekday(iso) ? 'Market Day' : 'Weekend (Market Off)'} · ${trades.length} trade${trades.length === 1 ? '' : 's'}</div></div>
        <button type="button" class="icon-btn" onclick="closeDayDrawer()"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="card" style="background:${total > 0 ? 'var(--t-win)' : total < 0 ? 'var(--t-loss)' : 'var(--chip)'};display:flex;justify-content:space-between;align-items:center">
        <div><span class="txt-dim" style="font-size:.72rem;font-weight:700;text-transform:uppercase">Day Net P&amp;L</span><div class="hero-pnl tabular ${total >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.8rem">${fmtINR(total, true)}</div></div>
        <button type="button" class="btn prim sm" onclick="TK.openTradeModal(null,'${iso}')"><i class="fas fa-plus"></i> Add</button>
      </div>
      <div>
        <h3 style="font-size:.82rem;margin-bottom:8px">Trades on this day</h3>
        ${trades.length ? trades.map(t => `
          <div class="row-item" style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')">
            <span class="ico sm ${t.optType === 'PE' ? 'loss' : 'sky'}">${esc(t.optType)}</span>
            <div class="ri-m"><b>${esc(t.symbol)}</b><small>${esc(t.time || '—')} · ${esc(t.setup || '')} · Qty ${t.qty}</small></div>
            <b class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</b>
          </div>`).join('') : `<p class="txt-dim" style="font-size:.8rem">No trades logged for this day.</p>`}
      </div>
      <div>
        <h3 style="font-size:.82rem;margin-bottom:8px">Daily Rule Checklist</h3>
        ${state.rules.map(r => `
          <div class="rule-card ${log[r.id] === true ? 'checked' : log[r.id] === false ? 'broken' : ''}" style="padding:10px 12px;margin-bottom:7px;cursor:pointer" onclick="TK.toggleRule('${iso}','${r.id}',true)">
            <span class="rule-chk"><i class="fas fa-check"></i></span>
            <div style="flex:1;min-width:0"><b style="font-size:.8rem">${esc(r.title)}</b><small class="txt-dim" style="display:block;font-size:.68rem">${esc(r.cat)} · +${r.xp} XP / -${r.penalty} XP</small></div>
          </div>`).join('')}
      </div>
      <div class="fg">
        <label>Day Reflection &amp; Lessons</label>
        <select id="dn_mood" style="margin-bottom:8px">
          ${['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'].map(m => `<option ${note.mood === m ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
        <textarea id="dn_note" placeholder="What went well? What will you repeat or avoid tomorrow?">${esc(note.note || '')}</textarea>
        <button type="button" class="btn prim sm" style="margin-top:8px" onclick="TK.saveDayNote('${iso}')"><i class="fas fa-save"></i> Save Reflection</button>
      </div>
    `;
    document.getElementById('dayDrawer').classList.add('show');
  }
  function closeDayDrawer() { document.getElementById('dayDrawer').classList.remove('show'); }

  /* ===================== 3. DEEP ANALYTICS (CE vs PE + TIME SLOTS) ===================== */
  function renderAnalytics(root) {
    const trades = filterTradesByRange(state.trades, ui.range);
    const cp = calcCePe(trades);
    const slots = calcTimeSlots(trades);
    const dows = calcDow(trades);
    const ri = calcRuleImpact(trades);
    const totalAbs = Math.max(1, Math.abs(cp.ce.net) + Math.abs(cp.pe.net));
    const cePct = cp.ce.n + cp.pe.n ? Math.round((cp.ce.n / (cp.ce.n + cp.pe.n)) * 100) : 50;
    const pePct = 100 - cePct;

    const bestSlot = slots.filter(x => x.n > 0).sort((a, b) => b.net - a.net)[0];
    const moods = {};
    trades.forEach(t => {
      const m = t.mood || 'Unknown';
      if (!moods[m]) moods[m] = [];
      moods[m].push(t);
    });
    const inst = {};
    trades.forEach(t => {
      const ix = detectIndex(t.symbol);
      if (!inst[ix]) inst[ix] = [];
      inst[ix].push(t);
    });

    root.innerHTML = `
      <div class="ph">
        <div><h1>Edge &amp; Performance Analytics</h1><p>Find out whether <b>CE or PE Buying</b> wins more, your <b>Golden Hour</b>, and how rules move your P&amp;L.</p></div>
        <div class="chips">${['7D', '30D', '90D', '1Y', 'ALL'].map(r => `<button type="button" class="chip ${ui.range === r ? 'active' : ''}" onclick="TK.setRange('${r}')">${r}</button>`).join('')}</div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="sec-h" style="margin-top:0">
          <h2>CE Buy vs PE Buy Showdown</h2>
          ${cp.winner ? `<span class="tag win"><i class="fas fa-crown"></i> Edge: ${cp.winner} Option Buying</span>` : ''}
        </div>
        <div class="vs-wrap">
          <div style="display:flex;justify-content:space-between;font-size:.76rem;font-weight:700">
            <span style="color:var(--sky)">CE Calls · ${cePct}% of option trades</span>
            <span style="color:var(--pink)">PE Puts · ${pePct}% of option trades</span>
          </div>
          <div class="vs-bar-track"><div class="vs-bar-ce" style="width:${cePct}%"></div><div class="vs-bar-pe" style="width:${pePct}%"></div></div>
          <div class="vs-cards">
            <div class="vs-card ${cp.winner === 'CE' ? 'winner' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <b style="color:var(--sky);font-size:1rem">CE Option Buying</b>
                ${cp.winner === 'CE' ? '<span class="tag win">WINNER</span>' : '<span class="tag">' + cp.ce.n + ' trades</span>'}
              </div>
              <div class="hero-pnl tabular ${cp.ce.net >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.65rem">${fmtINR(cp.ce.net, true)}</div>
              <div class="txt-dim" style="font-size:.76rem;margin-top:6px">Win Rate: <b>${Math.round(cp.ce.wr)}%</b> · PF: <b>${cp.ce.pf.toFixed(2)}</b> · Avg Win: <b>${fmtINR(cp.ce.avgWin)}</b></div>
            </div>
            <div class="vs-card ${cp.winner === 'PE' ? 'winner' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <b style="color:var(--pink);font-size:1rem">PE Option Buying</b>
                ${cp.winner === 'PE' ? '<span class="tag win">WINNER</span>' : '<span class="tag">' + cp.pe.n + ' trades</span>'}
              </div>
              <div class="hero-pnl tabular ${cp.pe.net >= 0 ? 'txt-win' : 'txt-loss'}" style="font-size:1.65rem">${fmtINR(cp.pe.net, true)}</div>
              <div class="txt-dim" style="font-size:.76rem;margin-top:6px">Win Rate: <b>${Math.round(cp.pe.wr)}%</b> · PF: <b>${cp.pe.pf.toFixed(2)}</b> · Avg Win: <b>${fmtINR(cp.pe.avgWin)}</b></div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px">
        <div class="card">
          <div class="sec-h" style="margin-top:0">
            <h2>Best Trading Hours</h2>
            ${bestSlot ? `<span class="tag win"><i class="fas fa-bolt"></i> ${bestSlot.label}</span>` : ''}
          </div>
          <div class="chart-box sm"><canvas id="timeChart"></canvas></div>
          <div style="margin-top:12px">
            ${slots.map(s => `
              <div class="row-item" style="padding:8px 11px">
                <div class="ri-m"><b>${s.label} <span class="txt-dim" style="font-weight:500">· ${s.desc}</span></b><small>${s.n} trades · ${Math.round(s.wr)}% win rate</small></div>
                <b class="tabular ${s.net > 0 ? 'txt-win' : s.net < 0 ? 'txt-loss' : 'txt-dim'}">${s.n ? fmtINR(s.net, true) : '—'}</b>
              </div>`).join('')}
          </div>
        </div>

        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>Day of Week (Mon–Fri)</h2></div>
          <div class="chart-box sm"><canvas id="dowChart"></canvas></div>
          <div class="sec-h" style="margin-top:18px"><h2>Rules Followed vs Broken</h2></div>
          <div class="vs-cards">
            <div class="vs-card winner">
              <span class="tag win">All Rules Followed</span>
              <div class="hero-pnl tabular txt-win" style="font-size:1.35rem;margin-top:8px">${fmtINR(ri.okAvg, true)}</div>
              <small class="txt-dim">Avg/day · ${ri.okCnt} days · Total ${fmtShortINR(ri.okSum)}</small>
            </div>
            <div class="vs-card" style="border-color:rgba(var(--loss-rgb),.38);background:var(--t-loss)">
              <span class="tag loss">1+ Rule Broken</span>
              <div class="hero-pnl tabular txt-loss" style="font-size:1.35rem;margin-top:8px">${fmtINR(ri.noAvg, true)}</div>
              <small class="txt-dim">Avg/day · ${ri.noCnt} days · Total ${fmtShortINR(ri.noSum)}</small>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>By Instrument</h2></div>
          ${Object.keys(inst).map(k => {
            const st = calcStats(inst[k]);
            return `<div class="row-item"><span class="ico sm purple"><i class="fas fa-chart-candlestick fa-chart-simple"></i></span><div class="ri-m"><b>${esc(k)}</b><small>${st.n} trades · ${Math.round(st.wr)}% win rate · PF ${st.pf.toFixed(2)}</small></div><b class="tabular ${st.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(st.net, true)}</b></div>`;
          }).join('') || '<p class="txt-dim">No data.</p>'}
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2>By Mood / Mindset</h2></div>
          ${Object.keys(moods).map(k => {
            const st = calcStats(moods[k]);
            return `<div class="row-item"><span class="ico sm ${st.net >= 0 ? 'win' : 'loss'}"><i class="fas fa-brain"></i></span><div class="ri-m"><b>${esc(k)}</b><small>${st.n} trades · ${Math.round(st.wr)}% win rate</small></div><b class="tabular ${st.net >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(st.net, true)}</b></div>`;
          }).join('') || '<p class="txt-dim">No data.</p>'}
        </div>
      </div>
    `;
    drawBarChart('timeChart', slots.map(s => s.label), slots.map(s => Math.round(s.net)));
    drawBarChart('dowChart', dows.map(d => d.name), dows.map(d => Math.round(d.net)));
  }

  function drawBarChart(canvasId, labels, data) {
    const el = document.getElementById(canvasId);
    if (!el || typeof Chart === 'undefined') return;
    const isLight = document.body.classList.contains('light');
    ui.charts[canvasId] = new Chart(el.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data,
          borderRadius: 8,
          backgroundColor: data.map(v => v >= 0 ? 'rgba(16,185,129,.78)' : 'rgba(239,68,68,.78)')
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmtINR(c.parsed.y, true) } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: isLight ? '#64748b' : '#7b879e', font: { size: 11 } } },
          y: { grid: { color: isLight ? 'rgba(15,23,42,.06)' : 'rgba(255,255,255,.06)' }, ticks: { color: isLight ? '#64748b' : '#7b879e', callback: v => fmtShortINR(v) } }
        }
      }
    });
  }

  /* ===================== 4. EXCEL / CSV IMPORTER ===================== */
  function renderImport(root) {
    const mapping = ui.pendingHeaders.length ? renderMapperHTML() : '';
    root.innerHTML = `
      <div class="ph">
        <div><h1>Import Trading Excel / CSV</h1><p>Upload Zerodha, Angel One, Upstox, Groww, Dhan, or any custom <code>.xlsx</code> / <code>.csv</code> sheet to auto-detect CE/PE &amp; Golden Hours.</p></div>
        <div class="ph-actions">
          <button type="button" class="btn" onclick="TK.downloadSampleCSV()"><i class="fas fa-download"></i> Sample CSV</button>
          <button type="button" class="btn" onclick="TK.loadDemoAgain()"><i class="fas fa-wand-magic-sparkles"></i> Load Demo (60+)</button>
        </div>
      </div>

      <div class="dropzone" id="dz" onclick="document.getElementById('sheetFile').click()"
           ondragover="event.preventDefault();this.classList.add('drag')"
           ondragleave="this.classList.remove('drag')"
           ondrop="event.preventDefault();this.classList.remove('drag');TK.handleFile(event.dataTransfer.files[0])">
        <i class="fas fa-file-excel"></i>
        <h3>Drop your trading Excel or CSV here</h3>
        <p>Supports .xlsx, .xls, and .csv · Everything stays 100% private in your browser</p>
        <span class="btn prim"><i class="fas fa-upload"></i> Choose File</span>
        <input id="sheetFile" type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="TK.handleFile(this.files[0])">
      </div>

      ${mapping}

      <div class="card">
        <div class="sec-h" style="margin-top:0"><h2>Import History</h2></div>
        ${state.imports.length ? state.imports.map(i => `
          <div class="row-item">
            <span class="ico sm emerald"><i class="fas fa-file-excel"></i></span>
            <div class="ri-m"><b>${esc(i.name)} ${i.driveFileId ? '<span class="tag win" style="margin-left:5px"><i class="fab fa-google-drive"></i> Drive</span>' : ''}</b><small>${i.rows} trades imported · ${fmtDate((i.at || '').split('T')[0])}${i.folderPath ? ' · ' + esc(i.folderPath) : ''}</small></div>
            ${i.driveFileId ? `<button type="button" class="icon-btn" style="width:30px;height:30px;font-size:.74rem" title="Download from Google Drive" onclick="TK.downloadDriveFile('${esc(i.driveFileId)}','${esc(i.name)}')"><i class="fas fa-download"></i></button>` : ''}
            <b class="tabular ${i.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(i.pnl, true)}</b>
          </div>`).join('') : `<p class="txt-dim">No sheets imported yet.</p>`}
      </div>
    `;
  }

  function guessCol(headers, patterns) {
    const low = headers.map(h => String(h).toLowerCase().replace(/[^a-z0-9]/g, ''));
    for (const p of patterns) {
      const idx = low.findIndex(h => h.includes(p));
      if (idx >= 0) return headers[idx];
    }
    return '';
  }

  function renderMapperHTML() {
    const h = ui.pendingHeaders;
    const opts = sel => `<option value="">— Skip —</option>` + h.map(col => `<option value="${esc(col)}" ${col === sel ? 'selected' : ''}>${esc(col)}</option>`).join('');
    const auto = {
      date: guessCol(h, ['tradedate', 'date', 'orderdate', 'entrydate', 'day']),
      time: guessCol(h, ['entrytime', 'time', 'orderexecutiontime', 'exectime']),
      symbol: guessCol(h, ['symbol', 'tradingsymbol', 'instrument', 'scrip', 'contract', 'name']),
      optType: guessCol(h, ['optiontype', 'opttype', 'type', 'cepe']),
      qty: guessCol(h, ['qty', 'quantity', 'lots']),
      entry: guessCol(h, ['buyprice', 'entryprice', 'buyrate', 'entry', 'avgprice']),
      exit: guessCol(h, ['sellprice', 'exitprice', 'sellrate', 'exit']),
      pnl: guessCol(h, ['netpnl', 'realizedpnl', 'pnl', 'profit', 'pl', 'gain']),
      charges: guessCol(h, ['charges', 'brokerage', 'tax', 'fee'])
    };
    const preview = ui.pendingRows.slice(0, 5);
    return `
      <div class="card pop" style="margin-bottom:18px;border-color:rgba(var(--sky-rgb),.45)">
        <div class="sec-h" style="margin-top:0">
          <h2>Map Columns: ${esc(ui.pendingFileName)} <span class="sub">${ui.pendingRows.length} rows detected</span></h2>
          <button type="button" class="btn sm" onclick="TK.cancelImport()">Cancel</button>
        </div>
        <div class="map-grid">
          <div class="fg"><label>Date *</label><select id="mp_date">${opts(auto.date)}</select></div>
          <div class="fg"><label>Entry Time (for Golden Hour)</label><select id="mp_time">${opts(auto.time)}</select></div>
          <div class="fg"><label>Symbol * (auto-detects CE/PE)</label><select id="mp_symbol">${opts(auto.symbol)}</select></div>
          <div class="fg"><label>Option Type (optional)</label><select id="mp_opt">${opts(auto.optType)}</select></div>
          <div class="fg"><label>Net P&amp;L (₹)</label><select id="mp_pnl">${opts(auto.pnl)}</select></div>
          <div class="fg"><label>Quantity</label><select id="mp_qty">${opts(auto.qty)}</select></div>
          <div class="fg"><label>Buy / Entry Price</label><select id="mp_entry">${opts(auto.entry)}</select></div>
          <div class="fg"><label>Sell / Exit Price</label><select id="mp_exit">${opts(auto.exit)}</select></div>
          <div class="fg"><label>Charges / Brokerage</label><select id="mp_charges">${opts(auto.charges)}</select></div>
        </div>
        <div class="tbl-wrap" style="margin-bottom:12px">
          <table class="tbl"><thead><tr>${h.slice(0, 7).map(col => `<th>${esc(col)}</th>`).join('')}</tr></thead>
          <tbody>${preview.map(r => `<tr>${h.slice(0, 7).map(col => `<td>${esc(r[col])}</td>`).join('')}</tr>`).join('')}</tbody></table>
        </div>
        <button type="button" class="btn win-btn" onclick="TK.confirmImport()"><i class="fas fa-bolt"></i> Import &amp; Analyze ${ui.pendingRows.length} Rows</button>
      </div>
    `;
  }

  function parseSimpleCSV(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return [];
    const splitLine = line => {
      const out = []; let cur = ''; let q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') q = !q;
        else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim());
      return out;
    };
    const headers = splitLine(lines[0]);
    return lines.slice(1).map(l => {
      const vals = splitLine(l);
      const obj = {};
      headers.forEach((h, i) => obj[h] = vals[i] || '');
      return obj;
    });
  }

  function handleFile(file) {
    if (!file) return;
    const isCSV = /\.csv$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        let rows = [];
        if (isCSV && typeof XLSX === 'undefined') {
          rows = parseSimpleCSV(e.target.result);
        } else if (typeof XLSX !== 'undefined') {
          const wb = XLSX.read(e.target.result, { type: isCSV ? 'string' : 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        } else {
          toast('Excel parser CDN unavailable offline — upload CSV instead', 'loss');
          return;
        }
        if (!rows.length) { toast('No rows found in sheet', 'loss'); return; }
        ui.pendingRows = rows;
        ui.pendingHeaders = Object.keys(rows[0]);
        ui.pendingFileName = file.name;
        ui.pendingFileMeta = {
          name: file.name,
          mimeType: file.type || (isCSV ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
          base64: isCSV ? btoa(unescape(encodeURIComponent(e.target.result))) : bufToB64(e.target.result)
        };
        renderImport(document.getElementById('viewRoot'));
        toast(`Loaded ${rows.length} rows — verify columns & click Import!`, 'xp');
      } catch (err) {
        toast('Could not parse file: ' + (err.message || 'error'), 'loss');
      }
    };
    if (isCSV) reader.readAsText(file); else reader.readAsArrayBuffer(file);
  }

  function normalizeDate(raw) {
    if (raw == null || raw === '') return localDay();
    if (typeof raw === 'number' && raw > 25000) {
      const dt = new Date(Math.round((raw - 25569) * 86400 * 1000));
      return localDay(dt);
    }
    const s = String(raw).trim();
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    const d = new Date(s);
    return isNaN(d) ? localDay() : localDay(d);
  }

  function confirmImport() {
    const get = id => document.getElementById(id)?.value || '';
    const map = {
      date: get('mp_date'), time: get('mp_time'), symbol: get('mp_symbol'),
      opt: get('mp_opt'), pnl: get('mp_pnl'), qty: get('mp_qty'),
      entry: get('mp_entry'), exit: get('mp_exit'), charges: get('mp_charges')
    };
    if (!map.symbol) { toast('Please map at least the Symbol column', 'loss'); return; }
    const existKeys = new Set(state.trades.map(t => `${t.date}|${t.time}|${t.symbol}|${t.pnl}`));
    let added = 0, skipped = 0, totalPnl = 0;
    ui.pendingRows.forEach((r, idx) => {
      const sym = String(r[map.symbol] || '').trim();
      if (!sym) return;
      const date = normalizeDate(map.date ? r[map.date] : '');
      const time = map.time ? String(r[map.time] || '').trim().slice(0, 8) : '09:30';
      const qty = Math.abs(parseFloat(String(r[map.qty] || 1).replace(/,/g, ''))) || 1;
      const entry = parseFloat(String(r[map.entry] || 0).replace(/,/g, '')) || 0;
      const exit = parseFloat(String(r[map.exit] || 0).replace(/,/g, '')) || 0;
      const charges = parseFloat(String(r[map.charges] || 0).replace(/,/g, '')) || 0;
      let pnl = map.pnl && r[map.pnl] !== '' ? parseFloat(String(r[map.pnl]).replace(/[,₹]/g, '')) : ((exit - entry) * qty - charges);
      if (isNaN(pnl)) pnl = 0;
      pnl = Math.round(pnl);
      const dk = `${date}|${time}|${sym}|${pnl}`;
      if (existKeys.has(dk)) { skipped++; return; }
      existKeys.add(dk);
      state.trades.push({
        id: 'imp_' + Date.now() + '_' + idx,
        date, time, symbol: sym,
        optType: detectOptType(sym, map.opt ? r[map.opt] : ''),
        side: 'BUY', qty, entry, exit, charges, pnl,
        setup: 'Imported', mood: 'Calm',
        notes: `Imported from ${ui.pendingFileName}`,
        source: ui.pendingFileName
      });
      added++; totalPnl += pnl;
    });
    const impEntry = { id: 'imp_' + Date.now(), name: ui.pendingFileName, at: new Date().toISOString(), rows: added, pnl: totalPnl };
    const rawMeta = ui.pendingFileMeta;
    state.imports.unshift(impEntry);
    state.xpBonus = (state.xpBonus || 0) + Math.min(200, added * 5);
    state.isDemo = false;
    saveState();
    ui.pendingRows = null; ui.pendingHeaders = []; ui.pendingFileMeta = null;
    if (rawMeta && isCloudConfigured() && TK_API.token && navigator.onLine !== false) {
      toast('Archiving sheet to Google Drive…', 'xp');
      TK_API.uploadFile({ name: rawMeta.name, mimeType: rawMeta.mimeType, base64: rawMeta.base64, category: 'Imports', uploadedAt: impEntry.at })
        .then(res => {
          if (res && res.success && res.fileId) {
            impEntry.driveFileId = res.fileId;
            impEntry.folderPath = res.folderPath || '';
            saveState();
            toast('Sheet archived privately in Google Drive!', 'win');
          }
        }).catch(() => {});
    }
    fireConfetti();
    toast(`Imported ${added} trades${skipped ? ` (${skipped} duplicates skipped)` : ''} · +XP!`, 'win');
    nav('analytics');
  }

  function downloadSampleCSV() {
    const csv = [
      'Date,Entry Time,Symbol,Option Type,Qty,Buy Price,Sell Price,Charges,Net P&L',
      `${localDay()},09:25,NIFTY25DEC24800PE,PE,75,112,168,85,4115`,
      `${localDay()},10:05,BANKNIFTY25DEC52500PE,PE,30,240,320,95,2305`,
      `${localDay()},12:42,NIFTY25DEC24900CE,CE,75,148,122,85,-2035`
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'TradeKeep_Sample_Template.csv';
    a.click();
  }

  /* ===================== 5. 5-YEAR & CUSTOM TARGETS (SAT/SUN OFF) ===================== */
  function renderTargets(root) {
    const sorted = state.targets.slice().sort((a, b) => a.year - b.year);
    const curYear = new Date().getFullYear();
    const totalGoal = sorted.reduce((s, t) => s + Number(t.target || 0), 0);
    const totalDone = sorted.reduce((s, t) => s + state.trades.filter(x => x.date.startsWith(String(t.year))).reduce((a, b) => a + b.pnl, 0), 0);

    // What-If Simulator Math
    const sim = ui.sim;
    const riskPerTrade = sim.capital * (sim.riskPct / 100);
    const avgWin = riskPerTrade * sim.rr;
    const wr = sim.winRate / 100;
    const expPerTrade = (wr * avgWin) - ((1 - wr) * riskPerTrade);
    const tradingDaysYr = Math.max(1, yearTradingDays(curYear, sim.holidays).total);
    const projYr = expPerTrade * sim.tradesPerDay * tradingDaysYr;

    root.innerHTML = `
      <div class="ph">
        <div><h1>5-Year Roadmap &amp; Daily Targets</h1><p>Calculates exact <b>profit needed per day excluding Saturdays &amp; Sundays</b> (plus your market holidays).</p></div>
        <div class="ph-actions">
          <button type="button" class="btn prim" onclick="TK.openTargetModal()"><i class="fas fa-plus"></i> Add Custom Year</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;background:var(--t-accent);border-color:rgba(var(--accent-rgb),.35)">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <span class="txt-dim" style="font-size:.72rem;text-transform:uppercase;font-weight:700">Combined ${sorted.length}-Year Target</span>
            <div class="hero-pnl tabular" style="font-size:2.1rem">${fmtShortINR(totalGoal)}</div>
          </div>
          <div style="text-align:right">
            <span class="txt-dim" style="font-size:.72rem;text-transform:uppercase;font-weight:700">Achieved So Far</span>
            <div class="hero-pnl tabular txt-win" style="font-size:1.75rem">${fmtShortINR(totalDone)}</div>
          </div>
        </div>
        <div class="yr-prog" style="margin-top:12px"><i style="width:${Math.max(1, Math.min(100, Math.round((totalDone / Math.max(1, totalGoal)) * 100)))}%"></i></div>
      </div>

      <div class="grid-3" style="margin-bottom:20px">
        ${sorted.map(t => {
          const td = yearTradingDays(t.year, t.holidays);
          const done = state.trades.filter(x => x.date.startsWith(String(t.year))).reduce((a, b) => a + b.pnl, 0);
          const pct = Math.max(0, Math.min(100, Math.round((done / Math.max(1, t.target)) * 100)));
          const leftAmt = Math.max(0, t.target - done);
          const dailyAll = Math.round(t.target / td.total);
          const dailyRem = td.remaining > 0 ? Math.round(leftAmt / td.remaining) : 0;
          const weekly = dailyRem * 5;
          const monthly = Math.round(leftAmt / Math.max(1, Math.ceil(td.remaining / 21)));
          const isCur = t.year === curYear;
          return `
            <div class="yr-card ${isCur ? 'current' : ''} ${pct >= 100 ? 'done' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <div style="display:flex;align-items:center;gap:7px">
                    <h2 style="font-size:1.35rem">${t.year}</h2>
                    ${isCur ? '<span class="tag accent">CURRENT</span>' : pct >= 100 ? '<span class="tag win">HIT!</span>' : ''}
                  </div>
                  <div class="txt-dim" style="font-size:.76rem;margin-top:2px">${esc(t.label || 'Annual goal')}</div>
                </div>
                <div style="display:flex;gap:4px">
                  <button type="button" class="icon-btn" style="width:30px;height:30px;font-size:.72rem" onclick="TK.openTargetModal('${t.id}')" title="Edit"><i class="fas fa-pen"></i></button>
                  <button type="button" class="icon-btn" style="width:30px;height:30px;font-size:.72rem" onclick="TK.deleteTarget('${t.id}')" title="Delete"><i class="fas fa-trash"></i></button>
                </div>
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:.78rem;margin-bottom:5px">
                  <b>${fmtShortINR(t.target)}</b>
                  <span class="txt-dim">${pct}% (${fmtShortINR(done)})</span>
                </div>
                <div class="yr-prog"><i style="width:${pct}%"></i></div>
              </div>
              <div class="yr-meta">
                <div><span>Need / Weekday</span><b class="txt-amber tabular">${fmtINR(td.remaining ? dailyRem : dailyAll)}</b></div>
                <div><span>Need / Week (5d)</span><b class="tabular">${fmtShortINR(weekly)}</b></div>
                <div><span>Need / Month</span><b class="tabular">${fmtShortINR(monthly)}</b></div>
                <div><span>Mon–Fri Left</span><b class="tabular">${td.remaining} / ${td.total}d</b></div>
              </div>
              <div class="txt-dim" style="font-size:.7rem">Sat &amp; Sun excluded · ${t.holidays || 0} custom holidays deducted</div>
            </div>`;
        }).join('')}
      </div>

      <div class="card">
        <div class="sec-h" style="margin-top:0">
          <h2>What-If Edge Simulator <span class="sub">Test your yearly projection</span></h2>
          <span class="tag ${projYr >= 0 ? 'win' : 'loss'}">Projected: ${fmtShortINR(projYr)} / yr</span>
        </div>
        <div class="grid-3">
          <div class="fg"><label>Capital (₹)</label><input type="number" value="${sim.capital}" onchange="TK.setSim('capital',this.value)"></div>
          <div class="fg"><label>Risk / Trade: <b>${sim.riskPct}%</b></label><input type="range" min="0.5" max="5" step="0.25" value="${sim.riskPct}" oninput="TK.setSim('riskPct',this.value)"></div>
          <div class="fg"><label>Win Rate: <b>${sim.winRate}%</b></label><input type="range" min="25" max="80" step="1" value="${sim.winRate}" oninput="TK.setSim('winRate',this.value)"></div>
          <div class="fg"><label>Risk:Reward: <b>1:${sim.rr}</b></label><input type="range" min="0.8" max="4" step="0.1" value="${sim.rr}" oninput="TK.setSim('rr',this.value)"></div>
          <div class="fg"><label>Trades / Day: <b>${sim.tradesPerDay}</b></label><input type="range" min="1" max="6" step="1" value="${sim.tradesPerDay}" oninput="TK.setSim('tradesPerDay',this.value)"></div>
          <div class="fg"><label>Market Holidays / yr</label><input type="number" value="${sim.holidays}" onchange="TK.setSim('holidays',this.value)"></div>
        </div>
        <div class="ins-item" style="margin-top:6px">
          <span class="ico sm ${expPerTrade >= 0 ? 'win' : 'loss'}"><i class="fas fa-chart-line"></i></span>
          <div><b>Expected Profit per Trade: ${fmtINR(expPerTrade, true)}</b><span>Risking ${fmtINR(riskPerTrade)}/trade across ${tradingDaysYr} Mon–Fri trading days = <b>${fmtINR(expPerTrade * sim.tradesPerDay, true)}/day</b>.</span></div>
        </div>
      </div>
    `;
  }

  /* ===================== 6. RULES & STREAK TRACKER ===================== */
  function renderRules(root) {
    const iso = ui.ruleDate;
    const log = (state.ruleLogs && state.ruleLogs[iso]) || {};
    const ov = calcOverallStreak();
    const ri = calcRuleImpact(state.trades);
    const recentDays = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(iso + 'T00:00:00');
      d.setDate(d.getDate() - i);
      if (d.getDay() !== 0 && d.getDay() !== 6) recentDays.push(localDay(d));
    }
    const allChecked = state.rules.length && state.rules.every(r => log[r.id] === true);

    root.innerHTML = `
      <div class="ph">
        <div><h1>Rules &amp; Discipline Streaks</h1><p>Check off your rules every trading day and see <b>in rupees</b> what happens when you obey vs break them.</p></div>
        <div class="ph-actions">
          <input type="date" value="${iso}" style="padding:7px 10px;border-radius:10px;border:1px solid var(--line-s);background:var(--surface)" onchange="TK.setRuleDate(this.value)">
          <button type="button" class="btn prim" onclick="TK.openRuleModal()"><i class="fas fa-plus"></i> Add Rule</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi"><span class="ico amber"><i class="fas fa-fire"></i></span><div><div class="kpi-val tabular txt-amber">${ov.cur} days</div><div class="kpi-lbl">Current All-Rules Streak</div></div></div>
        <div class="kpi"><span class="ico purple"><i class="fas fa-trophy"></i></span><div><div class="kpi-val tabular">${ov.best} days</div><div class="kpi-lbl">Best Streak Ever</div></div></div>
        <div class="kpi"><span class="ico win"><i class="fas fa-circle-check"></i></span><div><div class="kpi-val tabular txt-win">${fmtINR(ri.okAvg, true)}</div><div class="kpi-lbl">Avg Day (Rules Followed)</div></div></div>
        <div class="kpi"><span class="ico loss"><i class="fas fa-circle-xmark"></i></span><div><div class="kpi-val tabular txt-loss">${fmtINR(ri.noAvg, true)}</div><div class="kpi-lbl">Avg Day (Rule Broken)</div></div></div>
      </div>

      ${allChecked ? `<div class="card pop" style="background:var(--t-win);border-color:rgba(var(--win-rgb),.45);margin-bottom:14px;display:flex;align-items:center;gap:12px"><i class="fas fa-star txt-win" style="font-size:1.3rem"></i><div><b>Perfect Discipline Day (${fmtDate(iso)})!</b><div class="txt-dim" style="font-size:.78rem">+60 bonus XP earned. Keep your streak alive!</div></div></div>` : ''}

      <div class="sec-h" style="margin-top:6px">
        <h2>Checklist for ${fmtDate(iso)}</h2>
        <div class="chips">
          <button type="button" class="chip" onclick="TK.markAllRules('${iso}',true)">Check All ✓</button>
        </div>
      </div>

      ${state.rules.map(r => {
        const st = calcRuleStreak(r.id);
        const imp = calcRuleImpact(state.trades, r.id);
        const v = log[r.id];
        return `
          <div class="rule-card ${v === true ? 'checked' : v === false ? 'broken' : ''}">
            <button type="button" class="rule-chk" onclick="TK.toggleRule('${iso}','${r.id}',false)" title="Toggle Followed / Broken"><i class="fas ${v === false ? 'fa-xmark' : 'fa-check'}"></i></button>
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
                <b style="font-size:.9rem">${esc(r.title)}</b>
                <span class="tag">${esc(r.cat)}</span>
                <span class="tag amber"><i class="fas fa-fire"></i> ${st.cur}d streak</span>
                <span class="tag">${st.pct}%</span>
              </div>
              <div class="txt-dim" style="font-size:.73rem;margin-top:3px">
                Reward: <b class="txt-win">+${r.xp} XP</b> · Penalty: <b class="txt-loss">-${r.penalty} XP</b> ·
                When followed: <b class="${imp.okAvg >= 0 ? 'txt-win' : 'txt-loss'}">${imp.okCnt ? fmtINR(imp.okAvg, true) + '/d' : '—'}</b> ·
                When broken: <b class="${imp.noAvg >= 0 ? 'txt-win' : 'txt-loss'}">${imp.noCnt ? fmtINR(imp.noAvg, true) + '/d' : '—'}</b>
              </div>
              <div class="rule-dots" title="Recent weekday compliance">
                ${recentDays.map(d => {
                  const rv = state.ruleLogs?.[d]?.[r.id];
                  return `<i class="${rv === true ? 'ok' : rv === false ? 'no' : ''}" title="${d}"></i>`;
                }).join('')}
              </div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0">
              <button type="button" class="btn win-btn sm" onclick="TK.setRuleStatus('${iso}','${r.id}',true)">Followed</button>
              <button type="button" class="btn loss-btn sm" onclick="TK.setRuleStatus('${iso}','${r.id}',false)">Broke</button>
              <button type="button" class="icon-btn" style="width:30px;height:30px;font-size:.72rem" onclick="TK.deleteRule('${r.id}')" title="Delete"><i class="fas fa-trash"></i></button>
            </div>
          </div>`;
      }).join('')}
    `;
  }

  /* ===================== 7. GAMIFICATION, XP & REWARDS ===================== */
  function renderRewards(root) {
    const xp = calcXP();
    const badges = calcBadges();
    const unlockedCount = badges.filter(b => b.ok).length;
    const rewards = state.rewards.filter(r => r.kind === 'reward');
    const penalties = state.rewards.filter(r => r.kind === 'penalty');

    root.innerHTML = `
      <div class="ph">
        <div><h1>XP, Ranks &amp; Rewards</h1><p>Turn trading discipline into a game — reward process wins and enforce cooldowns on rule breaks.</p></div>
        <div class="ph-actions">
          <button type="button" class="btn prim" onclick="TK.openRewardModal('reward')"><i class="fas fa-gift"></i> Add Reward</button>
          <button type="button" class="btn loss-btn" onclick="TK.openRewardModal('penalty')"><i class="fas fa-ban"></i> Add Penalty</button>
        </div>
      </div>

      <div class="hero-banner is-flat" style="margin-bottom:20px">
        <div>
          <div class="hero-pnl-lbl"><i class="fas ${xp.rank.ico} txt-amber"></i> Trader Rank</div>
          <div class="hero-pnl" style="font-size:2.2rem">LV ${xp.rank.lv} · ${esc(xp.rank.name)}</div>
          <div class="hero-sub">
            <span class="tag amber">${xp.xp.toLocaleString('en-IN')} Total XP</span>
            <span class="tag win">${unlockedCount}/${badges.length} Badges Unlocked</span>
            <span class="tag"><i class="fas fa-fire txt-amber"></i> ${xp.streak}d Streak</span>
          </div>
        </div>
        <div class="hero-pace">
          <div class="hero-pace-row"><span>Next Rank</span><b>${xp.next ? esc(xp.next.name) : 'Maxed Out!'}</b></div>
          <div class="yr-prog"><i style="width:${xp.pct}%"></i></div>
          <div class="hero-pace-row"><span class="txt-dim">${xp.pct}% complete</span><span class="txt-dim">${xp.next ? (xp.next.xp - xp.xp) + ' XP needed' : 'Legend status'}</span></div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:22px">
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-gift txt-win"></i> Personal Rewards</h2></div>
          ${rewards.map(r => `
            <div class="row-item" style="${r.unlocked ? 'border-color:rgba(var(--win-rgb),.45);background:var(--t-win)' : ''}">
              <span class="ico sm ${r.unlocked ? 'win' : 'amber'}"><i class="fas ${r.unlocked ? 'fa-check' : 'fa-gift'}"></i></span>
              <div class="ri-m"><b>${esc(r.title)}</b><small>${esc(r.req)}</small></div>
              <button type="button" class="btn sm ${r.unlocked ? '' : 'win-btn'}" onclick="TK.claimReward('${r.id}')">${r.unlocked ? 'Claimed' : 'Claim'}</button>
              <button type="button" class="icon-btn" style="width:28px;height:28px;font-size:.7rem" onclick="TK.deleteReward('${r.id}')"><i class="fas fa-xmark"></i></button>
            </div>`).join('')}
        </div>
        <div class="card">
          <div class="sec-h" style="margin-top:0"><h2><i class="fas fa-ban txt-loss"></i> Loss &amp; Rule Consequences</h2></div>
          ${penalties.map(r => `
            <div class="row-item" style="border-color:rgba(var(--loss-rgb),.3);background:var(--t-loss)">
              <span class="ico sm loss"><i class="fas fa-triangle-exclamation"></i></span>
              <div class="ri-m"><b>${esc(r.title)}</b><small>${esc(r.req)}</small></div>
              <button type="button" class="icon-btn" style="width:28px;height:28px;font-size:.7rem" onclick="TK.deleteReward('${r.id}')"><i class="fas fa-xmark"></i></button>
            </div>`).join('')}
        </div>
      </div>

      <div class="sec-h"><h2>Achievement Badges (${unlockedCount}/${badges.length})</h2></div>
      <div class="badge-grid">
        ${badges.map(b => `
          <div class="bdg ${b.ok ? 'unlocked' : 'locked'}">
            <div class="bdg-ic"><i class="fas ${b.ico}"></i></div>
            <b>${esc(b.title)}</b>
            <small>${esc(b.desc)}</small>
            ${b.ok ? '<span class="tag amber">UNLOCKED</span>' : '<span class="tag">LOCKED</span>'}
          </div>`).join('')}
      </div>
    `;
  }

  /* ===================== 8. TRADEBOOK JOURNAL ===================== */
  function renderJournal(root) {
    const q = (ui.jQuery || ui.search || '').trim().toLowerCase();
    let list = state.trades.slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    if (ui.jFilter === 'win') list = list.filter(t => t.pnl > 0);
    else if (ui.jFilter === 'loss') list = list.filter(t => t.pnl < 0);
    else if (ui.jFilter === 'CE' || ui.jFilter === 'PE') list = list.filter(t => t.optType === ui.jFilter);
    if (q) list = list.filter(t => [t.symbol, t.setup, t.mood, t.notes, t.optType, t.date].join(' ').toLowerCase().includes(q));

    root.innerHTML = `
      <div class="ph">
        <div><h1>Tradebook Journal</h1><p>${list.length} of ${state.trades.length} trades shown · Click any row to edit or review notes.</p></div>
        <div class="ph-actions">
          <button type="button" class="btn" onclick="TK.exportCSV()"><i class="fas fa-download"></i> CSV</button>
          <button type="button" class="btn" onclick="TK.exportJSON()"><i class="fas fa-database"></i> Backup</button>
          <button type="button" class="btn loss-btn" onclick="TK.clearAllData()"><i class="fas fa-trash"></i> Clear</button>
          <button type="button" class="btn prim" onclick="TK.openTradeModal()"><i class="fas fa-plus"></i> Log Trade</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 14px">
        <div class="chips">
          ${[['all', 'All'], ['win', 'Winners'], ['loss', 'Losers'], ['CE', 'CE Buy'], ['PE', 'PE Buy']].map(f => `<button type="button" class="chip ${ui.jFilter === f[0] ? 'active' : ''}" onclick="TK.setJFilter('${f[0]}')">${f[1]}</button>`).join('')}
        </div>
        <input id="jSearchInp" type="search" value="${esc(ui.jQuery)}" placeholder="Filter symbol, setup, mood…" oninput="TK.setJQuery(this.value)" style="margin-left:auto;min-width:200px;padding:7px 12px;border-radius:999px;border:1px solid var(--line-s);background:var(--surface-2);font-size:.8rem;outline:none">
      </div>

      <div class="card" style="padding:10px 14px">
        ${list.length ? `
          <div class="tbl-wrap"><table class="tbl">
            <thead><tr><th>Date</th><th>Time</th><th>Symbol</th><th>Type</th><th>Qty</th><th>Entry → Exit</th><th>Setup</th><th>Mood</th><th style="text-align:right">Net P&amp;L</th></tr></thead>
            <tbody>
              ${list.map(t => `
                <tr style="cursor:pointer" onclick="TK.openTradeModal('${t.id}')">
                  <td class="tabular">${fmtDate(t.date)}</td>
                  <td class="tabular txt-dim">${esc(t.time || '—')}</td>
                  <td><b>${esc(t.symbol)}</b></td>
                  <td><span class="tag ${t.optType === 'PE' ? 'loss' : t.optType === 'CE' ? 'sky' : ''}">${esc(t.optType)}</span></td>
                  <td class="tabular">${t.qty}</td>
                  <td class="tabular txt-dim">${t.entry} → ${t.exit}</td>
                  <td>${esc(t.setup || '—')}</td>
                  <td>${esc(t.mood || '—')}</td>
                  <td style="text-align:right;font-weight:800" class="tabular ${t.pnl >= 0 ? 'txt-win' : 'txt-loss'}">${fmtINR(t.pnl, true)}</td>
                </tr>`).join('')}
            </tbody>
          </table></div>` : `<div class="empty"><i class="fas fa-book-open"></i><h3>No matching trades</h3><p>Try another filter or add a new trade.</p></div>`}
      </div>
    `;
  }

  /* ===================== MODALS: Trade, Target, Rule, Reward, Calc ===================== */
  function openModal(html) {
    document.getElementById('mainModalInner').innerHTML = html;
    document.getElementById('mainModal').classList.add('show');
  }
  function closeModal() { document.getElementById('mainModal').classList.remove('show'); }

  function openTradeModal(editId, presetDate) {
    const t = editId ? state.trades.find(x => x.id === editId) : null;
    openModal(`
      <div class="modal-head">
        <h2><i class="fas fa-bolt txt-win"></i> ${t ? 'Edit Trade' : 'Log Trade'}</h2>
        <button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button>
      </div>
      <div class="frow">
        <div class="fg"><label>Date</label><input id="tm_date" type="date" value="${t ? t.date : (presetDate || localDay())}"></div>
        <div class="fg"><label>Entry Time (for Golden Hour)</label><input id="tm_time" type="time" value="${t ? (t.time || '09:30') : '09:30'}"></div>
      </div>
      <div class="frow">
        <div class="fg"><label>Symbol *</label><input id="tm_sym" placeholder="e.g. NIFTY 24800 PE" value="${esc(t ? t.symbol : '')}"></div>
        <div class="fg"><label>Option Type</label><select id="tm_opt">${['CE', 'PE', 'FUT', 'EQ'].map(o => `<option ${t && t.optType === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
      </div>
      <div class="frow-3">
        <div class="fg"><label>Qty</label><input id="tm_qty" type="number" value="${t ? t.qty : 75}"></div>
        <div class="fg"><label>Buy / Entry</label><input id="tm_entry" type="number" step="0.05" value="${t ? t.entry : ''}" placeholder="120"></div>
        <div class="fg"><label>Sell / Exit</label><input id="tm_exit" type="number" step="0.05" value="${t ? t.exit : ''}" placeholder="155"></div>
      </div>
      <div class="frow">
        <div class="fg"><label>Net P&amp;L (₹, optional override)</label><input id="tm_pnl" type="number" value="${t ? t.pnl : ''}" placeholder="Auto-calculated if blank"></div>
        <div class="fg"><label>Charges (₹)</label><input id="tm_chg" type="number" value="${t ? t.charges || 0 : 75}"></div>
      </div>
      <div class="frow">
        <div class="fg"><label>Setup</label><input id="tm_setup" value="${esc(t ? t.setup || '' : '')}" placeholder="ORB, VWAP, Reversal…"></div>
        <div class="fg"><label>Mood / Emotion</label><select id="tm_mood">${['Calm', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'].map(m => `<option ${t && t.mood === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      </div>
      <div class="fg"><label>Journal Notes / Lesson</label><textarea id="tm_notes" placeholder="Why did you take this trade? Did you follow your setup?">${esc(t ? t.notes || '' : '')}</textarea></div>
      <div class="modal-foot" style="justify-content:${t ? 'space-between' : 'flex-end'}">
        ${t ? `<button type="button" class="btn loss-btn" onclick="TK.deleteTrade('${t.id}')"><i class="fas fa-trash"></i> Delete</button>` : ''}
        <div style="display:flex;gap:8px">
          <button type="button" class="btn" onclick="TK.closeModal()">Cancel</button>
          <button type="button" class="btn prim" onclick="TK.saveTrade('${t ? t.id : ''}')"><i class="fas fa-check"></i> Save Trade</button>
        </div>
      </div>
    `);
  }

  function saveTrade(editId) {
    const sym = document.getElementById('tm_sym').value.trim();
    if (!sym) { toast('Enter a symbol name', 'loss'); return; }
    const qty = Number(document.getElementById('tm_qty').value) || 1;
    const entry = Number(document.getElementById('tm_entry').value) || 0;
    const exit = Number(document.getElementById('tm_exit').value) || 0;
    const charges = Number(document.getElementById('tm_chg').value) || 0;
    const rawPnl = document.getElementById('tm_pnl').value;
    const pnl = rawPnl !== '' ? Math.round(Number(rawPnl)) : Math.round((exit - entry) * qty - charges);
    const data = {
      id: editId || ('t_' + Date.now()),
      date: document.getElementById('tm_date').value || localDay(),
      time: document.getElementById('tm_time').value || '09:30',
      symbol: sym,
      optType: detectOptType(sym, document.getElementById('tm_opt').value),
      side: 'BUY', qty, entry, exit, charges, pnl,
      setup: document.getElementById('tm_setup').value.trim() || 'Discretionary',
      mood: document.getElementById('tm_mood').value,
      notes: document.getElementById('tm_notes').value.trim()
    };
    if (editId) {
      state.trades = state.trades.map(x => x.id === editId ? Object.assign({}, x, data) : x);
    } else {
      state.trades.push(data);
      state.isDemo = false;
      if (pnl > 0) { fireConfetti(); toast(`Green trade ${fmtINR(pnl, true)}! +25 XP`, 'win'); }
      else if (pnl < 0) { shakeShell(); toast(`Logged ${fmtINR(pnl)}. Review your notes & bounce back!`, 'loss'); }
      else toast('Trade logged · +15 XP', 'xp');
    }
    saveState();
    closeModal();
    closeDayDrawer();
    nav(ui.view);
  }

  function deleteTrade(id) {
    state.trades = state.trades.filter(t => t.id !== id);
    saveState();
    closeModal();
    closeDayDrawer();
    toast('Trade deleted', 'xp');
    nav(ui.view);
  }

  function openTargetModal(id) {
    const t = id ? state.targets.find(x => x.id === id) : null;
    const defYear = new Date().getFullYear();
    openModal(`
      <div class="modal-head"><h2><i class="fas fa-bullseye txt-win"></i> ${t ? 'Edit Year Target' : 'Add Custom Year Target'}</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="frow">
        <div class="fg"><label>Year</label><input id="tg_year" type="number" value="${t ? t.year : defYear + state.targets.length}"></div>
        <div class="fg"><label>Profit Target (₹)</label><input id="tg_amt" type="number" value="${t ? t.target : 500000}"></div>
      </div>
      <div class="frow">
        <div class="fg"><label>Starting Capital (₹)</label><input id="tg_cap" type="number" value="${t ? t.capital || 200000 : 200000}"></div>
        <div class="fg"><label>Market Holidays (excl. Sat/Sun)</label><input id="tg_hol" type="number" value="${t ? t.holidays : 15}"></div>
      </div>
      <div class="fg"><label>Goal Label</label><input id="tg_lbl" value="${esc(t ? t.label : '')}" placeholder="e.g. Quit debt, Scale to 10 lots…"></div>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="TK.closeModal()">Cancel</button>
        <button type="button" class="btn prim" onclick="TK.saveTarget('${t ? t.id : ''}')"><i class="fas fa-check"></i> Save Target</button>
      </div>
    `);
  }
  function saveTarget(id) {
    const year = parseInt(document.getElementById('tg_year').value, 10);
    const target = Math.max(1000, Number(document.getElementById('tg_amt').value) || 100000);
    const capital = Number(document.getElementById('tg_cap').value) || 0;
    const holidays = Math.max(0, parseInt(document.getElementById('tg_hol').value, 10) || 0);
    const label = document.getElementById('tg_lbl').value.trim() || `${year} Goal`;
    const obj = { id: id || ('tg_' + year + '_' + Date.now()), year, target, capital, holidays, label };
    if (id) state.targets = state.targets.map(x => x.id === id ? obj : x);
    else state.targets.push(obj);
    saveState(); closeModal(); toast(`${year} target saved — daily Mon–Fri pace updated!`, 'win'); nav('targets');
  }

  function openRuleModal() {
    openModal(`
      <div class="modal-head"><h2><i class="fas fa-shield-halved txt-amber"></i> Add Trading Rule</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="fg"><label>Rule Description *</label><input id="rl_title" placeholder="e.g. Never average down on losing option"></div>
      <div class="frow-3">
        <div class="fg"><label>Category</label><select id="rl_cat"><option>Risk</option><option>Entry</option><option>Exit</option><option>Timing</option><option>Psychology</option></select></div>
        <div class="fg"><label>XP Reward</label><input id="rl_xp" type="number" value="25"></div>
        <div class="fg"><label>Violation Penalty</label><input id="rl_pen" type="number" value="35"></div>
      </div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveRule()">Add Rule</button></div>
    `);
  }
  function saveRule() {
    const title = document.getElementById('rl_title').value.trim();
    if (!title) { toast('Enter rule description', 'loss'); return; }
    state.rules.push({
      id: 'r_' + Date.now(), title,
      cat: document.getElementById('rl_cat').value,
      xp: Number(document.getElementById('rl_xp').value) || 20,
      penalty: Number(document.getElementById('rl_pen').value) || 30
    });
    saveState(); closeModal(); toast('Rule added to your checklist!', 'xp'); nav('rules');
  }

  function openRewardModal(kind) {
    openModal(`
      <div class="modal-head"><h2><i class="fas ${kind === 'reward' ? 'fa-gift txt-win' : 'fa-ban txt-loss'}"></i> Add ${kind === 'reward' ? 'Personal Reward' : 'Penalty Rule'}</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="fg"><label>${kind === 'reward' ? 'Reward' : 'Consequence / Cooldown'}</label><input id="rw_t" placeholder="${kind === 'reward' ? 'e.g. Weekend trip after ₹1L month' : 'e.g. No live trades for 1 day'}"></div>
      <div class="fg"><label>Trigger / Requirement</label><input id="rw_r" placeholder="${kind === 'reward' ? 'e.g. 14-day rule streak' : 'e.g. Break max daily loss twice'}"></div>
      <div class="modal-foot"><button type="button" class="btn" onclick="TK.closeModal()">Cancel</button><button type="button" class="btn prim" onclick="TK.saveReward('${kind}')">Save</button></div>
    `);
  }
  function saveReward(kind) {
    const title = document.getElementById('rw_t').value.trim();
    if (!title) return;
    state.rewards.push({ id: 'rw_' + Date.now(), title, req: document.getElementById('rw_r').value.trim() || (kind === 'reward' ? 'Milestone' : 'Rule violation'), kind, unlocked: false });
    saveState(); closeModal(); toast('Saved!', 'xp'); nav('rewards');
  }

  function openCalcModal() {
    openModal(`
      <div class="modal-head"><h2><i class="fas fa-calculator txt-win"></i> Position Size &amp; Risk Calculator</h2><button type="button" class="icon-btn" onclick="TK.closeModal()"><i class="fas fa-xmark"></i></button></div>
      <div class="frow">
        <div class="fg"><label>Account Capital (₹)</label><input id="cc_cap" type="number" value="200000" oninput="TK.recalc()"></div>
        <div class="fg"><label>Max Risk (%)</label><input id="cc_risk" type="number" step="0.25" value="1.5" oninput="TK.recalc()"></div>
      </div>
      <div class="frow-3">
        <div class="fg"><label>Entry Price</label><input id="cc_en" type="number" value="140" oninput="TK.recalc()"></div>
        <div class="fg"><label>Stop-Loss</label><input id="cc_sl" type="number" value="120" oninput="TK.recalc()"></div>
        <div class="fg"><label>Lot Size</label><input id="cc_lot" type="number" value="75" oninput="TK.recalc()"></div>
      </div>
      <div id="cc_out"></div>
    `);
    recalc();
  }
  function recalc() {
    const cap = Number(document.getElementById('cc_cap')?.value) || 0;
    const rp = Number(document.getElementById('cc_risk')?.value) || 1;
    const en = Number(document.getElementById('cc_en')?.value) || 0;
    const sl = Number(document.getElementById('cc_sl')?.value) || 0;
    const lot = Math.max(1, Number(document.getElementById('cc_lot')?.value) || 1);
    const maxLoss = cap * (rp / 100);
    const pts = Math.max(0.01, Math.abs(en - sl));
    const rawQty = Math.floor(maxLoss / pts);
    const lots = Math.max(1, Math.floor(rawQty / lot));
    const safeQty = rawQty >= lot ? lots * lot : rawQty;
    const t2 = en + (en >= sl ? pts * 2 : -pts * 2);
    const t3 = en + (en >= sl ? pts * 3 : -pts * 3);
    const out = document.getElementById('cc_out');
    if (out) out.innerHTML = `
      <div class="yr-meta" style="margin-top:8px">
        <div><span>Max Risk Allowed</span><b class="txt-loss">${fmtINR(maxLoss)}</b></div>
        <div><span>Recommended Qty</span><b class="txt-win">${safeQty} (${Math.floor(safeQty / lot)} lots)</b></div>
        <div><span>1:2 Target Price</span><b>₹${t2.toFixed(1)} (+${fmtINR(safeQty * pts * 2)})</b></div>
        <div><span>1:3 Target Price</span><b>₹${t3.toFixed(1)} (+${fmtINR(safeQty * pts * 3)})</b></div>
      </div>`;
  }

  /* ===================== Actions & Exports ===================== */
  function setRuleStatus(iso, ruleId, ok) {
    if (!state.ruleLogs) state.ruleLogs = {};
    if (!state.ruleLogs[iso]) state.ruleLogs[iso] = {};
    const prev = state.ruleLogs[iso][ruleId];
    state.ruleLogs[iso][ruleId] = ok;
    const rule = state.rules.find(r => r.id === ruleId);
    if (ok && prev !== true) {
      toast(`Rule followed! +${rule ? rule.xp : 20} XP`, 'win');
      if (isDayAllRules(iso)) { fireConfetti(); toast('ALL RULES FOLLOWED! +60 Bonus XP 🎉', 'win'); }
    } else if (!ok && prev !== false) {
      shakeShell();
      toast(`Rule broken penalty: -${rule ? rule.penalty : 30} XP`, 'loss');
    }
    saveState();
    renderRail();
    if (document.getElementById('dayDrawer').classList.contains('show')) openDayDrawer(iso);
    if (ui.view === 'rules') renderRules(document.getElementById('viewRoot'));
    if (ui.view === 'calendar') renderCalendar(document.getElementById('viewRoot'));
  }

  function exportCSV() {
    const rows = ['Date,Time,Symbol,Type,Qty,Entry,Exit,Charges,NetPnL,Setup,Mood,Notes'];
    state.trades.forEach(t => rows.push([t.date, t.time, `"${t.symbol}"`, t.optType, t.qty, t.entry, t.exit, t.charges, t.pnl, `"${t.setup || ''}"`, `"${t.mood || ''}"`, `"${(t.notes || '').replace(/"/g, '""')}"`].join(',')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    a.download = `TradeKeep_Journal_${localDay()}.csv`;
    a.click();
  }
  function exportJSON() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = `TradeKeep_Backup_${localDay()}.json`;
    a.click();
    toast('Full JSON backup downloaded', 'win');
  }

  function toggleTheme() {
    document.body.classList.toggle('light');
    state.theme = document.body.classList.contains('light') ? 'light' : 'dark';
    saveState();
    nav(ui.view);
  }
  function toggleMoreSheet(open) {
    document.getElementById('moreSheet').classList.toggle('show', !!open);
  }
  function onSearch(v) {
    ui.search = v;
    if (v.trim().length >= 2) { ui.jQuery = v; nav('journal'); const gi = document.getElementById('globalSearch'); if (gi) { gi.value = v; gi.focus(); } }
    else if (!v && ui.view === 'journal') { ui.jQuery = ''; renderJournal(document.getElementById('viewRoot')); }
  }

  /* ===================== Public Bridge ===================== */
  window.nav = nav;
  window.toggleTheme = toggleTheme;
  window.toggleMoreSheet = toggleMoreSheet;
  window.closeDayDrawer = closeDayDrawer;
  window.closeModal = closeModal;
  window.openTradeModal = openTradeModal;
  window.openCalcModal = openCalcModal;
  window.onSearch = onSearch;

  window.TK = {
    nav, closeModal, openTradeModal, saveTrade, deleteTrade,
    openDayDrawer, closeDayDrawer, openCalcModal, recalc,
    setRange: r => { ui.range = r; nav(ui.view); },
    shiftMonth: delta => {
      if (delta === 0) { const d = new Date(); ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
      else { const [y, m] = ui.calMonth.split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
      renderCalendar(document.getElementById('viewRoot'));
    },
    saveDayNote: iso => {
      if (!state.dayNotes) state.dayNotes = {};
      state.dayNotes[iso] = { mood: document.getElementById('dn_mood').value, note: document.getElementById('dn_note').value.trim() };
      state.xpBonus = (state.xpBonus || 0) + 15;
      saveState(); toast('Reflection saved! +15 XP', 'win'); renderRail();
    },
    handleFile, confirmImport, cancelImport: () => { ui.pendingRows = null; ui.pendingHeaders = []; renderImport(document.getElementById('viewRoot')); },
    downloadSampleCSV,
    loadDemoAgain: () => { state = buildDemoState(); saveState(); fireConfetti(); toast('Demo dataset loaded (60+ option trades)!', 'win'); nav('home'); },
    openTargetModal, saveTarget,
    deleteTarget: id => { state.targets = state.targets.filter(t => t.id !== id); saveState(); nav('targets'); },
    setSim: (k, v) => { ui.sim[k] = Number(v); renderTargets(document.getElementById('viewRoot')); },
    setRuleDate: d => { ui.ruleDate = d; renderRules(document.getElementById('viewRoot')); },
    openRuleModal, saveRule,
    deleteRule: id => { state.rules = state.rules.filter(r => r.id !== id); saveState(); nav('rules'); },
    toggleRule: (iso, rid) => { const cur = state.ruleLogs?.[iso]?.[rid]; setRuleStatus(iso, rid, cur !== true); },
    setRuleStatus,
    markAllRules: (iso, ok) => { state.rules.forEach(r => setRuleStatus(iso, r.id, ok)); },
    openRewardModal, saveReward,
    claimReward: id => {
      state.rewards = state.rewards.map(r => r.id === id ? Object.assign({}, r, { unlocked: true }) : r);
      saveState(); fireConfetti(); toast('Reward claimed! You earned it 🎉', 'win'); nav('rewards');
    },
    deleteReward: id => { state.rewards = state.rewards.filter(r => r.id !== id); saveState(); nav('rewards'); },
    setJFilter: f => { ui.jFilter = f; renderJournal(document.getElementById('viewRoot')); },
    setJQuery: q => {
      ui.jQuery = q;
      const el = document.getElementById('jSearchInp');
      const pos = el ? el.selectionStart : null;
      renderJournal(document.getElementById('viewRoot'));
      const nxt = document.getElementById('jSearchInp');
      if (nxt) { nxt.focus(); if (pos != null) try { nxt.setSelectionRange(pos, pos); } catch (_) {} }
    },
    exportCSV, exportJSON,
    openSyncModal, downloadDriveFile,
    pushNow: async () => { await pushToCloud(false); openSyncModal(); },
    pullNow: async () => { await pullFromCloud(false); openSyncModal(); },
    saveScriptUrl: async () => {
      const v = (document.getElementById('sy_url')?.value || '').trim();
      if (!/^https:\/\/script\.google\.com\//.test(v)) { toast('Enter a valid https://script.google.com/ URL', 'loss'); return; }
      localStorage.setItem(URL_KEY, v);
      try {
        const res = await TK_API.ping();
        if (res && res.success) toast('Connected to TradeKeep Apps Script!', 'win');
        else toast('URL saved (ping returned unexpected response)', 'xp');
      } catch (e) { toast('URL saved — check Web App access is set to "Anyone"', 'loss'); }
      refreshSyncBadge(); openSyncModal();
    },
    disconnectCloud: () => {
      localStorage.removeItem(URL_KEY);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REV_KEY);
      localStorage.removeItem(PEND_KEY);
      refreshSyncBadge(); openSyncModal(); toast('Switched to Local Mode', 'xp');
    },
    cloudLogin: async () => {
      const u = (document.getElementById('sy_user')?.value || '').trim().toLowerCase();
      const p = (document.getElementById('sy_pw')?.value || '').trim();
      if (!u || !p) { toast('Enter username & password', 'loss'); return; }
      toast('Signing in…', 'xp');
      try {
        const res = await TK_API.loginAndGetAll(u, p);
        if (!res || !res.valid) { toast((res && res.error) || 'Invalid login', 'loss'); return; }
        TK_API.setToken(res.token);
        localStorage.setItem(USER_KEY, res.username || u);
        if (res.rev != null) localStorage.setItem(REV_KEY, String(res.rev));
        if (res.data && res.data.tk_state) {
          const parsed = typeof res.data.tk_state === 'string' ? JSON.parse(res.data.tk_state) : res.data.tk_state;
          if (parsed && Array.isArray(parsed.trades)) { state = parsed; saveState(state, true); }
        } else {
          await pushToCloud(true);
        }
        refreshSyncBadge(); fireConfetti();
        toast(res.created ? 'Admin created & synced with Google Sheets!' : 'Signed in & synced!', 'win');
        closeModal(); nav(ui.view);
      } catch (e) { toast('Login failed: ' + (e.message || 'network error'), 'loss'); }
    },
    cloudLogout: async () => {
      try { await TK_API.logout(); } catch (e) {}
      TK_API.clearToken();
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(PEND_KEY);
      refreshSyncBadge(); openSyncModal(); toast('Signed out of cloud sync', 'xp');
    },
    clearAllData: () => {
      if (!confirm('Clear all trades & start fresh? Your rules & targets can be kept.')) return;
      state.trades = []; state.imports = []; state.isDemo = false; state.ruleLogs = {};
      saveState(); toast('Tradebook cleared — ready for your real data!', 'xp'); nav('home');
    }
  };

  /* Keyboard shortcuts */
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('globalSearch')?.focus(); }
    if (e.key === 'Escape') { closeModal(); closeDayDrawer(); toggleMoreSheet(false); }
  });

  /* Online retry & boot */
  window.addEventListener('online', () => {
    if (isCloudConfigured() && TK_API.token && localStorage.getItem(PEND_KEY) === '1') pushToCloud(true);
  });
  if (state.theme === 'light') document.body.classList.add('light');
  nav('home');
  refreshSyncBadge();
  if (isCloudConfigured() && TK_API.token) {
    if (localStorage.getItem(PEND_KEY) === '1') pushToCloud(true);
    else pullFromCloud(true);
  }
})();
