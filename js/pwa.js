    function updatePWAManifest() {
      const iconSrc = currentAppIcon || defaultAppIcon;
      document.title = currentAppName;
      const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (appleTitle) appleTitle.content = currentAppName;

      if (iconSrc) {
        const oldIcon = document.getElementById('appleTouchIcon');
        const newIcon = document.createElement('link');
        newIcon.rel = 'apple-touch-icon';
        newIcon.id = 'appleTouchIcon';
        newIcon.href = iconSrc;
        if (oldIcon) oldIcon.replaceWith(newIcon);
        else document.head.appendChild(newIcon);
      }

      const iconType = iconSrc && iconSrc.startsWith('data:image/jpeg') ? 'image/jpeg'
        : iconSrc && iconSrc.startsWith('data:image/webp') ? 'image/webp'
        : iconSrc && iconSrc.startsWith('data:image/svg+xml') ? 'image/svg+xml'
        : 'image/png';

      const manifest = {
        name: currentAppName,
        short_name: currentAppName,
        start_url: location.href,
        display: 'standalone',
        background_color: darkThemeEnabled ? '#1c1c1e' : '#e5e5ea',
        theme_color: '#007aff',
        icons: iconSrc ? [
          { src: iconSrc, sizes: '192x192', type: iconType },
          { src: iconSrc, sizes: '512x512', type: iconType }
        ] : []
      };
      const manifestUrl = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifest));
      const oldManifest = document.getElementById('pwaManifest');
      const newManifest = document.createElement('link');
      newManifest.rel = 'manifest';
      newManifest.id = 'pwaManifest';
      newManifest.href = manifestUrl;
      if (oldManifest) oldManifest.replaceWith(newManifest);
      else document.head.appendChild(newManifest);
    }

    const appIconInput = document.getElementById('appIconInput');
    const appIconPreview = document.getElementById('appIconPreview');
    const appIconModal = document.getElementById('appIconModal');
    document.getElementById('appIconBtn').addEventListener('click', () => appIconInput.click());
    document.getElementById('appIconPresetsBtn').addEventListener('click', () => {
      if (appIconModal) appIconModal.showModal();
    });
    document.getElementById('appIconModalClose').addEventListener('click', () => appIconModal.close());
    appIconModal.addEventListener('click', (e) => {
      if (e.target === appIconModal) appIconModal.close();
    });
    const APP_ICON_PRESETS = [
      // 1. Настройки
      { bg: '#8E8E93', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 14;
        cx.beginPath(); cx.arc(96, 96, 32, 0, Math.PI * 2); cx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          cx.beginPath();
          cx.moveTo(96 + Math.cos(a) * 44, 96 + Math.sin(a) * 44);
          cx.lineTo(96 + Math.cos(a) * 58, 96 + Math.sin(a) * 58);
          cx.stroke();
        }
      }},
      // 2. Калькулятор
      { bg: '#1C1C1E', draw: (cx) => {
        cx.fillStyle = '#3A3A3C';
        cx.beginPath(); cx.roundRect(42, 42, 48, 48, 12); cx.fill();
        cx.beginPath(); cx.roundRect(102, 42, 48, 48, 12); cx.fill();
        cx.beginPath(); cx.roundRect(42, 102, 48, 48, 12); cx.fill();
        cx.fillStyle = '#FF9500';
        cx.beginPath(); cx.roundRect(102, 102, 48, 48, 12); cx.fill();
        cx.fillStyle = '#fff'; cx.font = 'bold 30px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText('+', 66, 67); cx.fillText('−', 126, 67); cx.fillText('×', 66, 127); cx.fillText('=', 126, 127);
      }},
      // 3. Заметки
      { bg: '#FFCC00', draw: (cx) => {
        cx.fillStyle = '#fff'; cx.beginPath(); cx.roundRect(44, 40, 104, 112, 14); cx.fill();
        cx.fillStyle = '#FF9500'; cx.fillRect(44, 40, 104, 24);
        cx.fillStyle = '#C7C7CC';
        cx.fillRect(60, 82, 72, 7); cx.fillRect(60, 102, 72, 7); cx.fillRect(60, 122, 50, 7);
      }},
      // 4. Погода
      { bg: '#38A3FF', draw: (cx) => {
        cx.fillStyle = '#FFD60A'; cx.beginPath(); cx.arc(76, 78, 28, 0, Math.PI * 2); cx.fill();
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.arc(92, 112, 26, 0, Math.PI * 2); cx.arc(122, 114, 22, 0, Math.PI * 2); cx.arc(72, 118, 20, 0, Math.PI * 2); cx.fill();
      }},
      // 5. Календарь
      { bg: '#FFFFFF', draw: (cx) => {
        cx.fillStyle = '#FF3B30'; cx.fillRect(0, 0, 192, 58);
        cx.fillStyle = '#fff'; cx.font = 'bold 22px sans-serif'; cx.textAlign = 'center'; cx.fillText('ЧТ', 96, 38);
        cx.fillStyle = '#1C1C1E'; cx.font = 'bold 78px sans-serif'; cx.fillText('17', 96, 146);
      }},
      // 6. Часы
      { bg: '#1C1C1E', draw: (cx) => {
        cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(96, 96, 56, 0, Math.PI * 2); cx.fill();
        cx.strokeStyle = '#1C1C1E'; cx.lineWidth = 8; cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(96, 96); cx.lineTo(96, 58); cx.moveTo(96, 96); cx.lineTo(124, 110); cx.stroke();
        cx.fillStyle = '#FF3B30'; cx.beginPath(); cx.arc(96, 96, 5, 0, Math.PI * 2); cx.fill();
      }},
      // 7. Файлы
      { bg: '#F2F2F7', draw: (cx) => {
        cx.fillStyle = '#007AFF';
        cx.beginPath(); cx.roundRect(38, 56, 116, 86, 14); cx.fill();
        cx.fillStyle = '#5AC8FA';
        cx.beginPath(); cx.roundRect(38, 46, 52, 24, 8); cx.fill();
      }},
      // 8. Диктофон
      { bg: '#1C1C1E', draw: (cx) => {
        cx.fillStyle = '#FF3B30';
        const hs = [24, 48, 80, 56, 92, 44, 68, 30];
        hs.forEach((h, i) => {
          cx.beginPath(); cx.roundRect(42 + i * 14, 96 - h / 2, 8, h, 4); cx.fill();
        });
      }},
      // 9. Камера
      { bg: '#D1D1D6', draw: (cx) => {
        cx.fillStyle = '#2C2C2E'; cx.beginPath(); cx.roundRect(36, 62, 120, 80, 16); cx.fill();
        cx.beginPath(); cx.roundRect(72, 48, 48, 20, 6); cx.fill();
        cx.fillStyle = '#0A84FF'; cx.beginPath(); cx.arc(96, 102, 24, 0, Math.PI * 2); cx.fill();
      }},
      // 10. Музыка
      { bg: '#FA243C', draw: (cx) => {
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.arc(72, 128, 16, 0, Math.PI * 2); cx.arc(120, 118, 16, 0, Math.PI * 2); cx.fill();
        cx.fillRect(80, 54, 10, 74); cx.fillRect(128, 46, 10, 72);
        cx.beginPath(); cx.moveTo(80, 54); cx.lineTo(138, 44); cx.lineTo(138, 60); cx.lineTo(80, 70); cx.fill();
      }},
      // 11. Карты
      { bg: '#34C759', draw: (cx) => {
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.arc(96, 82, 30, 0, Math.PI * 2); cx.fill();
        cx.beginPath(); cx.moveTo(70, 96); cx.lineTo(96, 146); cx.lineTo(122, 96); cx.fill();
        cx.fillStyle = '#34C759'; cx.beginPath(); cx.arc(96, 82, 12, 0, Math.PI * 2); cx.fill();
      }},
      // 12. Фонарик
      { bg: '#2C2C2E', draw: (cx) => {
        cx.fillStyle = '#FFD60A';
        cx.beginPath(); cx.moveTo(68, 44); cx.lineTo(124, 44); cx.lineTo(110, 76); cx.lineTo(82, 76); cx.closePath(); cx.fill();
        cx.fillStyle = '#fff'; cx.beginPath(); cx.roundRect(82, 76, 28, 70, 8); cx.fill();
      }},
      // 13. Компас
      { bg: '#00C7BE', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 10;
        cx.beginPath(); cx.arc(96, 96, 52, 0, Math.PI * 2); cx.stroke();
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.moveTo(96, 56); cx.lineTo(110, 96); cx.lineTo(96, 136); cx.lineTo(82, 96); cx.closePath(); cx.fill();
      }},
      // 14. Здоровье
      { bg: '#FFFFFF', draw: (cx) => {
        cx.fillStyle = '#FF2D55';
        cx.beginPath(); cx.arc(76, 78, 22, 0, Math.PI * 2); cx.arc(116, 78, 22, 0, Math.PI * 2); cx.fill();
        cx.beginPath(); cx.moveTo(56, 86); cx.lineTo(96, 138); cx.lineTo(136, 86); cx.fill();
      }},
      // 15. Книги
      { bg: '#FF9500', draw: (cx) => {
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.roundRect(46, 52, 46, 88, 6); cx.roundRect(100, 52, 46, 88, 6); cx.fill();
      }},
      // 16. Кошелёк
      { bg: '#1C1C1E', draw: (cx) => {
        cx.fillStyle = '#0A84FF'; cx.fillRect(42, 52, 108, 24);
        cx.fillStyle = '#30D158'; cx.fillRect(42, 66, 108, 24);
        cx.fillStyle = '#FF9F0A'; cx.fillRect(42, 80, 108, 24);
        cx.fillStyle = '#E5E5EA'; cx.beginPath(); cx.roundRect(42, 94, 108, 46, 10); cx.fill();
      }},
      // 17. Переводчик
      { bg: '#5856D6', draw: (cx) => {
        cx.fillStyle = '#fff'; cx.font = 'bold 52px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText('A⇄Я', 96, 98);
      }},
      // 18. Фото
      { bg: '#FFFFFF', draw: (cx) => {
        const cols = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#5AC8FA', '#007AFF', '#AF52DE', '#FF2D55'];
        cols.forEach((col, i) => {
          const a = i * Math.PI / 4;
          cx.fillStyle = col;
          cx.beginPath(); cx.arc(96 + Math.cos(a) * 30, 96 + Math.sin(a) * 30, 18, 0, Math.PI * 2); cx.fill();
        });
      }},
      // 19. Подкасты
      { bg: '#AF52DE', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 10;
        cx.beginPath(); cx.arc(96, 84, 44, Math.PI * 0.8, Math.PI * 2.2); cx.stroke();
        cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(96, 84, 16, 0, Math.PI * 2); cx.fill();
        cx.beginPath(); cx.roundRect(84, 104, 24, 40, 10); cx.fill();
      }},
      // 20. Таймер
      { bg: '#30B0C7', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 10;
        cx.beginPath(); cx.arc(96, 104, 44, 0, Math.PI * 2); cx.stroke();
        cx.fillStyle = '#fff'; cx.fillRect(82, 42, 28, 10);
        cx.beginPath(); cx.moveTo(96, 104); cx.lineTo(120, 82); cx.lineWidth = 8; cx.stroke();
      }},
      // 21. Браузер
      { bg: '#0A84FF', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 10;
        cx.beginPath(); cx.arc(96, 96, 54, 0, Math.PI * 2); cx.stroke();
        cx.fillStyle = '#FF3B30';
        cx.beginPath(); cx.moveTo(96, 96); cx.lineTo(128, 64); cx.lineTo(110, 110); cx.closePath(); cx.fill();
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.moveTo(96, 96); cx.lineTo(64, 128); cx.lineTo(82, 82); cx.closePath(); cx.fill();
      }},
      // 22. Почта
      { bg: '#1E88E5', draw: (cx) => {
        cx.fillStyle = '#fff'; cx.beginPath(); cx.roundRect(38, 56, 116, 80, 12); cx.fill();
        cx.strokeStyle = '#1E88E5'; cx.lineWidth = 8; cx.lineJoin = 'round';
        cx.beginPath(); cx.moveTo(42, 60); cx.lineTo(96, 104); cx.lineTo(150, 60); cx.stroke();
      }},
      // 23. Акции
      { bg: '#1C1C1E', draw: (cx) => {
        cx.strokeStyle = '#30D158'; cx.lineWidth = 10; cx.lineCap = 'round'; cx.lineJoin = 'round';
        cx.beginPath(); cx.moveTo(36, 130); cx.lineTo(70, 96); cx.lineTo(98, 112); cx.lineTo(148, 54); cx.stroke();
      }},
      // 24. Напоминания
      { bg: '#FFFFFF', draw: (cx) => {
        const cols = ['#007AFF', '#FF9500', '#FF3B30'];
        cols.forEach((c, i) => {
          const y = 58 + i * 38;
          cx.fillStyle = c; cx.beginPath(); cx.arc(52, y, 10, 0, Math.PI * 2); cx.fill();
          cx.fillStyle = '#C7C7CC'; cx.fillRect(74, y - 4, 76, 8);
        });
      }},
      // 25. Магазин приложений
      { bg: '#007AFF', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 12; cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(96, 48); cx.lineTo(56, 136); cx.moveTo(96, 48); cx.lineTo(136, 136); cx.moveTo(48, 114); cx.lineTo(144, 114); cx.stroke();
      }},
      // 26. Дом
      { bg: '#FFFFFF', draw: (cx) => {
        cx.fillStyle = '#FF9500';
        cx.beginPath(); cx.moveTo(96, 44); cx.lineTo(148, 88); cx.lineTo(136, 88); cx.lineTo(136, 142); cx.lineTo(56, 142); cx.lineTo(56, 88); cx.lineTo(44, 88); cx.closePath(); cx.fill();
      }},
      // 27. Фитнес
      { bg: '#1C1C1E', draw: (cx) => {
        const rings = [['#FF2D55', 52], ['#30D158', 36], ['#0A84FF', 20]];
        rings.forEach(([c, r]) => {
          cx.strokeStyle = c; cx.lineWidth = 10; cx.lineCap = 'round';
          cx.beginPath(); cx.arc(96, 96, r, -Math.PI * 0.5, Math.PI * 1.3); cx.stroke();
        });
      }},
      // 28. Новости
      { bg: '#FFFFFF', draw: (cx) => {
        cx.fillStyle = '#FF2D55'; cx.beginPath(); cx.roundRect(44, 44, 104, 104, 14); cx.fill();
        cx.fillStyle = '#fff'; cx.font = 'bold 64px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
        cx.fillText('N', 96, 98);
      }},
      // 29. Облако
      { bg: '#FFFFFF', draw: (cx) => {
        cx.fillStyle = '#0A84FF';
        cx.beginPath(); cx.arc(96, 86, 30, 0, Math.PI * 2); cx.arc(68, 104, 22, 0, Math.PI * 2); cx.arc(124, 104, 22, 0, Math.PI * 2); cx.fill();
        cx.fillRect(68, 102, 56, 24);
      }},
      // 30. Поиск
      { bg: '#8E8E93', draw: (cx) => {
        cx.strokeStyle = '#fff'; cx.lineWidth = 12; cx.lineCap = 'round';
        cx.beginPath(); cx.arc(86, 86, 34, 0, Math.PI * 2); cx.stroke();
        cx.beginPath(); cx.moveTo(112, 112); cx.lineTo(142, 142); cx.stroke();
      }}
    ];

    function renderPresetAppIcons() {
      const presetAppBox = document.getElementById('presetAppIcons');
      if (!presetAppBox) return;
      presetAppBox.innerHTML = '';
      APP_ICON_PRESETS.forEach((st) => {
        const c = document.createElement('canvas');
        c.width = 192; c.height = 192;
        const cx = c.getContext('2d');
        cx.fillStyle = st.bg;
        cx.fillRect(0, 0, 192, 192);
        st.draw(cx);
        const dataUrl = c.toDataURL('image/png');
        const btn = document.createElement('img');
        btn.src = dataUrl;
        btn.style.cssText = 'width:36px;height:36px;border-radius:9px;cursor:pointer;border:1px solid rgba(0,0,0,0.08);';
        btn.onclick = () => {
          currentAppIcon = dataUrl;
          localStorage.setItem('chat_app_icon', currentAppIcon);
          setImgContent(appIconPreview, currentAppIcon, 'icon');
          updatePWAManifest();
          syncHomeUI();
          if (typeof logUserSession === 'function') logUserSession();
          if (appIconModal && appIconModal.open) appIconModal.close();
        };
        presetAppBox.appendChild(btn);
      });
    }

    if (currentAppIcon) {
      setImgContent(appIconPreview, currentAppIcon, 'icon');
    }
    appIconInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 192;
          canvas.height = 192;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, 192, 192);
          currentAppIcon = canvas.toDataURL('image/png');
          localStorage.setItem('chat_app_icon', currentAppIcon);
          setImgContent(appIconPreview, currentAppIcon, 'icon');
          updatePWAManifest();
          syncHomeUI();
          if (typeof logUserSession === 'function') logUserSession();
          if (appIconModal && appIconModal.open) appIconModal.close();

    document.getElementById('appNameInput').addEventListener('input', (e) => {
      currentAppName = e.target.value.trim() || 'Figax';
      localStorage.setItem('chat_app_name', currentAppName);
      syncHomeUI();
    });
          syncHomeUI();

          // 8 иконок в стиле мессенджеров и утилит (без эмодзи)
      renderPresetAppIcons();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
    updatePWAManifest();

    // 8 иконок в стиле мессенджеров и утилит (без эмодзи)
      renderPresetAppIcons();

    function saveSelectedAvatar(dataUrl) {
      currentAvatar = dataUrl;
      localStorage.setItem('chat_avatar', currentAvatar);
      sessionStorage.setItem('chat_avatar', currentAvatar);
      if (typeof userAvatars !== 'undefined' && currentNickname) {
        userAvatars.set(currentNickname.toLowerCase(), currentAvatar);
      }
      setImgContent(avatarPreview, currentAvatar, 'avatar');
      syncHomeUI();
      if (typeof renderMyDialogs === 'function') renderMyDialogs();
      if (typeof logUserSession === 'function') logUserSession();
    }

    // 20 готовых примеров аватарок
    const presetColors = [
      '#FF3B30', '#FF9500', '#34C759', '#007AFF', '#5856D6',
      '#AF52DE', '#FF2D55', '#00C7BE', '#FFCC00', '#30B0C7',
      '#32ADE6', '#A2845E', '#636366', '#FF6B6B', '#4ECDC4',
      '#45B7D1', '#96CEB4', '#FFEEAD', '#D4A5A5', '#9B59B6'
    ];
    const presetIcons = [
      '🦊', '🐱', '🐼', '🦁', '🐸',
      '🦉', '🐙', '🦄', '🐶', '🐨',
      '🐯', '🐵', '🐧', '🐝', '🦋',
      '🐢', '🐳', '🦩', '🦖', '🤖'
    ];
    const presetBox = document.getElementById('presetAvatars');
    presetColors.forEach((col, i) => {
      const c = document.createElement('canvas');
      c.width = 96; c.height = 96;
      const cx = c.getContext('2d');
      cx.fillStyle = col;
      cx.fillRect(0, 0, 96, 96);
      cx.font = '48px sans-serif';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText(presetIcons[i], 48, 52);
      const dataUrl = c.toDataURL('image/png');
      const btn = document.createElement('img');
      btn.src = dataUrl;
      btn.style.cssText = 'width:44px;height:44px;border-radius:50%;cursor:pointer;border:2px solid transparent;';
      btn.onclick = () => {
        saveSelectedAvatar(dataUrl);
        if (avatarModal && avatarModal.open) avatarModal.close();
      };
      presetBox.appendChild(btn);
    });

    // Сжатие и сохранение аватара (96x96)
    const avatarInput = document.getElementById('avatarInput');
    const avatarPreview = document.getElementById('avatarPreview');
    const avatarModal = document.getElementById('avatarModal');
    document.getElementById('avatarBtn').addEventListener('click', () => avatarInput.click());
    document.getElementById('avatarPresetsBtn').addEventListener('click', () => {
      if (avatarModal) avatarModal.showModal();
    });
    document.getElementById('avatarModalClose').addEventListener('click', () => avatarModal.close());
    avatarModal.addEventListener('click', (e) => {
      if (e.target === avatarModal) avatarModal.close();
    });

    if (currentAvatar) {
      setImgContent(avatarPreview, currentAvatar, 'avatar');
    }

    avatarInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const size = 96;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          saveSelectedAvatar(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    const loginScreen = document.getElementById('loginScreen');
    const searchScreen = document.getElementById('searchScreen');
    const chatScreen = document.getElementById('chatScreen');
    const nicknameInput = document.getElementById('nicknameInput');
    const cityInput = document.getElementById('cityInput');
    const partnerInput = document.getElementById('partnerInput');
    const searchStatus = document.getElementById('searchStatus');
    const messagesList = document.getElementById('messagesList');
    const msgInput = document.getElementById('msgInput');
    const fileInput = document.getElementById('fileInput');
    const previewBar = document.getElementById('previewBar');
    const sendBtn = document.getElementById('sendBtn');

