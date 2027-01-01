// =============================================================
// 幹部管理ダッシュボード専用スクリプト（admin.js）
// =============================================================

document.addEventListener('DOMContentLoaded', async () => {
  initAdminDropdowns();
  initWorkAiImport();
  await initAdminPage();
});

let pendingWorkImport = [];

const WORK_AI_KEY_PREFIX = 'it_club_work_ai_key_';

function initWorkAiImport() {
  const pdfjs = window.pdfjsLib;
  if (pdfjs?.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  onWorkAiProviderChange();
  updateWorkAiStorageNotice();
}

function getWorkAiKeySlot() {
  const provider = document.getElementById('work-ai-provider')?.value || 'gemini';
  if (provider !== 'openai_compatible') return provider;
  const endpoint = document.getElementById('work-ai-endpoint')?.value.trim() || '';
  try {
    const parsed = new URL(endpoint);
    return `${provider}_${parsed.host}_${parsed.pathname.replace(/\/+$/, '')}`;
  } catch (_) {
    return provider;
  }
}

function getWorkAiKey(storageMode, slot = getWorkAiKeySlot()) {
  if (storageMode === 'session') return sessionStorage.getItem(`${WORK_AI_KEY_PREFIX}session_${slot}`) || '';
  if (storageMode === 'local') return localStorage.getItem(`${WORK_AI_KEY_PREFIX}local_${slot}`) || '';
  return '';
}

function onWorkAiProviderChange() {
  const provider = document.getElementById('work-ai-provider')?.value || 'gemini';
  const modelInput = document.getElementById('work-ai-model');
  const endpointField = document.getElementById('work-ai-endpoint-field');
  const defaults = {
    gemini: { model: 'gemini-2.5-flash', key: 'AIza' },
    openai: { model: 'gpt-4o-mini', key: 'sk-' },
    openai_compatible: { model: '', key: '' },
  };
  if (modelInput && (!modelInput.value || Object.values(defaults).some((entry) => modelInput.value === entry.model))) {
    modelInput.value = defaults[provider]?.model || '';
  }
  endpointField?.classList.toggle('hidden', provider !== 'openai_compatible');
  const keyInput = document.getElementById('work-ai-api-key');
  if (keyInput) {
    const storageMode = document.getElementById('work-ai-key-storage')?.value || 'once';
    keyInput.value = getWorkAiKey(storageMode);
    keyInput.placeholder = defaults[provider]?.key === 'AIza'
      ? 'Google AI StudioのAPIキー'
      : provider === 'openai' ? 'OpenAI APIキー' : '選択したAPIのキー';
  }
}

function loadWorkAiSavedKey() {
  const keyInput = document.getElementById('work-ai-api-key');
  const storageMode = document.getElementById('work-ai-key-storage')?.value || 'once';
  if (keyInput && !keyInput.value && storageMode !== 'once') {
    keyInput.value = getWorkAiKey(storageMode);
  }
}

function onWorkAiKeyStorageChange() {
  updateWorkAiStorageNotice();
  const keyInput = document.getElementById('work-ai-api-key');
  const storageMode = document.getElementById('work-ai-key-storage')?.value || 'once';
  const savedKey = storageMode === 'once' ? '' : getWorkAiKey(storageMode);
  if (keyInput && savedKey) keyInput.value = savedKey;
}

function updateWorkAiStorageNotice() {
  const mode = document.getElementById('work-ai-key-storage')?.value || 'once';
  const notice = document.getElementById('work-ai-storage-notice');
  if (!notice) return;
  const messages = {
    once: 'APIキーは記憶されません。',
    session: 'このタブの sessionStorage に保存され、タブを閉じると消去されます。',
    local: 'ブラウザー内に保存されます。共有端末やXSSの影響で漏れる可能性があります。利用後は「保存キーを消去」を押してください。',
  };
  notice.textContent = messages[mode] || messages.once;
  notice.classList.toggle('has-text-danger', mode === 'local');
}

function clearWorkAiSavedKeys() {
  [sessionStorage, localStorage].forEach((storage) => {
    const keys = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(WORK_AI_KEY_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  });
  const keyInput = document.getElementById('work-ai-api-key');
  if (keyInput) keyInput.value = '';
  showToast('保存済みのAI APIキーを消去しました', 'success');
}

async function extractWorkImportFile(file) {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name}: 1ファイル10MBを超えています。`);

  if (['xlsx', 'xls'].includes(extension)) {
    if (!window.XLSX) throw new Error('Excel読み込みライブラリを読み込めませんでした。ページを再読み込みしてください。');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheets = workbook.SheetNames.slice(0, 5).map((name) => {
      const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[name]);
      return `【シート: ${name}】\n${csv}`;
    });
    return { text: sheets.join('\n\n').slice(0, 50000), images: [] };
  }

  if (extension === 'csv' || extension === 'txt') {
    return { text: (await file.text()).slice(0, 50000), images: [] };
  }

  if (extension === 'pdf') {
    if (!window.pdfjsLib) throw new Error('PDF読み込みライブラリを読み込めませんでした。ページを再読み込みしてください。');
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let pageNum = 1; pageNum <= Math.min(pdf.numPages, 30); pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str || '').join(' '));
    }
    const text = `【PDF: ${file.name}】\n${pages.join('\n').slice(0, 50000)}`;
    if (pages.join('').replace(/\s/g, '').length >= 40 || pdf.numPages === 0) {
      return { text, images: [] };
    }

    const images = [];
    for (let pageNum = 1; pageNum <= Math.min(pdf.numPages, 5); pageNum++) {
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1.25, 1600 / Math.max(baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error(`${file.name}: PDFページを画像に変換できませんでした。`);
      await page.render({ canvasContext: context, viewport }).promise;
      const [header, data] = canvas.toDataURL('image/jpeg', 0.82).split(',');
      images.push({
        mime_type: header.match(/^data:([^;]+)/)?.[1] || 'image/jpeg',
        data,
      });
    }
    return { text, images };
  }

  if (file.type.startsWith('image/')) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error(`${file.name}: 画像を読み込めませんでした。`));
      reader.readAsDataURL(file);
    });
    const [header, data] = String(dataUrl).split(',');
    const mimeType = header.match(/^data:([^;]+)/)?.[1] || file.type;
    return { text: `【画像: ${file.name}】`, images: [{ mime_type: mimeType, data }] };
  }

  throw new Error(`${file.name}: 対応していないファイル形式です。`);
}

async function analyzeWorkImportFiles() {
  const files = Array.from(document.getElementById('work-ai-files')?.files || []);
  const preview = document.getElementById('work-ai-preview');
  const button = document.getElementById('work-ai-analyze-btn');
  const provider = document.getElementById('work-ai-provider').value;
  const model = document.getElementById('work-ai-model').value.trim();
  const apiKeyInput = document.getElementById('work-ai-api-key');
  const storageMode = document.getElementById('work-ai-key-storage').value;
  const endpoint = document.getElementById('work-ai-endpoint').value.trim();
  let apiKey = apiKeyInput.value.trim();

  if (!files.length) {
    showToast('解析するファイルを選択してください', 'error');
    return;
  }
  if (!apiKey) {
    showToast('選択したAIプロバイダーのAPIキーを入力してください', 'error');
    apiKeyInput.focus();
    return;
  }
  if (!model) {
    showToast('モデル名を入力してください', 'error');
    return;
  }
  if (provider === 'openai_compatible' && !endpoint) {
    showToast('OpenAI互換APIのBase URLを入力してください', 'error');
    return;
  }
  const totalSize = files.reduce((total, file) => total + file.size, 0);
  if (totalSize > 20 * 1024 * 1024) {
    showToast('ファイルの合計サイズは20MB以下にしてください', 'error');
    return;
  }

  const approved = await showConfirmModal(
    `選択した${files.length}ファイルの内容を${provider === 'gemini' ? 'Google Gemini' : provider === 'openai' ? 'OpenAI' : '指定したOpenAI互換API'}へ送信して解析します。続けますか？`
  );
  if (!approved) return;

  button.disabled = true;
  preview.innerHTML = '<progress class="progress is-small is-info" max="100">解析中...</progress><p class="is-size-7 has-text-grey">ファイルを読み取り、AIに送信しています。</p>';
  try {
    const extracted = await Promise.all(files.map(extractWorkImportFile));
    const combinedText = extracted.map((item) => item.text).filter(Boolean).join('\n\n').slice(0, 60000);
    const images = extracted.flatMap((item) => item.images);
    if (images.length > 8) throw new Error('画像は一度に8枚まで解析できます。選択ファイルを減らしてください。');
    const imageBytes = images.reduce((total, image) => total + Math.floor(image.data.length * 0.75), 0);
    if (imageBytes > 8 * 1024 * 1024) throw new Error('画像の合計サイズが大きすぎます。8MB以下にしてください。');
    if (!combinedText && images.length === 0) throw new Error('ファイルから読み取れる情報がありませんでした。');

    const requestBody = {
      provider,
      model,
      api_key: apiKey,
      base_url: provider === 'openai_compatible' ? endpoint : '',
      source_text: combinedText,
      images,
      instructions: document.getElementById('work-ai-instructions').value.trim().slice(0, 2000),
    };
    const res = await memberFetch('/api/admin/works/ai-parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `AI解析に失敗しました（${res.status}）`);

    pendingWorkImport = Array.isArray(data.works) ? data.works.map((work) => ({
      title: String(work.title || ''),
      author: String(work.author || ''),
      description: String(work.description || ''),
      url: String(work.url || ''),
      tags: Array.isArray(work.tags) ? work.tags.join(', ') : String(work.tags || ''),
      attribute_name: String(work.attribute_name || ''),
      selected: Boolean(work.title && work.author),
    })) : [];
    renderWorkImportPreview();
    if (!pendingWorkImport.length) throw new Error('AIから作品情報を取得できませんでした。ファイルや指示を確認してください。');

    if (storageMode === 'session') sessionStorage.setItem(`${WORK_AI_KEY_PREFIX}session_${getWorkAiKeySlot()}`, apiKey);
    if (storageMode === 'local') localStorage.setItem(`${WORK_AI_KEY_PREFIX}local_${getWorkAiKeySlot()}`, apiKey);
    showToast(`${pendingWorkImport.length}件を解析しました。内容を確認してください`, 'success');
  } catch (error) {
    preview.innerHTML = `<div class="notification is-danger is-light">${escapeHtml(error.message || 'ファイルの解析に失敗しました。')}</div>`;
  } finally {
    if (storageMode === 'once') apiKeyInput.value = '';
    apiKey = '';
    button.disabled = false;
  }
}

async function generateWorkTemplateWithAi() {
  const provider = document.getElementById('work-ai-provider')?.value || 'gemini';
  const model = document.getElementById('work-ai-model')?.value.trim() || '';
  const storageMode = document.getElementById('work-ai-key-storage')?.value || 'once';
  const apiKeyInput = document.getElementById('work-ai-api-key');
  let apiKey = apiKeyInput?.value.trim() || getWorkAiKey(storageMode);
  const endpoint = document.getElementById('work-ai-endpoint')?.value.trim() || '';
  const templateKey = getCustomDropdownValue('dd-work-page-template') || 'standard';
  const template = WORK_PAGE_TEMPLATES[templateKey];
  const editor = document.getElementById('work-page-rich-editor');
  if (!template || !editor) return;

  if (!apiKey) {
    showToast('AI設定欄でAPIキーを入力してください', 'error');
    apiKeyInput?.focus();
    return;
  }
  if (!model) {
    showToast('AI設定欄でモデル名を入力してください', 'error');
    return;
  }
  if (provider === 'openai_compatible' && !endpoint) {
    showToast('AI設定欄でOpenAI互換APIのBase URLを入力してください', 'error');
    return;
  }

  const existingText = editor.textContent.trim();
  const confirmText = existingText
    ? '作品情報と選択中のテンプレートをAI事業者へ送信し、現在の詳細本文を生成結果で置き換えます。続けますか？'
    : '作品情報と選択中のテンプレートをAI事業者へ送信して、作品詳細の下書きを作成します。続けますか？';
  if (!(await showConfirmModal(confirmText))) return;

  const button = document.getElementById('work-ai-template-btn');
  if (button) button.disabled = true;
  try {
    const attributeId = getCustomDropdownValue('dd-admin-work-attr');
    const attribute = (appData.attributes || []).find((item) => String(item.id) === String(attributeId));
    const facts = {
      title: document.getElementById('work-title')?.value.trim() || '',
      author: document.getElementById('work-author')?.value.trim() || '',
      description: document.getElementById('work-desc')?.value.trim() || '',
      url: document.getElementById('work-url')?.value.trim() || '',
      attribute: attribute?.name || '',
      tags: document.getElementById('work-tags')?.value.trim() || '',
      additional_information: document.getElementById('work-ai-template-context')?.value.trim() || '',
    };
    if (!facts.title && !facts.additional_information) {
      showToast('作品名または「作品の特徴・AIに伝えたい情報」を入力してください', 'error');
      return;
    }

    const res = await memberFetch('/api/admin/works/ai-parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'fill_template',
        provider,
        model,
        api_key: apiKey,
        base_url: provider === 'openai_compatible' ? endpoint : '',
        work_facts: facts,
        template_label: template.label,
        template_html: template.html,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `AI生成に失敗しました（${res.status}）`);
    if (!data.page_content) throw new Error('AIから作品詳細の本文を取得できませんでした');

    const safeHtml = sanitizeAiWorkPageHtml(data.page_content);
    if (!safeHtml.trim()) throw new Error('生成された本文に表示できる内容がありません');
    editor.innerHTML = safeHtml;
    if (data.description) document.getElementById('work-desc').value = data.description;
    if (Array.isArray(data.tags) && data.tags.length) {
      document.getElementById('work-tags').value = data.tags.join(', ');
    }
    if (storageMode === 'session') sessionStorage.setItem(`${WORK_AI_KEY_PREFIX}session_${getWorkAiKeySlot()}`, apiKey);
    if (storageMode === 'local') localStorage.setItem(`${WORK_AI_KEY_PREFIX}local_${getWorkAiKeySlot()}`, apiKey);
    switchWorkPageEditorMode('preview');
    showToast('選択中のテンプレートに合わせてAIが下書きを作成しました。内容を確認・修正してください', 'success', 5000);
  } catch (error) {
    showToast(error.message || 'AIによる下書き作成に失敗しました', 'error', 6000);
  } finally {
    if (storageMode === 'once' && apiKeyInput) apiKeyInput.value = '';
    apiKey = '';
    if (button) button.disabled = false;
  }
}

function renderWorkImportPreview() {
  const host = document.getElementById('work-ai-preview');
  if (!host) return;
  if (!pendingWorkImport.length) {
    host.innerHTML = '<p class="has-text-grey is-size-7">プレビューする作品はありません。</p>';
    return;
  }
  const attrs = appData.attributes || [];
  host.innerHTML = `
    <div class="level is-mobile">
      <div class="level-left"><h4 class="title is-5 mb-0">登録前プレビュー（${pendingWorkImport.length}件）</h4></div>
      <div class="level-right"><span class="is-size-7 has-text-grey">内容を修正し、登録する行を選択してください</span></div>
    </div>
    <div class="table-container">
      <table class="table is-fullwidth is-striped is-hoverable">
        <thead><tr><th>登録</th><th>作品タイトル *</th><th>制作者名 *</th><th>URL</th><th>属性</th><th>説明</th><th>タグ</th></tr></thead>
        <tbody>
          ${pendingWorkImport.map((work, index) => `
            <tr data-work-import-row="${index}">
              <td><input type="checkbox" data-field="selected" ${work.selected ? 'checked' : ''} aria-label="この作品を登録する"></td>
              <td><input class="input is-small" data-field="title" value="${escapeHtml(work.title)}"></td>
              <td><input class="input is-small" data-field="author" value="${escapeHtml(work.author)}"></td>
              <td><input class="input is-small" data-field="url" value="${escapeHtml(work.url)}"></td>
              <td>
                <select class="select is-small" data-field="attribute_id">
                  <option value="">なし</option>
                  ${attrs.map((attr) => `<option value="${Number(attr.id)}" ${work.attribute_name.toLowerCase() === String(attr.name).toLowerCase() ? 'selected' : ''}>${escapeHtml(attr.name)}</option>`).join('')}
                </select>
                ${work.attribute_name && !attrs.some((attr) => work.attribute_name.toLowerCase() === String(attr.name).toLowerCase())
                  ? `<p class="help">未登録の属性: ${escapeHtml(work.attribute_name)}</p>` : ''}
              </td>
              <td><textarea class="textarea is-small" data-field="description" rows="2">${escapeHtml(work.description)}</textarea></td>
              <td><input class="input is-small" data-field="tags" value="${escapeHtml(work.tags)}"></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div class="buttons">
      <button type="button" class="button is-info" onclick="saveWorkImportPreview()">
        <span class="icon"><i class="fa-solid fa-plus"></i></span>
        <span>選択した作品を一括登録</span>
      </button>
      <button type="button" class="button is-light" onclick="discardWorkImportPreview()">プレビューを破棄</button>
    </div>`;
}

async function saveWorkImportPreview() {
  const rows = Array.from(document.querySelectorAll('#work-ai-preview [data-work-import-row]'));
  const works = rows.map((row) => {
    const field = (name) => row.querySelector(`[data-field="${name}"]`);
    return {
      selected: field('selected').checked,
      title: field('title').value.trim(),
      author: field('author').value.trim(),
      url: field('url').value.trim(),
      attribute_id: field('attribute_id').value || null,
      description: field('description').value.trim(),
      tags: field('tags').value.trim(),
    };
  }).filter((work) => work.selected);
  if (!works.length) {
    showToast('登録する作品を1件以上選択してください', 'error');
    return;
  }
  const invalid = works.find((work) => !work.title || !work.author);
  if (invalid) {
    showToast('選択した作品すべてにタイトルと制作者名を入力してください', 'error');
    return;
  }
  const ok = await showConfirmModal(`プレビューから選択した${works.length}件を作品一覧に追加します。続けますか？`);
  if (!ok) return;

  const button = document.querySelector('#work-ai-preview button[onclick="saveWorkImportPreview()"]');
  if (button) button.disabled = true;
  try {
    const res = await memberFetch('/api/admin/works/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ works }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '一括登録に失敗しました');
    discardWorkImportPreview();
    await loadPublicData();
    renderAdminLists();
    showToast(`${data.count || works.length}件の作品を追加しました`, 'success');
  } catch (error) {
    showToast(error.message || '一括登録に失敗しました', 'error');
    if (button) button.disabled = false;
  }
}

function discardWorkImportPreview() {
  pendingWorkImport = [];
  const host = document.getElementById('work-ai-preview');
  if (host) host.innerHTML = '';
}

function sanitizeAiWorkPageHtml(rawHtml) {
  const template = document.createElement('template');
  template.innerHTML = RichEditorCommon.sanitizeHtml(rawHtml);
  template.content.querySelectorAll('iframe, img').forEach((element) => element.remove());
  return template.innerHTML;
}

window.onWorkAiProviderChange = onWorkAiProviderChange;
window.loadWorkAiSavedKey = loadWorkAiSavedKey;
window.onWorkAiKeyStorageChange = onWorkAiKeyStorageChange;
window.updateWorkAiStorageNotice = updateWorkAiStorageNotice;
window.clearWorkAiSavedKeys = clearWorkAiSavedKeys;
window.analyzeWorkImportFiles = analyzeWorkImportFiles;
window.generateWorkTemplateWithAi = generateWorkTemplateWithAi;
window.saveWorkImportPreview = saveWorkImportPreview;
window.discardWorkImportPreview = discardWorkImportPreview;

function initAdminDropdowns() {
  renderCustomDropdown(
    'dd-hero-bg-mode',
    [
      { value: 'default', label: 'メインカラーのグラデーション', icon: 'fa-solid fa-droplet' },
      { value: 'gradient-sunset', label: 'サンセット（橙・ピンク・紫）', icon: 'fa-solid fa-sun' },
      { value: 'gradient-ocean', label: 'オーシャン（シアン・青・紺）', icon: 'fa-solid fa-water' },
      { value: 'gradient-forest', label: 'フォレスト（緑・ティール）', icon: 'fa-solid fa-leaf' },
      { value: 'gradient-aurora', label: 'オーロラ（青緑・青紫）', icon: 'fa-solid fa-wand-magic-sparkles' },
      { value: 'color', label: '単色カラー', icon: 'fa-solid fa-fill-drip' },
      { value: 'image', label: '画像（URL またはアップロード）', icon: 'fa-solid fa-image' },
    ],
    'default',
    () => updateHeroDesignInputs()
  );

  renderCustomDropdown(
    'dd-sheet-filter-mode',
    [
      { value: 'exclude', label: '指定した文言を含む行を「除外」する', icon: 'fa-solid fa-ban' },
      { value: 'include', label: '指定した文言を含む行「だけ表示」する', icon: 'fa-solid fa-filter' },
    ],
    'exclude',
    null
  );

  renderCustomDropdown(
    'dd-site-logo-mode',
    [
      { value: 'icon', label: 'アイコン（Font Awesome）', icon: 'fa-solid fa-icons' },
      { value: 'image', label: 'カスタム画像URL', icon: 'fa-regular fa-image' },
    ],
    'icon',
    () => updateSiteLogoModeInputs()
  );

  initWorkPageBuilder('standard', '');
}

function updateSiteLogoModeInputs() {
  const mode = getCustomDropdownValue('dd-site-logo-mode') || 'icon';
  document.getElementById('site-logo-icon-field')?.classList.toggle('hidden', mode === 'image');
  document.getElementById('site-logo-image-field')?.classList.toggle('hidden', mode !== 'image');
}

async function initAdminPage() {
  try {
    await window.exchangePlatformAccessTicket?.();
  } catch (error) {
    showToast(error.message || '管理者アクセスを開始できませんでした。', 'error');
  }
  if (adminToken) {
    // トークン有効性確認のため管理APIを試行
    const testRes = await memberFetch('/api/admin/system-info');
    if (testRes.ok) {
      await enterAdminDashboard();
      return;
    }
    adminToken = '';
    sessionStorage.removeItem(window.tenantStorageKey('it_club_token'));
  }
  document.getElementById('admin-login-screen').classList.remove('hidden');
}

async function loginAdmin() {
  const password = document.getElementById('admin-password-input').value;
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json();
  if (data.success) {
    adminToken = data.token;
    sessionStorage.setItem(window.tenantStorageKey('it_club_token'), adminToken);
    document.getElementById('admin-password-input').value = '';
    document.getElementById('login-error').classList.add('hidden');
    await enterAdminDashboard();
    showToast('幹部ダッシュボードにログインしました', 'success');
  } else {
    document.getElementById('login-error').classList.remove('hidden');
    showToast('幹部パスワードが正しくありません', 'error');
  }
}

async function saveTenantPasswords() {
  const adminPassword = document.getElementById('tenant-admin-password-new').value;
  const memberPassword = document.getElementById('tenant-member-password-new').value;
  if (!adminPassword && !memberPassword) {
    showToast('変更するパスワードを入力してください', 'error');
    return;
  }

  try {
    const response = await memberFetch('/api/admin/passwords', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(adminPassword ? { adminPassword } : {}),
        ...(memberPassword ? { memberPassword } : {}),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'パスワードを変更できませんでした。');

    document.getElementById('tenant-admin-password-new').value = '';
    document.getElementById('tenant-member-password-new').value = '';
    if (adminPassword) {
      const loginResponse = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPassword }),
      });
      const loginResult = await loginResponse.json();
      if (!loginResponse.ok || !loginResult.success) {
        throw new Error('パスワードは変更されましたが、再ログインできませんでした。ログイン画面から入り直してください。');
      }
      adminToken = loginResult.token;
      sessionStorage.setItem(window.tenantStorageKey('it_club_token'), adminToken);
    }
    showToast('クラブのパスワードを変更しました', 'success');
  } catch (error) {
    showToast(error.message || 'パスワードの変更に失敗しました', 'error');
  }
}

async function logoutAdmin() {
  let logoutError = null;
  if (adminToken) {
    try {
      const response = await fetch('/api/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || 'ログアウト記録を保存できませんでした。');
      }
    } catch (error) {
      logoutError = error;
    }
  }
  adminToken = '';
  sessionStorage.removeItem(window.tenantStorageKey('it_club_token'));
  document.getElementById('main-app-container').classList.add('hidden');
  document.getElementById('admin-login-screen').classList.remove('hidden');
  showToast(logoutError ? logoutError.message : 'ログアウトしました', logoutError ? 'error' : 'info');
}

async function enterAdminDashboard() {
  document.getElementById('admin-login-screen').classList.add('hidden');
  document.getElementById('main-app-container').classList.remove('hidden');
  await loadPublicData();
  renderAdminLists();
  loadPlatformAdminNotices();
  loadWorkRequests();
  loadDriveRequests();
  loadHourlyViews();
  loadRolling24HourViews();
  loadPlatformMessages(false);
  loadSystemInfo();
  loadAdminBlogData();
}

let activePlatformMessageThreadId = null;
let platformMessageThreads = [];

async function loadTenantAccessHistory() {
  const container = document.getElementById('tenant-access-history');
  if (!container) return;
  try {
    const response = await memberFetch('/api/admin/access-history');
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || '入退室記録を取得できませんでした。');
    const records = Array.isArray(data.records) ? data.records : [];
    if (!records.length) {
      container.innerHTML = '<p class="has-text-grey">入退室記録はまだありません。</p>';
      return;
    }
    const actorLabels = {
      admin: 'クラブ管理者',
      member: '部員',
      'platform-admin': '管理者（代理アクセス）',
    };
    container.innerHTML = `
      <div class="table-container">
        <table class="table is-fullwidth is-striped is-hoverable is-narrow">
          <thead><tr><th>日時（JST）</th><th>利用者</th><th>アクセス先</th><th>記録</th></tr></thead>
          <tbody>${records.map((record) => `
            <tr>
              <td>${escapeHtml(formatAccessLogTimestamp(record.created_at))}</td>
              <td>${escapeHtml(actorLabels[record.actor] || record.actor || '不明')}</td>
              <td>${record.target === 'portal' ? '部員ポータル' : '幹部ダッシュボード'}</td>
              <td><span class="tag ${record.action === 'login' ? 'is-success is-light' : 'is-light'}">${record.action === 'login' ? 'ログイン' : 'ログアウト'}</span></td>
            </tr>
          `).join('')}</tbody>
        </table>
      </div>
    `;
  } catch (error) {
    container.innerHTML = `<p class="has-text-danger">${escapeHtml(error.message || '入退室記録を読み込めませんでした。')}</p>`;
  }
}

function formatAccessLogTimestamp(value) {
  const raw = String(value || '').trim();
  if (!raw) return '日時不明';
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const utcValue = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  const date = new Date(utcValue);
  return Number.isNaN(date.getTime())
    ? '日時不明'
    : date.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
}

async function loadPlatformMessages(openFirst = true) {
  const list = document.getElementById('platform-message-list');
  if (!list) return;
  try {
    const response = await memberFetch('/api/admin/platform-messages');
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'メッセージを取得できませんでした。');
    platformMessageThreads = Array.isArray(data.threads) ? data.threads : [];
    const unreadCount = platformMessageThreads.reduce(
      (total, thread) => total + Number(thread.unread_count || 0), 0
    );
    const badge = document.getElementById('platform-message-unread-badge');
    if (badge) {
      badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      badge.classList.toggle('hidden', unreadCount === 0);
    }

    if (!platformMessageThreads.length) {
      activePlatformMessageThreadId = null;
      list.innerHTML = '<p class="has-text-grey p-3">メッセージはまだありません。</p>';
      if (openFirst) showPlatformMessageComposer(true);
      return;
    }

    list.innerHTML = platformMessageThreads.map((thread) => `
      <div class="platform-message-row">
        <button type="button" class="platform-message-item ${Number(thread.id) === activePlatformMessageThreadId ? 'is-selected' : ''}"
          data-thread-id="${Number(thread.id)}">
          <span class="is-flex is-justify-content-space-between is-align-items-center">
            <strong>${escapeHtml(thread.subject || '（件名なし）')}</strong>
            ${Number(thread.unread_count) ? `<span class="tag is-danger is-rounded is-small">${Number(thread.unread_count)}</span>` : ''}
          </span>
          <span class="is-size-7 has-text-grey">${escapeHtml(thread.preview || '本文なし')}</span>
          <span class="is-size-7 has-text-grey">${escapeHtml(thread.last_message_at || '')}</span>
        </button>
        <button type="button" class="button is-small is-danger is-light platform-thread-delete"
          data-delete-thread-id="${Number(thread.id)}" data-thread-subject="${escapeHtml(thread.subject || '（件名なし）')}"
          aria-label="件名「${escapeHtml(thread.subject || '（件名なし）')}」を削除">
          <span class="icon is-small"><i class="fa-solid fa-trash"></i></span>
        </button>
      </div>
    `).join('');

    if (openFirst) {
      const selected = platformMessageThreads.find(
        (thread) => Number(thread.id) === activePlatformMessageThreadId
      ) || platformMessageThreads[0];
      await openPlatformMessageThread(Number(selected.id));
    }
  } catch (error) {
    list.innerHTML = `<p class="has-text-danger p-3">${escapeHtml(error.message)}</p>`;
    showToast(error.message || 'メッセージを取得できませんでした。', 'error');
  }
}

async function openPlatformMessageThread(threadId) {
  const conversation = document.getElementById('platform-message-conversation');
  const form = document.getElementById('platform-message-form');
  const subjectField = document.getElementById('platform-message-subject-field');
  try {
    const response = await memberFetch(`/api/admin/platform-messages/${encodeURIComponent(threadId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'メッセージを開けませんでした。');
    activePlatformMessageThreadId = Number(data.thread.id);
    document.getElementById('platform-message-subject').value = data.thread.subject || '';
    document.getElementById('platform-message-editor').innerHTML = '';
    form.classList.remove('hidden');
    subjectField.classList.add('hidden');
    document.getElementById('platform-message-subject').required = false;
    conversation.innerHTML = `
      <h3 class="title is-5">${escapeHtml(data.thread.subject || '（件名なし）')}</h3>
      <div class="platform-message-conversation">
        ${(data.messages || []).map((message) => `
          <article class="platform-message-bubble ${message.sender_role === 'admin' ? 'is-own' : ''}">
            <div class="is-flex is-justify-content-space-between is-align-items-center mb-2">
              <strong>${message.sender_role === 'admin' ? '自分（クラブadmin）' : '管理者'}</strong>
              <div class="is-flex is-align-items-center" style="gap:.5rem;">
                <time class="is-size-7 has-text-grey">${escapeHtml(message.created_at || '')}</time>
              </div>
            </div>
            <div class="content">${window.RichEditorCommon?.sanitizeHtml(message.body_html || '') || ''}</div>
          </article>
        `).join('')}
      </div>
    `;
    await loadPlatformMessages(false);
  } catch (error) {
    conversation.innerHTML = `<div class="notification is-danger is-light">${escapeHtml(error.message)}</div>`;
    showToast(error.message || 'メッセージを開けませんでした。', 'error');
  }
}

function showPlatformMessageComposer(isNew) {
  activePlatformMessageThreadId = isNew ? null : activePlatformMessageThreadId;
  const form = document.getElementById('platform-message-form');
  const subjectField = document.getElementById('platform-message-subject-field');
  const subject = document.getElementById('platform-message-subject');
  const editor = document.getElementById('platform-message-editor');
  form.classList.remove('hidden');
  subjectField.classList.toggle('hidden', !isNew);
  subject.required = isNew;
  if (isNew) {
    subject.value = '';
    editor.innerHTML = '';
    document.getElementById('platform-message-conversation').innerHTML = `
      <div class="notification is-info is-light">
        <strong>宛先：</strong>管理者<br />
        件名と本文を入力して送信してください。
      </div>
    `;
  }
  editor.focus();
}

document.getElementById('platform-message-list')?.addEventListener('click', async (event) => {
  const deleteButton = event.target.closest('[data-delete-thread-id]');
  if (deleteButton) {
    event.preventDefault();
    event.stopPropagation();
    const threadId = Number(deleteButton.dataset.deleteThreadId);
    const subject = deleteButton.dataset.threadSubject || '（件名なし）';
    if (!Number.isSafeInteger(threadId) || !window.confirm(`件名「${subject}」のスレッドと全メッセージを削除します。元に戻せません。よろしいですか？`)) return;
    deleteButton.disabled = true;
    try {
      const response = await memberFetch(
        `/api/admin/platform-messages/${threadId}`,
        { method: 'DELETE' }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `削除できませんでした（HTTP ${response.status}）。`);
      if (activePlatformMessageThreadId === threadId) {
        activePlatformMessageThreadId = null;
        document.getElementById('platform-message-form').classList.add('hidden');
        document.getElementById('platform-message-conversation').innerHTML =
          '<div class="notification is-light">メッセージを選択するか、新しいメッセージを作成してください。</div>';
      }
      showToast('件名とメッセージを削除しました。', 'success');
      await loadPlatformMessages(true);
    } catch (error) {
      showToast(error.message || '件名を削除できませんでした。', 'error');
      deleteButton.disabled = false;
    }
    return;
  }
  const item = event.target.closest('[data-thread-id]');
  if (item) openPlatformMessageThread(Number(item.dataset.threadId));
});

document.getElementById('platform-message-new')?.addEventListener('click', () => {
  showPlatformMessageComposer(true);
});

document.getElementById('platform-message-refresh')?.addEventListener('click', () => {
  loadPlatformMessages(true);
});

document.getElementById('tenant-access-history-refresh')?.addEventListener('click', () => {
  loadTenantAccessHistory();
});

document.getElementById('platform-message-cancel')?.addEventListener('click', () => {
  document.getElementById('platform-message-form').classList.add('hidden');
  document.getElementById('platform-message-conversation').innerHTML =
    '<div class="notification is-light">メッセージを選択するか、新しいメッセージを作成してください。</div>';
});

document.querySelectorAll('[data-platform-message-command], [data-platform-message-action]')
  .forEach((button) => {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const action = button.dataset.platformMessageAction;
      if (action === 'table') {
        window.RichEditorCommon?.insertTable('platform-message-editor', 3, 2);
      } else if (action === 'link') {
        const url = window.prompt('リンク先URL（https://...）を入力してください：');
        if (!url) return;
        const safeUrl = url.trim();
        if (!/^https?:\/\//i.test(safeUrl)) {
          showToast('有効なHTTPS URLを入力してください。', 'error');
          return;
        }
        const label = window.prompt('リンクの表示テキストを入力してください：', safeUrl) || safeUrl;
        window.RichEditorCommon?.insertHtml(
          'platform-message-editor',
          `<a href="${escapeHtml(safeUrl)}">${escapeHtml(label)}</a>`
        );
      } else {
        window.RichEditorCommon?.exec(
          'platform-message-editor',
          button.dataset.platformMessageCommand,
          button.dataset.platformMessageValue || null
        );
      }
    });
  });

document.getElementById('platform-message-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const editor = document.getElementById('platform-message-editor');
  const bodyHtml = window.RichEditorCommon?.sanitizeHtml(editor.innerHTML.trim()) || '';
  if (!editor.textContent.trim()) {
    showToast('本文を入力してください。', 'error');
    return;
  }
  const button = document.getElementById('platform-message-send');
  button.classList.add('is-loading');
  try {
    const response = await memberFetch('/api/admin/platform-messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        threadId: activePlatformMessageThreadId,
        subject: document.getElementById('platform-message-subject').value.trim(),
        bodyHtml,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.message || data.error || `メッセージを送信できませんでした（HTTP ${response.status}）。`
      );
    }
    showToast('メッセージを送信しました。', 'success');
    await loadPlatformMessages(false);
    await openPlatformMessageThread(Number(data.threadId));
  } catch (error) {
    showToast(error.message || 'メッセージを送信できませんでした。', 'error');
  } finally {
    button.classList.remove('is-loading');
  }
});

async function loadPlatformAdminNotices() {
  const section = document.getElementById('platform-admin-notices');
  if (!section) return;
  const activeContainer = document.getElementById('platform-admin-notices-active');
  const dismissedSection = document.getElementById('platform-admin-notices-dismissed');
  const dismissedContainer = document.getElementById('platform-admin-notices-dismissed-list');
  try {
    const response = await memberFetch('/api/admin/platform-notices');
    if (!response.ok) throw new Error(`お知らせの取得に失敗しました（${response.status}）。`);
    const data = await response.json();
    const notices = Array.isArray(data.notices) ? data.notices : [];
    const active = notices.filter((notice) => !notice.dismissed);
    const dismissed = notices.filter((notice) => notice.dismissed);
    if (!active.length && !dismissed.length) {
      section.classList.add('hidden');
      return;
    }

    const renderNotice = (notice, isDismissed) => {
      const content = window.RichEditorCommon?.sanitizeHtml(notice.content_html || '') || '';
      return `
        <article class="box mb-3">
          <div class="is-flex is-justify-content-space-between is-align-items-flex-start" style="gap:1rem;">
            <div class="is-flex-grow-1">
              <h3 class="title is-6 mb-1">${escapeHtml(notice.title || 'お知らせ')}</h3>
              <p class="help mb-3">${escapeHtml(notice.created_at || '')}</p>
              <div class="content">${content}</div>
            </div>
            ${isDismissed ? '' : `
              <button type="button" class="button is-small is-light dismiss-platform-notice"
                data-id="${Number(notice.id)}" aria-label="このお知らせを閉じる">
                <span class="icon"><i class="fa-solid fa-xmark"></i></span>
                <span>閉じる</span>
              </button>
            `}
          </div>
        </article>
      `;
    };

    activeContainer.innerHTML = active.map((notice) => renderNotice(notice, false)).join('') ||
      '<p class="has-text-grey">新しいお知らせはありません。</p>';
    dismissedContainer.innerHTML = dismissed.map((notice) => renderNotice(notice, true)).join('');
    dismissedSection.classList.toggle('hidden', dismissed.length === 0);
    section.classList.remove('hidden');
  } catch (error) {
    console.error('管理者からのお知らせを読み込めませんでした:', error);
    section.classList.add('hidden');
    showToast(error.message || '管理者からのお知らせを読み込めませんでした。', 'error');
  }
}

document.getElementById('platform-admin-notices')?.addEventListener('click', async (event) => {
  const button = event.target.closest('.dismiss-platform-notice');
  if (!button) return;
  button.classList.add('is-loading');
  try {
    const response = await memberFetch(
      `/api/admin/platform-notices/${encodeURIComponent(button.dataset.id)}/dismiss`,
      { method: 'POST' }
    );
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.message || 'お知らせを閉じられませんでした。');
    }
    await loadPlatformAdminNotices();
  } catch (error) {
    showToast(error.message || 'お知らせを閉じられませんでした。', 'error');
  } finally {
    button.classList.remove('is-loading');
  }
});

async function loadPublicData() {
  try {
    const res = await memberFetch('/api/public-data');
    if (!res.ok) return;
    appData = await res.json();
    const newsColor = document.querySelector('#news-content-toolbar input[type="color"]');
    const mainColor = appData.settings?.site_main_color;
    if (newsColor && /^#[0-9a-f]{6}$/i.test(mainColor || '')) newsColor.value = mainColor;
  } catch (e) {
    console.error('データ取得エラー:', e);
  }
}



function execNewsCmd(command, value = null) {
  window.RichEditorCommon?.exec('news-content-editor', command, value);
}

function toggleNewsAdvancedToolbar(button) {
  const toolbar = document.getElementById('news-toolbar-advanced');
  if (!toolbar) return;
  const isOpen = toolbar.classList.toggle('is-open');
  button?.setAttribute('aria-expanded', String(isOpen));
}

function insertNewsTable() {
  window.RichEditorCommon?.insertTable('news-content-editor', 3, 2);
}

function getSelectedNewsTableCell() {
  const editor = document.getElementById('news-content-editor');
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;
  let node = selection.anchorNode;
  if (node?.nodeType === Node.TEXT_NODE) node = node.parentNode;
  if (!node || !editor.contains(node)) return null;

  const cell = node.closest('td, th');
  const row = cell?.closest('tr');
  const table = row?.closest('table');
  return cell && row && table && editor.contains(table) ? { cell, row, table } : null;
}

function changeNewsTable(action) {
  const target = getSelectedNewsTableCell();
  if (!target) {
    showToast('表を編集するには、先に表のセルをクリックしてください', 'info');
    return;
  }

  if (action === 'add-row') {
    const newRow = document.createElement('tr');
    for (let i = 0; i < target.row.cells.length; i++) {
      const cell = document.createElement('td');
      cell.textContent = '内容';
      newRow.appendChild(cell);
    }
    if (target.row.parentElement?.tagName === 'THEAD') {
      const tbody = target.table.querySelector('tbody') || target.table.appendChild(document.createElement('tbody'));
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      target.row.after(newRow);
    }
    return;
  }

  if (action === 'add-column') {
    const columnIndex = target.cell.cellIndex;
    target.table.querySelectorAll('tr').forEach((row) => {
      const isHeader = row.parentElement?.tagName === 'THEAD' || Boolean(row.querySelector('th'));
      const cell = document.createElement(isHeader ? 'th' : 'td');
      cell.textContent = isHeader ? '見出し' : '内容';
      const reference = row.cells[columnIndex];
      if (reference) reference.after(cell);
      else row.appendChild(cell);
    });
    return;
  }

  if (action === 'remove-row') {
    if (target.table.querySelectorAll('tr').length === 1) target.table.remove();
    else target.row.remove();
    return;
  }

  if (action === 'remove-column') {
    const columnIndex = target.cell.cellIndex;
    if (target.row.cells.length === 1) {
      target.table.remove();
      return;
    }
    target.table.querySelectorAll('tr').forEach((row) => row.cells[columnIndex]?.remove());
  }
}

function insertNewsCodeBlock() {
  window.RichEditorCommon?.insertHtml(
    'news-content-editor',
    '<pre><code>// ここにコードを入力してください\n</code></pre><p><br></p>'
  );
}

function insertNewsImage() {
  const imageUrl = window.prompt('挿入する画像のURL（https://...）を入力してください：');
  if (!imageUrl) return;
  const url = imageUrl.trim();
  if (!/^https:\/\//i.test(url)) {
    showToast('画像には https:// から始まるURLを指定してください', 'error');
    return;
  }
  const alt = window.prompt('画像の説明（任意）を入力してください：', 'お知らせの画像') || '';
  const safeImage = `<p><img src="${escapeHtml(url)}" alt="${escapeHtml(alt.trim())}" /></p><p><br></p>`;
  window.RichEditorCommon?.insertHtml('news-content-editor', safeImage);
}

function saveEditorSelection() {
  const editor = document.getElementById('news-content-editor');
  editor.focus();
  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0) {
    savedEditorRange = selection.getRangeAt(0).cloneRange();
  } else {
    savedEditorRange = null;
  }
  return selection;
}

function restoreEditorSelection() {
  const editor = document.getElementById('news-content-editor');
  editor.focus();
  if (savedEditorRange) {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(savedEditorRange);
  }
}

function openInsertLinkModal(event) {
  event.preventDefault();
  const selection = saveEditorSelection();
  const selectedText = selection ? selection.toString().trim() : '';
  document.getElementById('link-modal-url').value = 'https://';
  document.getElementById('link-modal-label').value = selectedText;
  document.getElementById('link-modal-label-field').classList.toggle('hidden', Boolean(selectedText));
  openModal('link-modal');
  setTimeout(() => document.getElementById('link-modal-url').focus(), 50);
}

function confirmInsertLink() {
  const url = document.getElementById('link-modal-url').value.trim();
  const labelInput = document.getElementById('link-modal-label').value.trim();

  if (!url || !/^https?:\/\//i.test(url)) {
    showToast('http:// または https:// で始まるURLを入力してください', 'error');
    return;
  }

  closeModal('link-modal');
  restoreEditorSelection();

  const currentSelection = window.getSelection();
  const selectedText = currentSelection ? currentSelection.toString().trim() : '';

  if (selectedText) {
    document.execCommand('createLink', false, url);
  } else {
    const label = labelInput || url;
    const aHtml = `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
    document.execCommand('insertHTML', false, aHtml);
  }
  savedEditorRange = null;
}

function openEmbedCodeModal(event) {
  event.preventDefault();
  saveEditorSelection();
  document.getElementById('embed-code-textarea').value = '';
  openModal('embed-modal');
  setTimeout(() => document.getElementById('embed-code-textarea').focus(), 50);
}

function confirmInsertEmbedCode() {
  const rawCode = document.getElementById('embed-code-textarea').value.trim();
  if (!rawCode) {
    showToast('埋め込みコードを入力してください', 'error');
    return;
  }
  if (!/<iframe/i.test(rawCode)) {
    showToast('現在は <iframe ...> 形式の埋め込みコードに対応しています', 'error');
    return;
  }

  closeModal('embed-modal');
  restoreEditorSelection();
  document.execCommand('insertHTML', false, `<div class="my-2">${rawCode}</div><p><br></p>`);
  savedEditorRange = null;
  showToast('埋め込みコードを本文に挿入しました', 'info');
}



function toggleAdminSidebar() {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('admin-sidebar-backdrop');
  if (!sidebar) return;
  if (window.innerWidth <= 1023) {
    const isOpen = sidebar.classList.toggle('is-open-mobile');
    if (backdrop) backdrop.classList.toggle('is-active', isOpen);
  } else {
    sidebar.classList.toggle('is-collapsed-desktop');
  }
}

function closeAdminSidebarMobile() {
  const sidebar = document.getElementById('admin-sidebar');
  const backdrop = document.getElementById('admin-sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('is-open-mobile');
  if (backdrop) backdrop.classList.remove('is-active');
}

function switchAdminTab(tabId) {
  let activeItem = null;
  document.querySelectorAll('.admin-sidebar-item').forEach((btn) => {
    const match = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', match);
    if (match) activeItem = btn;
  });
  document.querySelectorAll('.admin-tab-pane').forEach((pane) => {
    pane.classList.toggle('hidden', pane.id !== tabId);
  });

  if (activeItem) {
    const groupEl = document.getElementById('admin-breadcrumb-group');
    const labelEl = document.getElementById('admin-breadcrumb-label');
    const headingEl = document.getElementById('admin-section-heading');
    if (groupEl) groupEl.textContent = activeItem.dataset.group || '';
    if (labelEl) labelEl.textContent = activeItem.dataset.label || '';
    if (headingEl) headingEl.textContent = activeItem.dataset.label || '';
  }

  closeAdminSidebarMobile();

  if (tabId === 'tab-work-requests') {
    loadWorkRequests();
  } else if (tabId === 'tab-security') {
    loadHourlyViews();
    loadRolling24HourViews();
    loadSystemInfo();
  } else if (tabId === 'tab-bio-links') {
    loadBioLinks();
  } else if (tabId === 'tab-forms') {
    loadAdminForms();
  } else if (tabId === 'tab-calendar') {
    loadAdminCalendars();
    loadCalendarPermissions();
  } else if (tabId === 'tab-blog') {
    loadAdminBlogData();
  } else if (tabId === 'tab-platform-messages') {
    loadPlatformAdminNotices();
    loadPlatformMessages(true);
    loadTenantAccessHistory();
  }
}

function closeAdminFloatingSaveMenu() {
  const menu = document.getElementById('admin-floating-save-menu');
  const toggle = document.getElementById('admin-floating-save-toggle');
  if (!menu || !toggle) return;
  menu.classList.add('hidden');
  toggle.setAttribute('aria-expanded', 'false');
}

function toggleAdminFloatingSaveMenu() {
  const menu = document.getElementById('admin-floating-save-menu');
  const toggle = document.getElementById('admin-floating-save-toggle');
  if (!menu || !toggle) return;
  if (!menu.classList.contains('hidden')) {
    closeAdminFloatingSaveMenu();
    return;
  }

  const activePane = document.querySelector('.admin-tab-pane:not(.hidden)');
  const saveButtons = activePane
    ? [...activePane.querySelectorAll('button[onclick]')].filter((button) => {
        const handler = button.getAttribute('onclick') || '';
        return /^\s*(?:return\s+)?save[A-Za-z0-9_]*\s*\(/.test(handler) &&
          !button.disabled &&
          !button.closest('.hidden, [hidden]') &&
          !(document.documentElement.dataset.easyMode === '1' && button.closest('[data-adv]'));
      })
    : [];

  menu.replaceChildren();
  if (saveButtons.length === 0) {
    const emptyMessage = document.createElement('p');
    emptyMessage.className = 'is-size-7 has-text-grey px-2 py-1';
    emptyMessage.textContent = 'この画面に保存できる項目はありません。';
    menu.append(emptyMessage);
  } else {
    saveButtons.forEach((saveButton) => {
      const menuButton = document.createElement('button');
      menuButton.type = 'button';
      menuButton.className = 'button is-light is-fullwidth has-text-left';
      menuButton.setAttribute('role', 'menuitem');
      menuButton.textContent = saveButton.textContent.replace(/\s+/g, ' ').trim() || '保存する';
      menuButton.addEventListener('click', () => {
        closeAdminFloatingSaveMenu();
        saveButton.click();
      });
      menu.append(menuButton);
    });
  }

  menu.classList.remove('hidden');
  toggle.setAttribute('aria-expanded', 'true');
}

document.addEventListener('click', (event) => {
  const container = document.getElementById('admin-floating-save-container');
  if (container && !container.contains(event.target)) closeAdminFloatingSaveMenu();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeAdminFloatingSaveMenu();
});

function renderAdminLists() {
  // お知らせ一覧
  document.getElementById('admin-news-list').innerHTML = appData.announcements
    .map(
      (a) => `
    <div class="box level">
      <div class="level-left">
        <div style="min-width: 0;">
          <p class="has-text-weight-bold">
            ${a.is_pinned ? '<span class="tag is-warning mr-2">ピン留め中</span>' : ''}
            ${escapeHtml(a.title)}
          </p>
          <p class="is-size-7 has-text-grey">
            ${escapeHtml(a.created_at)}
            ${a.updated_at ? `（編集日: ${escapeHtml(a.updated_at)}）` : ''}
            / ${escapeHtml(a.subtitle || '')}
          </p>
        </div>
      </div>
      <div class="level-right">
        <div class="buttons">
          <button type="button" class="button is-small is-link is-light" onclick="shareAnnouncement(${a.id})" title="OSの共有機能で共有">
            <span class="icon"><i class="fa-solid fa-share-nodes"></i></span>
            <span>共有</span>
          </button>
          <button class="button is-small is-info is-light" onclick="startEditAnnouncement(${a.id})">
            <span class="icon"><i class="fa-solid fa-pen"></i></span>
            <span>編集</span>
          </button>
          <button class="button is-small ${a.is_pinned ? 'is-warning' : 'is-light'}" onclick="togglePinAnnouncement(${a.id}, ${a.is_pinned ? 0 : 1})">
            <span class="icon"><i class="fa-solid fa-thumbtack"></i></span>
            <span>${a.is_pinned ? 'ピン解除' : 'ピン留め'}</span>
          </button>
          <button class="button is-small is-danger" onclick="deleteItem('announcements', ${a.id})">削除</button>
        </div>
      </div>
    </div>`
    )
    .join('');

  // 属性一覧＆カスタムドロップダウン更新
  const attrs = appData.attributes || [];
  document.getElementById('admin-attributes-list').innerHTML =
    attrs.length === 0
      ? '<span class="is-size-7 has-text-grey">登録済みの属性はまだありません。</span>'
      : attrs
        .map(
          (attr) => `
          <span class="tag is-medium has-text-white" style="background-color: ${escapeHtml(attr.color)};">
            ${escapeHtml(attr.name)}
            <button class="delete is-small ml-2" onclick="deleteAttribute(${attr.id})"></button>
          </span>`
        )
        .join('');

  const prevAdminAttr = getCustomDropdownValue('dd-admin-work-attr');
  const adminAttrOptions = [{ value: '', label: '（属性なし）', icon: 'fa-regular fa-circle' }].concat(
    attrs.map((a) => ({ value: String(a.id), label: a.name, color: a.color }))
  );
  renderCustomDropdown('dd-admin-work-attr', adminAttrOptions, prevAdminAttr, null);

  // 作品一覧
  document.getElementById('admin-works-list').innerHTML = appData.works
    .map((w) => {
      const isPublic = Number(w.is_public) === 1;
      return `
    <div class="box level">
      <div class="level-left">
        <div style="min-width: 0;">
          <p class="has-text-weight-bold">
            ${w.attribute_name
          ? `<span class="tag has-text-white mr-2" style="background-color: ${escapeHtml(
            w.attribute_color || '#0ea5e9'
          )};">${escapeHtml(w.attribute_name)}</span>`
          : ''
        }
            ${isPublic
          ? '<span class="tag is-success mr-2"><i class="fa-solid fa-globe mr-1"></i>一般公開中</span>'
          : '<span class="tag is-light mr-2">部内限定</span>'
        }
            ${w.page_content && w.page_content.trim()
          ? '<span class="tag is-info is-light mr-2"><i class="fa-solid fa-file-lines mr-1"></i>詳細ページあり</span>'
          : ''
        }
            ${escapeHtml(w.title)}（${escapeHtml(w.author)}）
          </p>
          <p class="is-size-7 has-text-grey">
            ${w.url && w.url.trim()
          ? `<a href="${escapeHtml(ensureAbsoluteUrl(w.url))}" target="_blank">${escapeHtml(w.url)}</a>`
          : '<span>（外部URLなし・詳細ページのみ）</span>'
        }
            ${w.tags ? ` / タグ: ${escapeHtml(w.tags)}` : ''}
          </p>
        </div>
      </div>
      <div class="level-right">
        <div class="buttons">
          <button
            type="button"
            class="button is-small ${isPublic ? 'is-success is-light' : 'is-light'}"
            onclick="toggleWorkPublic(${w.id}, ${isPublic ? 0 : 1})"
          >
            <span class="icon"><i class="fa-solid fa-globe"></i></span>
            <span>${isPublic ? '非公開にする' : '一般公開する'}</span>
          </button>
          <button class="button is-small is-info is-light" onclick="startEditWork(${w.id})">
            <span class="icon"><i class="fa-solid fa-pen"></i></span>
            <span>編集</span>
          </button>
          <button class="button is-small is-danger" onclick="deleteItem('works', ${w.id})">削除</button>
        </div>
      </div>
    </div>`;
    })
    .join('');

  // 外部リンク・SNSリンク一覧（並び替え対応）
  const snsList = appData.snsLinks || [];
  document.getElementById('admin-sns-list').innerHTML =
    snsList.length === 0
      ? '<p class="has-text-grey">登録済みの外部リンク・SNSはまだありません。</p>'
      : snsList
        .map((sns, idx) => {
          const meta = detectSnsIcon(sns.name, sns.url);
          const isFirst = idx === 0;
          const isLast = idx === snsList.length - 1;
          return `
          <div
            class="box level sns-admin-card"
            draggable="true"
            data-sns-id="${sns.id}"
            ondragstart="handleSnsDragStart(event, ${idx})"
            ondragover="handleSnsDragOver(event)"
            ondragleave="handleSnsDragLeave(event)"
            ondrop="handleSnsDrop(event, ${idx})"
            ondragend="handleSnsDragEnd(event)"
          >
            <div class="level-left">
              <div style="display: flex; align-items: center; gap: 0.65rem; min-width: 0;">
                <span class="sns-drag-handle" title="ドラッグして並び替え">
                  <i class="fa-solid fa-grip-vertical"></i>
                </span>
                <span class="tag is-light is-rounded has-text-weight-semibold" style="flex-shrink: 0;">${idx + 1}</span>
                <span class="site-icon-wrapper ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
                  ${renderSiteIconHtml(meta, 'fa-lg', false)}
                </span>
                <div style="min-width: 0;">
                  <p class="has-text-weight-bold">
                    ${escapeHtml(sns.name)}
                    ${Number(sns.show_on_index ?? 1) === 1
              ? '<span class="tag is-info is-light is-small ml-2">トップ(index)公開中</span>'
              : '<span class="tag is-light is-small ml-2">部員ポータルのみ</span>'
            }
                  </p>
                  <p class="is-size-7 has-text-grey">
                    <a href="${escapeHtml(ensureAbsoluteUrl(sns.url))}" target="_blank" rel="noopener">${escapeHtml(sns.url)}</a>
                  </p>
                </div>
              </div>
            </div>
            <div class="level-right">
              <div class="buttons">
                <button
                  type="button"
                  class="button is-small is-light"
                  title="上へ移動"
                  ${isFirst ? 'disabled' : ''}
                  onclick="moveSnsLink(${idx}, -1)"
                >
                  <span class="icon"><i class="fa-solid fa-arrow-up"></i></span>
                </button>
                <button
                  type="button"
                  class="button is-small is-light"
                  title="下へ移動"
                  ${isLast ? 'disabled' : ''}
                  onclick="moveSnsLink(${idx}, 1)"
                >
                  <span class="icon"><i class="fa-solid fa-arrow-down"></i></span>
                </button>
                <button type="button" class="button is-small is-info is-light" onclick="startEditSnsLink(${sns.id})">
                  <span class="icon"><i class="fa-solid fa-pen"></i></span>
                  <span>編集</span>
                </button>
                <button type="button" class="button is-small is-danger" onclick="deleteSnsLink(${sns.id})">削除</button>
              </div>
            </div>
          </div>`;
        })
        .join('');

  // 設定フォームへの反映
  const s = appData.settings || {};
  const elNewsNewDays = document.getElementById('set-news-new-days');
  if (elNewsNewDays) {
    elNewsNewDays.value = s.news_new_days !== undefined && s.news_new_days !== '' ? s.news_new_days : '3';
  }
  const setValIfExists = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };
  setValIfExists('set-sheet-url', s.sheet_url || '');
  setValIfExists('set-sheet-page', s.sheet_page || '');
  setValIfExists('set-sheet-date-range', s.sheet_date_range || 'A2:A100');
  setValIfExists('set-sheet-time-range', s.sheet_time_range || 'B2:B100');
  if (document.getElementById('dd-sheet-filter-mode')) {
    setCustomDropdownValue('dd-sheet-filter-mode', s.sheet_filter_mode || 'exclude');
  }
  setValIfExists('set-sheet-filter-keywords', s.sheet_filter_keywords || '');
  setValIfExists('set-drive-url', s.drive_url || '');

  // デザイン設定フォーム
  setCustomDropdownValue('dd-hero-bg-mode', s.hero_bg_mode || 'default');
  const gradientDefaults = HERO_GRADIENT_COLOR_DEFAULTS[s.hero_bg_mode || 'default'];
  setValIfExists('set-hero-bg-color', s.hero_bg_color || gradientDefaults?.[0] || '#0ea5e9');
  setValIfExists('set-hero-bg-color-text', s.hero_bg_color || gradientDefaults?.[0] || '#0ea5e9');
  setValIfExists('set-hero-bg-color2', s.hero_bg_color2 || gradientDefaults?.[1] || '#2563eb');
  setValIfExists('set-hero-bg-color2-text', s.hero_bg_color2 || gradientDefaults?.[1] || '#2563eb');
  setValIfExists('set-hero-bg-angle', s.hero_bg_angle || '135');
  setValIfExists('set-hero-bg-image', s.hero_bg_image || '');
  updateHeroDesignInputs();

  // 展示公開設定フォームへの反映
  const elScEnabled = document.getElementById('set-showcase-enabled');
  if (elScEnabled) {
    elScEnabled.checked = s.showcase_enabled === '1' || s.showcase_enabled === 'true';
    setValIfExists('set-showcase-drive-url', s.showcase_drive_url || '');
    setValIfExists('set-showcase-title', s.showcase_title || '');
    setValIfExists('set-showcase-description', s.showcase_description || '');
    const elAllowDl = document.getElementById('set-showcase-allow-download');
    if (elAllowDl) {
      elAllowDl.checked = s.showcase_allow_download === '1' || s.showcase_allow_download === 'true';
    }
    applyShowcaseVideoSettingsToForm(s);
  }

  // リンクプロフィール設定フォームへの反映
  if (typeof renderBioProfileSettingsToForm === 'function') {
    renderBioProfileSettingsToForm(s);
  }

  // サイト全体設定フォーム（ロゴアイコン一覧・メインカラー等）への反映
  if (typeof renderSiteGeneralSettingsToForm === 'function') {
    renderSiteGeneralSettingsToForm(s);
  }
}

// ================= 外部リンク・SNSリンクの追加・編集・削除 =================
function updateSnsIconPreview() {
  const name = document.getElementById('sns-name')?.value || '';
  const url = document.getElementById('sns-url')?.value || '';
  const preview = document.getElementById('sns-icon-preview');
  if (!preview) return;

  const meta = detectSnsIcon(name, url);
  preview.innerHTML = `
    <span class="icon mr-1 ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
      ${renderSiteIconHtml(meta, '', true)}
    </span>
    <span>${escapeHtml(meta.label)}</span>
  `;
}

function startEditSnsLink(id) {
  const target = (appData.snsLinks || []).find((s) => s.id === id);
  if (!target) return;

  document.getElementById('sns-edit-id').value = target.id;
  document.getElementById('sns-name').value = target.name || '';
  document.getElementById('sns-url').value = target.url || '';
  const showIndexCb = document.getElementById('sns-show-on-index');
  if (showIndexCb) showIndexCb.checked = Number(target.show_on_index ?? 1) === 1;
  updateSnsIconPreview();

  document.getElementById('sns-form-heading').textContent = 'リンクを編集中';
  document.getElementById('sns-submit-label').textContent = '変更を保存する';
  document.getElementById('sns-cancel-edit-btn').classList.remove('hidden');

  document.getElementById('sns-form-box').scrollIntoView({ behavior: 'smooth' });
  showToast('リンクの編集モードに切り替えました', 'info', 2500);
}

function cancelEditSnsLink() {
  document.getElementById('sns-edit-id').value = '';
  document.getElementById('sns-name').value = '';
  document.getElementById('sns-url').value = '';
  const showIndexCb = document.getElementById('sns-show-on-index');
  if (showIndexCb) showIndexCb.checked = true;
  updateSnsIconPreview();

  document.getElementById('sns-form-heading').textContent = '新規外部リンク・SNSの追加';
  document.getElementById('sns-submit-label').textContent = 'リンクを追加する';
  document.getElementById('sns-cancel-edit-btn').classList.add('hidden');
}

async function saveSnsLink() {
  const editId = document.getElementById('sns-edit-id').value.trim();
  const name = document.getElementById('sns-name').value.trim();
  let url = document.getElementById('sns-url').value.trim();
  const show_on_index = document.getElementById('sns-show-on-index')?.checked ? 1 : 0;

  if (!name || !url) {
    showToast('サイト名とURLを入力してください', 'error');
    return;
  }

  if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
    url = 'https://' + url;
  }

  const endpoint = editId ? `/api/admin/sns-links/${editId}` : '/api/admin/sns-links';
  const method = editId ? 'PUT' : 'POST';

  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, url, show_on_index }),
  });

  if (res.ok) {
    cancelEditSnsLink();
    await loadPublicData();
    renderAdminLists();
    showToast(editId ? 'リンクを更新しました' : 'リンクを追加しました', 'success');
  } else {
    showToast('リンクの保存に失敗しました', 'error');
  }
}

async function deleteSnsLink(id) {
  const confirmed = await showConfirmModal('本当にこのリンクを削除しますか？この操作は取り消せません。');
  if (!confirmed) return;

  const res = await memberFetch(`/api/admin/sns-links/${id}`, {
    method: 'DELETE',
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast('リンクを削除しました', 'success');
  } else {
    showToast('削除に失敗しました', 'error');
  }
}

let draggedSnsIndex = null;

function handleSnsDragStart(event, index) {
  draggedSnsIndex = index;
  event.dataTransfer.effectAllowed = 'move';
  event.currentTarget.classList.add('is-dragging');
}

function handleSnsDragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  event.currentTarget.classList.add('is-drag-over');
}

function handleSnsDragLeave(event) {
  event.currentTarget.classList.remove('is-drag-over');
}

function handleSnsDragEnd(event) {
  event.currentTarget.classList.remove('is-dragging');
  document.querySelectorAll('.sns-admin-card').forEach((el) => el.classList.remove('is-drag-over', 'is-dragging'));
  draggedSnsIndex = null;
}

async function handleSnsDrop(event, targetIndex) {
  event.preventDefault();
  event.currentTarget.classList.remove('is-drag-over');
  if (draggedSnsIndex === null || draggedSnsIndex === targetIndex) return;

  const list = [...(appData.snsLinks || [])];
  const [moved] = list.splice(draggedSnsIndex, 1);
  list.splice(targetIndex, 0, moved);
  appData.snsLinks = list;
  renderAdminLists();
  await persistSnsOrder();
}

async function moveSnsLink(index, direction) {
  const list = [...(appData.snsLinks || [])];
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= list.length) return;
  const temp = list[index];
  list[index] = list[newIndex];
  list[newIndex] = temp;
  appData.snsLinks = list;
  renderAdminLists();
  await persistSnsOrder();
}

async function persistSnsOrder() {
  const ids = (appData.snsLinks || []).map((item) => item.id);
  const res = await memberFetch('/api/admin/sns-links/reorder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  if (res.ok) {
    showToast('リンクの表示順を保存しました', 'success', 2000);
  } else {
    showToast('並び順の保存に失敗しました', 'error');
    await loadPublicData();
    renderAdminLists();
  }
}

// ================= お知らせの新規作成＆編集 =================
function startEditAnnouncement(id) {
  const target = appData.announcements.find((a) => a.id === id);
  if (!target) return;

  document.getElementById('news-edit-id').value = target.id;
  document.getElementById('news-title').value = target.title || '';
  document.getElementById('news-subtitle').value = target.subtitle || '';
  document.getElementById('news-pinned').checked = Boolean(target.is_pinned);
  document.getElementById('news-content-editor').innerHTML =
    window.RichEditorCommon?.sanitizeHtml(target.content || '') || '';

  document.getElementById('news-form-heading').textContent = 'お知らせを編集中';
  document.getElementById('news-submit-label').textContent = '変更を保存する';
  document.getElementById('news-cancel-edit-btn').classList.remove('hidden');

  document.getElementById('news-form-box').scrollIntoView({ behavior: 'smooth' });
  showToast('編集モードに切り替えました', 'info', 2500);
}

function cancelEditAnnouncement() {
  document.getElementById('news-edit-id').value = '';
  document.getElementById('news-title').value = '';
  document.getElementById('news-subtitle').value = '';
  document.getElementById('news-pinned').checked = false;
  document.getElementById('news-content-editor').innerHTML = '';

  document.getElementById('news-form-heading').textContent = '新規お知らせの投稿';
  document.getElementById('news-submit-label').textContent = 'お知らせを公開する';
  document.getElementById('news-cancel-edit-btn').classList.add('hidden');
}

async function saveAnnouncement() {
  const editId = document.getElementById('news-edit-id').value.trim();
  const title = document.getElementById('news-title').value.trim();
  const subtitle = document.getElementById('news-subtitle').value.trim();
  const is_pinned = document.getElementById('news-pinned').checked;
  const editor = document.getElementById('news-content-editor');
  const content = window.RichEditorCommon?.sanitizeHtml(editor.innerHTML.trim()) || '';

  if (!title) {
    showToast('タイトルを入力してください', 'error');
    return;
  }

  const endpoint = editId ? `/api/admin/announcements/${editId}` : '/api/admin/announcements';
  const method = editId ? 'PUT' : 'POST';

  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, subtitle, content, is_pinned }),
  });
  if (res.ok) {
    cancelEditAnnouncement();
    await loadPublicData();
    renderAdminLists();
    showToast(editId ? 'お知らせを更新しました' : 'お知らせを公開しました', 'success');
  } else {
    showToast('保存に失敗しました', 'error');
  }
}

async function togglePinAnnouncement(id, nextState) {
  const res = await memberFetch(`/api/admin/announcements/${id}/pin`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_pinned: nextState }),
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast(nextState ? 'お知らせをピン留めしました' : 'ピン留めを解除しました', 'success');
  } else {
    showToast('ピン留めの切り替えに失敗しました', 'error');
  }
}

// お知らせをOS標準の共有機能（Web Share API）で共有
async function shareAnnouncement(id) {
  const target = (appData.announcements || []).find((a) => Number(a.id) === Number(id));
  if (!target) return;

  const shareUrl = new URL(window.tenantPath('/portal/'), window.location.origin);
  shareUrl.searchParams.set('news', String(target.id));
  const shareText = `新しいお知らせを投稿しました！\n【${target.title}】\n${shareUrl.toString()}`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: target.title,
        text: shareText,
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        await copyAnnouncementShareText(shareText);
      }
    }
  } else {
    // OS共有機能に非対応のPCブラウザ等ではクリップボードへコピー
    await copyAnnouncementShareText(shareText);
  }
}

async function copyAnnouncementShareText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('共有用テキストとURLをクリップボードにコピーしました', 'success');
  } catch (e) {
    showToast('コピーに失敗しました', 'error');
  }
}

// お知らせNEWバッジの表示日数を保存
async function saveNewsDisplaySettings() {
  const rawVal = document.getElementById('set-news-new-days')?.value ?? '3';
  const days = Math.max(0, Math.min(365, parseInt(rawVal, 10) || 0));

  const res = await memberFetch('/api/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ news_new_days: String(days) }),
  });

  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast(
      days > 0
        ? `投稿日から「${days}日間」NEWバッジを表示するよう保存しました`
        : 'NEWバッジを「非表示（0日）」に設定しました',
      'success'
    );
  } else {
    showToast('設定の保存に失敗しました', 'error');
  }
}

// ================= 属性の追加・削除 =================
async function addWorkAttribute() {
  const nameInput = document.getElementById('attr-name-input');
  const colorInput = document.getElementById('attr-color-input');
  const name = nameInput ? nameInput.value.trim() : '';
  const color = colorInput ? colorInput.value : '#0ea5e9';

  if (!name) {
    showToast('属性名を入力してください', 'error');
    return;
  }

  try {
    const res = await memberFetch('/api/admin/attributes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, color }),
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok && data.success) {
      nameInput.value = '';
      await loadPublicData();
      renderAdminLists();
      showToast(`属性「${name}」を追加しました`, 'success');
    } else {
      showToast(`属性の追加に失敗しました: ${data.error || data.message || res.status}`, 'error', 5000);
    }
  } catch (err) {
    showToast(`通信エラーが発生しました: ${err.message}`, 'error', 5000);
  }
}

async function deleteAttribute(id) {
  const confirmed = await showConfirmModal('この属性を削除しますか？（設定済みの作品は「属性なし」になります）');
  if (!confirmed) return;

  const res = await memberFetch(`/api/admin/attributes/${id}`, {
    method: 'DELETE',
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast('属性を削除しました', 'success');
  } else {
    showToast('属性の削除に失敗しました', 'error');
  }
}

// ================= 作品の新規追加＆編集＆公開切替 =================
function startEditWork(id) {
  const target = appData.works.find((w) => w.id === id);
  if (!target) return;

  document.getElementById('work-edit-id').value = target.id;
  document.getElementById('work-title').value = target.title || '';
  document.getElementById('work-author').value = target.author || '';
  setCustomDropdownValue('dd-admin-work-attr', target.attribute_id ? String(target.attribute_id) : '');
  document.getElementById('work-tags').value = target.tags || '';
  document.getElementById('work-url').value = target.url || '';
  document.getElementById('work-desc').value = target.description || '';
  const pubCb = document.getElementById('work-is-public');
  if (pubCb) pubCb.checked = Number(target.is_public) === 1;

  initWorkPageBuilder(target.page_template || 'standard', target.page_content || '');

  document.getElementById('work-form-heading').textContent = '作品を編集中';
  document.getElementById('work-submit-label').textContent = '変更を保存する';
  document.getElementById('work-cancel-edit-btn').classList.remove('hidden');

  document.getElementById('work-form-box').scrollIntoView({ behavior: 'smooth' });
  showToast('作品の編集モードに切り替えました', 'info', 2500);
}

function cancelEditWork() {
  document.getElementById('work-edit-id').value = '';
  document.getElementById('work-title').value = '';
  document.getElementById('work-author').value = '';
  setCustomDropdownValue('dd-admin-work-attr', '');
  document.getElementById('work-tags').value = '';
  document.getElementById('work-url').value = '';
  document.getElementById('work-desc').value = '';
  const pubCb = document.getElementById('work-is-public');
  if (pubCb) pubCb.checked = false;

  initWorkPageBuilder('standard', '');

  document.getElementById('work-form-heading').textContent = '部員の作品を追加';
  document.getElementById('work-submit-label').textContent = '作品を追加する';
  document.getElementById('work-cancel-edit-btn').classList.add('hidden');
}

async function saveWork() {
  const editId = document.getElementById('work-edit-id').value.trim();
  const title = document.getElementById('work-title').value.trim();
  const author = document.getElementById('work-author').value.trim();
  const attribute_id = getCustomDropdownValue('dd-admin-work-attr');
  const tags = document.getElementById('work-tags').value.trim();
  const is_public = document.getElementById('work-is-public')?.checked ? 1 : 0;
  const page_template = getCustomDropdownValue('dd-work-page-template') || 'standard';
  const page_content = document.getElementById('work-page-rich-editor')?.innerHTML.trim() || '';

  let url = document.getElementById('work-url').value.trim();
  if (url && !/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  const description = document.getElementById('work-desc').value.trim();

  if (!title || !author) {
    showToast('作品タイトルと制作者名は必須です', 'error');
    return;
  }

  const endpoint = editId ? `/api/admin/works/${editId}` : '/api/admin/works';
  const method = editId ? 'PUT' : 'POST';

  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, author, attribute_id, tags, url, description, is_public, page_template, page_content }),
  });
  if (res.ok) {
    cancelEditWork();
    await loadPublicData();
    renderAdminLists();
    showToast(editId ? '作品を更新しました' : '作品を追加しました', 'success');
  } else {
    showToast('作品の保存に失敗しました', 'error');
  }
}

async function toggleWorkPublic(id, nextState) {
  const res = await memberFetch(`/api/admin/works/${id}/public`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_public: nextState }),
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast(nextState ? '作品を一般公開に設定しました' : '作品を部内限定に変更しました', 'success');
  } else {
    showToast('公開状態の切り替えに失敗しました', 'error');
  }
}

async function deleteItem(type, id) {
  const targetName = type === 'announcements' ? 'このお知らせ' : 'この作品';
  const confirmed = await showConfirmModal(`本当に${targetName}を削除しますか？この操作は取り消せません。`);
  if (!confirmed) return;

  const res = await memberFetch(`/api/admin/${type}/${id}`, {
    method: 'DELETE',
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast('削除しました', 'success');
  } else {
    showToast('削除に失敗しました', 'error');
  }
}

// ================= 作品登録申請の管理（確認・承認追加・リスト削除） =================
async function loadWorkRequests() {
  const res = await memberFetch('/api/admin/work-requests');
  if (!res.ok) return;
  const data = await res.json();
  const list = data.requests || [];
  const container = document.getElementById('admin-work-requests-list');
  const badge = document.getElementById('pending-work-req-badge');

  const pendingCount = list.filter((r) => r.status !== '追加済み').length;
  if (badge) {
    badge.textContent = pendingCount;
    badge.classList.toggle('hidden', pendingCount === 0);
  }

  if (list.length === 0) {
    container.innerHTML = '<p class="has-text-grey">現在、部員からの作品登録申請はありません。</p>';
    return;
  }

  container.innerHTML = list
    .map(
      (r) => `
    <div class="box mb-3">
      <div class="columns is-vcentered">
        <div class="column is-8">
          <div class="tags mb-2">
            <span class="tag ${r.status === '追加済み' ? 'is-success' : 'is-warning'}">${escapeHtml(r.status)}</span>
            ${r.attribute_name
          ? `<span class="tag has-text-white" style="background-color: ${escapeHtml(
            r.attribute_color || '#0ea5e9'
          )};">${escapeHtml(r.attribute_name)}</span>`
          : '<span class="tag is-light">属性なし</span>'
        }
            <span class="tag is-dark">制作: ${escapeHtml(r.author)}</span>
            <span class="is-size-7 has-text-grey ml-2">申請日時: ${escapeHtml(r.created_at)}</span>
          </div>
          <p class="title is-5 mb-1">${escapeHtml(r.title)}</p>
          <p class="is-size-6 mb-1">${escapeHtml(r.description || '（説明なし）')}</p>
          <p class="is-size-7 mb-1">
            <strong>URL:</strong> <a href="${escapeHtml(ensureAbsoluteUrl(r.url))}" target="_blank" rel="noopener">${escapeHtml(r.url)}</a>
          </p>
          ${r.tags ? `<p class="is-size-7 has-text-grey"><strong>タグ:</strong> ${escapeHtml(r.tags)}</p>` : ''}
        </div>
        <div class="column is-4 has-text-right-tablet">
          <div class="buttons is-right">
            ${r.status !== '追加済み'
          ? `<button class="button is-small is-info" onclick="approveWorkRequest(${r.id})">
                    <span class="icon is-small"><i class="fa-solid fa-check"></i></span>
                    <span>承認して追加</span>
                  </button>`
          : ''
        }
            <button class="button is-small is-danger is-light" onclick="deleteWorkRequest(${r.id})">
              <span class="icon is-small"><i class="fa-solid fa-trash"></i></span>
              <span>削除</span>
            </button>
          </div>
        </div>
      </div>
    </div>`
    )
    .join('');
}

async function approveWorkRequest(id) {
  const res = await memberFetch(`/api/admin/work-requests/${id}/approve`, {
    method: 'POST',
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    await loadWorkRequests();
    showToast('申請を承認し、作品一覧に追加しました！', 'success');
  } else {
    showToast('承認追加に失敗しました', 'error');
  }
}

async function deleteWorkRequest(id) {
  const confirmed = await showConfirmModal('この作品登録申請をリストから削除しますか？');
  if (!confirmed) return;

  const res = await memberFetch(`/api/admin/work-requests/${id}`, {
    method: 'DELETE',
  });
  if (res.ok) {
    await loadWorkRequests();
    showToast('申請リストから削除しました', 'success');
  } else {
    showToast('削除に失敗しました', 'error');
  }
}

// ================= Drive申請一覧・付与済み・削除 =================
async function loadDriveRequests() {
  const res = await memberFetch('/api/admin/drive-requests');
  if (!res.ok) return;
  const data = await res.json();
  const tbody = document.getElementById('admin-drive-tbody');
  const list = data.requests || [];

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="has-text-grey">現在申請はありません。</td></tr>';
    return;
  }

  tbody.innerHTML = list
    .map(
      (r) => `
    <tr>
      <td>${escapeHtml(r.created_at)}</td>
      <td><strong>${escapeHtml(r.email)}</strong></td>
      <td>${escapeHtml(r.note || '-')}</td>
      <td><span class="tag ${r.status === '付与済み' ? 'is-success' : 'is-warning'}">${escapeHtml(r.status)}</span></td>
      <td class="has-text-right">
        <div class="buttons is-right">
          ${r.status !== '付与済み'
          ? `<button class="button is-small is-info" onclick="approveDrive(${r.id})">付与済みにする</button>`
          : ''
        }
          <button class="button is-small is-danger is-light" onclick="deleteDriveRequest(${r.id})">
            <span class="icon is-small"><i class="fa-solid fa-trash"></i></span>
            <span>削除</span>
          </button>
        </div>
      </td>
    </tr>`
    )
    .join('');
}

async function approveDrive(id) {
  const res = await memberFetch(`/api/admin/drive-requests/${id}`, {
    method: 'PATCH',
  });
  if (res.ok) {
    loadDriveRequests();
    showToast('ステータスを「付与済み」に更新しました', 'success');
  } else {
    showToast('更新に失敗しました', 'error');
  }
}

async function deleteDriveRequest(id) {
  const confirmed = await showConfirmModal('このDrive申請履歴をリストから削除しますか？');
  if (!confirmed) return;

  const res = await memberFetch(`/api/admin/drive-requests/${id}`, {
    method: 'DELETE',
  });
  if (res.ok) {
    loadDriveRequests();
    showToast('申請リストから削除しました', 'success');
  } else {
    showToast('削除に失敗しました', 'error');
  }
}

// ================= サイトデザイン設定プレビュー＆ファイル圧縮 =================
const HERO_GRADIENT_COLOR_DEFAULTS = {
  default: ['#38bdf8', '#0284c7'],
  'gradient-sunset': ['#c2410c', '#be185d'],
  'gradient-ocean': ['#0e7490', '#1d4ed8'],
  'gradient-forest': ['#15803d', '#0f766e'],
  'gradient-aurora': ['#0f766e', '#4338ca'],
};

function updateHeroDesignInputs() {
  const mode = getCustomDropdownValue('dd-hero-bg-mode') || 'default';
  const isGradient = Object.prototype.hasOwnProperty.call(HERO_GRADIENT_COLOR_DEFAULTS, mode);
  document.getElementById('hero-color-picker-field').classList.toggle('hidden', mode !== 'color' && !isGradient);
  document.getElementById('hero-gradient-picker-field').classList.toggle('hidden', !isGradient);
  const colorLabel = document.querySelector('#hero-color-picker-field .label');
  if (colorLabel) colorLabel.textContent = isGradient ? 'グラデーション1色目' : '背景カラー';
  document.getElementById('hero-image-picker-field').classList.toggle('hidden', mode !== 'image');
  updateHeroPreview();
}

function syncHeroColorFromText(val) {
  if (/^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
    document.getElementById('set-hero-bg-color').value = val.trim();
    updateHeroPreview();
  }
}

function syncHeroColor2FromText(val) {
  if (/^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
    document.getElementById('set-hero-bg-color2').value = val.trim();
    updateHeroPreview();
  }
}

function updateHeroPreview() {
  const preview = document.getElementById('hero-design-preview');
  const mode = getCustomDropdownValue('dd-hero-bg-mode') || 'default';
  const color = document.getElementById('set-hero-bg-color').value;
  const color2 = document.getElementById('set-hero-bg-color2').value;
  const angle = document.getElementById('set-hero-bg-angle').value;
  const image = document.getElementById('set-hero-bg-image').value.trim();
  const mainColor = document.getElementById('set-site-main-color')?.value || '#0ea5e9';

  document.getElementById('set-hero-bg-color-text').value = color;
  document.getElementById('set-hero-bg-color2-text').value = color2;
  preview.classList.remove('has-img');
  preview.style.background = '';
  preview.style.backgroundImage = '';

  if (mode === 'color') {
    preview.style.background = color;
  } else if (mode === 'image' && image) {
    preview.classList.add('has-img');
    preview.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
  } else {
    preview.style.background = getConfiguredHeroBackgroundStyle({
      hero_bg_mode: mode,
      hero_bg_color: color,
      hero_bg_color2: color2,
      hero_bg_angle: angle,
      site_main_color: mainColor,
    });
  }
}

function handleHeroImageFileUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxWidth = 1400;
      let width = img.width;
      let height = img.height;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.78);
      document.getElementById('set-hero-bg-image').value = compressedDataUrl;
      updateHeroPreview();
      showToast('写真を読み込みました（「保存する」で反映されます）', 'info');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}
// 活動予定・Drive設定の保存
async function saveUrlAndSheetSettings() {
  const payload = {
    sheet_url: document.getElementById('set-sheet-url')?.value.trim() || '',
    sheet_page: document.getElementById('set-sheet-page')?.value.trim() || '',
    sheet_date_range: document.getElementById('set-sheet-date-range')?.value.trim() || 'A2:A100',
    sheet_time_range: document.getElementById('set-sheet-time-range')?.value.trim() || 'B2:B100',
    sheet_filter_mode: getCustomDropdownValue('dd-sheet-filter-mode') || 'exclude',
    sheet_filter_keywords: document.getElementById('set-sheet-filter-keywords')?.value.trim() || '',
    drive_url: document.getElementById('set-drive-url')?.value.trim() || '',
  };
  const res = await memberFetch('/api/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast('活動予定・Drive設定を保存しました', 'success');
  } else {
    showToast('設定の保存に失敗しました', 'error');
  }
}



// Google為替チャート風の滑らかな折れ線＆エリアグラフ描画（本日の閲覧数・時間帯ごと）
async function loadHourlyViews() {
  const container = document.getElementById('hourly-views-container');
  const summary = document.getElementById('hourly-views-summary');
  if (!container) return;
  try {
    const res = await memberFetch('/api/admin/hourly-views');
    if (!res.ok) return;
    const data = await res.json();
    const hourly = data.hourly || [];
    const counts = hourly.map((h) => h.count);
    const maxVal = Math.max(...counts, 5);
    const yMax = Math.ceil(maxVal / 5) * 5;

    // ピーク時間帯と直近時間比較
    let peakItem = { hour: 0, count: 0 };
    hourly.forEach((h) => {
      if (h.count > peakItem.count) peakItem = h;
    });
    const nowJstHour = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCHours();
    const curCount = hourly[nowJstHour]?.count ?? 0;
    const prevCount = nowJstHour > 0 ? (hourly[nowJstHour - 1]?.count ?? 0) : 0;
    const diff = curCount - prevCount;
    const diffSign = diff > 0 ? `+${diff}` : `${diff}`;
    const diffColor = diff >= 0 ? 'var(--site-positive)' : 'var(--site-negative)';

    if (summary) {
      summary.innerHTML = `
        対象日: <strong>${escapeHtml(data.date)}</strong>（JST） ／
        本日の合計閲覧数: <strong class="has-text-info is-size-6">${data.total}</strong> 回 ／
        ピーク: <strong>${String(peakItem.hour).padStart(2, '0')}:00台（${peakItem.count}回）</strong>
      `;
    }

    // SVG座標計算
    const W = 820;
    const H = 260;
    const padL = 44;
    const padR = 20;
    const padT = 24;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = hourly.map((h, idx) => {
      const x = padL + (idx / 23) * plotW;
      const y = padT + plotH - (h.count / yMax) * plotH;
      return { x, y, hour: h.hour, count: h.count };
    });

    // 滑らかなベジェ曲線パス生成
    let linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      linePath += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    // 横グリッド線（4段階）
    const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(yMax * r));
    const gridLinesSvg = gridTicks
      .map((val) => {
        const y = (padT + plotH - (val / yMax) * plotH).toFixed(1);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--site-border)" stroke-dasharray="3 3" stroke-width="1" />
          <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="11" fill="var(--site-muted-text)">${val}</text>
        `;
      })
      .join('');

    // X軸ラベル（3時間おき）
    const xLabelsSvg = pts
      .filter((p) => p.hour % 3 === 0 || p.hour === 23)
      .map(
        (p) =>
          `<text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--site-muted-text)">${String(p.hour).padStart(2, '0')}:00</text>`
      )
      .join('');

    // 各データポイント（ホバー・タップ用透明ヒットエリア＋ドット）
    const pointsSvg = pts
      .map((p) => {
        const label = `${String(p.hour).padStart(2, '0')}:00 〜 ${String(p.hour).padStart(2, '0')}:59`;
        return `
          <g class="chart-pt-group" data-hour="${p.hour}" data-count="${p.count}" data-x="${p.x.toFixed(1)}" data-y="${p.y.toFixed(1)}" style="cursor: pointer;">
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#ffffff" stroke="#0ea5e9" stroke-width="2.5" />
            <rect x="${(p.x - plotW / 48).toFixed(1)}" y="${padT}" width="${(plotW / 24).toFixed(1)}" height="${plotH}" fill="transparent" />
            <title>${label} : ${p.count} 回</title>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="background: var(--site-card-surface); border: 1px solid var(--site-card-border); border-radius: 12px; padding: 1rem;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.5rem; margin-bottom: 0.75rem;">
          <div>
            <span style="font-size: 1.75rem; font-weight: 800; color: var(--site-text);">${data.total}</span>
            <span class="is-size-7 has-text-grey ml-1">回（本日累計アクセス）</span>
            <span style="font-size: 0.82rem; font-weight: 600; color: ${diffColor}; margin-left: 0.75rem;">
              現在時間帯（${String(nowJstHour).padStart(2, '0')}時台）: ${curCount}回（前時間比 ${diffSign}）
            </span>
          </div>
          <div id="chart-hover-readout" class="tag is-info is-light has-text-weight-semibold">
            グラフ上の点にカーソルを合わせるかタップすると詳細を表示
          </div>
        </div>

        <div style="position: relative; width: 100%; overflow-x: auto;">
          <svg viewBox="0 0 ${W} ${H}" style="width: 100%; min-width: 520px; height: auto; display: block;">
            <defs>
              <linearGradient id="viewsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.28" />
                <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.01" />
              </linearGradient>
            </defs>
            ${gridLinesSvg}
            ${xLabelsSvg}
            <path d="${areaPath}" fill="url(#viewsAreaGrad)" />
            <path d="${linePath}" fill="none" stroke="#0ea5e9" stroke-width="3" stroke-linecap="round" />
            <line id="chart-guide-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3" visibility="hidden" />
            <circle id="chart-active-dot" cx="0" cy="0" r="6" fill="#0284c7" stroke="#ffffff" stroke-width="2.5" visibility="hidden" />
            ${pointsSvg}
          </svg>
        </div>
      </div>
    `;

    // インタラクティブなホバー＆タップガイド
    const readout = document.getElementById('chart-hover-readout');
    const guideLine = document.getElementById('chart-guide-line');
    const activeDot = document.getElementById('chart-active-dot');
    container.querySelectorAll('.chart-pt-group').forEach((g) => {
      const activate = () => {
        const h = String(g.dataset.hour).padStart(2, '0');
        const c = g.dataset.count;
        const x = g.dataset.x;
        const y = g.dataset.y;
        if (readout) readout.textContent = `${h}:00 〜 ${h}:59 の閲覧数：${c} 回`;
        if (guideLine) {
          guideLine.setAttribute('x1', x);
          guideLine.setAttribute('x2', x);
          guideLine.setAttribute('visibility', 'visible');
        }
        if (activeDot) {
          activeDot.setAttribute('cx', x);
          activeDot.setAttribute('cy', y);
          activeDot.setAttribute('visibility', 'visible');
        }
      };
      g.addEventListener('mouseenter', activate);
      g.addEventListener('click', activate);
    });
  } catch (e) {
    container.innerHTML = '<p class="has-text-danger">閲覧数の取得に失敗しました。</p>';
  }
}

async function loadRolling24HourViews() {
  const container = document.getElementById('rolling-24-hour-views-container');
  const summary = document.getElementById('rolling-24-hour-views-summary');
  if (!container) return;

  try {
    const res = await memberFetch('/api/admin/rolling-24-hour-views');
    if (!res.ok) throw new Error('閲覧数を取得できませんでした');
    const data = await res.json();
    const hourly = Array.isArray(data.hourly) ? data.hourly : [];
    if (hourly.length !== 24) throw new Error('閲覧データの形式が正しくありません');

    const points = hourly.map((item, index) => ({
      date: String(item.date || ''),
      hour: Number(item.hour) || 0,
      count: Math.max(0, Number(item.count) || 0),
      index,
    }));
    const total = points.reduce((sum, item) => sum + item.count, 0);
    const maxVal = Math.max(...points.map((item) => item.count), 5);
    const yMax = Math.ceil(maxVal / 5) * 5;

    if (summary) {
      summary.innerHTML = `
        対象期間: <strong>${escapeHtml(data.start || '')}</strong> 〜
        <strong>${escapeHtml(data.end || '')}</strong>（JST） ／
        直近24時間の合計閲覧数: <strong class="has-text-info is-size-6">${total}</strong> 回
      `;
    }

    const W = 820;
    const H = 260;
    const padL = 44;
    const padR = 20;
    const padT = 24;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const pts = points.map((point) => ({
      ...point,
      x: padL + (point.index / 23) * plotW,
      y: padT + plotH - (point.count / yMax) * plotH,
    }));

    let linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const current = pts[i];
      const next = pts[i + 1];
      const cx = ((current.x + next.x) / 2).toFixed(1);
      linePath += ` C ${cx} ${current.y.toFixed(1)}, ${cx} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
    }
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
    const gridLinesSvg = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const value = Math.round(yMax * ratio);
        const y = (padT + plotH - (value / yMax) * plotH).toFixed(1);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--site-border)" stroke-dasharray="3 3" stroke-width="1" />
          <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="11" fill="var(--site-muted-text)">${value}</text>
        `;
      })
      .join('');
    const xLabelsSvg = pts
      .filter((point) => point.index % 6 === 0 || point.index === 23)
      .map((point) => {
        const label = `${point.date.slice(5).replace('-', '/')} ${String(point.hour).padStart(2, '0')}:00`;
        return `<text x="${point.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--site-muted-text)">${escapeHtml(label)}</text>`;
      })
      .join('');
    const pointsSvg = pts
      .map((point) => {
        const label = `${point.date} ${String(point.hour).padStart(2, '0')}:00`;
        return `
          <g class="rolling-24-hour-chart-pt" data-index="${point.index}" data-count="${point.count}" data-x="${point.x.toFixed(1)}" data-y="${point.y.toFixed(1)}" style="cursor: pointer;">
            <circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4" fill="#ffffff" stroke="#8b5cf6" stroke-width="2.5" />
            <rect x="${(point.x - plotW / 48).toFixed(1)}" y="${padT}" width="${(plotW / 24).toFixed(1)}" height="${plotH}" fill="transparent" />
            <title>${escapeHtml(label)} : ${point.count} 回</title>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="background: var(--site-card-surface); border: 1px solid var(--site-card-border); border-radius: 12px; padding: 1rem;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.5rem; margin-bottom: 0.75rem;">
          <div>
            <span style="font-size: 1.75rem; font-weight: 800; color: var(--site-text);">${total}</span>
            <span class="is-size-7 has-text-grey ml-1">回（直近24時間累計）</span>
          </div>
          <div id="rolling-24-hour-chart-hover-readout" class="tag is-info is-light has-text-weight-semibold">
            グラフ上の点にカーソルを合わせるかタップすると詳細を表示
          </div>
        </div>
        <div style="position: relative; width: 100%; overflow-x: auto;">
          <svg viewBox="0 0 ${W} ${H}" style="width: 100%; min-width: 520px; height: auto; display: block;">
            <defs>
              <linearGradient id="rolling24ViewsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.28" />
                <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.01" />
              </linearGradient>
            </defs>
            ${gridLinesSvg}
            ${xLabelsSvg}
            <path d="${areaPath}" fill="url(#rolling24ViewsAreaGrad)" />
            <path d="${linePath}" fill="none" stroke="#8b5cf6" stroke-width="3" stroke-linecap="round" />
            <line id="rolling-24-hour-chart-guide-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3" visibility="hidden" />
            <circle id="rolling-24-hour-chart-active-dot" cx="0" cy="0" r="6" fill="#7c3aed" stroke="#ffffff" stroke-width="2.5" visibility="hidden" />
            ${pointsSvg}
          </svg>
        </div>
      </div>
    `;

    const readout = document.getElementById('rolling-24-hour-chart-hover-readout');
    const guideLine = document.getElementById('rolling-24-hour-chart-guide-line');
    const activeDot = document.getElementById('rolling-24-hour-chart-active-dot');
    container.querySelectorAll('.rolling-24-hour-chart-pt').forEach((group) => {
      const activate = () => {
        const point = points[Number(group.dataset.index)];
        if (!point) return;
        const hour = String(point.hour).padStart(2, '0');
        if (readout) readout.textContent = `${point.date} ${hour}:00 〜 ${hour}:59 の閲覧数：${point.count} 回`;
        if (guideLine) {
          guideLine.setAttribute('x1', group.dataset.x);
          guideLine.setAttribute('x2', group.dataset.x);
          guideLine.setAttribute('visibility', 'visible');
        }
        if (activeDot) {
          activeDot.setAttribute('cx', group.dataset.x);
          activeDot.setAttribute('cy', group.dataset.y);
          activeDot.setAttribute('visibility', 'visible');
        }
      };
      group.addEventListener('mouseenter', activate);
      group.addEventListener('click', activate);
    });
  } catch (error) {
    container.innerHTML = '<p class="has-text-danger">閲覧数の取得に失敗しました。</p>';
  }
}


// Cloudflare Pages デプロイバージョン情報の取得と描画
// Cloudflare Pages デプロイ情報・D1使用状況の取得と描画
let latestDeployInfoCache = null;

async function loadSystemInfo() {
  const tbody = document.getElementById('system-info-tbody');
  const d1Container = document.getElementById('d1-usage-container');
  try {
    const res = await memberFetch('/api/admin/system-info');
    if (!res.ok) return;
    const info = await res.json();
    latestDeployInfoCache = info;

    const shaShort = info.cfPagesCommitSha || '不明';
    const shaFull = info.cfPagesCommitShaFull || '';
    const versionBadge = document.getElementById('admin-build-version');
    if (versionBadge) {
      versionBadge.textContent = `v${info.appVersion || '1.0.0'} · ${shaShort}`;
      versionBadge.title = `Git commit: ${shaFull || shaShort} / branch: ${info.cfPagesBranch || '不明'}`;
      versionBadge.classList.remove('hidden');
    }

    tbody.innerHTML = `
      <tr>
        <th style="width: 28%;">デプロイバージョン（Commit SHA）</th>
        <td>
          <div class="is-flex is-align-items-center is-justify-content-space-between is-flex-wrap-wrap" style="gap: 0.5rem;">
            <div>
              <code>${escapeHtml(shaShort)}</code>
              ${shaFull ? `<span class="is-size-7 has-text-grey ml-2">(${escapeHtml(shaFull)})</span>` : ''}
            </div>
            <button type="button" class="button is-small is-info" onclick="openDeployDetailModal()">
              <span class="icon is-small"><i class="fa-solid fa-code-compare"></i></span>
              <span>詳細・変更コードを見る</span>
            </button>
          </div>
        </td>
      </tr>
      <tr>
        <th>Commit メッセージ</th>
        <td>
          ${
            info.cfPagesCommitMessage
              ? `<strong>${escapeHtml(info.cfPagesCommitMessage)}</strong>`
              : '<span class="has-text-grey">（取得できませんでした：環境変数 GITHUB_REPO を設定すると自動取得されます）</span>'
          }
        </td>
      </tr>
      <tr>
        <th>デプロイ / コミット日時（JST）</th>
        <td>
          ${
            info.cfPagesDeployedAt
              ? `<strong>${escapeHtml(info.cfPagesDeployedAt)}</strong>`
              : '<span class="has-text-grey">（日時情報なし）</span>'
          }
          ${info.commitAuthor ? `<span class="tag is-light ml-2">作成者: ${escapeHtml(info.commitAuthor)}</span>` : ''}
        </td>
      </tr>
      <tr>
        <th>デプロイブランチ</th>
        <td><code>${escapeHtml(info.cfPagesBranch || '不明')}</code></td>
      </tr>
      <tr>
        <th>デプロイURL</th>
        <td><a href="${escapeHtml(info.cfPagesUrl || '#')}" target="_blank" rel="noopener">${escapeHtml(info.cfPagesUrl || '')}</a></td>
      </tr>
    `;

    // D1データベース使用状況の描画
    if (d1Container) {
      renderD1UsageInfo(info.d1Usage, d1Container);
    }
  } catch (e) {
    tbody.innerHTML = '<tr><td class="has-text-danger">デプロイ情報の取得に失敗しました。</td></tr>';
    if (d1Container) {
      d1Container.innerHTML = '<p class="has-text-danger">D1使用状況の取得に失敗しました。</p>';
    }
  }
}

function getLegacyBackupClubOptions(backup) {
  const clubIds = new Set();
  for (const table of Object.values(backup.tables || {})) {
    for (const row of table?.rows || []) {
      if (row && typeof row === 'object' && !Array.isArray(row) &&
          row.club_id !== undefined && row.club_id !== null && String(row.club_id)) {
        clubIds.add(String(row.club_id));
      }
    }
  }

  const clubsTable = backup.tables?.clubs;
  const clubsById = new Map(
    (clubsTable?.rows || [])
      .filter((row) => row && typeof row === 'object' && !Array.isArray(row))
      .map((row) => [
        String(row.id),
        String(row.display_name || row.name || row.slug || `旧クラブ ${row.id}`),
      ])
  );
  return Array.from(clubIds, (id) => ({
    id,
    name: clubsById.get(id) || `旧クラブ ${id}`,
  })).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

function handleLegacyBackupClubChange() {
  const select = document.getElementById('database-backup-club-select');
  const restoreButton = document.getElementById('database-backup-restore-btn');
  if (select && restoreButton) restoreButton.disabled = !select.value;
}

async function updateDatabaseBackupFileLabel() {
  const input = document.getElementById('database-backup-file');
  const label = document.getElementById('database-backup-file-label');
  const restoreButton = document.getElementById('database-backup-restore-btn');
  const status = document.getElementById('database-backup-status');
  const legacyClubField = document.getElementById('database-backup-club-field');
  const legacyClubSelect = document.getElementById('database-backup-club-select');
  const file = input?.files?.[0];
  if (!label || !restoreButton || !status) return;

  restoreButton.disabled = true;
  status.textContent = '';
  legacyClubField?.classList.add('hidden');
  if (legacyClubSelect) legacyClubSelect.innerHTML = '';
  if (!file) {
    label.textContent = 'ファイルが選択されていません。';
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    label.textContent = `${file.name}（50MBを超えています）`;
    status.textContent = '50MB以下のバックアップファイルを選択してください。';
    return;
  }

  try {
    const backup = JSON.parse(await file.text());
    if (
      !backup ||
      backup.format !== 'it-club-portal-backup' ||
      backup.version !== 1 ||
      !backup.tables ||
      typeof backup.tables !== 'object' ||
      Array.isArray(backup.tables)
    ) {
      throw new Error('対応していないバックアップ形式です。');
    }

    const tableNames = Object.keys(backup.tables);
    const totalRows = tableNames.reduce((sum, name) => {
      const rows = backup.tables[name]?.rows;
      return sum + (Array.isArray(rows) ? rows.length : 0);
    }, 0);
    if (tableNames.some((name) => !Array.isArray(backup.tables[name]?.rows))) {
      throw new Error('テーブルデータの形式が正しくありません。');
    }

    const legacyClubs = getLegacyBackupClubOptions(backup);
    if (legacyClubs.length > 1) {
      if (!legacyClubField || !legacyClubSelect) {
        throw new Error('複数クラブのバックアップを選択できません。');
      }
      legacyClubSelect.innerHTML = [
        '<option value="">復元するクラブを選択してください</option>',
        ...legacyClubs.map((club) =>
          `<option value="${escapeHtml(club.id)}">${escapeHtml(club.name)}</option>`
        ),
      ].join('');
      legacyClubField.classList.remove('hidden');
      status.textContent = '旧バックアップに複数クラブのデータがあります。復元するクラブを選んでください。';
    } else {
      restoreButton.disabled = false;
    }

    label.textContent = `${file.name}（${tableNames.length}テーブル / ${totalRows.toLocaleString()}件）`;
  } catch (error) {
    label.textContent = file.name;
    status.textContent = error instanceof SyntaxError ? 'JSONファイルを読み取れません。' : error.message;
  }
}

async function downloadDatabaseBackup() {
  const status = document.getElementById('database-backup-status');
  if (status) status.textContent = 'バックアップを作成しています...';

  try {
    const response = await fetch('/api/admin/backup/export', {
      headers: getAdminAuthHeaders(),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || error.error || 'バックアップの作成に失敗しました。');
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `it-club-portal-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (status) status.textContent = '全テーブルのバックアップをダウンロードしました。';
  } catch (error) {
    if (status) status.textContent = error.message || 'バックアップの作成に失敗しました。';
    showToast(error.message || 'バックアップの作成に失敗しました。', 'error');
  }
}

async function restoreDatabaseBackup() {
  const input = document.getElementById('database-backup-file');
  const restoreButton = document.getElementById('database-backup-restore-btn');
  const status = document.getElementById('database-backup-status');
  const legacyClubSelect = document.getElementById('database-backup-club-select');
  const file = input?.files?.[0];
  if (!file || !restoreButton || restoreButton.disabled) return;
  const selectedClubName = legacyClubSelect?.selectedOptions?.[0]?.textContent;
  const targetDescription = selectedClubName
    ? `（旧バックアップの「${selectedClubName}」のデータを使用）`
    : '';
  if (
    !window.confirm(
      `選択したバックアップで、このクラブの該当データを置き換えます${targetDescription}。現在のクラブデータは失われます。続行しますか？`
    )
  ) {
    return;
  }

  restoreButton.classList.add('is-loading');
  restoreButton.disabled = true;
  if (status) status.textContent = 'バックアップを検証して復元しています...';

  try {
    const backup = JSON.parse(await file.text());
    if (legacyClubSelect?.value) backup.restoreClubId = legacyClubSelect.value;
    const response = await fetch('/api/admin/backup/import', {
      method: 'POST',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(backup),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      throw new Error(result.message || result.error || 'バックアップの復元に失敗しました。');
    }

    const tableCount = Object.keys(result.tables || {}).length;
    const rowCount = Number(result.totalRows || 0);
    const message = `${tableCount}テーブル / ${rowCount.toLocaleString()}件を復元しました。`;
    if (status) status.textContent = message;
    showToast(message, 'success');
    await enterAdminDashboard();
  } catch (error) {
    if (status) status.textContent = error.message || 'バックアップの復元に失敗しました。';
    showToast(error.message || 'バックアップの復元に失敗しました。', 'error');
    restoreButton.disabled = false;
  } finally {
    restoreButton.classList.remove('is-loading');
  }
}

function renderD1UsageInfo(d1, container) {
  if (!d1) {
    container.innerHTML = '<p class="has-text-grey">D1使用状況データがありません。</p>';
    return;
  }

  const usedBytes = Number(d1.usedBytes || 0);
  const limitBytes = Number(d1.limitBytes || 5 * 1024 * 1024 * 1024); // 無料枠 5GB
  const percent = Math.min(100, (usedBytes / limitBytes) * 100);
  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(3)} GB`;
  };

  const tables = d1.tables || [];
  const totalRows = tables.reduce((sum, t) => sum + Number(t.rowCount || 0), 0);

  container.innerHTML = `
    <div class="columns is-multiline mb-3">
      <div class="column is-4">
        <div class="notification is-info is-light p-3 mb-0">
          <p class="is-size-7 has-text-grey">現在のデータベース使用容量</p>
          <p class="title is-4 mb-1">${formatSize(usedBytes)}</p>
          <p class="is-size-7">無料枠上限（5.00 GB）の <strong>${percent.toFixed(4)}%</strong></p>
        </div>
      </div>
      <div class="column is-4">
        <div class="notification is-light p-3 mb-0">
          <p class="is-size-7 has-text-grey">テーブル数 / 総レコード数</p>
          <p class="title is-4 mb-1">${tables.length} <span class="is-size-6">テーブル</span> / ${totalRows.toLocaleString()} <span class="is-size-6">件</span></p>
          <p class="is-size-7 has-text-grey">ページサイズ: ${d1.pageSize || 4096} B × ${d1.pageCount || 0} ページ</p>
        </div>
      </div>
      <div class="column is-4">
        <div class="notification is-light p-3 mb-0">
          <p class="is-size-7 has-text-grey mb-1">ストレージ使用率</p>
          <progress class="progress is-info mb-2" value="${percent}" max="100">${percent.toFixed(2)}%</progress>
          <p class="is-size-7 has-text-grey">残り空き容量: 約 ${formatSize(Math.max(0, limitBytes - usedBytes))}</p>
        </div>
      </div>
    </div>

    <div class="table-container">
      <table class="table is-fullwidth is-striped is-narrow is-hoverable">
        <thead>
          <tr>
            <th>テーブル名</th>
            <th class="has-text-right">保存レコード数</th>
            <th class="has-text-right">構成割合</th>
          </tr>
        </thead>
        <tbody>
          ${
            tables.length === 0
              ? '<tr><td colspan="3" class="has-text-grey">テーブルが見つかりません</td></tr>'
              : tables
                  .map((t) => {
                    const cnt = Number(t.rowCount || 0);
                    const ratio = totalRows > 0 ? ((cnt / totalRows) * 100).toFixed(1) : '0.0';
                    return `
                      <tr>
                        <td><code>${escapeHtml(t.name)}</code></td>
                        <td class="has-text-right"><strong>${cnt.toLocaleString()}</strong> 件</td>
                        <td class="has-text-right is-size-7 has-text-grey">${ratio}%</td>
                      </tr>
                    `;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>
  `;
}

// デプロイ詳細・コード変更差分モーダルを開く
async function openDeployDetailModal() {
  const bodyEl = document.getElementById('deploy-detail-modal-body');
  if (!bodyEl) return;

  openModal('deploy-detail-modal');
  bodyEl.replaceChildren();

  try {
    const res = await memberFetch('/api/admin/deploy-detail');
    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.success) {
      bodyEl.innerHTML = `
        <div class="notification is-warning is-light">
          <p class="has-text-weight-bold mb-1">変更コード差分を取得できませんでした</p>
          <p class="is-size-7">${escapeHtml(data.message || 'Cloudflare Pages の環境変数に GITHUB_REPO（例: user/repo）を設定してください。')}</p>
        </div>
      `;
      return;
    }

    const files = data.files || [];
    const stats = data.stats || { additions: 0, deletions: 0, total: 0 };

    bodyEl.innerHTML = `
      <div class="box p-4 mb-4" style="border-left: 4px solid var(--aqua-primary, #0ea5e9);">
        <div class="tags mb-2">
          <span class="tag is-info is-light">SHA: ${escapeHtml((data.sha || '').slice(0, 7))}</span>
          <span class="tag is-success is-light">+${stats.additions} 追加行</span>
          <span class="tag is-danger is-light">-${stats.deletions} 削除行</span>
          <span class="tag is-light">変更ファイル: ${files.length} 件</span>
        </div>
        <p class="title is-5 mb-2" style="white-space: pre-wrap;">${escapeHtml(data.message || '')}</p>
        <p class="is-size-7 has-text-grey">
          作成者: <strong>${escapeHtml(data.author || '-')}</strong> ／ 日時: <strong>${escapeHtml(data.dateJst || '-')}</strong>
          ${data.htmlUrl ? ` ／ <a href="${escapeHtml(data.htmlUrl)}" target="_blank" rel="noopener">GitHubで開く <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
        </p>
      </div>

      <h4 class="title is-5 mb-3">変更されたファイルとコード差分（${files.length}ファイル）</h4>
      ${
        files.length === 0
          ? '<p class="has-text-grey">変更されたファイルはありません。</p>'
          : files
              .map((f, idx) => {
                const statusBadge =
                  f.status === 'added'
                    ? '<span class="tag is-success is-small">新規追加</span>'
                    : f.status === 'removed'
                    ? '<span class="tag is-danger is-small">削除</span>'
                    : f.status === 'renamed'
                    ? '<span class="tag is-warning is-small">名前変更</span>'
                    : '<span class="tag is-info is-small">変更</span>';

                return `
                  <details class="box p-3 mb-3" ${idx < 3 ? 'open' : ''}>
                    <summary style="cursor: pointer; font-weight: 700; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
                      <span style="word-break: break-all;">
                        ${statusBadge}
                        <code class="ml-1">${escapeHtml(f.filename)}</code>
                      </span>
                      <span class="is-size-7" style="flex-shrink: 0;">
                        <span class="has-text-success">+${f.additions}</span> /
                        <span class="has-text-danger">-${f.deletions}</span>
                      </span>
                    </summary>
                    <div class="mt-3" style="overflow-x: auto;">
                      ${renderDiffPatchHtml(f.patch)}
                    </div>
                  </details>
                `;
              })
              .join('')
      }
    `;
  } catch (err) {
    bodyEl.innerHTML = `<div class="notification is-danger is-light">通信エラーが発生しました: ${escapeHtml(err.message)}</div>`;
  }
}

function renderDiffPatchHtml(patch) {
  if (!patch) {
    return '<p class="is-size-7 has-text-grey">（バイナリファイルまたは差分が大きすぎるため表示を省略しました）</p>';
  }
  const lines = patch.split('\n');
  const htmlLines = lines
    .map((line) => {
      let bg = 'transparent';
      let color = '#e2e8f0';
      if (line.startsWith('@@')) {
        bg = 'rgba(56, 189, 248, 0.18)';
        color = '#7dd3fc';
      } else if (line.startsWith('+')) {
        bg = 'rgba(34, 197, 94, 0.22)';
        color = '#86efac';
      } else if (line.startsWith('-')) {
        bg = 'rgba(239, 68, 68, 0.22)';
        color = '#fca5a5';
      }
      return `<div style="background:${bg}; color:${color}; padding: 1px 8px; white-space: pre; font-family: monospace; font-size: 0.8rem;">${escapeHtml(line || ' ')}</div>`;
    })
    .join('');

  return `<div style="background: #0f172a; border-radius: 8px; padding: 0.5rem 0; max-height: 360px; overflow: auto;">${htmlLines}</div>`;
}



// ================= 一般公開・作品展示設定の保存 =================
async function saveShowcaseSettings() {
  const payload = {
    showcase_enabled: document.getElementById('set-showcase-enabled').checked ? '1' : '0',
    showcase_drive_url: document.getElementById('set-showcase-drive-url').value.trim(),
    showcase_title: document.getElementById('set-showcase-title').value.trim(),
    showcase_description: document.getElementById('set-showcase-description').value.trim(),
    showcase_allow_download: document.getElementById('set-showcase-allow-download').checked ? '1' : '0',
    showcase_video_mode: document.querySelector('input[name="showcase-video-mode"]:checked')?.value || 'drive_blob',
    showcase_r2_base_url: (document.getElementById('setting-showcase-r2-url')?.value || '').trim().replace(/\/+$/, ''),
  };
  const res = await memberFetch('/api/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast(
      payload.showcase_enabled === '1'
        ? '作品展示ギャラリーを「一般公開ON」で保存しました'
        : '作品展示ギャラリーを「非公開OFF」で保存しました',
      'success'
    );
  } else {
    showToast('展示設定の保存に失敗しました', 'error');
  }
}

// =============================================================
// 作品詳細ページ作成ツール＆5種類のテンプレート定義（admin.js）
// =============================================================
function insertWorkPageTable() { insertRichTable('work-page-rich-editor'); }
function addWorkPageTableRow() { addRichTableRow('work-page-rich-editor'); }
function addWorkPageTableCol() { addRichTableCol('work-page-rich-editor'); }
function removeWorkPageTableRow() { removeRichTableRow('work-page-rich-editor'); }
function removeWorkPageTableCol() { removeRichTableCol('work-page-rich-editor'); }

function initWorkPageBuilder(selectedTemplate = 'standard', initialHtml = '') {
  const options = Object.entries(WORK_PAGE_TEMPLATES).map(([key, tpl]) => ({
    value: key,
    label: tpl.label,
    icon: tpl.icon,
  }));
  renderCustomDropdown('dd-work-page-template', options, selectedTemplate, null);

  const editor = document.getElementById('work-page-rich-editor');
  if (editor) {
    editor.innerHTML = initialHtml || '';
  }
  switchWorkPageEditorMode('edit');
}

async function applyWorkPageTemplate() {
  const tplKey = getCustomDropdownValue('dd-work-page-template') || 'standard';
  const tpl = WORK_PAGE_TEMPLATES[tplKey];
  if (!tpl) return;

  const editor = document.getElementById('work-page-rich-editor');
  if (!editor) return;

  if (editor.textContent.trim().length > 0) {
    const ok = await showConfirmModal(
      '現在入力されている本文をテンプレートの内容で上書きしますか？',
      'テンプレート適用確認',
      '上書きする'
    );
    if (!ok) return;
  }

  editor.innerHTML = tpl.html.trim();
  switchWorkPageEditorMode('edit');
  showToast('テンプレートを挿入しました', 'success', 2200);
}

function switchWorkPageEditorMode(mode) {
  const editPane = document.getElementById('work-page-editor-pane');
  const previewPane = document.getElementById('work-page-preview-pane');
  const btnEdit = document.getElementById('btn-work-mode-edit');
  const btnPreview = document.getElementById('btn-work-mode-preview');
  const editor = document.getElementById('work-page-rich-editor');
  const previewContent = document.getElementById('work-page-preview-content');

  if (mode === 'preview') {
    editPane.classList.add('hidden');
    previewPane.classList.remove('hidden');
    btnEdit.classList.remove('is-info');
    btnPreview.classList.add('is-info');
    previewContent.innerHTML = editor.innerHTML.trim() || '<p class="has-text-grey">（本文がまだ入力されていません）</p>';
  } else {
    previewPane.classList.add('hidden');
    editPane.classList.remove('hidden');
    btnPreview.classList.remove('is-info');
    btnEdit.classList.add('is-info');
  }
}

function execWorkPageCmd(command, value = null) {
  window.RichEditorCommon?.exec('work-page-rich-editor', command, value);
}

function insertWorkPageSnippet(htmlSnippet) {
  window.RichEditorCommon?.insertHtml('work-page-rich-editor', htmlSnippet);
}

function insertWorkPageTable() {
  insertWorkPageSnippet(`
    <table>
      <thead>
        <tr><th>項目</th><th>内容</th></tr>
      </thead>
      <tbody>
        <tr><td>項目1</td><td>詳細を記入</td></tr>
        <tr><td>項目2</td><td>詳細を記入</td></tr>
      </tbody>
    </table><p></p>
  `);
}

// カーソルが置かれている表のセル・行・テーブルを取得
function getSelectedWorkPageTableCell() {
  const editor = document.getElementById('work-page-rich-editor');
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;

  let node = selection.anchorNode;
  if (node && node.nodeType === Node.TEXT_NODE) {
    node = node.parentNode;
  }
  if (!node || !editor.contains(node)) return null;

  const cell = node.closest('td, th');
  const row = cell ? cell.closest('tr') : null;
  const table = row ? row.closest('table') : null;
  if (!cell || !row || !table || !editor.contains(table)) return null;

  return { cell, row, table };
}

// 縦（行）を1つ増やす
function addWorkPageTableRow() {
  const target = getSelectedWorkPageTableCell();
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

  // 見出し行(thead)にカーソルがある場合はデータ部(tbody)の先頭に追加
  if (target.row.parentElement && target.row.parentElement.tagName === 'THEAD') {
    const tbody = target.table.querySelector('tbody');
    if (tbody) {
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      target.table.appendChild(newRow);
    }
  } else {
    target.row.after(newRow);
  }
}

// 横（列）を1つ増やす
function addWorkPageTableCol() {
  const target = getSelectedWorkPageTableCell();
  if (!target) {
    showToast('増やしたい表の中のマスをクリックしてから押してください', 'info');
    return;
  }

  const colIdx = target.cell.cellIndex;
  target.table.querySelectorAll('tr').forEach((tr) => {
    const isHeader =
      (tr.parentElement && tr.parentElement.tagName === 'THEAD') || Boolean(tr.querySelector('th'));
    const newCell = document.createElement(isHeader ? 'th' : 'td');
    newCell.textContent = isHeader ? '見出し' : '内容';

    const refCell = tr.cells[colIdx];
    if (refCell) {
      refCell.after(newCell);
    } else {
      tr.appendChild(newCell);
    }
  });
}

// 縦（行）を1つ減らす
function removeWorkPageTableRow() {
  const target = getSelectedWorkPageTableCell();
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

// 横（列）を1つ減らす
function removeWorkPageTableCol() {
  const target = getSelectedWorkPageTableCell();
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
    if (tr.cells[colIdx]) {
      tr.cells[colIdx].remove();
    }
  });
}

function insertWorkPageImage() {
  const imgUrl = window.prompt('挿入する画像のURL（https://...）を入力してください：');
  if (!imgUrl || !/^https:\/\//i.test(imgUrl.trim())) {
    if (imgUrl !== null) showToast('https:// から始まる画像URLを入力してください', 'error');
    return;
  }
  insertWorkPageSnippet(`<p><img src="${escapeHtml(imgUrl.trim())}" alt="作品スクリーンショット" /></p>`);
}

function insertWorkPageLink() {
  const linkUrl = window.prompt('リンク先のURL（https://...）を入力してください：');
  if (!linkUrl || !/^https?:\/\//i.test(linkUrl.trim())) {
    if (linkUrl !== null) showToast('有効なURLを入力してください', 'error');
    return;
  }
  const linkText = window.prompt('リンクの表示テキストを入力してください：', linkUrl.trim()) || linkUrl.trim();
  insertWorkPageSnippet(
    `<a href="${escapeHtml(linkUrl.trim())}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkText)}</a>`
  );
}

// R2 URL入力欄の表示切替
function toggleShowcaseR2Field() {
  const mode = document.querySelector('input[name="showcase-video-mode"]:checked')?.value || 'drive_blob';
  const r2Field = document.getElementById('showcase-r2-url-field');
  if (r2Field) {
    r2Field.classList.toggle('hidden', mode !== 'r2');
  }
}

// 【設定読み込み処理内に追加】
function applyShowcaseVideoSettingsToForm(s) {
  const mode = s.showcase_video_mode || 'drive_blob';
  const radio = document.querySelector(`input[name="showcase-video-mode"][value="${mode}"]`);
  if (radio) radio.checked = true;

  const r2Input = document.getElementById('setting-showcase-r2-url');
  if (r2Input) r2Input.value = s.showcase_r2_base_url || '';

  toggleShowcaseR2Field();
}


// =============================================================
// リンクプロフィール（SNSリンク一覧ページ）管理機能（拡張版）
// =============================================================
let bioLinksCache = [];
let adminBioQrInstance = null;
let draggedBioLinkIndex = null;

const BIO_DESIGN_PRESETS = {
  aurora: {
    label: '✨ オーロラガラス',
    swatch: ['#0284c7', '#7c3aed'],
    bgMode: 'mesh',
    bgColor: '#0284c7',
    bgColor2: '#7c3aed',
    textColor: '#ffffff',
    theme: 'glass',
    buttonStyle: 'rounded',
    avatarShape: 'circle',
    avatarBorder: 'gradient',
    layoutMode: 'list',
    fontStyle: 'sans',
    hoverEffect: 'shine',
  },
  festival: {
    label: '🎪 文化祭・イベント',
    swatch: ['#f59e0b', '#ec4899'],
    bgMode: 'sunset',
    bgColor: '#f59e0b',
    bgColor2: '#ec4899',
    textColor: '#ffffff',
    theme: 'pop',
    buttonStyle: 'pill',
    avatarShape: 'circle',
    avatarBorder: 'gradient',
    layoutMode: 'featured-first',
    fontStyle: 'rounded',
    hoverEffect: 'zoom',
  },
  cyber: {
    label: '⚡ サイバー技術部',
    swatch: ['#090d1a', '#0ea5e9'],
    bgMode: 'pattern-grid',
    bgColor: '#090d1a',
    bgColor2: '#0ea5e9',
    textColor: '#e0f2fe',
    theme: 'neon',
    buttonStyle: 'chamfer',
    avatarShape: 'hexagon',
    avatarBorder: 'neon',
    layoutMode: 'featured-first',
    fontStyle: 'mono',
    hoverEffect: 'shine',
  },
  gamedev: {
    label: '🎮 ゲーム制作・eスポーツ',
    swatch: ['#18181b', '#ef4444'],
    bgMode: 'pattern-circuit',
    bgColor: '#18181b',
    bgColor2: '#ef4444',
    textColor: '#ffffff',
    theme: 'neon',
    buttonStyle: 'chamfer',
    avatarShape: 'rounded',
    avatarBorder: 'neon',
    layoutMode: 'grid-2',
    fontStyle: 'mono',
    hoverEffect: 'lift',
  },
  github: {
    label: '🐙 プログラミング・開発',
    swatch: ['#0d1117', '#238636'],
    bgMode: 'color',
    bgColor: '#0d1117',
    bgColor2: '#238636',
    textColor: '#f0f6fc',
    theme: 'dark',
    buttonStyle: 'rounded',
    avatarShape: 'circle',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'mono',
    hoverEffect: 'slide',
  },
  neumorph: {
    label: '🫧 ニューモーフィズム',
    swatch: ['#e2e8f0', '#94a3b8'],
    bgMode: 'color',
    bgColor: '#e2e8f0',
    bgColor2: '#cbd5e1',
    textColor: '#1e293b',
    theme: 'neumorphism',
    buttonStyle: 'rounded',
    avatarShape: 'circle',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'sans',
    hoverEffect: 'lift',
  },
  minimal: {
    label: '🤍 ミニマルホワイト',
    swatch: ['#f8fafc', '#0f172a'],
    bgMode: 'color',
    bgColor: '#f8fafc',
    bgColor2: '#e2e8f0',
    textColor: '#0f172a',
    theme: 'clean',
    buttonStyle: 'pill',
    avatarShape: 'circle',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'sans',
    hoverEffect: 'lift',
  },
  gradBorder: {
    label: '🌈 ネオン枠ホワイト',
    swatch: ['#ffffff', '#8b5cf6'],
    bgMode: 'pattern-dots',
    bgColor: '#ffffff',
    bgColor2: '#cbd5e1',
    textColor: '#0f172a',
    theme: 'gradient-border',
    buttonStyle: 'pill',
    avatarShape: 'circle',
    avatarBorder: 'gradient',
    layoutMode: 'list',
    fontStyle: 'sans',
    hoverEffect: 'shine',
  },
  retro: {
    label: '💻 レトロターミナル',
    swatch: ['#050a08', '#4ade80'],
    bgMode: 'pattern-dots',
    bgColor: '#050a08',
    bgColor2: '#166534',
    textColor: '#4ade80',
    theme: 'retro',
    buttonStyle: 'square',
    avatarShape: 'square',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'mono',
    hoverEffect: 'slide',
  },
  pastel: {
    label: '🌸 ソフトパステル',
    swatch: ['#ffe4e6', '#f472b6'],
    bgMode: 'gradient',
    bgColor: '#ffe4e6',
    bgColor2: '#fae8ff',
    textColor: '#881337',
    theme: 'pastel',
    buttonStyle: 'pill',
    avatarShape: 'rounded',
    avatarBorder: 'gradient',
    layoutMode: 'grid-2',
    fontStyle: 'rounded',
    hoverEffect: 'zoom',
  },
  pop: {
    label: '🎨 ポップコミック',
    swatch: ['#fef08a', '#0f172a'],
    bgMode: 'pattern-stripe',
    bgColor: '#fef08a',
    bgColor2: '#fde047',
    textColor: '#0f172a',
    theme: 'pop',
    buttonStyle: 'rounded',
    avatarShape: 'rounded',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'rounded',
    hoverEffect: 'lift',
  },
  japanese: {
    label: '⛩️ 和モダン・粋',
    swatch: ['#1c1917', '#dc2626'],
    bgMode: 'pattern-dots',
    bgColor: '#1c1917',
    bgColor2: '#44403c',
    textColor: '#fafaf9',
    theme: 'dark',
    buttonStyle: 'double',
    avatarShape: 'circle',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'serif',
    hoverEffect: 'lift',
  },
  forest: {
    label: '🌿 フォレスト・自然',
    swatch: ['#064e3b', '#10b981'],
    bgMode: 'gradient',
    bgColor: '#064e3b',
    bgColor2: '#047857',
    textColor: '#ecfdf5',
    theme: 'glass',
    buttonStyle: 'rounded',
    avatarShape: 'rounded',
    avatarBorder: 'none',
    layoutMode: 'list',
    fontStyle: 'sans',
    hoverEffect: 'lift',
  },
  royal: {
    label: '👑 ロイヤルネイビー',
    swatch: ['#0f172a', '#eab308'],
    bgMode: 'gradient',
    bgColor: '#0f172a',
    bgColor2: '#1e3a8a',
    textColor: '#f8fafc',
    theme: 'gradient-border',
    buttonStyle: 'double',
    avatarShape: 'circle',
    avatarBorder: 'gradient',
    layoutMode: 'featured-first',
    fontStyle: 'serif',
    hoverEffect: 'shine',
  },
};

function renderBioPresetButtons() {
  const select = document.getElementById('bio-preset-select');
  if (!select) return;

  const optionsHtml = Object.entries(BIO_DESIGN_PRESETS)
    .map(([key, p]) => `<option value="${escapeHtml(key)}">${escapeHtml(p.label)}</option>`)
    .join('');

  select.innerHTML = `<option value="">-- テンプレートを選択 --</option>${optionsHtml}`;
}

function applyRandomBioPreset() {
  const keys = Object.keys(BIO_DESIGN_PRESETS);
  const randomKey = keys[Math.floor(Math.random() * keys.length)];
  const select = document.getElementById('bio-preset-select');
  if (select) {
    select.value = randomKey;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    applyBioPreset(randomKey);
  }
}

function applyBioPreset(presetKey) {
  if (!presetKey) return;
  const p = BIO_DESIGN_PRESETS[presetKey];
  if (!p) return;

  document.getElementById('set-bio-bg-mode').value = p.bgMode;
  document.getElementById('set-bio-bg-color').value = p.bgColor;
  document.getElementById('set-bio-bg-color-text').value = p.bgColor;
  document.getElementById('set-bio-bg-color2').value = p.bgColor2;
  document.getElementById('set-bio-bg-color2-text').value = p.bgColor2;
  document.getElementById('set-bio-text-color').value = p.textColor;
  document.getElementById('set-bio-theme').value = p.theme;
  document.getElementById('set-bio-button-style').value = p.buttonStyle;
  document.getElementById('set-bio-avatar-shape').value = p.avatarShape;
  document.getElementById('set-bio-avatar-border').value = p.avatarBorder;
  document.getElementById('set-bio-layout-mode').value = p.layoutMode;
  document.getElementById('set-bio-font-style').value = p.fontStyle;
  document.getElementById('set-bio-hover-effect').value = p.hoverEffect;

  updateBioPreview();
  showToast(`テンプレート「${p.label}」を適用しました（「保存する」で反映されます）`, 'info', 2600);
}

// ページ初期化時にもプリセットボタンを描画する
document.addEventListener('DOMContentLoaded', () => {
  renderBioPresetButtons();
});

function renderBioProfileSettingsToForm(s) {
  const elEnabled = document.getElementById('set-bio-enabled');
  if (!elEnabled) return;

  elEnabled.checked = s.bio_enabled === '1' || s.bio_enabled === 'true';
  document.getElementById('set-bio-avatar-url').value = s.bio_avatar_url || '';
  document.getElementById('set-bio-avatar-shape').value = s.bio_avatar_shape || 'circle';
  document.getElementById('set-bio-avatar-border').value = s.bio_avatar_border || 'none';
  document.getElementById('set-bio-name').value = s.bio_name || '';
  document.getElementById('set-bio-description').value = s.bio_description || '';
  document.getElementById('set-bio-bg-mode').value = s.bio_bg_mode || 'gradient';
  document.getElementById('set-bio-bg-color').value = s.bio_bg_color || '#0ea5e9';
  document.getElementById('set-bio-bg-color-text').value = s.bio_bg_color || '#0ea5e9';
  document.getElementById('set-bio-bg-color2').value = s.bio_bg_color2 || '#2563eb';
  document.getElementById('set-bio-bg-color2-text').value = s.bio_bg_color2 || '#2563eb';
  document.getElementById('set-bio-bg-image-url').value = s.bio_bg_image_url || '';
  document.getElementById('set-bio-bg-overlay').value = s.bio_bg_overlay || '0.45';
  document.getElementById('set-bio-bg-blur').value = s.bio_bg_blur || '2';
  document.getElementById('set-bio-text-color').value = s.bio_text_color || 'auto';
  document.getElementById('set-bio-theme').value = s.bio_theme || 'glass';
  document.getElementById('set-bio-button-style').value = s.bio_button_style || 'rounded';
  document.getElementById('set-bio-layout-mode').value = s.bio_layout_mode || 'list';
  document.getElementById('set-bio-font-style').value = s.bio_font_style || 'sans';
  document.getElementById('set-bio-hover-effect').value = s.bio_hover_effect || 'lift';

  document.getElementById('set-bio-qr-enabled').checked =
    s.bio_qr_enabled === undefined ? true : s.bio_qr_enabled === '1' || s.bio_qr_enabled === 'true';
  document.getElementById('set-bio-qr-dot-style').value = s.bio_qr_dot_style || 'rounded';
  document.getElementById('set-bio-qr-corner-style').value = s.bio_qr_corner_style || 'extra-rounded';
  document.getElementById('set-bio-qr-fg-color').value = s.bio_qr_fg_color || '#0f172a';
  document.getElementById('set-bio-qr-bg-color').value = s.bio_qr_bg_color || '#ffffff';
  document.getElementById('set-bio-qr-show-icon').checked =
    s.bio_qr_show_icon === '1' || s.bio_qr_show_icon === 'true';

  updateBioPreview();
  updateBioQrPreview();
  setBioEditorStep('basic');
  setBioPreviewMode('mobile');
}

function setBioEditorStep(step) {
  const steps = ['basic', 'design', 'links', 'qr'];
  if (!steps.includes(step)) return;

  const linksEditor = document.getElementById('bio-links-editor');
  const settingsColumn = document.getElementById('bio-editor-settings-column');
  if (linksEditor && settingsColumn && linksEditor.parentElement !== settingsColumn) {
    settingsColumn.appendChild(linksEditor);
  }

  document.querySelectorAll('[data-bio-editor-step]').forEach((section) => {
    section.classList.toggle('hidden', section.dataset.bioEditorStep !== step);
  });
  document.querySelectorAll('[data-bio-editor-tab]').forEach((button) => {
    const active = button.dataset.bioEditorTab === step;
    button.classList.toggle('is-active', active);
    button.classList.toggle('is-info', active);
    button.classList.toggle('is-light', !active);
  });
}

function setBioPreviewMode(mode) {
  const frame = document.getElementById('bio-live-phone-frame');
  if (!frame) return;
  const wide = mode === 'wide';
  frame.style.maxWidth = wide ? '100%' : '310px';
  frame.style.minHeight = wide ? '360px' : '410px';
  frame.style.borderRadius = wide ? '18px' : '32px';
  frame.style.padding = wide ? '2rem 1.5rem' : '1.5rem 1rem 2rem';

  document.querySelectorAll('[data-bio-preview-mode]').forEach((button) => {
    const active = button.dataset.bioPreviewMode === mode;
    button.classList.toggle('is-active', active);
    button.classList.toggle('is-info', active);
    button.classList.toggle('is-light', !active);
  });
}

function syncBioColorInput(colorInputId, textVal) {
  if (/^#[0-9A-Fa-f]{6}$/.test(textVal.trim())) {
    document.getElementById(colorInputId).value = textVal.trim();
    updateBioPreview();
  }
}

function updateBioPreview() {
  const avatarUrl = document.getElementById('set-bio-avatar-url')?.value.trim() || '';
  const avatarImg = document.getElementById('bio-avatar-preview');
  if (avatarImg && avatarUrl) avatarImg.src = avatarUrl;

  const bgMode = document.getElementById('set-bio-bg-mode')?.value || 'gradient';
  const color2Field = document.getElementById('bio-bg-color2-field');
  const bgColorsRow = document.getElementById('bio-bg-colors-row');
  const bgImgOpts = document.getElementById('bio-bg-image-options');

  if (color2Field) color2Field.classList.toggle('hidden', bgMode === 'color' || bgMode === 'image');
  if (bgColorsRow) bgColorsRow.classList.toggle('hidden', bgMode === 'image');
  if (bgImgOpts) bgImgOpts.classList.toggle('hidden', bgMode !== 'image');

  const c1 = document.getElementById('set-bio-bg-color')?.value || '#0ea5e9';
  const c2 = document.getElementById('set-bio-bg-color2')?.value || '#2563eb';
  const c1Text = document.getElementById('set-bio-bg-color-text');
  const c2Text = document.getElementById('set-bio-bg-color2-text');
  if (c1Text) c1Text.value = c1;
  if (c2Text) c2Text.value = c2;

  // スマホ型ライブプレビュー更新
  renderBioLivePhonePreview();

  if (document.getElementById('set-bio-qr-show-icon')?.checked) {
    updateBioQrPreview();
  }
}

function loadBioPreviewFont(fontStyle) {
  const googleFonts = {
    'maru-pop': 'Zen+Maru+Gothic:wght@400;700',
    'kaku-bold': 'Dela+Gothic+One',
    handwriting: 'Yomogi',
    brush: 'Yuji+Syuku',
    pixel: 'DotGothic16',
    'cute-pop': 'Hachi+Maru+Pop',
    'modern-en': 'Montserrat:wght@400;600;700',
    'elegant-en': 'Playfair+Display:wght@400;600;700',
  };
  const font = googleFonts[fontStyle];
  if (!font) return;

  const linkId = `bio-preview-font-${fontStyle}`;
  if (document.getElementById(linkId)) return;
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${font}&display=swap`;
  document.head.appendChild(link);
}

function renderBioLivePhonePreview() {
  const frame = document.getElementById('bio-live-phone-frame');
  if (!frame) return;

  const name = document.getElementById('set-bio-name')?.value.trim() || '情報技術部';
  const desc = document.getElementById('set-bio-description')?.value.trim() || 'プロフィール説明文がここに表示されます';
  const avatarUrl = document.getElementById('set-bio-avatar-url')?.value.trim() || '';
  const avatarShape = document.getElementById('set-bio-avatar-shape')?.value || 'circle';
  const avatarBorder = document.getElementById('set-bio-avatar-border')?.value || 'none';
  const bgMode = document.getElementById('set-bio-bg-mode')?.value || 'gradient';
  const c1 = document.getElementById('set-bio-bg-color')?.value || '#0ea5e9';
  const c2 = document.getElementById('set-bio-bg-color2')?.value || '#2563eb';
  const bgImg = document.getElementById('set-bio-bg-image-url')?.value.trim() || '';
  const textColor = document.getElementById('set-bio-text-color')?.value || 'auto';
  const theme = document.getElementById('set-bio-theme')?.value || 'glass';
  const btnStyle = document.getElementById('set-bio-button-style')?.value || 'rounded';
  const layoutMode = document.getElementById('set-bio-layout-mode')?.value || 'list';
  const fontStyle = document.getElementById('set-bio-font-style')?.value || 'sans';

  // フォント反映
  const fontMap = {
    sans: 'sans-serif',
    rounded: '"Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif',
    'maru-pop': '"Zen Maru Gothic", sans-serif',
    serif: '"Hiragino Mincho ProN", "Yu Mincho", serif',
    'kaku-bold': '"Dela Gothic One", sans-serif',
    handwriting: '"Yomogi", cursive',
    brush: '"Yuji Syuku", serif',
    pixel: '"DotGothic16", monospace',
    'cute-pop': '"Hachi Maru Pop", cursive',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    'modern-en': '"Montserrat", sans-serif',
    'elegant-en': '"Playfair Display", serif',
  };
  loadBioPreviewFont(fontStyle);
  frame.style.fontFamily = fontMap[fontStyle] || fontMap.sans;

  // 背景適用
  frame.style.background = '';
  frame.style.backgroundColor = '';
  frame.style.backgroundImage = '';
  frame.style.backgroundSize = '';
  frame.style.backgroundPosition = '';

  if (bgMode === 'color') {
    frame.style.background = c1;
  } else if (bgMode === 'sunset') {
    frame.style.background = `linear-gradient(155deg, ${c1} 0%, ${c2} 55%, #4f46e5 100%)`;
  } else if (bgMode === 'mesh') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `radial-gradient(at 15% 15%, ${c2} 0px, transparent 55%), radial-gradient(at 85% 85%, #ec4899 0px, transparent 55%)`;
  } else if (bgMode === 'aurora') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `radial-gradient(at 15% 15%, #34d399 0px, transparent 55%), radial-gradient(at 85% 30%, #818cf8 0px, ${c2} 70%)`;
  } else if (bgMode === 'pattern-dots') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `radial-gradient(${c2} 1.5px, transparent 1.5px)`;
    frame.style.backgroundSize = '16px 16px';
  } else if (bgMode === 'pattern-grid') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `linear-gradient(to right, ${c2}44 1px, transparent 1px), linear-gradient(to bottom, ${c2}44 1px, transparent 1px)`;
    frame.style.backgroundSize = '18px 18px';
  } else if (bgMode === 'pattern-stripe') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `repeating-linear-gradient(-45deg, transparent, transparent 10px, ${c2}66 10px, ${c2}66 20px)`;
  } else if (bgMode === 'pattern-circuit') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `radial-gradient(${c2}55 2px, transparent 2px), linear-gradient(to right, ${c2}22 1px, transparent 1px)`;
    frame.style.backgroundSize = '22px 22px';
  } else if (bgMode === 'radial-glow') {
    frame.style.background = `radial-gradient(circle at 50% 25%, ${c1} 0%, ${c2} 100%)`;
  } else if (bgMode === 'diagonal-split') {
    frame.style.background = `linear-gradient(125deg, ${c1} 0%, ${c1} 49.8%, ${c2} 50.2%, ${c2} 100%)`;
  } else if (bgMode === 'pattern-polka') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `radial-gradient(${c2}55 5px, transparent 5.5px), radial-gradient(${c2}55 5px, transparent 5.5px)`;
    frame.style.backgroundPosition = '0 0, 18px 18px';
    frame.style.backgroundSize = '36px 36px';
  } else if (bgMode === 'pattern-checker') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `repeating-conic-gradient(${c2}33 0% 25%, transparent 0% 50%)`;
    frame.style.backgroundSize = '28px 28px';
  } else if (bgMode === 'pattern-zigzag') {
    frame.style.backgroundColor = c1;
    frame.style.backgroundImage = `linear-gradient(135deg, ${c2}44 25%, transparent 25%), linear-gradient(225deg, ${c2}44 25%, transparent 25%), linear-gradient(45deg, ${c2}44 25%, transparent 25%), linear-gradient(315deg, ${c2}44 25%, transparent 25%)`;
    frame.style.backgroundPosition = '14px 0, 14px 0, 0 0, 0 0';
    frame.style.backgroundSize = '28px 28px';
  } else if (bgMode === 'image' && bgImg) {
    const overlay = document.getElementById('set-bio-bg-overlay')?.value || '0.45';
    frame.style.background = `linear-gradient(rgba(15,23,42,${overlay}), rgba(15,23,42,${overlay})), url("${bgImg.replace(/"/g, '%22')}") center / cover`;
  } else {
    frame.style.background = `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
  }

  const luminance = (hex) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return 0.5;
    const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
    return channels.reduce((sum, channel, index) => {
      const linear = channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return sum + linear * [0.2126, 0.7152, 0.0722][index];
    }, 0);
  };
  const themeNeedsLightText = ['dark', 'neon', 'retro'].includes(theme) || bgMode === 'image';
  frame.style.color =
    textColor !== 'auto'
      ? textColor
      : themeNeedsLightText || luminance(c1) < 0.45
        ? '#ffffff'
        : '#0f172a';

  // アバター形状
  const avEl = document.getElementById('bio-live-avatar');
  if (avEl) {
    avEl.style.borderRadius =
      avatarShape === 'rounded' ? '16px' : avatarShape === 'square' ? '4px' : avatarShape === 'hexagon' ? '0' : '50%';
    avEl.style.clipPath =
      avatarShape === 'hexagon' ? 'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)' : 'none';
    avEl.style.boxShadow = avatarBorder === 'neon' ? '0 0 14px #38bdf8' : 'none';
    avEl.style.borderColor = avatarBorder === 'gradient' ? '#f472b6' : '#ffffff';
    avEl.innerHTML = avatarUrl
      ? `<img src="${escapeHtml(avatarUrl)}" style="width:100%;height:100%;object-fit:cover;" />`
      : '<i class="fa-solid fa-laptop-code fa-lg"></i>';
  }

  document.getElementById('bio-live-name').textContent = name;
  document.getElementById('bio-live-desc').textContent = desc;

  // サンプルリンクボタン描画
  const linksHost = document.getElementById('bio-live-links-sample');
  linksHost.style.display = layoutMode === 'grid-2' ? 'grid' : 'flex';
  linksHost.style.gridTemplateColumns = layoutMode === 'grid-2' ? 'repeat(2, 1fr)' : '';
  linksHost.style.flexDirection = 'column';

  const sampleItems =
    bioLinksCache.length > 0
      ? bioLinksCache.slice(0, 4).map((l) => ({ title: l.title, sub: l.subtitle, badge: l.badge_text }))
      : [
          { title: '公式 X (Twitter)', sub: '最新情報はこちら', badge: 'NEW' },
          { title: '作品展示ギャラリー', sub: '', badge: '' },
          { title: '活動ブログ', sub: '', badge: '' },
        ];

  const shapeCss = {
    pill: 'border-radius:999px;',
    square: 'border-radius:3px;',
    outline: 'background:transparent; color:inherit; border:1.5px solid currentColor; box-shadow:none;',
    double: 'border-style:double; border-width:4px;',
    chamfer: 'border-radius:3px; clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);',
    leaf: 'border-radius:16px 3px 16px 3px;',
    parallelogram: 'border-radius:3px; clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%);',
    ribbon: 'clip-path:polygon(0 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,0 100%);',
    ticket: 'border-radius:4px; clip-path:polygon(0 0,100% 0,100% 35%,97% 50%,100% 65%,100% 100%,0 100%,0 65%,3% 50%,0 35%);',
    dashed: 'border:2px dashed currentColor;',
    'hard-shadow': 'border:2px solid currentColor; box-shadow:0 3px 0 currentColor;',
  };

  const cardStyleMap = {
    clean: 'background:#ffffff; color:#0f172a; border:1px solid rgba(0,0,0,0.08);',
    dark: 'background:rgba(15,23,42,0.9); color:#f8fafc; border:1px solid rgba(148,163,184,0.35);',
    pop: 'background:#ffffff; color:#0f172a; border:2px solid #0f172a; box-shadow:3px 3px 0 #0f172a;',
    neon: 'background:rgba(9,13,26,0.88); color:#e0f2fe; border:1px solid #38bdf8; box-shadow:0 0 8px rgba(56,189,248,0.5);',
    neumorphism: 'background:#e2e8f0; color:#1e293b; border:none; box-shadow:4px 4px 8px #cbd5e1, -4px -4px 8px #ffffff;',
    retro: 'background:#0a0f0d; color:#4ade80; border:1.5px solid #4ade80;',
    pastel: 'background:#fff1f2; color:#881337; border:1.5px solid #fda4af;',
    minimal: 'background:transparent; color:inherit; border-bottom:1.5px solid currentColor; border-radius:0;',
    'gradient-border': 'background:#ffffff; color:#0f172a; border:2px solid #8b5cf6;',
    glass: 'background:rgba(255,255,255,0.22); color:inherit; border:1px solid rgba(255,255,255,0.4);',
  };
  const baseCardCss =
    btnStyle === 'outline'
      ? 'background:transparent; color:inherit; border:1.5px solid currentColor;'
      : cardStyleMap[theme] || cardStyleMap.glass;
  const radius =
    btnStyle === 'pill'
      ? '999px'
      : btnStyle === 'square' || btnStyle === 'chamfer'
        ? '3px'
        : btnStyle === 'leaf'
          ? '16px 3px 16px 3px'
          : '12px';
  linksHost.innerHTML = sampleItems
    .map(
      (item, i) => `
      <div style="${baseCardCss} border-radius:${radius}; ${shapeCss[btnStyle] || ''} padding:${i === 0 && layoutMode === 'featured-first' ? '0.85rem' : '0.55rem 0.75rem'}; font-size:0.78rem; font-weight:700; text-align:center;">
        <div>${escapeHtml(item.title)} ${item.badge ? `<span style="background:#f59e0b;color:#fff;font-size:0.6rem;padding:1px 5px;border-radius:99px;">${escapeHtml(item.badge)}</span>` : ''}</div>
        ${item.sub ? `<div style="font-size:0.65rem;font-weight:400;opacity:0.8;">${escapeHtml(item.sub)}</div>` : ''}
      </div>`
    )
    .join('');
}

// QR・保存処理（拡張フィールド対応）
async function saveBioProfileSettings() {
  const payload = {
    bio_enabled: document.getElementById('set-bio-enabled').checked ? '1' : '0',
    bio_avatar_url: document.getElementById('set-bio-avatar-url').value.trim(),
    bio_avatar_shape: document.getElementById('set-bio-avatar-shape').value,
    bio_avatar_border: document.getElementById('set-bio-avatar-border').value,
    bio_name: document.getElementById('set-bio-name').value.trim(),
    bio_description: document.getElementById('set-bio-description').value.trim(),
    bio_bg_mode: document.getElementById('set-bio-bg-mode').value,
    bio_bg_color: document.getElementById('set-bio-bg-color').value,
    bio_bg_color2: document.getElementById('set-bio-bg-color2').value,
    bio_bg_image_url: document.getElementById('set-bio-bg-image-url').value.trim(),
    bio_bg_overlay: document.getElementById('set-bio-bg-overlay').value,
    bio_bg_blur: document.getElementById('set-bio-bg-blur').value,
    bio_text_color: document.getElementById('set-bio-text-color').value,
    bio_theme: document.getElementById('set-bio-theme').value,
    bio_button_style: document.getElementById('set-bio-button-style').value,
    bio_layout_mode: document.getElementById('set-bio-layout-mode').value,
    bio_font_style: document.getElementById('set-bio-font-style').value,
    bio_hover_effect: document.getElementById('set-bio-hover-effect').value,
    bio_qr_enabled: document.getElementById('set-bio-qr-enabled').checked ? '1' : '0',
    bio_qr_dot_style: document.getElementById('set-bio-qr-dot-style').value,
    bio_qr_corner_style: document.getElementById('set-bio-qr-corner-style').value,
    bio_qr_fg_color: document.getElementById('set-bio-qr-fg-color').value,
    bio_qr_bg_color: document.getElementById('set-bio-qr-bg-color').value,
    bio_qr_show_icon: document.getElementById('set-bio-qr-show-icon').checked ? '1' : '0',
  };

  const res = await memberFetch('/api/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    await loadPublicData();
    renderAdminLists();
    showToast(
      payload.bio_enabled === '1'
        ? 'リンクプロフィールを「公開ON」で保存しました'
        : 'リンクプロフィールを「非公開OFF」で保存しました',
      'success'
    );
  } else {
    showToast('設定の保存に失敗しました', 'error');
  }
}

// 個別リンクの編集・保存（subtitle / badge_text 対応）
function startEditBioLink(id) {
  const target = bioLinksCache.find((x) => Number(x.id) === Number(id));
  if (!target) return;

  document.getElementById('bio-link-edit-id').value = target.id;
  document.getElementById('bio-link-title').value = target.title || '';
  document.getElementById('bio-link-url').value = target.url || '';
  document.getElementById('bio-link-subtitle').value = target.subtitle || '';
  document.getElementById('bio-link-badge').value = target.badge_text || '';

  const mode = target.icon_mode === 'custom' ? 'custom' : 'auto';
  const radio = document.querySelector(`input[name="bio-link-icon-mode"][value="${mode}"]`);
  if (radio) radio.checked = true;
  document.getElementById('bio-link-icon-url').value = target.icon_url || '';
  document.getElementById('bio-link-is-visible').checked = Number(target.is_visible ?? 1) === 1;

  toggleBioLinkIconMode();

  document.getElementById('bio-link-form-heading').textContent = 'リンクを編集中';
  document.getElementById('bio-link-submit-label').textContent = '変更を保存する';
  document.getElementById('bio-link-cancel-btn').classList.remove('hidden');
  document.getElementById('bio-link-form-box').scrollIntoView({ behavior: 'smooth' });
}

function cancelEditBioLink() {
  document.getElementById('bio-link-edit-id').value = '';
  document.getElementById('bio-link-title').value = '';
  document.getElementById('bio-link-url').value = '';
  document.getElementById('bio-link-subtitle').value = '';
  document.getElementById('bio-link-badge').value = '';
  const autoRadio = document.querySelector('input[name="bio-link-icon-mode"][value="auto"]');
  if (autoRadio) autoRadio.checked = true;
  document.getElementById('bio-link-icon-url').value = '';
  document.getElementById('bio-link-is-visible').checked = true;

  toggleBioLinkIconMode();

  document.getElementById('bio-link-form-heading').textContent = '新規リンクの追加';
  document.getElementById('bio-link-submit-label').textContent = 'リンクを追加する';
  document.getElementById('bio-link-cancel-btn').classList.add('hidden');
}

async function saveBioLink() {
  const editId = document.getElementById('bio-link-edit-id').value.trim();
  const title = document.getElementById('bio-link-title').value.trim();
  let url = document.getElementById('bio-link-url').value.trim();
  const subtitle = document.getElementById('bio-link-subtitle').value.trim();
  const badge_text = document.getElementById('bio-link-badge').value.trim();
  const icon_mode = document.querySelector('input[name="bio-link-icon-mode"]:checked')?.value || 'auto';
  const icon_url = document.getElementById('bio-link-icon-url').value.trim();
  const is_visible = document.getElementById('bio-link-is-visible').checked ? 1 : 0;

  if (!title || !url) {
    showToast('リンクの名前とURLを入力してください', 'error');
    return;
  }
  if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
    url = 'https://' + url;
  }

  const endpoint = editId ? `/api/admin/bio-links/${editId}` : '/api/admin/bio-links';
  const method = editId ? 'PUT' : 'POST';

  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, url, subtitle, badge_text, icon_mode, icon_url, is_visible }),
  });

  if (res.ok) {
    cancelEditBioLink();
    await loadBioLinks();
    renderBioLivePhonePreview();
    showToast(editId ? 'リンクを更新しました' : 'リンクを追加しました', 'success');
  } else {
    showToast('リンクの保存に失敗しました', 'error');
  }
}

function getBioPageFullUrl() {
  return new URL(window.tenantPath('/links.html'), window.location.origin).toString();
}

async function copyBioPageUrl() {
  const url = getBioPageFullUrl();
  try {
    await navigator.clipboard.writeText(url);
    showToast('リンクプロフィールの公開URLをコピーしました', 'success');
  } catch (e) {
    showToast('URLのコピーに失敗しました', 'error');
  }
}

function updateBioQrPreview() {
  const enabled = document.getElementById('set-bio-qr-enabled')?.checked ?? true;
  const optionsArea = document.getElementById('bio-qr-options-area');
  if (optionsArea) {
    optionsArea.style.opacity = enabled ? '1' : '0.45';
  }

  const host = document.getElementById('bio-qr-preview-canvas');
  if (!host || typeof QRCodeStyling === 'undefined') return;

  const dotStyle = document.getElementById('set-bio-qr-dot-style')?.value || 'rounded';
  const cornerStyle = document.getElementById('set-bio-qr-corner-style')?.value || 'extra-rounded';
  const fgColor = document.getElementById('set-bio-qr-fg-color')?.value || '#0f172a';
  const bgColor = document.getElementById('set-bio-qr-bg-color')?.value || '#ffffff';
  const showIcon = document.getElementById('set-bio-qr-show-icon')?.checked || false;
  const avatarUrl = document.getElementById('set-bio-avatar-url')?.value.trim() || '';

  const qrOptions = {
    width: 170,
    height: 170,
    type: 'svg',
    data: getBioPageFullUrl(),
    margin: 6,
    dotsOptions: {
      color: fgColor,
      type: dotStyle,
    },
    cornersSquareOptions: {
      color: fgColor,
      type: cornerStyle,
    },
    cornersDotOptions: {
      color: fgColor,
      type: cornerStyle === 'dot' ? 'dot' : 'square',
    },
    backgroundOptions: {
      color: bgColor,
    },
    image: showIcon && avatarUrl ? avatarUrl : undefined,
    imageOptions: {
      crossOrigin: 'anonymous',
      margin: 4,
      imageSize: 0.35,
    },
  };

  if (!adminBioQrInstance) {
    host.innerHTML = '';
    adminBioQrInstance = new QRCodeStyling(qrOptions);
    adminBioQrInstance.append(host);
  } else {
    adminBioQrInstance.update(qrOptions);
  }
}

function downloadAdminBioQr() {
  if (!adminBioQrInstance) {
    updateBioQrPreview();
  }
  if (adminBioQrInstance) {
    adminBioQrInstance.download({ name: 'links-profile-qr', extension: 'png' });
  }
}

function toggleBioLinkIconMode() {
  const mode = document.querySelector('input[name="bio-link-icon-mode"]:checked')?.value || 'auto';
  const customField = document.getElementById('bio-link-custom-icon-field');
  if (customField) {
    customField.classList.toggle('hidden', mode !== 'custom');
  }
  updateBioLinkIconPreview();
}

function updateBioLinkIconPreview() {
  const preview = document.getElementById('bio-link-icon-preview');
  if (!preview) return;

  const mode = document.querySelector('input[name="bio-link-icon-mode"]:checked')?.value || 'auto';
  const customUrl = document.getElementById('bio-link-icon-url')?.value.trim() || '';
  const title = document.getElementById('bio-link-title')?.value || '';
  const url = document.getElementById('bio-link-url')?.value || '';

  if (mode === 'custom' && customUrl) {
    preview.innerHTML = `
      <img src="${escapeHtml(customUrl)}" alt="icon" style="width:18px;height:18px;object-fit:cover;border-radius:4px;margin-right:6px;" />
      <span>カスタム画像アイコン</span>
    `;
    return;
  }

  if (typeof detectSnsIcon === 'function' && typeof renderSiteIconHtml === 'function') {
    const meta = detectSnsIcon(title, url);
    preview.innerHTML = `
      <span class="icon mr-1 ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
        ${renderSiteIconHtml(meta, '', true)}
      </span>
      <span>${escapeHtml(meta.label)}</span>
    `;
  }
}

async function loadBioLinks() {
  const host = document.getElementById('admin-bio-links-list');
  if (!host) return;

  try {
    const res = await memberFetch('/api/admin/bio-links');
    if (!res.ok) {
      host.innerHTML = '<p class="has-text-danger">リンク一覧の取得に失敗しました。</p>';
      return;
    }
    const data = await res.json();
    bioLinksCache = data.links || data.bioLinks || [];
    renderAdminBioLinksList();
    renderBioLivePhonePreview();
  } catch (e) {
    host.innerHTML = '<p class="has-text-danger">通信エラーが発生しました。</p>';
  }
}

function renderAdminBioLinksList() {
  const host = document.getElementById('admin-bio-links-list');
  if (!host) return;

  if (bioLinksCache.length === 0) {
    host.innerHTML = '<p class="has-text-grey">登録済みのリンクはまだありません。</p>';
    return;
  }

  host.innerHTML = bioLinksCache
    .map((item, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === bioLinksCache.length - 1;
      const isVisible = Number(item.is_visible ?? 1) === 1;
      const meta =
        typeof detectSnsIcon === 'function'
          ? detectSnsIcon(item.title, item.url)
          : { color: '#0ea5e9', darkClass: '' };

      const iconHtml =
        item.icon_mode === 'custom' && item.icon_url
          ? `<img src="${escapeHtml(item.icon_url)}" alt="" class="site-favicon-img" />`
          : typeof renderSiteIconHtml === 'function'
          ? renderSiteIconHtml(meta, 'fa-lg', false)
          : '<i class="fa-solid fa-link"></i>';

      return `
        <div
          class="box level sns-admin-card mb-3"
          draggable="true"
          ondragstart="handleBioLinkDragStart(event, ${idx})"
          ondragover="handleBioLinkDragOver(event)"
          ondragleave="handleBioLinkDragLeave(event)"
          ondrop="handleBioLinkDrop(event, ${idx})"
          ondragend="handleBioLinkDragEnd(event)"
        >
          <div class="level-left">
            <div style="display: flex; align-items: center; gap: 0.65rem; min-width: 0;">
              <span class="sns-drag-handle" title="ドラッグして並び替え">
                <i class="fa-solid fa-grip-vertical"></i>
              </span>
              <span class="tag is-light is-rounded has-text-weight-semibold" style="flex-shrink: 0;">${idx + 1}</span>
              <span class="site-icon-wrapper ${meta.darkClass}" style="color: ${escapeHtml(meta.color)};">
                ${iconHtml}
              </span>
              <div style="min-width: 0;">
                <p class="has-text-weight-bold">
                  ${escapeHtml(item.title)}
                  ${item.badge_text ? `<span class="tag is-warning is-small ml-1">${escapeHtml(item.badge_text)}</span>` : ''}
                  ${
                    isVisible
                      ? '<span class="tag is-success is-light is-small ml-1">表示中</span>'
                      : '<span class="tag is-light is-small ml-1">非表示</span>'
                  }
                </p>
                ${item.subtitle ? `<p class="is-size-7 has-text-grey">${escapeHtml(item.subtitle)}</p>` : ''}
                <p class="is-size-7 has-text-grey">
                  <a href="${escapeHtml(ensureAbsoluteUrl(item.url))}" target="_blank" rel="noopener">${escapeHtml(item.url)}</a>
                </p>
              </div>
            </div>
          </div>
          <div class="level-right">
            <div class="buttons">
              <button
                type="button"
                class="button is-small is-light"
                title="上へ移動"
                ${isFirst ? 'disabled' : ''}
                onclick="moveBioLink(${idx}, -1)"
              >
                <span class="icon"><i class="fa-solid fa-arrow-up"></i></span>
              </button>
              <button
                type="button"
                class="button is-small is-light"
                title="下へ移動"
                ${isLast ? 'disabled' : ''}
                onclick="moveBioLink(${idx}, 1)"
              >
                <span class="icon"><i class="fa-solid fa-arrow-down"></i></span>
              </button>
              <button type="button" class="button is-small is-info is-light" onclick="startEditBioLink(${item.id})">
                <span class="icon"><i class="fa-solid fa-pen"></i></span>
                <span>編集</span>
              </button>
              <button type="button" class="button is-small is-danger" onclick="deleteBioLink(${item.id})">削除</button>
            </div>
          </div>
        </div>`;
    })
    .join('');
}

async function deleteBioLink(id) {
  const confirmed = await showConfirmModal('このリンクを削除しますか？この操作は取り消せません。');
  if (!confirmed) return;

  const res = await memberFetch(`/api/admin/bio-links/${id}`, { method: 'DELETE' });
  if (res.ok) {
    await loadBioLinks();
    showToast('リンクを削除しました', 'success');
  } else {
    showToast('削除に失敗しました', 'error');
  }
}

function handleBioLinkDragStart(event, index) {
  draggedBioLinkIndex = index;
  event.dataTransfer.effectAllowed = 'move';
  event.currentTarget.classList.add('is-dragging');
}

function handleBioLinkDragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  event.currentTarget.classList.add('is-drag-over');
}

function handleBioLinkDragLeave(event) {
  event.currentTarget.classList.remove('is-drag-over');
}

function handleBioLinkDragEnd(event) {
  event.currentTarget.classList.remove('is-dragging');
  document.querySelectorAll('#admin-bio-links-list .sns-admin-card').forEach((el) => {
    el.classList.remove('is-drag-over', 'is-dragging');
  });
  draggedBioLinkIndex = null;
}

async function handleBioLinkDrop(event, targetIndex) {
  event.preventDefault();
  event.currentTarget.classList.remove('is-drag-over');
  if (draggedBioLinkIndex === null || draggedBioLinkIndex === targetIndex) return;

  const list = [...bioLinksCache];
  const [moved] = list.splice(draggedBioLinkIndex, 1);
  list.splice(targetIndex, 0, moved);
  bioLinksCache = list;
  renderAdminBioLinksList();
  renderBioLivePhonePreview();
  await persistBioLinksOrder();
}

async function moveBioLink(index, direction) {
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= bioLinksCache.length) return;

  const list = [...bioLinksCache];
  const temp = list[index];
  list[index] = list[newIndex];
  list[newIndex] = temp;
  bioLinksCache = list;
  renderAdminBioLinksList();
  renderBioLivePhonePreview();
  await persistBioLinksOrder();
}

async function persistBioLinksOrder() {
  const ids = bioLinksCache.map((item) => item.id);
  const res = await memberFetch('/api/admin/bio-links/reorder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  if (res.ok) {
    showToast('リンクの表示順を保存しました', 'success', 2000);
  } else {
    showToast('並び順の保存に失敗しました', 'error');
    await loadBioLinks();
  }
}

// =============================================================
// サイト全体設定（メインカラー・サイト名・ロゴ・表示項目）管理
// =============================================================
const SITE_LOGO_ICON_CANDIDATES = [
  { icon: 'fa-solid fa-laptop-code', label: 'PC・コード' },
  { icon: 'fa-solid fa-code', label: 'プログラム' },
  { icon: 'fa-solid fa-terminal', label: 'ターミナル' },
  { icon: 'fa-solid fa-microchip', label: '電子・マイコン' },
  { icon: 'fa-solid fa-robot', label: 'ロボット・AI' },
  { icon: 'fa-solid fa-gamepad', label: 'ゲーム制作' },
  { icon: 'fa-solid fa-cube', label: '3DCG' },
  { icon: 'fa-solid fa-globe', label: 'Web・ネット' },
  { icon: 'fa-solid fa-rocket', label: 'ロケット' },
  { icon: 'fa-solid fa-palette', label: 'デザイン' },
  { icon: 'fa-solid fa-film', label: '映像制作' },
  { icon: 'fa-solid fa-music', label: 'DTM・音楽' },
  { icon: 'fa-solid fa-flask', label: '科学・研究' },
  { icon: 'fa-solid fa-bolt', label: 'エレクトロ' },
  { icon: 'fa-solid fa-shield-halved', label: 'セキュリティ' },
  { icon: 'fa-solid fa-star', label: 'スター' },
];

function renderSiteLogoIconGrid(selectedIcon) {
  const grid = document.getElementById('site-logo-icon-grid');
  if (!grid) return;
  const current = selectedIcon || 'fa-solid fa-laptop-code';
  grid.innerHTML = SITE_LOGO_ICON_CANDIDATES.map((item) => {
    const active = item.icon === current;
    return `
      <button
        type="button"
        class="button ${active ? 'is-info' : 'is-light'}"
        onclick="selectSiteLogoIcon('${item.icon}')"
        title="${escapeHtml(item.label)}"
      >
        <span class="icon"><i class="${escapeHtml(item.icon)}"></i></span>
        <span>${escapeHtml(item.label)}</span>
      </button>
    `;
  }).join('');
}

function selectSiteLogoIcon(iconClass) {
  const hiddenInput = document.getElementById('set-site-logo-icon');
  if (hiddenInput) hiddenInput.value = iconClass;
  renderSiteLogoIconGrid(iconClass);
  updateSiteBrandingPreview();
}

function toggleSiteLogoMode() {
  const mode = document.querySelector('input[name="site-logo-mode"]:checked')?.value || 'icon';
  document.getElementById('site-logo-icon-picker')?.classList.toggle('hidden', mode !== 'icon');
  document.getElementById('site-logo-image-picker')?.classList.toggle('hidden', mode !== 'image');
  updateSiteBrandingPreview();
}

function handleSiteLogoImageUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = 128;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      document.getElementById('set-site-logo-image').value = canvas.toDataURL('image/png');
      updateSiteBrandingPreview();
      showToast('ロゴ画像を読み込みました（「保存する」で反映されます）', 'info');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function pickSitePresetColor(hex) {
  document.getElementById('set-site-main-color').value = hex;
  document.getElementById('set-site-main-color-text').value = hex;
  updateSiteBrandingPreview();
}

function syncSiteMainColorText(val) {
  if (/^#[0-9A-Fa-f]{6}$/.test(val.trim())) {
    document.getElementById('set-site-main-color').value = val.trim();
    updateSiteBrandingPreview();
  }
}

function updateSiteBrandingPreview() {
  const name = document.getElementById('set-site-name')?.value.trim() || '情報技術部';
  const sub = document.getElementById('set-site-subtitle')?.value.trim() || 'スケジュール・共有ドライブ・作品一覧';
  const mode = document.querySelector('input[name="site-logo-mode"]:checked')?.value || 'icon';
  const icon = document.getElementById('set-site-logo-icon')?.value || 'fa-solid fa-laptop-code';
  const imgUrl = document.getElementById('set-site-logo-image')?.value.trim() || '';
  const color = document.getElementById('set-site-main-color')?.value || '#0ea5e9';

  const colorText = document.getElementById('set-site-main-color-text');
  if (colorText) colorText.value = color;

  const prevName = document.getElementById('preview-site-name');
  const prevBannerTitle = document.getElementById('preview-site-banner-title');
  const prevBannerSub = document.getElementById('preview-site-banner-sub');
  const prevLogo = document.getElementById('preview-site-logo');
  const prevBanner = document.getElementById('preview-site-banner');
  const fontSettings = {
    site_font_family: document.getElementById('set-site-font-family')?.value || '',
    site_font_url: document.getElementById('set-site-font-url')?.value.trim() || '',
    site_font_url_type: document.getElementById('set-site-font-url-type')?.value || 'google',
    site_font_file_family: document.getElementById('set-site-font-file-family')?.value.trim() || '',
  };
  const fontCss = getSiteFontCss(fontSettings);

  if (prevName) prevName.textContent = name;
  if (prevBannerTitle) prevBannerTitle.textContent = name;
  if (prevBannerSub) prevBannerSub.textContent = sub;
  if (prevBanner) prevBanner.style.background = color;
  [prevName, prevBannerTitle, prevBannerSub].forEach((element) => {
    if (!element) return;
    if (fontCss) element.style.fontFamily = fontCss;
    else element.style.removeProperty('font-family');
  });

  if (prevLogo) {
    prevLogo.style.color = color;
    if (mode === 'image' && imgUrl) {
      prevLogo.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="logo" style="width: 28px; height: 28px; object-fit: cover; border-radius: 6px;" />`;
    } else {
      prevLogo.innerHTML = `<i class="${escapeHtml(icon)}"></i>`;
    }
  }
  updateHeroPreview();
}

function renderSiteGeneralSettingsToForm(s) {
const elDirectPortal = document.getElementById('set-direct-portal-mode');
  if (elDirectPortal) {
    elDirectPortal.checked = s.direct_portal_mode === '1' || s.direct_portal_mode === 'true';
  }

  const elName = document.getElementById('set-site-name');
  if (!elName) return;

  elName.value = s.site_name || '情報技術部';
  document.getElementById('set-site-subtitle').value = s.site_subtitle || 'スケジュール・共有ドライブ・作品一覧';

  const logoMode = s.site_logo_mode === 'image' ? 'image' : 'icon';
  const modeRadio = document.querySelector(`input[name="site-logo-mode"][value="${logoMode}"]`);
  if (modeRadio) modeRadio.checked = true;

  const logoIcon = s.site_logo_icon || 'fa-solid fa-laptop-code';
  document.getElementById('set-site-logo-icon').value = logoIcon;
  document.getElementById('set-site-logo-image').value = s.site_logo_image || '';
  renderSiteLogoIconGrid(logoIcon);
  toggleSiteLogoMode();

  const mainColor = s.site_main_color || '#0ea5e9';
  document.getElementById('set-site-main-color').value = mainColor;
  document.getElementById('set-site-main-color-text').value = mainColor;
  const themeMode = document.getElementById('set-site-theme-mode');
  const fontStyle = document.getElementById('set-site-font-style');
  const fontFamily = document.getElementById('set-site-font-family');
  const cardStyle = document.getElementById('set-site-card-style');
  const density = document.getElementById('set-site-density');
  const navStyle = document.getElementById('set-site-nav-style');
  if (themeMode) themeMode.value = s.site_theme_mode || 'system';
  if (fontStyle) fontStyle.value = s.site_font_style || 'sans';
  if (fontFamily) fontFamily.value = s.site_font_family || '';
  document.getElementById('set-site-font-url-type').value = s.site_font_url_type || 'google';
  document.getElementById('set-site-font-url').value = s.site_font_url || '';
  document.getElementById('set-site-font-file-family').value = s.site_font_file_family || '';
  if (cardStyle) cardStyle.value = s.site_card_style || 'rounded';
  if (density) density.value = s.site_density || 'comfortable';
  if (navStyle) navStyle.value = s.site_nav_style || 'glass';

  if (typeof SITE_FEATURES !== 'undefined') {
    ['portal', 'index'].forEach((area) => {
      const host = document.getElementById(`site-feature-options-${area}`);
      if (!host) return;
      host.innerHTML = SITE_FEATURES
        .filter((feature) => feature.area === area)
        .map((feature, index) => `
          <label class="checkbox is-block ${index === 0 ? '' : 'mt-2'}">
            <input id="set-${feature.id}" type="checkbox" ${isFeatureEnabled(s, feature) ? 'checked' : ''} />
            <span class="ml-1 has-text-weight-semibold">${escapeHtml(feature.label)}</span>
          </label>
        `)
        .join('');
    });
  }

  updateSiteBrandingPreview();
  if (typeof applySiteBrandingAndTheme === 'function') {
    applySiteBrandingAndTheme(s);
  }
}

async function saveSiteGeneralSettings() {
  const payload = {
    direct_portal_mode: document.getElementById('set-direct-portal-mode').checked ? '1' : '0',
    site_name: document.getElementById('set-site-name').value.trim() || '情報技術部',
    site_subtitle: document.getElementById('set-site-subtitle').value.trim() || 'スケジュール・共有ドライブ・作品一覧',
    site_logo_mode: document.querySelector('input[name="site-logo-mode"]:checked')?.value || 'icon',
    site_logo_icon: document.getElementById('set-site-logo-icon').value.trim() || 'fa-solid fa-laptop-code',
    site_logo_image: document.getElementById('set-site-logo-image').value.trim(),
    site_main_color: document.getElementById('set-site-main-color').value || '#0ea5e9',
    site_theme_mode: document.getElementById('set-site-theme-mode')?.value || 'system',
    site_font_style: document.getElementById('set-site-font-style')?.value || 'sans',
    site_font_family: document.getElementById('set-site-font-family')?.value || '',
    site_font_url: document.getElementById('set-site-font-url')?.value.trim() || '',
    site_font_url_type: document.getElementById('set-site-font-url-type')?.value || 'google',
    site_font_file_family: document.getElementById('set-site-font-file-family')?.value.trim() || '',
    site_card_style: document.getElementById('set-site-card-style')?.value || 'rounded',
    site_density: document.getElementById('set-site-density')?.value || 'comfortable',
    site_nav_style: document.getElementById('set-site-nav-style')?.value || 'glass',
    hero_bg_mode: getCustomDropdownValue('dd-hero-bg-mode') || 'default',
    hero_bg_color: document.getElementById('set-hero-bg-color')?.value || '#0ea5e9',
    hero_bg_color2: document.getElementById('set-hero-bg-color2')?.value || '#2563eb',
    hero_bg_angle: document.getElementById('set-hero-bg-angle')?.value || '135',
    hero_bg_image: document.getElementById('set-hero-bg-image')?.value.trim() || '',
  };
  if (typeof SITE_FEATURES !== 'undefined') {
    SITE_FEATURES.forEach((feature) => {
      const input = document.getElementById(`set-${feature.id}`);
      payload[feature.id] = input?.checked ? '1' : '0';
    });
  }

  const fontUrl = payload.site_font_url;
  if (fontUrl) {
    let parsedFontUrl;
    try {
      parsedFontUrl = new URL(fontUrl);
    } catch (_) {
      showToast('フォントURLの形式が正しくありません。', 'error');
      return;
    }
    if (parsedFontUrl.protocol !== 'https:' ||
        (payload.site_font_url_type === 'google' &&
          (parsedFontUrl.hostname !== 'fonts.googleapis.com' || !parsedFontUrl.pathname.startsWith('/css'))) ||
        (payload.site_font_url_type === 'file' &&
          (!/\.(woff2?|ttf|otf)$/i.test(parsedFontUrl.pathname) || !payload.site_font_file_family))) {
      showToast('フォントURLと種類・フォント名を確認してください。', 'error');
      return;
    }
  }

  const res = await memberFetch('/api/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (res.ok) {
    const cacheKey =
      typeof SITE_BRANDING_CACHE_KEY !== 'undefined'
        ? SITE_BRANDING_CACHE_KEY
        : 'it_club_site_branding_cache';
    const mergedSettings = Object.assign({}, appData.settings || {}, payload);
    appData.settings = mergedSettings;
    localStorage.setItem(cacheKey, JSON.stringify(mergedSettings));
    if (typeof applySiteBrandingAndTheme === 'function') {
      applySiteBrandingAndTheme(mergedSettings);
    }
    await loadPublicData();
    if (appData.settings) {
      localStorage.setItem(cacheKey, JSON.stringify(appData.settings));
      if (typeof applySiteBrandingAndTheme === 'function') {
        applySiteBrandingAndTheme(appData.settings);
      }
    }
    if (typeof renderSiteGeneralSettingsToForm === 'function') {
      renderSiteGeneralSettingsToForm(appData.settings || mergedSettings);
    }
    renderAdminLists();
    showToast('サイト全体設定を保存しました', 'success');
  } else {
    const result = await res.json().catch(() => ({}));
    showToast(result.message || '設定の保存に失敗しました', 'error');
  }
}

// ================= 複数カレンダー管理 =================
let adminCalendarsCache = [];
let adminCalendarWorkbook = null;
let adminCalendarWorkbookPromise = Promise.resolve();

function toggleCalSourceInputs() {
  const type = document.getElementById('cal-source-type')?.value || 'sheet';
  const isSheet = type === 'sheet';
  const isUpload = type === 'upload';
  document.getElementById('cal-sheet-fields')?.classList.toggle('hidden', type === 'ical');
  document.getElementById('cal-upload-fields')?.classList.toggle('hidden', !isUpload);
  document.getElementById('cal-sheet-page')?.classList.toggle('hidden', isUpload);
  document.getElementById('cal-upload-sheet-wrap')?.classList.toggle('hidden', !isUpload);
  const label = document.getElementById('cal-url-label');
  const input = document.getElementById('cal-url');
  input?.closest('.field')?.classList.toggle('hidden', isUpload);
  if (label && input) {
    if (type === 'ical') {
      label.textContent = 'iCal（.ics / webcal）公開URL（必須）';
      input.placeholder = 'https://calendar.google.com/calendar/ical/.../basic.ics';
    } else if (isSheet) {
      label.textContent = 'スプレッドシート URL（必須）';
      input.placeholder = 'https://docs.google.com/spreadsheets/d/...';
    }
  }
}

async function loadCalendarWorkbookFile() {
  const file = document.getElementById('cal-workbook-file')?.files?.[0];
  if (!file) return;
  adminCalendarWorkbookPromise = (async () => {
    if (!window.XLSX) throw new Error('Excel読み込みライブラリを利用できません。');
    if (file.size > 8 * 1024 * 1024) throw new Error('Excelファイルは8MB以下にしてください。');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    if (workbook.SheetNames.length > 20) throw new Error('Excelのシート数は20以下にしてください。');
    const sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      if (sheet['!ref']) {
        const range = XLSX.utils.decode_range(sheet['!ref']);
        if (range.e.r >= 2000 || range.e.c >= 100) {
          throw new Error('各シートは2,000行・100列以内にしてください。');
        }
      }
      return {
        name,
        rows: XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          raw: false,
          defval: '',
          blankrows: true,
        }).map((row) => row.map((cell) => String(cell ?? ''))),
      };
    });
    const parsedWorkbook = { sheets };
    if (new Blob([JSON.stringify(parsedWorkbook)]).size > 500 * 1024) {
      throw new Error('Excel内のデータ量が多すぎます。500KB相当以下にしてください。');
    }
    adminCalendarWorkbook = parsedWorkbook;
    const select = document.getElementById('cal-upload-sheet');
    select.innerHTML = sheets.map((sheet) => `<option value="${escapeHtml(sheet.name)}">${escapeHtml(sheet.name)}</option>`).join('');
    document.getElementById('cal-sheet-page').value = sheets.length ? '1' : '';
  })();
  try {
    await adminCalendarWorkbookPromise;
    showToast('Excelファイルを読み込みました', 'success');
  } catch (error) {
    adminCalendarWorkbook = null;
    adminCalendarWorkbookPromise = Promise.resolve();
    showToast(error.message || 'Excelファイルを読み込めませんでした', 'error');
  }
}

async function loadCalendarPermissions() {
  const res = await memberFetch('/api/admin/calendar-permissions');
  if (!res.ok) {
    showToast('カレンダー権限の読み込みに失敗しました', 'error');
    return;
  }
  const data = await res.json();
  document.getElementById('calendar-member-event-edit').checked = Boolean(data.member_schedule_edit);
  document.getElementById('calendar-member-workbook-edit').checked = Boolean(data.member_workbook_edit);
}

async function saveCalendarPermissions() {
  const res = await memberFetch('/api/admin/calendar-permissions', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      member_schedule_edit: document.getElementById('calendar-member-event-edit').checked,
      member_workbook_edit: document.getElementById('calendar-member-workbook-edit').checked,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    showToast(data.message || '権限設定を保存できませんでした', 'error');
    return;
  }
  showToast('カレンダー権限を保存しました', 'success');
}

function addCalExtraColumnRow(label = '', range = '') {
  const host = document.getElementById('cal-extra-columns-host');
  if (!host) return;
  const row = document.createElement('div');
  row.className = 'columns is-mobile is-vcentered mb-2 cal-extra-row';
  row.innerHTML = `
    <div class="column is-5">
      <input class="input is-small cal-extra-label" type="text" placeholder="項目名（例：活動内容 / 場所）" value="${escapeHtml(label)}" />
    </div>
    <div class="column is-5">
      <input class="input is-small cal-extra-range" type="text" placeholder="セル範囲（例：C2:C100）" value="${escapeHtml(range)}" />
    </div>
    <div class="column is-2 has-text-right">
      <button type="button" class="button is-small is-danger is-light" onclick="this.closest('.cal-extra-row').remove()">
        <i class="fa-solid fa-trash"></i>
      </button>
    </div>
  `;
  host.appendChild(row);
}

async function loadAdminCalendars() {
  const host = document.getElementById('admin-calendars-list');
  if (!host) return;
  const res = await memberFetch('/api/admin/calendars');
  if (!res.ok) return;
  const data = await res.json();
  adminCalendarsCache = data.calendars || [];

  if (adminCalendarsCache.length === 0) {
    host.innerHTML = '<p class="is-size-7 has-text-grey">複数カレンダーはまだ登録されていません。</p>';
    return;
  }

  host.innerHTML = adminCalendarsCache
    .map(
      (c) => `
      <div class="box level mb-2" style="border-left: 5px solid ${escapeHtml(c.color || '#0ea5e9')};">
        <div class="level-left">
          <div>
            <p class="has-text-weight-bold">
              <span class="tag is-light mr-1">${c.source_type === 'ical' ? 'iCal' : c.source_type === 'upload' ? 'Excel' : 'シート'}</span>
              ${Number(c.is_active) === 1 ? '<span class="tag is-success is-light mr-1">有効</span>' : '<span class="tag is-light mr-1">無効</span>'}
              ${escapeHtml(c.name)}
            </p>
            ${c.source_type === 'upload' ? '' : `<p class="is-size-7 has-text-grey">${escapeHtml(c.url)}</p>`}
          </div>
        </div>
        <div class="level-right buttons">
          <button type="button" class="button is-small is-info is-light" onclick="startEditCalendar(${c.id})">編集</button>
          <button type="button" class="button is-small is-danger" onclick="deleteAdminCalendar(${c.id})">削除</button>
        </div>
      </div>`
    )
    .join('');
}

async function startEditCalendar(id) {
  const c = adminCalendarsCache.find((item) => item.id === id);
  if (!c) return;
  adminCalendarWorkbook = null;
  document.getElementById('cal-edit-id').value = c.id;
  document.getElementById('cal-name').value = c.name;
  document.getElementById('cal-source-type').value = c.source_type || 'sheet';
  document.getElementById('cal-color').value = c.color || '#0ea5e9';
  document.getElementById('cal-url').value = c.url;
  document.getElementById('cal-sheet-page').value = c.sheet_page || '';
  document.getElementById('cal-date-range').value = c.date_range || 'A2:A100';
  document.getElementById('cal-time-range').value = c.time_range || 'B2:B100';
  document.getElementById('cal-filter-mode').value = c.filter_mode || 'exclude';
  document.getElementById('cal-filter-keywords').value = c.filter_keywords || '';
  document.getElementById('cal-is-active').checked = Number(c.is_active) === 1;

  const host = document.getElementById('cal-extra-columns-host');
  host.innerHTML = '';
  try {
    const extras = JSON.parse(c.extra_columns || '[]');
    extras.forEach((ex) => addCalExtraColumnRow(ex.label, ex.range));
  } catch (_) {}

  toggleCalSourceInputs();
  if (c.source_type === 'upload') {
    const workbookResponse = await memberFetch('/api/schedule/workbooks');
    if (!workbookResponse.ok) {
      showToast('Excelデータの読み込みに失敗しました', 'error');
      resetCalendarEditor();
      return;
    }
    const workbookData = await workbookResponse.json();
    const saved = workbookData.workbooks?.find((item) => Number(item.id) === Number(c.id));
    try {
      adminCalendarWorkbook = saved?.workbook ? JSON.parse(saved.workbook) : null;
    } catch (_) {
      adminCalendarWorkbook = null;
    }
    if (!adminCalendarWorkbook?.sheets?.length) {
      showToast('Excelデータが見つからないため編集できません', 'error');
      resetCalendarEditor();
      return;
    }
    document.getElementById('cal-upload-sheet').innerHTML = adminCalendarWorkbook.sheets
      .map((sheet) => `<option value="${escapeHtml(sheet.name)}">${escapeHtml(sheet.name)}</option>`).join('');
    document.getElementById('cal-upload-sheet').value = c.sheet_page || adminCalendarWorkbook.sheets[0].name;
  }
  document.getElementById('cal-submit-label').textContent = 'カレンダーを更新する';
  document.getElementById('btn-cancel-cal-edit').classList.remove('hidden');
}

function resetCalendarEditor() {
  adminCalendarWorkbook = null;
  adminCalendarWorkbookPromise = Promise.resolve();
  document.getElementById('cal-workbook-file').value = '';
  document.getElementById('cal-edit-id').value = '';
  document.getElementById('cal-name').value = '';
  document.getElementById('cal-source-type').value = 'sheet';
  document.getElementById('cal-color').value = '#0ea5e9';
  document.getElementById('cal-url').value = '';
  document.getElementById('cal-sheet-page').value = '';
  document.getElementById('cal-date-range').value = 'A2:A100';
  document.getElementById('cal-time-range').value = 'B2:B100';
  document.getElementById('cal-filter-mode').value = 'exclude';
  document.getElementById('cal-filter-keywords').value = '';
  document.getElementById('cal-is-active').checked = true;
  document.getElementById('cal-extra-columns-host').innerHTML = '';
  toggleCalSourceInputs();
  document.getElementById('cal-submit-label').textContent = 'カレンダーを追加する';
  document.getElementById('btn-cancel-cal-edit').classList.add('hidden');
}

async function saveAdminCalendar() {
  await adminCalendarWorkbookPromise;
  const editId = document.getElementById('cal-edit-id').value;
  const sourceType = document.getElementById('cal-source-type').value;
  const extra_columns = Array.from(document.querySelectorAll('.cal-extra-row'))
    .map((row) => ({
      label: row.querySelector('.cal-extra-label').value.trim(),
      range: row.querySelector('.cal-extra-range').value.trim(),
    }))
    .filter((x) => x.label && x.range);

  const payload = {
    name: document.getElementById('cal-name').value.trim(),
    source_type: sourceType,
    color: document.getElementById('cal-color').value,
    url: sourceType === 'upload' ? 'uploaded' : document.getElementById('cal-url').value.trim(),
    sheet_page: sourceType === 'upload'
      ? document.getElementById('cal-upload-sheet').value
      : document.getElementById('cal-sheet-page').value.trim(),
    date_range: document.getElementById('cal-date-range').value.trim() || 'A2:A100',
    time_range: document.getElementById('cal-time-range').value.trim() || 'B2:B100',
    extra_columns,
    filter_mode: document.getElementById('cal-filter-mode').value,
    filter_keywords: document.getElementById('cal-filter-keywords').value.trim(),
    is_active: document.getElementById('cal-is-active').checked ? 1 : 0,
  };
  if (adminCalendarWorkbook) payload.workbook_data = adminCalendarWorkbook;

  const existingCalendar = adminCalendarsCache.find((item) => Number(item.id) === Number(editId));
  if (!payload.name || (sourceType !== 'upload' && !payload.url) ||
      (sourceType === 'upload' && !adminCalendarWorkbook && existingCalendar?.source_type !== 'upload')) {
    showToast(sourceType === 'upload' ? 'カレンダー名とExcelファイルを入力してください' : 'カレンダー名とURLを入力してください', 'error');
    return;
  }

  const endpoint = editId ? `/api/admin/calendars/${editId}` : '/api/admin/calendars';
  const method = editId ? 'PUT' : 'POST';
  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (res.ok) {
    resetCalendarEditor();
    await loadAdminCalendars();
    showToast(editId ? 'カレンダーを更新しました' : 'カレンダーを追加しました', 'success');
  } else {
    showToast('カレンダーの保存に失敗しました', 'error');
  }
}

async function deleteAdminCalendar(id) {
  const ok = await showConfirmModal('このカレンダー設定を削除しますか？');
  if (!ok) return;
  const res = await memberFetch(`/api/admin/calendars/${id}`, { method: 'DELETE' });
  if (res.ok) {
    await loadAdminCalendars();
    showToast('削除しました', 'success');
  }
}

// ================= アンケート・フォーム管理 =================
let adminFormsCache = [];

function extractUrlFromInput(raw) {
  const trimmed = (raw || '').trim();
  const srcMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  return srcMatch ? srcMatch[1] : trimmed;
}

async function loadAdminForms() {
  const host = document.getElementById('admin-forms-list');
  if (!host) return;
  const res = await memberFetch('/api/admin/forms');
  if (!res.ok) return;
  const data = await res.json();
  adminFormsCache = data.forms || [];

  if (adminFormsCache.length === 0) {
    host.innerHTML = '<p class="has-text-grey">登録済みのアンケートはまだありません。</p>';
    return;
  }

  host.innerHTML = adminFormsCache
    .map(
      (f) => `
      <div class="box level mb-3">
        <div class="level-left">
          <div>
            <p class="has-text-weight-bold">
              ${Number(f.is_active) === 1 ? '<span class="tag is-success is-light mr-1">公開中</span>' : '<span class="tag is-light mr-1">非公開</span>'}
              ${escapeHtml(f.title)}
            </p>
            <p class="is-size-7 has-text-grey">
              ${f.deadline ? `期限: ${escapeHtml(f.deadline)} / ` : ''}${escapeHtml(f.form_url)}
            </p>
          </div>
        </div>
        <div class="level-right buttons">
          <button type="button" class="button is-small is-info is-light" onclick="startEditForm(${f.id})">編集</button>
          <button type="button" class="button is-small is-danger" onclick="deleteAdminForm(${f.id})">削除</button>
        </div>
      </div>`
    )
    .join('');
}

function startEditForm(id) {
  const f = adminFormsCache.find((item) => item.id === id);
  if (!f) return;
  document.getElementById('form-edit-id').value = f.id;
  document.getElementById('form-title').value = f.title;
  document.getElementById('form-deadline').value = f.deadline || '';
  document.getElementById('form-url').value = f.form_url;
  document.getElementById('form-description').value = f.description || '';
  document.getElementById('form-height').value = f.embed_height || 680;
  document.getElementById('form-active').checked = Number(f.is_active) === 1;
  const btnOnlyEl = document.getElementById('form-button-only');
  if (btnOnlyEl) btnOnlyEl.checked = (f.display_mode || 'embed') === 'button';
  document.getElementById('form-submit-label').textContent = 'アンケートを更新する';
  document.getElementById('btn-cancel-form-edit').classList.remove('hidden');
}

function resetFormEditor() {
  document.getElementById('form-edit-id').value = '';
  document.getElementById('form-title').value = '';
  document.getElementById('form-deadline').value = '';
  document.getElementById('form-url').value = '';
  document.getElementById('form-description').value = '';
  document.getElementById('form-height').value = 680;
  document.getElementById('form-active').checked = true;
  const btnOnlyEl = document.getElementById('form-button-only');
  if (btnOnlyEl) btnOnlyEl.checked = false;
  document.getElementById('form-submit-label').textContent = 'アンケートを追加する';
  document.getElementById('btn-cancel-form-edit').classList.add('hidden');
}

async function saveAdminForm() {
  const editId = document.getElementById('form-edit-id').value;
  const payload = {
    title: document.getElementById('form-title').value.trim(),
    deadline: document.getElementById('form-deadline').value.trim(),
    form_url: extractUrlFromInput(document.getElementById('form-url').value),
    description: document.getElementById('form-description').value.trim(),
    embed_height: parseInt(document.getElementById('form-height').value, 10) || 680,
    display_mode: document.getElementById('form-button-only')?.checked ? 'button' : 'embed',
    is_active: document.getElementById('form-active').checked ? 1 : 0,
  };

  if (!payload.title || !payload.form_url) {
    showToast('タイトルとGoogle Form URLを入力してください', 'error');
    return;
  }

  const endpoint = editId ? `/api/admin/forms/${editId}` : '/api/admin/forms';
  const method = editId ? 'PUT' : 'POST';
  const res = await memberFetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (res.ok) {
    resetFormEditor();
    await loadAdminForms();
    showToast(editId ? 'アンケートを更新しました' : 'アンケートを追加しました', 'success');
  } else {
    showToast('アンケートの保存に失敗しました', 'error');
  }
}

async function deleteAdminForm(id) {
  const ok = await showConfirmModal('このアンケートを削除しますか？');
  if (!ok) return;
  const res = await memberFetch(`/api/admin/forms/${id}`, { method: 'DELETE' });
  if (res.ok) {
    await loadAdminForms();
    showToast('削除しました', 'success');
  }
}

// 保存時のペイロード作成部分
const displayMode = document.getElementById('form-button-only')?.checked ? 'button' : 'embed';

// フォーム編集ボタンを押したときの処理
function editAdminForm(id) {
  const formObj = (window.adminFormsCache || []).find((x) => Number(x.id) === Number(id));
  if (!formObj) return;

  document.getElementById('form-edit-id').value = formObj.id;
  document.getElementById('form-title').value = formObj.title || '';
  if (document.getElementById('form-deadline')) {
    document.getElementById('form-deadline').value = formObj.deadline || '';
  }
  document.getElementById('form-url').value = formObj.url || formObj.form_url || '';
  if (document.getElementById('form-description')) {
    document.getElementById('form-description').value = formObj.description || '';
  }
  if (document.getElementById('form-height')) {
    document.getElementById('form-height').value = formObj.height || formObj.embed_height || 680;
  }
  if (document.getElementById('form-active')) {
    document.getElementById('form-active').checked = Number(formObj.is_active ?? 1) !== 0;
  }
  if (document.getElementById('form-button-only')) {
    document.getElementById('form-button-only').checked = (formObj.display_mode || 'embed') === 'button';
  }

  document.getElementById('btn-cancel-form-edit')?.classList.remove('hidden');
  const labelEl = document.getElementById('form-submit-label');
  if (labelEl) labelEl.textContent = 'アンケートを更新する';
}

// =============================================================
// Admin ブログ管理機能（全体設定・承認・公開範囲・検索インデックス制御）
// =============================================================

let adminBlogPostsCache = [];

function getAdminAuthHeaders(extra = {}) {
  const token = (
    adminToken || sessionStorage.getItem(window.tenantStorageKey('it_club_token')) || ''
  ).trim();
  const sToken = (
    siteToken ||
    localStorage.getItem(window.tenantStorageKey('it_club_site_token')) ||
    sessionStorage.getItem(window.tenantStorageKey('it_club_site_token')) ||
    token
  ).trim();

  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(sToken ? { 'X-Site-Token': sToken } : {}),
    ...extra,
  };
}

// 全体設定（有効/無効・部員投稿許可）の保存
async function saveAdminBlogGlobalSettings() {
  const btn = document.getElementById('btn-save-blog-settings');
  if (btn) btn.classList.add('is-loading');

  try {
    const blogEnabled = document.getElementById('admin-setting-blog-enabled')?.checked ? '1' : '0';
    const allowMemberPost = document.getElementById('admin-setting-blog-member-post')?.checked ? '1' : '0';

    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        blog_enabled: blogEnabled,
        blog_allow_member_post: allowMemberPost,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok && data.success) {
      showToast(
        blogEnabled === '1'
          ? 'ブログ設定を保存しました（ブログ機能：有効）'
          : 'ブログ設定を保存しました（ブログ機能：無効・非表示）',
        'success'
      );
    } else {
      showToast(data.message || '設定の保存に失敗しました', 'error');
    }
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  } finally {
    if (btn) btn.classList.remove('is-loading');
  }
}

// ブログ設定と全記事一覧の取得
async function loadAdminBlogData() {
  const container = document.getElementById('admin-blog-list-container');
  try {
    const [brandingRes, postsRes] = await Promise.all([
      fetch('/api/site-branding'),
      fetch('/api/admin/blog', { headers: getAdminAuthHeaders() }),
    ]);

    if (brandingRes.ok) {
      const { branding } = await brandingRes.json();
      if (branding) {
        const enabledEl = document.getElementById('admin-setting-blog-enabled');
        const allowPostEl = document.getElementById('admin-setting-blog-member-post');
        if (enabledEl) {
          enabledEl.checked = branding.blog_enabled === '1' || branding.blog_enabled === 'true';
        }
        if (allowPostEl) {
          allowPostEl.checked = branding.blog_allow_member_post !== '0';
        }
      }
    }

    if (!postsRes.ok) {
      if (container) {
        container.innerHTML = '<p class="has-text-danger">ブログ記事の取得に失敗しました。</p>';
      }
      return;
    }

    const data = await postsRes.json();
    adminBlogPostsCache = data.posts || [];

    // 承認待ち件数バッジを更新
    const pendingCount = adminBlogPostsCache.filter((p) => p.status === 'pending').length;
    const badge = document.getElementById('admin-blog-pending-badge');
    if (badge) {
      badge.textContent = String(pendingCount);
      if (pendingCount > 0) badge.classList.remove('hidden');
      else badge.classList.add('hidden');
    }

    renderAdminBlogTable();
  } catch (e) {
    if (container) {
      container.innerHTML = `<p class="has-text-danger">読み込みエラー: ${escapeHtml(e.message)}</p>`;
    }
  }
}

// 記事一覧テーブルの描画
function renderAdminBlogTable() {
  const container = document.getElementById('admin-blog-list-container');
  if (!container) return;

  const filterVal = document.getElementById('admin-blog-status-filter')?.value || '';
  const list = filterVal
    ? adminBlogPostsCache.filter((p) => p.status === filterVal)
    : adminBlogPostsCache;

  if (list.length === 0) {
    container.innerHTML = `
      <div class="has-text-centered py-5">
        <p class="has-text-grey mb-3">該当するブログ記事はありません。</p>
        <a href="${window.tenantPath('/portal/blog-editor/')}" class="button is-small is-info">新しい記事を作成する</a>
      </div>
    `;
    return;
  }

  const statusBadge = (st) => {
    switch (st) {
      case 'pending':
        return '<span class="tag is-warning has-text-weight-bold">承認待ち</span>';
      case 'published':
        return '<span class="tag is-success has-text-weight-bold">公開中</span>';
      case 'hidden':
        return '<span class="tag is-dark">非公開</span>';
      default:
        return '<span class="tag is-light">下書き</span>';
    }
  };

  container.innerHTML = `
    <div class="table-container">
      <table class="table is-fullwidth is-striped is-hoverable is-vcentered">
        <thead>
          <tr>
            <th style="width: 10%;">状態</th>
            <th style="width: 30%;">記事タイトル / 属性・執筆者</th>
            <th style="width: 18%;">公開範囲</th>
            <th style="width: 18%;">Google検索掲載</th>
            <th style="width: 24%;" class="has-text-right">操作</th>
          </tr>
        </thead>
        <tbody>
          ${list
            .map((p) => {
              const isPublic = p.visibility === 'public';
              const isIndexAllowed = Number(p.allow_search_index) !== 0;
              const isPinned = Number(p.is_pinned) === 1;

              return `
                <tr>
                  <td>
                    ${statusBadge(p.status)}
                    ${
                      isPinned
                        ? '<div class="mt-1"><span class="tag is-info is-light is-small"><i class="fa-solid fa-thumbtack mr-1"></i>固定</span></div>'
                        : ''
                    }
                  </td>
                  <td>
                    <div class="has-text-weight-bold mb-1">
                      <a href="${window.tenantPath(`/blog/post/?id=${encodeURIComponent(p.id)}`)}" target="_blank" rel="noopener">
                        ${escapeHtml(p.title)}
                      </a>
                    </div>
                    <div class="is-size-7 has-text-grey">
                      ${
                        p.attribute_name
                          ? `<span class="tag is-small has-text-white mr-1" style="background-color:${escapeHtml(
                              p.attribute_color || '#0ea5e9'
                            )};">${escapeHtml(p.attribute_name)}</span>`
                          : ''
                      }
                      <span>執筆: ${escapeHtml(p.author)}</span>
                      <span class="ml-2">更新: ${escapeHtml(p.updated_at || p.created_at || '-')}</span>
                    </div>
                  </td>
                  <td>
                    <div class="select is-small ${isPublic ? 'is-success' : 'is-warning'}">
                      <select onchange="updateAdminBlogPostFlags(${p.id}, { visibility: this.value })">
                        <option value="member" ${!isPublic ? 'selected' : ''}>部員限定（ポータル内）</option>
                        <option value="public" ${isPublic ? 'selected' : ''}>一般公開（外部OK）</option>
                      </select>
                    </div>
                  </td>
                  <td>
                    <label class="checkbox is-size-7 ${!isPublic ? 'has-text-grey-light' : ''}">
                      <input
                        type="checkbox"
                        ${isIndexAllowed && isPublic ? 'checked' : ''}
                        ${!isPublic ? 'disabled' : ''}
                        onchange="updateAdminBlogPostFlags(${p.id}, { allow_search_index: this.checked ? 1 : 0 })"
                      />
                      ${
                        !isPublic
                          ? '自動除外（部員限定）'
                          : isIndexAllowed
                          ? '<strong class="has-text-success">検索掲載OK</strong>'
                          : '<span class="has-text-danger">noindex（除外）</span>'
                      }
                    </label>
                  </td>
                  <td class="has-text-right">
                    <div class="buttons is-right are-small mb-0" style="flex-wrap: wrap;">
                      ${
                        p.status !== 'published'
                          ? `<button
                               type="button"
                               class="button is-success has-text-weight-bold"
                               onclick="updateAdminBlogPostFlags(${p.id}, { status: 'published' })"
                               title="この記事を認証して公開します"
                             >
                               <span class="icon is-small"><i class="fa-solid fa-check"></i></span>
                               <span>認証公開</span>
                             </button>`
                          : `<button
                               type="button"
                               class="button is-warning is-light"
                               onclick="updateAdminBlogPostFlags(${p.id}, { status: 'hidden' })"
                               title="記事を非公開に戻します"
                             >
                               <span>非公開化</span>
                             </button>`
                      }
                      <button
                        type="button"
                        class="button ${isPinned ? 'is-info' : 'is-light'}"
                        onclick="updateAdminBlogPostFlags(${p.id}, { is_pinned: ${isPinned ? 0 : 1} })"
                        title="一覧最上部へのピン留め切替"
                      >
                        <span class="icon is-small"><i class="fa-solid fa-thumbtack"></i></span>
                      </button>
                      <a
                        href="${window.tenantPath(`/portal/blog-editor/?id=${encodeURIComponent(p.id)}`)}"
                        class="button is-info is-light"
                        title="エディタで本文・タグ・画像を編集"
                      >
                        <span class="icon is-small"><i class="fa-solid fa-pen"></i></span>
                        <span>編集</span>
                      </a>
                      <button
                        type="button"
                        class="button is-danger is-light"
                        onclick="deleteAdminBlogPost(${p.id}, '${escapeHtml(p.title)}')"
                        title="記事を削除"
                      >
                        <span class="icon is-small"><i class="fa-solid fa-trash"></i></span>
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

// 記事ステータス・公開範囲・SEOインデックス・ピン留めの即時更新
async function updateAdminBlogPostFlags(id, patchPayload) {
  try {
    const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patchPayload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      showToast(data.message || '更新に失敗しました', 'error');
      return;
    }
    showToast('記事の設定を更新しました', 'success', 2000);
    await loadAdminBlogData();
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  }
}

// 記事削除
async function deleteAdminBlogPost(id, title) {
  if (!window.confirm(`ブログ記事「${title}」を完全に削除しますか？\n（この操作は取り消せません）`)) {
    return;
  }
  try {
    const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAdminAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      showToast('ブログ記事を削除しました', 'success');
      await loadAdminBlogData();
    } else {
      showToast(data.message || '削除に失敗しました', 'error');
    }
  } catch (e) {
    showToast('通信エラーが発生しました', 'error');
  }
}