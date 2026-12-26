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
          } catch { calcExpr = 'Ошибка'; calcReset = true; }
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
      try {
        const now = Date.now();
        if (!force && now - lastTouchAt < 45000) return;
        lastTouchAt = now;
        if (db && typeof db.rpc === 'function') {
          db.rpc('touch_last_seen').then(() => {}, () => {});
        }
      } catch (_) {}
    }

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
        if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers();
      } catch (e) {}
    }
    document.addEventListener('visibilitychange', reconnectRealtimeOnResume);
    window.addEventListener('online', reconnectRealtimeOnResume);
    window.addEventListener('pagehide', () => touchLastSeen(true));
    setInterval(() => {
      if (!document.hidden) touchLastSeen();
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
