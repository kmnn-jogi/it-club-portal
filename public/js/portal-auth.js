// =============================================================
// ポータル共通認証ガード・ハンバーガーメニュー・ユーティリティ（portal-auth.js）
// =============================================================

/**
 * ポータルページの認証状態を確認する
 * @param {Object} options
 * @param {boolean} options.inlineLock trueなら同一ページ内のロック画面を表示、falseなら/portalへリダイレクト
 */
async function requirePortalAuth(options = { inlineLock: false }) {
  try {
    const res = await memberFetch('/api/site-status');
    const status = await res.json();
    if (status.authorized) {
      if (status.token && !siteToken) {
        siteToken = status.token;
        sessionStorage.setItem('it_club_site_token', siteToken);
      }
      renderPortalShell();
      return true;
    }
  } catch (_) {}

  if (options.inlineLock) {
    document.getElementById('site-lock-screen')?.classList.remove('hidden');
    return false;
  }

  const redirectTo = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.replace(`/portal/?redirect=${redirectTo}`);
  return false;
}

// 共通ナビバー・左スライドハンバーガーメニュー・フッターを描画
// 共通ナビバー（common.jsの統一機能を使用）＆フッターを描画
function renderPortalShell() {
  let cachedObj = {};
  try {
    const cached = localStorage.getItem(SITE_BRANDING_CACHE_KEY);
    if (cached) cachedObj = JSON.parse(cached);
  } catch (_) {}

  const settings = Object.assign({}, cachedObj, (appData && appData.settings) || {});

  if (typeof renderUnifiedSiteNavbar === 'function') {
    renderUnifiedSiteNavbar(settings);
  }

  const footerHost = document.getElementById('portal-footer-host');
  if (footerHost) {
    footerHost.innerHTML = `
      <footer class="footer py-5">
        <div class="content has-text-centered">
          <div class="gemini-badge mb-2">
            <span class="icon gemini-sparkle"><i class="fa-solid fa-wand-magic-sparkles"></i></span>
            <span>Built with Gemini</span>
          </div>
          <p class="is-size-7 has-text-grey mt-1">&copy; <span data-site-name>情報技術部</span> 部内ポータル</p>
        </div>
      </footer>
    `;
  }

  if (Object.keys(settings).length > 0 && typeof applySiteBrandingAndTheme === 'function') {
    applySiteBrandingAndTheme(settings);
  }
}

// 共通データ取得（ブランディングキャッシュ同期付き）
async function fetchPortalPublicData() {
  const res = await memberFetch('/api/public-data');
  if (!res.ok) return null;
  appData = await res.json();
  const s = appData.settings || {};
  if (typeof applySiteBrandingAndTheme === 'function') {
    applySiteBrandingAndTheme(s);
    try {
      localStorage.setItem(SITE_BRANDING_CACHE_KEY, JSON.stringify(s));
    } catch (_) {}
  }
  return appData;
}

// ヒーロー背景スタイル適用
function applyHeroDesign(settings = {}, elementId = 'main-hero-section') {
  const hero = document.getElementById(elementId);
  if (!hero) return;

  const mode = settings.hero_bg_mode || 'default';
  const color = settings.hero_bg_color || '#0ea5e9';
  const image = settings.hero_bg_image || '';
  const mainColor = settings.site_main_color || '#0ea5e9';

  hero.classList.remove('is-default-theme', 'has-bg-image');
  hero.style.background = '';
  hero.style.backgroundImage = '';

  if (mode === 'color') {
    hero.style.background = color;
  } else if (mode === 'image' && image) {
    hero.classList.add('has-bg-image');
    hero.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
  } else {
    hero.style.background = `linear-gradient(135deg, var(--aqua-light, ${mainColor}) 0%, ${mainColor} 55%, var(--aqua-deep, ${mainColor}) 100%)`;
  }
}

// リッチテキストサニタイズ＆URL自動リンク化
function formatRichContent(rawHtml) {
  if (!rawHtml) return '詳細本文はありません。';
  const template = document.createElement('template');
  template.innerHTML = rawHtml;

  const allowedTags = new Set([
    'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE',
    'H2', 'H3', 'H4', 'HR',
    'BR', 'P', 'DIV', 'SPAN', 'FONT', 'UL', 'OL', 'LI',
    'A', 'IMG', 'IFRAME', 'BLOCKQUOTE', 'CODE', 'PRE',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'
  ]);

  function sanitizeNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent;
      const urlRegex = /(https?:\/\/[^\s<>"'）)」』】]+)/g;
      if (!urlRegex.test(text)) return;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      text.replace(urlRegex, (match, url, offset) => {
        if (offset > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, offset)));
        }
        const a = document.createElement('a');
        a.href = url;
        a.textContent = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        frag.appendChild(a);
        lastIdx = offset + match.length;
      });
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode.replaceChild(frag, node);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      node.remove();
      return;
    }

    const tag = node.tagName;
    if (!allowedTags.has(tag)) {
      const textNode = document.createTextNode(node.textContent);
      node.parentNode.replaceChild(textNode, node);
      return;
    }

    if (tag === 'IFRAME') {
      const src = (node.getAttribute('src') || '').trim();
      const width = node.getAttribute('width') || '100%';
      const height = node.getAttribute('height') || '420';
      while (node.attributes.length > 0) {
        node.removeAttribute(node.attributes[0].name);
      }
      if (/^https:\/\//i.test(src)) {
        node.setAttribute('src', src);
        node.setAttribute('width', width);
        node.setAttribute('height', height);
        node.setAttribute('frameborder', '0');
        node.setAttribute('allowfullscreen', 'true');
        node.setAttribute('loading', 'lazy');
      } else {
        node.remove();
      }
      return;
    }

    if (tag === 'IMG') {
      const src = (node.getAttribute('src') || '').trim();
      const alt = (node.getAttribute('alt') || '作品画像').trim();
      while (node.attributes.length > 0) {
        node.removeAttribute(node.attributes[0].name);
      }
      if (/^(https:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(src)) {
        node.setAttribute('src', src);
        node.setAttribute('alt', alt);
        node.setAttribute('loading', 'lazy');
      } else {
        node.remove();
      }
      return;
    }

    const color = node.style ? node.style.color : '';
    const fontColorAttr = tag === 'FONT' ? node.getAttribute('color') : '';
    const hrefAttr = tag === 'A' ? node.getAttribute('href') : '';

    while (node.attributes.length > 0) {
      node.removeAttribute(node.attributes[0].name);
    }

    if (color) node.style.color = color;
    if (fontColorAttr) node.style.color = fontColorAttr;

    if (tag === 'A') {
      if (hrefAttr && /^https?:\/\//i.test(hrefAttr.trim())) {
        node.setAttribute('href', hrefAttr.trim());
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      } else {
        node.removeAttribute('href');
      }
      return;
    }

    Array.from(node.childNodes).forEach(sanitizeNode);
  }

  Array.from(template.content.childNodes).forEach(sanitizeNode);
  return template.innerHTML;
}
