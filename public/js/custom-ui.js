// =============================================================
// サイト独自UI統一モジュール（/js/custom-ui.js）
// 対象: カラーピッカー(28色テンプレ) / セレクト / チェック / ラジオ / 数値 / ツールチップ
// =============================================================
(function () {
  const RECENT_COLOR_KEY = 'it_club_recent_colors';

  const COLOR_PRESETS = [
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
      label: 'ソフト・パステル',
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

  // -------------------------------------------------------------
  // 1. 共通カスタムCSS注入（チェックボックス・ラジオ・スクロールバー・各UI）
  // -------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('site-custom-ui-styles')) return;
    const style = document.createElement('style');
    style.id = 'site-custom-ui-styles';
    style.textContent = `
      /* ネイティブ要素の視覚的隠蔽（JS操作は維持） */
      .cui-hidden-native {
        position: absolute !important;
        width: 1px !important;
        height: 1px !important;
        opacity: 0 !important;
        pointer-events: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
      }

      /* カスタムスクロールバー */
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-track { background: rgba(148, 163, 184, 0.12); border-radius: 999px; }
      ::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.45); border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: var(--aqua-primary, #0ea5e9); }

      /* カスタムチェックボックス＆ラジオボタン（独自スイッチ類は除外） */
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore),
      input[type="radio"]:not(.cui-ignore) {
        appearance: none;
        -webkit-appearance: none;
        width: 1.15em;
        height: 1.15em;
        border: 2px solid rgba(148, 163, 184, 0.7);
        background-color: var(--bulma-scheme-main, #ffffff);
        display: inline-grid;
        place-content: center;
        vertical-align: -0.18em;
        cursor: pointer;
        flex-shrink: 0;
        transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.1s ease;
      }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore) { border-radius: 5px; }
      input[type="radio"]:not(.cui-ignore) { border-radius: 50%; }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore):hover,
      input[type="radio"]:not(.cui-ignore):hover {
        border-color: var(--aqua-primary, #0ea5e9);
      }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore):checked {
        background-color: var(--aqua-primary, #0ea5e9);
        border-color: var(--aqua-primary, #0ea5e9);
      }
      input[type="checkbox"]:not(#easy-mode-toggle):not(.cui-ignore):checked::before {
        content: "";
        width: 0.62em;
        height: 0.62em;
        background-color: #ffffff;
        clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
      }
      input[type="radio"]:not(.cui-ignore):checked {
        border-color: var(--aqua-primary, #0ea5e9);
      }
      input[type="radio"]:not(.cui-ignore):checked::before {
        content: "";
        width: 0.55em;
        height: 0.55em;
        border-radius: 50%;
        background-color: var(--aqua-primary, #0ea5e9);
      }

      /* カスタムセレクトボックス */
      .cui-select-wrap { position: relative; width: 100%; min-width: 0; display: inline-block; }
      .select.is-small .cui-select-trigger { min-height: 2em; padding: 0.25rem 0.65rem; font-size: 0.82rem; }
      .cui-select-trigger {
        width: 100%;
        min-height: 2.5rem;
        padding: 0.45rem 0.8rem;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        font-size: 0.92rem;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        cursor: pointer;
        text-align: left;
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .cui-select-trigger:hover { border-color: var(--aqua-primary, #0ea5e9); }
      .cui-select-wrap.is-open .cui-select-trigger {
        border-color: var(--aqua-primary, #0ea5e9);
        box-shadow: 0 0 0 0.15em color-mix(in srgb, var(--aqua-primary, #0ea5e9) 25%, transparent);
      }
      .cui-select-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .cui-select-caret { font-size: 0.75rem; opacity: 0.7; transition: transform 0.18s ease; flex-shrink: 0; }
      .cui-select-wrap.is-open .cui-select-caret { transform: rotate(180deg); }
      .cui-select-menu {
        position: fixed;
        z-index: 10040;
        max-height: 250px;
        overflow-y: auto;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background-color: var(--bulma-scheme-main, #ffffff);
        box-shadow: 0 14px 32px rgba(15, 23, 42, 0.22);
        padding: 0.32rem;
        animation: cuiPopIn 0.13s ease;
      }
      .cui-select-menu.hidden { display: none !important; }
      .cui-select-item {
        padding: 0.48rem 0.7rem;
        border-radius: 6px;
        font-size: 0.9rem;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .cui-select-item:hover { background-color: color-mix(in srgb, var(--aqua-primary, #0ea5e9) 12%, transparent); }
      .cui-select-item.is-selected {
        background-color: color-mix(in srgb, var(--aqua-primary, #0ea5e9) 18%, transparent);
        font-weight: 700;
        color: var(--aqua-deep, var(--aqua-primary, #0ea5e9));
      }

      /* カスタム数値ステッパー（input[type="number"]） */
      input[type="number"]::-webkit-inner-spin-button,
      input[type="number"]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
      input[type="number"] { -moz-appearance: textfield; }
      .cui-num-wrap {
        display: inline-flex;
        align-items: stretch;
        width: 100%;
        border: 1px solid rgba(148, 163, 184, 0.45);
        border-radius: 7px;
        overflow: hidden;
        background-color: var(--bulma-scheme-main, #ffffff);
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .cui-num-wrap:focus-within {
        border-color: var(--aqua-primary, #0ea5e9);
        box-shadow: 0 0 0 0.15em color-mix(in srgb, var(--aqua-primary, #0ea5e9) 25%, transparent);
      }
      .field.has-addons .cui-num-wrap { border-top-right-radius: 0; border-bottom-right-radius: 0; }
      .cui-num-wrap input[type="number"] {
        border: none !important;
        box-shadow: none !important;
        text-align: center;
        padding-left: 0.35rem;
        padding-right: 0.35rem;
        min-width: 0;
        flex: 1;
      }
      .cui-num-btn {
        width: 32px;
        border: none;
        background: rgba(148, 163, 184, 0.12);
        color: inherit;
        font-weight: 700;
        font-size: 0.95rem;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: background-color 0.14s ease, color 0.14s ease;
      }
      .cui-num-btn:hover { background: var(--aqua-primary, #0ea5e9); color: #ffffff; }

      /* カスタムツールチップ */
      .cui-tooltip {
        position: fixed;
        z-index: 10080;
        background: #0f172a;
        color: #f8fafc;
        font-size: 0.76rem;
        font-weight: 600;
        padding: 0.35rem 0.65rem;
        border-radius: 7px;
        border: 1px solid rgba(56, 189, 248, 0.35);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
        pointer-events: none;
        max-width: 260px;
        line-height: 1.4;
        animation: cuiPopIn 0.12s ease;
      }
      .cui-tooltip.hidden { display: none !important; }

      /* カスタムカラーピッカー */
      .cp-trigger-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        min-height: 2.5rem;
        padding: 0.35rem 0.7rem;
        border-radius: 7px;
        border: 1px solid rgba(148, 163, 184, 0.45);
        background-color: var(--bulma-scheme-main, #ffffff);
        color: inherit;
        font-size: 0.86rem;
        font-weight: 600;
        cursor: pointer;
        user-select: none;
      }
      .cp-trigger-btn:hover, .cp-trigger-btn.is-open { border-color: var(--aqua-primary, #0ea5e9); }
      .field.has-addons .cp-trigger-btn { border-top-right-radius: 0; border-bottom-right-radius: 0; }
      .cp-trigger-swatch {
        width: 20px; height: 20px; border-radius: 5px;
        border: 1px solid rgba(148, 163, 184, 0.55); flex-shrink: 0;
      }
      .cp-trigger-hex { font-family: ui-monospace, monospace; font-size: 0.82rem; }
      .cp-popover {
        position: fixed; z-index: 10060; width: 292px; max-width: calc(100vw - 1.5rem);
        border-radius: 13px; border: 1px solid rgba(148, 163, 184, 0.35);
        background-color: var(--bulma-scheme-main, #ffffff); color: inherit;
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.26); padding: 0.8rem;
        animation: cuiPopIn 0.14s ease;
      }
      .cp-popover.hidden { display: none !important; }
      .cp-tabs { display: flex; gap: 0.25rem; padding: 0.2rem; border-radius: 8px; background: rgba(148, 163, 184, 0.14); margin-bottom: 0.7rem; }
      .cp-tab-btn { flex: 1; border: none; background: transparent; color: inherit; font-size: 0.78rem; font-weight: 700; padding: 0.32rem; border-radius: 6px; cursor: pointer; }
      .cp-tab-btn.is-active { background: var(--aqua-primary, #0ea5e9); color: #ffffff; }
      .cp-group-title { font-size: 0.7rem; font-weight: 700; color: #64748b; margin: 0.5rem 0 0.35rem; }
      .cp-group-title:first-child { margin-top: 0; }
      .cp-swatch-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 0.38rem; }
      .cp-swatch-item { width: 100%; aspect-ratio: 1/1; border-radius: 7px; border: 1px solid rgba(148, 163, 184, 0.45); cursor: pointer; padding: 0; transition: transform 0.1s ease; }
      .cp-swatch-item:hover { transform: scale(1.1); }
      .cp-swatch-item.is-selected { box-shadow: 0 0 0 2px var(--bulma-scheme-main, #fff), 0 0 0 4px var(--aqua-primary, #0ea5e9); }
      .cp-sv-box { position: relative; width: 100%; height: 126px; border-radius: 8px; overflow: hidden; cursor: crosshair; touch-action: none; border: 1px solid rgba(148, 163, 184, 0.35); margin-bottom: 0.6rem; }
      .cp-sv-white { position: absolute; inset: 0; background: linear-gradient(to right, #fff, rgba(255,255,255,0)); }
      .cp-sv-black { position: absolute; inset: 0; background: linear-gradient(to top, #000, rgba(0,0,0,0)); }
      .cp-sv-thumb { position: absolute; width: 15px; height: 15px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,0.45); transform: translate(-50%, -50%); pointer-events: none; }
      .cp-hue-bar { position: relative; width: 100%; height: 13px; border-radius: 999px; background: linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%); cursor: pointer; touch-action: none; margin-bottom: 0.65rem; }
      .cp-hue-thumb { position: absolute; top: 50%; width: 17px; height: 17px; border-radius: 50%; background: #fff; border: 2px solid #0f172a; transform: translate(-50%, -50%); pointer-events: none; }
      .cp-footer { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.65rem; padding-top: 0.6rem; border-top: 1px solid rgba(148, 163, 184, 0.25); }
      .cp-footer-preview { width: 28px; height: 28px; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.45); flex-shrink: 0; }
      .cp-hex-input { flex: 1; min-width: 0; height: 28px; padding: 0 0.45rem; border-radius: 6px; border: 1px solid rgba(148, 163, 184, 0.45); background: var(--bulma-scheme-main, #fff); color: inherit; font-family: ui-monospace, monospace; font-size: 0.82rem; font-weight: 600; }
      .cp-done-btn { height: 28px; padding: 0 0.7rem; border-radius: 6px; border: none; background: var(--aqua-primary, #0ea5e9); color: #fff; font-size: 0.78rem; font-weight: 700; cursor: pointer; }

      @keyframes cuiPopIn {
        from { opacity: 0; transform: translateY(-3px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
    `;
    document.head.appendChild(style);
  }

  // -------------------------------------------------------------
  // 2. カスタムセレクトボックス（<select> 自動置換）
  // -------------------------------------------------------------
  let activeSelectMenu = null;
  let activeSelectWrap = null;

  function closeSelectMenu() {
    if (activeSelectMenu) activeSelectMenu.classList.add('hidden');
    if (activeSelectWrap) activeSelectWrap.classList.remove('is-open');
    activeSelectMenu = null;
    activeSelectWrap = null;
  }

  function enhanceSelect(select) {
    if (!select || select.dataset.cuiEnhanced === '1' || select.classList.contains('cui-ignore')) return;
    select.dataset.cuiEnhanced = '1';

    const bulmaWrapper = select.closest('.select');
    if (bulmaWrapper) {
      bulmaWrapper.classList.remove('select');
      bulmaWrapper.style.width = '100%';
    }

    select.classList.add('cui-hidden-native');
    select.setAttribute('tabindex', '-1');

    const wrap = document.createElement('div');
    wrap.className = 'cui-select-wrap';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cui-select-trigger';
    trigger.innerHTML = `<span class="cui-select-label"></span><i class="fa-solid fa-chevron-down cui-select-caret"></i>`;

    const menu = document.createElement('div');
    menu.className = 'cui-select-menu hidden';
    document.body.appendChild(menu);

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    wrap.appendChild(trigger);

    const syncOptions = () => {
      const opts = Array.from(select.options);
      const current = opts[select.selectedIndex] || opts[0];
      trigger.querySelector('.cui-select-label').textContent = current ? current.textContent : '';
      menu.innerHTML = opts
        .map(
          (o, idx) => `
          <div class="cui-select-item ${idx === select.selectedIndex ? 'is-selected' : ''}" data-idx="${idx}">
            <span>${o.textContent}</span>
            ${idx === select.selectedIndex ? '<i class="fa-solid fa-check is-size-7"></i>' : ''}
          </div>`
        )
        .join('');

      menu.querySelectorAll('.cui-select-item').forEach((item) => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = Number(item.dataset.idx);
          select.selectedIndex = idx;
          syncOptions();
          closeSelectMenu();
          select.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
    };

    syncOptions();

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const wasOpen = activeSelectWrap === wrap && !menu.classList.contains('hidden');
      closeSelectMenu();
      if (wasOpen) return;

      syncOptions();
      menu.classList.remove('hidden');
      wrap.classList.add('is-open');
      activeSelectMenu = menu;
      activeSelectWrap = wrap;

      const rect = trigger.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      let top = rect.bottom + 4;
      if (top + menuRect.height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - menuRect.height - 4);
      }
      menu.style.top = `${top}px`;
      menu.style.left = `${rect.left}px`;
      menu.style.width = `${rect.width}px`;
    });

    // JSからの select.value / selectedIndex 変更を検知
    const valDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (valDesc && valDesc.configurable) {
      Object.defineProperty(select, 'value', {
        get() { return valDesc.get.call(this); },
        set(v) { valDesc.set.call(this, v); syncOptions(); },
      });
    }
    const obs = new MutationObserver(syncOptions);
    obs.observe(select, { childList: true, subtree: true, attributes: true });
  }

  // -------------------------------------------------------------
  // 3. カスタム数値入力ステッパー（<input type="number">）
  // -------------------------------------------------------------
  function enhanceNumberInput(input) {
    if (!input || input.dataset.cuiEnhanced === '1' || input.classList.contains('cui-ignore')) return;
    input.dataset.cuiEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'cui-num-wrap';
    if (input.style.width) {
      wrap.style.width = input.style.width;
      input.style.width = '';
    }

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'cui-num-btn';
    decBtn.textContent = '−';

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'cui-num-btn';
    incBtn.textContent = '＋';

    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(decBtn);
    wrap.appendChild(input);
    wrap.appendChild(incBtn);

    const stepBy = (dir) => {
      const step = parseFloat(input.step) || 1;
      const min = input.min !== '' ? parseFloat(input.min) : -Infinity;
      const max = input.max !== '' ? parseFloat(input.max) : Infinity;
      const cur = parseFloat(input.value) || 0;
      const decimals = (String(step).split('.')[1] || '').length;
      let next = Math.min(max, Math.max(min, cur + dir * step));
      input.value = decimals > 0 ? next.toFixed(decimals) : String(next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    decBtn.addEventListener('click', () => stepBy(-1));
    incBtn.addEventListener('click', () => stepBy(1));
  }

  // -------------------------------------------------------------
  // 4. カスタムツールチップ（title属性を独自吹き出し化）
  // -------------------------------------------------------------
  let tooltipEl = null;
  function setupTooltips() {
    if (tooltipEl) return;
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'cui-tooltip hidden';
    document.body.appendChild(tooltipEl);

    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('[title], [data-cui-title]');
      if (!target) return;
      if (target.hasAttribute('title')) {
        const txt = target.getAttribute('title');
        if (!txt) return;
        target.dataset.cuiTitle = txt;
        target.removeAttribute('title');
      }
      const text = target.dataset.cuiTitle;
      if (!text) return;
      tooltipEl.textContent = text;
      tooltipEl.classList.remove('hidden');

      const rect = target.getBoundingClientRect();
      const tipRect = tooltipEl.getBoundingClientRect();
      let top = rect.top - tipRect.height - 6;
      if (top < 6) top = rect.bottom + 6;
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(6, Math.min(window.innerWidth - tipRect.width - 6, left));
      tooltipEl.style.top = `${top}px`;
      tooltipEl.style.left = `${left}px`;
    });

    document.addEventListener('mouseout', (e) => {
      if (e.target.closest('[data-cui-title]') && tooltipEl) {
        tooltipEl.classList.add('hidden');
      }
    });
  }

  // -------------------------------------------------------------
  // 5. カスタムカラーピッカー（28色テンプレート＋2D調整）
  // -------------------------------------------------------------
  let cpPopover = null, cpInput = null, cpTrigger = null, cpTab = 'presets';
  let cpHsv = { h: 199, s: 0.94, v: 0.91 }, cpInternal = false;

  function normHex(hex) {
    if (!hex || typeof hex !== 'string') return null;
    let c = hex.trim();
    if (!c.startsWith('#')) c = '#' + c;
    if (/^#[0-9a-fA-F]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : null;
  }

  function hexToHsv(hex) {
    const n = normHex(hex) || '#0ea5e9';
    const r = parseInt(n.slice(1, 3), 16) / 255;
    const g = parseInt(n.slice(3, 5), 16) / 255;
    const b = parseInt(n.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return { h: Math.round(h * 360), s: max === 0 ? 0 : d / max, v: max };
  }

  function hsvToHex(h, s, v) {
    const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const f = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${f(r)}${f(g)}${f(b)}`;
  }

  function getRecentColors() {
    try { return JSON.parse(localStorage.getItem(RECENT_COLOR_KEY) || '[]').slice(0, 6); }
    catch (_) { return []; }
  }

  function pushRecentColor(hex) {
    const n = normHex(hex);
    if (!n) return;
    try {
      const next = [n, ...getRecentColors().filter((c) => c !== n)].slice(0, 6);
      localStorage.setItem(RECENT_COLOR_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function closeColorPopover(save) {
    if (!cpPopover) return;
    if (save && cpInput) pushRecentColor(cpInput.value);
    cpPopover.classList.add('hidden');
    if (cpTrigger) cpTrigger.classList.remove('is-open');
    cpInput = null;
    cpTrigger = null;
  }

  function updateColorVisuals(hex) {
    if (!cpPopover) return;
    const n = normHex(hex) || '#0ea5e9';
    cpPopover.querySelector('#cp-footer-preview').style.backgroundColor = n;
    const hexIn = cpPopover.querySelector('#cp-hex-input');
    if (document.activeElement !== hexIn) hexIn.value = n.toUpperCase();
    cpPopover.querySelector('#cp-sv-box').style.backgroundColor = `hsl(${cpHsv.h}, 100%, 50%)`;
    cpPopover.querySelector('#cp-sv-thumb').style.left = `${cpHsv.s * 100}%`;
    cpPopover.querySelector('#cp-sv-thumb').style.top = `${(1 - cpHsv.v) * 100}%`;
    cpPopover.querySelector('#cp-hue-thumb').style.left = `${(cpHsv.h / 360) * 100}%`;
    cpPopover.querySelectorAll('.cp-swatch-item').forEach((el) => {
      el.classList.toggle('is-selected', el.dataset.hex === n);
    });
  }

  function applyColor(hex, save) {
    const n = normHex(hex);
    if (!n || !cpInput) return;
    cpInternal = true;
    cpInput.value = n;
    cpInternal = false;
    if (cpTrigger) {
      cpTrigger.querySelector('.cp-trigger-swatch').style.backgroundColor = n;
      cpTrigger.querySelector('.cp-trigger-hex').textContent = n.toUpperCase();
    }
    updateColorVisuals(n);
    if (save) pushRecentColor(n);
    cpInput.dispatchEvent(new Event('input', { bubbles: true }));
    cpInput.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function ensureColorPopover() {
    if (cpPopover) return cpPopover;
    const div = document.createElement('div');
    div.className = 'cp-popover hidden';
    div.innerHTML = `
      <div class="cp-tabs">
        <button type="button" class="cp-tab-btn is-active" data-tab="presets">テンプレート</button>
        <button type="button" class="cp-tab-btn" data-tab="custom">自由に調整</button>
      </div>
      <div id="cp-pane-presets"></div>
      <div id="cp-pane-custom" class="hidden">
        <div class="cp-sv-box" id="cp-sv-box">
          <div class="cp-sv-white"></div><div class="cp-sv-black"></div>
          <div class="cp-sv-thumb" id="cp-sv-thumb"></div>
        </div>
        <div class="cp-hue-bar" id="cp-hue-bar"><div class="cp-hue-thumb" id="cp-hue-thumb"></div></div>
      </div>
      <div class="cp-footer">
        <div class="cp-footer-preview" id="cp-footer-preview"></div>
        <input type="text" class="cp-hex-input" id="cp-hex-input" maxlength="7" />
        <button type="button" class="cp-done-btn" id="cp-done-btn">決定</button>
      </div>
    `;
    document.body.appendChild(div);
    cpPopover = div;

    div.querySelectorAll('.cp-tab-btn').forEach((b) => {
      b.addEventListener('click', () => {
        cpTab = b.dataset.tab;
        div.querySelectorAll('.cp-tab-btn').forEach((x) => x.classList.toggle('is-active', x.dataset.tab === cpTab));
        div.querySelector('#cp-pane-presets').classList.toggle('hidden', cpTab !== 'presets');
        div.querySelector('#cp-pane-custom').classList.toggle('hidden', cpTab !== 'custom');
      });
    });

    const bindDrag = (el, fn) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        fn(e);
        const mv = (ev) => fn(ev);
        const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
        el.addEventListener('pointermove', mv);
        el.addEventListener('pointerup', up);
      });
    };

    const svBox = div.querySelector('#cp-sv-box');
    bindDrag(svBox, (e) => {
      const r = svBox.getBoundingClientRect();
      cpHsv.s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      cpHsv.v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
      applyColor(hsvToHex(cpHsv.h, cpHsv.s, cpHsv.v), false);
    });

    const hueBar = div.querySelector('#cp-hue-bar');
    bindDrag(hueBar, (e) => {
      const r = hueBar.getBoundingClientRect();
      cpHsv.h = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 360);
      applyColor(hsvToHex(cpHsv.h, cpHsv.s, cpHsv.v), false);
    });

    const hexIn = div.querySelector('#cp-hex-input');
    hexIn.addEventListener('input', () => {
      const n = normHex(hexIn.value);
      if (n) {
        const p = hexToHsv(n);
        cpHsv = { h: p.s === 0 ? cpHsv.h : p.h, s: p.s, v: p.v };
        applyColor(n, false);
      }
    });
    hexIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closeColorPopover(true); } });
    div.querySelector('#cp-done-btn').addEventListener('click', () => closeColorPopover(true));
    return div;
  }

  function enhanceColorInput(input) {
    if (!input || input.dataset.cuiEnhanced === '1') return;
    input.dataset.cuiEnhanced = '1';

    const initHex = normHex(input.value) || '#0ea5e9';
    input.classList.add('cui-hidden-native');
    input.setAttribute('tabindex', '-1');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cp-trigger-btn';
    trigger.innerHTML = `
      <span class="cp-trigger-swatch" style="background:${initHex};"></span>
      <span class="cp-trigger-hex">${initHex.toUpperCase()}</span>
      <i class="fa-solid fa-chevron-down is-size-7" style="opacity:0.65;"></i>
    `;
    input.insertAdjacentElement('afterend', trigger);

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pop = ensureColorPopover();
      const wasOpen = cpTrigger === trigger && !pop.classList.contains('hidden');
      closeColorPopover(true);
      if (wasOpen) return;

      cpInput = input;
      cpTrigger = trigger;
      trigger.classList.add('is-open');
      const cur = normHex(input.value) || '#0ea5e9';
      cpHsv = hexToHsv(cur);

      const recent = getRecentColors();
      const groups = recent.length
        ? [{ label: '最近使った色', colors: recent.map((h) => ({ hex: h, name: h.toUpperCase() })) }, ...COLOR_PRESETS]
        : COLOR_PRESETS;
      const pane = pop.querySelector('#cp-pane-presets');
      pane.innerHTML = groups
        .map(
          (g) => `<div class="cp-group-title">${g.label}</div><div class="cp-swatch-grid">${g.colors
            .map((c) => `<button type="button" class="cp-swatch-item ${c.hex === cur ? 'is-selected' : ''}" style="background:${c.hex};" data-hex="${c.hex}" data-cui-title="${c.name}"></button>`)
            .join('')}</div>`
        )
        .join('');
      pane.querySelectorAll('[data-hex]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const h = btn.dataset.hex;
          const p = hexToHsv(h);
          cpHsv = { h: p.s === 0 ? cpHsv.h : p.h, s: p.s, v: p.v };
          applyColor(h, true);
        });
      });

      pop.classList.remove('hidden');
      updateColorVisuals(cur);

      const rect = trigger.getBoundingClientRect();
      const pRect = pop.getBoundingClientRect();
      let top = rect.bottom + 6;
      if (top + pRect.height > window.innerHeight - 8) top = Math.max(8, rect.top - pRect.height - 6);
      let left = Math.min(rect.left, window.innerWidth - pRect.width - 8);
      pop.style.top = `${top}px`;
      pop.style.left = `${Math.max(8, left)}px`;
    });

    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.configurable) {
      Object.defineProperty(input, 'value', {
        get() { return desc.get.call(this); },
        set(v) {
          desc.set.call(this, v);
          if (!cpInternal) {
            const n = normHex(v);
            if (n) {
              trigger.querySelector('.cp-trigger-swatch').style.backgroundColor = n;
              trigger.querySelector('.cp-trigger-hex').textContent = n.toUpperCase();
              if (cpInput === input && cpPopover && !cpPopover.classList.contains('hidden')) {
                cpHsv = hexToHsv(n);
                updateColorVisuals(n);
              }
            }
          }
        },
      });
    }
  }

  // -------------------------------------------------------------
  // 6. 全体スキャン＆動的要素監視
  // -------------------------------------------------------------
  function scanAll(root = document) {
    root.querySelectorAll('input[type="color"]').forEach(enhanceColorInput);
    root.querySelectorAll('select').forEach(enhanceSelect);
    root.querySelectorAll('input[type="number"]').forEach(enhanceNumberInput);
  }

  function init() {
    injectStyles();
    setupTooltips();
    scanAll();

    document.addEventListener('pointerdown', (e) => {
      if (activeSelectMenu && !activeSelectMenu.contains(e.target) && (!activeSelectWrap || !activeSelectWrap.contains(e.target))) {
        closeSelectMenu();
      }
      if (cpPopover && !cpPopover.classList.contains('hidden') && !cpPopover.contains(e.target) && (!cpTrigger || !cpTrigger.contains(e.target))) {
        closeColorPopover(true);
      }
    });

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            if (node.matches) {
              if (node.matches('input[type="color"]')) enhanceColorInput(node);
              if (node.matches('select')) enhanceSelect(node);
              if (node.matches('input[type="number"]')) enhanceNumberInput(node);
            }
            if (node.querySelectorAll) scanAll(node);
          }
        });
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();