// =============================================================
// サイト独自カラーピッカー（OS標準 <input type="color"> 自動置換）
// テーマ別テンプレート28色・履歴・2Dカラーエリア・HEX入力対応
// =============================================================
(function () {
  const RECENT_STORAGE_KEY = 'it_club_recent_colors';

  // カラーテンプレート定義（カテゴリ別28色）
  const COLOR_PRESET_GROUPS = [
    {
      label: 'テーマ・アクセント',
      colors: [
        { hex: '#0ea5e9', name: 'スカイブルー（標準）' },
        { hex: '#2563eb', name: 'ロイヤルブルー' },
        { hex: '#0284c7', name: 'オーシャンブルー' },
        { hex: '#0d9488', name: 'ティール' },
        { hex: '#10b981', name: 'エメラルド' },
        { hex: '#16a34a', name: 'フォレストグリーン' },
        { hex: '#eab308', name: 'サンフラワー' },
        { hex: '#f97316', name: 'サンセットオレンジ' },
        { hex: '#ef4444', name: 'クリムゾンレッド' },
        { hex: '#e11d48', name: 'ローズピンク' },
        { hex: '#8b5cf6', name: 'バイオレット' },
        { hex: '#6366f1', name: 'インディゴ' },
      ],
    },
    {
      label: 'ソフト・パステル（背景・バッジ向け）',
      colors: [
        { hex: '#bae6fd', name: 'ペールスカイ' },
        { hex: '#a7f3d0', name: 'ミントグリーン' },
        { hex: '#fef08a', name: 'クリームイエロー' },
        { hex: '#fed7aa', name: 'ピーチ' },
        { hex: '#fecdd3', name: 'サクラピンク' },
        { hex: '#ddd6fe', name: 'ラベンダー' },
        { hex: '#e2e8f0', name: 'クールグレー' },
        { hex: '#ffffff', name: 'ピュアホワイト' },
      ],
    },
    {
      label: 'ダーク・モノトーン',
      colors: [
        { hex: '#0f172a', name: 'ミッドナイトネイビー' },
        { hex: '#1e293b', name: 'スレートダーク' },
        { hex: '#334155', name: 'チャコール' },
        { hex: '#475569', name: 'スチールグレー' },
        { hex: '#18181b', name: 'ジェットブラック' },
        { hex: '#1e1b4b', name: 'ディープインディゴ' },
        { hex: '#064e3b', name: 'ディープグリーン' },
        { hex: '#4c0519', name: 'ボルドー' },
      ],
    },
  ];

  // スタイル注入
  function injectStyles() {
    if (document.getElementById('custom-cp-styles')) return;
    const style = document.createElement('style');
    style.id = 'custom-cp-styles';
    style.textContent = `
      .cp-native-hidden {
        position: absolute !important;
        width: 1px !important;
        height: 1px !important;
        opacity: 0 !important;
        pointer-events: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
      }

      .cp-trigger-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        min-height: 2.5rem;
        padding: 0.38rem 0.75rem;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        font-size: 0.88rem;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
        user-select: none;
      }

      .cp-trigger-btn:hover {
        border-color: var(--aqua-primary, #0ea5e9);
      }

      .cp-trigger-btn.is-open {
        border-color: var(--aqua-primary, #0ea5e9);
        box-shadow: 0 0 0 0.16em color-mix(in srgb, var(--aqua-primary, #0ea5e9) 25%, transparent);
      }

      .field.has-addons .cp-trigger-btn {
        border-top-right-radius: 0;
        border-bottom-right-radius: 0;
      }

      .cp-trigger-swatch {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        border: 1px solid rgba(148, 163, 184, 0.55);
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25);
        flex-shrink: 0;
      }

      .cp-trigger-hex {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 0.84rem;
        letter-spacing: 0.03em;
      }

      .cp-trigger-caret {
        font-size: 0.72rem;
        opacity: 0.65;
        margin-left: 0.1rem;
      }

      /* フローティングポップオーバー */
      .cp-popover {
        position: fixed;
        z-index: 10050;
        width: 296px;
        max-width: calc(100vw - 1.5rem);
        border-radius: 14px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.26);
        padding: 0.85rem;
        animation: cpPopIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
      }

      .cp-popover.hidden {
        display: none !important;
      }

      @keyframes cpPopIn {
        from { opacity: 0; transform: translateY(-4px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .cp-tabs {
        display: flex;
        gap: 0.3rem;
        padding: 0.22rem;
        border-radius: 8px;
        background: rgba(148, 163, 184, 0.14);
        margin-bottom: 0.75rem;
      }

      .cp-tab-btn {
        flex: 1;
        border: none;
        background: transparent;
        color: inherit;
        font-size: 0.78rem;
        font-weight: 700;
        padding: 0.35rem 0.5rem;
        border-radius: 6px;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
      }

      .cp-tab-btn.is-active {
        background-color: var(--aqua-primary, #0ea5e9);
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(14, 165, 233, 0.3);
      }

      .cp-group-title {
        font-size: 0.72rem;
        font-weight: 700;
        color: #64748b;
        margin-bottom: 0.38rem;
        margin-top: 0.55rem;
      }

      .cp-group-title:first-child {
        margin-top: 0;
      }

      .cp-swatch-grid {
        display: grid;
        grid-template-columns: repeat(6, 1fr);
        gap: 0.42rem;
      }

      .cp-swatch-item {
        width: 100%;
        aspect-ratio: 1 / 1;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        cursor: pointer;
        position: relative;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
        padding: 0;
      }

      .cp-swatch-item:hover {
        transform: scale(1.1);
        z-index: 2;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
      }

      .cp-swatch-item.is-selected {
        box-shadow: 0 0 0 2px var(--bulma-scheme-main, #ffffff), 0 0 0 4px var(--aqua-primary, #0ea5e9);
        transform: scale(1.06);
      }

      /* 2D 彩度・明度ピッカー */
      .cp-sv-box {
        position: relative;
        width: 100%;
        height: 132px;
        border-radius: 9px;
        overflow: hidden;
        cursor: crosshair;
        touch-action: none;
        border: 1px solid rgba(148, 163, 184, 0.35);
        margin-bottom: 0.65rem;
      }

      .cp-sv-white {
        position: absolute;
        inset: 0;
        background: linear-gradient(to right, #ffffff, rgba(255, 255, 255, 0));
      }

      .cp-sv-black {
        position: absolute;
        inset: 0;
        background: linear-gradient(to top, #000000, rgba(0, 0, 0, 0));
      }

      .cp-sv-thumb {
        position: absolute;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        border: 2.5px solid #ffffff;
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45), 0 2px 5px rgba(0, 0, 0, 0.35);
        transform: translate(-50%, -50%);
        pointer-events: none;
      }

      /* 色相スライダー */
      .cp-hue-bar {
        position: relative;
        width: 100%;
        height: 14px;
        border-radius: 999px;
        background: linear-gradient(
          to right,
          #ff0000 0%,
          #ffff00 17%,
          #00ff00 33%,
          #00ffff 50%,
          #0000ff 67%,
          #ff00ff 83%,
          #ff0000 100%
        );
        cursor: pointer;
        touch-action: none;
        border: 1px solid rgba(148, 163, 184, 0.35);
        margin-bottom: 0.75rem;
      }

      .cp-hue-thumb {
        position: absolute;
        top: 50%;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #ffffff;
        border: 2px solid #0f172a;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
        transform: translate(-50%, -50%);
        pointer-events: none;
      }

      /* 下部 HEX入力・確定バー */
      .cp-footer {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        margin-top: 0.75rem;
        padding-top: 0.65rem;
        border-top: 1px solid rgba(148, 163, 184, 0.25);
      }

      .cp-footer-preview {
        width: 30px;
        height: 30px;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        flex-shrink: 0;
      }

      .cp-hex-input {
        flex: 1;
        min-width: 0;
        height: 30px;
        padding: 0 0.5rem;
        border-radius: 6px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 0.84rem;
        font-weight: 600;
      }

      .cp-done-btn {
        height: 30px;
        padding: 0 0.75rem;
        border-radius: 6px;
        border: none;
        background-color: var(--aqua-primary, #0ea5e9);
        color: #ffffff;
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
      }

      .cp-done-btn:hover {
        filter: brightness(0.94);
      }
    `;
    document.head.appendChild(style);
  }

  // 色変換ユーティリティ
  function normalizeHex(hex) {
    if (!hex || typeof hex !== 'string') return '#0ea5e9';
    let clean = hex.trim();
    if (!clean.startsWith('#')) clean = '#' + clean;
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
      clean = '#' + clean[1] + clean[1] + clean[2] + clean[2] + clean[3] + clean[3];
    }
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      return clean.toLowerCase();
    }
    return null;
  }

  function hexToHsv(hex) {
    const norm = normalizeHex(hex) || '#0ea5e9';
    const r = parseInt(norm.slice(1, 3), 16) / 255;
    const g = parseInt(norm.slice(3, 5), 16) / 255;
    const b = parseInt(norm.slice(5, 7), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    const s = max === 0 ? 0 : d / max;
    const v = max;

    if (d !== 0) {
      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          break;
        case g:
          h = ((b - r) / d + 2) / 6;
          break;
        case b:
          h = ((r - g) / d + 4) / 6;
          break;
      }
    }
    return { h: Math.round(h * 360), s, v };
  }

  function hsvToHex(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;

    if (h >= 0 && h < 60) { r = c; g = x; b = 0; }
    else if (h >= 60 && h < 120) { r = x; g = c; b = 0; }
    else if (h >= 120 && h < 180) { r = 0; g = c; b = x; }
    else if (h >= 180 && h < 240) { r = 0; g = x; b = c; }
    else if (h >= 240 && h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }

    const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function getRecentColors() {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
      return Array.isArray(list) ? list.slice(0, 6) : [];
    } catch (_) {
      return [];
    }
  }

  function pushRecentColor(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return;
    try {
      const prev = getRecentColors().filter((c) => c !== norm);
      prev.unshift(norm);
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(prev.slice(0, 6)));
    } catch (_) {}
  }

  // 共有ポップオーバーUI（シングルトン）
  let popoverEl = null;
  let activeInput = null;
  let activeTrigger = null;
  let activeTab = 'presets'; // 'presets' | 'custom'
  let currentHsv = { h: 199, s: 0.94, v: 0.91 };
  let isInternalSetting = false;

  function ensurePopover() {
    if (popoverEl) return popoverEl;

    const div = document.createElement('div');
    div.id = 'site-custom-color-popover';
    div.className = 'cp-popover hidden';
    div.innerHTML = `
      <div class="cp-tabs">
        <button type="button" class="cp-tab-btn is-active" data-cp-tab="presets">
          <i class="fa-solid fa-swatchbook mr-1"></i>テンプレート
        </button>
        <button type="button" class="cp-tab-btn" data-cp-tab="custom">
          <i class="fa-solid fa-sliders mr-1"></i>自由に調整
        </button>
      </div>

      <div id="cp-pane-presets"></div>

      <div id="cp-pane-custom" class="hidden">
        <div class="cp-sv-box" id="cp-sv-box">
          <div class="cp-sv-white"></div>
          <div class="cp-sv-black"></div>
          <div class="cp-sv-thumb" id="cp-sv-thumb"></div>
        </div>
        <div class="cp-hue-bar" id="cp-hue-bar">
          <div class="cp-hue-thumb" id="cp-hue-thumb"></div>
        </div>
      </div>

      <div class="cp-footer">
        <div class="cp-footer-preview" id="cp-footer-preview"></div>
        <input type="text" class="cp-hex-input" id="cp-hex-input" maxlength="7" placeholder="#0ea5e9" />
        <button type="button" class="cp-done-btn" id="cp-done-btn">決定</button>
      </div>
    `;
    document.body.appendChild(div);
    popoverEl = div;

    // タブ切替
    div.querySelectorAll('.cp-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.cpTab;
        syncPopoverTabs();
      });
    });

    // 2D 彩度・明度ドラッグ操作
    const svBox = div.querySelector('#cp-sv-box');
    const handleSvPointer = (e) => {
      const rect = svBox.getBoundingClientRect();
      const s = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const v = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
      currentHsv = { h: currentHsv.h, s, v };
      applyColorToActive(hsvToHex(currentHsv.h, s, v), false);
    };
    svBox.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      svBox.setPointerCapture(e.pointerId);
      handleSvPointer(e);
      const onMove = (ev) => handleSvPointer(ev);
      const onUp = () => {
        svBox.removeEventListener('pointermove', onMove);
        svBox.removeEventListener('pointerup', onUp);
      };
      svBox.addEventListener('pointermove', onMove);
      svBox.addEventListener('pointerup', onUp);
    });

    // 色相スライダードラッグ操作
    const hueBar = div.querySelector('#cp-hue-bar');
    const handleHuePointer = (e) => {
      const rect = hueBar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const h = Math.round(ratio * 360);
      currentHsv = { h, s: currentHsv.s, v: currentHsv.v };
      applyColorToActive(hsvToHex(h, currentHsv.s, currentHsv.v), false);
    };
    hueBar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hueBar.setPointerCapture(e.pointerId);
      handleHuePointer(e);
      const onMove = (ev) => handleHuePointer(ev);
      const onUp = () => {
        hueBar.removeEventListener('pointermove', onMove);
        hueBar.removeEventListener('pointerup', onUp);
      };
      hueBar.addEventListener('pointermove', onMove);
      hueBar.addEventListener('pointerup', onUp);
    });

    // HEX直接入力
    const hexInput = div.querySelector('#cp-hex-input');
    hexInput.addEventListener('input', () => {
      const norm = normalizeHex(hexInput.value);
      if (norm) {
        const parsed = hexToHsv(norm);
        currentHsv = {
          h: parsed.s === 0 ? currentHsv.h : parsed.h,
          s: parsed.s,
          v: parsed.v,
        };
        applyColorToActive(norm, false);
      }
    });
    hexInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        closePopover(true);
      }
    });

    // 決定ボタン
    div.querySelector('#cp-done-btn').addEventListener('click', () => {
      closePopover(true);
    });

    // 外側クリックで閉じる
    document.addEventListener('pointerdown', (e) => {
      if (!popoverEl || popoverEl.classList.contains('hidden')) return;
      if (popoverEl.contains(e.target)) return;
      if (activeTrigger && activeTrigger.contains(e.target)) return;
      closePopover(true);
    });

    window.addEventListener('resize', () => {
      if (popoverEl && !popoverEl.classList.contains('hidden')) {
        positionPopover();
      }
    });

    return popoverEl;
  }

  function syncPopoverTabs() {
    if (!popoverEl) return;
    popoverEl.querySelectorAll('.cp-tab-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.cpTab === activeTab);
    });
    popoverEl.querySelector('#cp-pane-presets').classList.toggle('hidden', activeTab !== 'presets');
    popoverEl.querySelector('#cp-pane-custom').classList.toggle('hidden', activeTab !== 'custom');
  }

  function renderPresetSwatches(selectedHex) {
    if (!popoverEl) return;
    const host = popoverEl.querySelector('#cp-pane-presets');
    const recent = getRecentColors();
    const groups = recent.length > 0
      ? [{ label: '最近使った色', colors: recent.map((hex) => ({ hex, name: hex.toUpperCase() })) }, ...COLOR_PRESET_GROUPS]
      : COLOR_PRESET_GROUPS;

    host.innerHTML = groups
      .map(
        (g) => `
        <div class="cp-group-title">${g.label}</div>
        <div class="cp-swatch-grid">
          ${g.colors
            .map(
              (c) => `
            <button type="button"
              class="cp-swatch-item ${c.hex === selectedHex ? 'is-selected' : ''}"
              style="background-color: ${c.hex};"
              title="${c.name} (${c.hex.toUpperCase()})"
              data-cp-hex="${c.hex}">
            </button>`
            )
            .join('')}
        </div>`
      )
      .join('');

    host.querySelectorAll('[data-cp-hex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.cpHex;
        const parsed = hexToHsv(hex);
        currentHsv = {
          h: parsed.s === 0 ? currentHsv.h : parsed.h,
          s: parsed.s,
          v: parsed.v,
        };
        applyColorToActive(hex, true);
      });
    });
  }

  function updatePopoverVisuals(hex) {
    if (!popoverEl) return;
    const norm = normalizeHex(hex) || '#0ea5e9';
    popoverEl.querySelector('#cp-footer-preview').style.backgroundColor = norm;

    const hexInput = popoverEl.querySelector('#cp-hex-input');
    if (document.activeElement !== hexInput) {
      hexInput.value = norm.toUpperCase();
    }

    // 2Dエリア＆スライダー更新
    const svBox = popoverEl.querySelector('#cp-sv-box');
    const svThumb = popoverEl.querySelector('#cp-sv-thumb');
    const hueThumb = popoverEl.querySelector('#cp-hue-thumb');
    svBox.style.backgroundColor = `hsl(${currentHsv.h}, 100%, 50%)`;
    svThumb.style.left = `${currentHsv.s * 100}%`;
    svThumb.style.top = `${(1 - currentHsv.v) * 100}%`;
    hueThumb.style.left = `${(currentHsv.h / 360) * 100}%`;

    // スウォッチの選択枠更新
    popoverEl.querySelectorAll('.cp-swatch-item').forEach((el) => {
      el.classList.toggle('is-selected', el.dataset.cpHex === norm);
    });
  }

  function applyColorToActive(hex, saveRecent) {
    const norm = normalizeHex(hex);
    if (!norm || !activeInput) return;

    isInternalSetting = true;
    activeInput.value = norm;
    isInternalSetting = false;

    if (activeTrigger) {
      updateTriggerVisual(activeTrigger, norm);
    }
    updatePopoverVisuals(norm);

    if (saveRecent) {
      pushRecentColor(norm);
    }

    // 既存の oninput / onchange ハンドラを発火させる
    activeInput.dispatchEvent(new Event('input', { bubbles: true }));
    activeInput.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function positionPopover() {
    if (!popoverEl || !activeTrigger) return;
    const rect = activeTrigger.getBoundingClientRect();
    const popRect = popoverEl.getBoundingClientRect();
    const margin = 8;

    let top = rect.bottom + 6;
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - popRect.height - 6);
    }

    let left = rect.left;
    if (left + popRect.width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - popRect.width - margin);
    }

    popoverEl.style.top = `${top}px`;
    popoverEl.style.left = `${left}px`;
  }

  function openPopoverFor(input, trigger) {
    const pop = ensurePopover();

    if (activeTrigger && activeTrigger !== trigger) {
      activeTrigger.classList.remove('is-open');
    }

    // 同じボタンを再クリックしたら閉じる
    if (activeTrigger === trigger && !pop.classList.contains('hidden')) {
      closePopover(true);
      return;
    }

    activeInput = input;
    activeTrigger = trigger;
    trigger.classList.add('is-open');

    const currentHex = normalizeHex(input.value) || '#0ea5e9';
    currentHsv = hexToHsv(currentHex);

    renderPresetSwatches(currentHex);
    syncPopoverTabs();
    pop.classList.remove('hidden');
    updatePopoverVisuals(currentHex);
    positionPopover();
  }

  function closePopover(saveRecent) {
    if (!popoverEl) return;
    if (saveRecent && activeInput) {
      pushRecentColor(activeInput.value);
    }
    popoverEl.classList.add('hidden');
    if (activeTrigger) {
      activeTrigger.classList.remove('is-open');
    }
    activeInput = null;
    activeTrigger = null;
  }

  function updateTriggerVisual(trigger, hex) {
    const norm = normalizeHex(hex) || '#0ea5e9';
    const swatch = trigger.querySelector('.cp-trigger-swatch');
    const label = trigger.querySelector('.cp-trigger-hex');
    if (swatch) swatch.style.backgroundColor = norm;
    if (label) label.textContent = norm.toUpperCase();
  }

  // 個別の <input type="color"> を独自ピッカーへ変換
  function enhanceColorInput(input) {
    if (!input || input.dataset.cpEnhanced === '1') return;
    input.dataset.cpEnhanced = '1';

    const initialHex = normalizeHex(input.value) || '#0ea5e9';
    input.classList.add('cp-native-hidden');
    input.setAttribute('tabindex', '-1');
    input.setAttribute('aria-hidden', 'true');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cp-trigger-btn';
    if (input.id) {
      trigger.dataset.cpTargetId = input.id;
    }
    trigger.title = 'クリックしてカラーを選択';
    trigger.innerHTML = `
      <span class="cp-trigger-swatch" style="background-color: ${initialHex};"></span>
      <span class="cp-trigger-hex">${initialHex.toUpperCase()}</span>
      <span class="cp-trigger-caret"><i class="fa-solid fa-chevron-down"></i></span>
    `;

    input.insertAdjacentElement('afterend', trigger);

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPopoverFor(input, trigger);
    });

    // JS側から input.value = '#...' と直接書き換えられたときも自動で見た目を同期
    const protoDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (protoDesc && protoDesc.configurable) {
      Object.defineProperty(input, 'value', {
        get() {
          return protoDesc.get.call(this);
        },
        set(val) {
          protoDesc.set.call(this, val);
          if (!isInternalSetting) {
            const norm = normalizeHex(val);
            if (norm) {
              updateTriggerVisual(trigger, norm);
              if (activeInput === input && popoverEl && !popoverEl.classList.contains('hidden')) {
                currentHsv = hexToHsv(norm);
                updatePopoverVisuals(norm);
              }
            }
          }
        },
      });
    }
  }

  function scanAndEnhanceAll() {
    injectStyles();
    document.querySelectorAll('input[type="color"]').forEach(enhanceColorInput);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAndEnhanceAll);
  } else {
    scanAndEnhanceAll();
  }

  // 動的に追加されたカラー入力も自動変換
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        if (node.matches && node.matches('input[type="color"]')) {
          enhanceColorInput(node);
        } else if (node.querySelectorAll) {
          node.querySelectorAll('input[type="color"]').forEach(enhanceColorInput);
        }
      });
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();