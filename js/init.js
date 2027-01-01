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

    let deferredInstallPrompt = null;
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (typeof renderGuideInteractive === 'function') renderGuideInteractive();
      });
      window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        if (typeof renderGuideInteractive === 'function') renderGuideInteractive();
      });
    }

    function detectGuidePlatform() {
      const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
      if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
      if (/android/i.test(ua)) return 'android';
      return 'desktop';
    }

    let currentGuideMode = 'all';
    let currentGuidePlatform = detectGuidePlatform();
    const guideCompletedSteps = new Set();

    function setGuideMode(mode) {
      currentGuideMode = ['all', 'install', 'ui'].includes(mode) ? mode : 'all';
      const allBtn = document.getElementById('guideTabAllBtn');
      const instBtn = document.getElementById('guideTabInstallBtn');
      const uiBtn = document.getElementById('guideTabUiBtn');
      const instPanel = document.getElementById('guideInstallPanel');
      const uiPanel = document.getElementById('guideUiPanel');
      if (allBtn) allBtn.classList.toggle('active', currentGuideMode === 'all');
      if (instBtn) instBtn.classList.toggle('active', currentGuideMode === 'install');
      if (uiBtn) uiBtn.classList.toggle('active', currentGuideMode === 'ui');
      if (instPanel) instPanel.style.display = (currentGuideMode === 'all' || currentGuideMode === 'install') ? 'block' : 'none';
      if (uiPanel) uiPanel.style.display = (currentGuideMode === 'all' || currentGuideMode === 'ui') ? 'block' : 'none';
    }

    function setGuidePlatform(plat) {
      currentGuidePlatform = ['ios', 'android', 'desktop'].includes(plat) ? plat : 'desktop';
      renderGuideInteractive();
    }

    function renderGuideInteractive() {
      const tr = typeof t === 'function' ? t : (k) => k;
      const isStandalone = Boolean(
        (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
        || (typeof navigator !== 'undefined' && navigator.standalone)
      );
      const statusEl = document.getElementById('guideInstallStatus');
      const installNowBtn = document.getElementById('guideInstallNowBtn');
      if (statusEl) {
        statusEl.classList.toggle('is-installed', isStandalone);
        statusEl.textContent = isStandalone
          ? tr('guide_installed_badge')
          : (deferredInstallPrompt ? tr('guide_install_ready') : tr('guide_install_prompt_hint'));
      }
      if (installNowBtn) {
        installNowBtn.style.display = (!isStandalone && deferredInstallPrompt) ? 'block' : 'none';
      }

      document.querySelectorAll('[data-guide-plat]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.guidePlat === currentGuidePlatform);
      });

      const icons = {
        ios: [
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>'
        ],
        android: [
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/></svg>',
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="5" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="19" r="1.5" fill="currentColor"/></svg>',
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
        ],
        desktop: [
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
        ]
      };

      const prefix = currentGuidePlatform === 'ios' ? 'ios' : (currentGuidePlatform === 'android' ? 'and' : 'dsk');
      const stepsBox = document.getElementById('guideInstallSteps');
      if (stepsBox) {
        stepsBox.innerHTML = '';
        for (let i = 1; i <= 3; i++) {
          const stepKey = `${currentGuidePlatform}_${i}`;
          const done = guideCompletedSteps.has(stepKey);
          const card = document.createElement('div');
          card.className = `guide-step-card${done ? ' is-done' : ''}`;

          const num = document.createElement('div');
          num.className = 'guide-step-num';
          num.textContent = done ? '✓' : String(i);

          const body = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'guide-step-title';
          title.textContent = tr(`guide_${prefix}_s${i}_t`);
          const desc = document.createElement('div');
          desc.className = 'guide-step-desc';
          desc.textContent = tr(`guide_${prefix}_s${i}_b`);
          body.append(title, desc);

          const ico = document.createElement('div');
          ico.className = 'guide-step-icon';
          ico.innerHTML = (icons[currentGuidePlatform] || icons.desktop)[i - 1];

          card.append(num, body, ico);
          card.onclick = () => {
            if (guideCompletedSteps.has(stepKey)) guideCompletedSteps.delete(stepKey);
            else guideCompletedSteps.add(stepKey);
            renderGuideInteractive();
          };
          stepsBox.appendChild(card);
        }
      }

      const noteEl = document.getElementById('guideInstallNote');
      if (noteEl) {
        noteEl.textContent = tr(`guide_${currentGuidePlatform}_note`);
      }

      const tryBtn = document.getElementById('guideTryPanicBtn');
      if (tryBtn) {
        const digit = typeof panicExitDigit === 'string' && panicExitDigit ? panicExitDigit : '0';
        tryBtn.textContent = tr('guide_try_calc_btn', { digit });
      }
    }

    const guideTabAllBtn = document.getElementById('guideTabAllBtn');
    if (guideTabAllBtn) guideTabAllBtn.addEventListener('click', () => setGuideMode('all'));
    const guideTabInstallBtn = document.getElementById('guideTabInstallBtn');
    if (guideTabInstallBtn) guideTabInstallBtn.addEventListener('click', () => setGuideMode('install'));
    const guideTabUiBtn = document.getElementById('guideTabUiBtn');
    if (guideTabUiBtn) guideTabUiBtn.addEventListener('click', () => setGuideMode('ui'));
    document.querySelectorAll('[data-guide-plat]').forEach((btn) => {
      btn.addEventListener('click', () => setGuidePlatform(btn.dataset.guidePlat));
    });
    const guideInstallNowBtn = document.getElementById('guideInstallNowBtn');
    if (guideInstallNowBtn) {
      guideInstallNowBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        try {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
        } catch (_) { }
        deferredInstallPrompt = null;
        renderGuideInteractive();
      });
    }

    const guideDemoHold = document.getElementById('guideDemoHold');
    if (guideDemoHold) {
      const revealDemo = (e) => { if (e && e.preventDefault) e.preventDefault(); guideDemoHold.classList.add('revealed'); };
      const hideDemo = () => guideDemoHold.classList.remove('revealed');
      guideDemoHold.addEventListener('pointerdown', revealDemo);
      guideDemoHold.addEventListener('pointerup', hideDemo);
      guideDemoHold.addEventListener('pointerleave', hideDemo);
      guideDemoHold.addEventListener('pointercancel', hideDemo);
      guideDemoHold.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'Enter') revealDemo(e);
      });
      guideDemoHold.addEventListener('keyup', hideDemo);
    }

    const guideTryPanicBtn = document.getElementById('guideTryPanicBtn');
    if (guideTryPanicBtn) {
      guideTryPanicBtn.addEventListener('click', () => {
        exitDigitTaps = 0;
        if (panicScreen) panicScreen.style.display = 'flex';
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
