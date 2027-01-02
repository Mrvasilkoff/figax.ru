    // ВСТАВЬТЕ СВОИ ДАННЫЕ ИЗ SUPABASE (Project Settings -> API)
    const SUPABASE_URL = 'https://cgvizeqyzflojgbfrvie.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_cAXOATf_0hSD-y-TpYa--g_y2gn2QzN';
    const APP_VERSION = '20270101-11';
    const HCAPTCHA_SITE_KEY = '14b46836-059a-4450-b138-6b506716c6ee';

    function navigateScreen(updateDOM, direction = 'forward') {
      if (typeof updateDOM !== 'function') return;
      const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function' || reduced) {
        updateDOM();
        return;
      }
      document.documentElement.dataset.navDir = direction;
      const finishCleanup = () => {
        if (document.documentElement.dataset.navDir === direction) {
          delete document.documentElement.dataset.navDir;
        }
      };
      try {
        const vt = document.startViewTransition({ update: updateDOM, types: [direction] });
        Promise.resolve(vt && vt.finished).finally(finishCleanup);
      } catch (_) {
        try {
          const vt = document.startViewTransition(updateDOM);
          Promise.resolve(vt && vt.finished).finally(finishCleanup);
        } catch (__) {
          finishCleanup();
          updateDOM();
        }
      }
    }

    function isAutomatedClient() {
      const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
      if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
      if (typeof window !== 'undefined' && (window.__playwright || window.__nightmare || window._phantom || window.callPhantom)) return true;
      return /bot|crawler|spider|webindexer|facebookexternalhit|facebot|whatsapp|telegrambot|slackbot|discordbot|vkshare|twitterbot|linkedinbot|applebot|bingbot|yandex|headlesschrome|puppeteer|playwright|selenium|phantomjs/i.test(ua);
    }

    const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    let clientId = sessionStorage.getItem('chat_client_id');
    if (!clientId) {
      clientId = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now());
      sessionStorage.setItem('chat_client_id', clientId);
    }

    async function hashPin(pin) {
      if (!pin) return '';
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    async function nickToAuthEmail(nick) {
      const normalized = String(nick || '').trim().replace(/^@+/, '').toLowerCase();
      if (!normalized) return '';
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
      return `u_${hex}@figax.app`;
    }

    function setImgContent(el, src, alt, cssText) {
      if (!el) return;
      el.textContent = '';
      const img = document.createElement('img');
      img.src = src;
      img.alt = alt || '';
      if (cssText) img.style.cssText = cssText;
      el.appendChild(img);
    }

    function generateAnonNick() {
      return 'Anon_' + Math.floor(1000 + Math.random() * 9000);
    }

    let currentNickname = localStorage.getItem('chat_nickname') || sessionStorage.getItem('chat_nickname') || '';
    if (!currentNickname) {
      currentNickname = generateAnonNick();
      localStorage.setItem('chat_nickname', currentNickname);
      sessionStorage.setItem('chat_nickname', currentNickname);
    }
    let currentCity = localStorage.getItem('chat_city') || sessionStorage.getItem('chat_city') || '';
    let currentCoords = (() => {
      try { return JSON.parse(localStorage.getItem('chat_coords') || 'null'); } catch (_) { return null; }
    })();
    function calcDistanceKm(lat1, lon1, lat2, lon2) {
      const toRad = (v) => (v * Math.PI) / 180;
      const R = 6371;
      const dLat = toRad(lat2 - lat1);
      const dLon = toRad(lon2 - lon1);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
      return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
    function formatDistance(km) {
      if (km < 1) return '< 1 км';
      if (km < 10) return `~${km.toFixed(1)} км`;
      return `~${Math.round(km)} км`;
    }
    let currentFilter = 'all';
    let currentAvatar = localStorage.getItem('chat_avatar') || sessionStorage.getItem('chat_avatar') || '';
    let currentAppIcon = localStorage.getItem('chat_app_icon') || sessionStorage.getItem('chat_app_icon') || '';
    let currentAppName = localStorage.getItem('chat_app_name') || sessionStorage.getItem('chat_app_name') || 'Figax';
    let selectedFile = null;
    let presenceChannel = null;
    let roomChannel = null;
    let currentPartner = null;
    let currentRoomId = null;
    function getActiveRoomKey(partnerNick = currentPartner) {
      if (currentRoomId) return currentRoomId;
      if (!partnerNick) return '';
      return 'room:' + [currentNickname.toLowerCase(), partnerNick.toLowerCase()].sort().join('__');
    }
    let typingTimeout = null;
    (function initScrollDownBtn() {
      const btn = document.createElement('button');
      btn.id = 'scrollDownBtn';
      btn.type = 'button';
      btn.textContent = '↓';
      Object.assign(btn.style, {
        position: 'fixed',
        right: '20px',
        bottom: '84px',
        width: '38px',
        height: '38px',
        borderRadius: '50%',
        border: 'none',
        background: '#007aff',
        color: '#fff',
        fontSize: '18px',
        fontWeight: '700',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)',
        cursor: 'pointer',
        display: 'none',
        zIndex: '50'
      });
      const list = document.getElementById('messagesList');
      if (!list) return;
      btn.onclick = () => list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
      document.body.appendChild(btn);
      list.addEventListener('scroll', () => {
        const dist = list.scrollHeight - list.scrollTop - list.clientHeight;
        btn.style.display = dist > 120 ? 'block' : 'none';
      });
    })();

    let lastTypingSent = 0;
    let unreadCount = 0;
    let notifySoundEnabled = (localStorage.getItem('notify_sound') ?? sessionStorage.getItem('notify_sound')) !== 'false';
    let notifyBrowserEnabled = (localStorage.getItem('notify_browser') ?? sessionStorage.getItem('notify_browser')) === 'true';
    let darkThemeEnabled = (localStorage.getItem('dark_theme') ?? sessionStorage.getItem('dark_theme')) === 'true';
    let blockAudioCalls = (localStorage.getItem('block_audio_calls') ?? sessionStorage.getItem('block_audio_calls')) === 'true';
    let blockVideoCalls = (localStorage.getItem('block_video_calls') ?? sessionStorage.getItem('block_video_calls')) === 'true';
    let showInSearch = (localStorage.getItem('show_in_search') ?? sessionStorage.getItem('show_in_search')) !== 'false';
    let panicModeEnabled = (localStorage.getItem('panic_mode') ?? sessionStorage.getItem('panic_mode')) === 'true';
    let panicExitDigit = localStorage.getItem('panic_exit_digit') || sessionStorage.getItem('panic_exit_digit') || '0';
    let pinHash = localStorage.getItem('chat_pin_hash') || sessionStorage.getItem('chat_pin_hash') || '';
    sessionStorage.removeItem('chat_pin');
    let replyTo = null;
    let editingMsgId = null;
    let mediaRecorder = null;
    let audioChunks = [];
    let lastRenderedDate = '';
    let peerConn = null;
    let localStream = null;
    const inviteStatus = new Map();
    const unreadByUser = new Map();
    const userAvatars = new Map();
    const userLastSeen = new Map();
    const dialogMeta = new Map();
    function formatDialogTime(isoStr) {
      if (!isoStr) return '';
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '';
      const now = new Date();
      const loc = typeof getLocaleTag === 'function' ? getLocaleTag() : undefined;
      if (d.toDateString() === now.toDateString()) {
        return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
      }
      return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit' });
    }
    function formatLastSeen(isoStr) {
      if (!isoStr) return typeof t === 'function' ? t('status_offline') : 'не в сети';
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return typeof t === 'function' ? t('status_offline') : 'не в сети';
      const loc = typeof getLocaleTag === 'function' ? getLocaleTag() : undefined;
      const timeStr = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86400000);
      if (d.toDateString() === now.toDateString()) return typeof t === 'function' ? t('seen_at', { t: timeStr }) : `был(а) в ${timeStr}`;
      if (d.toDateString() === yesterday.toDateString()) return typeof t === 'function' ? t('seen_yesterday', { t: timeStr }) : `был(а) вчера в ${timeStr}`;
      const dateStr = d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit' });
      return typeof t === 'function' ? t('seen_date', { d: dateStr, t: timeStr }) : `был(а) ${dateStr} в ${timeStr}`;
    }
    function setAvatarElement(el, nick, explicitUrl = '') {
      if (!el) return;
      const lower = (nick || '').toLowerCase();
      const url = explicitUrl || (lower === currentNickname.toLowerCase() ? currentAvatar : '') || userAvatars.get(lower) || '';
      if (url) {
        setImgContent(el, url, nick || 'avatar');
      } else {
        el.textContent = (nick || '?').charAt(0).toUpperCase();
      }
    }
    let myDialogs = JSON.parse(localStorage.getItem('my_dialogs') || sessionStorage.getItem('my_dialogs') || '[]');
    let myGallery = JSON.parse(localStorage.getItem('my_gallery') || sessionStorage.getItem('my_gallery') || '[]');
    let blockedUsers = JSON.parse(localStorage.getItem('blocked_users') || sessionStorage.getItem('blocked_users') || '[]');
    const baseTitle = document.title;

    const homeScreen = document.getElementById('homeScreen');
    const pinLockScreen = document.getElementById('pinLockScreen');

    if (darkThemeEnabled) document.body.classList.add('dark');

    let pinAttempts = parseInt(sessionStorage.getItem('pin_attempts') || '0', 10);
    let pinLockedUntil = parseInt(sessionStorage.getItem('pin_locked_until') || '0', 10);
    const pinUnlockBtn = document.getElementById('pinUnlockBtn');
    const pinErrorEl = document.getElementById('pinError');

    function updatePinLockUI() {
      const rem = Math.ceil((pinLockedUntil - Date.now()) / 1000);
      if (rem > 0) {
        pinUnlockBtn.disabled = true;
        pinErrorEl.textContent = typeof t === 'function' ? t('pin_wait', { sec: rem }) : `Слишком много попыток. Подождите ${rem} сек.`;
        setTimeout(updatePinLockUI, 1000);
      } else {
        pinUnlockBtn.disabled = false;
        if (pinLockedUntil > 0) {
          pinLockedUntil = 0;
          pinAttempts = 0;
          sessionStorage.setItem('pin_locked_until', '0');
          sessionStorage.setItem('pin_attempts', '0');
          pinErrorEl.textContent = '';
        }
      }
    }
    if (pinLockedUntil > Date.now()) updatePinLockUI();

    if (pinHash) {
      homeScreen.style.display = 'none';
      pinLockScreen.style.display = 'block';
    }
    pinUnlockBtn.addEventListener('click', async () => {
      if (Date.now() < pinLockedUntil) { updatePinLockUI(); return; }
      const enteredHash = await hashPin(document.getElementById('pinUnlockInput').value);
      if (enteredHash === pinHash) {
        pinAttempts = 0;
        pinLockedUntil = 0;
        sessionStorage.setItem('pin_attempts', '0');
        sessionStorage.setItem('pin_locked_until', '0');
        pinErrorEl.textContent = '';
        pinLockScreen.style.display = 'none';
        homeScreen.style.display = 'block';
      } else {
        pinAttempts++;
        sessionStorage.setItem('pin_attempts', String(pinAttempts));
        if (pinAttempts >= 5) {
          pinLockedUntil = Date.now() + 30000;
          sessionStorage.setItem('pin_locked_until', String(pinLockedUntil));
          updatePinLockUI();
        } else {
          pinErrorEl.textContent = typeof t === 'function' ? t('pin_wrong', { left: 5 - pinAttempts }) : `Неверный PIN-код (осталось попыток: ${5 - pinAttempts})`;
        }
      }
    });
    document.getElementById('pinUnlockInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') document.getElementById('pinUnlockBtn').click();
    });

    // Звук и браузерные уведомления
    function playNotifySound() {
      if (!notifySoundEnabled) return;
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      } catch (_) { }
    }

    function showBrowserNotify(title, body) {
      if (!notifyBrowserEnabled || !('Notification' in window)) return;
      if (Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    }

    const VAPID_PUBLIC_KEY = 'BEfpZgz_67b4p_1sMAmVvFnbMxWhIcjAyFUirLNhqZ_jiOt2kCxVGJO92G_ScaVHZS1EUDHkeRK2o6mvvBLMcHc';

    function urlBase64ToUint8Array(base64String) {
      const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const rawData = atob(base64);
      const outputArray = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
      return outputArray;
    }

    async function syncPushSubscription(enable = true) {
      try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
        if (!db || typeof db.from !== 'function') return;
        const reg = await navigator.serviceWorker.ready;
        if (!reg || !reg.pushManager) return;

        let sub = await reg.pushManager.getSubscription();
        if (!enable) {
          if (sub) {
            const ep = sub.endpoint;
            await sub.unsubscribe();
            await db.from('push_subscriptions').delete().eq('endpoint', ep);
          }
          return;
        }

        if (Notification.permission !== 'granted') return;
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
          });
        }
        const json = sub.toJSON();
        if (!json || !json.endpoint || !json.keys) return;
        let uid = null;
        try {
          const { data: { session } } = await db.auth.getSession();
          if (session && session.user) uid = session.user.id;
        } catch (_) { }
        await db.from('push_subscriptions').upsert([{
          auth_uid: uid,
          nickname: currentNickname,
          endpoint: json.endpoint,
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
          updated_at: new Date().toISOString()
        }], { onConflict: 'endpoint' });
      } catch (_) { }
    }

    async function getChatMediaUrl(fileName) {
      try {
        if (db.storage && typeof db.storage.from === 'function') {
          const bucket = db.storage.from('chat-photos');
          if (typeof bucket.createSignedUrl === 'function') {
            const { data, error } = await bucket.createSignedUrl(fileName, 60 * 60 * 24);
            if (!error && data && data.signedUrl) return data.signedUrl;
          }
          const { data: pub } = bucket.getPublicUrl(fileName);
          return pub ? pub.publicUrl : '';
        }
      } catch (_) { }
      return '';
    }

    const signedUrlCache = new Map();
    async function refreshMediaUrlIfNeeded(url) {
      if (!url || typeof url !== 'string') return url;
      const match = url.match(/\/storage\/v1\/object\/(?:sign|public)\/chat-photos\/([^?]+)/);
      if (!match) return url;
      const path = decodeURIComponent(match[1]);
      if (signedUrlCache.has(path)) return signedUrlCache.get(path);
      let needsRefresh = !url.includes('token=');
      if (!needsRefresh) {
        try {
          const token = new URL(url).searchParams.get('token') || '';
          const parts = token.split('.');
          if (parts.length === 3) {
            const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
            if (payload && payload.exp && payload.exp * 1000 - Date.now() < 3600 * 1000) {
              needsRefresh = true;
            }
          }
        } catch (_) {
          needsRefresh = true;
        }
      }
      if (!needsRefresh) return url;
      const fresh = await getChatMediaUrl(path);
      if (fresh) signedUrlCache.set(path, fresh);
      return fresh || url;
    }

    function compressImageFile(file, maxDim = 1600, quality = 0.82) {
      return new Promise((resolve) => {
        if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/gif') {
          resolve(file);
          return;
        }
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(url);
          try {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (!w || !h) { resolve(file); return; }
            if (w > maxDim || h > maxDim) {
              if (w >= h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
              else { w = Math.round(w * (maxDim / h)); h = maxDim; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            if (typeof canvas.toBlob !== 'function') { resolve(file); return; }
            canvas.toBlob((blob) => {
              if (!blob) { resolve(file); return; }
              const base = (file.name || 'photo').replace(/\.[^.]+$/, '');
              resolve(new File([blob], `${base}.jpg`, { type: 'image/jpeg' }));
            }, 'image/jpeg', quality);
          } catch (_) {
            resolve(file);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(file);
        };
        img.src = url;
      });
    }

    function getVideoDuration(file) {
      return new Promise((resolve) => {
        if (!file || !file.type || !file.type.startsWith('video/')) {
          resolve(null);
          return;
        }
        const video = document.createElement('video');
        video.preload = 'metadata';
        const url = URL.createObjectURL(file);
        let settled = false;
        const done = (dur) => {
          if (settled) return;
          settled = true;
          URL.revokeObjectURL(url);
          resolve(dur);
        };
        video.onloadedmetadata = () => {
          const dur = video.duration;
          done(Number.isFinite(dur) ? dur : null);
        };
        video.onerror = () => done(null);
        setTimeout(() => done(null), 3000);
        video.src = url;
      });
    }

    async function checkVideoDuration(file, maxSec = 30) {
      const dur = await getVideoDuration(file);
      return dur === null || dur <= maxSec;
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && unreadCount > 0) {
        unreadCount = 0;
        document.title = baseTitle;
      }
    });

    function updatePartnerStatus() {
      const headerAv = document.getElementById('chatHeaderAvatar');
      if (headerAv) {
        if (currentPartner) {
          headerAv.style.display = 'flex';
          setAvatarElement(headerAv, currentPartner);
        } else {
          headerAv.style.display = 'none';
        }
      }
      const sub = document.getElementById('chatSubtitle');
      if (!sub || !currentPartner || !presenceChannel) return;
      const state = presenceChannel.presenceState();
      const lower = currentPartner.toLowerCase();
      const isOnline = Object.values(state).some(entries =>
        entries.some(e => e.nickname && e.nickname.toLowerCase() === lower)
      ) || demoUsers.some(d => d.nickname.toLowerCase() === lower);
      if (isOnline) {
        userLastSeen.set(lower, new Date().toISOString());
        sub.textContent = typeof t === 'function' ? t('status_online') : 'в сети';
        sub.className = 'chat-subtitle online';
      } else {
        const ls = userLastSeen.get(lower);
        sub.textContent = ls ? formatLastSeen(ls) : (typeof t === 'function' ? t('status_offline') : 'не в сети');
        sub.className = 'chat-subtitle';
      }
    }

    const demoUsers = [];
    let registeredUsers = [];
    let lastUsersFetchAt = 0;
    let usersFetchPromise = null;

    async function loadRegisteredUsers(force = false) {
      if (!db || typeof db.from !== 'function') return registeredUsers;
      const now = Date.now();
      if (!force && usersFetchPromise) return usersFetchPromise;
      if (!force && lastUsersFetchAt > 0 && now - lastUsersFetchAt < 15000) return registeredUsers;

      usersFetchPromise = (async () => {
        try {
          let data = null;
          let error = null;
          if (typeof db.rpc === 'function') {
            ({ data, error } = await db.rpc('get_public_users'));
          }
          if (!error && Array.isArray(data)) {
            for (const u of data) {
              if (!u || !u.nickname) continue;
              const lower = u.nickname.toLowerCase();
              if (u.avatar_url) userAvatars.set(lower, u.avatar_url);
              if (u.last_seen) userLastSeen.set(lower, u.last_seen);
            }
            registeredUsers = data.filter(u => u && u.nickname && u.show_in_search !== false);
            lastUsersFetchAt = Date.now();
            renderDialogsList();
            updatePartnerStatus();
            if (typeof renderMyDialogs === 'function') renderMyDialogs();
          }
        } catch (_) { }
        finally {
          usersFetchPromise = null;
        }
        return registeredUsers;
      })();

      return usersFetchPromise;
    }

    function renderDialogsList() {
      const list = document.getElementById('dialogsList');
      if (!list) return;
      const state = presenceChannel ? presenceChannel.presenceState() : {};
      const users = [];
      const seen = new Set();
      const hiddenFromSearch = new Set();

      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (!entry.nickname) continue;
          const lower = entry.nickname.toLowerCase();
          if (entry.showInSearch === false) {
            hiddenFromSearch.add(lower);
            continue;
          }
          if (lower === currentNickname.toLowerCase() || seen.has(lower)) continue;
          if (blockedUsers.some(b => b.toLowerCase() === lower)) continue;
          seen.add(lower);
          users.push({ ...entry, _online: true });
        }
      }

      for (const reg of registeredUsers) {
        if (!reg.nickname || reg.show_in_search === false) continue;
        const lower = reg.nickname.toLowerCase();
        if (lower === currentNickname.toLowerCase() || seen.has(lower) || hiddenFromSearch.has(lower)) continue;
        if (blockedUsers.some(b => b.toLowerCase() === lower)) continue;
        seen.add(lower);
        users.push({ nickname: reg.nickname, city: reg.city || '', lat: reg.lat ?? null, lon: reg.lon ?? null, avatar_url: reg.avatar_url || '', _online: false });
      }

      for (const demo of demoUsers) {
        const lower = demo.nickname.toLowerCase();
        if (lower !== currentNickname.toLowerCase() && !seen.has(lower)) {
          seen.add(lower);
          users.push({ ...demo, _online: true });
        }
      }

      if (currentCoords && typeof currentCoords.lat === 'number' && typeof currentCoords.lon === 'number') {
        for (const u of users) {
          if (typeof u.lat === 'number' && typeof u.lon === 'number') {
            u._distKm = calcDistanceKm(currentCoords.lat, currentCoords.lon, u.lat, u.lon);
          }
        }
      }

      const query = partnerInput.value.trim().toLowerCase();
      let filtered = users.filter(u => {
        if (currentFilter === 'city') {
          if (u._distKm == null && !u.city) return false;
        }
        if (!query) return true;
        const nickMatch = u.nickname.toLowerCase().includes(query);
        const cityMatch = (u.city || '').toLowerCase().includes(query);
        if (currentFilter === 'nick') return nickMatch;
        return nickMatch || cityMatch;
      });

      if (currentFilter === 'city') {
        filtered = filtered.slice().sort((a, b) => (a._distKm ?? 999999) - (b._distKm ?? 999999));
      }

      list.innerHTML = '';
      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'dialogs-empty';
        empty.textContent = currentFilter === 'city'
          ? (typeof t === 'function' ? t('no_city_users') : 'Пользователей с указанным городом пока нет')
          : (users.length === 0
              ? (typeof t === 'function' ? t('no_users_yet') : 'Пользователей пока нет')
              : (typeof t === 'function' ? t('nothing_found') : 'Никого не найдено'));
        list.appendChild(empty);
        return;
      }

      for (const u of filtered) {
        const item = document.createElement('div');
        item.className = 'dialog-item';

        const av = document.createElement('div');
        av.className = 'msg-avatar';
        setAvatarElement(av, u.nickname, u.avatar_url || '');
        item.appendChild(av);

        const info = document.createElement('div');
        info.style.textAlign = 'left';
        const name = document.createElement('div');
        name.style.fontSize = '14px';
        name.style.fontWeight = '500';
        name.textContent = `@${u.nickname}`;
        info.appendChild(name);
        if ((u._distKm != null || u.city) && (currentFilter === 'city' || currentFilter === 'all')) {
          const cityEl = document.createElement('div');
          cityEl.style.fontSize = '12px';
          cityEl.style.color = '#8e8e93';
          const parts = [];
          if (u._distKm != null) parts.push(formatDistance(u._distKm));
          if (u.city) parts.push(u.city);
          cityEl.textContent = `📍 ${parts.join(' · ')}`;
          info.appendChild(cityEl);
        }
        item.appendChild(info);

        const isUserOnline = Boolean(u._online) || Object.values(state).some(entries =>
          entries.some(e => e.nickname && e.nickname.toLowerCase() === u.nickname.toLowerCase())
        );

        const status = inviteStatus.get(u.nickname.toLowerCase());
        if (status === 'pending') {
          const st = document.createElement('span');
          st.style.marginLeft = 'auto';
          st.style.fontSize = '12px';
          st.style.color = '#007aff';
          st.textContent = typeof t === 'function' ? t('status_pending') : '⏳ Отправлен';
          item.appendChild(st);
        } else if (status === 'declined') {
          const st = document.createElement('span');
          st.style.marginLeft = 'auto';
          st.style.fontSize = '12px';
          st.style.color = '#ff3b30';
          st.textContent = typeof t === 'function' ? t('status_declined') : '❌ Отклонён';
          item.appendChild(st);
        } else if (status === 'accepted') {
          const st = document.createElement('span');
          st.style.marginLeft = 'auto';
          st.style.fontSize = '12px';
          st.textContent = '💬';
          item.appendChild(st);
        } else {
          const dot = document.createElement('span');
          dot.className = isUserOnline ? 'dialog-dot' : 'dialog-dot offline';
          item.appendChild(dot);
        }

        item.onclick = () => {
          const isDemo = demoUsers.some(d => d.nickname.toLowerCase() === u.nickname.toLowerCase());
          if (isDemo) {
            inviteStatus.set(u.nickname.toLowerCase(), 'accepted');
            renderDialogsList();
            searchStatus.textContent = '';
            startPrivateChat(u.nickname);
            return;
          }
          if (typeof initiateChatInvite === 'function') {
            initiateChatInvite(u.nickname);
          } else {
            startPrivateChat(u.nickname);
          }
        };
        list.appendChild(item);
      }
    }

    const defaultAppIcon = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#AF52DE"/><text x="50%" y="54%" dominant-baseline="central" text-anchor="middle" fill="#ffffff" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="310" font-weight="700">Ф</text></svg>'
    );

    // Динамический PWA-манифест и выбор иконки приложения
