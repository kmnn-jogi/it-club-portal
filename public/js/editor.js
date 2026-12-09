// =============================================================
// 独立型 ブログ記事エディタ スクリプト（/portal/blog-editor/index.html）
// =============================================================

let isBlogEditorAdminMode = false;
let currentBlogImageInsertTarget = 'body'; // 'body' | 'cover'
let currentBlogImageSourceTab = 'upload'; // 'upload' | 'url'
let selectedBlogRawImageFile = null;
let processedBlogImagePayload = null; // { mimeType, base64Data, dataUrl, width, height, byteSize, resizeMode }
let savedBlogEditorRange = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await requirePortalAuth())) return;
  document.getElementById('main-app-container')?.classList.remove('hidden');

  await fetchPortalPublicData();
  if (!isFeatureEnabled(appData.settings || {}, SITE_FEATURES.find((feature) => feature.id === 'portal_show_blog'))) {
    window.location.replace(window.tenantPath('/portal/'));
    return;
  }
  const blogTextColor = document.querySelector('#blog-editor-toolbar input[type="color"]');
  const mainColor = appData.settings?.site_main_color;
  if (blogTextColor && /^#[0-9a-f]{6}$/i.test(mainColor || '')) blogTextColor.value = mainColor;
  initBlogAttributesAndTags();
  setupBlogImageDropzone();

  // 幹部トークンが保存されていれば自動的に幹部モードを有効化
  await detectBlogAdminPrivileges();

  // URLパラメータ ?id= があれば既存記事を読み込む
  const params = new URLSearchParams(window.location.search);
  const editId = params.get('id');
  if (editId) {
    await loadExistingBlogPost(editId);
  }
});

function startBlogEditorTour() {
  const driverFactory = window.driver?.js?.driver;
  if (!driverFactory) {
    showToast('使い方ガイドを読み込めませんでした。ページを再読み込みしてお試しください。', 'error');
    return;
  }

  const steps = [
    {
      element: '#blog-title',
      popover: {
        title: '1. 記事タイトル',
        description: '記事の内容が分かるタイトルを入力します。例：「文化祭の展示作品を作りました」',
        side: 'bottom',
      },
    },
    {
      element: '#btn-blog-mode-preview',
      popover: {
        title: '2. プレビューで確認',
        description: '記事が公開されたときの見た目を確認できます。修正するときは「執筆」に戻ります。',
        side: 'bottom',
      },
    },
    {
      element: '#blog-editor-toolbar',
      popover: {
        title: '3. 書式ツール',
        description: '見出し・太字・リスト・画像・リンクなどを追加できます。よく使う機能はここに、表や引用などは「表・コード等」にまとまっています。',
        side: 'bottom',
      },
    },
    {
      element: '#blog-rich-editor',
      popover: {
        title: '4. 本文を書く',
        description: 'ここに本文を入力します。まずは文章を書き、必要な箇所を選択してからツールボタンを押すと、選択した文字に書式を付けられます。',
        side: 'top',
      },
    },
    {
      element: '#blog-col-meta',
      popover: {
        title: '5. サムネイルや記事情報',
        description: 'アイキャッチ画像、概要、タグなどを設定します。スマートフォンでは上の「サムネイル・設定」タブから開けます。',
        side: 'left',
      },
    },
    {
      element: window.matchMedia('(max-width: 768px)').matches
        ? '#blog-mobile-bottom-bar'
        : '#blog-editor-actions',
      popover: {
        title: '6. 保存・承認申請',
        description: '下書き保存で後から続きを書けます。部員は「承認申請」、幹部は「認証して公開」から記事を公開できます。',
        side: 'bottom',
      },
    },
  ].filter((step) => {
    const element = document.querySelector(step.element);
    return element && element.getClientRects().length > 0;
  });

  if (steps.length === 0) {
    showToast('ガイドを表示できる項目がありません', 'info');
    return;
  }

  driverFactory({
    showProgress: true,
    animate: true,
    smoothScroll: true,
    allowClose: true,
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 10,
    nextBtnText: '次へ →',
    prevBtnText: '← 戻る',
    doneBtnText: '完了',
    progressText: '{{current}} / {{total}}',
    steps,
  }).drive();
}

// 幹部トークン取得ヘルパー
function getBlogStoredAdminToken() {
  const scopedToken = sessionStorage.getItem(
    window.tenantStorageKey?.('it_club_token') || 'it_club_token'
  );
  if (scopedToken || window.__PORTAL_TENANT_PREFIX__) return (scopedToken || '').trim();
  return (
    localStorage.getItem('admin_token') ||
    sessionStorage.getItem('admin_token') ||
    localStorage.getItem('adminToken') ||
    ''
  ).trim();
}

// 幹部権限の自動判定
async function detectBlogAdminPrivileges() {
  const token = getBlogStoredAdminToken();
  if (!token) return;

  try {
    const res = await fetch('/api/admin/blog', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      enableBlogEditorAdminMode();
    }
  } catch (_) {}
}

function enableBlogEditorAdminMode() {
  isBlogEditorAdminMode = true;
  document.getElementById('editor-role-badge').textContent = '幹部モード';
  document.getElementById('editor-role-badge').className = 'tag is-success is-light has-text-weight-bold';
  document.getElementById('btn-unlock-admin-editor')?.classList.add('hidden');
  document.getElementById('btn-admin-publish')?.classList.remove('hidden');
  document.getElementById('admin-blog-publish-panel')?.classList.remove('hidden');
  document.getElementById('editor-back-link').href = window.tenantPath('/admin');
}

// エディタ画面から直接幹部モードへ切り替え
async function promptAdminUnlockInEditor() {
  const pass = window.prompt('幹部用パスワードを入力してください：');
  if (!pass) return;

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pass.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.token) {
      sessionStorage.setItem(window.tenantStorageKey('it_club_token'), data.token);
      if (!window.__PORTAL_TENANT_PREFIX__) {
        localStorage.setItem('admin_token', data.token);
      }
      enableBlogEditorAdminMode();
      showToast('幹部モードに切り替えました！公開範囲と検索設定を変更できます', 'success');
    } else {
      showToast(data.message || '幹部パスワードが違います', 'error');
    }
  } catch (e) {
    showToast('認証通信エラーが発生しました', 'error');
  }
}

// 属性ドロップダウンと既存タグ候補の初期化
function initBlogAttributesAndTags() {
  const attrs = appData.attributes || [];
  const attrOptions = [{ value: '', label: '（属性なし）', icon: 'fa-regular fa-circle' }].concat(
    attrs.map((a) => ({ value: String(a.id), label: a.name, color: a.color }))
  );
  renderCustomDropdown('dd-blog-attr', attrOptions, '', null);

  // 既存作品・記事のタグをワンクリック候補として表示
  const tagSet = new Set();
  (appData.works || []).forEach((w) => {
    (w.tags || '')
      .split(/[,、]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => tagSet.add(t));
  });

  const sugContainer = document.getElementById('blog-existing-tags-suggestions');
  if (sugContainer && tagSet.size > 0) {
    sugContainer.innerHTML = Array.from(tagSet)
      .slice(0, 12)
      .map(
        (tag) =>
          `<button type="button" class="tag is-small is-info is-light" style="cursor:pointer; border:none;" onclick="appendBlogTag('${escapeHtml(
            tag
          )}')">+${escapeHtml(tag)}</button>`
      )
      .join('');
  }
}

function appendBlogTag(tag) {
  const input = document.getElementById('blog-tags');
  if (!input) return;
  const current = input.value
    .split(/[,、]/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (!current.includes(tag)) {
    current.push(tag);
    input.value = current.join(', ');
  }
}

// 既存記事の読み込み（編集モード）
async function loadExistingBlogPost(id) {
  try {
    const res = await memberFetch(`/api/portal/blog/${encodeURIComponent(id)}`);
    if (!res.ok) {
      showToast('指定された記事が見つかりませんでした', 'error');
      return;
    }
    const { post } = await res.json();
    if (!post) return;

    document.getElementById('blog-edit-id').value = post.id;
    document.getElementById('blog-title').value = post.title || '';
    document.getElementById('blog-author').value = post.author || '';
    document.getElementById('blog-tags').value = post.tags || '';
    document.getElementById('blog-summary').value = post.summary || '';
    setCustomDropdownValue('dd-blog-attr', post.attribute_id ? String(post.attribute_id) : '');

    if (post.cover_image) {
      setBlogCoverImage(post.cover_image);
    }

    const editor = document.getElementById('blog-rich-editor');
    editor.innerHTML = sanitizeBlogRichHtml(post.content || '');
    onBlogContentChanged();

    // ステータスバッジ更新
    const statusMap = {
      draft: { label: '下書き保存中', cls: 'tag is-light has-text-weight-bold' },
      pending: { label: '幹部の承認待ち', cls: 'tag is-warning has-text-weight-bold' },
      published: { label: '公開中', cls: 'tag is-success has-text-weight-bold' },
      hidden: { label: '非公開', cls: 'tag is-dark has-text-weight-bold' },
    };
    const st = statusMap[post.status] || statusMap.draft;
    const badge = document.getElementById('editor-status-badge');
    badge.textContent = st.label;
    badge.className = st.cls;

    // 幹部用設定の反映
    const visRadio = document.querySelector(`input[name="blog-visibility"][value="${post.visibility || 'member'}"]`);
    if (visRadio) visRadio.checked = true;
    document.getElementById('blog-allow-search-index').checked = Number(post.allow_search_index) !== 0;
    document.getElementById('blog-is-pinned').checked = Number(post.is_pinned) === 1;

    // 公開済み記事を部員が開いた場合の警告
    if (post.status === 'published' && !isBlogEditorAdminMode) {
      showToast('この記事はすでに公開済みです。内容を修正するには「幹部モード切替」が必要です。', 'info', 5000);
    }
  } catch (e) {
    showToast('記事データの読み込みに失敗しました', 'error');
  }
}

// ================= エディタ操作・プレビュー・目次自動生成 =================
function switchBlogEditorMode(mode) {
  const editPane = document.getElementById('blog-editor-pane');
  const previewPane = document.getElementById('blog-preview-pane');
  const btnEdit = document.getElementById('btn-blog-mode-edit');
  const btnPreview = document.getElementById('btn-blog-mode-preview');

  if (mode === 'preview') {
    editPane.classList.add('hidden');
    previewPane.classList.remove('hidden');
    btnEdit.classList.remove('is-info');
    btnPreview.classList.add('is-info');

    const title = document.getElementById('blog-title').value.trim() || '（無題の記事）';
    document.getElementById('blog-preview-title').textContent = title;

    const coverUrl = document.getElementById('blog-cover-image').value.trim();
    const coverBox = document.getElementById('blog-preview-cover');
    if (coverUrl) {
      coverBox.classList.remove('hidden');
      coverBox.innerHTML = `<img src="${escapeHtml(coverUrl)}" alt="アイキャッチ" style="width:100%; max-height:320px; object-fit:cover; border-radius:12px;" />`;
    } else {
      coverBox.classList.add('hidden');
      coverBox.innerHTML = '';
    }

    const html = sanitizeBlogRichHtml(document.getElementById('blog-rich-editor').innerHTML.trim());
    document.getElementById('blog-preview-content').innerHTML =
      html || '<p class="has-text-grey">（本文がまだ入力されていません）</p>';
  } else {
    previewPane.classList.add('hidden');
    editPane.classList.remove('hidden');
    btnPreview.classList.remove('is-info');
    btnEdit.classList.add('is-info');
  }
}

function onBlogContentChanged() {
  const editor = document.getElementById('blog-rich-editor');
  if (!editor) return;

  // 文字数カウント
  const text = (editor.textContent || '').replace(/\s+/g, '');
  document.getElementById('blog-word-count').textContent = `文字数: ${text.length.toLocaleString()} 文字`;

  // 自動目次アウトライン更新
  const tocList = document.getElementById('blog-toc-list');
  const headings = editor.querySelectorAll('h2, h3');
  if (headings.length === 0) {
    tocList.innerHTML = '<li class="has-text-grey">H2・H3見出しを追加するとここに目次が表示されます</li>';
    return;
  }

  tocList.innerHTML = Array.from(headings)
    .map((h) => {
      const label = h.textContent.trim() || '（空の見出し）';
      const isH3 = h.tagName === 'H3';
      return `<li class="${isH3 ? 'is-h3' : 'has-text-weight-semibold'}">${isH3 ? '└ ' : '■ '}${escapeHtml(label)}</li>`;
    })
    .join('');
}

function execBlogCmd(command, value = null) {
  window.RichEditorCommon?.exec('blog-rich-editor', command, value);
  onBlogContentChanged();
}

function insertBlogSnippet(htmlSnippet) {
  window.RichEditorCommon?.insertHtml('blog-rich-editor', htmlSnippet);
  onBlogContentChanged();
}

function insertBlogCodeBlock() {
  insertBlogSnippet('<pre><code>// ここにソースコードを記述してください\n</code></pre><p><br></p>');
}

function insertBlogLink() {
  const linkUrl = window.prompt('リンク先のURL（https://...）を入力してください：');
  if (!linkUrl || !/^https?:\/\//i.test(linkUrl.trim())) {
    if (linkUrl !== null) showToast('有効なURLを入力してください', 'error');
    return;
  }
  const linkText = window.prompt('リンクの表示テキストを入力してください：', linkUrl.trim()) || linkUrl.trim();
  insertBlogSnippet(
    `<a href="${escapeHtml(linkUrl.trim())}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkText)}</a>`
  );
}

function insertBlogEmbed() {
  const raw = window.prompt('埋め込み用の iframe コードを入力してください：');
  if (!raw || !raw.trim()) return;
  const trimmed = raw.trim();
  const template = document.createElement('template');
  template.innerHTML = trimmed;
  const iframe = template.content.querySelector('iframe');
  if (!iframe || template.content.querySelectorAll('*').length !== 1) {
    showToast('<iframe> から始まる埋め込みHTMLコードを入力してください', 'error');
    return;
  }
  const src = (iframe.getAttribute('src') || '').trim();
  if (!/^https:\/\//i.test(src)) {
    showToast('埋め込みにはHTTPSのURLを指定してください', 'error');
    return;
  }
  const safe = document.createElement('iframe');
  safe.setAttribute('src', src);
  safe.setAttribute('loading', 'lazy');
  safe.setAttribute('allowfullscreen', 'true');
  safe.setAttribute('frameborder', '0');
  insertBlogSnippet(`<div class="my-3">${safe.outerHTML}</div><p><br></p>`);
}

function sanitizeBlogRichHtml(rawHtml) {
  return window.RichEditorCommon?.sanitizeHtml(rawHtml) || '';
}

// ================= 表の挿入・縦横増減 =================
function insertBlogTable() {
  window.RichEditorCommon?.insertTable('blog-rich-editor', 3, 2);
  onBlogContentChanged();
}

function getSelectedBlogTableCell() {
  const editor = document.getElementById('blog-rich-editor');
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (node && node.nodeType === Node.TEXT_NODE) node = node.parentNode;
  if (!node || !editor.contains(node)) return null;

  const cell = node.closest('td, th');
  const row = cell ? cell.closest('tr') : null;
  const table = row ? row.closest('table') : null;
  if (!cell || !row || !table || !editor.contains(table)) return null;
  return { cell, row, table };
}

function addBlogTableRow() {
  const target = getSelectedBlogTableCell();
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }
  const colCount = target.row.cells.length;
  const newRow = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.textContent = '詳細を記入';
    newRow.appendChild(td);
  }
  if (target.row.parentElement?.tagName === 'THEAD') {
    const tbody = target.table.querySelector('tbody');
    if (tbody) tbody.insertBefore(newRow, tbody.firstChild);
    else target.table.appendChild(newRow);
  } else {
    target.row.after(newRow);
  }
}

function addBlogTableCol() {
  const target = getSelectedBlogTableCell();
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }
  const colIdx = target.cell.cellIndex;
  target.table.querySelectorAll('tr').forEach((tr) => {
    const isHeader = tr.parentElement?.tagName === 'THEAD' || Boolean(tr.querySelector('th'));
    const newCell = document.createElement(isHeader ? 'th' : 'td');
    newCell.textContent = isHeader ? '見出し' : '内容';
    const refCell = tr.cells[colIdx];
    if (refCell) refCell.after(newCell);
    else tr.appendChild(newCell);
  });
}

function removeBlogTableRow() {
  const target = getSelectedBlogTableCell();
  if (!target) {
    showToast('削除したい行のマスをクリックしてから押してください', 'info');
    return;
  }
  if (target.table.querySelectorAll('tr').length <= 1) {
    target.table.remove();
    return;
  }
  target.row.remove();
}

function removeBlogTableCol() {
  const target = getSelectedBlogTableCell();
  if (!target) {
    showToast('削除したい列のマスをクリックしてから押してください', 'info');
    return;
  }
  const colIdx = target.cell.cellIndex;
  if (target.row.cells.length <= 1) {
    target.table.remove();
    return;
  }
  target.table.querySelectorAll('tr').forEach((tr) => {
    if (tr.cells[colIdx]) tr.cells[colIdx].remove();
  });
}

// ================= 画像挿入モーダル（D1アップロード［3段階リサイズ］＆ URL指定） =================
function saveBlogEditorSelection() {
  const editor = document.getElementById('blog-rich-editor');
  const sel = window.getSelection();
  if (editor && sel && sel.rangeCount > 0 && editor.contains(sel.anchorNode)) {
    savedBlogEditorRange = sel.getRangeAt(0).cloneRange();
  }
}

function restoreBlogEditorSelection() {
  const editor = document.getElementById('blog-rich-editor');
  if (!editor) return;
  editor.focus();
  if (savedBlogEditorRange) {
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedBlogEditorRange);
  }
}

function openBlogImageModal(targetMode = 'body') {
  currentBlogImageInsertTarget = targetMode;
  if (targetMode === 'body') {
    saveBlogEditorSelection();
    document.getElementById('blog-image-modal-title').textContent = '記事本文に画像を挿入';
    document.getElementById('blog-img-alt-field').classList.remove('hidden');
  } else {
    document.getElementById('blog-image-modal-title').textContent = 'アイキャッチ画像を設定';
    document.getElementById('blog-img-alt-field').classList.add('hidden');
  }

  // リセット
  selectedBlogRawImageFile = null;
  processedBlogImagePayload = null;
  document.getElementById('blog-img-file-input').value = '';
  document.getElementById('blog-upload-preview-area').classList.add('hidden');
  document.getElementById('blog-img-external-url').value = '';
  document.getElementById('blog-url-preview-box').classList.add('hidden');
  document.getElementById('blog-img-alt-text').value = '';
  switchBlogImageTab('upload');

  openModal('blog-image-modal');
}

function switchBlogImageTab(tabName) {
  currentBlogImageSourceTab = tabName;
  const tabUpload = document.getElementById('tab-img-src-upload');
  const tabUrl = document.getElementById('tab-img-src-url');
  const paneUpload = document.getElementById('pane-img-src-upload');
  const paneUrl = document.getElementById('pane-img-src-url');

  if (tabName === 'upload') {
    tabUpload.classList.add('is-active');
    tabUrl.classList.remove('is-active');
    paneUpload.classList.remove('hidden');
    paneUrl.classList.add('hidden');
  } else {
    tabUrl.classList.add('is-active');
    tabUpload.classList.remove('is-active');
    paneUrl.classList.remove('hidden');
    paneUpload.classList.add('hidden');
  }
}

function setupBlogImageDropzone() {
  const dz = document.getElementById('blog-img-dropzone');
  if (!dz) return;
  const input = document.getElementById('blog-img-file-input');

  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('is-dragover');
  });
  dz.addEventListener('dragleave', () => {
    dz.classList.remove('is-dragover');
  });
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleBlogImageFileSelected(file);
  });
  dz.addEventListener('click', (e) => {
    if (e.target === input || input?.contains(e.target)) return;
    input?.click();
  });
  input?.addEventListener('click', (e) => e.stopPropagation());
}

async function handleBlogImageFileSelected(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('画像ファイルを選択してください', 'error');
    return;
  }
  selectedBlogRawImageFile = file;
  await reprocessSelectedBlogImage();
}

function getSelectedBlogResizeMode() {
  const checked = document.querySelector('input[name="blog-img-resize-mode"]:checked');
  return checked ? checked.value : 'light';
}

// 非リサイズ / 弱リサイズ / 強リサイズ に応じて画像を変換・サイズ計算
async function reprocessSelectedBlogImage() {
  if (!selectedBlogRawImageFile) return;

  const mode = getSelectedBlogResizeMode();
  const file = selectedBlogRawImageFile;

  try {
    if (mode === 'none') {
      // 非リサイズ：元ファイルのバイナリをそのままBase64化
      const dataUrl = await readBlogFileAsDataUrl(file);
      const base64Data = dataUrl.split(',')[1] || '';
      const dims = await getBlogImageDimensions(dataUrl);

      processedBlogImagePayload = {
        mimeType: file.type,
        base64Data,
        dataUrl,
        width: dims.width,
        height: dims.height,
        byteSize: file.size,
        resizeMode: 'none',
      };
    } else {
      // 弱リサイズ（長辺1600px / 品質0.88）または 強リサイズ（長辺800px / 品質0.72）
      const maxDim = mode === 'strong' ? 800 : 1600;
      const quality = mode === 'strong' ? 0.72 : 0.88;
      const dataUrl = await readBlogFileAsDataUrl(file);
      const resized = await resizeBlogImageWithCanvas(dataUrl, maxDim, quality);
      const base64Data = resized.dataUrl.split(',')[1] || '';
      const approxBytes = Math.round((base64Data.length * 3) / 4);

      processedBlogImagePayload = {
        mimeType: resized.mimeType,
        base64Data,
        dataUrl: resized.dataUrl,
        width: resized.width,
        height: resized.height,
        byteSize: approxBytes,
        resizeMode: mode,
      };
    }

    // プレビュー表示更新
    const previewArea = document.getElementById('blog-upload-preview-area');
    previewArea.classList.remove('hidden');
    document.getElementById('blog-upload-preview-img').src = processedBlogImagePayload.dataUrl;
    document.getElementById('blog-upload-file-name').textContent = file.name;

    const origKB = (file.size / 1024).toFixed(1);
    const nextKB = (processedBlogImagePayload.byteSize / 1024).toFixed(1);
    const modeLabel = mode === 'none' ? '非リサイズ（原寸）' : mode === 'light' ? '弱リサイズ' : '強リサイズ';

    document.getElementById('blog-upload-size-info').textContent =
      `[${modeLabel}] 容量: ${origKB} KB → ${nextKB} KB`;
    document.getElementById('blog-upload-dim-info').textContent =
      `解像度: ${processedBlogImagePayload.width} × ${processedBlogImagePayload.height} px`;
  } catch (err) {
    showToast('画像の読み込み処理に失敗しました: ' + err.message, 'error');
  }
}

function readBlogFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(file);
  });
}

function getBlogImageDimensions(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = dataUrl;
  });
}

function resizeBlogImageWithCanvas(dataUrl, maxDimension, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { naturalWidth: w, naturalHeight: h } = img;
      if (w > maxDimension || h > maxDimension) {
        if (w >= h) {
          h = Math.round((h * maxDimension) / w);
          w = maxDimension;
        } else {
          w = Math.round((w * maxDimension) / h);
          h = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      // WebP対応ブラウザはWebP、非対応はJPEGで出力
      let mimeType = 'image/webp';
      let outUrl = canvas.toDataURL(mimeType, quality);
      if (!outUrl.startsWith('data:image/webp')) {
        mimeType = 'image/jpeg';
        outUrl = canvas.toDataURL(mimeType, quality);
      }

      resolve({ dataUrl: outUrl, mimeType, width: w, height: h });
    };
    img.onerror = () => reject(new Error('画像のデコードに失敗しました'));
    img.src = dataUrl;
  });
}

function previewExternalBlogImageUrl() {
  const url = document.getElementById('blog-img-external-url').value.trim();
  const box = document.getElementById('blog-url-preview-box');
  const img = document.getElementById('blog-url-preview-img');
  if (!url) {
    box.classList.add('hidden');
    return;
  }
  img.src = url;
  box.classList.remove('hidden');
}

async function confirmInsertBlogImage() {
  const altText = document.getElementById('blog-img-alt-text').value.trim() || 'ブログ画像';
  let finalImageUrl = '';

  if (currentBlogImageSourceTab === 'upload') {
    if (!processedBlogImagePayload) {
      showToast('アップロードする画像ファイルを選択してください', 'error');
      return;
    }

    const btn = document.getElementById('btn-confirm-insert-image');
    btn.classList.add('is-loading');

    try {
      const res = await memberFetch('/api/blog/upload-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mimeType: processedBlogImagePayload.mimeType,
          base64Data: processedBlogImagePayload.base64Data,
          resizeMode: processedBlogImagePayload.resizeMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.url) {
        showToast(data.message || '画像のD1アップロードに失敗しました', 'error', 5000);
        return;
      }
      finalImageUrl = data.url;
    } finally {
      btn.classList.remove('is-loading');
    }
  } else {
    const extUrl = document.getElementById('blog-img-external-url').value.trim();
    if (!extUrl || (!/^https?:\/\//i.test(extUrl) && !extUrl.startsWith('/api/blog/media/'))) {
      showToast('https:// から始まる有効な画像URLを入力してください', 'error');
      return;
    }
    finalImageUrl = extUrl;
  }

  closeModal('blog-image-modal');

  if (currentBlogImageInsertTarget === 'cover') {
    setBlogCoverImage(finalImageUrl);
    showToast('アイキャッチ画像を設定しました', 'success');
  } else {
    restoreBlogEditorSelection();
    insertBlogSnippet(`<p><img src="${escapeHtml(finalImageUrl)}" alt="${escapeHtml(altText)}" /></p><p><br></p>`);
    showToast('記事本文に画像を挿入しました', 'success');
  }
}

function setBlogCoverImage(url) {
  document.getElementById('blog-cover-image').value = url;
  const box = document.getElementById('cover-preview-box');
  box.innerHTML = `<img src="${escapeHtml(url)}" alt="アイキャッチプレビュー" />`;
  document.getElementById('btn-clear-cover')?.classList.remove('hidden');
}

function clearBlogCoverImage() {
  document.getElementById('blog-cover-image').value = '';
  const box = document.getElementById('cover-preview-box');
  box.innerHTML = '<span class="is-size-7 has-text-grey">画像未設定（一覧カードではデフォルトデザイン表示）</span>';
  document.getElementById('btn-clear-cover')?.classList.add('hidden');
}

// ================= 保存・承認申請・幹部公開 =================
async function saveBlogPost(action) {
  if (saveBlogPost.isSaving) return;
  saveBlogPost.isSaving = true;
  const saveButtons = document.querySelectorAll('.blog-mobile-bottom-bar button, #blog-save-draft-btn, #blog-publish-btn');
  saveButtons.forEach((button) => {
    button.disabled = true;
  });
  const editId = document.getElementById('blog-edit-id').value.trim();
  const title = document.getElementById('blog-title').value.trim();
  const author = document.getElementById('blog-author').value.trim();
  const attribute_id = getCustomDropdownValue('dd-blog-attr');
  const tags = document.getElementById('blog-tags').value.trim();
  const cover_image = document.getElementById('blog-cover-image').value.trim();
  const content = sanitizeBlogRichHtml(document.getElementById('blog-rich-editor').innerHTML.trim());

  let summary = document.getElementById('blog-summary').value.trim();
  if (!summary) {
    const plainText = (document.getElementById('blog-rich-editor').textContent || '').replace(/\s+/g, ' ').trim();
    summary = plainText.slice(0, 120);
  }

  if (!title || !author) {
    showToast('記事タイトルと執筆者名は必須です', 'error');
    return;
  }

  const visibility = document.querySelector('input[name="blog-visibility"]:checked')?.value || 'member';
  const allow_search_index = document.getElementById('blog-allow-search-index')?.checked ? 1 : 0;
  const is_pinned = document.getElementById('blog-is-pinned')?.checked ? 1 : 0;

  const payload = {
    title,
    author,
    attribute_id,
    tags,
    summary,
    cover_image,
    content,
    action,
    visibility,
    allow_search_index,
    is_pinned,
  };

  const endpoint = editId ? `/api/blog/posts/${encodeURIComponent(editId)}` : '/api/blog/posts';
  const method = editId ? 'PUT' : 'POST';

  const headers = { 'Content-Type': 'application/json' };
  const adminToken = getBlogStoredAdminToken();
  if (adminToken) {
    headers['Authorization'] = `Bearer ${adminToken}`;
  }

  const res = await memberFetch(endpoint, {
    method,
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.success) {
    showToast(data.message || '保存に失敗しました', 'error');
    saveBlogPost.isSaving = false;
    saveButtons.forEach((button) => { button.disabled = false; });
    return;
  }

  if (data.id) {
    document.getElementById('blog-edit-id').value = data.id;
    history.replaceState(null, '', `?id=${encodeURIComponent(data.id)}`);
  }

  if (action === 'publish') {
    document.getElementById('editor-status-badge').textContent = '公開中';
    document.getElementById('editor-status-badge').className = 'tag is-success has-text-weight-bold';
    showToast('記事を認証し、公開しました！', 'success', 4000);
  } else if (action === 'pending') {
    document.getElementById('editor-status-badge').textContent = '幹部の承認待ち';
    document.getElementById('editor-status-badge').className = 'tag is-warning has-text-weight-bold';
    showToast('幹部に承認申請を送信しました！承認後に公開されます。', 'success', 4500);
  } else {
    document.getElementById('editor-status-badge').textContent = '下書き保存中';
    document.getElementById('editor-status-badge').className = 'tag is-light has-text-weight-bold';
    showToast('下書きを保存しました', 'success', 2500);
  }
  saveBlogPost.isSaving = false;
  saveButtons.forEach((button) => { button.disabled = false; });
}