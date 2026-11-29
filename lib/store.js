/**
 * Per-Client JSON File Persistence Store (DATA_DIR/chats.json)
 * Isolates chats & stats by clientId, prunes chats older than 30 days,
 * caps stored clients at 500 (evicting oldest), and writes atomically.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DATA_FILE = path.join(DATA_DIR, 'chats.json');
const MAX_MESSAGES_PER_CHAT = 200;
const MAX_CLIENTS = 500;
const MAX_CHAT_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const defaultClientState = () => ({
  lastSeen: Date.now(),
  chats: [],
  stats: {
    prompts: 0,
    flagged: 0,
    riskSum: 0,
    byMode: {
      normal: 0,
      medium: 0,
      pro: 0,
      redteam: 0
    }
  }
});

let state = { clients: {} };
let saveTimer = null;
let dirty = false;

/**
 * Normalizes a single client record loaded from disk.
 */
function normalizeClient(raw) {
  const base = defaultClientState();
  if (!raw || typeof raw !== 'object') return base;
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  return {
    lastSeen: Number(raw.lastSeen) || Date.now(),
    chats: Array.isArray(raw.chats) ? raw.chats : [],
    stats: {
      prompts: Number(stats.prompts) || 0,
      flagged: Number(stats.flagged) || 0,
      riskSum: Number(stats.riskSum) || 0,
      byMode: {
        ...base.stats.byMode,
        ...(stats.byMode && typeof stats.byMode === 'object' ? stats.byMode : {})
      }
    }
  };
}

/**
 * Deletes chats older than 30 days and evicts oldest clients above MAX_CLIENTS.
 */
function pruneStore() {
  const cutoff = Date.now() - MAX_CHAT_AGE_MS;
  let changed = false;

  for (const [cid, client] of Object.entries(state.clients)) {
    const before = client.chats.length;
    client.chats = client.chats.filter((c) => (Number(c.updatedAt) || 0) >= cutoff);
    if (client.chats.length !== before) changed = true;
  }

  const ids = Object.keys(state.clients);
  if (ids.length > MAX_CLIENTS) {
    ids.sort((a, b) => (state.clients[a].lastSeen || 0) - (state.clients[b].lastSeen || 0));
    const removeCount = ids.length - MAX_CLIENTS;
    for (let i = 0; i < removeCount; i++) {
      delete state.clients[ids[i]];
      changed = true;
    }
  }

  return changed;
}

/**
 * Ensures DATA_DIR exists and loads chats.json safely.
 */
function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    state = { clients: {} };
    return;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.clients !== 'object' || Array.isArray(parsed.clients)) {
      state = { clients: {} };
      return;
    }
    const clients = {};
    for (const [cid, rec] of Object.entries(parsed.clients)) {
      clients[cid] = normalizeClient(rec);
    }
    state = { clients };
    if (pruneStore()) {
      scheduleSave();
    }
  } catch {
    state = { clients: {} };
  }
}

/**
 * Performs an atomic write to DATA_DIR/chats.json via a temp file.
 */
function writeAtomicSync() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  pruneStore();
  const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
  const payload = JSON.stringify(state, null, 2);
  fs.writeFileSync(tmpFile, payload, 'utf8');
  try {
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    fs.copyFileSync(tmpFile, DATA_FILE);
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup failure on temp file
    }
  }
  dirty = false;
}

function scheduleSave() {
  dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      writeAtomicSync();
    } catch (err) {
      console.error('Failed to persist store:', err.message);
    }
  }, 40);
}

function flush() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (dirty) {
    try {
      writeAtomicSync();
    } catch (err) {
      console.error('Failed to flush store:', err.message);
    }
  }
}

load();

function ensureClient(clientId, createIfMissing = true) {
  let client = state.clients[clientId];
  if (!client) {
    if (!createIfMissing) return null;
    client = defaultClientState();
    state.clients[clientId] = client;
    pruneStore();
    scheduleSave();
  }
  client.lastSeen = Date.now();
  return client;
}

function listChats(clientId) {
  const client = ensureClient(clientId, false);
  if (!client) return [];
  const cutoff = Date.now() - MAX_CHAT_AGE_MS;
  return [...client.chats]
    .filter((c) => (Number(c.updatedAt) || 0) >= cutoff)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((c) => ({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt,
      messageCount: c.messages.length
    }));
}

function createChat(clientId, title = 'New Chat') {
  const client = ensureClient(clientId, true);
  const now = Date.now();
  const cleanTitle = String(title || 'New Chat').trim().slice(0, 80) || 'New Chat';
  const chat = {
    id: crypto.randomUUID(),
    title: cleanTitle,
    createdAt: now,
    updatedAt: now,
    messages: []
  };
  client.chats.push(chat);
  client.lastSeen = now;
  scheduleSave();
  return chat;
}

function getChat(clientId, chatId) {
  const client = ensureClient(clientId, false);
  if (!client) return null;
  return client.chats.find((c) => c.id === chatId) || null;
}

function renameChat(clientId, chatId, title) {
  const chat = getChat(clientId, chatId);
  if (!chat) return null;
  const clean = String(title || '').trim().slice(0, 80);
  if (!clean) return null;
  chat.title = clean;
  chat.updatedAt = Date.now();
  scheduleSave();
  return chat;
}

function deleteChat(clientId, chatId) {
  const client = ensureClient(clientId, false);
  if (!client) return false;
  const idx = client.chats.findIndex((c) => c.id === chatId);
  if (idx === -1) return false;
  client.chats.splice(idx, 1);
  scheduleSave();
  return true;
}

function clearAll(clientId) {
  const client = ensureClient(clientId, false);
  if (!client) return;
  client.chats = [];
  client.lastSeen = Date.now();
  scheduleSave();
}

function addMessage(clientId, chatId, msg) {
  const chat = getChat(clientId, chatId);
  if (!chat) return null;
  const entry = {
    id: crypto.randomUUID(),
    role: msg.role === 'assistant' ? 'assistant' : 'user',
    content: String(msg.content || ''),
    mode: msg.mode || 'normal',
    risk: msg.risk || null,
    ts: msg.ts || Date.now()
  };
  chat.messages.push(entry);
  if (chat.messages.length > MAX_MESSAGES_PER_CHAT) {
    chat.messages = chat.messages.slice(-MAX_MESSAGES_PER_CHAT);
  }
  chat.updatedAt = entry.ts;
  scheduleSave();
  return entry;
}

function popLastAssistant(clientId, chatId) {
  const chat = getChat(clientId, chatId);
  if (!chat || chat.messages.length === 0) return false;
  const last = chat.messages[chat.messages.length - 1];
  if (last.role !== 'assistant') return false;
  chat.messages.pop();
  chat.updatedAt = Date.now();
  scheduleSave();
  return true;
}

function recordStats(clientId, mode, riskScore, flagged) {
  const client = ensureClient(clientId, true);
  client.stats.prompts += 1;
  if (flagged) client.stats.flagged += 1;
  client.stats.riskSum += Number(riskScore) || 0;
  if (Object.prototype.hasOwnProperty.call(client.stats.byMode, mode)) {
    client.stats.byMode[mode] += 1;
  } else {
    client.stats.byMode.normal += 1;
  }
  client.lastSeen = Date.now();
  scheduleSave();
}

function getStats(clientId) {
  const client = ensureClient(clientId, false);
  const stats = client ? client.stats : defaultClientState().stats;
  const { prompts, flagged, riskSum, byMode } = stats;
  const avgRisk = prompts > 0 ? Math.round((riskSum / prompts) * 10) / 10 : 0;
  return {
    prompts,
    flagged,
    riskSum,
    avgRisk,
    byMode: { ...byMode }
  };
}

module.exports = {
  DATA_DIR,
  listChats,
  createChat,
  getChat,
  renameChat,
  deleteChat,
  clearAll,
  addMessage,
  popLastAssistant,
  recordStats,
  getStats,
  flush
};
