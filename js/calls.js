    let callMicMuted = false;
    let callCamOff = false;

    function syncCallControlButtons(hasVideo) {
      const muteBtn = document.getElementById('callMuteBtn');
      const camBtn = document.getElementById('callCamBtn');
      if (muteBtn) {
        muteBtn.textContent = callMicMuted ? t('call_unmute') : t('call_mute');
        muteBtn.classList.toggle('active', callMicMuted);
      }
      if (camBtn) {
        camBtn.style.display = hasVideo ? '' : 'none';
        camBtn.textContent = callCamOff ? t('call_cam_on') : t('call_cam_off');
        camBtn.classList.toggle('active', callCamOff);
      }
    }

    async function setupPeer(isVideo, isCaller) {
      callMicMuted = false;
      callCamOff = false;
      document.getElementById('callModal').style.display = 'flex';
      document.getElementById('callStatusText').textContent = isCaller ? t('call_calling') : t('call_connecting');
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
      document.getElementById('localVideo').srcObject = localStream;
      syncCallControlButtons(isVideo);
      peerConn = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' }
        ]
      });
      localStream.getTracks().forEach(t => peerConn.addTrack(t, localStream));
      peerConn.ontrack = (e) => {
        document.getElementById('remoteVideo').srcObject = e.streams[0];
        document.getElementById('callStatusText').textContent = t('call_active');
      };
      peerConn.onicecandidate = (e) => {
        if (e.candidate && roomChannel) {
          roomChannel.send({ type: 'broadcast', event: 'webrtc_ice', payload: { from: currentNickname, candidate: e.candidate } });
        }
      };
    }

    const callMuteBtn = document.getElementById('callMuteBtn');
    if (callMuteBtn) {
      callMuteBtn.addEventListener('click', () => {
        if (!localStream) return;
        callMicMuted = !callMicMuted;
        localStream.getAudioTracks().forEach(tr => { tr.enabled = !callMicMuted; });
        syncCallControlButtons(localStream.getVideoTracks().length > 0);
      });
    }
    const callCamBtn = document.getElementById('callCamBtn');
    if (callCamBtn) {
      callCamBtn.addEventListener('click', () => {
        if (!localStream) return;
        callCamOff = !callCamOff;
        localStream.getVideoTracks().forEach(tr => { tr.enabled = !callCamOff; });
        syncCallControlButtons(localStream.getVideoTracks().length > 0);
      });
    }

    let videoCallTimer = null;

    async function startCall(isVideo) {
      if (!roomChannel) return;
      if ((isVideo && blockVideoCalls) || (!isVideo && blockAudioCalls)) {
        alert(t('call_blocked_setting'));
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
            alert(t('call_expired'));
          }, 5 * 60 * 1000);
        }
      } catch (err) {
        alert(t('call_failed') + err.message);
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
    document.getElementById('blockUserBtn').addEventListener('click', async () => {
      if (!currentPartner) return;
      if (!String(currentPartner).startsWith('group:') && db && typeof db.rpc === 'function') {
        try { await db.rpc('block_user', { partner_nick: currentPartner }); } catch (_) { }
      }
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

        if (currentPartner && !String(currentPartner).startsWith('group:') && typeof sendInboxSignal === 'function') {
          sendInboxSignal(currentPartner, 'new_msg', {
            from: currentNickname,
            preview: pushText,
            created_at: new Date().toISOString()
          });
        }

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

    function resetVoiceRecordUI() {
      if (voiceRecordTimer) { clearTimeout(voiceRecordTimer); voiceRecordTimer = null; }
      if (voiceTickInterval) { clearInterval(voiceTickInterval); voiceTickInterval = null; }
      voiceBtn.classList.remove('recording');
      if (voiceBtnLabel) voiceBtnLabel.textContent = t('attach_voice');
      if (msgInput) msgInput.placeholder = t('msg_placeholder');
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
          stream.getTracks().forEach(tr => tr.stop());
          const blob = new Blob(audioChunks, { type: 'audio/webm' });
          const fileName = `${getUserStorageFolder()}/voice/${Date.now()}.webm`;
          const { error } = await db.storage.from('chat-photos').upload(fileName, blob);
          if (error) { alert(t('audio_upload_err') + error.message); return; }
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
          persistAndNotifyMessage({ client_id: voiceMsgId, audio_url: audioUrl, pushText: t('media_audio') });
          replyTo = null;
          document.getElementById('replyBar').style.display = 'none';
        };
        mediaRecorder.start();
        voiceBtn.classList.add('recording');
        const startedAt = Date.now();
        const updateTimer = () => {
          const sec = Math.min(30, Math.floor((Date.now() - startedAt) / 1000));
          const label = `0:${String(sec).padStart(2, '0')} / 0:30`;
          if (voiceBtnLabel) voiceBtnLabel.textContent = t('recording_stop', { label });
          if (msgInput) msgInput.placeholder = t('recording_placeholder', { label });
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
        alert(t('mic_denied') + err.message);
      }
    });

    // Отправка или редактирование сообщения
    document.getElementById('msgForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = msgInput.value.trim();
      if (editingMsgId && text && roomChannel) {
        const textEl = document.querySelector(`#msg-${editingMsgId} .msg-text`);
        if (textEl) textEl.textContent = `${text}${t('edited_suffix')}`;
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
      if (sendBtn.classList) {
        sendBtn.classList.remove('is-sending');
        void sendBtn.offsetWidth;
        sendBtn.classList.add('is-sending');
      }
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

        if (res !== 'ok') throw new Error(t('send_failed'));
        if (typeof logAction === 'function') {
          logAction(uploadedImageUrl || uploadedVideoUrl ? 'send_media' : 'send_message', { partner: currentPartner });
        }

        await persistAndNotifyMessage({
          client_id: msgPayload.id,
          content: text || null,
          image_url: uploadedImageUrl || null,
          video_url: uploadedVideoUrl || null,
          pushText: text || (uploadedImageUrl ? t('media_photo') : uploadedVideoUrl ? t('media_video') : t('new_msg_body'))
        });

        msgInput.value = '';
        replyTo = null;
        document.getElementById('replyBar').style.display = 'none';
        clearFile();
      } catch (err) {
        alert(t('send_error') + err.message);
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

