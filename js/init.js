    function openPanicScreen() {
      if (!panicModeEnabled) return;
      exitDigitTaps = 0;
      panicScreen.style.display = 'flex';
    }

    document.querySelectorAll('.chat-header, #homeScreen > div:first-child').forEach(el => {
      el.style.touchAction = 'manipulation';
      let lastTap = 0;
      el.addEventListener('pointerup', (e) => {
        if (e.target.closest('button')) return;
        const now = Date.now();
        if (now - lastTap < 400) {
          lastTap = 0;
          openPanicScreen();
        } else {
          lastTap = now;
        }
      });
    });

    function evalSafeCalcExpr(expr) {
      const tokens = expr.match(/(?:^|(?<=[+\-*/]))-\d*\.?\d+|\d*\.?\d+|[+\-*/]/g);
      if (!tokens || tokens.join('') !== expr) throw new Error('Invalid');
      const values = [];
      const ops = [];
      const prec = (op) => (op === '*' || op === '/' ? 2 : 1);
      const applyOp = () => {
        const op = ops.pop();
        const b = values.pop();
        const a = values.pop();
        if (a === undefined || b === undefined) throw new Error('Invalid');
        if (op === '+') values.push(a + b);
        else if (op === '-') values.push(a - b);
        else if (op === '*') values.push(a * b);
        else if (op === '/') values.push(a / b);
      };
      for (const t of tokens) {
        if (/^-?\d*\.?\d+$/.test(t)) {
          values.push(parseFloat(t));
        } else {
          while (ops.length && prec(ops[ops.length - 1]) >= prec(t)) applyOp();
          ops.push(t);
        }
      }
      while (ops.length) applyOp();
      if (values.length !== 1 || Number.isNaN(values[0])) throw new Error('Invalid');
      return values[0];
    }

    panicScreen.querySelectorAll('.panic-calc-grid button').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.k;
        if (k === panicExitDigit) {
          exitDigitTaps++;
          if (exitDigitTaps >= 4) {
            exitDigitTaps = 0;
            panicScreen.style.display = 'none';
            return;
          }
        } else {
          exitDigitTaps = 0;
        }
        if (k === 'C') {
          calcExpr = '0';
          calcReset = false;
        } else if (k === '+-') {
          if (calcExpr !== '0') calcExpr = calcExpr.startsWith('-') ? calcExpr.slice(1) : '-' + calcExpr;
        } else if (k === '%') {
          try { calcExpr = String(parseFloat(calcExpr) / 100); } catch {}
        } else if (k === '=') {
          try {
            const safe = calcExpr.replace(/[^0-9+\-*/.]/g, '');
            calcExpr = String(evalSafeCalcExpr(safe));
            calcReset = true;
          } catch { calcExpr = typeof t === 'function' ? t('calc_error') : 'Ошибка'; calcReset = true; }
        } else {
          if (calcReset && /[0-9.]/.test(k)) { calcExpr = k === '.' ? '0.' : k; calcReset = false; }
          else if (calcExpr === '0' && /[0-9]/.test(k)) { calcExpr = k; }
          else { calcExpr += k; calcReset = false; }
        }
        panicCalcDisplay.textContent = calcExpr;
      });
    });

    let lastTouchAt = 0;
    function touchLastSeen(force = false) {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return;
      try {
        const now = Date.now();
        if (!force && now - lastTouchAt < 45000) return;
        lastTouchAt = now;
        if (db && typeof db.rpc === 'function') {
          db.rpc('touch_last_seen').then(() => {}, () => {});
        }
      } catch (_) {}
    }

    async function applyAppUpdate() {
      const btn = document.getElementById('updateBannerBtn');
      const profBtn = document.getElementById('forceUpdateBtn');
      if (btn) { btn.disabled = true; btn.textContent = typeof t === 'function' ? t('update_btn_busy') : 'Обновляем...'; }
      if (profBtn) { profBtn.disabled = true; profBtn.textContent = typeof t === 'function' ? t('btn_updating') : 'Обновление...'; }
      try {
        if (typeof caches !== 'undefined' && caches.keys) {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        }
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          const regs = await navigator.serviceWorker.getRegistrations();
          for (const reg of regs) {
            if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            await reg.unregister().catch(() => {});
          }
        }
      } catch (_) { }
      const base = window.location.pathname || '/';
      window.location.replace(`${base}?upd=${Date.now()}`);
    }

    function showUpdateBanner(newVersion) {
      const banner = document.getElementById('updateBanner');
      if (!banner) return;
      const textEl = document.getElementById('updateBannerText');
      if (textEl) {
        textEl.textContent = newVersion
          ? (typeof t === 'function' ? t('update_text_ver', { ver: newVersion }) : `Вышла новая версия (${newVersion}). Нажмите, чтобы обновить приложение.`)
          : (typeof t === 'function' ? t('update_text') : 'Вышла новая версия. Нажмите, чтобы обновить приложение.');
      }
      banner.style.display = 'flex';
    }
    window.showUpdateBanner = showUpdateBanner;

    let lastUpdateCheckAt = 0;
    async function checkAppUpdate(manual = false) {
      if (typeof isAutomatedClient === 'function' && isAutomatedClient()) return;
      const now = Date.now();
      if (!manual && now - lastUpdateCheckAt < 60000) return;
      lastUpdateCheckAt = now;
      try {
        const res = await fetch(`./version.json?t=${now}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.version && typeof APP_VERSION !== 'undefined' && data.version !== APP_VERSION) {
          showUpdateBanner(data.version);
        } else if (manual) {
          await applyAppUpdate();
        }
      } catch (_) {
        if (manual) await applyAppUpdate();
      }
    }

    const updateBannerBtn = document.getElementById('updateBannerBtn');
    if (updateBannerBtn) updateBannerBtn.addEventListener('click', applyAppUpdate);
    const forceUpdateBtn = document.getElementById('forceUpdateBtn');
    if (forceUpdateBtn) forceUpdateBtn.addEventListener('click', () => applyAppUpdate());

    // Авто-переподключение Realtime при возврате из фона (актуально для PWA на iOS)
    function reconnectRealtimeOnResume() {
      if (document.visibilityState === 'hidden') {
        touchLastSeen(true);
        return;
      }
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      try {
        if (db && db.realtime && typeof db.realtime.connect === 'function') {
          db.realtime.connect();
        }
        if (typeof ensurePresence === 'function') {
          ensurePresence();
        }
        touchLastSeen();
        checkAppUpdate();
        if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers();
      } catch (e) {}
    }
    document.addEventListener('visibilitychange', reconnectRealtimeOnResume);
    window.addEventListener('online', reconnectRealtimeOnResume);
    window.addEventListener('pagehide', () => touchLastSeen(true));
    checkAppUpdate();
    setInterval(() => {
      if (!document.hidden) {
        touchLastSeen();
        checkAppUpdate();
      }
    }, 60000);

    // Настройка размытия фото в чате
    const blurPhotosToggle = document.getElementById('blurPhotosToggle');
    if (blurPhotosToggle) {
      blurPhotosToggle.checked = localStorage.getItem('blur_photos') !== 'false';
      blurPhotosToggle.addEventListener('change', () => {
        const enabled = blurPhotosToggle.checked;
        localStorage.setItem('blur_photos', enabled ? 'true' : 'false');
        document.querySelectorAll('.protected-photo').forEach((el) => {
          el.classList.toggle('revealed', !enabled);
        });
        if (typeof logUserSession === 'function') logUserSession();
      });
    }

    if (typeof applyTranslations === 'function') applyTranslations();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        if (reg.waiting && typeof window.showUpdateBanner === 'function') {
          window.showUpdateBanner();
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller && typeof window.showUpdateBanner === 'function') {
              window.showUpdateBanner();
            }
          });
        });
      }).catch(() => {});
    }
