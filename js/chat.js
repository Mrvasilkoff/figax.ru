    async function initiateChatInvite(partnerNick) {
      if (!partnerNick) return;
      if (db && typeof db.rpc === 'function') {
        try {
          const { data: info, error } = await db.rpc('request_chat_invite', { partner_nick: partnerNick });
          if (!error && info && info.status === 'accepted') {
            inviteStatus.set(partnerNick.toLowerCase(), 'accepted');
            renderDialogsList();
            searchStatus.textContent = '';
            startPrivateChat(partnerNick);
            return;
          }
        } catch (_) { }
      }
      if (typeof sendInboxSignal === 'function') {
        sendInboxSignal(partnerNick, 'chat_invite', { from: currentNickname, to: partnerNick });
      }
      inviteStatus.set(partnerNick.toLowerCase(), 'pending');
      renderDialogsList();
      searchStatus.style.color = '#007aff';
      searchStatus.textContent = `Ожидание ответа от @${partnerNick}...`;
    }

    async function findAndStartChat() {
      const target = partnerInput.value.trim();
      searchStatus.textContent = '';
      if (!target) {
        searchStatus.style.color = '#ff3b30';
        searchStatus.textContent = 'Введите имя собеседника';
        return;
      }
      if (target.toLowerCase() === currentNickname.toLowerCase()) {
        searchStatus.style.color = '#ff3b30';
        searchStatus.textContent = 'Нельзя начать чат с самим собой';
        return;
      }

      const state = presenceChannel ? presenceChannel.presenceState() : {};
      let matchedNick = null;
      for (const key of Object.keys(state)) {
        for (const entry of state[key]) {
          if (entry.nickname && entry.nickname.toLowerCase() === target.toLowerCase()) {
            matchedNick = entry.nickname;
            break;
          }
        }
        if (matchedNick) break;
      }

      if (matchedNick) {
        await initiateChatInvite(matchedNick);
        return;
      }

      if (typeof loadRegisteredUsers === 'function') {
        await loadRegisteredUsers(registeredUsers.length === 0);
      }
      const offlineMatch = (typeof registeredUsers !== 'undefined' ? registeredUsers : [])
        .find(u => u.nickname && u.nickname.toLowerCase() === target.toLowerCase());
      if (offlineMatch) {
        await initiateChatInvite(offlineMatch.nickname);
        return;
      }

      searchStatus.style.color = '#ff3b30';
      searchStatus.textContent = `Пользователь «${target}» не найден`;
    }

    partnerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') findAndStartChat();
    });

    async function startPrivateChat(partnerNick) {
      if (roomChannel) {
        db.removeChannel(roomChannel);
        roomChannel = null;
      }

      currentPartner = partnerNick;
      currentRoomId = null;
      unreadByUser.delete(partnerNick.toLowerCase());
      lastRenderedDate = '';
      addMyDialog(partnerNick);
      messagesList.innerHTML = '';
      document.getElementById('chatTitle').textContent = `@${partnerNick}`;
      updatePartnerStatus();
      if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers(true);
      homeScreen.style.display = 'none';
      chatScreen.style.display = 'flex';

      let roomName = getActiveRoomKey(partnerNick);
      let channelTopic = roomName;
      if (db && typeof db.rpc === 'function') {
        try {
          const { data: info, error } = await db.rpc('get_room_info', { partner_nick: partnerNick });
          if (!error && info && info.room_id) {
            roomName = info.room_id;
            channelTopic = info.channel_token || info.room_id;
          }
        } catch (_) { }
      }
      if (currentPartner !== partnerNick) return;
      currentRoomId = roomName;

      const savedHistory = JSON.parse(sessionStorage.getItem('hist_' + roomName) || '[]');
      if (savedHistory.length > 0) {
        savedHistory.forEach(m => renderMessage(m, false));
      } else {
        messagesList.innerHTML = '<div class="skeleton skeleton-msg"></div><div class="skeleton skeleton-msg" style="align-self:flex-end;width:50%;"></div><div class="skeleton skeleton-msg" style="width:70%;"></div>';
      }

      const liveBuffer = [];
      let dbLoaded = false;

      db.from('messages').select('*').eq('room_id', roomName).neq('is_deleted', true).order('created_at', { ascending: true }).then(({ data, error }) => {
        if (currentPartner !== partnerNick) return;
        dbLoaded = true;
        messagesList.querySelectorAll('.skeleton-msg').forEach(el => el.remove());
        if (!error && Array.isArray(data)) {
          messagesList.innerHTML = '';
          lastRenderedDate = '';
          data.forEach(m => renderMessage(m, false));
          sessionStorage.setItem('hist_' + roomName, JSON.stringify(data));
          liveBuffer.forEach(m => renderMessage(m, true));
        }
      }).catch(() => {
        dbLoaded = true;
        messagesList.querySelectorAll('.skeleton-msg').forEach(el => el.remove());
      });

      if (partnerNick.toLowerCase() === 'анна' && !savedHistory.some(m => m.id && String(m.id).startsWith('demo-anna-'))) {
        setTimeout(() => {
          if (currentPartner && currentPartner.toLowerCase() === 'анна') {
            renderMessage({
              id: `demo-anna-${Date.now()}`,
              nickname: 'Анна',
              avatar_url: null,
              content: 'Привет! Посмотри это фото 😊',
              image_url: 'https://picsum.photos/400/300',
              created_at: new Date().toISOString()
            });
          }
        }, 900);
      }
      roomChannel = db.channel(channelTopic, {
        config: { broadcast: { self: true } }
      });

      const pendingReadIds = new Set();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && roomChannel && pendingReadIds.size > 0) {
          pendingReadIds.forEach(msgId => {
            roomChannel.send({ type: 'broadcast', event: 'read_receipt', payload: { msgId } });
          });
          pendingReadIds.clear();
        }
      });

      roomChannel
        .on('broadcast', { event: 'message' }, ({ payload }) => {
          if (!dbLoaded) liveBuffer.push(payload);
          renderMessage(payload);
          if (payload.nickname !== currentNickname) {
            if (!document.hidden) {
              roomChannel.send({ type: 'broadcast', event: 'read_receipt', payload: { msgId: payload.id } });
            } else {
              pendingReadIds.add(payload.id);
              unreadCount++;
              document.title = `(${unreadCount}) Новое сообщение`;
              playNotifySound();
              showBrowserNotify(`@${payload.nickname}`, payload.content || 'Отправил(а) медиафайл');
            }
          }
        })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload && payload.from && payload.from !== currentNickname) {
            const sub = document.getElementById('chatSubtitle');
            if (sub) {
              sub.textContent = 'печатает…';
              sub.className = 'chat-subtitle online';
              clearTimeout(window._typingResetTimer);
              window._typingResetTimer = setTimeout(updatePartnerStatus, 2500);
            }
          }
        })
        .on('broadcast', { event: 'read_receipt' }, ({ payload }) => {
          const tick = document.querySelector(`#msg-${payload.msgId} .read-tick`);
          if (tick) {
            tick.textContent = '✓✓';
            tick.classList.add('read');
          }
        })
        .on('broadcast', { event: 'reaction' }, ({ payload }) => {
          const box = document.querySelector(`#msg-${payload.msgId} .msg-reactions`);
          if (!box) return;
          let pill = box.querySelector(`[data-emoji="${payload.emoji}"]`);
          if (!pill) {
            pill = document.createElement('span');
            pill.className = 'reaction-pill';
            pill.dataset.emoji = payload.emoji;
            pill.dataset.count = '1';
            pill.textContent = `${payload.emoji} 1`;
            box.appendChild(pill);
          } else {
            const c = Number(pill.dataset.count || 1) + 1;
            pill.dataset.count = String(c);
            pill.textContent = `${payload.emoji} ${c}`;
          }
        })
        .on('broadcast', { event: 'delete_msg' }, ({ payload }) => {
          const el = document.getElementById(`msg-${payload.msgId}`);
          if (el) el.remove();
        })
        .on('broadcast', { event: 'edit_msg' }, ({ payload }) => {
          const textEl = document.querySelector(`#msg-${payload.msgId} .msg-text`);
          if (textEl) textEl.textContent = `${payload.content} (ред.)`;
        })
        .on('broadcast', { event: 'webrtc_offer' }, async ({ payload }) => {
          if (payload.from === currentNickname) return;
          if ((payload.isVideo && blockVideoCalls) || (!payload.isVideo && blockAudioCalls)) {
            roomChannel.send({ type: 'broadcast', event: 'webrtc_hangup', payload: { from: currentNickname } });
            return;
          }
          if (!confirm(`Входящий ${payload.isVideo ? 'видео' : 'аудио'}звонок от @${payload.from}. Принять?`)) {
            roomChannel.send({ type: 'broadcast', event: 'webrtc_hangup', payload: { from: currentNickname } });
            return;
          }
          await setupPeer(payload.isVideo, false);
          await peerConn.setRemoteDescription(new RTCSessionDescription(payload.offer));
          const answer = await peerConn.createAnswer();
          await peerConn.setLocalDescription(answer);
          roomChannel.send({ type: 'broadcast', event: 'webrtc_answer', payload: { from: currentNickname, answer } });
        })
        .on('broadcast', { event: 'webrtc_answer' }, async ({ payload }) => {
          if (payload.from === currentNickname || !peerConn) return;
          await peerConn.setRemoteDescription(new RTCSessionDescription(payload.answer));
          document.getElementById('callStatusText').textContent = 'Разговор';
        })
        .on('broadcast', { event: 'webrtc_ice' }, async ({ payload }) => {
          if (payload.from === currentNickname || !peerConn) return;
          try { await peerConn.addIceCandidate(new RTCIceCandidate(payload.candidate)); } catch (_) { }
        })
        .on('broadcast', { event: 'webrtc_hangup' }, ({ payload }) => {
          if (payload.from === currentNickname) return;
          endCallUI();
        })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (!payload || payload.nickname === currentNickname) return;
          const sub = document.getElementById('chatSubtitle');
          sub.textContent = 'печатает...';
          sub.className = 'chat-subtitle typing';
          clearTimeout(typingTimeout);
          typingTimeout = setTimeout(updatePartnerStatus, 2000);
        })
        .subscribe();

      msgInput.focus();
    }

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

    msgInput.addEventListener('input', () => {
      if (!roomChannel) return;
      const now = Date.now();
      if (now - lastTypingSent > 1200) {
        lastTypingSent = now;
        roomChannel.send({
          type: 'broadcast',
          event: 'typing',
          payload: { nickname: currentNickname }
        });
      }
    });

    document.getElementById('backToSearchBtn').addEventListener('click', () => {
      if (roomChannel) {
        db.removeChannel(roomChannel);
        roomChannel = null;
      }
      currentPartner = null;
      chatScreen.style.display = 'none';
      homeScreen.style.display = 'block';
      searchStatus.textContent = '';
    });

    // Панель основных эмодзи
    const basicEmojis = ['😀', '😂', '😍', '🥰', '😎', '😭', '😡', '👍', '👎', '❤️', '🔥', '🎉', '👏', '🙏', '🤝', '👀', '💀', '🤔', '🥳', '💯'];
    const emojiPicker = document.getElementById('emojiPicker');
    basicEmojis.forEach(em => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emoji-item';
      btn.textContent = em;
      btn.onclick = () => {
        msgInput.value += em;
        msgInput.focus();
      };
      emojiPicker.appendChild(btn);
    });
    document.getElementById('emojiBtn').addEventListener('click', () => {
      emojiPicker.classList.toggle('open');
    });

    function renderProfileGallery() {
      const grid = document.getElementById('profileGalleryGrid');
      if (!grid) return;
      grid.innerHTML = '';
      myGallery.forEach((item, idx) => {
        const box = document.createElement('div');
        box.className = 'gallery-thumb';
        if (item.type === 'video') {
          const v = document.createElement('video');
          v.src = item.url;
          if (typeof refreshMediaUrlIfNeeded === 'function') {
            refreshMediaUrlIfNeeded(item.url).then(u => { if (u && v.src !== u) { v.src = u; item.url = u; } });
          }
          box.appendChild(v);
        } else {
          const im = document.createElement('img');
          im.src = item.url;
          if (typeof refreshMediaUrlIfNeeded === 'function') {
            refreshMediaUrlIfNeeded(item.url).then(u => { if (u && im.src !== u) { im.src = u; item.url = u; } });
          }
          box.appendChild(im);
        }
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'gallery-del';
        del.textContent = '✕';
        del.onclick = (e) => {
          e.stopPropagation();
          myGallery.splice(idx, 1);
          const serialized = JSON.stringify(myGallery);
          localStorage.setItem('my_gallery', serialized);
          sessionStorage.setItem('my_gallery', serialized);
          renderProfileGallery();
          if (typeof logUserSession === 'function') logUserSession();
        };
        box.appendChild(del);
        grid.appendChild(box);
      });
    }
    renderProfileGallery();

    document.getElementById('addGalleryBtn').addEventListener('click', () => {
      const gi = document.getElementById('galleryInput');
      gi.accept = 'image/*';
      gi.click();
    });
    const addGalleryVideoBtn = document.getElementById('addGalleryVideoBtn');
    if (addGalleryVideoBtn) {
      addGalleryVideoBtn.addEventListener('click', () => {
        const gi = document.getElementById('galleryInput');
        gi.accept = 'video/*';
        gi.click();
      });
    }

    document.getElementById('galleryInput').addEventListener('change', async (e) => {
      let file = e.target.files[0];
      if (!file) return;
      const isVideo = file.type.startsWith('video/');
      if (!isVideo && typeof compressImageFile === 'function') {
        file = await compressImageFile(file);
      }
      const btn = document.getElementById('addGalleryBtn');
      if (file.size > 10 * 1024 * 1024) {
        alert('Файл слишком большой. Максимальный размер — 10 МБ.');
        e.target.value = '';
        return;
      }
      if (isVideo && typeof checkVideoDuration === 'function' && !(await checkVideoDuration(file, 30))) {
        alert('Максимальная длительность видео — 30 секунд');
        e.target.value = '';
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Загрузка...';
      const grid = document.getElementById('profileGalleryGrid');
      const skel = document.createElement('div');
      skel.className = 'gallery-thumb skeleton';
      if (grid) grid.prepend(skel);
      try {
        const ext = (file.name && file.name.includes('.') ? file.name.split('.').pop() : '') || (isVideo ? 'mp4' : 'jpg');
        const fileName = `${getUserStorageFolder()}/gallery/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
        const { error: uploadError } = await db.storage.from('chat-photos').upload(fileName, file);
        if (uploadError) throw uploadError;
        const mediaUrl = await getChatMediaUrl(fileName);
        myGallery.unshift({ url: mediaUrl, type: isVideo ? 'video' : 'image', name: file.name });
        const serialized = JSON.stringify(myGallery);
        localStorage.setItem('my_gallery', serialized);
        sessionStorage.setItem('my_gallery', serialized);
        renderProfileGallery();
        if (typeof logUserSession === 'function') logUserSession();
      } catch (err) {
        alert('Ошибка загрузки: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '+ Фото';
        e.target.value = '';
      }
    });

    const chatGalleryPicker = document.getElementById('chatGalleryPicker');
    document.getElementById('galleryPickBtn').addEventListener('click', () => {
      attachMenu.classList.remove('open');
      emojiPicker.classList.remove('open');
      if (chatGalleryPicker.classList.contains('open')) {
        chatGalleryPicker.classList.remove('open');
        return;
      }
      chatGalleryPicker.innerHTML = '';
      if (myGallery.length === 0) {
        const empty = document.createElement('span');
        empty.style.fontSize = '13px';
        empty.style.color = '#8e8e93';
        empty.textContent = 'Галерея пуста — загрузите фото или видео в профиле';
        chatGalleryPicker.appendChild(empty);
        clearTimeout(chatGalleryPicker._hideTimer);
        chatGalleryPicker._hideTimer = setTimeout(() => {
          chatGalleryPicker.classList.remove('open');
        }, 3000);
      } else {
        myGallery.forEach(item => {
          const thumb = document.createElement('div');
          thumb.className = 'gallery-thumb';
          thumb.style.width = '56px';
          if (item.type === 'video') {
            const v = document.createElement('video');
            v.src = item.url;
            thumb.appendChild(v);
          } else {
            const im = document.createElement('img');
            im.src = item.url;
            thumb.appendChild(im);
          }
          thumb.onclick = async () => {
            chatGalleryPicker.classList.remove('open');
            if (!roomChannel) return;
            await roomChannel.send({
              type: 'broadcast',
              event: 'message',
              payload: {
                id: `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
                nickname: currentNickname,
                avatar_url: currentAvatar || null,
                content: null,
                image_url: item.type === 'image' ? item.url : null,
                video_url: item.type === 'video' ? item.url : null,
                created_at: new Date().toISOString()
              }
            });
          };
          chatGalleryPicker.appendChild(thumb);
        });
      }
      chatGalleryPicker.classList.add('open');
    });

    // Выбор фото или видео
    const attachMenu = document.getElementById('attachMenu');
    document.getElementById('attachBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      attachMenu.classList.toggle('open');
    });
    document.getElementById('attachUploadBtn').addEventListener('click', () => {
      attachMenu.classList.remove('open');
      fileInput.accept = 'image/*';
      fileInput.removeAttribute('capture');
      fileInput.click();
    });
    const attachVideoBtn = document.getElementById('attachVideoBtn');
    if (attachVideoBtn) {
      attachVideoBtn.addEventListener('click', () => {
        attachMenu.classList.remove('open');
        fileInput.accept = 'video/*';
        fileInput.removeAttribute('capture');
        fileInput.click();
      });
    }
    const attachCameraBtn = document.getElementById('attachCameraBtn');
    if (attachCameraBtn) {
      attachCameraBtn.addEventListener('click', () => {
        attachMenu.classList.remove('open');
        fileInput.accept = 'image/*';
        fileInput.setAttribute('capture', 'environment');
        fileInput.click();
      });
    }
    document.getElementById('voiceBtn').addEventListener('click', () => attachMenu.classList.remove('open'));
    document.getElementById('emojiBtn').addEventListener('click', () => attachMenu.classList.remove('open'));
    document.addEventListener('click', (e) => {
      if (attachMenu.classList.contains('open') && !attachMenu.contains(e.target) && !e.target.closest('#attachBtn')) {
        attachMenu.classList.remove('open');
      }
    });

    fileInput.addEventListener('change', async (e) => {
      let file = e.target.files[0];
      if (!file) return;
      const isVideo = file.type.startsWith('video/');
      if (!isVideo && typeof compressImageFile === 'function') {
        file = await compressImageFile(file);
      }
      const maxSize = isVideo ? 25 * 1024 * 1024 : 5 * 1024 * 1024;
      if (file.size > maxSize) {
        alert(isVideo ? 'Максимальный размер видео — 25 МБ' : 'Максимальный размер фото — 5 МБ');
        fileInput.value = '';
        return;
      }
      let videoDur = null;
      if (isVideo && typeof getVideoDuration === 'function') {
        videoDur = await getVideoDuration(file);
        if (videoDur !== null && videoDur > 30) {
          alert(`Видео слишком длинное (${Math.round(videoDur)} сек). Максимум — 30 секунд.`);
          fileInput.value = '';
          return;
        }
      }
      selectedFile = file;
      const sizeMb = (file.size / 1048576).toFixed(1);
      const previewImg = document.getElementById('previewImg');
      if (isVideo) {
        previewImg.style.display = 'none';
        const durLabel = videoDur !== null ? `${Math.round(videoDur)}с / 30с · ` : 'до 30с · ';
        document.getElementById('previewName').textContent = `🎬 ${file.name} (${durLabel}${sizeMb} / 25 МБ)`;
      } else {
        previewImg.style.display = 'block';
        previewImg.src = URL.createObjectURL(file);
        document.getElementById('previewName').textContent = `${file.name} (${sizeMb} / 5 МБ)`;
      }
      previewBar.style.display = 'flex';
    });

    function clearFile() {
      selectedFile = null;
      fileInput.value = '';
      previewBar.style.display = 'none';
    }
    document.getElementById('removeFileBtn').addEventListener('click', clearFile);

    // Отрисовка одного сообщения (с защитой от XSS через textContent)
    function renderMessage(msg, save = true) {
      if (msg.is_deleted) return;
      const cid = msg.client_id || (msg.id && !/^\d+$/.test(String(msg.id)) ? String(msg.id) : '');
      if (
        document.getElementById(`msg-${msg.id}`) ||
        (msg.client_id && document.getElementById(`msg-${msg.client_id}`)) ||
        (cid && messagesList.querySelector(`[data-client-id="${cid}"]`))
      ) return;
      if (currentPartner && typeof dialogMeta !== 'undefined') {
        const preview = msg.content || (msg.image_url ? '📷 Фото' : msg.video_url ? '🎬 Видео' : msg.audio_url ? '🎤 Голосовое' : '');
        dialogMeta.set(currentPartner.toLowerCase(), {
          lastContent: preview,
          lastAt: msg.created_at || new Date().toISOString(),
          lastSender: msg.nickname || ''
        });
        if (typeof renderMyDialogs === 'function') renderMyDialogs();
      }
      if (save && currentPartner) {
        const roomName = getActiveRoomKey();
        const hist = JSON.parse(sessionStorage.getItem('hist_' + roomName) || '[]');
        hist.push(msg);
        sessionStorage.setItem('hist_' + roomName, JSON.stringify(hist));
      }

      const msgDate = new Date(msg.created_at || Date.now());
      const dateKey = msgDate.toDateString();
      if (dateKey !== lastRenderedDate) {
        lastRenderedDate = dateKey;
        const today = new Date().toDateString();
        const yesterday = new Date(Date.now() - 86400000).toDateString();
        const divEl = document.createElement('div');
        divEl.className = 'date-divider';
        divEl.textContent = dateKey === today
          ? 'Сегодня'
          : dateKey === yesterday
            ? 'Вчера'
            : msgDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
        messagesList.appendChild(divEl);
      }

      const isMine = msg.nickname === currentNickname;
      const row = document.createElement('div');
      row.id = `msg-${msg.id}`;
      if (cid) row.dataset.clientId = cid;
      row.className = `msg-row ${isMine ? 'mine' : 'other'}`;

      const avatarEl = document.createElement('div');
      avatarEl.className = 'msg-avatar';
      setAvatarElement(avatarEl, msg.nickname, msg.avatar_url || '');
      row.appendChild(avatarEl);

      const div = document.createElement('div');
      const isMediaOnly = (msg.image_url || msg.video_url) && !msg.content && !msg.audio_url;
      div.className = `msg ${isMine ? 'mine' : 'other'}${isMediaOnly ? ' media-only' : ''}`;

      const nickEl = document.createElement('div');
      nickEl.className = 'nick';
      nickEl.textContent = msg.nickname;
      div.appendChild(nickEl);

      if (msg.image_url) {
        const wrap = document.createElement('div');
        const shouldBlur = localStorage.getItem('blur_photos') !== 'false';
        wrap.className = shouldBlur ? 'protected-photo' : 'protected-photo revealed';

        const img = document.createElement('img');
        img.src = msg.image_url;
        img.alt = 'Фото';
        img.draggable = false;
        if (typeof refreshMediaUrlIfNeeded === 'function') {
          refreshMediaUrlIfNeeded(msg.image_url).then(u => { if (u && img.src !== u) img.src = u; });
        }
        wrap.appendChild(img);

        const overlay = document.createElement('div');
        overlay.className = 'protected-overlay';
        overlay.textContent = 'Удерживайте для просмотра';
        wrap.appendChild(overlay);

        const reveal = (e) => {
          e.preventDefault();
          wrap.classList.add('revealed');
        };
        const hide = () => wrap.classList.remove('revealed');

        wrap.addEventListener('pointerdown', reveal);
        wrap.addEventListener('pointerup', hide);
        wrap.addEventListener('pointerleave', hide);
        wrap.addEventListener('pointercancel', hide);
        wrap.addEventListener('contextmenu', (e) => e.preventDefault());

        div.appendChild(wrap);
      }

      if (msg.video_url) {
        const wrap = document.createElement('div');
        wrap.className = 'protected-photo';

        const vid = document.createElement('video');
        vid.src = msg.video_url;
        vid.playsInline = true;
        vid.loop = true;
        if (typeof refreshMediaUrlIfNeeded === 'function') {
          refreshMediaUrlIfNeeded(msg.video_url).then(u => { if (u && vid.src !== u) vid.src = u; });
        }
        wrap.appendChild(vid);

        const overlay = document.createElement('div');
        overlay.className = 'protected-overlay';
        overlay.textContent = 'Удерживайте для просмотра';
        wrap.appendChild(overlay);

        const reveal = (e) => {
          e.preventDefault();
          wrap.classList.add('revealed');
          vid.play().catch(() => { });
        };
        const hide = () => {
          wrap.classList.remove('revealed');
          vid.pause();
        };

        wrap.addEventListener('pointerdown', reveal);
        wrap.addEventListener('pointerup', hide);
        wrap.addEventListener('pointerleave', hide);
        wrap.addEventListener('pointercancel', hide);
        wrap.addEventListener('contextmenu', (e) => e.preventDefault());

        div.appendChild(wrap);
      }

      if (msg.reply_to) {
        const quote = document.createElement('div');
        quote.className = 'reply-quote';
        quote.textContent = `↩ @${msg.reply_to.nickname}: ${msg.reply_to.text || 'Медиа'}`;
        div.appendChild(quote);
      }

      if (msg.audio_url) {
        const aud = document.createElement('audio');
        aud.src = msg.audio_url;
        aud.controls = true;
        if (typeof refreshMediaUrlIfNeeded === 'function') {
          refreshMediaUrlIfNeeded(msg.audio_url).then(u => { if (u && aud.src !== u) aud.src = u; });
        }
        div.appendChild(aud);
      }

      if (msg.content) {
        const textEl = document.createElement('div');
        textEl.className = 'msg-text';
        textEl.textContent = msg.edited ? `${msg.content} (ред.)` : msg.content;
        div.appendChild(textEl);
      }

      const timeEl = document.createElement('div');
      timeEl.className = 'time';
      const date = new Date(msg.created_at);
      timeEl.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (isMine) {
        const tick = document.createElement('span');
        tick.className = 'read-tick';
        tick.textContent = '✓';
        timeEl.appendChild(tick);
      }
      div.appendChild(timeEl);

      const reactBox = document.createElement('div');
      reactBox.className = 'msg-reactions';
      div.appendChild(reactBox);

      const actions = document.createElement('div');
      actions.className = 'msg-actions';
      ['❤️', '👍', '🔥', '😂'].forEach(em => {
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = 'msg-action-btn';
        rb.textContent = em;
        rb.onclick = () => {
          if (roomChannel) {
            roomChannel.send({ type: 'broadcast', event: 'reaction', payload: { msgId: msg.id, emoji: em } });
          }
        };
        actions.appendChild(rb);
      });
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'msg-action-btn';
      replyBtn.title = 'Ответить';
      replyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>';
      replyBtn.onclick = () => {
        replyTo = { id: msg.id, nickname: msg.nickname, text: msg.content || '' };
        document.getElementById('replyBarText').textContent = `Ответ для @${msg.nickname}: ${replyTo.text || 'Медиа'}`;
        document.getElementById('replyBar').style.display = 'flex';
        msgInput.focus();
      };
      actions.appendChild(replyBtn);
      if (isMine && msg.content) {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'msg-action-btn';
        editBtn.title = 'Редактировать';
        editBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
        editBtn.onclick = () => {
          editingMsgId = msg.id;
          msgInput.value = msg.content;
          document.getElementById('replyBarText').textContent = 'Редактирование сообщения';
          document.getElementById('replyBar').style.display = 'flex';
          msgInput.focus();
        };
        actions.appendChild(editBtn);
      }
      if (isMine) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'msg-action-btn';
        delBtn.title = 'Удалить';
        delBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
        delBtn.onclick = async () => {
          row.remove();
          if (currentPartner) {
            const rn = getActiveRoomKey();
            const hist = JSON.parse(sessionStorage.getItem('hist_' + rn) || '[]').filter(m => m.id !== msg.id);
            sessionStorage.setItem('hist_' + rn, JSON.stringify(hist));
          }
          if (roomChannel) {
            roomChannel.send({ type: 'broadcast', event: 'delete_msg', payload: { msgId: msg.id } });
          }
          try {
            const col = /^\d+$/.test(String(msg.id)) ? 'id' : 'client_id';
            await db.from('messages').update({ is_deleted: true, deleted_at: new Date().toISOString() }).eq(col, msg.id);
          } catch (_) { }
          if (typeof logAction === 'function') {
            logAction('delete_message', { msgId: msg.id });
          }
        };
        actions.appendChild(delBtn);
      }
      div.appendChild(actions);

      row.appendChild(div);
      messagesList.appendChild(row);
      messagesList.scrollTop = messagesList.scrollHeight;
    }

    document.getElementById('cancelReplyBtn').addEventListener('click', () => {
      replyTo = null;
      editingMsgId = null;
      document.getElementById('replyBar').style.display = 'none';
    });

    // Групповые чаты
    document.getElementById('createGroupBtn').addEventListener('click', () => {
      const name = prompt('Название группового чата:');
      if (!name || !name.trim()) return;
      const groupId = `group:${Date.now().toString(36)}`;
      startPrivateChat(groupId);
      document.getElementById('chatTitle').textContent = name.trim();
      document.getElementById('copyGroupLinkBtn').style.display = 'block';
    });

    document.getElementById('copyGroupLinkBtn').addEventListener('click', () => {
      if (!currentPartner) return;
      const url = `${location.origin}${location.pathname}?group=${encodeURIComponent(currentPartner)}`;
      navigator.clipboard?.writeText(url);
      alert('Ссылка-приглашение скопирована:\n' + url);
    });

    const urlGroup = new URLSearchParams(location.search).get('group');
    if (urlGroup) {
      setTimeout(() => {
        startPrivateChat(urlGroup);
        document.getElementById('copyGroupLinkBtn').style.display = 'block';
      }, 300);
    }

    // Аудио и видеозвонки (WebRTC)
