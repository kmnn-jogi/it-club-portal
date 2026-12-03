// =============================================================
// プラグイン式メディアプレイヤー（media-player.js）
// =============================================================

const MediaPlayerRegistry = {
  plugins: [],
  currentFiles: [],
  currentIndex: -1,
  allowDownload: false,
  activeObjectUrls: [],
  activeAudioCtx: null,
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

  const modal = document.getElementById('media-player-modal');
  if (modal) modal.classList.add('is-active');
  renderCurrentMediaItem();
}

function closeMediaPlayer() {
  cleanupActiveMediaResources();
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
      });
    }
  }
}

document.addEventListener('keydown', (e) => {
  const modal = document.getElementById('media-player-modal');
  if (!modal || !modal.classList.contains('is-active')) return;
  if (e.key === 'Escape') closeMediaPlayer();
});

// =============================================================
// 標準プラグイン登録（映像 / オーディオ / 画像 / スライド・PDF / HTML / 汎用）
// =============================================================

// 1. 映像プラグイン（ループ再生ON/OFF切替 ＋ ダウンロード禁止時は保存操作ブロック）
registerMediaPlugin({
  id: 'video',
  label: '映像',
  icon: 'fa-solid fa-film',
  color: '#0ea5e9',
  match: (f) => (f.mimeType || '').startsWith('video/'),
  render: (file, container) => {
    const canDownload = Boolean(MediaPlayerRegistry.allowDownload);
    const guardAttrs = canDownload
      ? ''
      : 'controlslist="nodownload noplaybackrate" disablepictureinpicture oncontextmenu="return false;"';

    container.innerHTML = `
      <div id="mp-video-wrapper" style="width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #000; padding: 0.5rem;">
        <video
          id="mp-video-el"
          src="${escapeHtml(file.streamUrl)}"
          controls
          autoplay
          loop
          playsinline
          ${guardAttrs}
          style="max-width: 100%; max-height: 68vh; width: auto; height: auto; border-radius: 6px; outline: none;"
        ></video>
        <div style="margin-top: 0.6rem; display: flex; align-items: center; gap: 0.5rem;">
          <button id="mp-video-loop-btn" type="button" class="button is-small is-info">
            <span class="icon"><i class="fa-solid fa-repeat"></i></span>
            <span>ループ再生: ON</span>
          </button>
        </div>
      </div>
    `;

    const videoEl = document.getElementById('mp-video-el');
    const wrapperEl = document.getElementById('mp-video-wrapper');
    if (videoEl && !canDownload) {
      videoEl.disablePictureInPicture = true;
      const blockSave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      };
      videoEl.addEventListener('contextmenu', blockSave);
      if (wrapperEl) wrapperEl.addEventListener('contextmenu', blockSave);
      videoEl.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
        }
      });
    }

    const loopBtn = document.getElementById('mp-video-loop-btn');
    if (videoEl && loopBtn) {
      loopBtn.addEventListener('click', () => {
        videoEl.loop = !videoEl.loop;
        if (videoEl.loop) {
          loopBtn.classList.remove('is-dark');
          loopBtn.classList.add('is-info');
          loopBtn.innerHTML = `<span class="icon"><i class="fa-solid fa-repeat"></i></span><span>ループ再生: ON</span>`;
        } else {
          loopBtn.classList.remove('is-info');
          loopBtn.classList.add('is-dark');
          loopBtn.innerHTML = `<span class="icon"><i class="fa-solid fa-repeat"></i></span><span>ループ再生: OFF</span>`;
        }
      });
    }
  },
});

// 2. オーディオプラグイン（リアルタイム波形スペクトラム付き）
registerMediaPlugin({
  id: 'audio',
  label: 'サウンド・BGM',
  icon: 'fa-solid fa-music',
  color: '#8b5cf6',
  match: (f) => (f.mimeType || '').startsWith('audio/'),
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

// 3. 画像プラグイン（ズーム切替対応）
registerMediaPlugin({
  id: 'image',
  label: '画像・イラスト',
  icon: 'fa-solid fa-image',
  color: '#ec4899',
  match: (f) => (f.mimeType || '').startsWith('image/'),
  render: (file, container) => {
    container.innerHTML = `
      <div style="width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: auto; padding: 0.75rem;">
        <img
          id="mp-image-el"
          src="${escapeHtml(file.streamUrl)}"
          alt="${escapeHtml(file.name)}"
          style="max-width: 100%; max-height: 70vh; object-fit: contain; border-radius: 6px; cursor: zoom-in; transition: transform 0.2s ease;"
        />
        <p class="is-size-7 has-text-grey-light mt-2">画像をクリックすると拡大 / 原寸表示を切り替えられます</p>
      </div>
    `;
    const img = document.getElementById('mp-image-el');
    if (img) {
      let zoomed = false;
      img.addEventListener('click', () => {
        zoomed = !zoomed;
        img.style.maxHeight = zoomed ? 'none' : '70vh';
        img.style.maxWidth = zoomed ? 'none' : '100%';
        img.style.cursor = zoomed ? 'zoom-out' : 'zoom-in';
      });
    }
  },
});

// 4. スライド・パワポ・PDF プラグイン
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
        <div style="width: 100%; height: 74vh; display: flex; flex-direction: column; background: #0f172a; border-radius: 8px; overflow: hidden;">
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
        <div style="width: 100%; height: 74vh; display: flex; flex-direction: column; background: #0f172a; border-radius: 8px; overflow: hidden;">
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
      <div style="width: 100%; height: 74vh; display: flex; flex-direction: column; background: #0f172a; border-radius: 8px; overflow: hidden;">
        <iframe
          src="${escapeHtml(pdfUrl)}"
          style="width: 100%; height: 100%; border: none; background: #1e293b;"
          title="${escapeHtml(file.name)}"
        ></iframe>
      </div>
    `;
  },
});

// 5. HTML・Web作品プラグイン（サンドボックス隔離実行）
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
        <div style="width: 100%; height: 74vh; background: #ffffff; border-radius: 8px; overflow: hidden; display: flex; flex-direction: column;">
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

// 6. フォールバック汎用プラグイン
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