// =============================================================
// ブログ記事詳細ページスクリプト（/blog/post/index.html）
// =============================================================

let currentViewingPostId = '';
let siteBrandingName = '情報技術部';

document.addEventListener('DOMContentLoaded', async () => {
  await loadPostPageBranding();

  const params = new URLSearchParams(window.location.search);
  currentViewingPostId = (params.get('id') || '').trim();
  if (!currentViewingPostId) {
    showPostError('記事が指定されていません', 'URLに記事IDが含まれていません。');
    return;
  }

  await fetchAndRenderBlogPost(currentViewingPostId);
});

async function loadPostPageBranding() {
  try {
    const res = await fetch('/api/site-branding');
    if (!res.ok) return;
    const { branding } = await res.json();
    if (!branding) return;

    if (branding.site_name) {
      siteBrandingName = branding.site_name;
      const nameEl = document.getElementById('nav-site-name');
      if (nameEl) nameEl.textContent = branding.site_name;
    }
    if (branding.site_logo_icon) {
      const iconEl = document.getElementById('nav-site-icon');
      if (iconEl) iconEl.className = branding.site_logo_icon;
    }
    if (branding.site_main_color && typeof applySiteMainColor === 'function') {
      applySiteMainColor(branding.site_main_color);
    }
  } catch (_) {}
}

function getSavedSiteMemberToken() {
  return (
    localStorage.getItem('site_token') ||
    sessionStorage.getItem('site_token') ||
    localStorage.getItem('portal_token') ||
    localStorage.getItem('admin_token') ||
    ''
  ).trim();
}

function getSavedAdminTokenForPost() {
  return (
    localStorage.getItem('admin_token') ||
    sessionStorage.getItem('admin_token') ||
    localStorage.getItem('adminToken') ||
    ''
  ).trim();
}

async function fetchAndRenderBlogPost(id) {
  try {
    const res = await fetch(`/api/blog/public/${encodeURIComponent(id)}`);
    const data = await res.json().catch(() => ({}));

    if (res.ok && data.post) {
      renderBlogPostArticle(data.post);
      return;
    }

    // 部員限定記事の場合：保存済みトークンがあれば自動解除を試みる
    if (res.status === 401 && data.requiresMemberAuth) {
      const savedToken = getSavedSiteMemberToken();
      if (savedToken) {
        const portalRes = await fetch(`/api/portal/blog/${encodeURIComponent(id)}`, {
          headers: {
            'X-Site-Token': savedToken,
            Authorization: `Bearer ${savedToken}`,
          },
        });
        if (portalRes.ok) {
          const portalData = await portalRes.json();
          if (portalData.post) {
            renderBlogPostArticle(portalData.post);
            return;
          }
        }
      }

      // 未ログインならパスワード入力画面を表示
      document.getElementById('post-loading-box')?.classList.add('hidden');
      document.getElementById('locked-post-title').textContent = data.title || '部員限定記事';
      document.getElementById('post-member-lock-box')?.classList.remove('hidden');
      return;
    }

    if (res.status === 403) {
      showPostError('ブログ機能は現在停止中です', '公開が再開されるまでお待ちください。');
      return;
    }

    showPostError('記事が見つかりません', data.error || '指定された記事は存在しないか、非公開です。');
  } catch (e) {
    showPostError('通信エラーが発生しました', e.message);
  }
}

async function unlockMemberBlogPost(event) {
  event.preventDefault();
  const pass = document.getElementById('post-member-pass-input').value.trim();
  if (!pass) return;

  const btn = document.getElementById('btn-unlock-member-post');
  btn.classList.add('is-loading');

  try {
    const loginRes = await fetch('/api/site-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pass, rememberMode: 'local' }),
    });
    const loginData = await loginRes.json().catch(() => ({}));

    if (!loginRes.ok || !loginData.success || !loginData.token) {
      showToast(loginData.message || '部員用パスワードが違います', 'error');
      return;
    }

    localStorage.setItem('site_token', loginData.token);

    const portalRes = await fetch(`/api/portal/blog/${encodeURIComponent(currentViewingPostId)}`, {
      headers: {
        'X-Site-Token': loginData.token,
        Authorization: `Bearer ${loginData.token}`,
      },
    });
    if (!portalRes.ok) {
      showToast('記事の取得に失敗しました', 'error');
      return;
    }

    const { post } = await portalRes.json();
    document.getElementById('post-member-lock-box')?.classList.add('hidden');
    renderBlogPostArticle(post);
    showToast('部員限定記事のロックを解除しました', 'success');
  } finally {
    btn.classList.remove('is-loading');
  }
}

function showPostError(title, desc) {
  document.getElementById('post-loading-box')?.classList.add('hidden');
  document.getElementById('post-error-title').textContent = title;
  document.getElementById('post-error-desc').textContent = desc;
  document.getElementById('post-error-box')?.classList.remove('hidden');
}

function renderBlogPostArticle(post) {
  document.getElementById('post-loading-box')?.classList.add('hidden');
  document.getElementById('post-article-view')?.classList.remove('hidden');

  document.title = `${post.title} | ${siteBrandingName}`;

  // 部員限定記事の場合は「一覧へ戻る」リンクをポータルブログ一覧に向ける
  if (post.visibility !== 'public') {
    document.getElementById('nav-back-blog-link').href = '/portal/blog';
    document.getElementById('footer-back-blog-btn').href = '/portal/blog';
  }

  // 幹部ログイン済みなら編集ボタンを表示
  if (getSavedAdminTokenForPost()) {
    const editBtn = document.getElementById('btn-edit-this-post');
    editBtn.href = `/portal/blog-editor?id=${encodeURIComponent(post.id)}`;
    editBtn.classList.remove('hidden');
  }

  // アイキャッチ
  if (post.cover_image) {
    const coverWrapper = document.getElementById('post-cover-wrapper');
    const coverImg = document.getElementById('post-cover-img');
    coverImg.src = post.cover_image;
    coverImg.alt = post.title;
    coverWrapper.classList.remove('hidden');
  }

  // バッジ類
  const badgesEl = document.getElementById('post-meta-badges');
  const attrColor = post.attribute_color || '#0ea5e9';
  let badgesHtml = '';
  if (post.visibility === 'public') {
    badgesHtml += `<span class="tag is-success has-text-weight-bold"><i class="fa-solid fa-globe mr-1"></i>一般公開</span>`;
  } else {
    badgesHtml += `<span class="tag is-warning has-text-weight-bold"><i class="fa-solid fa-lock mr-1"></i>部員限定</span>`;
  }
  if (post.attribute_name) {
    badgesHtml += `<span class="tag has-text-white has-text-weight-semibold" style="background-color:${escapeHtml(
      attrColor
    )};">${escapeHtml(post.attribute_name)}</span>`;
  }
  badgesEl.innerHTML = badgesHtml;

  // 日付・タイトル・執筆者
  const pubDate = post.published_at || post.created_at || '';
  const updDate = post.updated_at && post.updated_at !== pubDate ? `（最終更新: ${post.updated_at}）` : '';
  document.getElementById('post-dates-text').textContent = pubDate ? `公開日: ${pubDate} ${updDate}` : '';
  document.getElementById('post-title-heading').textContent = post.title;
  document.getElementById('post-author-text').textContent = post.author;

  // 本文描画＆目次生成
  const bodyEl = document.getElementById('post-body-content');
  bodyEl.innerHTML = post.content || '<p class="has-text-grey">（本文がありません）</p>';
  buildArticleTableOfContents(bodyEl);

  // タグ表示
  const tagList = (post.tags || '')
    .split(/[,、]/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tagList.length > 0) {
    document.getElementById('post-tags-footer')?.classList.remove('hidden');
    document.getElementById('post-tags-list').innerHTML = tagList
      .map((t) => `<span class="tag is-info is-light is-medium">#${escapeHtml(t)}</span>`)
      .join('');
  }
}

function buildArticleTableOfContents(bodyEl) {
  const headings = bodyEl.querySelectorAll('h2, h3');
  if (headings.length < 2) return; // 見出しが2つ以上ある場合のみ目次ボックスを表示

  const tocContainer = document.getElementById('post-toc-container');
  const tocList = document.getElementById('post-toc-list');
  tocContainer.classList.remove('hidden');

  tocList.innerHTML = Array.from(headings)
    .map((h, idx) => {
      const anchorId = `blog-sec-${idx + 1}`;
      h.id = anchorId;
      const isH3 = h.tagName === 'H3';
      return `
        <li class="${isH3 ? 'is-h3' : 'has-text-weight-semibold'}">
          <a href="#${anchorId}" onclick="event.preventDefault(); document.getElementById('${anchorId}').scrollIntoView({behavior:'smooth'});">
            ${isH3 ? '└ ' : '・'}${escapeHtml(h.textContent.trim())}
          </a>
        </li>
      `;
    })
    .join('');
}

async function copyBlogPostUrl() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    showToast('記事のURLをクリップボードにコピーしました', 'success');
  } catch (_) {
    showToast('URLのコピーに失敗しました', 'error');
  }
}