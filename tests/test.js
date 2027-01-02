const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

// --- Minimal DOM & Browser Mocks ---
function createMockElement(tag = 'div', id = '') {
  const listeners = {};
  const style = new Proxy({}, { set: (t, k, v) => { t[k] = v; return true; } });
  const classList = {
    _set: new Set(),
    add(...cls) { cls.forEach(c => this._set.add(c)); },
    remove(...cls) { cls.forEach(c => this._set.delete(c)); },
    toggle(c, force) {
      if (force === undefined) {
        if (this._set.has(c)) this._set.delete(c); else this._set.add(c);
      } else if (force) this._set.add(c);
      else this._set.delete(c);
    },
    contains(c) { return this._set.has(c); }
  };

  const el = {
    tagName: tag.toUpperCase(),
    id,
    style,
    classList,
    dataset: {},
    children: [],
    value: '',
    checked: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    src: '',
    href: '',
    alt: '',
    title: '',
    scrollTop: 0,
    scrollHeight: 100,
    files: [],
    appendChild(child) { this.children.push(child); return child; },
    append(...nodes) { this.children.push(...nodes); },
    prepend(child) { this.children.unshift(child); return child; },
    replaceWith() {},
    remove() {},
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
    },
    querySelector() { return createMockElement('div'); },
    querySelectorAll() { return []; },
    getAttribute() { return ''; },
    setAttribute(k, v) { this[k] = v; },
    addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
    removeEventListener(ev, fn) {
      if (listeners[ev]) listeners[ev] = listeners[ev].filter(f => f !== fn);
    },
    dispatchEvent(ev) {
      (listeners[ev.type] || []).forEach(fn => fn(ev));
    },
    focus() {},
    blur() {},
    click() {},
    scrollIntoView() {},
    play() { return Promise.resolve(); },
    pause() {},
    getContext() {
      return new Proxy({}, {
        get(_, prop) {
          if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
          return () => {};
        }
      });
    },
    toDataURL() { return 'data:image/png;base64,AAAA'; }
  };
  return el;
}

const elementsById = new Map();
function getOrCreateById(id) {
  if (!elementsById.has(id)) {
    elementsById.set(id, createMockElement('div', id));
  }
  return elementsById.get(id);
}

const storage = new Map();
const localStorageMock = {
  getItem: k => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: k => storage.delete(k),
  clear: () => storage.clear()
};

const mockChannel = {
  on() { return this; },
  subscribe(cb) { if (typeof cb === 'function') cb('SUBSCRIBED'); return this; },
  unsubscribe() { return Promise.resolve(); },
  track() { return Promise.resolve(); },
  send() { return Promise.resolve(); },
  presenceState() { return {}; }
};

const mockQueryBuilder = {
  select() { return this; },
  insert() { return Promise.resolve({ data: [], error: null }); },
  upsert() { return Promise.resolve({ data: [], error: null }); },
  update() { return this; },
  delete() { return this; },
  eq() { return this; },
  neq() { return this; },
  or() { return this; },
  order() { return this; },
  limit() { return Promise.resolve({ data: [], error: null }); },
  single() { return Promise.resolve({ data: null, error: null }); },
  maybeSingle() { return Promise.resolve({ data: null, error: null }); },
  then(resolve) { return Promise.resolve({ data: [], error: null }).then(resolve); }
};

const supabaseMock = {
  createClient() {
    return {
      auth: {
        getSession: () => Promise.resolve({ data: { session: { user: { id: 'test-uid' } } }, error: null }),
        signInAnonymously: () => Promise.resolve({ data: { user: { id: 'test-uid' } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
      },
      from: () => mockQueryBuilder,
      channel: () => mockChannel,
      removeChannel: () => Promise.resolve(),
      storage: {
        from: () => ({
          upload: () => Promise.resolve({ data: { path: 'test/file.png' }, error: null }),
          getPublicUrl: p => ({ data: { publicUrl: `https://example.com/${p}` } })
        })
      }
    };
  }
};

const documentMock = {
  body: createMockElement('body'),
  head: createMockElement('head'),
  title: 'Test',
  hidden: false,
  getElementById: id => getOrCreateById(id),
  createElement: tag => createMockElement(tag),
  querySelector: () => createMockElement('div'),
  querySelectorAll: () => [],
  addEventListener() {}
};

const windowMock = {
  localStorage: localStorageMock,
  sessionStorage: localStorageMock,
  location: { search: '', href: 'http://localhost/', reload() {} },
  navigator: {
    onLine: true,
    userAgent: 'NodeTest/1.0',
    mediaDevices: {
      getUserMedia: () => Promise.resolve({
        getTracks: () => [{ stop() {} }],
        getAudioTracks: () => [{ enabled: true, stop() {} }],
        getVideoTracks: () => []
      })
    }
  },
  AudioContext: class {
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime() {} },
        connect() {},
        start() {},
        stop() {}
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      };
    }
    get currentTime() { return 0; }
    get destination() { return {}; }
  },
  Notification: class {
    constructor() {}
    static get permission() { return 'granted'; }
    static requestPermission() { return Promise.resolve('granted'); }
  },
  RTCPeerConnection: class {
    addTrack() {}
    createOffer() { return Promise.resolve({ type: 'offer', sdp: 'v=0' }); }
    createAnswer() { return Promise.resolve({ type: 'answer', sdp: 'v=0' }); }
    setLocalDescription() { return Promise.resolve(); }
    setRemoteDescription() { return Promise.resolve(); }
    addIceCandidate() { return Promise.resolve(); }
    close() {}
  },
  URL: {
    createObjectURL: () => 'blob:test',
    revokeObjectURL: () => {}
  },
  crypto: require('crypto').webcrypto,
  alert() {},
  confirm: () => true,
  prompt: () => 'test',
  addEventListener() {},
  setTimeout,
  clearTimeout,
  setInterval: () => 1,
  clearInterval: () => {}
};

const sandbox = {
  window: windowMock,
  document: documentMock,
  localStorage: localStorageMock,
  sessionStorage: localStorageMock,
  navigator: windowMock.navigator,
  location: windowMock.location,
  supabase: supabaseMock,
  AudioContext: windowMock.AudioContext,
  webkitAudioContext: windowMock.AudioContext,
  Notification: windowMock.Notification,
  RTCPeerConnection: windowMock.RTCPeerConnection,
  URL: windowMock.URL,
  crypto: windowMock.crypto,
  TextEncoder,
  URLSearchParams,
  Blob: class { constructor(parts, opts) { this.parts = parts; this.opts = opts; } },
  FileReader: class { readAsDataURL() {} },
  alert: windowMock.alert,
  confirm: windowMock.confirm,
  prompt: windowMock.prompt,
  console,
  setTimeout,
  clearTimeout,
  setInterval: windowMock.setInterval,
  clearInterval: windowMock.clearInterval,
  fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
};
sandbox.globalThis = sandbox;

// Load js/ modules into the sandbox in order
const jsModules = ['config.js', 'i18n.js', 'pwa.js', 'auth.js', 'chat.js', 'calls.js', 'init.js'];
for (const mod of jsModules) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', mod), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: `js/${mod}` });
}

// --- Test Runner ---
const tests = [
  ['hashPin', async () => {
    const h = await sandbox.hashPin('1234');
    assert.strictEqual(typeof h, 'string');
    assert.strictEqual(h.length, 64);
  }],
  ['setImgContent', () => {
    const el = createMockElement('div');
    sandbox.setImgContent(el, 'https://example.com/a.png', 'alt', 'width:10px');
  }],
  ['updatePinLockUI', () => sandbox.updatePinLockUI()],
  ['playNotifySound', () => sandbox.playNotifySound()],
  ['showBrowserNotify', () => sandbox.showBrowserNotify('Test', 'Body')],
  ['updatePartnerStatus', () => sandbox.updatePartnerStatus()],
  ['renderDialogsList', () => sandbox.renderDialogsList()],
  ['updatePWAManifest', () => sandbox.updatePWAManifest()],
  ['renderPresetAppIcons', () => sandbox.renderPresetAppIcons()],
  ['getUserStorageFolder', () => {
    const folder = sandbox.getUserStorageFolder();
    assert.strictEqual(typeof folder, 'string');
  }],
  ['addMyDialog', () => sandbox.addMyDialog('partner1')],
  ['renderMyDialogs', () => sandbox.renderMyDialogs()],
  ['syncHomeUI', () => sandbox.syncHomeUI()],
  ['ensurePresence', () => sandbox.ensurePresence()],
  ['ensureAuth', async () => { await sandbox.ensureAuth(); }],
  ['logUserSession', async () => { await sandbox.logUserSession(); }],
  ['setActiveTab', () => sandbox.setActiveTab('chats')],
  ['showSavedToast', () => sandbox.showSavedToast()],
  ['updateNetworkStatus', () => sandbox.updateNetworkStatus()],
  ['autoSaveSettings', async () => { await sandbox.autoSaveSettings(); }],
  ['findAndStartChat', () => sandbox.findAndStartChat()],
  ['startPrivateChat', () => sandbox.startPrivateChat('partner2')],
  ['renderProfileGallery', () => sandbox.renderProfileGallery()],
  ['clearFile', () => sandbox.clearFile()],
  ['renderMessage', () => {
    sandbox.renderMessage({
      id: 'm1',
      sender: 'me',
      text: 'Hello',
      time: '12:00'
    }, false);
  }],
  ['setupPeer', async () => { await sandbox.setupPeer(false, true); }],
  ['startCall', async () => { await sandbox.startCall(false); }],
  ['endCallUI', () => sandbox.endCallUI()],
  ['openPanicScreen', () => sandbox.openPanicScreen()],
  ['nickToAuthEmail', async () => {
    const e1 = await sandbox.nickToAuthEmail('Sondero');
    const e2 = await sandbox.nickToAuthEmail(' @sondero ');
    assert.strictEqual(e1, e2);
    assert.ok(/^u_[0-9a-f]{32}@figax\.app$/.test(e1));
    const eRu = await sandbox.nickToAuthEmail('Анна_99');
    assert.ok(/^u_[0-9a-f]{32}@figax\.app$/.test(eRu));
  }],
  ['logoutAccount', async () => {
    await sandbox.logoutAccount();
    assert.strictEqual(sandbox.document.getElementById('authScreen').style.display, 'block');
  }],
  ['isAutomatedClient', () => {
    assert.strictEqual(sandbox.isAutomatedClient(), false);
  }],
  ['handleAuthSubmit auto-generates Anon_XXXX and blocks honeypot', async () => {
    const nickEl = sandbox.document.getElementById('authNickInput');
    const passEl = sandbox.document.getElementById('authPassInput');
    const trapEl = sandbox.document.getElementById('authWebsiteTrap');
    const errEl = sandbox.document.getElementById('authError');

    nickEl.value = '';
    sandbox.showAuthScreen(true);
    assert.ok(/^Anon_\d{4}$/.test(nickEl.value), `Expected Anon_XXXX, got ${nickEl.value}`);

    passEl.value = 'secret123';
    trapEl.value = 'http://spam.example';
    await sandbox.handleAuthSubmit('register');
    assert.strictEqual(errEl.textContent, 'Регистрация отклонена');

    trapEl.value = '';
    await new Promise(r => setTimeout(r, 750));
    await sandbox.handleAuthSubmit('register');
    assert.ok(errEl.textContent.includes('Не удалось загрузить проверку'));
  }],
  ['i18n supports auto system language + 6 languages cleanly', () => {
    const i18nData = vm.runInNewContext('I18N', sandbox);
    const baseKeys = Object.keys(i18nData.ru);
    for (const lang of ['ru', 'en', 'es', 'de', 'fr', 'pt']) {
      assert.ok(i18nData[lang], `Missing language ${lang}`);
      for (const k of baseKeys) {
        assert.ok(typeof i18nData[lang][k] === 'string' && i18nData[lang][k].length > 0, `Missing key ${k} in ${lang}`);
      }
    }
    sandbox.setAppLanguage('en', false);
    assert.strictEqual(sandbox.t('auth_login'), 'Sign in');
    sandbox.setAppLanguage('es', false);
    assert.strictEqual(sandbox.t('auth_login'), 'Entrar');
    sandbox.setAppLanguage('de', false);
    assert.strictEqual(sandbox.t('auth_login'), 'Anmelden');
    sandbox.setAppLanguage('fr', false);
    assert.strictEqual(sandbox.t('auth_login'), 'Connexion');
    sandbox.setAppLanguage('pt', false);
    assert.strictEqual(sandbox.t('auth_login'), 'Entrar');
    sandbox.setAppLanguage('auto', false);
    assert.strictEqual(sandbox.t('auth_login'), 'Войти');
  }],
  ['collectClientTelemetry is minimal and private', async () => {
    const info = await sandbox.collectClientTelemetry();
    assert.strictEqual(info.canvas_fp, undefined);
    assert.strictEqual(info.ip, undefined);
    assert.strictEqual(info.gps, undefined);
  }],
  ['renderMessage renders read_at and reactions', () => {
    sandbox.renderMessage({
      id: 'm_read_react',
      nickname: 'Test',
      content: 'Hi',
      read_at: new Date().toISOString(),
      reactions: { '❤️': ['A', 'B'] },
      created_at: new Date().toISOString()
    }, false);
    const msgEl = sandbox.document.getElementById('msg-m_read_react');
    assert.ok(msgEl);
  }],
  ['interactive guide renders platforms and modes', () => {
    sandbox.setGuideMode('all');
    assert.strictEqual(sandbox.document.getElementById('guideStoryPanel').style.display, 'block');
    assert.strictEqual(sandbox.document.getElementById('guideInstallPanel').style.display, 'block');
    assert.strictEqual(sandbox.document.getElementById('guideUiPanel').style.display, 'block');
    sandbox.setGuideMode('story');
    assert.strictEqual(sandbox.document.getElementById('guideStoryPanel').style.display, 'block');
    assert.strictEqual(sandbox.document.getElementById('guideInstallPanel').style.display, 'none');
    sandbox.setGuideMode('install');
    assert.strictEqual(sandbox.document.getElementById('guideUiPanel').style.display, 'none');
    const stepsBox = sandbox.document.getElementById('guideInstallSteps');
    stepsBox.children = [];
    sandbox.setGuidePlatform('ios');
    assert.strictEqual(stepsBox.children.length, 3);
    stepsBox.children = [];
    sandbox.setGuidePlatform('android');
    assert.strictEqual(stepsBox.children.length, 3);
    sandbox.setGuideMode('ui');
    assert.strictEqual(sandbox.document.getElementById('guideUiPanel').style.display, 'block');
    sandbox.document.getElementById('guideStoryDots').children = [];
    sandbox.goToStorySlide(2);
    assert.strictEqual(sandbox.document.getElementById('guideStoryLive').textContent, '3 / 7');
    sandbox.setAppLanguage('en', false);
    const tryBtn = sandbox.document.getElementById('guideTryPanicBtn');
    assert.ok(tryBtn.textContent.includes('Try calculator'));
    sandbox.setAppLanguage('auto', false);
  }],
  ['navigateScreen and tab animations apply direction safely', () => {
    let called = false;
    sandbox.navigateScreen(() => { called = true; }, 'forward');
    assert.strictEqual(called, true);
    sandbox.setActiveTab('dialogs');
    sandbox.setActiveTab('gallery');
    assert.ok(sandbox.document.getElementById('tabGalleryPanel').classList.contains('tab-anim-next'));
    sandbox.setActiveTab('dialogs');
    assert.ok(sandbox.document.getElementById('tabDialogsPanel').classList.contains('tab-anim-prev'));
  }]
];

(async () => {
  let passed = 0;
  let failed = 0;

  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed (total ${tests.length})`);
  process.exit(failed > 0 ? 1 : 0);
})();
