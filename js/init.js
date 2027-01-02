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
    let currentStoryIndex = 0;

    function setGuideMode(mode) {
      currentGuideMode = ['all', 'story', 'install', 'ui'].includes(mode) ? mode : 'all';
      const allBtn = document.getElementById('guideTabAllBtn');
      const storyBtn = document.getElementById('guideTabStoryBtn');
      const instBtn = document.getElementById('guideTabInstallBtn');
      const uiBtn = document.getElementById('guideTabUiBtn');
      const storyPanel = document.getElementById('guideStoryPanel');
      const instPanel = document.getElementById('guideInstallPanel');
      const uiPanel = document.getElementById('guideUiPanel');
      if (allBtn) {
        allBtn.classList.toggle('active', currentGuideMode === 'all');
        allBtn.setAttribute('aria-selected', String(currentGuideMode === 'all'));
      }
      if (storyBtn) {
        storyBtn.classList.toggle('active', currentGuideMode === 'story');
        storyBtn.setAttribute('aria-selected', String(currentGuideMode === 'story'));
      }
      if (instBtn) {
        instBtn.classList.toggle('active', currentGuideMode === 'install');
        instBtn.setAttribute('aria-selected', String(currentGuideMode === 'install'));
      }
      if (uiBtn) {
        uiBtn.classList.toggle('active', currentGuideMode === 'ui');
        uiBtn.setAttribute('aria-selected', String(currentGuideMode === 'ui'));
      }
      if (storyPanel) storyPanel.style.display = (currentGuideMode === 'all' || currentGuideMode === 'story') ? 'block' : 'none';
      if (instPanel) instPanel.style.display = (currentGuideMode === 'all' || currentGuideMode === 'install') ? 'block' : 'none';
      if (uiPanel) uiPanel.style.display = (currentGuideMode === 'all' || currentGuideMode === 'ui') ? 'block' : 'none';
    }

    function setGuidePlatform(plat) {
      currentGuidePlatform = ['ios', 'android', 'desktop'].includes(plat) ? plat : 'desktop';
      renderGuideInteractive();
    }

    function syncStoryDots(announce = false) {
      const track = document.getElementById('guideStoryTrack');
      const dotsWrap = document.getElementById('guideStoryDots');
      const liveEl = document.getElementById('guideStoryLive');
      const total = (track && track.children && track.children.length) ? track.children.length : 7;
      if (dotsWrap) {
        if (dotsWrap.children.length !== total) {
          dotsWrap.innerHTML = '';
          for (let i = 0; i < total; i++) {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'guide-story-dot';
            dot.setAttribute('aria-label', `${i + 1} / ${total}`);
            dot.onclick = () => goToStorySlide(i);
            dotsWrap.appendChild(dot);
          }
        }
        Array.from(dotsWrap.children).forEach((dot, idx) => {
          const isCur = idx === currentStoryIndex;
          dot.classList.toggle('active', isCur);
          dot.setAttribute('aria-current', isCur ? 'true' : 'false');
        });
      }
      if (announce && liveEl) {
        liveEl.textContent = `${currentStoryIndex + 1} / ${total}`;
      }
    }

    function goToStorySlide(idx) {
      const track = document.getElementById('guideStoryTrack');
      const total = track && track.children && track.children.length ? track.children.length : 7;
      currentStoryIndex = ((idx % total) + total) % total;
      if (track && typeof track.scrollTo === 'function') {
        const w = track.clientWidth || 0;
        const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.scrollTo({ left: w * currentStoryIndex, behavior: reduced ? 'auto' : 'smooth' });
      }
      syncStoryDots(true);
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
        const isSel = btn.dataset.guidePlat === currentGuidePlatform;
        btn.classList.toggle('active', isSel);
        btn.setAttribute('aria-selected', String(isSel));
      });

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

          card.append(num, body);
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
      syncStoryDots(false);
    }

    const guideTabAllBtn = document.getElementById('guideTabAllBtn');
    if (guideTabAllBtn) guideTabAllBtn.addEventListener('click', () => setGuideMode('all'));
    const guideTabStoryBtn = document.getElementById('guideTabStoryBtn');
    if (guideTabStoryBtn) guideTabStoryBtn.addEventListener('click', () => setGuideMode('story'));
    const guideTabInstallBtn = document.getElementById('guideTabInstallBtn');
    if (guideTabInstallBtn) guideTabInstallBtn.addEventListener('click', () => setGuideMode('install'));
    const guideTabUiBtn = document.getElementById('guideTabUiBtn');
    if (guideTabUiBtn) guideTabUiBtn.addEventListener('click', () => setGuideMode('ui'));

    const guideStoryPrev = document.getElementById('guideStoryPrev');
    const guideStoryNext = document.getElementById('guideStoryNext');
    const guideStoryTrack = document.getElementById('guideStoryTrack');
    if (guideStoryPrev) guideStoryPrev.addEventListener('click', () => goToStorySlide(currentStoryIndex - 1));
    if (guideStoryNext) guideStoryNext.addEventListener('click', () => goToStorySlide(currentStoryIndex + 1));
    if (guideStoryTrack) {
      let storyRaf = 0;
      let storySettleTimer = null;
      const syncFromScroll = (announce) => {
        const w = guideStoryTrack.clientWidth || 1;
        const idx = Math.round((guideStoryTrack.scrollLeft || 0) / w);
        const total = (guideStoryTrack.children && guideStoryTrack.children.length) || 7;
        const clamped = Math.max(0, Math.min(total - 1, idx));
        if (clamped !== currentStoryIndex || announce) {
          currentStoryIndex = clamped;
          syncStoryDots(announce);
        }
      };
      guideStoryTrack.addEventListener('scroll', () => {
        if (!storyRaf) {
          storyRaf = (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16))(() => {
            storyRaf = 0;
            syncFromScroll(false);
          });
        }
        if (!('onscrollend' in guideStoryTrack)) {
          clearTimeout(storySettleTimer);
          storySettleTimer = setTimeout(() => syncFromScroll(true), 120);
        }
      }, { passive: true });
      if ('onscrollend' in guideStoryTrack) {
        guideStoryTrack.addEventListener('scrollend', () => syncFromScroll(true));
      }
    }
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
