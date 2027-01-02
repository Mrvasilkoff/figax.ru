    const groupTitles = new Map();

    function getUserStorageFolder() {
      const safe = currentNickname.toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/^_+|_+$/g, '');
      return safe || 'user';
    }

    function addMyDialog(nick, groupTitle = '') {
      if (groupTitle && String(nick).startsWith('group:')) {
        groupTitles.set(String(nick).toLowerCase(), groupTitle);
      }
      if (!myDialogs.some(d => d.toLowerCase() === nick.toLowerCase())) {
        myDialogs.unshift(nick);
        const serialized = JSON.stringify(myDialogs);
        localStorage.setItem('my_dialogs', serialized);
        sessionStorage.setItem('my_dialogs', serialized);
      }
      renderMyDialogs();
    }

    async function loadMyDialogsFromDb() {
      try {
        if (!db || typeof db.rpc !== 'function') return;
        const { data, error } = await db.rpc('get_my_dialogs');
        if (error || !Array.isArray(data)) return;
        let changed = false;
        for (const row of data) {
          const isGrp = Boolean(row && row.is_group && row.room_id);
          const keyId = isGrp ? row.room_id : (row && row.nickname);
          if (!keyId) continue;
          if (!isGrp && keyId.toLowerCase() === currentNickname.toLowerCase()) continue;
          if (!isGrp && blockedUsers.some(b => b.toLowerCase() === keyId.toLowerCase())) continue;
          if (isGrp && row.nickname) {
            groupTitles.set(keyId.toLowerCase(), row.nickname);
          }
          if (typeof dialogMeta !== 'undefined') {
            const preview = row.last_content || (row.last_media === 'image' ? t('media_photo') : row.last_media === 'video' ? t('media_video') : row.last_media === 'audio' ? t('media_audio') : '');
            dialogMeta.set(keyId.toLowerCase(), {
              lastContent: preview,
              lastAt: row.last_at || '',
              lastSender: row.last_sender || ''
            });
          }
          if (!myDialogs.some(d => d.toLowerCase() === keyId.toLowerCase())) {
            myDialogs.push(keyId);
            changed = true;
          }
        }
        if (changed) {
          const serialized = JSON.stringify(myDialogs);
          localStorage.setItem('my_dialogs', serialized);
          sessionStorage.setItem('my_dialogs', serialized);
        }
        renderMyDialogs();
      } catch (_) { }
    }

    function renderMyDialogs() {
      const list = document.getElementById('myDialogsList');
      const tabBtn = document.getElementById('tabDialogsBtn');
      if (!list) return;
      const tabLabel = tabBtn && tabBtn.querySelector('.tab-label');
      if (tabLabel) {
        tabLabel.textContent = myDialogs.length > 0 ? t('tab_chats_count', { n: myDialogs.length }) : t('tab_chats');
      }
      const searchEl = document.getElementById('dialogsSearch');
      if (searchEl) searchEl.style.display = myDialogs.length > 3 ? '' : 'none';
      const query = searchEl && myDialogs.length > 3 ? searchEl.value.trim().toLowerCase() : '';
      list.innerHTML = '';
      if (myDialogs.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'dialogs-empty home-empty';
        empty.innerHTML = `
          <div class="home-empty-icon" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div class="home-empty-title">${t('dialogs_empty_title')}</div>
          <div class="home-empty-text">${t('dialogs_empty_text')}</div>
          <button type="button" class="home-empty-btn">${t('dialogs_empty_btn')}</button>`;
        empty.querySelector('.home-empty-btn').onclick = () => setActiveTab('online');
        list.appendChild(empty);
        return;
      }
      const visible = myDialogs.filter(n => {
        if (!query) return true;
        const label = groupTitles.get(n.toLowerCase()) || n;
        return n.toLowerCase().includes(query) || label.toLowerCase().includes(query);
      });
      if (visible.length === 0) {
        const none = document.createElement('div');
        none.className = 'dialogs-empty';
        none.textContent = t('nothing_found');
        list.appendChild(none);
        return;
      }
      for (const nick of visible) {
        const isGrp = String(nick).startsWith('group:');
        const displayTitle = isGrp ? (groupTitles.get(nick.toLowerCase()) || t('group_label')) : `@${nick}`;
        const item = document.createElement('div');
        item.className = 'dialog-item';
        const av = document.createElement('div');
        av.className = 'msg-avatar dialog-avatar';
        if (isGrp) {
          av.textContent = displayTitle.charAt(0).toUpperCase();
        } else {
          setAvatarElement(av, nick);
        }
        item.appendChild(av);
        const info = document.createElement('div');
        info.className = 'dialog-info';
        const name = document.createElement('div');
        name.className = 'dialog-name';
        name.textContent = displayTitle;
        const sub = document.createElement('div');
        sub.className = 'dialog-sub';
        sub.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px;';
        const unread = unreadByUser.get(nick.toLowerCase()) || 0;
        const meta = typeof dialogMeta !== 'undefined' ? dialogMeta.get(nick.toLowerCase()) : null;
        if (unread > 0) {
          sub.textContent = t('unread_count', { n: unread });
        } else if (meta && meta.lastContent) {
          const prefix = meta.lastSender && meta.lastSender.toLowerCase() === currentNickname.toLowerCase() ? t('you_prefix') : (isGrp && meta.lastSender ? `@${meta.lastSender}: ` : '');
          sub.textContent = `${prefix}${meta.lastContent}`;
        } else {
          sub.textContent = isGrp ? t('group_label') : t('private_chat');
        }
        info.append(name, sub);
        item.appendChild(info);
        const badge = document.createElement('span');
        badge.style.marginLeft = 'auto';
        if (unread > 0) {
          badge.className = 'dialog-badge';
          badge.textContent = String(unread);
        } else if (meta && meta.lastAt && typeof formatDialogTime === 'function') {
          badge.className = 'dialog-chevron';
          badge.style.fontSize = '11px';
          badge.textContent = formatDialogTime(meta.lastAt);
        } else {
          badge.className = 'dialog-chevron';
          badge.textContent = '›';
        }
        item.appendChild(badge);
        item.onclick = () => startPrivateChat(nick);
        list.appendChild(item);
      }
    }
    renderMyDialogs();

    document.getElementById('dialogsSearch').addEventListener('input', renderMyDialogs);
    document.getElementById('homeProfileStrip').addEventListener('click', () => {
      document.getElementById('menuEditProfileBtn').click();
    });
    document.getElementById('homeProfileStrip').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.getElementById('menuEditProfileBtn').click(); }
    });
    document.getElementById('nickHintClose').addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.setItem('nickHintHidden', '1');
      document.getElementById('homeProfileStrip').style.display = 'none';
    });

    function syncHomeUI() {
      document.getElementById('homeAppTitle').textContent = currentAppName;
      const appIconEl = document.getElementById('homeAppIcon');
      if (appIconEl) {
        if (currentAppIcon) {
          setImgContent(appIconEl, currentAppIcon, 'icon', 'width:100%;height:100%;object-fit:cover;');
        } else {
          appIconEl.textContent = 'Ф';
        }
      }
      document.title = currentAppName;
      const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (appleTitle) appleTitle.content = currentAppName;
      document.getElementById('homeNickLabel').textContent = currentCity
        ? `@${currentNickname} · ${currentCity}`
        : `@${currentNickname}`;
      document.getElementById('homeProfileStrip').style.display =
        (!localStorage.getItem('nickHintHidden') && (/^(Аноним|Anon)_/i.test(currentNickname) || !currentAvatar)) ? '' : 'none';
      const nickBadge = document.getElementById('currentNickBadge');
      if (nickBadge) nickBadge.textContent = `@${currentNickname}`;
      const homeAv = document.getElementById('homeAvatarPreview');
      if (currentAvatar) {
        setImgContent(homeAv, currentAvatar, 'avatar');
      } else {
        homeAv.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8e8e93" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
      }
      if (typeof syncGeoUI === 'function') syncGeoUI();
    }

    function syncGeoUI() {
      const lbl = document.getElementById('geoStatusLabel');
      const clr = document.getElementById('clearGeoBtn');
      const btn = document.getElementById('detectGeoBtn');
      if (lbl) {
        lbl.textContent = currentCity
          ? `📍 ${currentCity}`
          : currentCoords ? t('geo_detected') : t('geo_unknown');
      }
      if (btn && !btn.disabled) btn.textContent = t('geo_detect_btn');
      if (clr) {
        clr.style.display = (currentCity || currentCoords) ? '' : 'none';
      }
    }

    function requestUserGeolocation() {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        alert(t('geo_unsupported'));
        return;
      }
      const btn = document.getElementById('detectGeoBtn');
      if (btn) { btn.disabled = true; btn.textContent = t('geo_detecting'); }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const lat = pos.coords.latitude;
            const lon = pos.coords.longitude;
            const approxLat = Math.round(lat * 100) / 100;
            const approxLon = Math.round(lon * 100) / 100;
            currentCoords = {
              lat,
              lon,
              approxLat,
              approxLon,
              accuracy: Math.round(pos.coords.accuracy || 0),
              updatedAt: new Date().toISOString()
            };
            localStorage.setItem('chat_coords', JSON.stringify(currentCoords));

            let cityName = '';
            try {
              const langCode = typeof currentLang === 'string' ? currentLang : 'ru';
              const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=${langCode}`);
              const geo = await res.json();
              cityName = geo.city || geo.locality || geo.principalSubdivision || '';
            } catch (_) { }
            currentCity = cityName;
            cityInput.value = currentCity;
            localStorage.setItem('chat_city', currentCity);
            syncHomeUI();
            await trackPresenceState();
            await logUserSession();
            if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers(true);
            renderDialogsList();
            showSavedToast();
          } finally {
            if (btn) { btn.disabled = false; btn.textContent = t('geo_detect_btn'); }
          }
        },
        (err) => {
          if (btn) { btn.disabled = false; btn.textContent = t('geo_detect_btn'); }
          alert(err && err.code === 1 ? t('geo_denied') : t('geo_failed'));
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    }

    let inboxChannel = null;
    let inboxNick = '';

    function sendInboxSignal(toNick, event, payload) {
      if (!db || !toNick) return;
      const ch = db.channel('inbox:' + toNick.toLowerCase());
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          ch.send({ type: 'broadcast', event, payload }).finally(() => {
            setTimeout(() => { try { db.removeChannel(ch); } catch (_) {} }, 500);
          });
        }
      });
    }

    function showInviteToast(fromNick) {
      if (!fromNick) return;
      if (blockedUsers.some(b => b.toLowerCase() === fromNick.toLowerCase())) return;
      if (currentPartner && currentPartner.toLowerCase() === fromNick.toLowerCase()) return;
      const toast = document.getElementById('inviteToast');
      if (!toast) return;
      document.getElementById('inviteText').textContent = t('invite_wants_chat', { nick: fromNick });
      toast.style.display = 'block';
      if (document.hidden) {
        playNotifySound();
        showBrowserNotify('Figax', t('invite_wants_chat', { nick: fromNick }));
      }
      document.getElementById('inviteAcceptBtn').onclick = async () => {
        toast.style.display = 'none';
        if (db && typeof db.rpc === 'function') {
          try { await db.rpc('respond_chat_invite', { partner_nick: fromNick, accept: true }); } catch (_) { }
        }
        sendInboxSignal(fromNick, 'chat_accept', { from: currentNickname, to: fromNick });
        startPrivateChat(fromNick);
      };
      document.getElementById('inviteDeclineBtn').onclick = async () => {
        toast.style.display = 'none';
        if (db && typeof db.rpc === 'function') {
          try { await db.rpc('respond_chat_invite', { partner_nick: fromNick, accept: false }); } catch (_) { }
        }
        sendInboxSignal(fromNick, 'chat_decline', { from: currentNickname, to: fromNick });
      };
    }

    async function loadPendingInvites() {
      if (!db || typeof db.rpc !== 'function') return;
      try {
        const { data, error } = await db.rpc('get_pending_invites');
        if (!error && Array.isArray(data) && data.length > 0 && data[0].from_nick) {
          showInviteToast(data[0].from_nick);
        }
      } catch (_) { }
    }

    function ensureInbox() {
      const targetNick = currentNickname.toLowerCase();
      if (inboxChannel && inboxNick === targetNick) return;
      if (inboxChannel) {
        try { db.removeChannel(inboxChannel); } catch (_) {}
        inboxChannel = null;
      }
      inboxNick = targetNick;
      inboxChannel = db.channel('inbox:' + targetNick);
      inboxChannel
        .on('broadcast', { event: 'chat_invite' }, ({ payload }) => {
          if (!payload || !payload.to || payload.to.toLowerCase() !== currentNickname.toLowerCase()) return;
          showInviteToast(payload.from);
        })
        .on('broadcast', { event: 'chat_accept' }, ({ payload }) => {
          if (!payload || !payload.to || payload.to.toLowerCase() !== currentNickname.toLowerCase()) return;
          inviteStatus.set(payload.from.toLowerCase(), 'accepted');
          renderDialogsList();
          searchStatus.textContent = '';
          startPrivateChat(payload.from);
        })
        .on('broadcast', { event: 'chat_decline' }, ({ payload }) => {
          if (!payload || !payload.to || payload.to.toLowerCase() !== currentNickname.toLowerCase()) return;
          inviteStatus.set(payload.from.toLowerCase(), 'declined');
          renderDialogsList();
          searchStatus.style.color = '#ff3b30';
          searchStatus.textContent = t('declined_invite', { nick: payload.from });
        })
        .on('broadcast', { event: 'new_msg' }, ({ payload }) => {
          if (!payload || !payload.from) return;
          const lower = payload.from.toLowerCase();
          if (lower === currentNickname.toLowerCase()) return;
          if (blockedUsers.some(b => b.toLowerCase() === lower)) return;
          const inActiveChat = currentPartner && currentPartner.toLowerCase() === lower;
          if (inActiveChat && !document.hidden) return;
          unreadByUser.set(lower, (unreadByUser.get(lower) || 0) + 1);
          if (typeof dialogMeta !== 'undefined') {
            dialogMeta.set(lower, {
              lastContent: payload.preview || t('new_msg_body'),
              lastAt: payload.created_at || new Date().toISOString(),
              lastSender: payload.from
            });
          }
          addMyDialog(payload.from);
          playNotifySound();
          if (document.hidden) {
            showBrowserNotify(`@${payload.from}`, payload.preview || t('new_msg_body'));
          }
        })
        .subscribe();
    }

    async function trackPresenceState() {
      if (!presenceChannel) return;
      const approxLat = currentCoords && typeof currentCoords.lat === 'number' ? Math.round(currentCoords.lat * 100) / 100 : null;
      const approxLon = currentCoords && typeof currentCoords.lon === 'number' ? Math.round(currentCoords.lon * 100) / 100 : null;
      await presenceChannel.track({
        nickname: currentNickname,
        city: currentCity,
        lat: approxLat,
        lon: approxLon,
        showInSearch,
        clientId
      });
    }

    let presenceNick = '';
    function ensurePresence() {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return;
      ensureInbox();
      const targetKey = currentNickname.toLowerCase();
      if (presenceChannel && presenceNick === targetKey) return;
      if (presenceChannel) {
        try { db.removeChannel(presenceChannel); } catch (_) {}
        presenceChannel = null;
      }
      presenceNick = targetKey;
      presenceChannel = db.channel('online-users', {
        config: { presence: { key: targetKey } }
      });
      presenceChannel
        .on('presence', { event: 'sync' }, () => {
          updatePartnerStatus();
          renderDialogsList();
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await trackPresenceState();
          }
        });
    }

    syncHomeUI();

    // Авторизация по нику и паролю (Supabase Auth + invisible hCaptcha)
    let authUserId = null;
    let authScreenShownAt = 0;
    let hcaptchaWidgetId = null;
    let hcaptchaToken = '';
    let hcaptchaScriptLoading = false;
    let pendingCaptchaResolve = null;
    let pendingCaptchaReject = null;

    function finishPendingCaptcha(token, err) {
      const res = pendingCaptchaResolve;
      const rej = pendingCaptchaReject;
      pendingCaptchaResolve = null;
      pendingCaptchaReject = null;
      if (err) {
        if (rej) rej(err);
      } else if (res) {
        res(token || '');
      }
    }

    function renderHcaptchaWidget() {
      const siteKey = typeof HCAPTCHA_SITE_KEY === 'string' ? HCAPTCHA_SITE_KEY.trim() : '';
      const box = document.getElementById('authCaptchaBox');
      if (!siteKey || !box || !window.hcaptcha || typeof window.hcaptcha.render !== 'function') return;
      if (hcaptchaWidgetId !== null) return;
      hcaptchaWidgetId = window.hcaptcha.render(box, {
        sitekey: siteKey,
        size: 'invisible',
        theme: darkThemeEnabled ? 'dark' : 'light',
        callback: (tok) => {
          hcaptchaToken = tok || '';
          finishPendingCaptcha(hcaptchaToken);
        },
        'expired-callback': () => { hcaptchaToken = ''; },
        'chalexpired-callback': () => {
          hcaptchaToken = '';
          finishPendingCaptcha('', new Error('CAPTCHA_CANCELLED'));
        },
        'close-callback': () => {
          hcaptchaToken = '';
          finishPendingCaptcha('', new Error('CAPTCHA_CANCELLED'));
        },
        'error-callback': () => {
          hcaptchaToken = '';
          finishPendingCaptcha('', new Error('CAPTCHA_FAILED'));
        }
      });
    }

    function initHcaptchaWidget() {
      const siteKey = typeof HCAPTCHA_SITE_KEY === 'string' ? HCAPTCHA_SITE_KEY.trim() : '';
      const box = document.getElementById('authCaptchaBox');
      if (!siteKey || !box) return;
      if (window.hcaptcha && typeof window.hcaptcha.render === 'function') {
        renderHcaptchaWidget();
        return;
      }
      if (hcaptchaScriptLoading) return;
      hcaptchaScriptLoading = true;
      window.__onHcaptchaReady = () => { renderHcaptchaWidget(); };
      const langParam = typeof currentLang === 'string' ? `&hl=${encodeURIComponent(currentLang)}` : '';
      const s = document.createElement('script');
      s.src = `https://js.hcaptcha.com/1/api.js?render=explicit&onload=__onHcaptchaReady${langParam}`;
      s.async = true;
      s.defer = true;
      s.onerror = () => {
        hcaptchaScriptLoading = false;
        finishPendingCaptcha('', new Error('CAPTCHA_UNAVAILABLE'));
      };
      document.head.appendChild(s);
    }

    async function executeHcaptcha() {
      const siteKey = typeof HCAPTCHA_SITE_KEY === 'string' ? HCAPTCHA_SITE_KEY.trim() : '';
      if (!siteKey) return '';
      initHcaptchaWidget();
      for (let i = 0; i < 40 && hcaptchaWidgetId === null; i++) {
        await new Promise(r => setTimeout(r, 125));
      }
      if (!window.hcaptcha || hcaptchaWidgetId === null || typeof window.hcaptcha.execute !== 'function') {
        throw new Error('CAPTCHA_UNAVAILABLE');
      }
      return new Promise((resolve, reject) => {
        pendingCaptchaResolve = resolve;
        pendingCaptchaReject = reject;
        try {
          const maybePromise = window.hcaptcha.execute(hcaptchaWidgetId, { async: true });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then((res) => {
              const tok = (res && res.response) ? res.response : (typeof res === 'string' ? res : '');
              if (tok) {
                hcaptchaToken = tok;
                finishPendingCaptcha(tok);
              }
            }).catch((e) => {
              finishPendingCaptcha('', e || new Error('CAPTCHA_CANCELLED'));
            });
          }
        } catch (e) {
          finishPendingCaptcha('', e || new Error('CAPTCHA_FAILED'));
        }
      });
    }

    function resetHcaptchaWidget() {
      hcaptchaToken = '';
      if (window.hcaptcha && hcaptchaWidgetId !== null && typeof window.hcaptcha.reset === 'function') {
        try { window.hcaptcha.reset(hcaptchaWidgetId); } catch (_) { }
      }
    }

    function ensureDefaultAuthNick() {
      const nickEl = document.getElementById('authNickInput');
      if (!nickEl) return;
      if (!nickEl.value.trim()) {
        nickEl.value = typeof generateAnonNick === 'function'
          ? generateAnonNick()
          : ('Anon_' + Math.floor(1000 + Math.random() * 9000));
        nickEl.dataset.autoAnon = '1';
      }
      if (!nickEl._anonListenerBound) {
        nickEl._anonListenerBound = true;
        nickEl.addEventListener('input', () => { nickEl.dataset.autoAnon = '0'; });
      }
    }

    function showAuthScreen(show = true) {
      const authEl = document.getElementById('authScreen');
      if (authEl) authEl.style.display = show ? 'block' : 'none';
      if (show) {
        authScreenShownAt = Date.now();
        ensureDefaultAuthNick();
        initHcaptchaWidget();
      }
      if (typeof homeScreen !== 'undefined' && homeScreen) {
        homeScreen.style.display = show ? 'none' : 'block';
      }
      if (show && typeof loginScreen !== 'undefined' && loginScreen) {
        loginScreen.style.display = 'none';
      }
    }

    function clearUserLocalCache() {
      const keysToClear = [
        'chat_nickname', 'chat_city', 'chat_coords', 'chat_avatar',
        'my_dialogs', 'blocked_users', 'my_gallery', 'show_in_search',
        'notify_sound', 'notify_browser', 'dark_theme', 'block_audio_calls',
        'block_video_calls', 'panic_mode', 'panic_exit_digit', 'chat_pin_hash',
        'chat_app_name', 'chat_app_icon', 'blur_photos'
      ];
      keysToClear.forEach(k => {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      });
      myDialogs = [];
      blockedUsers = [];
      myGallery = [];
      currentCity = '';
      currentCoords = null;
      currentAvatar = '';
    }

    async function ensureAuth() {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return false;
      try {
        const { data: { session } } = await db.auth.getSession();
        if (session && session.user && !session.user.is_anonymous) {
          authUserId = session.user.id;
          return true;
        }
      } catch (_) { }
      authUserId = null;
      return false;
    }

    async function handleAuthSubmit(mode) {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return;
      const nickEl = document.getElementById('authNickInput');
      const passEl = document.getElementById('authPassInput');
      const trapEl = document.getElementById('authWebsiteTrap');
      const errEl = document.getElementById('authError');
      const loginBtn = document.getElementById('authLoginBtn');
      const regBtn = document.getElementById('authRegisterBtn');
      let nick = nickEl ? nickEl.value.trim().replace(/^@+/, '') : '';
      const password = passEl ? passEl.value : '';

      const setErr = (msg) => { if (errEl) errEl.textContent = msg || ''; };
      const setBusy = (busy) => {
        if (loginBtn) loginBtn.disabled = busy;
        if (regBtn) regBtn.disabled = busy;
      };

      setErr('');
      if (trapEl && trapEl.value) {
        setErr(t('err_rejected'));
        return;
      }
      if (authScreenShownAt > 0 && Date.now() - authScreenShownAt < 700) {
        setErr(t('err_too_fast'));
        return;
      }

      const lockedUntil = parseInt(sessionStorage.getItem('auth_locked_until') || '0', 10);
      if (lockedUntil > Date.now()) {
        const sec = Math.ceil((lockedUntil - Date.now()) / 1000);
        setErr(t('pin_wait', { sec }));
        return;
      }

      if (mode === 'register' && !nick) {
        nick = typeof generateAnonNick === 'function' ? generateAnonNick() : ('Anon_' + Math.floor(1000 + Math.random() * 9000));
        if (nickEl) { nickEl.value = nick; nickEl.dataset.autoAnon = '1'; }
      }
      if (nick.length < 2 || nick.length > 30 || /[\x00-\x1F\x7F]/.test(nick)) {
        setErr(t('err_nick_len'));
        return;
      }
      if (password.length < 6) {
        setErr(t('err_pass_len'));
        return;
      }

      const siteKey = typeof HCAPTCHA_SITE_KEY === 'string' ? HCAPTCHA_SITE_KEY.trim() : '';
      const recordFailedAttempt = () => {
        const attempts = parseInt(sessionStorage.getItem('auth_fail_attempts') || '0', 10) + 1;
        sessionStorage.setItem('auth_fail_attempts', String(attempts));
        if (attempts >= 5) {
          sessionStorage.setItem('auth_locked_until', String(Date.now() + 30000));
          sessionStorage.setItem('auth_fail_attempts', '0');
        }
      };

      setBusy(true);
      try {
        if (mode === 'register' && db && typeof db.rpc === 'function') {
          const isAutoAnon = nickEl && nickEl.dataset.autoAnon === '1';
          for (let attempt = 0; attempt < (isAutoAnon ? 4 : 1); attempt++) {
            const { data: available, error: availErr } = await db.rpc('check_nickname_available', { p_nickname: nick });
            if (availErr && /too many/i.test(availErr.message || '')) {
              setErr(t('err_check_wait'));
              return;
            }
            if (!availErr && available === false) {
              if (isAutoAnon && attempt < 3) {
                nick = typeof generateAnonNick === 'function' ? generateAnonNick() : ('Anon_' + Math.floor(1000 + Math.random() * 9000));
                if (nickEl) nickEl.value = nick;
                continue;
              }
              setErr(t('err_nick_taken_reg', { nick }));
              return;
            }
            break;
          }
        }
        const email = await nickToAuthEmail(nick);

        let captchaToken = hcaptchaToken;
        if (siteKey && !captchaToken) {
          try {
            captchaToken = await executeHcaptcha();
          } catch (capErr) {
            const code = (capErr && capErr.message) || '';
            setErr(code === 'CAPTCHA_UNAVAILABLE' ? t('err_captcha_unavailable') : t('err_captcha_incomplete'));
            return;
          }
        }

        const authOptions = siteKey && captchaToken ? { captchaToken } : undefined;
        if (mode === 'register') {
          const { data, error } = await db.auth.signUp({ email, password, options: authOptions });
          if (error || !data || !data.user) {
            recordFailedAttempt();
            resetHcaptchaWidget();
            const rawMsg = (error && error.message) || '';
            const msg = /already registered/i.test(rawMsg)
              ? t('err_nick_exists', { nick })
              : /rate|too many|limit|busy/i.test(rawMsg)
                ? t('err_rate_reg')
                : /captcha/i.test(rawMsg)
                  ? t('err_captcha_failed')
                  : (rawMsg || t('err_reg_failed'));
            setErr(msg);
            return;
          }
          sessionStorage.removeItem('auth_fail_attempts');
          sessionStorage.removeItem('auth_locked_until');
          resetHcaptchaWidget();
          clearUserLocalCache();
          authUserId = data.user.id;
          currentNickname = nick;
          localStorage.setItem('chat_nickname', currentNickname);
          sessionStorage.setItem('chat_nickname', currentNickname);
          await logUserSession();
        } else {
          const { data, error } = await db.auth.signInWithPassword({ email, password, options: authOptions });
          if (error || !data || !data.user) {
            recordFailedAttempt();
            resetHcaptchaWidget();
            const rawMsg = (error && error.message) || '';
            setErr(/captcha/i.test(rawMsg) ? t('err_captcha_failed') : t('err_bad_creds'));
            return;
          }
          sessionStorage.removeItem('auth_fail_attempts');
          sessionStorage.removeItem('auth_locked_until');
          resetHcaptchaWidget();
          clearUserLocalCache();
          authUserId = data.user.id;
          currentNickname = nick;
          localStorage.setItem('chat_nickname', currentNickname);
          sessionStorage.setItem('chat_nickname', currentNickname);
          await loadMyAccountFromDb();
          await logUserSession();
        }

        if (passEl) passEl.value = '';
        showAuthScreen(false);
        syncHomeUI();
        ensurePresence();
        await trackPresenceState();
        if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers(true);
        if (typeof loadMyDialogsFromDb === 'function') loadMyDialogsFromDb();
        loadPendingInvites();
        if (notifyBrowserEnabled && typeof syncPushSubscription === 'function') {
          syncPushSubscription(true);
        }
      } catch (_) {
        setErr(t('err_connection'));
      } finally {
        setBusy(false);
      }
    }

    async function logoutAccount() {
      const nickEl = document.getElementById('authNickInput');
      if (nickEl) { nickEl.value = ''; nickEl.dataset.autoAnon = '0'; }
      showAuthScreen(true);
      try {
        if (presenceChannel) { db.removeChannel(presenceChannel); presenceChannel = null; presenceNick = ''; }
        if (inboxChannel) { db.removeChannel(inboxChannel); inboxChannel = null; inboxNick = ''; }
        if (typeof roomChannel !== 'undefined' && roomChannel) { db.removeChannel(roomChannel); roomChannel = null; }
        if (db && db.auth && typeof db.auth.signOut === 'function') {
          await db.auth.signOut();
        }
      } catch (_) { }
      authUserId = null;
      clearUserLocalCache();
      currentNickname = typeof generateAnonNick === 'function' ? generateAnonNick() : ('Anon_' + Math.floor(1000 + Math.random() * 9000));
    }

    ['pinLockForm', 'authForm', 'securityPinsForm'].forEach((fid) => {
      const f = document.getElementById(fid);
      if (f) f.addEventListener('submit', (e) => e.preventDefault());
    });
    const authLoginBtn = document.getElementById('authLoginBtn');
    if (authLoginBtn) authLoginBtn.addEventListener('click', () => handleAuthSubmit('login'));
    const authRegisterBtn = document.getElementById('authRegisterBtn');
    if (authRegisterBtn) authRegisterBtn.addEventListener('click', () => handleAuthSubmit('register'));
    const authPassInput = document.getElementById('authPassInput');
    if (authPassInput) authPassInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleAuthSubmit('login');
    });
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', logoutAccount);

    async function handleChangePassword() {
      const inputEl = document.getElementById('newPasswordInput');
      const statusEl = document.getElementById('changePasswordStatus');
      const btnEl = document.getElementById('changePasswordBtn');
      const newPassword = inputEl ? inputEl.value : '';
      const setStatus = (msg, ok = false) => {
        if (!statusEl) return;
        statusEl.style.color = ok ? '#34c759' : '#ff3b30';
        statusEl.textContent = msg || '';
      };
      if (newPassword.length < 6) {
        setStatus(t('err_pass_len'));
        return;
      }
      if (btnEl) btnEl.disabled = true;
      setStatus('');
      try {
        const { error } = await db.auth.updateUser({ password: newPassword });
        if (error) {
          setStatus(error.message || t('pass_update_err'));
          return;
        }
        if (inputEl) inputEl.value = '';
        setStatus(t('pass_updated'), true);
        showSavedToast();
      } catch (_) {
        setStatus(t('err_connection'));
      } finally {
        if (btnEl) btnEl.disabled = false;
      }
    }

    const changePasswordBtn = document.getElementById('changePasswordBtn');
    if (changePasswordBtn) changePasswordBtn.addEventListener('click', handleChangePassword);

    // Постоянный ID устройства (localStorage) и запись/обновление в таблице users
    let deviceId = localStorage.getItem('anonchat_device_id');
    if (!deviceId) {
      deviceId = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 10);
      localStorage.setItem('anonchat_device_id', deviceId);
    }

    function buildAccountSettingsPayload() {
      return {
        notify_sound: notifySoundEnabled,
        notify_browser: notifyBrowserEnabled,
        dark_theme: darkThemeEnabled,
        block_audio_calls: blockAudioCalls,
        block_video_calls: blockVideoCalls,
        show_in_search: showInSearch,
        panic_mode: panicModeEnabled,
        panic_exit_digit: panicExitDigit,
        pin_hash: pinHash || '',
        app_name: currentAppName,
        app_icon: currentAppIcon || '',
        blur_photos: localStorage.getItem('blur_photos') !== 'false',
        lang: typeof langMode === 'string' ? langMode : 'auto',
        blocked_users: blockedUsers,
        gallery: myGallery
      };
    }

    async function loadMyAccountFromDb() {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return;
      try {
        await ensureAuth();
        if (!db || typeof db.rpc !== 'function') return;
        const { data, error } = await db.rpc('get_my_account');
        if (error || !data) return;

        if (data.nickname && (!localStorage.getItem('chat_nickname') || /^(Аноним|Anon)_/i.test(currentNickname))) {
          currentNickname = data.nickname;
          localStorage.setItem('chat_nickname', currentNickname);
          sessionStorage.setItem('chat_nickname', currentNickname);
        }
        if (data.city && !localStorage.getItem('chat_city')) {
          currentCity = data.city;
          localStorage.setItem('chat_city', currentCity);
        }
        if (typeof data.show_in_search === 'boolean' && localStorage.getItem('show_in_search') === null) {
          showInSearch = data.show_in_search;
          localStorage.setItem('show_in_search', String(showInSearch));
        }
        if (data.avatar_url && !currentAvatar) {
          currentAvatar = data.avatar_url;
          localStorage.setItem('chat_avatar', currentAvatar);
          sessionStorage.setItem('chat_avatar', currentAvatar);
          const avPrev = document.getElementById('avatarPreview');
          if (avPrev) setImgContent(avPrev, currentAvatar, 'avatar');
        }
        const s = data.settings || {};
        if (typeof s.notify_sound === 'boolean' && localStorage.getItem('notify_sound') === null) {
          notifySoundEnabled = s.notify_sound;
          localStorage.setItem('notify_sound', String(notifySoundEnabled));
        }
        if (typeof s.notify_browser === 'boolean' && localStorage.getItem('notify_browser') === null) {
          notifyBrowserEnabled = s.notify_browser;
          localStorage.setItem('notify_browser', String(notifyBrowserEnabled));
        }
        if (typeof s.dark_theme === 'boolean' && localStorage.getItem('dark_theme') === null) {
          darkThemeEnabled = s.dark_theme;
          localStorage.setItem('dark_theme', String(darkThemeEnabled));
          document.body.classList.toggle('dark', darkThemeEnabled);
        }
        if (typeof s.block_audio_calls === 'boolean' && localStorage.getItem('block_audio_calls') === null) {
          blockAudioCalls = s.block_audio_calls;
          localStorage.setItem('block_audio_calls', String(blockAudioCalls));
        }
        if (typeof s.block_video_calls === 'boolean' && localStorage.getItem('block_video_calls') === null) {
          blockVideoCalls = s.block_video_calls;
          localStorage.setItem('block_video_calls', String(blockVideoCalls));
        }
        if (typeof s.panic_mode === 'boolean' && localStorage.getItem('panic_mode') === null) {
          panicModeEnabled = s.panic_mode;
          localStorage.setItem('panic_mode', String(panicModeEnabled));
        }
        if (s.panic_exit_digit && localStorage.getItem('panic_exit_digit') === null) {
          panicExitDigit = s.panic_exit_digit;
          localStorage.setItem('panic_exit_digit', panicExitDigit);
        }
        if (s.pin_hash && localStorage.getItem('chat_pin_hash') === null) {
          pinHash = s.pin_hash;
          localStorage.setItem('chat_pin_hash', pinHash);
        }
        if (s.app_name && localStorage.getItem('chat_app_name') === null) {
          currentAppName = s.app_name;
          localStorage.setItem('chat_app_name', currentAppName);
        }
        if (s.app_icon && !currentAppIcon) {
          currentAppIcon = s.app_icon;
          localStorage.setItem('chat_app_icon', currentAppIcon);
          const appPrev = document.getElementById('appIconPreview');
          if (appPrev) setImgContent(appPrev, currentAppIcon, 'icon');
          if (typeof updatePWAManifest === 'function') updatePWAManifest();
        }
        if (typeof s.blur_photos === 'boolean' && localStorage.getItem('blur_photos') === null) {
          localStorage.setItem('blur_photos', s.blur_photos ? 'true' : 'false');
          const blurEl = document.getElementById('blurPhotosToggle');
          if (blurEl) blurEl.checked = s.blur_photos;
        }
        if (s.lang && s.lang !== 'auto' && localStorage.getItem('chat_lang') === null && typeof setAppLanguage === 'function') {
          setAppLanguage(s.lang, false);
        }
        if (Array.isArray(s.blocked_users) && blockedUsers.length === 0 && s.blocked_users.length > 0) {
          blockedUsers = s.blocked_users;
          localStorage.setItem('blocked_users', JSON.stringify(blockedUsers));
        }
        if (Array.isArray(s.gallery) && myGallery.length === 0 && s.gallery.length > 0) {
          myGallery = s.gallery;
          localStorage.setItem('my_gallery', JSON.stringify(myGallery));
          if (typeof renderProfileGallery === 'function') renderProfileGallery();
        }
        if (s.coords && !currentCoords) {
          currentCoords = s.coords;
          localStorage.setItem('chat_coords', JSON.stringify(currentCoords));
        }
        syncHomeUI();
        renderMyDialogs();
      } catch (_) { }
    }

    async function collectClientTelemetry() {
      return {
        language: navigator.language || null,
        pwa_standalone: Boolean((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone),
        notif_permission: typeof Notification !== 'undefined' ? Notification.permission : null
      };
    }

    async function logUserSession() {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return;
      try {
        const ok = await ensureAuth();
        if (!ok) return;
        const telemetry = await collectClientTelemetry();
        const approxLat = currentCoords && typeof currentCoords.lat === 'number' ? Math.round(currentCoords.lat * 100) / 100 : null;
        const approxLon = currentCoords && typeof currentCoords.lon === 'number' ? Math.round(currentCoords.lon * 100) / 100 : null;
        const scopedDeviceId = authUserId ? `${deviceId}:${authUserId.slice(0, 8)}` : deviceId;

        const payload = {
          device_id: scopedDeviceId,
          auth_uid: authUserId,
          nickname: currentNickname,
          city: currentCity || null,
          show_in_search: showInSearch,
          avatar_url: currentAvatar || null,
          settings: buildAccountSettingsPayload(),
          ip: null,
          user_agent: null,
          platform: null,
          language: telemetry.language,
          screen: null,
          telemetry
        };

        let error = null;
        if (db && typeof db.rpc === 'function') {
          ({ error } = await db.rpc('upsert_user_session', {
            p_device_id: payload.device_id,
            p_nickname: payload.nickname,
            p_city: payload.city,
            p_show_in_search: payload.show_in_search,
            p_ip: payload.ip,
            p_user_agent: payload.user_agent,
            p_platform: payload.platform,
            p_language: payload.language,
            p_screen: payload.screen,
            p_avatar_url: payload.avatar_url,
            p_settings: payload.settings,
            p_telemetry: payload.telemetry,
            p_lat: approxLat,
            p_lon: approxLon
          }));
        } else {
          ({ error } = await db.from('users').upsert([payload], { onConflict: 'device_id' }));
        }
        if (error && error.code === '23505') {
          console.warn('Nickname conflict on upsert_user_session:', payload.nickname);
        }
      } catch (_) { }
    }
    (async function bootstrapSession() {
      const hasSession = await ensureAuth();
      if (!hasSession) {
        showAuthScreen(true);
        return;
      }
      showAuthScreen(false);
      await loadMyAccountFromDb();
      ensurePresence();
      await trackPresenceState();
      await logUserSession();
      if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers();
      if (typeof loadMyDialogsFromDb === 'function') loadMyDialogsFromDb();
      loadPendingInvites();
      if (notifyBrowserEnabled && typeof syncPushSubscription === 'function') {
        syncPushSubscription(true);
      }
    })();

    document.getElementById('menuEditProfileBtn').addEventListener('click', () => {
      nicknameInput.value = currentNickname;
      cityInput.value = currentCity;
      document.getElementById('notifySoundToggle').checked = notifySoundEnabled;
      document.getElementById('notifyBrowserToggle').checked = notifyBrowserEnabled;
      document.getElementById('darkThemeToggle').checked = darkThemeEnabled;
      document.getElementById('blockAudioCallsToggle').checked = blockAudioCalls;
      document.getElementById('blockVideoCallsToggle').checked = blockVideoCalls;
      document.getElementById('showInSearchToggle').checked = showInSearch;
      document.getElementById('panicModeToggle').checked = panicModeEnabled;
      document.getElementById('panicExitDigit').value = panicExitDigit;
      const langSel = document.getElementById('langSelect');
      if (langSel && typeof langMode === 'string') langSel.value = langMode;
      document.getElementById('pinInput').value = '';
      document.getElementById('appNameInput').value = currentAppName;
      navigateScreen(() => {
        homeScreen.style.display = 'none';
        loginScreen.style.display = 'block';
      }, 'forward');
      syncGeoUI();
      nicknameInput.focus();
    });

    const detectGeoBtn = document.getElementById('detectGeoBtn');
    if (detectGeoBtn) detectGeoBtn.addEventListener('click', requestUserGeolocation);
    const clearGeoBtn = document.getElementById('clearGeoBtn');
    if (clearGeoBtn) clearGeoBtn.addEventListener('click', async () => {
      currentCity = '';
      currentCoords = null;
      cityInput.value = '';
      localStorage.removeItem('chat_city');
      localStorage.removeItem('chat_coords');
      syncHomeUI();
      await trackPresenceState();
      logUserSession();
      renderDialogsList();
      showSavedToast();
    });

    document.getElementById('notifyBrowserToggle').addEventListener('change', async (e) => {
      if (e.target.checked) {
        const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
        const isStandalone = Boolean((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
        if (isIos && !isStandalone) {
          e.target.checked = false;
          alert(t('ios_push_hint'));
          return;
        }
        if (!('Notification' in window)) {
          e.target.checked = false;
          return;
        }
        if (Notification.permission === 'default') {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') {
            e.target.checked = false;
            return;
          }
        } else if (Notification.permission === 'denied') {
          e.target.checked = false;
          alert(t('notif_blocked'));
          return;
        }
        if (typeof syncPushSubscription === 'function') syncPushSubscription(true);
      } else if (!e.target.checked && typeof syncPushSubscription === 'function') {
        syncPushSubscription(false);
      }
    });

    const tabDialogsBtn = document.getElementById('tabDialogsBtn');
    const tabOnlineBtn = document.getElementById('tabOnlineBtn');
    const tabGalleryBtn = document.getElementById('tabGalleryBtn');
    const tabDialogsPanel = document.getElementById('tabDialogsPanel');
    const tabOnlinePanel = document.getElementById('tabOnlinePanel');
    const tabGalleryPanel = document.getElementById('tabGalleryPanel');

    const tabOrder = { dialogs: 0, online: 1, gallery: 2 };
    let activeHomeTab = 'dialogs';

    function setActiveTab(tab) {
      const nextIdx = tabOrder[tab] ?? 0;
      const prevIdx = tabOrder[activeHomeTab] ?? 0;
      const slideCls = nextIdx > prevIdx ? 'tab-anim-next' : (nextIdx < prevIdx ? 'tab-anim-prev' : '');
      activeHomeTab = tab;

      [tabDialogsBtn, tabOnlineBtn, tabGalleryBtn].forEach(b => b.classList.remove('active'));
      [tabDialogsPanel, tabOnlinePanel, tabGalleryPanel].forEach(p => {
        p.style.display = 'none';
        p.classList.remove('tab-anim-next', 'tab-anim-prev');
      });

      let targetPanel = tabGalleryPanel;
      if (tab === 'dialogs') {
        tabDialogsBtn.classList.add('active');
        targetPanel = tabDialogsPanel;
        tabDialogsPanel.style.display = 'block';
      } else if (tab === 'online') {
        tabOnlineBtn.classList.add('active');
        targetPanel = tabOnlinePanel;
        tabOnlinePanel.style.display = 'block';
        renderDialogsList();
        if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers(true);
      } else {
        tabGalleryBtn.classList.add('active');
        tabGalleryPanel.style.display = 'block';
        renderProfileGallery();
      }
      if (slideCls && targetPanel && targetPanel.classList) {
        targetPanel.classList.add(slideCls);
      }
    }

    tabDialogsBtn.addEventListener('click', () => setActiveTab('dialogs'));
    tabOnlineBtn.addEventListener('click', () => setActiveTab('online'));
    tabGalleryBtn.addEventListener('click', () => setActiveTab('gallery'));

    document.querySelectorAll('#tabOnlinePanel .filter-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#tabOnlinePanel .filter-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderDialogsList();
        if (currentFilter === 'city' && !currentCoords) {
          requestUserGeolocation();
        }
      });
    });
    partnerInput.addEventListener('input', renderDialogsList);

    let guideReturnTarget = 'home';

    const authAboutBtn = document.getElementById('authAboutBtn');
    if (authAboutBtn) {
      authAboutBtn.addEventListener('click', () => {
        guideReturnTarget = 'auth';
        if (typeof setGuideMode === 'function') setGuideMode('all');
        if (typeof goToStorySlide === 'function') goToStorySlide(0);
        if (typeof renderGuideInteractive === 'function') renderGuideInteractive();
        const authEl = document.getElementById('authScreen');
        const guideEl = document.getElementById('guideScreen');
        navigateScreen(() => {
          if (authEl) authEl.style.display = 'none';
          if (guideEl) guideEl.style.display = 'block';
        }, 'forward');
      });
    }

    document.getElementById('guideBtn').addEventListener('click', () => {
      guideReturnTarget = 'home';
      if (typeof renderGuideInteractive === 'function') renderGuideInteractive();
      navigateScreen(() => {
        homeScreen.style.display = 'none';
        document.getElementById('guideScreen').style.display = 'block';
      }, 'forward');
    });
    document.getElementById('guideBackBtn').addEventListener('click', () => {
      const targetScreen = guideReturnTarget === 'auth' ? document.getElementById('authScreen') : homeScreen;
      navigateScreen(() => {
        document.getElementById('guideScreen').style.display = 'none';
        if (targetScreen) targetScreen.style.display = 'block';
      }, 'backward');
    });

    document.getElementById('profileBackBtn').addEventListener('click', () => {
      navigateScreen(() => {
        loginScreen.style.display = 'none';
        homeScreen.style.display = 'block';
      }, 'backward');
    });

    document.getElementById('resetAllBtn').addEventListener('click', () => {
      if (!confirm(t('reset_confirm'))) return;
      sessionStorage.clear();
      localStorage.clear();
      location.reload();
    });

    function showSavedToast() {
      let toast = document.getElementById('settingsSavedToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'settingsSavedToast';
        Object.assign(toast.style, {
          position: 'fixed',
          bottom: '84px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(28, 28, 30, 0.88)',
          color: '#fff',
          padding: '8px 16px',
          borderRadius: '20px',
          fontSize: '13px',
          fontWeight: '500',
          zIndex: '9999',
          pointerEvents: 'none',
          opacity: '0',
          transition: 'opacity 0.2s ease'
        });
        document.body.appendChild(toast);
      }
      toast.textContent = t('saved_toast');
      toast.style.opacity = '1';
      clearTimeout(toast._hideTimer);
      toast._hideTimer = setTimeout(() => { toast.style.opacity = '0'; }, 1500);
    }

    function updateNetworkStatus() {
      let banner = document.getElementById('networkStatusBanner');
      if (!navigator.onLine) {
        if (!banner) {
          banner = document.createElement('div');
          banner.id = 'networkStatusBanner';
          Object.assign(banner.style, {
            position: 'fixed',
            top: '0',
            left: '0',
            right: '0',
            background: '#ff3b30',
            color: '#fff',
            textAlign: 'center',
            padding: '6px 12px',
            fontSize: '13px',
            fontWeight: '600',
            zIndex: '10000'
          });
          document.body.appendChild(banner);
        }
        banner.textContent = t('offline_banner');
        banner.style.display = 'block';
      } else if (banner) {
        banner.style.display = 'none';
      }
    }
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    updateNetworkStatus();

    window.addEventListener('beforeunload', (e) => {
      if (typeof peerConn !== 'undefined' && peerConn) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // Автосохранение всех настроек при изменении
    async function autoSaveSettings() {
      const cleanNick = nicknameInput.value.trim().replace(/^@+/, '');
      if (cleanNick && cleanNick.toLowerCase() !== currentNickname.toLowerCase()) {
        if (cleanNick.length < 2 || cleanNick.length > 30 || /[\x00-\x1F\x7F]/.test(cleanNick)) {
          alert(t('nick_invalid'));
          nicknameInput.value = currentNickname;
          return;
        }
        let taken = false;
        if (presenceChannel) {
          const state = presenceChannel.presenceState();
          taken = Object.values(state).some(entries =>
            entries.some(e => e.nickname && e.nickname.toLowerCase() === cleanNick.toLowerCase())
          );
        }
        if (!taken && db && typeof db.rpc === 'function') {
          try {
            const { data: available, error: availErr } = await db.rpc('check_nickname_available', { p_nickname: cleanNick });
            if (!availErr && available === false) taken = true;
          } catch (_) { }
        }
        if (taken) {
          alert(t('nick_taken', { nick: cleanNick }));
          nicknameInput.value = currentNickname;
          return;
        }
        if (db && db.auth && typeof db.auth.updateUser === 'function' && typeof nickToAuthEmail === 'function') {
          try {
            const newEmail = await nickToAuthEmail(cleanNick);
            if (newEmail) await db.auth.updateUser({ email: newEmail });
          } catch (_) { }
        }
      }
      if (cleanNick) currentNickname = cleanNick;
      currentCity = cityInput.value.trim();
      notifySoundEnabled = document.getElementById('notifySoundToggle').checked;
      notifyBrowserEnabled = document.getElementById('notifyBrowserToggle').checked;
      darkThemeEnabled = document.getElementById('darkThemeToggle').checked;
      blockAudioCalls = document.getElementById('blockAudioCallsToggle').checked;
      blockVideoCalls = document.getElementById('blockVideoCallsToggle').checked;
      showInSearch = document.getElementById('showInSearchToggle').checked;
      panicModeEnabled = document.getElementById('panicModeToggle').checked;
      panicExitDigit = document.getElementById('panicExitDigit').value || '0';
      const rawPin = document.getElementById('pinInput').value.trim();
      pinHash = rawPin ? await hashPin(rawPin) : '';
      currentAppName = document.getElementById('appNameInput').value.trim() || 'Figax';

      localStorage.setItem('chat_nickname', currentNickname);
      localStorage.setItem('chat_city', currentCity);
      localStorage.setItem('notify_sound', String(notifySoundEnabled));
      localStorage.setItem('notify_browser', String(notifyBrowserEnabled));
      localStorage.setItem('dark_theme', String(darkThemeEnabled));
      localStorage.setItem('block_audio_calls', String(blockAudioCalls));
      localStorage.setItem('block_video_calls', String(blockVideoCalls));
      localStorage.setItem('show_in_search', String(showInSearch));
      localStorage.setItem('panic_mode', String(panicModeEnabled));
      localStorage.setItem('panic_exit_digit', panicExitDigit);
      localStorage.setItem('chat_pin_hash', pinHash);
      localStorage.setItem('chat_app_name', currentAppName);

      document.body.classList.toggle('dark', darkThemeEnabled);
      syncHomeUI();
      updatePWAManifest();

      // 8 иконок в стиле мессенджеров и утилит (без эмодзи)
      renderPresetAppIcons();
      await trackPresenceState();
      ensureInbox();
      logUserSession();
      if (typeof syncPushSubscription === 'function') {
        syncPushSubscription(notifyBrowserEnabled);
      }
      showSavedToast();
    }

    ['notifySoundToggle', 'notifyBrowserToggle', 'blockAudioCallsToggle', 'blockVideoCallsToggle', 'showInSearchToggle', 'panicModeToggle', 'panicExitDigit', 'darkThemeToggle'].forEach(id => {
      document.getElementById(id).addEventListener('change', autoSaveSettings);
    });
    const langSelectEl = document.getElementById('langSelect');
    if (langSelectEl) {
      langSelectEl.addEventListener('change', (e) => {
        if (typeof setAppLanguage === 'function') setAppLanguage(e.target.value);
        autoSaveSettings();
      });
    }
    const authLangSelectEl = document.getElementById('authLangSelect');
    if (authLangSelectEl) {
      authLangSelectEl.addEventListener('change', (e) => {
        if (typeof setAppLanguage === 'function') setAppLanguage(e.target.value);
      });
    }
    ['nicknameInput', 'cityInput', 'pinInput', 'appNameInput'].forEach(id => {
      document.getElementById(id).addEventListener('change', autoSaveSettings);
    });

    // Смена ника по клику на бейдж в чате
    const nickBadgeEl = document.getElementById('currentNickBadge');
    if (nickBadgeEl) nickBadgeEl.addEventListener('click', () => {
      if (roomChannel) {
        db.removeChannel(roomChannel);
        roomChannel = null;
      }
      currentPartner = null;
      chatScreen.style.display = 'none';
      nicknameInput.value = currentNickname;
      loginScreen.style.display = 'block';
    });

    // Поиск собеседника и запуск личного чата

    async function logAction() {
      // Отключено для приватности: не сохраняем метаданные переписки на сервер
    }
