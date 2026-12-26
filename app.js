'use strict';

(() => {
  const IDLE_LIMIT = 15 * 60 * 1000;
  const PAGE_SIZE = 24;
  const APP_VERSION = '2.2.0';
  const DATA_SOURCE = document.querySelector('meta[name="heye-data-source"]')?.content || 'embedded';
  const REMOTE_MODE = DATA_SOURCE === 'github-private';
  const DATA_REPO = 'yun-ai-base/hinge-intimacy';
  const REMEMBER_TTL = 30 * 24 * 60 * 60 * 1000;
  const REMEMBER_DB = 'heye-device-v1';
  const REMEMBER_STORE = 'remembered';
  const REMEMBER_AAD = new TextEncoder().encode('heye/v1/remembered');
  const AAD = new TextEncoder().encode('heye/v1/content');
  const MEDIA_AAD_PREFIX = 'heye/v1/media/';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const numberFmt = new Intl.NumberFormat('en-US');

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (n) => numberFmt.format(Number(n) || 0);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const enc = encodeURIComponent;
  const tx = (zh, en) => (ui.lang === 'en' ? en : zh);

  const ui = {
    content: null, mediaKey: null, mediaUrls: new Map(), guideById: new Map(), categoryById: new Map(), difficultyByKey: new Map(), searchIndex: new Map(),
    masked: false, galleryCategory: 'all', galleryDifficulty: 'all', galleryQuery: '', galleryPage: 1,
    lang: 'zh', busy: false, lastActivity: Date.now(), idleTimer: null, toastTimer: null, currentGuideId: null, remembered: null
  };

  const gate = $('#gate');
  const app = $('#app');
  const header = $('#site-header');
  const main = $('#main');
  const footer = $('#site-footer');
  const passInput = $('#passphrase');
  const adultCheck = $('#adult-checkbox');
  const unlockBtn = $('#unlock-btn');
  const unlockForm = $('#unlock-form');
  const unlockError = $('#unlock-error');
  const unlockNotice = $('#unlock-notice');
  const togglePass = $('#toggle-pass');
  const githubTokenInput = $('#github-token');
  const githubTokenField = $('#github-token-field');
  const toggleToken = $('#toggle-token');
  const rememberCheckbox = $('#remember-device');
  const forgetDeviceBtn = $('#forget-device');
  const textEncoder = new TextEncoder();

  /* ---------------------------------------------------------------------
     Icons and brand
     --------------------------------------------------------------------- */
  const ICONS = {
    arrow: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="9" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    menu: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    close: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    search: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m16 16 4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    check: '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.4 4 4L16 5.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    external: '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M11 4h5v5M16 4l-7 7M8 6H4.5A1.5 1.5 0 003 7.5v8A1.5 1.5 0 004.5 17h8a1.5 1.5 0 001.5-1.5V12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 9v4.5M10 6.2v.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    spark: '<svg class="icon icon--spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.7 5.7 3.8 8.8 9.5 9.5-5.7.7-8.8 3.8-9.5 9.5-.7-5.7-3.8-8.8-9.5-9.5 5.7-.7 8.8-3.8 9.5-9.5Z" fill="currentColor"/></svg>',
    refresh: '<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10a6 6 0 0110.4-4.1M16 10a6 6 0 01-10.4 4.1M14.5 2.8v3.5H11M5.5 17.2v-3.5H9" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    shield: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5.4c0 4.5 2.8 7.7 7 9.6 4.2-1.9 7-5.1 7-9.6V6l-7-3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m9 12 2.1 2.1L15.3 10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    eye: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 12S6.3 5.9 12 5.9 21.2 12 21.2 12 17.7 18.1 12 18.1 2.8 12 2.8 12Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    eyeOff: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 3.5 20.5 20.5M9.9 6.3A9.7 9.7 0 0112 5.9c5.7 0 9.2 6.1 9.2 6.1a17 17 0 01-3.1 3.9M6.1 8A17 17 0 002.8 12s3.5 6.1 9.2 6.1c1.3 0 2.5-.3 3.6-.8M9.9 9.9a3 3 0 014.2 4.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    shuffle: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3c4.5 0 7.5 10 12 10h3M18 14l3 3-3 3M3 17h3c1.5 0 2.8-1.1 4-2.5M14 9.5c1.1-1.4 2.4-2.5 4-2.5h3M18 4l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    image: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="10" r="1.5" fill="currentColor"/><path d="m5.5 17 5-4.8 3.5 3.3 2-1.8 2.5 2.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    language: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h8M8 3v2M5.5 5c.5 3.2 2.8 5.7 6 6.5M11 5c-.6 3.3-2.8 5.8-6.5 7M14.5 20l4-11 4 12M15.8 16.5h5.2" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  const icon = (name) => ICONS[name] || '';
  const LOGO_MARK = '<svg viewBox="0 0 44 44" fill="none" aria-hidden="true"><rect class="mark-a" x="4" y="7" width="16" height="30" rx="8" fill="var(--brand-a,#C86B4D)" transform="rotate(-7 4 7)"/><rect class="mark-b" x="23" y="7" width="16" height="30" rx="8" fill="var(--brand-b,#1D352E)" transform="rotate(7 23 7)"/></svg>';

  function brandMarkup(modifier = '', href = '#/') {
    return `<a class="brand ${modifier}" href="${href}" aria-label="${esc(tx('合页 · 返回封面', 'HINGE · Back to cover'))}">
      <span class="brand__mark">${LOGO_MARK}</span>
      <span class="brand__word">合页</span>
      <span class="brand__aside">HINGE<br>${tx('私人图鉴', 'PRIVATE ARCHIVE')}</span>
    </a>`;
  }

  function tabTitle() { return tx('合页 · 私人图鉴', 'HINGE · Private Archive'); }
  function metaText(key) {
    const m = ui.content.meta;
    return ui.lang === 'en' ? (m.translations && m.translations.en && m.translations.en[key] !== undefined ? m.translations.en[key] : m[key]) : m[key];
  }
  function aboutText(key) {
    const a = ui.content.about;
    return ui.lang === 'en' ? (a.translations && a.translations.en && a.translations.en[key] !== undefined ? a.translations.en[key] : a[key]) : a[key];
  }
  function guideTitle(g) { return ui.lang === 'zh' && g.zh && g.zh.title ? g.zh.title : g.title; }
  function guideExcerpt(g) { return ui.lang === 'zh' && g.zh && g.zh.excerpt ? g.zh.excerpt : g.excerpt; }
  function guideContent(g) { return ui.lang === 'zh' && g.zh && g.zh.content ? g.zh.content : g.content; }
  function guideAlt(g) { return ui.lang === 'zh' && g.zh && g.zh.alt ? g.zh.alt : (g.image ? g.image.alt : ''); }
  function categoryLabel(c) { return ui.lang === 'zh' ? c.nameZh : c.name; }
  function difficultyLabel(d) { return ui.lang === 'zh' ? d.zh : d.key; }

  /* ---------------------------------------------------------------------
     Utilities
     --------------------------------------------------------------------- */
  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    ui.toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => { toast.hidden = true; }, 250);
    }, 2300);
  }

  function b64urlToBytes(value) {
    const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function validateKdf(envelope, label = '密文信封') {
    if (!envelope || envelope.v !== 1 || envelope.alg !== 'AES-256-GCM' || envelope.kdf !== 'PBKDF2-HMAC-SHA256') {
      throw Object.assign(new Error(`Unexpected ${label}`), { code: 'ENVELOPE' });
    }
    if (!Number.isInteger(envelope.iterations) || envelope.iterations < 100000 || envelope.iterations > 2000000) {
      throw Object.assign(new Error('Unexpected KDF parameters'), { code: 'ENVELOPE' });
    }
    if (!globalThis.crypto || !globalThis.crypto.subtle) {
      throw Object.assign(new Error('Web Crypto unavailable'), { code: 'WEBCRYPTO' });
    }
    const salt = b64urlToBytes(envelope.salt);
    if (salt.length !== 16) throw Object.assign(new Error('Unexpected salt'), { code: 'ENVELOPE' });
    return salt;
  }

  async function deriveKeyFromEnvelope(envelope, passphrase, label) {
    const salt = validateKdf(envelope, label);
    const material = await crypto.subtle.importKey('raw', textEncoder.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: envelope.iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }

  async function decryptEnvelope(envelope, passphrase) {
    const key = await deriveKeyFromEnvelope(envelope, passphrase, 'content envelope');
    const iv = b64urlToBytes(envelope.iv);
    if (iv.length !== 12) throw Object.assign(new Error('Unexpected iv'), { code: 'ENVELOPE' });
    let plain;
    try {
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: AAD, tagLength: 128 }, key, b64urlToBytes(envelope.ciphertext));
    } catch (cause) {
      throw Object.assign(new Error('Incorrect passphrase or corrupted ciphertext'), { code: 'DECRYPT' });
    }
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
    if (!parsed || !Array.isArray(parsed.guides) || !Array.isArray(parsed.categories) || !parsed.meta || !parsed.about) {
      throw Object.assign(new Error('Unexpected archive shape'), { code: 'ENVELOPE' });
    }
    return parsed;
  }

  async function decryptMediaBundle(bundle, key, guides) {
    const ids = [...new Set(guides.map((g) => g.image && g.image.id).filter(Boolean))];
    const urls = new Map();
    if (!bundle || bundle.v !== 1 || bundle.alg !== 'AES-256-GCM' || !bundle.items) {
      throw Object.assign(new Error('Unexpected media envelope'), { code: 'MEDIA_ENVELOPE' });
    }
    const label = $('.btn__label', unlockBtn);
    try {
      for (let i = 0; i < ids.length; i += 10) {
        const batch = ids.slice(i, i + 10);
        await Promise.all(batch.map(async (id) => {
          const item = bundle.items[String(id)];
          if (!item) throw new Error(`Missing encrypted media ${id}`);
          const iv = b64urlToBytes(item.iv);
          if (iv.length !== 12) throw new Error(`Bad IV for media ${id}`);
          const plain = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv, additionalData: textEncoder.encode(`${MEDIA_AAD_PREFIX}${id}`), tagLength: 128 },
            key,
            b64urlToBytes(item.ciphertext)
          );
          const bytes = new Uint8Array(plain);
          if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) throw new Error(`Not JPEG: ${id}`);
          urls.set(id, URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })));
        }));
        if (label) label.textContent = `正在解密配图 ${Math.min(i + 10, ids.length)} / ${ids.length}…`;
      }
      return urls;
    } catch (err) {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      throw Object.assign(new Error('Media decryption failed'), { code: 'MEDIA_DECRYPT' });
    }
  }

  /* ---------------------------------------------------------------------
     Public reader mode: read ciphertext from the private data repository.
     The token is typed by the reader and is sent only to api.github.com;
     it is never embedded in source, put in a URL, or written to storage.
     --------------------------------------------------------------------- */
  function githubFailure(code) {
    return Object.assign(new Error(code), { code });
  }

  async function githubFetchJson(url, token) {
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28'
        }
      });
    } catch (cause) {
      throw githubFailure('GITHUB_NETWORK');
    }
    if (!response.ok) {
      if (response.status === 401) throw githubFailure('GITHUB_AUTH');
      if (response.status === 403 || response.status === 429) throw githubFailure('GITHUB_FORBIDDEN');
      if (response.status === 404) throw githubFailure('GITHUB_NOT_FOUND');
      throw githubFailure('GITHUB_HTTP');
    }
    try { return await response.json(); } catch (cause) { throw githubFailure('GITHUB_DATA'); }
  }

  function decodeBase64Utf8(base64) {
    let binary;
    try { binary = atob(String(base64).replace(/\s+/g, '')); } catch (cause) { throw githubFailure('GITHUB_DATA'); }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (cause) { throw githubFailure('GITHUB_DATA'); }
  }

  async function fetchPrivateDataIndex(token) {
    const api = `https://api.github.com/repos/${DATA_REPO}`;
    const tree = await githubFetchJson(`${api}/git/trees/main?recursive=1`, token);
    if (!tree || !Array.isArray(tree.tree) || tree.truncated === true) throw githubFailure('GITHUB_DATA');
    const required = { content: 'site/content.enc.js', media: 'site/media.enc.js' };
    const result = {};
    for (const [key, path] of Object.entries(required)) {
      const entry = tree.tree.find((item) => item.path === path);
      if (!entry || entry.type !== 'blob' || !entry.sha) throw githubFailure('GITHUB_DATA');
      result[key] = entry.sha;
    }
    return result;
  }

  async function fetchPrivateEnvelopeText(token, sha) {
    const blob = await githubFetchJson(`https://api.github.com/repos/${DATA_REPO}/git/blobs/${encodeURIComponent(sha)}`, token);
    if (!blob || blob.encoding !== 'base64' || typeof blob.content !== 'string') throw githubFailure('GITHUB_DATA');
    return decodeBase64Utf8(blob.content);
  }

  function parseEnvelopeScript(source, globalName) {
    const marker = `window.${globalName}`;
    const markerAt = source.indexOf(marker);
    const equalsAt = markerAt >= 0 ? source.indexOf('=', markerAt + marker.length) : -1;
    if (equalsAt < 0) throw githubFailure('GITHUB_DATA');
    let json = source.slice(equalsAt + 1).trim();
    if (json.endsWith(';')) json = json.slice(0, -1).trim();
    try { return JSON.parse(json); } catch (cause) { throw githubFailure('GITHUB_DATA'); }
  }

  /* ---------------------------------------------------------------------
     Optional "remember on this device" (default off).

     The passphrase and (in remote mode) the read-only GitHub token are
     encrypted with a random non-extractable AES-GCM key held in IndexedDB.
     The blob expires after REMEMBER_TTL. Manual lock or "forget this device"
     deletes both. This is a convenience trade-off: any script running with
     access to this origin/device can still use the stored key.
     --------------------------------------------------------------------- */
  function openRememberDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB unavailable')); return; }
      let request;
      try { request = indexedDB.open(REMEMBER_DB, 1); } catch (err) { reject(err); return; }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(REMEMBER_STORE)) db.createObjectStore(REMEMBER_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
      request.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
  }

  async function withRememberDb(fn) {
    const db = await openRememberDb();
    try { return await fn(db); } finally { db.close(); }
  }

  function rememberGet(db, key) {
    return new Promise((resolve, reject) => {
      let request;
      try { request = db.transaction(REMEMBER_STORE, 'readonly').objectStore(REMEMBER_STORE).get(key); } catch (err) { reject(err); return; }
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB read failed'));
    });
  }

  function rememberPut(db, entries) {
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(REMEMBER_STORE, 'readwrite');
        const store = tx.objectStore(REMEMBER_STORE);
        for (const [key, value] of entries) store.put(value, key);
      } catch (err) { reject(err); return; }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
    });
  }

  function rememberDelete(db, keys) {
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(REMEMBER_STORE, 'readwrite');
        const store = tx.objectStore(REMEMBER_STORE);
        for (const key of keys) store.delete(key);
      } catch (err) { reject(err); return; }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB delete failed'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB delete aborted'));
    });
  }

  async function clearRememberedCredentials() {
    ui.remembered = null;
    try {
      await withRememberDb((db) => rememberDelete(db, ['credentials', 'wrapKey']));
    } catch (err) { /* storage unavailable: nothing to clear */ }
    syncRememberControls();
  }

  function syncRememberControls() {
    if (forgetDeviceBtn) forgetDeviceBtn.hidden = !(ui.remembered && rememberCheckbox && rememberCheckbox.checked);
  }

  async function saveRememberedCredentials(passphrase, token) {
    if (!globalThis.crypto || !globalThis.crypto.subtle) throw new Error('Web Crypto unavailable');
    const expiresAt = Date.now() + REMEMBER_TTL;
    const plaintext = textEncoder.encode(JSON.stringify({ v: 1, passphrase, token, expiresAt }));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    await withRememberDb(async (db) => {
      let wrapKey = await rememberGet(db, 'wrapKey');
      if (!wrapKey || wrapKey.type !== 'secret' || !wrapKey.algorithm || wrapKey.algorithm.name !== 'AES-GCM') {
        wrapKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        await rememberPut(db, [['wrapKey', wrapKey]]);
      }
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: REMEMBER_AAD }, wrapKey, plaintext);
      await rememberPut(db, [['credentials', { iv, ciphertext, expiresAt }]]);
    });
    return expiresAt;
  }

  async function loadRememberedCredentials() {
    if (!globalThis.crypto || !globalThis.crypto.subtle) return null;
    return withRememberDb(async (db) => {
      const record = await rememberGet(db, 'credentials');
      if (!record) return null;
      if (!Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now()) {
        await rememberDelete(db, ['credentials', 'wrapKey']);
        return null;
      }
      const wrapKey = await rememberGet(db, 'wrapKey');
      if (!wrapKey) { await rememberDelete(db, ['credentials']); return null; }
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv, additionalData: REMEMBER_AAD }, wrapKey, record.ciphertext);
        const saved = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
        if (!saved || saved.v !== 1 || typeof saved.passphrase !== 'string' || !saved.passphrase) throw new Error('Bad remembered record');
        if (REMOTE_MODE && (!saved.token || typeof saved.token !== 'string')) throw new Error('Missing remembered token');
        return { passphrase: saved.passphrase, token: typeof saved.token === 'string' ? saved.token : '', expiresAt: record.expiresAt };
      } catch (err) {
        await rememberDelete(db, ['credentials', 'wrapKey']);
        return null;
      }
    }).catch(() => null);
  }

  function revokeAllMedia() {
    for (const url of ui.mediaUrls.values()) {
      try { URL.revokeObjectURL(url); } catch (err) { /* already revoked */ }
    }
    ui.mediaUrls = new Map();
  }

  /* ---------------------------------------------------------------------
     Archive data helpers
     --------------------------------------------------------------------- */
  function category(id) { return ui.categoryById.get(Number(id)) || null; }
  function difficulty(key) { return ui.difficultyByKey.get(key) || { key, zh: key, accent: 'sage' }; }
  function categoriesOf(guide) { return guide.categoryIds.map(category).filter(Boolean); }
  function mediaUrl(guide) { return guide.image ? ui.mediaUrls.get(guide.image.id) || '' : ''; }
  function guideNumber(id) { return ui.guideById.get(id)?.number || '—'; }

  function prepareArchiveData(content) {
    ui.guideById = new Map(content.guides.map((g) => [g.id, g]));
    ui.categoryById = new Map(content.categories.map((c) => [Number(c.id), c]));
    ui.difficultyByKey = new Map(content.difficulties.map((d) => [d.key, d]));
    ui.searchIndex = new Map();
    const parser = new DOMParser();
    for (const g of content.guides) {
      const plain = (parser.parseFromString(g.content, 'text/html').body.textContent || '').replace(/\s+/g, ' ');
      const plainZh = g.zh ? (parser.parseFromString(g.zh.content, 'text/html').body.textContent || '').replace(/\s+/g, ' ') : '';
      const terms = [g.title, g.excerpt, plain, g.zh && g.zh.title, g.zh && g.zh.excerpt, plainZh, g.difficulty, difficulty(g.difficulty).zh, ...categoriesOf(g).flatMap((c) => [c.name, c.nameZh])].join(' ').toLowerCase();
      ui.searchIndex.set(g.id, terms);
    }
  }

  function resetGalleryFilters() {
    ui.galleryCategory = 'all';
    ui.galleryDifficulty = 'all';
    ui.galleryQuery = '';
    ui.galleryPage = 1;
  }

  /* ---------------------------------------------------------------------
     Header, footer, chrome
     --------------------------------------------------------------------- */
  const NAV_ITEMS = [
    { key: 'home', label: '封面', en: 'Cover', num: '01', href: '#/' },
    { key: 'positions', label: '完整图鉴', en: 'Archive', num: '02', href: '#/positions' },
    { key: 'about', label: '档案说明', en: 'About', num: '03', href: '#/about' }
  ];

  function headerMarkup(active) {
    const navLabel = (item) => ui.lang === 'en' ? item.en : item.label;
    const nav = NAV_ITEMS.map((item) => `<a href="${item.href}" data-nav="${item.key}" class="${active === item.key ? 'is-active' : ''}"${active === item.key ? ' aria-current="page"' : ''}>${esc(navLabel(item))}</a>`).join('');
    const mobile = NAV_ITEMS.map((item) => `<a href="${item.href}" data-nav="${item.key}" class="${active === item.key ? 'is-active' : ''}"${active === item.key ? ' aria-current="page"' : ''}><span class="mobile-menu__num">${item.num}</span><span>${esc(navLabel(item))}</span>${icon('arrow')}</a>`).join('');
    const privacyLabel = ui.masked ? tx('显示原图', 'Show originals') : tx('隐私遮罩', 'Privacy mask');
    const langLabel = ui.lang === 'zh' ? 'EN' : '中';
    const langAria = ui.lang === 'zh' ? 'Switch to English' : '切换到中文';
    return `
      <div class="header__inner container">
        ${brandMarkup('brand--header')}
        <nav class="primary-nav" aria-label="${esc(tx('主导航', 'Primary navigation'))}">${nav}</nav>
        <div class="header__tools">
          <span class="session-state"><i aria-hidden="true"></i>${esc(tx('仅本机可见', 'This device only'))}</span>
          <button class="lock-btn privacy-btn" type="button" data-mask-toggle aria-pressed="${ui.masked}" aria-label="${esc(tx('切换隐私遮罩', 'Toggle privacy mask'))}">${icon(ui.masked ? 'eye' : 'eyeOff')}<span>${esc(privacyLabel)}</span></button>
          <button class="lock-btn lang-btn" type="button" data-lang-toggle lang="${ui.lang === 'zh' ? 'en' : 'zh-CN'}" aria-label="${esc(langAria)}" title="${esc(langAria)}">${esc(langLabel)}</button>
          <button class="lock-btn" type="button" data-lock aria-label="${esc(tx('锁定并隐藏当前内容', 'Lock and hide current content'))}">${icon('lock')}<span>${esc(tx('锁定', 'Lock'))}</span></button>
          <button class="menu-btn" type="button" data-menu-toggle aria-label="${esc(tx('打开菜单', 'Open menu'))}" aria-expanded="false" aria-controls="mobile-menu">${icon('menu')}</button>
        </div>
      </div>
      <div class="mobile-menu" id="mobile-menu" hidden>
        <nav aria-label="${esc(tx('移动端导航', 'Mobile navigation'))}">${mobile}</nav>
        <div class="mobile-menu__foot">
          <button class="text-button" type="button" data-mask-toggle aria-pressed="${ui.masked}">${icon(ui.masked ? 'eye' : 'eyeOff')}<span>${esc(ui.masked ? tx('显示原图', 'Show originals') : tx('开启隐私遮罩', 'Enable privacy mask'))}</span></button>
          <button class="text-button" type="button" data-lang-toggle lang="${ui.lang === 'zh' ? 'en' : 'zh-CN'}">${icon('language')}<span>${esc(ui.lang === 'zh' ? 'English' : '中文')}</span></button>
          <button class="text-button" type="button" data-lock>${icon('lock')} ${esc(tx('立即锁定', 'Lock now'))}</button>
        </div>
      </div>
      <div class="reading-progress" id="reading-progress" hidden aria-hidden="true"><i></i></div>`;
  }

  function footerMarkup() {
    const c = ui.content;
    return `
      <div class="container">
        <div class="footer__top">
          <div class="footer__identity">
            ${brandMarkup('brand--footer')}
            <p class="footer__motto">${esc(tx('把完整档案，收进安静的阅览室。', 'The complete archive, kept for quiet reading.'))}</p>
            <p class="footer__note">${esc(tx('内容来源：', 'Source: '))}${esc(c.meta.sourceName)} · ${esc(tx('用户声明已获授权 · 原文与图片版权归原权利人所有。', 'authorization claimed by the user · original text and images remain the property of their rights holders.'))}</p>
          </div>
          <div class="footer__cols">
            <div class="footer__col">
              <h3>${esc(tx('翻阅', 'Browse'))}</h3>
              <a href="#/">${esc(tx('封面', 'Cover'))}</a>
              <a href="#/positions" data-reset-gallery>${esc(tx('完整图鉴', 'Complete archive'))}</a>
              <button class="footer__link-btn" type="button" data-random-guide>${esc(tx('随机翻一篇', 'Surprise me'))}</button>
            </div>
            <div class="footer__col">
              <h3>${esc(tx('私密阅读', 'Private reading'))}</h3>
              <span>${esc(tx('正文与图片均加密', 'Text and images encrypted'))}</span>
              <span>${esc(tx('无跟踪 · 无外部资源', 'No tracking · no remote assets'))}</span>
              <span>${esc(tx('闲置 15 分钟自动锁定', 'Auto-locks after 15 min'))}</span>
            </div>
            <div class="footer__col">
              <h3>${esc(tx('关于', 'About'))}</h3>
              <a href="#/about">${esc(tx('档案说明', 'About this archive'))}</a>
              <a href="${esc(c.meta.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(tx('原站 ↗', 'Original site ↗'))}</a>
              <button class="footer__link-btn" type="button" data-lock>${esc(tx('立即锁定', 'Lock now'))}</button>
            </div>
          </div>
        </div>
        <div class="footer__bottom">
          <span>© 2026 合页 HINGE · ${esc(tx('私人加密档案', 'Private encrypted archive'))} · v${APP_VERSION}</span>
          <span>${esc(tx('18+ · 授权内容仅供本人阅读，请勿再分发', '18+ · authorized content for private reading only; do not redistribute'))}</span>
        </div>
      </div>`;
  }

  function syncMaskControls() {
    document.body.classList.toggle('is-masked', ui.masked);
    $$('[data-mask-toggle]').forEach((button) => {
      const inHeader = button.classList.contains('privacy-btn');
      button.setAttribute('aria-pressed', String(ui.masked));
      button.setAttribute('aria-label', ui.masked ? tx('关闭隐私遮罩并显示原图', 'Turn off privacy mask and show originals') : tx('开启隐私遮罩', 'Turn on privacy mask'));
      button.innerHTML = `${icon(ui.masked ? 'eye' : 'eyeOff')}<span>${esc(ui.masked ? tx('显示原图', 'Show originals') : (inHeader ? tx('隐私遮罩', 'Privacy mask') : tx('开启隐私遮罩', 'Enable privacy mask')))}</span>`;
    });
  }

  function toggleMask() {
    ui.masked = !ui.masked;
    syncMaskControls();
    showToast(ui.masked ? tx('隐私遮罩已开启：所有图片暂时模糊。', 'Privacy mask on: all artwork is blurred.') : tx('隐私遮罩已关闭：显示原始配图。', 'Privacy mask off: original artwork is visible.'));
  }

  /* ---------------------------------------------------------------------
     Shared card / media markup
     --------------------------------------------------------------------- */
  function missingMediaMarkup(label = tx('原文未附配图', 'No artwork provided')) {
    return `<div class="media-missing">${icon('image')}<span>${esc(label)}</span></div>`;
  }

  function imageMarkup(guide, eager = false) {
    if (!guide.image) return '';
    const url = mediaUrl(guide);
    if (!url) return missingMediaMarkup(tx('配图未能解密', 'Artwork could not be decrypted'));
    return `<img class="media-img" src="${esc(url)}" alt="${esc(guideAlt(guide))}" width="${guide.image.width}" height="${guide.image.height}" decoding="async"${eager ? '' : ' loading="lazy"'} draggable="false">`;
  }

  function categoryTags(guide, detail = false) {
    return categoriesOf(guide).map((c) => detail
      ? (ui.lang === 'zh' ? `<span class="meta-tag">${esc(c.nameZh)}<small>${esc(c.name)}</small></span>` : `<span class="meta-tag">${esc(c.name)}</span>`)
      : `<span class="mini-tag" title="${esc(c.name)}">${esc(categoryLabel(c))}</span>`).join('');
  }

  function archiveCard(guide, context = 'grid') {
    const d = difficulty(guide.difficulty);
    const img = guide.image ? imageMarkup(guide) : missingMediaMarkup();
    return `
      <a class="archive-card archive-card--${context}" data-accent="${esc(guide.accent)}" href="#/guide/${enc(guide.id)}">
        <div class="archive-card__media media-holder${guide.image ? '' : ' media-holder--empty'}">
          ${img}
          <span class="archive-card__num">${esc(guide.number)}</span>
          <span class="archive-card__diff">${esc(difficultyLabel(d))}</span>
        </div>
        <div class="archive-card__body">
          <div class="archive-card__cats">${categoryTags(guide)}</div>
          <h3>${esc(guideTitle(guide))}</h3>
          ${ui.lang === 'zh' && guide.zh ? `<span class="archive-card__original" lang="en">${esc(guide.title)}</span>` : ''}
          <p class="archive-card__excerpt">${esc(guideExcerpt(guide))}</p>
          <div class="archive-card__foot">
            <span>${esc(tx('原文指南', 'Original guide'))} · ${esc(guide.published)}</span>
            <span class="round-arrow round-arrow--small">${icon('arrow')}</span>
          </div>
        </div>
      </a>`;
  }

  /* ---------------------------------------------------------------------
     Home
     --------------------------------------------------------------------- */
  function viewHome() {
    const c = ui.content;
    const m = c.meta;
    const cover = ui.guideById.get(m.coverId) || c.guides[0];
    const featured = m.featuredIds.map((id) => ui.guideById.get(id)).filter(Boolean);
    const tickerItems = ui.lang === 'zh' ? [
      `${m.counts.guides} 篇完整指南`, `${m.counts.images} 张原始配图`, `${m.counts.categories} 个分类`, `${m.counts.difficulties} 档难度`,
      ...c.categories.map((cat) => cat.nameZh), '原文 · 完整正文', '仅在本机解密'
    ] : [
      `${m.counts.guides} full guides`, `${m.counts.images} original images`, `${m.counts.categories} categories`, `${m.counts.difficulties} difficulty levels`,
      ...c.categories.map((cat) => cat.name), 'Complete source text', 'Decrypts only on this device'
    ];
    const ticker = tickerItems.map((t) => `<span class="ticker__item">${icon('spark')}<span>${esc(t)}</span></span>`).join('');
    const tickerDup = tickerItems.map((t) => `<span class="ticker__item" aria-hidden="true">${icon('spark')}<span>${esc(t)}</span></span>`).join('');
    const stats = ui.lang === 'zh' ? [
      { accent: 'sage', num: fmt(m.counts.guides), unit: '篇', label: '完整指南', text: '每一篇都保留原站正文：分步说明、健康提示、变体建议与舒适要点，不是卡片摘要。' },
      { accent: 'terracotta', num: fmt(m.counts.images), unit: '张', label: '原始配图', text: '原站 JPEG 直接加密收录，全部本地解密；另有 2 篇原文未提供配图，以中性占位标记。' },
      { accent: 'ochre', num: fmt(m.counts.categories), unit: '类', label: '姿态分类', text: '按分类、难度或关键词检索；13 个分类与 3 档难度全部来自原站。' },
      { accent: 'mist', num: `${(m.counts.characters / 1000000).toFixed(2)}M`, unit: '字符', label: '原文正文', text: `合计 ${fmt(m.counts.characters)} 字符的英文原文，全文可搜索，离线也能读。` }
    ] : [
      { accent: 'sage', num: fmt(m.counts.guides), unit: 'guides', label: 'Complete guides', text: 'Every entry keeps the full source text: step-by-step instructions, health notes, variations and comfort tips — not just a summary card.' },
      { accent: 'terracotta', num: fmt(m.counts.images), unit: 'images', label: 'Original artwork', text: 'The original JPEGs are encrypted as-is and decrypted locally. Two source guides have no artwork; they show an honest placeholder.' },
      { accent: 'ochre', num: fmt(m.counts.categories), unit: 'types', label: 'Posture categories', text: 'Filter by category, difficulty or keyword. All 13 categories and 3 difficulty levels come from the original site.' },
      { accent: 'mist', num: `${(m.counts.characters / 1000000).toFixed(2)}M`, unit: 'chars', label: 'Source text', text: `${fmt(m.counts.characters)} characters of original English text, full-text searchable and readable offline.` }
    ];
    const statCards = stats.map((s) => `<article class="vault-stat" data-accent="${s.accent}"><div class="vault-stat__num">${esc(s.num)}<small>${esc(s.unit)}</small></div><h3>${esc(s.label)}</h3><p>${esc(s.text)}</p></article>`).join('');
    const catCards = c.categories.map((cat, i) => `
      <button class="vault-cat" type="button" data-accent="${esc(cat.accent)}" data-browse-cat="${cat.id}" aria-label="${esc(tx(`浏览${cat.nameZh}分类`, `Browse ${cat.name} category`))}">
        <span class="vault-cat__index">${pad(i + 1)}</span>
        <span class="vault-cat__copy"><strong>${esc(categoryLabel(cat))}</strong><small>${esc(ui.lang === 'zh' ? cat.name : cat.nameZh)}</small></span>
        <span class="vault-cat__count">${cat.count}<small>${esc(tx('篇', 'guides'))}</small></span>
        <span class="vault-cat__arrow">${icon('arrow')}</span>
      </button>`).join('');
    const roomRows = (ui.lang === 'zh' ? [
      { iconName: 'lock', title: '正文 + 230 张原图', sub: 'AES-256-GCM 整体加密，密文之外没有明文 .jpg' },
      { iconName: 'shield', title: 'PBKDF2 · 600,000 次', sub: '口令只在浏览器里派生密钥，不存在服务器端' },
      { iconName: 'eyeOff', title: '运行时不加载远程资源', sub: '配图解密为临时 Blob URL，锁定或刷新即撤销' },
      { iconName: 'refresh', title: '15 分钟自动锁定', sub: '随时可手动隐藏页面，标题栏保持中性' }
    ] : [
      { iconName: 'lock', title: 'Text + 230 original images', sub: 'Encrypted together with AES-256-GCM; no plaintext .jpg behind the ciphertext' },
      { iconName: 'shield', title: 'PBKDF2 · 600,000 iterations', sub: 'The passphrase derives keys inside the browser; there is no server' },
      { iconName: 'eyeOff', title: 'No remote assets at runtime', sub: 'Artwork decrypts into temporary Blob URLs, revoked on lock or reload' },
      { iconName: 'refresh', title: 'Auto-lock after 15 minutes', sub: 'Lock manually at any time; the tab title stays neutral' }
    ]).map((r) => `<li><span class="vault-room__icon">${icon(r.iconName)}</span><span><strong>${esc(r.title)}</strong><small>${esc(r.sub)}</small></span></li>`).join('');

    const heroLines = ui.lang === 'zh' ? ['完整收录，', '慢慢翻阅'] : ['The complete atlas,', 'at your own pace'];
    const sourceLine = tx('图文指南，分步说明、健康益处与专家提示——适合每种身体与每种舒适程度。', m.sourceLead);
    return `
      <section class="vault-hero">
        <div class="container vault-hero__grid">
          <div class="vault-hero__copy">
            <div class="eyebrow"><i></i><span>${esc(tx('私人档案', 'PRIVATE ARCHIVE'))} · ISSUE ${esc(m.issue)}</span><span class="eyebrow__dot">/</span><span>${esc(metaText('season'))}</span></div>
            <h1 class="vault-hero__title" aria-label="${esc(metaText('heroTitle'))}"><span>${esc(heroLines[0])}</span><span><em>${esc(heroLines[1])}</em><b>${ui.lang === 'zh' ? '。' : '.'}</b></span></h1>
            <p class="vault-hero__lead">${esc(metaText('heroLead'))}</p>
            <div class="vault-hero__actions">
              <a class="btn btn--primary" href="#/positions" data-reset-gallery><span>${esc(tx('进入完整图鉴', 'Browse the full archive'))}</span>${icon('arrow')}</a>
              <button class="btn btn--ghost" type="button" data-random-guide>${icon('shuffle')}<span>${esc(tx('随机翻一篇', 'Open a random guide'))}</span></button>
            </div>
            <ul class="vault-hero__meta" aria-label="${esc(tx('档案数据', 'Archive data'))}">
              <li><strong>${fmt(m.counts.guides)}</strong><span>${esc(tx('篇完整指南', 'full guides'))}</span></li>
              <li><strong>${fmt(m.counts.images)}</strong><span>${esc(tx('张原始配图', 'original images'))}</span></li>
              <li><strong>${fmt(m.counts.categories)}</strong><span>${esc(tx('个分类', 'categories'))}</span></li>
            </ul>
          </div>
          <div class="vault-hero__visual">
            <div class="vault-cover-wrap">
              <div class="vault-cover-back vault-cover-back--one"></div>
              <div class="vault-cover-back vault-cover-back--two"></div>
              <a class="vault-cover media-holder" data-accent="${esc(cover.accent)}" href="#/guide/${enc(cover.id)}" aria-label="${esc(tx('封面选读：', 'Cover pick: '))}${esc(guideTitle(cover))}">
                ${imageMarkup(cover, true)}
                <div class="vault-cover__top"><span>HINGE / PRIVATE ARCHIVE</span><span>ISSUE ${esc(m.issue)}</span></div>
                <div class="vault-cover__bottom">
                  <div><span class="vault-cover__kicker">${esc(tx('封面选读', 'Cover pick'))} · NO. ${esc(cover.number)}</span><h2>${esc(guideTitle(cover))}</h2></div>
                  <span class="round-arrow round-arrow--light">${icon('arrow')}</span>
                </div>
              </a>
              <div class="vault-stamp"><span>${esc(tx('私人典藏', 'PRIVATE ARCHIVE'))}</span><b>${fmt(m.counts.guides)} GUIDES</b></div>
            </div>
          </div>
        </div>
      </section>

      <div class="ticker" aria-label="${esc(tx('档案数据', 'Archive data'))}"><div class="ticker__track">${ticker}${tickerDup}</div></div>

      <section class="section vault-ledger">
        <div class="container">
          <div class="vault-section-head">
            <div><span class="eyebrow"><i></i>${esc(tx('真实数据 · THE COUNT', 'REAL DATA · THE COUNT'))}</span><h2 class="section-title">${tx('一份完整的档案，<br>不是几张示意卡。', 'A complete archive,<br>not a handful of previews.')}</h2></div>
            <p>${tx(`从入门到高难度：${fmt(m.counts.guides)} 篇指南、${fmt(m.counts.images)} 张原始配图、${fmt(m.counts.characters)} 字符正文。所有条目标题、正文、标签与原图均由授权素材导入。`, `From beginner to advanced: ${fmt(m.counts.guides)} guides, ${fmt(m.counts.images)} original illustrations and ${fmt(m.counts.characters)} characters of source text. Every title, paragraph, label and artwork was imported from the authorized source.`)}</p>
          </div>
          <div class="vault-stats">${statCards}</div>
        </div>
      </section>

      <section class="section vault-featured">
        <div class="container">
          <div class="section-head">
            <div><span class="eyebrow"><i></i>${esc(tx('先翻几篇 · STARTER PAGES', 'STARTER PAGES'))}</span><h2 class="section-title">${tx('从完整档案里，<br>先翻六篇。', 'Open the archive<br>with six full guides.')}</h2></div>
            <a class="text-link" href="#/positions" data-reset-gallery><span>${esc(tx(`全部 ${fmt(m.counts.guides)} 篇`, `All ${fmt(m.counts.guides)} guides`))}</span>${icon('arrow')}</a>
          </div>
          <div class="archive-grid archive-grid--preview">${featured.map((g) => archiveCard(g, 'preview')).join('')}</div>
        </div>
      </section>

      <section class="section vault-cats-section">
        <div class="container">
          <div class="section-head">
            <div><span class="eyebrow"><i></i>${esc(tx('分类索引 · BROWSE BY CATEGORY', 'BROWSE BY CATEGORY'))}</span><h2 class="section-title">${tx('十三种<br>切入方式。', 'Thirteen ways in.')}</h2></div>
            <div class="section-head__aside"><p>${esc(tx('分类与数量直接来自原站目录。点击任意一类，进入完整的图鉴并自动筛选。', 'Categories and counts come straight from the original index. Choose one to open the full archive with that filter already applied.'))}</p><a class="text-link" href="#/positions" data-reset-gallery><span>${esc(tx('看全部指南', 'Browse all guides'))}</span>${icon('arrow')}</a></div>
          </div>
          <div class="vault-cat-grid">${catCards}</div>
        </div>
      </section>

      <section class="section vault-room-section">
        <div class="container">
          <div class="vault-room">
            <div class="vault-room__copy">
              <span class="eyebrow"><i></i>${esc(tx('私密阅读 · PRIVATE BY DESIGN', 'PRIVATE BY DESIGN'))}</span>
              <h2>${tx('一间只属于<br>你的阅览室。', 'A reading room<br>that is only yours.')}</h2>
              <p>${esc(tx('正文与图片整体加密，口令只在浏览器中参与解密。没有统计、没有广告，也不会从原站加载任何图片。', 'Text and images are encrypted together, and the passphrase only takes part in local decryption. No analytics, no advertising, no remote image loading.'))}</p>
              <div class="vault-room__actions"><a class="btn vault-room__btn" href="#/about"><span>${esc(tx('了解档案与隐私', 'Archive & privacy'))}</span>${icon('arrow')}</a><button class="btn vault-room__ghost" type="button" data-lock>${icon('lock')}<span>${esc(tx('立即锁定', 'Lock now'))}</span></button></div>
            </div>
            <ul class="vault-room__list">${roomRows}</ul>
          </div>
        </div>
      </section>

      <section class="vault-source-note">
        <div class="container">
          <p><span class="eyebrow eyebrow--plain">${esc(tx('原文来源', 'ORIGINAL SOURCE'))}</span>${esc(m.sourceTitle)} · ${esc(sourceLine)}</p>
          <p>${esc(metaText('rightsShort'))}</p>
        </div>
      </section>`;
  }

  /* ---------------------------------------------------------------------
     Gallery
     --------------------------------------------------------------------- */
  function viewGallery() {
    const c = ui.content;
    const cats = c.categories;
    const catChips = [`<button class="filter-chip" type="button" data-filter-cat="all" aria-pressed="false">${esc(tx('全部', 'All'))}<span>${fmt(c.guides.length)}</span></button>`]
      .concat(cats.map((cat) => `<button class="filter-chip" type="button" data-filter-cat="${cat.id}" title="${esc(ui.lang === 'zh' ? cat.name : cat.nameZh)}" aria-pressed="false">${esc(categoryLabel(cat))}<span>${cat.count}</span></button>`)).join('');
    const diffChips = [`<button class="filter-chip" type="button" data-filter-diff="all" aria-pressed="false">${esc(tx('全部难度', 'All levels'))}<span>${fmt(c.guides.length)}</span></button>`]
      .concat(c.difficulties.map((d) => `<button class="filter-chip" type="button" data-filter-diff="${esc(d.key)}" title="${esc(ui.lang === 'zh' ? d.key : d.zh)}" aria-pressed="false">${esc(difficultyLabel(d))}<span>${d.count}</span></button>`)).join('');

    return `
      <header class="page-head page-head--archive">
        <div class="container">
          <div class="page-head__top">
            <span class="eyebrow"><i></i>${esc(tx('完整图鉴 · THE COMPLETE INDEX', 'THE COMPLETE ARCHIVE'))}</span>
            <span class="page-head__folio">${fmt(c.meta.counts.guides)} GUIDES / ${fmt(c.meta.counts.images)} ORIGINAL IMAGES</span>
          </div>
          <div class="page-head__main">
            <h1>${tx('完整图鉴，<br><em>逐篇可读。</em>', 'The complete archive,<br><em>every guide readable.</em>')}</h1>
            <p class="page-head__lead">${tx(`${fmt(c.meta.counts.guides)} 篇原站指南、${fmt(c.meta.counts.images)} 张原始配图。按分类与难度筛选，或直接搜索标题、摘要与正文；点击任意一篇即可阅读完整原文。`, `${fmt(c.meta.counts.guides)} original guides and ${fmt(c.meta.counts.images)} original illustrations. Filter by category or difficulty, search titles, summaries and full text, then open any guide to read the complete text. Default Chinese is an offline machine translation; switch to EN for the original.`)}</p>
          </div>
        </div>
      </header>
      <section class="archive-section">
        <div class="container">
          <div class="archive-toolbar">
            <label class="search-box archive-search" for="archive-search">
              <span class="sr-only">${esc(tx('搜索完整图鉴', 'Search the complete archive'))}</span>${icon('search')}
              <input id="archive-search" type="search" placeholder="${esc(tx('搜索标题、摘要或正文关键词…', 'Search titles, summaries or full text…'))}" autocomplete="off" spellcheck="false">
            </label>
            <button id="archive-reset" class="text-button archive-reset" type="button">${icon('refresh')}<span>${esc(tx('清除筛选', 'Clear filters'))}</span></button>
          </div>
          <div class="archive-filter-group"><span class="archive-filter-label">${esc(tx('分类', 'Category'))}</span><div class="filter-row" role="group" aria-label="${esc(tx('按分类筛选', 'Filter by category'))}">${catChips}</div></div>
          <div class="archive-filter-group"><span class="archive-filter-label">${esc(tx('难度', 'Level'))}</span><div class="filter-row" role="group" aria-label="${esc(tx('按难度筛选', 'Filter by difficulty'))}">${diffChips}</div></div>
          <div class="archive-results-bar">
            <span id="archive-count" role="status" aria-live="polite">${esc(tx('正在加载…', 'Loading…'))}</span>
            <span class="archive-results-bar__note">${esc(tx('按原站顺序排列 · 中文为离线机器翻译，可切换英文原文', 'Original source order · English original; switch language to read the Chinese draft'))}</span>
          </div>
          <div id="archive-results" class="archive-grid">${c.guides.slice(0, PAGE_SIZE).map((g) => archiveCard(g)).join('')}</div>
          <nav id="archive-pager" class="archive-pager" aria-label="${esc(tx('图鉴分页', 'Archive pagination'))}"></nav>
          <p class="read-footnote">${icon('info')} ${tx(`条目与配图来自 ${esc(c.meta.sourceName)}；仅作已授权范围内的私人归档。原文内容不代表本项目意见，也不构成医疗建议。`, `Guides and illustrations come from ${esc(c.meta.sourceName)} and are kept only as a private archive within the authorized scope. The source content is not an opinion of this project and is not medical advice.`)}</p>
        </div>
      </section>`;
  }

  function filteredGuides() {
    const query = ui.galleryQuery.trim().toLowerCase();
    return ui.content.guides.filter((g) => {
      if (ui.galleryCategory !== 'all' && !g.categoryIds.includes(Number(ui.galleryCategory))) return false;
      if (ui.galleryDifficulty !== 'all' && g.difficulty !== ui.galleryDifficulty) return false;
      if (query && !(ui.searchIndex.get(g.id) || '').includes(query)) return false;
      return true;
    });
  }

  function pageNumbers(current, total) {
    const set = new Set([1, total, current, current - 1, current + 1]);
    const arr = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    let prev = 0;
    for (const p of arr) {
      if (p - prev > 1) out.push('…');
      out.push(p);
      prev = p;
    }
    return out;
  }

  function pagerMarkup(current, total) {
    if (total <= 1) return '';
    let html = `<button class="pager-btn" type="button" data-page="${current - 1}" ${current === 1 ? 'disabled' : ''}>← ${esc(tx('上一页', 'Previous'))}</button>`;
    for (const p of pageNumbers(current, total)) {
      if (p === '…') html += '<span class="pager-ellipsis">…</span>';
      else html += `<button class="pager-btn${p === current ? ' is-active' : ''}" type="button" data-page="${p}" ${p === current ? 'aria-current="page"' : ''}>${p}</button>`;
    }
    html += `<button class="pager-btn" type="button" data-page="${current + 1}" ${current === total ? 'disabled' : ''}>${esc(tx('下一页', 'Next'))} →</button>`;
    return html;
  }

  function updateGalleryResults() {
    const list = filteredGuides();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (ui.galleryPage > totalPages) ui.galleryPage = totalPages;
    if (ui.galleryPage < 1) ui.galleryPage = 1;
    const start = (ui.galleryPage - 1) * PAGE_SIZE;
    const pageItems = list.slice(start, start + PAGE_SIZE);
    const results = $('#archive-results');
    const count = $('#archive-count');
    const pager = $('#archive-pager');
    const reset = $('#archive-reset');
    if (results) {
      results.innerHTML = list.length
        ? pageItems.map((g) => archiveCard(g)).join('')
        : `<div class="empty-state archive-empty"><span class="empty-state__mark">${icon('search')}</span><h3>${esc(tx('没有找到匹配的指南。', 'No matching guides.'))}</h3><p>${esc(tx('换一个关键词，或减少分类与难度筛选后再试。', 'Try another keyword, or remove a category or difficulty filter.'))}</p><button class="btn btn--ghost btn--small" type="button" data-reset-filters>${esc(tx('清除全部筛选', 'Clear all filters'))}</button></div>`;
    }
    if (count) count.textContent = list.length ? tx(`第 ${ui.galleryPage} / ${totalPages} 页 · 显示第 ${start + 1}–${Math.min(start + PAGE_SIZE, list.length)} 篇，共 ${list.length} 篇`, `Page ${ui.galleryPage} / ${totalPages} · showing ${start + 1}–${Math.min(start + PAGE_SIZE, list.length)} of ${list.length} guides`) : tx('没有匹配结果', 'No matches');
    if (pager) pager.innerHTML = list.length ? pagerMarkup(ui.galleryPage, totalPages) : '';
    $$('[data-filter-cat]').forEach((b) => {
      const active = b.dataset.filterCat === String(ui.galleryCategory);
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    $$('[data-filter-diff]').forEach((b) => {
      const active = b.dataset.filterDiff === ui.galleryDifficulty;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    if (reset) reset.disabled = ui.galleryCategory === 'all' && ui.galleryDifficulty === 'all' && !ui.galleryQuery.trim();
  }

  function goGalleryPage(n) {
    const list = filteredGuides();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (!Number.isInteger(n) || n < 1 || n > totalPages || n === ui.galleryPage) return;
    ui.galleryPage = n;
    updateGalleryResults();
    const anchor = $('#archive-results');
    if (anchor) {
      const y = anchor.getBoundingClientRect().top + window.scrollY - 110;
      window.scrollTo({ top: Math.max(0, y), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }
  }

  function bindGallery() {
    const search = $('#archive-search');
    const reset = $('#archive-reset');
    const results = $('#archive-results');
    const pager = $('#archive-pager');
    if (!search || !results) return;
    search.value = ui.galleryQuery;
    search.addEventListener('input', () => { ui.galleryQuery = search.value; ui.galleryPage = 1; updateGalleryResults(); });
    $$('[data-filter-cat]').forEach((button) => button.addEventListener('click', () => { ui.galleryCategory = button.dataset.filterCat || 'all'; ui.galleryPage = 1; updateGalleryResults(); }));
    $$('[data-filter-diff]').forEach((button) => button.addEventListener('click', () => { ui.galleryDifficulty = button.dataset.filterDiff || 'all'; ui.galleryPage = 1; updateGalleryResults(); }));
    if (reset) reset.addEventListener('click', () => { resetGalleryFilters(); search.value = ''; updateGalleryResults(); search.focus(); });
    if (pager) pager.addEventListener('click', (event) => {
      const button = event.target.closest('[data-page]');
      if (!button || button.disabled) return;
      const n = Number(button.dataset.page);
      if (Number.isInteger(n)) goGalleryPage(n);
    });
    results.addEventListener('click', (event) => {
      if (!event.target.closest('[data-reset-filters]')) return;
      resetGalleryFilters();
      search.value = '';
      updateGalleryResults();
    });
    updateGalleryResults();
  }

  /* ---------------------------------------------------------------------
     Guide detail
     --------------------------------------------------------------------- */
  function viewGuide(id) {
    const c = ui.content;
    const guides = c.guides;
    const index = guides.findIndex((g) => g.id === id);
    if (index === -1) return null;
    const g = guides[index];
    const next = guides[(index + 1) % guides.length];
    const prev = guides[(index - 1 + guides.length) % guides.length];
    const d = difficulty(g.difficulty);
    const image = g.image ? `<figure class="guide-figure media-holder">${imageMarkup(g, true)}<figcaption><span>${esc(tx('原始配图', 'Original artwork'))} · ${esc(tx('由', 'provided by'))} ${esc(c.meta.sourceName)}</span><span>${g.image.width} × ${g.image.height}px</span></figcaption></figure>` : `<div class="guide-figure guide-figure--empty">${missingMediaMarkup()}</div>`;

    return `
      <article class="article-view guide-view" data-accent="${esc(g.accent)}">
        <header class="article-hero guide-hero">
          <div class="container">
            <div class="article-hero__top">
              <a class="back-link back-link--ink" href="#/positions">${icon('arrow')}<span>${esc(tx('返回完整图鉴', 'Back to the archive'))}</span></a>
              <div class="article-hero__meta"><span>${esc(tx('原文指南', 'Original guide'))}</span><span>NO. ${esc(g.number)} / ${pad(guides.length)}</span><span>${esc(g.published)}</span></div>
            </div>
            <div class="article-hero__main">
              <div class="guide-tagrow">${categoryTags(g, true)}<span class="diff-badge">${esc(ui.lang === 'zh' ? d.zh : d.key)}${ui.lang === 'zh' ? `<small>${esc(d.key)}</small>` : ''}</span></div>
              <h1>${esc(guideTitle(g))}</h1>
              ${ui.lang === 'zh' && g.zh ? `<p class="guide-original-title" lang="en">${esc(g.title)}</p>` : ''}
              <p class="article-hero__subtitle">${esc(guideExcerpt(g))}</p>
              <div class="article-hero__bottom">
                <div class="guide-hero__meta"><span>${icon('image')} ${esc(tx('完整正文 + 原始配图', 'Full text + original artwork'))}</span><span>${icon('external')} ${esc(tx('原文：', 'Source: '))}${esc(c.meta.sourceName)}</span></div>
                <div class="article-hero__stamp" aria-hidden="true"><span>${esc(g.number)}</span><small>ORIGINAL<br>GUIDE</small></div>
              </div>
            </div>
          </div>
        </header>

        <div class="container article-layout guide-layout">
          <aside class="article-aside guide-aside" aria-label="${esc(tx('本篇目录', 'On this page'))}">
            <div class="article-toc">
              <span class="eyebrow"><i></i>${esc(tx('本篇目录', 'ON THIS PAGE'))}</span>
              <ol id="guide-toc"></ol>
            </div>
            <a class="back-link back-link--muted" href="#/positions">${icon('arrow')}<span>${esc(tx('全部指南', 'All guides'))} · ${fmt(guides.length)}</span></a>
            <p class="article-aside__note">${esc(tx('原文为英文，未改写。中文译文为离线机器翻译初稿，可能存在误译；可随时切换英文原文。标题栏只显示中性的站点名称。', 'English original preserved. Chinese is an offline machine translation and may contain errors; switch languages at any time. The tab title stays neutral.'))}</p>
          </aside>
          <div class="article-body guide-main">
            <details class="mobile-toc guide-mobile-toc"><summary>${esc(tx('本篇目录', 'On this page'))} <span id="guide-heading-count"></span></summary><ol id="guide-mobile-toc"></ol></details>
            ${image}
            <div class="guide-prose" id="guide-prose" lang="${ui.lang === 'zh' ? 'zh-CN' : 'en'}">${guideContent(g)}</div>

            <div class="guide-source">
              <div><span class="eyebrow eyebrow--plain">${esc(tx('原文来源', 'ORIGINAL SOURCE'))}</span><p>${esc(tx('本篇标题、正文与配图来自', 'The title, text and artwork of this guide come from'))} ${esc(c.meta.sourceName)}${esc(tx('。本页是已授权范围内的私人归档。', '. This page is a private archive within the authorized scope.'))}</p></div>
              <a class="btn btn--ghost" href="${esc(g.sourceUrl)}" target="_blank" rel="noopener noreferrer"><span>${esc(tx('在原站查看', 'View on original site'))}</span>${icon('external')}</a>
            </div>

            <div class="article-disclaimer">${icon('info')}<p>${esc(tx('内容面向 18 岁及以上成年人，包含露骨描写与插画，仅作一般信息参考，不替代合格的医疗、心理或法律建议。如有疼痛、伤病、用药影响或任何不适，请先停止并咨询专业人员；请遵守所在地法律。', 'Intended for adults aged 18+; contains explicit descriptions and illustrations. For general information only; not a substitute for qualified medical, psychological or legal advice. Stop and consult a professional if you experience pain, injury, medication-related effects or discomfort. Follow local law.'))}</p></div>

            <div class="guide-pager">
              <a class="guide-pager__btn guide-pager__btn--prev" href="#/guide/${enc(prev.id)}"><span>← ${esc(tx('上一篇', 'Previous guide'))} · ${esc(prev.number)} / ${pad(guides.length)}</span><strong>${esc(guideTitle(prev))}</strong></a>
              <a class="guide-pager__btn guide-pager__btn--next" href="#/guide/${enc(next.id)}"><span>${esc(tx('下一篇', 'Next guide'))} · ${esc(next.number)} / ${pad(guides.length)} →</span><strong>${esc(guideTitle(next))}</strong></a>
            </div>
          </div>
        </div>
      </article>`;
  }

  function bindGuide() {
    const prose = $('#guide-prose');
    if (!prose) return;
    const headings = $$('h2', prose);
    const targets = [];
    headings.forEach((h, i) => {
      const id = `guide-heading-${i + 1}`;
      h.id = id;
      targets.push({ id, text: h.textContent.trim() });
    });
    for (const listId of ['guide-toc', 'guide-mobile-toc']) {
      const list = document.getElementById(listId);
      if (!list) continue;
      for (const target of targets) {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = target.text;
        button.addEventListener('click', () => {
          const el = document.getElementById(target.id);
          if (el) el.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
          const details = button.closest('details');
          if (details) details.open = false;
        });
        li.appendChild(button);
        list.appendChild(li);
      }
    }
    const count = $('#guide-heading-count');
    if (count) count.textContent = tx(`${headings.length} 节`, `${headings.length} sections`);
  }

  /* ---------------------------------------------------------------------
     About
     --------------------------------------------------------------------- */
  function viewAbout() {
    const rawAbout = ui.content.about;
    const a = ui.lang === 'en' ? Object.assign({}, rawAbout, rawAbout.translations && rawAbout.translations.en) : rawAbout;
    const m = ui.content.meta;
    const privacyIcons = ['lock', 'shield', 'eye', 'refresh'];
    const sourceLine = tx('图文指南，分步说明、健康益处与专家提示——适合每种身体与每种舒适程度。', m.sourceLead);
    return `
      <header class="about-hero">
        <div class="container">
          <div class="about-hero__top">
            <span class="eyebrow"><i></i>${esc(tx('关于合页 · COLOPHON', 'ABOUT HINGE · COLOPHON'))}</span>
            <span class="page-head__folio">AUTHORIZED PRIVATE ARCHIVE · VOL. ${esc(m.issue)}</span>
          </div>
          <div class="about-hero__grid">
            <h1>${esc(a.title)}</h1>
            <div class="about-hero__lede"><p>${esc(a.lede)}</p><div class="about-hero__seal" aria-hidden="true">${icon('spark')}<span>${esc(metaText('edition'))} · ${esc(metaText('season'))}<br>${fmt(m.counts.guides)} ${esc(tx('篇', 'guides'))} · ${fmt(m.counts.images)} ${esc(tx('张原图', 'images'))}</span></div></div>
          </div>
        </div>
      </header>

      <div class="about-body container">
        <section class="about-block">
          <div class="about-block__label"><span class="about-block__num">01</span><span class="eyebrow"><i></i>${esc(tx('来源与授权', 'SOURCE & AUTHORIZATION'))}</span></div>
          <div class="about-block__content about-intro-text">
            ${a.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
            <div class="vault-facts">${a.facts.map((f) => `<div><span>${esc(f.label)}</span><strong>${esc(f.value)}</strong></div>`).join('')}</div>
          </div>
        </section>

        <section class="about-block">
          <div class="about-block__label"><span class="about-block__num">02</span><span class="eyebrow"><i></i>${esc(tx('私密与安全', 'PRIVACY & SECURITY'))}</span></div>
          <div class="about-block__content">
            <h2 class="about-block__title">${esc(a.privacyTitle)}</h2>
            <div class="privacy-grid">
              ${a.privacyPoints.map((p, i) => `<article class="privacy-card"><span class="privacy-card__icon">${icon(privacyIcons[i % privacyIcons.length])}</span><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></article>`).join('')}
            </div>
            <div class="boundary-note">${icon('info')}<p>${esc(a.boundaryNote)}</p></div>
          </div>
        </section>

        <section class="about-block">
          <div class="about-block__label"><span class="about-block__num">03</span><span class="eyebrow"><i></i>${esc(tx('权利与范围', 'RIGHTS & SCOPE'))}</span></div>
          <div class="about-block__content">
            <h2 class="about-block__title">${esc(a.rightsTitle)}</h2>
            <div class="about-rights">${a.rightsParagraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
            <div class="about-source-card">
              <div><span class="eyebrow eyebrow--plain">ORIGINAL SOURCE</span><h3>${esc(m.sourceTitle)}</h3><p>${esc(sourceLine)}</p></div>
              <a class="btn btn--ghost" href="${esc(m.sourceUrl)}" target="_blank" rel="noopener noreferrer"><span>${esc(tx('访问原站', 'Visit original site'))}</span>${icon('external')}</a>
            </div>
          </div>
        </section>

        <section class="about-block about-block--last">
          <div class="about-block__label"><span class="about-block__num">04</span><span class="eyebrow"><i></i>${esc(tx('温馨提示', 'BEFORE YOU READ'))}</span></div>
          <div class="about-block__content">
            <div class="disclaimer-card">
              <span class="disclaimer-card__icon">${icon('info')}</span>
              <div><h2>${esc(a.disclaimerTitle)}</h2>${a.disclaimerParagraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
            </div>
          </div>
        </section>

        <div class="colophon">
          <span class="brand__mark">${LOGO_MARK}</span>
          <div><strong>合页 <i>HINGE</i></strong><p>${esc(metaText('edition'))} · ${esc(metaText('season'))} · ${fmt(m.counts.guides)} ${esc(tx('篇完整指南', 'complete guides'))} · ${fmt(m.counts.images)} ${esc(tx('张加密原图', 'encrypted images'))}</p></div>
        </div>
      </div>`;
  }

  function viewNotFound() {
    return `
      <section class="notfound">
        <div class="container notfound__inner">
          <span class="notfound__code" aria-hidden="true">404</span>
          <span class="eyebrow"><i></i>Lost between pages</span>
          <h1>${tx('这一页，<br>暂时夹到别处了。', 'This page has<br>wandered off the shelf.')}</h1>
          <p>${esc(tx('链接可能写错了，或者这篇指南不在当前档案里。回到封面，再慢慢翻吧。', 'The link may be wrong, or this guide is not in the archive. Head back and keep browsing.'))}</p>
          <div class="hero__actions hero__actions--center"><a class="btn btn--primary" href="#/"><span>${esc(tx('返回封面', 'Back to cover'))}</span>${icon('arrow')}</a><a class="btn btn--ghost" href="#/positions" data-reset-gallery><span>${esc(tx('完整图鉴', 'Complete archive'))}</span></a></div>
        </div>
      </section>`;
  }

  /* ---------------------------------------------------------------------
     Routing and binding
     --------------------------------------------------------------------- */
  function parseRoute() {
    const raw = (location.hash || '#/').replace(/^#/, '');
    const path = raw.split('?')[0].replace(/^\/+|\/+$/g, '');
    if (!path) return { name: 'home', nav: 'home' };
    const parts = path.split('/').map((part) => { try { return decodeURIComponent(part); } catch (err) { return ''; } });
    if (parts[0] === 'positions' && parts.length === 1) return { name: 'gallery', nav: 'positions' };
    if (parts[0] === 'guide' && parts.length === 2) return { name: 'guide', nav: 'positions', id: parts[1] };
    if (parts[0] === 'about' && parts.length === 1) return { name: 'about', nav: 'about' };
    return { name: 'notfound', nav: '' };
  }

  function setMobileMenu(open) {
    const menu = $('#mobile-menu');
    const toggle = $('[data-menu-toggle]');
    if (!menu || !toggle) return;
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? tx('关闭菜单', 'Close menu') : tx('打开菜单', 'Open menu'));
    toggle.innerHTML = open ? icon('close') : icon('menu');
    document.body.classList.toggle('menu-open', open);
  }

  function openRandomGuide() {
    const guides = ui.content?.guides || [];
    if (!guides.length) return;
    let g = guides[Math.floor(Math.random() * guides.length)];
    if (guides.length > 1 && g.id === ui.currentGuideId) g = guides[(guides.indexOf(g) + 1) % guides.length];
    location.hash = `#/guide/${enc(g.id)}`;
  }

  function toggleLanguage() {
    if (!ui.content) return;
    ui.lang = ui.lang === 'zh' ? 'en' : 'zh';
    document.documentElement.lang = ui.lang === 'zh' ? 'zh-CN' : 'en';
    setMobileMenu(false);
    render();
    window.scrollTo(0, 0);
    showToast(ui.lang === 'zh' ? '已切换为中文（机器翻译初稿）' : 'Switched to English original text');
  }

  function bindChrome() {
    $$('[data-lock]').forEach((button) => button.addEventListener('click', () => lockApp('manual')));
    $$('[data-mask-toggle]').forEach((button) => button.addEventListener('click', toggleMask));
    $$('[data-random-guide]').forEach((button) => button.addEventListener('click', openRandomGuide));
    $$('[data-lang-toggle]').forEach((button) => button.addEventListener('click', toggleLanguage));
    $$('[data-reset-gallery]').forEach((link) => link.addEventListener('click', (event) => {
      resetGalleryFilters();
      if (parseRoute().name === 'gallery') {
        event.preventDefault();
        const search = $('#archive-search');
        if (search) search.value = '';
        updateGalleryResults();
      }
    }));
    const toggle = $('[data-menu-toggle]');
    if (toggle) toggle.addEventListener('click', () => setMobileMenu(Boolean($('#mobile-menu')?.hidden)));
    $$('#mobile-menu a').forEach((link) => link.addEventListener('click', () => setMobileMenu(false)));
  }

  function bindHome() {
    $$('[data-browse-cat]').forEach((button) => button.addEventListener('click', () => {
      resetGalleryFilters();
      ui.galleryCategory = String(button.dataset.browseCat);
      location.hash = '#/positions';
    }));
  }

  function updateReadingProgress() {
    const bar = $('#reading-progress');
    if (!bar) return;
    const inner = bar.firstElementChild;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (inner) inner.style.width = `${(ratio * 100).toFixed(2)}%`;
  }

  let lastHeaderState = false;
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const current = window.scrollY > 12;
      if (current !== lastHeaderState) {
        lastHeaderState = current;
        header.classList.toggle('is-scrolled', current);
      }
      updateReadingProgress();
    });
  }, { passive: true });

  function render() {
    if (!ui.content) return;
    const route = parseRoute();
    let body = null;
    if (route.name === 'home') body = viewHome();
    else if (route.name === 'gallery') body = viewGallery();
    else if (route.name === 'guide') body = viewGuide(route.id);
    else if (route.name === 'about') body = viewAbout();
    if (!body) { route.name = 'notfound'; route.nav = ''; body = viewNotFound(); }
    ui.currentGuideId = route.name === 'guide' ? route.id : null;
    document.documentElement.lang = ui.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = tabTitle();
    header.innerHTML = headerMarkup(route.nav);
    footer.innerHTML = footerMarkup();
    main.innerHTML = `<div class="route-view">${body}</div>`;
    syncMaskControls();
    bindChrome();
    if (route.name === 'home') bindHome();
    else if (route.name === 'gallery') bindGallery();
    else if (route.name === 'guide') bindGuide();
    const progress = $('#reading-progress');
    if (progress) progress.hidden = route.name !== 'guide';
    updateReadingProgress();
    lastHeaderState = window.scrollY > 12;
    header.classList.toggle('is-scrolled', lastHeaderState);
  }

  window.addEventListener('hashchange', () => {
    if (!ui.content) return;
    setMobileMenu(false);
    render();
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMobileMenu(false);
  });

  document.addEventListener('click', (event) => {
    if (!document.body.classList.contains('menu-open')) return;
    // The menu toggle swaps its icon mid-bubble, detaching event.target.
    if (!event.composedPath().includes(header)) setMobileMenu(false);
  });

  /* ---------------------------------------------------------------------
     Gate, unlock, lock, idle watch
     --------------------------------------------------------------------- */
  function setGateMessage(element, message) {
    if (!element) return;
    element.textContent = message || '';
    element.hidden = !message;
  }

  function payloadReady() {
    if (!globalThis.crypto || !globalThis.crypto.subtle) return false;
    if (REMOTE_MODE) return Boolean(githubTokenInput && githubTokenInput.value.trim());
    return Boolean(window.__HEYE_CONTENT__) && Boolean(window.__HEYE_MEDIA__);
  }

  function updateUnlockState() {
    unlockBtn.disabled = ui.busy || !payloadReady() || !adultCheck.checked || !passInput.value;
  }

  function setUnlockBusy(busy, label = '解锁私人档案') {
    ui.busy = busy;
    unlockBtn.classList.toggle('is-loading', busy);
    unlockBtn.setAttribute('aria-busy', String(busy));
    const labelEl = $('.btn__label', unlockBtn);
    if (labelEl) labelEl.textContent = label;
    updateUnlockState();
  }

  async function handleUnlock(event) {
    event.preventDefault();
    if (ui.busy) return;
    setGateMessage(unlockError, '');
    setGateMessage(unlockNotice, '');
    if (!adultCheck.checked) { setGateMessage(unlockError, '请先确认你已年满 18 周岁并了解内容性质。'); adultCheck.focus(); return; }
    const passphrase = passInput.value;
    if (!passphrase) { setGateMessage(unlockError, '请输入访问口令。'); passInput.focus(); return; }
    if (!globalThis.crypto || !globalThis.crypto.subtle) {
      setGateMessage(unlockError, '当前环境不支持 Web Crypto。请使用较新的浏览器，并通过 HTTPS 打开本页。');
      return;
    }
    const githubToken = REMOTE_MODE && githubTokenInput ? githubTokenInput.value.trim() : '';
    if (REMOTE_MODE && !githubToken) {
      setGateMessage(unlockError, '请输入 GitHub 只读令牌。');
      if (githubTokenInput) githubTokenInput.focus();
      return;
    }
    if (!REMOTE_MODE && (!window.__HEYE_CONTENT__ || !window.__HEYE_MEDIA__)) {
      setGateMessage(unlockError, '加密内容没有加载成功。请确认 content.enc.js、media.enc.js 与 index.html 在同一目录。');
      return;
    }
    setUnlockBusy(true, REMOTE_MODE ? '正在读取 GitHub 私有密文…' : '正在验证口令…');
    await new Promise((resolve) => setTimeout(resolve, 60));
    let newlyCreated = new Map();
    try {
      let contentEnvelope = window.__HEYE_CONTENT__;
      let mediaBundle = window.__HEYE_MEDIA__;
      let dataIndex = null;
      if (REMOTE_MODE) {
        dataIndex = await fetchPrivateDataIndex(githubToken);
        contentEnvelope = parseEnvelopeScript(await fetchPrivateEnvelopeText(githubToken, dataIndex.content), '__HEYE_CONTENT__');
      }
      const content = await decryptEnvelope(contentEnvelope, passphrase);
      if (!content.meta || !Array.isArray(content.guides)) throw Object.assign(new Error('Unexpected content'), { code: 'ENVELOPE' });
      if (REMOTE_MODE) {
        // The content envelope is authenticated by the passphrase first; only
        // then pay for the much larger media download.
        setUnlockBusy(true, '正在读取 GitHub 配图密文…');
        mediaBundle = parseEnvelopeScript(await fetchPrivateEnvelopeText(githubToken, dataIndex.media), '__HEYE_MEDIA__');
      }
      const mediaKey = await deriveKeyFromEnvelope(mediaBundle, passphrase, 'media envelope');
      setUnlockBusy(true, '正在解密配图…');
      newlyCreated = await decryptMediaBundle(mediaBundle, mediaKey, content.guides);
      ui.content = content;
      ui.mediaKey = mediaKey;
      ui.mediaUrls = newlyCreated;
      prepareArchiveData(content);
      resetGalleryFilters();
      ui.masked = false;
      ui.lang = 'zh';
      document.documentElement.lang = 'zh-CN';
      let rememberFailed = false;
      if (rememberCheckbox) {
        if (rememberCheckbox.checked) {
          try {
            const expiresAt = await saveRememberedCredentials(passphrase, REMOTE_MODE ? githubToken : '');
            ui.remembered = { passphrase, token: REMOTE_MODE ? githubToken : '', expiresAt };
          } catch (err) {
            rememberFailed = true;
            ui.remembered = null;
            rememberCheckbox.checked = false;
          }
        } else {
          await clearRememberedCredentials();
        }
      }
      syncRememberControls();
      passInput.value = '';
      if (githubTokenInput) githubTokenInput.value = '';
      setGateMessage(unlockError, '');
      if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#/');
      app.hidden = false;
      gate.hidden = true;
      document.body.classList.remove('is-locked');
      render();
      window.scrollTo(0, 0);
      startIdleWatch();
      setUnlockBusy(false);
      if (rememberFailed) showToast('已解锁，但当前浏览器无法保存「在本设备记住」设置。');
      main.focus({ preventScroll: true });
    } catch (err) {
      newlyCreated.clear();
      setUnlockBusy(false);
      const code = err && err.code;
      if (code === 'DECRYPT') setGateMessage(unlockError, '口令不正确，未能解密。请检查大小写、空格与符号后再试。');
      else if (code === 'MEDIA_DECRYPT' || code === 'MEDIA_ENVELOPE') setGateMessage(unlockError, '口令正确，但图片密文无法解密。请确认 site/media.enc.js 完整后重试。');
      else if (code === 'ENVELOPE') setGateMessage(unlockError, '加密内容格式异常，无法解锁。请检查站点文件是否完整。');
      else if (code === 'GITHUB_AUTH') setGateMessage(unlockError, 'GitHub 只读令牌无效或已过期，无法读取私有密文。');
      else if (code === 'GITHUB_FORBIDDEN') setGateMessage(unlockError, 'GitHub 令牌没有读取权限，或已达到 API 速率限制。请使用只对该私有仓库有 Contents: Read-only 权限的细粒度令牌。');
      else if (code === 'GITHUB_NOT_FOUND') setGateMessage(unlockError, `该令牌无法访问私有数据仓库。请确认已选中 ${DATA_REPO} 并授予 Contents: Read-only。`);
      else if (code === 'GITHUB_NETWORK') setGateMessage(unlockError, '无法连接 api.github.com。请检查网络后重试。');
      else if (code === 'GITHUB_DATA' || code === 'GITHUB_HTTP') setGateMessage(unlockError, '从 GitHub 读取的密文格式异常或不完整，请稍后重试。');
      else setGateMessage(unlockError, '解锁失败。请确认浏览器支持 Web Crypto，或刷新后重试。');
      if (typeof code === 'string' && code.startsWith('GITHUB_') && githubTokenInput) githubTokenInput.focus();
      else passInput.select();
      unlockForm.classList.remove('is-shaking');
      void unlockForm.offsetWidth;
      unlockForm.classList.add('is-shaking');
    }
  }

  function clearSessionData() {
    stopIdleWatch();
    revokeAllMedia();
    ui.mediaKey = null;
    ui.content = null;
    ui.guideById = new Map();
    ui.categoryById = new Map();
    ui.difficultyByKey = new Map();
    ui.searchIndex = new Map();
    ui.masked = false;
    ui.currentGuideId = null;
    ui.lang = 'zh';
    document.documentElement.lang = 'zh-CN';
    resetGalleryFilters();
    document.body.classList.remove('is-masked');
  }

  function lockApp(reason = 'manual') {
    if (!ui.content) return;
    const remembered = ui.remembered;
    clearSessionData();
    if (reason === 'manual') {
      if (rememberCheckbox) rememberCheckbox.checked = false;
      void clearRememberedCredentials();
    }
    setMobileMenu(false);
    header.innerHTML = '';
    main.innerHTML = '';
    footer.innerHTML = '';
    app.hidden = true;
    gate.hidden = false;
    document.body.classList.add('is-locked');
    document.title = tabTitle();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    passInput.value = '';
    passInput.type = 'password';
    togglePass.textContent = '显示';
    togglePass.setAttribute('aria-pressed', 'false');
    togglePass.setAttribute('aria-label', '显示口令');
    if (githubTokenInput) { githubTokenInput.value = ''; githubTokenInput.type = 'password'; }
    if (toggleToken) {
      toggleToken.textContent = '显示';
      toggleToken.setAttribute('aria-pressed', 'false');
      toggleToken.setAttribute('aria-label', '显示令牌');
    }
    if (reason !== 'manual' && remembered) {
      passInput.value = remembered.passphrase;
      if (REMOTE_MODE && githubTokenInput) githubTokenInput.value = remembered.token;
      if (rememberCheckbox) rememberCheckbox.checked = true;
    }
    syncRememberControls();
    adultCheck.checked = false;
    setGateMessage(unlockError, '');
    if (reason === 'timeout') setGateMessage(unlockNotice, remembered ? '已闲置 15 分钟，图文已自动收起。已填入本设备记住的凭据，确认 18+ 后可再次解锁。' : '已闲置 15 分钟，图文已自动收起。重新输入口令即可继续阅读。');
    else setGateMessage(unlockNotice, '已锁定，当前页面上的图文与临时图片地址已收起。本设备记住的凭据已清除，需要重新输入。');
    updateUnlockState();
    window.scrollTo(0, 0);
    setTimeout(() => passInput.focus({ preventScroll: true }), 80);
  }

  function touchActivity() { ui.lastActivity = Date.now(); }

  function startIdleWatch() {
    stopIdleWatch();
    ui.lastActivity = Date.now();
    ui.idleTimer = setInterval(() => {
      if (ui.content && Date.now() - ui.lastActivity >= IDLE_LIMIT) lockApp('timeout');
    }, 15000);
  }

  function stopIdleWatch() {
    if (ui.idleTimer) clearInterval(ui.idleTimer);
    ui.idleTimer = null;
  }

  async function restoreRememberedCredentials() {
    if (!rememberCheckbox) return;
    const saved = await loadRememberedCredentials();
    if (!saved) return;
    ui.remembered = saved;
    passInput.value = saved.passphrase;
    if (REMOTE_MODE && githubTokenInput) githubTokenInput.value = saved.token;
    rememberCheckbox.checked = true;
    syncRememberControls();
    setGateMessage(unlockNotice, REMOTE_MODE ? '已从此设备恢复记住的口令与只读令牌。请确认已年满 18 周岁后点击解锁。' : '已从此设备恢复记住的口令。请确认已年满 18 周岁后点击解锁。');
    updateUnlockState();
  }

  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'focusin'].forEach((name) => {
    document.addEventListener(name, touchActivity, { passive: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ui.content && Date.now() - ui.lastActivity >= IDLE_LIMIT) lockApp('timeout');
  });

  /* ---------------------------------------------------------------------
     Initialise gate
     --------------------------------------------------------------------- */
  passInput.addEventListener('input', () => { setGateMessage(unlockError, ''); updateUnlockState(); });
  if (githubTokenInput) githubTokenInput.addEventListener('input', () => { setGateMessage(unlockError, ''); updateUnlockState(); });
  adultCheck.addEventListener('change', () => { setGateMessage(unlockError, ''); updateUnlockState(); });
  togglePass.addEventListener('click', () => {
    const showing = passInput.type === 'text';
    passInput.type = showing ? 'password' : 'text';
    togglePass.textContent = showing ? '显示' : '隐藏';
    togglePass.setAttribute('aria-pressed', String(!showing));
    togglePass.setAttribute('aria-label', showing ? '显示口令' : '隐藏口令');
    passInput.focus();
  });
  if (toggleToken && githubTokenInput) {
    toggleToken.addEventListener('click', () => {
      const showing = githubTokenInput.type === 'text';
      githubTokenInput.type = showing ? 'password' : 'text';
      toggleToken.textContent = showing ? '显示' : '隐藏';
      toggleToken.setAttribute('aria-pressed', String(!showing));
      toggleToken.setAttribute('aria-label', showing ? '显示令牌' : '隐藏令牌');
      githubTokenInput.focus();
    });
  }
  if (rememberCheckbox) {
    rememberCheckbox.addEventListener('change', () => {
      if (!rememberCheckbox.checked) {
        ui.remembered = null;
        void clearRememberedCredentials();
      }
      syncRememberControls();
    });
  }
  if (forgetDeviceBtn) {
    forgetDeviceBtn.addEventListener('click', async () => {
      if (rememberCheckbox) rememberCheckbox.checked = false;
      passInput.value = '';
      if (githubTokenInput) githubTokenInput.value = '';
      await clearRememberedCredentials();
      setGateMessage(unlockError, '');
      setGateMessage(unlockNotice, REMOTE_MODE ? '已忘记本设备保存的口令与只读令牌，请重新输入。' : '已忘记本设备保存的口令，请重新输入。');
      updateUnlockState();
      passInput.focus();
    });
  }
  if (REMOTE_MODE && githubTokenField) githubTokenField.hidden = false;
  unlockForm.addEventListener('submit', handleUnlock);

  // Clean up state left by the earlier non-archive version; v2 stores no browser state.
  try { localStorage.removeItem('heye.checklist.v1'); } catch (err) { /* storage disabled */ }

  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    setGateMessage(unlockError, '当前环境不支持 Web Crypto。请使用较新的浏览器，并通过 HTTPS 打开本页。');
  } else if (!REMOTE_MODE && (!window.__HEYE_CONTENT__ || !window.__HEYE_MEDIA__)) {
    setGateMessage(unlockError, '加密内容没有加载成功。请确认 content.enc.js、media.enc.js 与 index.html 在同一目录。');
  }
  updateUnlockState();
  void restoreRememberedCredentials();
})();
