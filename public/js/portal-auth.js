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
function renderPortalShell() {
  const path = window.location.pathname.replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/portal';

  const isCurrent = (target) => {
    if (target === '/portal/works' && (path === '/portal/works' || path === '/portal/work')) {
      return 'is-active';
    }
    if (target === '/portal/blog' && (path === '/portal/blog' || path === '/portal/blog/post')) {
      return 'is-active';
    }
    return path === target ? 'is-active' : '';
  };

  const navHost = document.getElementById('portal-navbar-host');
  if (navHost) {
    navHost.innerHTML = `
      <nav class="navbar has-shadow" role="navigation" aria-label="main navigation" style="padding: 0.45rem 1rem;">
        <div class="container is-flex is-align-items-center is-justify-content-space-between">
          <div class="is-flex is-align-items-center" style="min-width: 0;">
            <button type="button" class="portal-hamburger-btn" onclick="togglePortalDrawer()" aria-label="メニューを開く" title="メニューを開く">
              <i class="fa-solid fa-bars fa-lg"></i>
            </button>
            <a class="is-flex is-align-items-center has-text-weight-bold is-size-4" href="/portal" style="color: inherit; min-width: 0;">
              <span class="icon is-medium has-text-info mr-2" data-site-logo><i class="fa-solid fa-laptop-code"></i></span>
              <span data-site-name>情報技術部</span>
            </a>
          </div>
          <span class="tag is-info is-light has-text-weight-semibold is-hidden-mobile">部員専用ポータル</span>
        </div>
      </nav>

      <!-- ハンバーガーメニュー（左スライドドロワー） -->
      <div id="portal-drawer-backdrop" class="portal-drawer-backdrop" onclick="closePortalDrawer()"></div>
      <aside id="portal-drawer" class="portal-drawer" aria-label="ポータルメニュー">
        <div>
          <div class="is-flex is-align-items-center is-justify-content-space-between mb-4 pb-3" style="border-bottom: 1px solid rgba(148, 163, 184, 0.25);">
            <div class="is-flex is-align-items-center has-text-weight-bold is-size-5">
              <span class="icon has-text-info mr-2" data-site-logo><i class="fa-solid fa-laptop-code"></i></span>
              <span data-site-name>情報技術部</span>
            </div>
            <button type="button" class="delete" aria-label="閉じる" onclick="closePortalDrawer()"></button>
          </div>

          <div class="mb-5">
            <p class="portal-drawer-group-title">部員メニュー</p>
            <ul class="portal-drawer-list">
              <li>
                <a class="portal-drawer-link ${isCurrent('/portal')}" href="/portal">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-info"><i class="fa-solid fa-house"></i></span>
                    <span>ポータルホーム</span>
                  </span>
                </a>
              </li>
              <li data-portal-nav="schedule">
                <a class="portal-drawer-link ${isCurrent('/portal/schedule')}" href="/portal/schedule">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-info"><i class="fa-regular fa-calendar-check"></i></span>
                    <span>活動予定</span>
                  </span>
                </a>
              </li>
              <li data-portal-nav="works">
                <a class="portal-drawer-link ${isCurrent('/portal/works')}" href="/portal/works">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-info"><i class="fa-solid fa-code-branch"></i></span>
                    <span>作品一覧</span>
                  </span>
                </a>
              </li>
              <li data-portal-nav="blog" class="hidden">
                <a class="portal-drawer-link ${isCurrent('/portal/blog')}" href="/portal/blog">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-info"><i class="fa-solid fa-newspaper"></i></span>
                    <span>部員ブログ</span>
                  </span>
                </a>
              </li>
              <li data-portal-nav="blog-editor" class="hidden">
                <a class="portal-drawer-link ${isCurrent('/portal/blog-editor')}" href="/portal/blog-editor">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-info"><i class="fa-solid fa-pen-to-square"></i></span>
                    <span>記事を書く</span>
                  </span>
                </a>
              </li>
              <li>
                <a class="portal-drawer-link ${isCurrent('/portal/forms')}" href="/portal/forms">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-info"><i class="fa-solid fa-square-poll-vertical"></i></span>
                    <span>アンケート・フォーム</span>
                  </span>
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p class="portal-drawer-group-title">外部・管理リンク</p>
            <ul class="portal-drawer-list">
              <li>
                <a class="portal-drawer-link" href="/index.html">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-grey"><i class="fa-solid fa-globe"></i></span>
                    <span>一般公開ホーム</span>
                  </span>
                </a>
              </li>
              <li>
                <a class="portal-drawer-link" href="/admin.html">
                  <span class="portal-drawer-link-left">
                    <span class="icon is-small has-text-warning"><i class="fa-solid fa-user-shield"></i></span>
                    <span>${adminToken ? '幹部管理画面へ' : '幹部ログイン'}</span>
                  </span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div class="pt-4" style="border-top: 1px solid rgba(148, 163, 184, 0.25);">
          <p class="is-size-7 has-text-grey has-text-centered">&copy; <span data-site-name>情報技術部</span></p>
        </div>
      </aside>
    `;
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

  try {
    const cached = localStorage.getItem(SITE_BRANDING_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (typeof applySiteBrandingAndTheme === 'function') {
        applySiteBrandingAndTheme(parsed);
      }
      updatePortalDrawerMenuVisibility(parsed);
    }
  } catch (_) {}
}

function updatePortalDrawerMenuVisibility(s = {}) {
  const isEnabled = (val) => val === undefined || val === null || val === '' || val === '1' || val === 'true';
  const isBlogMaster = s.blog_enabled === '1' || s.blog_enabled === 'true';
  const isBlogShown = isBlogMaster && isEnabled(s.portal_show_blog);

  const navVisibilityMap = {
    schedule: isEnabled(s.portal_show_schedule),
    works: isEnabled(s.portal_show_works),
    blog: isBlogShown,
    'blog-editor': isBlogShown && s.blog_allow_member_post !== '0',
  };

  Object.entries(navVisibilityMap).forEach(([key, show]) => {
    document.querySelectorAll(`[data-portal-nav="${key}"]`).forEach((el) => {
      el.classList.toggle('hidden', !show);
    });
  });
}

function togglePortalDrawer() {
  const drawer = document.getElementById('portal-drawer');
  const backdrop = document.getElementById('portal-drawer-backdrop');
  if (!drawer) return;
  const opened = drawer.classList.toggle('is-open');
  backdrop?.classList.toggle('is-active', opened);
}

function closePortalDrawer() {
  document.getElementById('portal-drawer')?.classList.remove('is-open');
  document.getElementById('portal-drawer-backdrop')?.classList.remove('is-active');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closePortalDrawer();
  }
});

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
