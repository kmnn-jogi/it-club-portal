// =============================================================
// プラグイン式メディアプレイヤー（media-player.js）
// ・全画像の確実なズーム＆上下左右パン移動（背面スクロール防止）
// ・カスタムコントロールを維持した動画フルスクリーン拡大
// ・STL / 3MF 3Dモデルビューア（Three.js）対応
// ・方法1（Drive一括Blob取得）/ 方法2（Cloudflare R2優先配信）対応
// =============================================================

const MediaPlayerRegistry = {
  plugins: [],
  currentFiles: [],
  currentIndex: -1,
  allowDownload: false,
  videoMode: 'drive_blob',
  r2BaseUrl: '',
  activeObjectUrls: [],
  activeAudioCtx: null,
  activeCleanups: [],
};

function registerMediaPlugin(plugin) {
  MediaPlayerRegistry.plugins.push(plugin);
}

function getMatchedPlugin(file) {
  for (const plugin of MediaPlayerRegistry.plugins) {
    try {
      if (plugin.match(file)) return plugin;
    } catch (_) {}
  }
  return MediaPlayerRegistry.plugins[MediaPlayerRegistry.plugins.length - 1] || null;
}

function cleanupActiveMediaResources() {
  MediaPlayerRegistry.activeCleanups.forEach((fn) => {
    try {
      fn();
    } catch (_) {}
  });
  MediaPlayerRegistry.activeCleanups = [];

  MediaPlayerRegistry.activeObjectUrls.forEach((u) => {
    try {
      URL.revokeObjectURL(u);
    } catch (_) {}
  });
  MediaPlayerRegistry.activeObjectUrls = [];

  if (MediaPlayerRegistry.activeAudioCtx) {
    try {
      MediaPlayerRegistry.activeAudioCtx.close();
    } catch (_) {}
    MediaPlayerRegistry.activeAudioCtx = null;
  }
}

function openMediaPlayer(files, index, options = {}) {
  if (!files || !files[index]) return;
  MediaPlayerRegistry.currentFiles = files;
  MediaPlayerRegistry.currentIndex = index;
  MediaPlayerRegistry.allowDownload = Boolean(options.allowDownload);
  MediaPlayerRegistry.videoMode = options.videoMode || 'drive_blob';
  MediaPlayerRegistry.r2BaseUrl = (options.r2BaseUrl || '').replace(/\/+$/, '');

  document.documentElement.classList.add('is-mp-open');
  document.body.classList.add('is-mp-open');

  const modal = document.getElementById('media-player-modal');
  if (modal) modal.classList.add('is-active');
  renderCurrentMediaItem();
}

function closeMediaPlayer() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    try {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (_) {}
  }

  cleanupActiveMediaResources();

  document.documentElement.classList.remove('is-mp-open');
  document.body.classList.remove('is-mp-open');

  const stage = document.getElementById('mp-stage');
  if (stage) stage.innerHTML = '';
  const modal = document.getElementById('media-player-modal');
  if (modal) modal.classList.remove('is-active');
}

function navigateMediaPlayer(delta) {
  const next = MediaPlayerRegistry.currentIndex + delta;
  if (next < 0 || next >= MediaPlayerRegistry.currentFiles.length) return;
  MediaPlayerRegistry.currentIndex = next;
  renderCurrentMediaItem();
}

function formatFileSize(bytes) {
  if (!bytes || Number.isNaN(Number(bytes))) return '-';
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTimeSec(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function renderCurrentMediaItem() {
  cleanupActiveMediaResources();

  const files = MediaPlayerRegistry.currentFiles;
  const idx = MediaPlayerRegistry.currentIndex;
  const file = files[idx];
  if (!file) return;

  const plugin = getMatchedPlugin(file);
  const titleEl = document.getElementById('mp-title');
  const badgeEl = document.getElementById('mp-type-badge');
  const counterEl = document.getElementById('mp-counter');
  const prevBtn = document.getElementById('mp-prev-btn');
  const nextBtn = document.getElementById('mp-next-btn');
  const metaNameEl = document.getElementById('mp-meta-name');
  const metaTypeEl = document.getElementById('mp-meta-type');
  const metaSizeEl = document.getElementById('mp-meta-size');
  const metaDateEl = document.getElementById('mp-meta-date');
  const metaDescEl = document.getElementById('mp-meta-desc');
  const downloadBtn = document.getElementById('mp-download-btn');
  const stage = document.getElementById('mp-stage');

  if (titleEl) titleEl.textContent = file.name;
  if (badgeEl && plugin) {
    badgeEl.style.backgroundColor = plugin.color || '#0ea5e9';
    badgeEl.innerHTML = `<i class="${escapeHtml(plugin.icon)} mr-1"></i>${escapeHtml(plugin.label)}`;
  }
  if (counterEl) counterEl.textContent = `${idx + 1} / ${files.length}`;
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx >= files.length - 1;

  if (metaNameEl) metaNameEl.textContent = file.name;
  if (metaTypeEl) metaTypeEl.textContent = plugin ? plugin.label : file.mimeType;
  if (metaSizeEl) metaSizeEl.textContent = formatFileSize(file.size);
  if (metaDateEl) {
    metaDateEl.textContent = file.modifiedTime
      ? new Date(file.modifiedTime).toLocaleString('ja-JP', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '-';
  }
  if (metaDescEl) {
    metaDescEl.textContent = file.description || '制作者コメント・説明はありません。';
  }

  if (downloadBtn) {
    if (MediaPlayerRegistry.allowDownload && file.streamUrl) {
      downloadBtn.classList.remove('hidden');
      downloadBtn.href = `${file.streamUrl}&download=1`;
      downloadBtn.setAttribute('download', file.name);
    } else {
      downloadBtn.classList.add('hidden');
    }
  }

  if (stage) {
    stage.innerHTML = `
      <div class="has-text-centered py-6">
        <span class="icon is-large has-text-info"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></span>
        <p class="mt-3 has-text-grey-light">メディアを読み込んでいます...</p>
      </div>
    `;
    if (plugin) {
      await plugin.render(file, stage, {
        registerObjectUrl: (u) => MediaPlayerRegistry.activeObjectUrls.push(u),
        setAudioContext: (ctx) => {
          MediaPlayerRegistry.activeAudioCtx = ctx;
        },
        registerCleanup: (fn) => MediaPlayerRegistry.activeCleanups.push(fn),
      });
    }
  }
}

document.addEventListener('keydown', (e) => {
  const modal = document.getElementById('media-player-modal');
  if (!modal || !modal.classList.contains('is-active')) return;
  if (e.key === 'Escape') {
    const pseudoFs = document.querySelector('.mp-video-wrapper.is-pseudo-fullscreen');
    if (pseudoFs) {
      pseudoFs.classList.remove('is-pseudo-fullscreen');
      return;
    }
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      closeMediaPlayer();
    }
  }
});

// =============================================================
// 1. 映像プラグイン（自作カスタムUIのままフルスクリーン拡大＋方法1・方法2対応）
// =============================================================
registerMediaPlugin({
  id: 'video',
  label: '映像',
  icon: 'fa-solid fa-film',
  color: '#0ea5e9',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return m.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv)$/.test(n);
  },
  render: async (file, container, ctxHelper) => {
    const canDownload = Boolean(MediaPlayerRegistry.allowDownload);
    const guardAttrs = canDownload
      ? ''
      : 'disablepictureinpicture oncontextmenu="return false;"';

    container.innerHTML = `
      <div id="mp-video-wrapper" class="mp-video-wrapper">
        <div id="mp-video-loading-overlay" style="position: absolute; inset: 0; background: rgba(2, 6, 23, 0.82); display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 20; padding: 1.5rem; text-align: center;">
          <span class="icon is-large has-text-info"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></span>
          <p id="mp-video-loading-text" class="mt-3 has-text-grey-light is-size-6">動画データを読み込んでいます...</p>
        </div>

        <video
          id="mp-video-el"
          autoplay
          loop
          playsinline
          ${guardAttrs}
        ></video>

        <div class="mp-video-controls" onclick="event.stopPropagation()">
          <input id="mp-video-seek" class="mp-video-seek" type="range" min="0" max="1000" value="0" />
          <div class="mp-video-btn-row">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <button id="mp-video-play-btn" type="button" class="mp-ctrl-icon-btn" title="再生 / 一時停止">
                <i class="fa-solid fa-pause"></i>
              </button>
              <button id="mp-video-mute-btn" type="button" class="mp-ctrl-icon-btn" title="ミュート切替">
                <i class="fa-solid fa-volume-high"></i>
              </button>
              <input id="mp-video-vol" type="range" min="0" max="1" step="0.05" value="1" style="width: 72px; accent-color: #0ea5e9; cursor: pointer;" title="音量" />
              <span id="mp-video-time" class="is-size-7 has-text-grey-light" style="font-variant-numeric: tabular-nums;">00:00 / 00:00</span>
            </div>

            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <button id="mp-video-loop-btn" type="button" class="mp-ctrl-icon-btn is-active" title="ループ再生切替">
                <i class="fa-solid fa-repeat"></i>
                <span>ループ: ON</span>
              </button>
              <button id="mp-video-fs-btn" type="button" class="mp-ctrl-icon-btn" title="全画面拡大 / 縮小">
                <i class="fa-solid fa-expand"></i>
                <span>拡大</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const wrapperEl = document.getElementById('mp-video-wrapper');
    const videoEl = document.getElementById('mp-video-el');
    const loadingOverlay = document.getElementById('mp-video-loading-overlay');
    const loadingText = document.getElementById('mp-video-loading-text');
    const playBtn = document.getElementById('mp-video-play-btn');
    const muteBtn = document.getElementById('mp-video-mute-btn');
    const volSlider = document.getElementById('mp-video-vol');
    const seekSlider = document.getElementById('mp-video-seek');
    const timeLabel = document.getElementById('mp-video-time');
    const loopBtn = document.getElementById('mp-video-loop-btn');
    const fsBtn = document.getElementById('mp-video-fs-btn');

    if (!videoEl || !wrapperEl) return;

    // 読み込み中止用 AbortController（モーダルを閉じたり別動画へ移った時に通信を中断）
    const abortController = new AbortController();
    let isDisposed = false;
    ctxHelper.registerCleanup(() => {
      isDisposed = true;
      abortController.abort();
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    });

    const hideLoading = () => {
      if (loadingOverlay) loadingOverlay.classList.add('hidden');
    };

    const showVideoError = (statusMsg, detailReason = '') => {
      if (!loadingOverlay) return;

      // file.id がある場合はモーダル枠内で自動的にDrive公式プレビューへフォールバック再生
      if (file.id && wrapperEl) {
        wrapperEl.innerHTML = `
          <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #000;">
            ${
              detailReason
                ? `<div style="background: #1e293b; color: #cbd5e1; font-size: 0.75rem; padding: 0.3rem 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                     <span><i class="fa-solid fa-circle-info has-text-warning mr-1"></i>代替プレイヤーで再生中（理由: ${escapeHtml(detailReason)}）</span>
                   </div>`
                : ''
            }
            <iframe
              src="https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview"
              style="width: 100%; flex: 1 1 auto; border: none; background: #000;"
              allow="autoplay; fullscreen"
              allowfullscreen
            ></iframe>
          </div>
        `;
        return;
      }

      loadingOverlay.classList.remove('hidden');
      loadingOverlay.innerHTML = `
        <span class="icon is-large has-text-warning mb-2"><i class="fa-solid fa-triangle-exclamation fa-2x"></i></span>
        <p class="has-text-white has-text-weight-bold mb-1">動画を読み込めませんでした（${escapeHtml(statusMsg)}）</p>
        <p class="is-size-7 has-text-grey-light" style="max-width: 420px;">
          ${escapeHtml(detailReason || 'Google Driveの共有設定またはアクセス上限を確認してください。')}
        </p>
      `;
    };

    if (!canDownload) {
      videoEl.disablePictureInPicture = true;
      const blockSave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      };
      videoEl.addEventListener('contextmenu', blockSave);
      wrapperEl.addEventListener('contextmenu', blockSave);
      const onKeyDown = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault();
      };
      document.addEventListener('keydown', onKeyDown);
      ctxHelper.registerCleanup(() => document.removeEventListener('keydown', onKeyDown));
    }

    const syncPlayIcon = () => {
      if (!playBtn) return;
      playBtn.innerHTML = videoEl.paused
        ? '<i class="fa-solid fa-play"></i>'
        : '<i class="fa-solid fa-pause"></i>';
    };

    const togglePlay = () => {
      if (videoEl.paused) {
        videoEl.play().catch(() => {});
      } else {
        videoEl.pause();
      }
      syncPlayIcon();
    };

    videoEl.addEventListener('click', togglePlay);
    videoEl.addEventListener('play', syncPlayIcon);
    videoEl.addEventListener('pause', syncPlayIcon);
    if (playBtn) playBtn.addEventListener('click', togglePlay);

    let isSeeking = false;
    videoEl.addEventListener('timeupdate', () => {
      if (!isSeeking && seekSlider && Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
        seekSlider.value = String(Math.round((videoEl.currentTime / videoEl.duration) * 1000));
      }
      if (timeLabel) {
        timeLabel.textContent = `${formatTimeSec(videoEl.currentTime)} / ${formatTimeSec(videoEl.duration)}`;
      }
    });
    videoEl.addEventListener('loadedmetadata', () => {
      if (timeLabel) {
        timeLabel.textContent = `00:00 / ${formatTimeSec(videoEl.duration)}`;
      }
    });

    if (seekSlider) {
      seekSlider.addEventListener('input', () => {
        isSeeking = true;
        if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
          videoEl.currentTime = (Number(seekSlider.value) / 1000) * videoEl.duration;
        }
      });
      seekSlider.addEventListener('change', () => {
        isSeeking = false;
      });
    }

    if (muteBtn && volSlider) {
      muteBtn.addEventListener('click', () => {
        videoEl.muted = !videoEl.muted;
        muteBtn.innerHTML = videoEl.muted || videoEl.volume === 0
          ? '<i class="fa-solid fa-volume-xmark"></i>'
          : '<i class="fa-solid fa-volume-high"></i>';
      });
      volSlider.addEventListener('input', () => {
        videoEl.volume = Number(volSlider.value);
        videoEl.muted = videoEl.volume === 0;
        muteBtn.innerHTML = videoEl.muted
          ? '<i class="fa-solid fa-volume-xmark"></i>'
          : '<i class="fa-solid fa-volume-high"></i>';
      });
    }

    if (loopBtn) {
      loopBtn.addEventListener('click', () => {
        videoEl.loop = !videoEl.loop;
        loopBtn.classList.toggle('is-active', videoEl.loop);
        loopBtn.innerHTML = videoEl.loop
          ? '<i class="fa-solid fa-repeat"></i><span>ループ: ON</span>'
          : '<i class="fa-solid fa-repeat"></i><span>ループ: OFF</span>';
      });
    }

    // 自作コントロールを含む wrapperEl ごと全画面化する（標準プレイヤー化を防止）
    const updateFsButtonState = () => {
      if (!fsBtn) return;
      const isNativeFs =
        document.fullscreenElement === wrapperEl || document.webkitFullscreenElement === wrapperEl;
      const isPseudoFs = wrapperEl.classList.contains('is-pseudo-fullscreen');
      const active = isNativeFs || isPseudoFs;
      fsBtn.classList.toggle('is-active', active);
      fsBtn.innerHTML = active
        ? '<i class="fa-solid fa-compress"></i><span>戻す</span>'
        : '<i class="fa-solid fa-expand"></i><span>拡大</span>';
    };

    if (fsBtn) {
      fsBtn.addEventListener('click', async () => {
        const isNativeFs =
          document.fullscreenElement === wrapperEl || document.webkitFullscreenElement === wrapperEl;
        const isPseudoFs = wrapperEl.classList.contains('is-pseudo-fullscreen');

        if (isNativeFs) {
          try {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
          } catch (_) {}
          updateFsButtonState();
          return;
        }

        if (isPseudoFs) {
          wrapperEl.classList.remove('is-pseudo-fullscreen');
          updateFsButtonState();
          return;
        }

        try {
          if (wrapperEl.requestFullscreen) {
            await wrapperEl.requestFullscreen();
          } else if (wrapperEl.webkitRequestFullscreen) {
            wrapperEl.webkitRequestFullscreen();
          } else {
            wrapperEl.classList.add('is-pseudo-fullscreen');
          }
        } catch (_) {
          wrapperEl.classList.add('is-pseudo-fullscreen');
        }
        updateFsButtonState();
      });
    }

    document.addEventListener('fullscreenchange', updateFsButtonState);
    document.addEventListener('webkitfullscreenchange', updateFsButtonState);
    ctxHelper.registerCleanup(() => {
      document.removeEventListener('fullscreenchange', updateFsButtonState);
      document.removeEventListener('webkitfullscreenchange', updateFsButtonState);
    });

    // =========================================================
    // 動画データ読み込み制御（方法1: Drive一括Blob / 方法2: R2優先）
    // =========================================================
    const videoMode = MediaPlayerRegistry.videoMode || 'drive_blob';
    const r2BaseUrl = MediaPlayerRegistry.r2BaseUrl || '';

    // 方法1：Google Driveから1回だけ一括取得（Blob URL）して再生
    const loadViaDriveBlob = async () => {
      if (isDisposed) return;
      if (loadingText) loadingText.textContent = '動画データを一括読み込みしています...';
      try {
        const res = await fetch(file.streamUrl, { signal: abortController.signal });
        if (!res.ok) {
          let detailReason = `HTTP ${res.status}`;
          try {
            const errJson = await res.json();
            const reason = errJson?.error?.errors?.[0]?.reason;
            const msg = errJson?.error?.message;
            if (reason || msg) detailReason = `${reason || ''} ${msg || ''}`.trim();
          } catch (_) {}
          const err = new Error(`HTTP ${res.status}`);
          err.detailReason = detailReason;
          throw err;
        }
        const blob = await res.blob();
        if (isDisposed) return;

        const blobUrl = URL.createObjectURL(blob);
        ctxHelper.registerObjectUrl(blobUrl);
        videoEl.src = blobUrl;
        hideLoading();
        await videoEl.play().catch(() => {});
        syncPlayIcon();
      } catch (err) {
        if (err.name === 'AbortError' || isDisposed) return;
        showVideoError(err.message || '403 Forbidden', err.detailReason || '');
      }
    };

    // 方法2：Cloudflare R2 直接配信（R2に無い動画は自動で方法1にフォールバック）
    if (videoMode === 'r2' && r2BaseUrl) {
      if (loadingText) loadingText.textContent = 'Cloudflare R2 から動画を読み込んでいます...';
      const r2Url = `${r2BaseUrl}/${encodeURIComponent(file.name)}`;

      videoEl.onloadeddata = () => {
        if (isDisposed) return;
        hideLoading();
        videoEl.play().catch(() => {});
        syncPlayIcon();
      };
      videoEl.onerror = async () => {
        if (isDisposed) return;
        videoEl.onerror = null;
        videoEl.onloadeddata = null;
        await loadViaDriveBlob();
      };

      videoEl.src = r2Url;
      return;
    }

    // 従来方式：分割ストリーミング
    if (videoMode === 'drive_stream') {
      videoEl.onloadeddata = () => {
        if (isDisposed) return;
        hideLoading();
        videoEl.play().catch(() => {});
        syncPlayIcon();
      };
      videoEl.onerror = () => {
        if (isDisposed) return;
        showVideoError('403 Forbidden');
      };
      videoEl.src = file.streamUrl;
      return;
    }

    // デフォルト（方法1）：Drive一括Blob読み込み
    await loadViaDriveBlob();
  },
});
// =============================================================
// 2. オーディオプラグイン（リアルタイム波形スペクトラム付き）
// =============================================================
registerMediaPlugin({
  id: 'audio',
  label: 'サウンド・BGM',
  icon: 'fa-solid fa-music',
  color: '#8b5cf6',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return m.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/.test(n);
  },
  render: (file, container, ctxHelper) => {
    const guardAttrs = MediaPlayerRegistry.allowDownload
      ? ''
      : 'controlslist="nodownload" oncontextmenu="return false;"';
    container.innerHTML = `
      <div style="width: 100%; max-width: 560px; padding: 2rem 1.5rem; text-align: center;">
        <div style="width: 110px; height: 110px; margin: 0 auto 1.25rem; border-radius: 24px; background: linear-gradient(135deg, #8b5cf6, #0ea5e9); display: flex; align-items: center; justify-content: center; box-shadow: 0 14px 32px rgba(139, 92, 246, 0.35);">
          <i class="fa-solid fa-headphones fa-3x has-text-white"></i>
        </div>
        <h3 class="title is-5 has-text-white mb-4">${escapeHtml(file.name)}</h3>
        <canvas id="mp-audio-visualizer" width="480" height="96" style="width: 100%; height: 96px; border-radius: 10px; background: rgba(15, 23, 42, 0.65); margin-bottom: 1.25rem; display: block;"></canvas>
        <audio id="mp-audio-el" src="${escapeHtml(file.streamUrl)}" crossorigin="anonymous" controls autoplay ${guardAttrs} style="width: 100%;"></audio>
      </div>
    `;

    const audioEl = document.getElementById('mp-audio-el');
    const canvas = document.getElementById('mp-audio-visualizer');
    if (!audioEl || !canvas) return;

    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioContextClass();
      ctxHelper.setAudioContext(audioCtx);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      const source = audioCtx.createMediaElementSource(audioEl);
      source.connect(analyser);
      analyser.connect(audioCtx.destination);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      const cCtx = canvas.getContext('2d');

      const draw = () => {
        if (!document.getElementById('mp-audio-visualizer')) return;
        requestAnimationFrame(draw);
        analyser.getByteFrequencyData(dataArray);
        cCtx.clearRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * 0.78;
        let x = 4;
        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 255;
          const barHeight = Math.max(4, v * (canvas.height - 12));
          const grad = cCtx.createLinearGradient(0, canvas.height - barHeight, 0, canvas.height);
          grad.addColorStop(0, '#38bdf8');
          grad.addColorStop(1, '#a855f7');
          cCtx.fillStyle = grad;
          cCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
          x += canvas.width / bufferLength;
        }
      };
      audioEl.addEventListener('play', () => {
        if (audioCtx.state === 'suspended') audioCtx.resume();
      });
      draw();
    } catch (_) {}
  },
});

// =============================================================
// 3. 画像プラグイン（全画像対応・1.0〜5.0倍ズーム＆上下左右パン移動）
// =============================================================
registerMediaPlugin({
  id: 'image',
  label: '画像・イラスト',
  icon: 'fa-solid fa-image',
  color: '#ec4899',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return m.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico)$/.test(n);
  },
  render: (file, container, ctxHelper) => {
    container.innerHTML = `
      <div id="mp-img-viewport" style="position: relative; width: 100%; height: 100%; overflow: hidden; display: flex; align-items: center; justify-content: center; touch-action: none; overscroll-behavior: none; cursor: zoom-in;">
        <img
          id="mp-image-el"
          src="${escapeHtml(file.streamUrl)}"
          alt="${escapeHtml(file.name)}"
          draggable="false"
          style="max-width: 94%; max-height: 86%; object-fit: contain; border-radius: 6px; transform-origin: center center; will-change: transform; pointer-events: none; user-select: none;"
        />

        <div class="mp-floating-toolbar" onclick="event.stopPropagation()">
          <button id="mp-img-zoom-out" type="button" class="button is-small is-dark" title="縮小">
            <span class="icon is-small"><i class="fa-solid fa-magnifying-glass-minus"></i></span>
          </button>
          <span id="mp-img-zoom-label" class="tag is-dark has-text-weight-bold" style="min-width: 58px; justify-content: center;">100%</span>
          <button id="mp-img-zoom-in" type="button" class="button is-small is-dark" title="拡大">
            <span class="icon is-small"><i class="fa-solid fa-magnifying-glass-plus"></i></span>
          </button>
          <button id="mp-img-zoom-reset" type="button" class="button is-small is-info" title="元のサイズ・位置に戻す">
            <span class="icon is-small"><i class="fa-solid fa-rotate-left"></i></span>
            <span>リセット</span>
          </button>
        </div>
      </div>
    `;

    const viewport = document.getElementById('mp-img-viewport');
    const img = document.getElementById('mp-image-el');
    const zoomInBtn = document.getElementById('mp-img-zoom-in');
    const zoomOutBtn = document.getElementById('mp-img-zoom-out');
    const resetBtn = document.getElementById('mp-img-zoom-reset');
    const zoomLabel = document.getElementById('mp-img-zoom-label');

    if (!viewport || !img) return;

    let scale = 1;
    let tx = 0;
    let ty = 0;
    const MIN_SCALE = 1;
    const MAX_SCALE = 5;

    const applyTransform = (animate = false) => {
      if (scale <= 1.001) {
        scale = 1;
        tx = 0;
        ty = 0;
      }
      img.style.transition = animate ? 'transform 0.18s ease-out' : 'none';
      img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
      viewport.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
      if (zoomLabel) zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    };

    const setScale = (nextScale, animate = true) => {
      scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
      applyTransform(animate);
    };

    if (zoomInBtn) zoomInBtn.addEventListener('click', () => setScale(scale + 0.5, true));
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => setScale(scale - 0.5, true));
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        scale = 1;
        tx = 0;
        ty = 0;
        applyTransform(true);
      });
    }

    // ダブルクリックで拡大/リセット切替
    viewport.addEventListener('dblclick', (e) => {
      e.preventDefault();
      if (scale > 1) {
        scale = 1;
        tx = 0;
        ty = 0;
      } else {
        scale = 2.5;
      }
      applyTransform(true);
    });

    // マウスホイールでズーム（背面スクロール防止）
    viewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.deltaY < 0 ? 0.3 : -0.3;
        setScale(scale + delta, false);
      },
      { passive: false }
    );

    // PCマウスドラッグによる上下左右パン移動
    let isMouseDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;

    viewport.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (scale <= 1) return;
      isMouseDragging = true;
      dragStartX = e.clientX - tx;
      dragStartY = e.clientY - ty;
      viewport.style.cursor = 'grabbing';
    });

    const onWindowMouseMove = (e) => {
      if (!isMouseDragging) return;
      tx = e.clientX - dragStartX;
      ty = e.clientY - dragStartY;
      applyTransform(false);
    };

    const onWindowMouseUp = () => {
      if (!isMouseDragging) return;
      isMouseDragging = false;
      viewport.style.cursor = scale > 1 ? 'grab' : 'zoom-in';
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    ctxHelper.registerCleanup(() => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    });

    // スマホ・タブレット：1本指パン移動＆2本指ピンチズーム（背面スクロール完全ブロック）
    let touchMode = 'none'; // 'pan' | 'pinch'
    let touchStartX = 0;
    let touchStartY = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let lastTapTime = 0;

    const getTouchDistance = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    viewport.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.touches.length === 1) {
          const now = Date.now();
          if (now - lastTapTime < 280) {
            if (scale > 1) {
              scale = 1;
              tx = 0;
              ty = 0;
            } else {
              scale = 2.5;
            }
            applyTransform(true);
            lastTapTime = 0;
            return;
          }
          lastTapTime = now;

          touchMode = 'pan';
          touchStartX = e.touches[0].clientX - tx;
          touchStartY = e.touches[0].clientY - ty;
        } else if (e.touches.length === 2) {
          touchMode = 'pinch';
          pinchStartDist = getTouchDistance(e.touches[0], e.touches[1]);
          pinchStartScale = scale;
        }
      },
      { passive: false }
    );

    viewport.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (touchMode === 'pan' && e.touches.length === 1 && scale > 1) {
          tx = e.touches[0].clientX - touchStartX;
          ty = e.touches[0].clientY - touchStartY;
          applyTransform(false);
        } else if (touchMode === 'pinch' && e.touches.length === 2 && pinchStartDist > 0) {
          const dist = getTouchDistance(e.touches[0], e.touches[1]);
          setScale(pinchStartScale * (dist / pinchStartDist), false);
        }
      },
      { passive: false }
    );

    viewport.addEventListener(
      'touchend',
      (e) => {
        if (e.touches.length === 0) {
          touchMode = 'none';
        } else if (e.touches.length === 1) {
          touchMode = 'pan';
          touchStartX = e.touches[0].clientX - tx;
          touchStartY = e.touches[0].clientY - ty;
        }
      },
      { passive: false }
    );
  },
});

// =============================================================
// 4. 3Dモデルプラグイン（STL / 3MF ビューア - Three.js）
// =============================================================
registerMediaPlugin({
  id: '3d',
  label: '3Dモデル',
  icon: 'fa-solid fa-cube',
  color: '#06b6d4',
  match: (f) => {
    const m = (f.mimeType || '').toLowerCase();
    const n = (f.name || '').toLowerCase();
    return (
      n.endsWith('.stl') ||
      n.endsWith('.3mf') ||
      m.includes('stl') ||
      m.includes('3mf') ||
      m === 'application/sla'
    );
  },
  render: async (file, container, ctxHelper) => {
    if (!window.THREE) {
      container.innerHTML = `<p class="has-text-danger p-4">3D表示ライブラリの読み込みに失敗しました。ページを再読み込みしてください。</p>`;
      return;
    }

    container.innerHTML = `
      <div id="mp-3d-wrapper" class="mp-3d-wrapper">
        <div id="mp-3d-loading" style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; z-index: 5;">
          <span class="icon is-large has-text-info"><i class="fa-solid fa-cube fa-spin fa-2x"></i></span>
          <p class="is-size-7 has-text-grey-light mt-2">3Dモデルデータを解析しています...</p>
        </div>

        <div class="mp-floating-toolbar" onclick="event.stopPropagation()">
          <button id="mp-3d-autorotate-btn" type="button" class="button is-small is-info" title="自動回転のON/OFF">
            <span class="icon is-small"><i class="fa-solid fa-arrows-rotate"></i></span>
            <span>自動回転: ON</span>
          </button>
          <button id="mp-3d-wire-btn" type="button" class="button is-small is-dark" title="ワイヤーフレーム表示切替">
            <span class="icon is-small"><i class="fa-solid fa-border-all"></i></span>
            <span>ワイヤー</span>
          </button>
          <button id="mp-3d-grid-btn" type="button" class="button is-small is-info" title="グリッド床の表示切替">
            <span class="icon is-small"><i class="fa-solid fa-table-cells"></i></span>
            <span>グリッド</span>
          </button>
          <button id="mp-3d-reset-btn" type="button" class="button is-small is-dark" title="カメラ視点をリセット">
            <span class="icon is-small"><i class="fa-solid fa-crosshairs"></i></span>
            <span>視点リセット</span>
          </button>
        </div>
      </div>
    `;

    const wrapper = document.getElementById('mp-3d-wrapper');
    const loadingEl = document.getElementById('mp-3d-loading');
    if (!wrapper) return;

    try {
      const res = await fetch(file.streamUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await res.arrayBuffer();

      const width = wrapper.clientWidth || 640;
      const height = wrapper.clientHeight || 480;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b1220);

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 1000);
      camera.position.set(4.2, 3.2, 4.8);

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputEncoding = THREE.sRGBEncoding;
      wrapper.appendChild(renderer.domElement);

      // ライティング設定（立体感がはっきり出る3点照明＋環境光）
      const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.85);
      scene.add(hemiLight);

      const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.9);
      dirLight1.position.set(5, 8, 6);
      scene.add(dirLight1);

      const dirLight2 = new THREE.DirectionalLight(0x7dd3fc, 0.45);
      dirLight2.position.set(-6, -3, -5);
      scene.add(dirLight2);

      // グリッド床
      const gridHelper = new THREE.GridHelper(8, 16, 0x38bdf8, 0x1e293b);
      scene.add(gridHelper);

      // モデルのパース（STL / 3MF）
      const nameLower = (file.name || '').toLowerCase();
      let targetObject = null;
      const meshes = [];

      if (nameLower.endsWith('.3mf') || (file.mimeType || '').toLowerCase().includes('3mf')) {
        const ThreeMFLoaderClass = THREE.ThreeMFLoader || THREE['3MFLoader'];
        if (!ThreeMFLoaderClass) throw new Error('3MFLoaderが読み込まれていません');
        const loader = new ThreeMFLoaderClass();
        targetObject = loader.parse(buffer);
        targetObject.traverse((child) => {
          if (child.isMesh) {
            if (!child.material) {
              child.material = new THREE.MeshStandardMaterial({
                color: 0x38bdf8,
                metalness: 0.15,
                roughness: 0.45,
              });
            }
            meshes.push(child);
          }
        });
      } else {
        if (!THREE.STLLoader) throw new Error('STLLoaderが読み込まれていません');
        const loader = new THREE.STLLoader();
        const geometry = loader.parse(buffer);
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          metalness: 0.18,
          roughness: 0.42,
        });
        const mesh = new THREE.Mesh(geometry, material);
        meshes.push(mesh);
        targetObject = mesh;
      }

      // バウンディングボックス計算＆中央配置・正規化スケーリング
      const box = new THREE.Box3().setFromObject(targetObject);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const normScale = 3.6 / maxDim;

      const pivot = new THREE.Group();
      targetObject.position.set(-center.x, -center.y, -center.z);
      pivot.add(targetObject);
      pivot.scale.setScalar(normScale);
      // 底面がグリッド床（y=0）付近に接地するよう調整
      pivot.position.y = (size.y * normScale) / 2;
      scene.add(pivot);

      if (loadingEl) loadingEl.remove();

      // OrbitControls（マウス＆タッチの回転・ズーム・平行移動）
      const controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.target.set(0, (size.y * normScale) / 2, 0);
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.8;
      controls.update();

      // ツールバー制御
      const autoRotBtn = document.getElementById('mp-3d-autorotate-btn');
      const wireBtn = document.getElementById('mp-3d-wire-btn');
      const gridBtn = document.getElementById('mp-3d-grid-btn');
      const resetBtn = document.getElementById('mp-3d-reset-btn');

      if (autoRotBtn) {
        autoRotBtn.addEventListener('click', () => {
          controls.autoRotate = !controls.autoRotate;
          autoRotBtn.classList.toggle('is-info', controls.autoRotate);
          autoRotBtn.classList.toggle('is-dark', !controls.autoRotate);
          autoRotBtn.innerHTML = controls.autoRotate
            ? '<span class="icon is-small"><i class="fa-solid fa-arrows-rotate"></i></span><span>自動回転: ON</span>'
            : '<span class="icon is-small"><i class="fa-solid fa-arrows-rotate"></i></span><span>自動回転: OFF</span>';
        });
      }

      let isWireframe = false;
      if (wireBtn) {
        wireBtn.addEventListener('click', () => {
          isWireframe = !isWireframe;
          wireBtn.classList.toggle('is-info', isWireframe);
          wireBtn.classList.toggle('is-dark', !isWireframe);
          meshes.forEach((m) => {
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => (mat.wireframe = isWireframe));
            } else if (m.material) {
              m.material.wireframe = isWireframe;
            }
          });
        });
      }

      if (gridBtn) {
        gridBtn.addEventListener('click', () => {
          gridHelper.visible = !gridHelper.visible;
          gridBtn.classList.toggle('is-info', gridHelper.visible);
          gridBtn.classList.toggle('is-dark', !gridHelper.visible);
        });
      }

      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          camera.position.set(4.2, 3.2, 4.8);
          controls.target.set(0, (size.y * normScale) / 2, 0);
          controls.update();
        });
      }

      // リサイズ追従
      const handleResize = () => {
        if (!wrapper || !renderer) return;
        const w = wrapper.clientWidth;
        const h = wrapper.clientHeight;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      };
      window.addEventListener('resize', handleResize);
      let resizeObserver = null;
      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(wrapper);
      }

      let animId = null;
      let disposed = false;
      const animate = () => {
        if (disposed) return;
        animId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      ctxHelper.registerCleanup(() => {
        disposed = true;
        if (animId) cancelAnimationFrame(animId);
        window.removeEventListener('resize', handleResize);
        if (resizeObserver) resizeObserver.disconnect();
        controls.dispose();
        meshes.forEach((m) => {
          if (m.geometry) m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else if (m.material) {
            m.material.dispose();
          }
        });
        renderer.dispose();
      });
    } catch (err) {
      container.innerHTML = `
        <div class="has-text-centered p-5" style="max-width: 440px;">
          <span class="icon is-large has-text-danger mb-2"><i class="fa-solid fa-triangle-exclamation fa-2x"></i></span>
          <h4 class="title is-5 has-text-white mb-2">3Dモデルの読み込みに失敗しました</h4>
          <p class="is-size-7 has-text-grey-light">${escapeHtml(err.message || 'ファイル形式を確認してください')}</p>
        </div>
      `;
    }
  },
});

// =============================================================
// 5. スライド・パワポ・PDF プラグイン
// =============================================================
registerMediaPlugin({
  id: 'slides',
  label: 'スライド・資料',
  icon: 'fa-solid fa-display',
  color: '#f59e0b',
  match: (f) => {
    const m = f.mimeType || '';
    const n = (f.name || '').toLowerCase();
    return (
      m === 'application/pdf' ||
      m === 'application/vnd.google-apps.presentation' ||
      m === 'application/vnd.google-apps.document' ||
      m.includes('presentationml') ||
      m.includes('ms-powerpoint') ||
      n.endsWith('.pdf') ||
      n.endsWith('.pptx') ||
      n.endsWith('.ppt')
    );
  },
  render: (file, container) => {
    const mime = file.mimeType || '';
    const nameLower = (file.name || '').toLowerCase();
    const isGoogleSlides = mime === 'application/vnd.google-apps.presentation';
    const isPptx =
      mime.includes('presentationml') ||
      mime.includes('ms-powerpoint') ||
      nameLower.endsWith('.pptx') ||
      nameLower.endsWith('.ppt');

    if (isGoogleSlides && file.id) {
      const embedUrl = `https://docs.google.com/presentation/d/${encodeURIComponent(file.id)}/embed?start=false&loop=false&delayms=3000`;
      container.innerHTML = `
        <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #0f172a; overflow: hidden;">
          <iframe
            src="${escapeHtml(embedUrl)}"
            style="width: 100%; height: 100%; border: none; background: #000;"
            allowfullscreen="true"
            mozallowfullscreen="true"
            webkitallowfullscreen="true"
            title="${escapeHtml(file.name)}"
          ></iframe>
        </div>
      `;
      return;
    }

    if (isPptx && file.id) {
      const previewUrl = `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview`;
      container.innerHTML = `
        <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #0f172a; overflow: hidden;">
          <iframe
            src="${escapeHtml(previewUrl)}"
            style="width: 100%; height: 100%; border: none; background: #1e293b;"
            allowfullscreen="true"
            title="${escapeHtml(file.name)}"
          ></iframe>
        </div>
      `;
      return;
    }

    const pdfUrl = `${file.streamUrl}&exportPdf=1#toolbar=0&navpanes=0&view=Fit`;
    container.innerHTML = `
      <div style="width: 100%; height: 100%; display: flex; flex-direction: column; background: #0f172a; overflow: hidden;">
        <iframe
          src="${escapeHtml(pdfUrl)}"
          style="width: 100%; height: 100%; border: none; background: #1e293b;"
          title="${escapeHtml(file.name)}"
        ></iframe>
      </div>
    `;
  },
});

// =============================================================
// 6. HTML・Web作品プラグイン（サンドボックス隔離実行）
// =============================================================
registerMediaPlugin({
  id: 'html',
  label: 'HTML・Web作品',
  icon: 'fa-solid fa-code',
  color: '#10b981',
  match: (f) => {
    const m = f.mimeType || '';
    const n = (f.name || '').toLowerCase();
    return m === 'text/html' || n.endsWith('.html') || n.endsWith('.htm');
  },
  render: async (file, container) => {
    try {
      const res = await fetch(file.streamUrl);
      const htmlText = await res.text();
      container.innerHTML = `
        <div style="width: 100%; height: 100%; background: #ffffff; overflow: hidden; display: flex; flex-direction: column;">
          <div style="background: #1e293b; color: #94a3b8; font-size: 0.75rem; padding: 0.35rem 0.75rem; display: flex; justify-content: space-between; align-items: center;">
            <span><i class="fa-solid fa-shield-halved has-text-success mr-1"></i>サンドボックス安全モードでHTML作品を実行中</span>
            <span>${escapeHtml(file.name)}</span>
          </div>
          <iframe
            id="mp-html-sandbox"
            sandbox="allow-scripts"
            style="width: 100%; flex: 1 1 auto; border: none; background: #ffffff;"
            title="${escapeHtml(file.name)}"
          ></iframe>
        </div>
      `;
      const iframe = document.getElementById('mp-html-sandbox');
      if (iframe) {
        iframe.srcdoc = htmlText;
      }
    } catch (e) {
      container.innerHTML = `<p class="has-text-danger">HTML作品の読み込みに失敗しました。</p>`;
    }
  },
});

// =============================================================
// 7. フォールバック汎用プラグイン
// =============================================================
registerMediaPlugin({
  id: 'other',
  label: 'その他ファイル',
  icon: 'fa-solid fa-file',
  color: '#64748b',
  match: () => true,
  render: (file, container) => {
    container.innerHTML = `
      <div class="has-text-centered p-5" style="max-width: 440px;">
        <span class="icon is-large has-text-grey-light mb-3"><i class="fa-solid fa-file-lines fa-3x"></i></span>
        <h4 class="title is-5 has-text-white mb-2">${escapeHtml(file.name)}</h4>
        <p class="is-size-7 has-text-grey-light mb-4">
          このファイル形式（${escapeHtml(file.mimeType)}）はブラウザ内プレビューに未対応です。
        </p>
        ${
          MediaPlayerRegistry.allowDownload
            ? `<a href="${escapeHtml(file.streamUrl)}&download=1" class="button is-info">
                <span class="icon"><i class="fa-solid fa-download"></i></span>
                <span>ファイルをダウンロード</span>
              </a>`
            : ''
        }
      </div>
    `;
  },
});