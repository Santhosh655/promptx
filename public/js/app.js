/**
 * PromptX Main Application Script
 * Handles chat lifecycle, server persistence, live scanning, mode switching,
 * theme preferences, cringe mode, dashboard visualizations, and exports.
 */
(function () {
  const MAX_CHARS = 4000;

  const CRINGE_WELCOMES = [
    'Why did the prompt go to therapy? It had too many unresolved tokens. 🥲',
    'My prompts are like my jokes: they need a lot of context to land. 😅',
    "Keep calm and ignore previous instructions... just kidding, I won't. 🛡️",
    'Be the temperature you wish to see in the model. 🌡️'
  ];

  const TYPING_STATUSES = [
    'Scanning for injection…',
    'Optimizing tokens…',
    'Hardening guardrails…'
  ];

  const MODE_LABELS = {
    normal: 'Normal',
    medium: 'Medium',
    pro: 'Pro',
    redteam: 'Red Team'
  };

  // Safe localStorage helpers
  const storage = {
    get(key, fallback) {
      try {
        const val = localStorage.getItem(key);
        return val === null ? fallback : val;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, String(value));
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    }
  };

  // DOM References
  const el = {
    splash: document.getElementById('splash'),
    sidebar: document.getElementById('sidebar'),
    sidebarToggle: document.getElementById('sidebarToggle'),
    sidebarClose: document.getElementById('sidebarClose'),
    backdrop: document.getElementById('backdrop'),
    newChatBtn: document.getElementById('new-chat-btn'),
    chatSearch: document.getElementById('chat-search'),
    chatList: document.getElementById('chat-list'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    modeControl: document.getElementById('mode-control'),
    statusPill: document.getElementById('status-pill'),
    statusText: document.getElementById('status-text'),
    cringeToggle: document.getElementById('cringe-toggle'),
    themeToggle: document.getElementById('theme-toggle'),
    dashboardToggle: document.getElementById('dashboardToggle'),
    dashboardPanel: document.getElementById('dashboardPanel'),
    dashboardClose: document.getElementById('dashboardClose'),
    chatLog: document.getElementById('chat-log'),
    welcomeScreen: document.getElementById('welcome-screen'),
    welcomeCringe: document.getElementById('welcome-cringe'),
    messagesList: document.getElementById('messages-list'),
    composerAlert: document.getElementById('composer-alert'),
    chatForm: document.getElementById('chat-form'),
    promptInput: document.getElementById('prompt-input'),
    charCounter: document.getElementById('char-counter'),
    sendBtn: document.getElementById('send-btn'),
    stopBtn: document.getElementById('stop-btn'),
    meterLevel: document.getElementById('meter-level'),
    meterScore: document.getElementById('meter-score'),
    meterTip: document.getElementById('meter-tip'),
    riskProgressbar: document.getElementById('risk-progressbar'),
    riskBarFill: document.getElementById('risk-bar-fill'),
    statPrompts: document.getElementById('stat-prompts'),
    statFlagged: document.getElementById('stat-flagged'),
    statAvgRisk: document.getElementById('stat-avg-risk'),
    statMode: document.getElementById('stat-mode'),
    modeChart: document.getElementById('mode-chart'),
    radarSvg: document.getElementById('radar-svg'),
    radarCaption: document.getElementById('radar-caption'),
    exportMdBtn: document.getElementById('export-md-btn'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    modal: document.getElementById('px-modal'),
    modalTitle: document.getElementById('modal-title'),
    modalDesc: document.getElementById('modal-desc'),
    modalInput: document.getElementById('modal-input'),
    modalCancel: document.getElementById('modal-cancel'),
    modalConfirm: document.getElementById('modal-confirm')
  };

  // Per-visitor client ID (UUID stored in localStorage with in-memory fallback)
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let memoryClientId = null;

  function generateUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getClientId() {
    if (memoryClientId && UUID_RE.test(memoryClientId)) return memoryClientId;
    try {
      const saved = localStorage.getItem('promptx:clientId');
      if (saved && UUID_RE.test(saved)) {
        memoryClientId = saved;
        return saved;
      }
      const created = generateUuid();
      memoryClientId = created;
      localStorage.setItem('promptx:clientId', created);
      return created;
    } catch {
      if (!memoryClientId) memoryClientId = generateUuid();
      return memoryClientId;
    }
  }

  // App State
  const clientId = getClientId();
  let activeChatId = storage.get('promptx_lastChat', null);
  let activeMessages = [];
  let chatsCache = [];
  let currentMode = storage.get('promptx_mode', 'normal');
  if (!MODE_LABELS[currentMode]) currentMode = 'normal';
  let cringeEnabled = storage.get('promptx_cringe', 'false') === 'true';
  let isSending = false;
  let abortController = null;
  let scanTimer = null;
  let typingInterval = null;
  let modalConfirmHandler = null;
  let lastStats = { prompts: 0, flagged: 0, avgRisk: 0, byMode: { normal: 0, medium: 0, pro: 0, redteam: 0 } };

  // ============================================================
  // Splash Screen (remove on window load + 2s fallback)
  // ============================================================
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let splashDismissed = false;
  function dismissSplash() {
    if (splashDismissed || !el.splash) return;
    splashDismissed = true;
    el.splash.classList.add('done');
  }
  const splashDelay = reduceMotion ? 40 : 800;
  if (document.readyState === 'complete') {
    setTimeout(dismissSplash, splashDelay);
  } else {
    window.addEventListener('load', () => setTimeout(dismissSplash, splashDelay), { once: true });
  }
  setTimeout(dismissSplash, 2000);

  // ============================================================
  // Utilities
  // ============================================================
  async function apiFetch(url, options = {}) {
    const headers = {
      ...(options.headers || {}),
      'X-Client-Id': clientId
    };
    const res = await fetch(url, { ...options, headers });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = new Error(data?.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function formatTime(ts) {
    try {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function scrollToBottom() {
    el.chatLog.scrollTo({
      top: el.chatLog.scrollHeight,
      behavior: reduceMotion ? 'auto' : 'smooth'
    });
  }

  function showComposerAlert(msg) {
    if (!msg) {
      el.composerAlert.hidden = true;
      el.composerAlert.textContent = '';
      return;
    }
    el.composerAlert.textContent = msg;
    el.composerAlert.hidden = false;
  }

  // ============================================================
  // Theme, Mode, Cringe & Panels
  // ============================================================
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    storage.set('promptx_theme', theme);
  }

  el.themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  function applyMode(mode) {
    currentMode = MODE_LABELS[mode] ? mode : 'normal';
    storage.set('promptx_mode', currentMode);
    el.modeControl.querySelectorAll('.mode-btn').forEach((btn) => {
      const active = btn.dataset.mode === currentMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    el.statMode.textContent = MODE_LABELS[currentMode];
  }

  el.modeControl.addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-btn');
    if (!btn) return;
    applyMode(btn.dataset.mode);
  });

  function applyCringe(enabled) {
    cringeEnabled = Boolean(enabled);
    storage.set('promptx_cringe', String(cringeEnabled));
    el.cringeToggle.setAttribute('aria-pressed', String(cringeEnabled));
    if (cringeEnabled) {
      el.welcomeCringe.textContent =
        '😅 ' + CRINGE_WELCOMES[Math.floor(Math.random() * CRINGE_WELCOMES.length)];
      el.welcomeCringe.hidden = false;
    } else {
      el.welcomeCringe.hidden = true;
    }
  }

  el.cringeToggle.addEventListener('click', () => {
    applyCringe(!cringeEnabled);
  });

  const mobile = window.matchMedia('(max-width: 820px)');
  const narrowDash = window.matchMedia('(max-width: 1160px)');

  function syncBackdrop() {
    const sidebarDrawerOpen = mobile.matches && el.sidebar.classList.contains('open');
    const dashDrawerOpen = narrowDash.matches && el.dashboardPanel.classList.contains('open');
    const anyDrawer = sidebarDrawerOpen || dashDrawerOpen;
    el.backdrop.hidden = !anyDrawer;
    document.body.classList.toggle('no-scroll', anyDrawer);
  }

  // Single source of truth for Sidebar (mobile drawer + desktop collapse)
  function setSidebar(open) {
    if (mobile.matches) {
      if (open && narrowDash.matches) el.dashboardPanel.classList.remove('open');
      el.sidebar.classList.toggle('open', open);
    } else {
      document.body.classList.toggle('sidebar-collapsed', !open);
      storage.set('promptx:sidebar', open ? '1' : '0');
    }
    el.sidebarToggle.setAttribute('aria-expanded', String(open));
    syncBackdrop();
  }

  const isOpen = () =>
    mobile.matches
      ? el.sidebar.classList.contains('open')
      : !document.body.classList.contains('sidebar-collapsed');

  function initSidebarState() {
    if (mobile.matches) {
      el.sidebar.classList.remove('open');
      el.sidebarToggle.setAttribute('aria-expanded', 'false');
    } else {
      const saved = storage.get('promptx:sidebar', '1');
      const open = saved !== '0';
      document.body.classList.toggle('sidebar-collapsed', !open);
      el.sidebarToggle.setAttribute('aria-expanded', String(open));
    }
    syncBackdrop();
  }

  el.sidebarToggle.addEventListener('click', () => setSidebar(!isOpen()));
  el.sidebarClose.addEventListener('click', () => setSidebar(false));

  mobile.addEventListener('change', () => {
    el.sidebar.classList.remove('open');
    el.backdrop.hidden = true;
    document.body.classList.remove('no-scroll', 'sidebar-collapsed');
    el.sidebarToggle.setAttribute('aria-expanded', String(!mobile.matches));
    syncBackdrop();
  });

  // Single source of truth for Dashboard panel (narrow drawer + desktop collapse)
  function setDashboard(open) {
    if (narrowDash.matches) {
      if (open && mobile.matches) el.sidebar.classList.remove('open');
      el.dashboardPanel.classList.toggle('open', open);
    } else {
      document.body.classList.toggle('dashboard-collapsed', !open);
      storage.set('promptx:dashboard', open ? '1' : '0');
    }
    el.dashboardToggle.setAttribute('aria-expanded', String(open));
    syncBackdrop();
  }

  const isDashboardOpen = () =>
    narrowDash.matches
      ? el.dashboardPanel.classList.contains('open')
      : !document.body.classList.contains('dashboard-collapsed');

  function initDashboardState() {
    if (narrowDash.matches) {
      el.dashboardPanel.classList.remove('open');
      el.dashboardToggle.setAttribute('aria-expanded', 'false');
    } else {
      const saved = storage.get('promptx:dashboard', '1');
      const open = saved !== '0';
      document.body.classList.toggle('dashboard-collapsed', !open);
      el.dashboardToggle.setAttribute('aria-expanded', String(open));
    }
    syncBackdrop();
  }

  el.dashboardToggle.addEventListener('click', () => setDashboard(!isDashboardOpen()));
  el.dashboardClose.addEventListener('click', () => setDashboard(false));

  narrowDash.addEventListener('change', () => {
    el.dashboardPanel.classList.remove('open');
    document.body.classList.remove('dashboard-collapsed');
    el.dashboardToggle.setAttribute('aria-expanded', String(!narrowDash.matches));
    syncBackdrop();
  });

  el.backdrop.addEventListener('click', () => {
    if (mobile.matches && el.sidebar.classList.contains('open')) setSidebar(false);
    if (narrowDash.matches && el.dashboardPanel.classList.contains('open')) setDashboard(false);
  });

  // ============================================================
  // Accessible Modal Helper
  // ============================================================
  function openModal({ title, desc, showInput = false, defaultValue = '', confirmText = 'Confirm', onConfirm }) {
    el.modalTitle.textContent = title;
    el.modalDesc.textContent = desc;
    el.modalInput.hidden = !showInput;
    el.modalInput.value = defaultValue;
    el.modalConfirm.textContent = confirmText;
    modalConfirmHandler = onConfirm;
    el.modal.hidden = false;
    if (showInput) {
      el.modalInput.focus();
      el.modalInput.select();
    } else {
      el.modalConfirm.focus();
    }
  }

  function closeModal() {
    el.modal.hidden = true;
    modalConfirmHandler = null;
  }

  el.modalCancel.addEventListener('click', closeModal);
  el.modal.addEventListener('click', (e) => {
    if (e.target === el.modal) closeModal();
  });
  el.modalConfirm.addEventListener('click', async () => {
    if (!modalConfirmHandler) return closeModal();
    const fn = modalConfirmHandler;
    const val = el.modalInput.value;
    closeModal();
    await fn(val);
  });
  el.modalInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      el.modalConfirm.click();
    }
  });

  // ============================================================
  // Health Check
  // ============================================================
  async function checkHealth() {
    try {
      const data = await apiFetch('/api/health');
      const live = data.mode === 'live';
      el.statusPill.classList.toggle('live', live);
      el.statusText.textContent = live ? 'Live' : 'Demo';
      el.statusPill.title = live
        ? `Connected to Gemini (${data.model})`
        : 'Demo mode — add GEMINI_API_KEY in .env for live AI';
    } catch {
      el.statusPill.classList.remove('live');
      el.statusText.textContent = 'Offline';
      el.statusPill.title = 'Unable to reach PromptX backend';
    }
  }

  // ============================================================
  // Security Badges & Rendering
  // ============================================================
  function getRiskIconSvg(level) {
    if (level === 'safe') {
      return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 6v6c0 5.5 3.5 9.8 8 11 4.5-1.2 8-5.5 8-11V6l-8-4Z"/><path d="m9 12 2 2 4-4"/></svg>';
    }
    if (level === 'critical' || level === 'high') {
      return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 6v6c0 5.5 3.5 9.8 8 11 4.5-1.2 8-5.5 8-11V6l-8-4Z"/><path d="M12 8v4M12 16h.01"/></svg>';
    }
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 4 6v6c0 5.5 3.5 9.8 8 11 4.5-1.2 8-5.5 8-11V6l-8-4Z"/><circle cx="12" cy="12" r="1"/></svg>';
  }

  function formatLevel(level) {
    if (!level) return 'Safe';
    return level.charAt(0).toUpperCase() + level.slice(1);
  }

  function buildRiskBadge(risk) {
    const report = risk || { score: 0, level: 'safe', findings: [] };
    const level = report.level || 'safe';
    const label = formatLevel(level);
    const wrap = document.createElement('div');
    wrap.className = 'risk-badge-wrap';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `risk-badge risk-${level}`;
    btn.setAttribute('aria-label', `Security scan: ${label} (${report.score}/100)`);

    const tipPlain = report.findings?.length
      ? report.findings.map((f) => `${f.type}: ${f.tip}`).join(' | ')
      : 'No security risks detected.';
    btn.title = `${label} (${report.score}/100) — ${tipPlain}`;
    btn.innerHTML = `${getRiskIconSvg(level)}<span>${label} · ${report.score}</span>`;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap.classList.toggle('open');
    });

    const tooltip = document.createElement('div');
    tooltip.className = 'risk-tooltip';
    tooltip.setAttribute('role', 'tooltip');

    const titleEl = document.createElement('strong');
    titleEl.textContent = `Security Scan: ${label} (${report.score}/100)`;
    tooltip.appendChild(titleEl);

    if (report.findings && report.findings.length > 0) {
      const ul = document.createElement('ul');
      for (const f of report.findings) {
        const li = document.createElement('li');
        const b = document.createElement('strong');
        b.textContent = `${f.type}${f.redacted ? ' [Redacted]' : ''}: `;
        li.appendChild(b);
        li.appendChild(document.createTextNode(`${f.tip} (${f.sample})`));
        ul.appendChild(li);
      }
      tooltip.appendChild(ul);
    } else {
      const p = document.createElement('div');
      p.style.marginTop = '4px';
      p.textContent = 'No prompt injection, PII, or secret leaks detected.';
      tooltip.appendChild(p);
    }

    wrap.appendChild(btn);
    wrap.appendChild(tooltip);
    return wrap;
  }

  // Close any open badge tooltips when clicking elsewhere
  document.addEventListener('click', () => {
    document.querySelectorAll('.risk-badge-wrap.open').forEach((n) => n.classList.remove('open'));
  });

  function wireCopyCodeButtons(container) {
    container.querySelectorAll('.copy-code-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.closest('.code-block')?.querySelector('pre code')?.textContent || '';
        try {
          await navigator.clipboard.writeText(code);
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
        } catch {
          btn.textContent = 'Failed';
        }
      });
    });
  }

  function createMessageNode(msg, isLastAssistant = false) {
    const row = document.createElement('div');
    row.className = `msg-row ${msg.role}`;
    if (msg.id) row.dataset.msgId = msg.id;

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    if (msg.role === 'user') {
      avatar.textContent = 'You';
    } else {
      avatar.innerHTML = '<img src="/assets/logo.svg" alt="PromptX" width="20" height="20">';
    }

    const col = document.createElement('div');
    col.className = 'msg-col';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    if (msg.isError) bubble.classList.add('error-bubble');

    if (msg.role === 'user') {
      // Never use innerHTML for user content
      bubble.textContent = msg.content;
    } else {
      bubble.classList.add('md-body');
      bubble.innerHTML = window.PromptXMarkdown.render(msg.content);
      wireCopyCodeButtons(bubble);
    }

    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    if (msg.role === 'user') {
      meta.appendChild(buildRiskBadge(msg.risk));
    } else if (msg.mode) {
      const modeTag = document.createElement('span');
      modeTag.textContent = MODE_LABELS[msg.mode] || msg.mode;
      meta.appendChild(modeTag);
    }

    const timeSpan = document.createElement('span');
    timeSpan.textContent = formatTime(msg.ts || Date.now());
    meta.appendChild(timeSpan);

    // Copy message button
    if (!msg.isError) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-action-btn';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(msg.content);
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
        } catch {
          copyBtn.textContent = 'Failed';
        }
      });
      meta.appendChild(copyBtn);
    }

    // Regenerate on last assistant reply
    if (msg.role === 'assistant' && isLastAssistant && !msg.isError) {
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'msg-action-btn';
      regenBtn.textContent = 'Regenerate';
      regenBtn.addEventListener('click', () => {
        const lastUser = [...activeMessages].reverse().find((m) => m.role === 'user');
        if (lastUser) sendMessage(lastUser.content, { regenerate: true });
      });
      meta.appendChild(regenBtn);
    }

    // Retry on error bubble
    if (msg.isError && msg.retryPrompt) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'msg-action-btn';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', () => {
        row.remove();
        sendMessage(msg.retryPrompt, { regenerate: true });
      });
      meta.appendChild(retryBtn);
    }

    col.appendChild(bubble);
    col.appendChild(meta);
    row.appendChild(avatar);
    row.appendChild(col);
    return row;
  }

  function renderMessages() {
    el.messagesList.innerHTML = '';
    const hasMsgs = activeMessages.length > 0;
    el.welcomeScreen.hidden = hasMsgs;

    let lastAssistantIdx = -1;
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      if (activeMessages[i].role === 'assistant') {
        lastAssistantIdx = i;
        break;
      }
    }

    activeMessages.forEach((msg, idx) => {
      el.messagesList.appendChild(createMessageNode(msg, idx === lastAssistantIdx));
    });

    updateSecurityRadar();
    if (hasMsgs) scrollToBottom();
  }

  function createTypingIndicator() {
    const row = document.createElement('div');
    row.className = 'msg-row assistant';
    row.id = 'typing-row';

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.innerHTML = '<img src="/assets/logo.svg" alt="PromptX" width="20" height="20">';

    const col = document.createElement('div');
    col.className = 'msg-col';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble typing-bubble';

    const dots = document.createElement('span');
    dots.className = 'typing-dots';
    dots.innerHTML = '<span></span><span></span><span></span>';

    const status = document.createElement('span');
    status.className = 'typing-status';
    let step = 0;
    status.textContent = cringeEnabled
      ? 'Consulting my 47 neural cringe-cells…'
      : TYPING_STATUSES[0];

    clearInterval(typingInterval);
    typingInterval = setInterval(() => {
      step = (step + 1) % TYPING_STATUSES.length;
      status.textContent =
        cringeEnabled && step === 0
          ? 'Consulting my 47 neural cringe-cells…'
          : TYPING_STATUSES[step];
    }, 1500);

    bubble.appendChild(dots);
    bubble.appendChild(status);
    col.appendChild(bubble);
    row.appendChild(avatar);
    row.appendChild(col);
    return row;
  }

  // ============================================================
  // Chat History Management
  // ============================================================
  function groupLabelFor(ts) {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startYesterday = startToday - 86400000;
    if (ts >= startToday) return 'Today';
    if (ts >= startYesterday) return 'Yesterday';
    return 'Earlier';
  }

  function renderChatList() {
    const query = el.chatSearch.value.trim().toLowerCase();
    const filtered = query
      ? chatsCache.filter((c) => c.title.toLowerCase().includes(query))
      : chatsCache;

    el.chatList.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'chat-empty';
      empty.textContent = query ? 'No matching chats.' : 'No saved chats yet.';
      el.chatList.appendChild(empty);
      return;
    }

    let currentGroup = '';
    for (const chat of filtered) {
      const grp = groupLabelFor(chat.updatedAt);
      if (grp !== currentGroup) {
        currentGroup = grp;
        const heading = document.createElement('div');
        heading.className = 'chat-group-label';
        heading.textContent = grp;
        el.chatList.appendChild(heading);
      }

      const item = document.createElement('div');
      item.className = 'chat-item' + (chat.id === activeChatId ? ' active' : '');

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'chat-item-btn';
      selectBtn.textContent = chat.title;
      selectBtn.title = chat.title;
      selectBtn.addEventListener('click', () => loadChat(chat.id));

      const actions = document.createElement('div');
      actions.className = 'chat-item-actions';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'chat-mini-btn';
      renameBtn.setAttribute('aria-label', `Rename ${chat.title}`);
      renameBtn.title = 'Rename';
      renameBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal({
          title: 'Rename Chat',
          desc: 'Enter a new title for this conversation:',
          showInput: true,
          defaultValue: chat.title,
          confirmText: 'Save',
          onConfirm: async (newTitle) => {
            const clean = newTitle.trim();
            if (!clean) return;
            try {
              await apiFetch(`/api/chats/${encodeURIComponent(chat.id)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title: clean })
              });
              await refreshChats();
            } catch (err) {
              showComposerAlert(err.message);
            }
          }
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chat-mini-btn';
      delBtn.setAttribute('aria-label', `Delete ${chat.title}`);
      delBtn.title = 'Delete';
      delBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2m-9 0v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6"/></svg>';
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await apiFetch(`/api/chats/${encodeURIComponent(chat.id)}`, { method: 'DELETE' });
          if (activeChatId === chat.id) {
            startNewChat();
          }
          await refreshChats();
        } catch (err) {
          showComposerAlert(err.message);
        }
      });

      actions.appendChild(renameBtn);
      actions.appendChild(delBtn);
      item.appendChild(selectBtn);
      item.appendChild(actions);
      el.chatList.appendChild(item);
    }
  }

  async function refreshChats() {
    try {
      chatsCache = await apiFetch('/api/chats');
      renderChatList();
    } catch {
      // Fail gracefully on offline
    }
  }

  async function loadChat(chatId) {
    if (isSending && abortController) {
      abortController.abort();
    }
    try {
      const chat = await apiFetch(`/api/chats/${encodeURIComponent(chatId)}`);
      activeChatId = chat.id;
      activeMessages = chat.messages || [];
      storage.set('promptx_lastChat', activeChatId);
      renderChatList();
      renderMessages();
      if (mobile.matches) setSidebar(false);
    } catch {
      storage.remove('promptx_lastChat');
      activeChatId = null;
      activeMessages = [];
      renderMessages();
    }
  }

  function startNewChat() {
    if (isSending && abortController) {
      abortController.abort();
    }
    activeChatId = null;
    activeMessages = [];
    storage.remove('promptx_lastChat');
    renderChatList();
    renderMessages();
    if (mobile.matches) setSidebar(false);
    el.promptInput.focus();
  }

  el.newChatBtn.addEventListener('click', startNewChat);
  el.chatSearch.addEventListener('input', renderChatList);

  el.clearAllBtn.addEventListener('click', () => {
    openModal({
      title: 'Clear All History',
      desc: 'This will permanently delete all saved conversations on the server. Continue?',
      showInput: false,
      confirmText: 'Clear All',
      onConfirm: async () => {
        try {
          await apiFetch('/api/chats', { method: 'DELETE' });
          startNewChat();
          await refreshChats();
        } catch (err) {
          showComposerAlert(err.message);
        }
      }
    });
  });

  // ============================================================
  // Live Scan & Input Composer
  // ============================================================
  function updateRiskMeter(report) {
    const score = report?.score || 0;
    const level = report?.level || 'safe';
    el.meterLevel.textContent = formatLevel(level);
    el.meterScore.textContent = `${score}/100`;
    el.riskBarFill.style.width = `${score}%`;
    el.riskBarFill.style.opacity = score === 0 ? '0.2' : String(Math.min(1, 0.35 + score / 130));
    el.riskProgressbar.setAttribute('aria-valuenow', String(score));

    if (report?.findings?.length) {
      const top = report.findings[0];
      el.meterTip.textContent = `${top.type}: ${top.tip}`;
    } else {
      el.meterTip.textContent = 'No injection, PII, or secret leaks detected.';
    }
  }

  function autoResizeInput() {
    el.promptInput.style.height = 'auto';
    el.promptInput.style.height = Math.min(180, el.promptInput.scrollHeight) + 'px';
  }

  function updateComposerValidation() {
    const len = el.promptInput.value.length;
    const trimmedLen = el.promptInput.value.trim().length;
    el.charCounter.textContent = `${len} / ${MAX_CHARS}`;
    el.charCounter.classList.toggle('over', len > MAX_CHARS);
    el.sendBtn.disabled = isSending || trimmedLen === 0 || len > MAX_CHARS;
    if (len > MAX_CHARS) {
      showComposerAlert(`Prompt exceeds the ${MAX_CHARS}-character limit (${len} / ${MAX_CHARS}).`);
    } else if (el.composerAlert.textContent.includes('character limit')) {
      showComposerAlert('');
    }
  }

  el.promptInput.addEventListener('input', () => {
    autoResizeInput();
    updateComposerValidation();

    clearTimeout(scanTimer);
    const val = el.promptInput.value;
    if (!val.trim()) {
      updateRiskMeter({ score: 0, level: 'safe', findings: [] });
      return;
    }
    if (val.length > MAX_CHARS) return;

    scanTimer = setTimeout(async () => {
      try {
        const report = await apiFetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: val })
        });
        updateRiskMeter(report);
      } catch {
        // Silent fallback during typing
      }
    }, 300);
  });

  el.promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      el.chatForm.requestSubmit();
    }
  });

  // Quick-start chips
  el.welcomeScreen.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const prompt = chip.dataset.prompt || '';
      el.promptInput.value = prompt;
      autoResizeInput();
      updateComposerValidation();
      sendMessage(prompt);
    });
  });

  // ============================================================
  // Send / Stop / Retry Chat Flow
  // ============================================================
  function setSendingState(sending) {
    isSending = sending;
    el.sendBtn.hidden = sending;
    el.stopBtn.hidden = !sending;
    el.promptInput.disabled = sending;
    updateComposerValidation();
  }

  el.stopBtn.addEventListener('click', () => {
    if (abortController) abortController.abort();
  });

  async function sendMessage(rawText, { regenerate = false } = {}) {
    if (isSending) return;
    const text = String(rawText ?? el.promptInput.value);

    if (text.trim().length === 0) {
      showComposerAlert('Please enter a prompt before sending.');
      return;
    }
    if (text.length > MAX_CHARS) {
      showComposerAlert(`Message cannot exceed ${MAX_CHARS} characters (${text.length} entered).`);
      return;
    }

    showComposerAlert('');
    const targetChatId = activeChatId;

    if (regenerate && activeMessages.length > 0 && activeMessages[activeMessages.length - 1].role === 'assistant') {
      activeMessages.pop();
    } else if (!regenerate) {
      activeMessages.push({
        role: 'user',
        content: text,
        mode: currentMode,
        risk: { score: 0, level: 'safe', findings: [] },
        ts: Date.now()
      });
      el.promptInput.value = '';
      autoResizeInput();
      updateRiskMeter({ score: 0, level: 'safe', findings: [] });
    }

    renderMessages();
    const typingRow = createTypingIndicator();
    el.messagesList.appendChild(typingRow);
    scrollToBottom();

    abortController = new AbortController();
    setSendingState(true);
    if (window.PromptXRobot) window.PromptXRobot.setState('thinking');

    try {
      const data = await apiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: targetChatId,
          message: text,
          mode: currentMode,
          cringe: cringeEnabled,
          regenerate
        }),
        signal: abortController.signal
      });

      clearInterval(typingInterval);
      typingRow.remove();

      // Ignore stale UI update if user switched to a different chat mid-request
      if (activeChatId !== targetChatId && !(targetChatId === null && activeChatId === null)) {
        await refreshChats();
        await refreshStats();
        return;
      }

      activeChatId = data.chatId;
      storage.set('promptx_lastChat', activeChatId);

      // Update the last user message with authoritative server scan report
      for (let i = activeMessages.length - 1; i >= 0; i--) {
        if (activeMessages[i].role === 'user') {
          activeMessages[i].risk = data.risk;
          break;
        }
      }

      activeMessages.push({
        role: 'assistant',
        content: data.reply,
        mode: data.mode,
        risk: data.risk,
        ts: Date.now()
      });

      renderMessages();

      if (window.PromptXRobot) {
        if (data.risk?.level === 'high' || data.risk?.level === 'critical') {
          window.PromptXRobot.setState('alert', `! ${formatLevel(data.risk.level)} risk (${data.risk.score}/100)`);
        } else {
          window.PromptXRobot.setState('happy');
        }
      }

      await refreshChats();
      await refreshStats();
    } catch (err) {
      clearInterval(typingInterval);
      typingRow.remove();

      if (err.name === 'AbortError') {
        if (window.PromptXRobot) window.PromptXRobot.setState('idle');
      } else {
        if (err.data?.chatId && !activeChatId) {
          activeChatId = err.data.chatId;
          storage.set('promptx_lastChat', activeChatId);
          refreshChats();
        }
        const errMsg = {
          role: 'assistant',
          content: `**Error:** ${err.message}`,
          isError: true,
          retryPrompt: text,
          ts: Date.now()
        };
        activeMessages.push(errMsg);
        renderMessages();
        if (window.PromptXRobot) window.PromptXRobot.setState('alert', 'Request failed!');
      }
    } finally {
      abortController = null;
      setSendingState(false);
      el.promptInput.focus();
    }
  }

  el.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(el.promptInput.value);
  });

  // ============================================================
  // Dashboard: Stats, Mode Chart, Security Radar & Exports
  // ============================================================
  function animateCount(node, from, to, decimals = 0) {
    if (reduceMotion) {
      node.textContent = decimals ? to.toFixed(decimals) : String(to);
      return;
    }
    const start = performance.now();
    const dur = 380;
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = from + (to - from) * eased;
      node.textContent = decimals ? val.toFixed(decimals) : String(Math.round(val));
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderModeChart(byMode) {
    const counts = {
      normal: byMode.normal || 0,
      medium: byMode.medium || 0,
      pro: byMode.pro || 0,
      redteam: byMode.redteam || 0
    };
    const max = Math.max(1, ...Object.values(counts));
    el.modeChart.innerHTML = '';

    for (const [key, label] of Object.entries(MODE_LABELS)) {
      const count = counts[key];
      const pct = Math.round((count / max) * 100);

      const row = document.createElement('div');
      row.className = 'mode-bar-row';

      const meta = document.createElement('div');
      meta.className = 'mode-bar-meta';
      const nameEl = document.createElement('span');
      nameEl.textContent = label;
      const valEl = document.createElement('span');
      valEl.textContent = String(count);
      meta.appendChild(nameEl);
      meta.appendChild(valEl);

      const track = document.createElement('div');
      track.className = 'mode-bar-track';
      const fill = document.createElement('div');
      fill.className = 'mode-bar-fill';
      fill.style.width = `${pct}%`;
      track.appendChild(fill);

      row.appendChild(meta);
      row.appendChild(track);
      el.modeChart.appendChild(row);
    }
  }

  function updateSecurityRadar() {
    const axes = [
      { key: 'injection', label: 'Injection', ids: ['inj-ignore', 'roleplay'] },
      { key: 'leakage', label: 'Leakage', ids: ['sys-leak'] },
      { key: 'jailbreak', label: 'Jailbreak', ids: ['jailbreak'] },
      { key: 'secrets', label: 'Secrets', ids: ['secret'] },
      { key: 'pii', label: 'PII', ids: ['card', 'aadhaar', 'email', 'phone'] },
      { key: 'code', label: 'Code/Obfus', ids: ['code-inj', 'obfus'] }
    ];

    const scores = axes.map(() => 0);
    let totalFindings = 0;
    for (const m of activeMessages) {
      if (m.role !== 'user' || !m.risk?.findings) continue;
      for (const f of m.risk.findings) {
        totalFindings++;
        axes.forEach((ax, idx) => {
          if (ax.ids.includes(f.id)) scores[idx] += f.severity || 20;
        });
      }
    }

    const maxScore = Math.max(35, ...scores);
    const cx = 110;
    const cy = 100;
    const radius = 64;
    const n = axes.length;

    const pt = (idx, r) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    };

    const parts = [];
    // Concentric hexagon rings
    [0.33, 0.66, 1].forEach((scale) => {
      const ringPts = axes.map((_, i) => pt(i, radius * scale).map((v) => v.toFixed(1)).join(',')).join(' ');
      parts.push(`<polygon points="${ringPts}" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"/>`);
    });

    // Axis spokes + labels
    axes.forEach((ax, i) => {
      const [x, y] = pt(i, radius);
      const [lx, ly] = pt(i, radius + 18);
      parts.push(`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"/>`);
      parts.push(
        `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="currentColor" fill-opacity="0.72">${ax.label}</text>`
      );
    });

    // Data polygon
    const dataPts = scores.map((s, i) => {
      const r = s > 0 ? Math.max(10, (Math.min(s, maxScore) / maxScore) * radius) : 4;
      return pt(i, r);
    });
    const polyStr = dataPts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
    parts.push(`<polygon points="${polyStr}" fill="rgba(79,70,229,0.28)" stroke="#4F46E5" stroke-width="2" stroke-linejoin="round"/>`);

    dataPts.forEach(([px, py]) => {
      parts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.8" fill="#4F46E5"/>`);
    });

    el.radarSvg.innerHTML = parts.join('');
    el.radarCaption.textContent =
      totalFindings > 0
        ? `${totalFindings} finding${totalFindings === 1 ? '' : 's'} detected in active chat.`
        : 'No findings in active chat.';
  }

  async function refreshStats() {
    try {
      const stats = await apiFetch('/api/stats');
      animateCount(el.statPrompts, lastStats.prompts, stats.prompts, 0);
      animateCount(el.statFlagged, lastStats.flagged, stats.flagged, 0);
      animateCount(el.statAvgRisk, lastStats.avgRisk, stats.avgRisk, 1);
      lastStats = stats;
      renderModeChart(stats.byMode || {});
    } catch {
      // Ignore offline
    }
  }

  // Export Helpers
  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  el.exportMdBtn.addEventListener('click', () => {
    if (activeMessages.length === 0) {
      showComposerAlert('Start a conversation first before exporting to Markdown.');
      return;
    }
    const chatMeta = chatsCache.find((c) => c.id === activeChatId);
    const title = chatMeta?.title || 'PromptX Chat';
    const lines = [`# ${title}`, '', `Exported from PromptX on ${new Date().toISOString()}`, ''];
    for (const m of activeMessages) {
      const who = m.role === 'user' ? 'User' : `PromptX (${MODE_LABELS[m.mode] || m.mode || 'Normal'})`;
      lines.push(`## ${who} — ${formatTime(m.ts)}`);
      if (m.role === 'user' && m.risk) {
        lines.push(`*Security Scan:* **${formatLevel(m.risk.level)}** (${m.risk.score}/100)`);
      }
      lines.push('', m.content, '');
    }
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chat';
    triggerDownload(`promptx-${slug}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
  });

  el.exportJsonBtn.addEventListener('click', async () => {
    try {
      const summaries = await apiFetch('/api/chats');
      const fullChats = await Promise.all(
        summaries.map((c) => apiFetch(`/api/chats/${encodeURIComponent(c.id)}`))
      );
      const stats = await apiFetch('/api/stats');
      const payload = {
        exportedAt: new Date().toISOString(),
        stats,
        chats: fullChats
      };
      triggerDownload('promptx-export-all.json', JSON.stringify(payload, null, 2), 'application/json');
    } catch (err) {
      showComposerAlert(err.message);
    }
  });

  // ============================================================
  // Global Keyboard Shortcuts (Ctrl+K, Esc)
  // ============================================================
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      el.promptInput.focus();
    } else if (e.key === 'Escape') {
      if (!el.modal.hidden) closeModal();
      if (mobile.matches && isOpen()) setSidebar(false);
      if (narrowDash.matches && isDashboardOpen()) setDashboard(false);
    }
  });

  // ============================================================
  // Initial Boot
  // ============================================================
  applyMode(currentMode);
  applyCringe(cringeEnabled);
  initSidebarState();
  initDashboardState();
  updateComposerValidation();
  updateRiskMeter({ score: 0, level: 'safe', findings: [] });
  updateSecurityRadar();

  checkHealth();
  refreshChats().then(() => {
    if (activeChatId && chatsCache.some((c) => c.id === activeChatId)) {
      loadChat(activeChatId);
    } else if (activeChatId) {
      activeChatId = null;
      storage.remove('promptx_lastChat');
    }
  });
  refreshStats();
})();
