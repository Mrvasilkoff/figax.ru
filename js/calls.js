    async function setupPeer(isVideo, isCaller) {
      document.getElementById('callModal').style.display = 'flex';
      document.getElementById('callStatusText').textContent = isCaller ? 'Вызов...' : 'Подключение...';
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
      document.getElementById('localVideo').srcObject = localStream;
      peerConn = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      localStream.getTracks().forEach(t => peerConn.addTrack(t, localStream));
      peerConn.ontrack = (e) => {
        document.getElementById('remoteVideo').srcObject = e.streams[0];
        document.getElementById('callStatusText').textContent = 'Разговор';
      };
      peerConn.onicecandidate = (e) => {
        if (e.candidate && roomChannel) {
          roomChannel.send({ type: 'broadcast', event: 'webrtc_ice', payload: { from: currentNickname, candidate: e.candidate } });
        }
      };
    }

    let videoCallTimer = null;

    async function startCall(isVideo) {
      if (!roomChannel) return;
      if ((isVideo && blockVideoCalls) || (!isVideo && blockAudioCalls)) {
        alert('Звонки этого типа отключены в ваших настройках');
        return;
      }
      try {
        await setupPeer(isVideo, true);
        const offer = await peerConn.createOffer();
        await peerConn.setLocalDescription(offer);
        roomChannel.send({ type: 'broadcast', event: 'webrtc_offer', payload: { from: currentNickname, isVideo, offer } });
        if (isVideo) {
          if (videoCallTimer) clearTimeout(videoCallTimer);
          videoCallTimer = setTimeout(() => {
            if (roomChannel) roomChannel.send({ type: 'broadcast', event: 'webrtc_hangup', payload: { from: currentNickname } });
            endCallUI();
            alert('Время видеозвонка (5 минут) истекло');
          }, 5 * 60 * 1000);
        }
      } catch (err) {
        alert('Не удалось начать звонок: ' + err.message);
        endCallUI();
      }
    }

    function endCallUI() {
      if (videoCallTimer) { clearTimeout(videoCallTimer); videoCallTimer = null; }
      if (peerConn) { peerConn.close(); peerConn = null; }
      if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
      document.getElementById('remoteVideo').srcObject = null;
      document.getElementById('localVideo').srcObject = null;
      document.getElementById('callModal').style.display = 'none';
    }

    document.getElementById('audioCallBtn').addEventListener('click', () => startCall(false));
    document.getElementById('videoCallBtn').addEventListener('click', () => startCall(true));
    document.getElementById('hangupBtn').addEventListener('click', () => {
      if (roomChannel) roomChannel.send({ type: 'broadcast', event: 'webrtc_hangup', payload: { from: currentNickname } });
      endCallUI();
    });

    // Кнопка «Вниз»
    const scrollBottomBtn = document.getElementById('scrollBottomBtn');
    messagesList.addEventListener('scroll', () => {
      const dist = messagesList.scrollHeight - messagesList.scrollTop - messagesList.clientHeight;
      scrollBottomBtn.style.display = dist > 120 ? 'flex' : 'none';
    });
    scrollBottomBtn.addEventListener('click', () => {
      messagesList.scrollTo({ top: messagesList.scrollHeight, behavior: 'smooth' });
    });

    // Поиск по сообщениям
    const chatSearchBar = document.getElementById('chatSearchBar');
    const chatSearchInput = document.getElementById('chatSearchInput');
    document.getElementById('chatSearchBtn').addEventListener('click', () => {
      const open = chatSearchBar.style.display === 'flex';
      chatSearchBar.style.display = open ? 'none' : 'flex';
      if (!open) chatSearchInput.focus();
      else {
        chatSearchInput.value = '';
        document.querySelectorAll('#messagesList .msg-row').forEach(r => r.style.display = 'flex');
      }
    });
    document.getElementById('closeChatSearchBtn').addEventListener('click', () => {
      chatSearchBar.style.display = 'none';
      chatSearchInput.value = '';
      document.querySelectorAll('#messagesList .msg-row').forEach(r => r.style.display = 'flex');
    });
    chatSearchInput.addEventListener('input', () => {
      const q = chatSearchInput.value.trim().toLowerCase();
      document.querySelectorAll('#messagesList .msg-row').forEach(r => {
        r.style.display = !q || r.textContent.toLowerCase().includes(q) ? 'flex' : 'none';
      });
    });

    // Меню чата (⋮)
    const chatDropdown = document.getElementById('chatDropdown');
    document.getElementById('chatMenuBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      chatDropdown.style.display = chatDropdown.style.display === 'block' ? 'none' : 'block';
    });
    document.addEventListener('click', () => { chatDropdown.style.display = 'none'; });
    document.getElementById('clearHistoryBtn').addEventListener('click', () => {
      if (!currentPartner) return;
      const rn = getActiveRoomKey();
      sessionStorage.removeItem('hist_' + rn);
      messagesList.innerHTML = '';
      lastRenderedDate = '';
    });
    document.getElementById('blockUserBtn').addEventListener('click', () => {
      if (!currentPartner) return;
      if (!blockedUsers.some(b => b.toLowerCase() === currentPartner.toLowerCase())) {
        blockedUsers.push(currentPartner);
        const serialized = JSON.stringify(blockedUsers);
        localStorage.setItem('blocked_users', serialized);
        sessionStorage.setItem('blocked_users', serialized);
        if (typeof logUserSession === 'function') logUserSession();
      }
      document.getElementById('deleteDialogBtn').click();
      renderDialogsList();
    });

    document.getElementById('deleteDialogBtn').addEventListener('click', () => {
      if (!currentPartner) return;
      const rn = getActiveRoomKey();
      sessionStorage.removeItem('hist_' + rn);
      myDialogs = myDialogs.filter(d => d.toLowerCase() !== currentPartner.toLowerCase());
      const serialized = JSON.stringify(myDialogs);
      localStorage.setItem('my_dialogs', serialized);
      sessionStorage.setItem('my_dialogs', serialized);
      renderMyDialogs();
      document.getElementById('backToSearchBtn').click();
    });

    async function persistAndNotifyMessage({ client_id = null, content = null, image_url = null, video_url = null, audio_url = null, pushText = 'Новое сообщение' }) {
      try {
        const rn = getActiveRoomKey();
        const row = {
          room_id: rn,
          client_id: client_id || null,
          nickname: currentNickname,
          avatar_url: currentAvatar || null,
          content,
          image_url,
          video_url,
          audio_url
        };
        let { error } = await db.from('messages').insert([row]);
        if (error && typeof logUserSession === 'function') {
          await logUserSession();
          ({ error } = await db.from('messages').insert([row]));
        }
        if (error) console.warn('Message save error:', error.message);

        if (db.functions && typeof db.functions.invoke === 'function') {
          db.functions.invoke('send-push', {
            body: { room_id: rn, sender: currentNickname, content: pushText }
          }).catch(() => {});
        }
      } catch (err) {
        console.warn('Message persist error:', err);
      }
    }

    // Голосовые сообщения (макс. 30 секунд)
    const voiceBtn = document.getElementById('voiceBtn');
    const voiceBtnLabel = voiceBtn.querySelector('span');
    let voiceRecordTimer = null;
    let voiceTickInterval = null;
    const defaultMsgPlaceholder = msgInput ? msgInput.placeholder : 'Сообщение...';

    function resetVoiceRecordUI() {
      if (voiceRecordTimer) { clearTimeout(voiceRecordTimer); voiceRecordTimer = null; }
      if (voiceTickInterval) { clearInterval(voiceTickInterval); voiceTickInterval = null; }
      voiceBtn.classList.remove('recording');
      if (voiceBtnLabel) voiceBtnLabel.textContent = 'Голосовое (до 30с)';
      if (msgInput) msgInput.placeholder = defaultMsgPlaceholder;
    }

    voiceBtn.addEventListener('click', async () => {
      if (!roomChannel) return;
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        resetVoiceRecordUI();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
        mediaRecorder.onstop = async () => {
          resetVoiceRecordUI();
          stream.getTracks().forEach(t => t.stop());
          const blob = new Blob(audioChunks, { type: 'audio/webm' });
          const fileName = `${getUserStorageFolder()}/voice/${Date.now()}.webm`;
          const { error } = await db.storage.from('chat-photos').upload(fileName, blob);
          if (error) { alert('Ошибка загрузки аудио: ' + error.message); return; }
          const audioUrl = await getChatMediaUrl(fileName);
          const voiceMsgId = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
          await roomChannel.send({
            type: 'broadcast',
            event: 'message',
            payload: {
              id: voiceMsgId,
              nickname: currentNickname,
              avatar_url: currentAvatar || null,
              audio_url: audioUrl,
              reply_to: replyTo,
              created_at: new Date().toISOString()
            }
          });
          persistAndNotifyMessage({ client_id: voiceMsgId, audio_url: audioUrl, pushText: '🎤 Голосовое сообщение' });
          replyTo = null;
          document.getElementById('replyBar').style.display = 'none';
        };
        mediaRecorder.start();
        voiceBtn.classList.add('recording');
        const startedAt = Date.now();
        const updateTimer = () => {
          const sec = Math.min(30, Math.floor((Date.now() - startedAt) / 1000));
          const label = `0:${String(sec).padStart(2, '0')} / 0:30`;
          if (voiceBtnLabel) voiceBtnLabel.textContent = `Стоп (${label})`;
          if (msgInput) msgInput.placeholder = `Запись голосового: ${label}...`;
        };
        updateTimer();
        if (voiceTickInterval) clearInterval(voiceTickInterval);
        voiceTickInterval = setInterval(updateTimer, 500);
        if (voiceRecordTimer) clearTimeout(voiceRecordTimer);
        voiceRecordTimer = setTimeout(() => {
          if (mediaRecorder && mediaRecorder.state === 'recording') {
            mediaRecorder.stop();
            resetVoiceRecordUI();
          }
        }, 30 * 1000);
      } catch (err) {
        alert('Нет доступа к микрофону: ' + err.message);
      }
    });

    // Отправка или редактирование сообщения
    document.getElementById('msgForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = msgInput.value.trim();
      if (editingMsgId && text && roomChannel) {
        const textEl = document.querySelector(`#msg-${editingMsgId} .msg-text`);
        if (textEl) textEl.textContent = `${text} (ред.)`;
        await roomChannel.send({ type: 'broadcast', event: 'edit_msg', payload: { msgId: editingMsgId, content: text } });
        try {
          const col = /^\d+$/.test(String(editingMsgId)) ? 'id' : 'client_id';
          await db.from('messages').update({ content: text, edited: true }).eq(col, editingMsgId);
        } catch (_) { }
        editingMsgId = null;
        msgInput.value = '';
        document.getElementById('replyBar').style.display = 'none';
        return;
      }
      if ((!text && !selectedFile) || !roomChannel) return;

      sendBtn.disabled = true;
      let uploadedImageUrl = null;
      let uploadedVideoUrl = null;

      try {
        if (selectedFile) {
          const isVideo = selectedFile.type.startsWith('video/');
          const ext = (selectedFile.name && selectedFile.name.includes('.') ? selectedFile.name.split('.').pop() : '') || (isVideo ? 'mp4' : 'jpg');
          const fileName = `${getUserStorageFolder()}/media/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;

          const { error: uploadError } = await db.storage
            .from('chat-photos')
            .upload(fileName, selectedFile);

          if (uploadError) throw uploadError;

          const mediaUrl = await getChatMediaUrl(fileName);

          if (isVideo) {
            uploadedVideoUrl = mediaUrl;
          } else {
            uploadedImageUrl = mediaUrl;
          }
        }

        const msgPayload = {
          id: `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
          nickname: currentNickname,
          avatar_url: currentAvatar || null,
          content: text || null,
          image_url: uploadedImageUrl,
          video_url: uploadedVideoUrl,
          reply_to: replyTo,
          created_at: new Date().toISOString()
        };

        const res = await roomChannel.send({
          type: 'broadcast',
          event: 'message',
          payload: msgPayload
        });

        if (res !== 'ok') throw new Error('Не удалось отправить сообщение');
        if (typeof logAction === 'function') {
          logAction(uploadedImageUrl || uploadedVideoUrl ? 'send_media' : 'send_message', { partner: currentPartner });
        }

        await persistAndNotifyMessage({
          client_id: msgPayload.id,
          content: text || null,
          image_url: uploadedImageUrl || null,
          video_url: uploadedVideoUrl || null,
          pushText: text || (uploadedImageUrl ? '📷 Фото' : uploadedVideoUrl ? '🎬 Видео' : 'Новое сообщение')
        });

        msgInput.value = '';
        replyTo = null;
        document.getElementById('replyBar').style.display = 'none';
        clearFile();
      } catch (err) {
        alert('Ошибка отправки: ' + err.message);
      } finally {
        sendBtn.disabled = false;
        msgInput.focus();
      }
    });
    // Экран-маскировка (Калькулятор)
    const panicScreen = document.getElementById('panicScreen');
    const panicCalcDisplay = document.getElementById('panicCalcDisplay');
    let calcExpr = '0';
    let calcReset = false;
    let exitDigitTaps = 0;

