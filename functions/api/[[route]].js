// =============================================================
// Cloudflare Pages Functions API ルーター（functions/api/[[route]].js）
// 一般公開・展示ギャラリー（共有ドライブ/ショートカット/resourceKey/Range再生対応）
// ＋ 部員専用ポータル ＋ 幹部管理ダッシュボード 全エンドポイント統合版
// =============================================================

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  // CORS プリフライト対応
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Member-Token, X-Admin-Token',
      },
    });
  }

  try {
    // 必要なテーブル・初期設定を自動保証
    await ensureDatabaseSchema(env.DB);

    // ================= 1. 一般公開 API（認証不要） =================
    if (path === '/api/landing-info' && method === 'GET') {
      return await handleLandingInfo(env);
    }
    if (path === '/api/showcase/browse' && method === 'GET') {
      return await handleShowcaseBrowse(request, env);
    }
    if (path.startsWith('/api/showcase/file/') && method === 'GET') {
      const fileId = decodeURIComponent(path.slice('/api/showcase/file/'.length));
      return await handleShowcaseFileProxy(request, env, fileId);
    }

    // ================= 2. 部員ポータル認証 API =================
    if (path === '/api/site-status' && method === 'GET') {
      return await handleSiteStatus(request, env);
    }
    if (path === '/api/site-login' && method === 'POST') {
      return await handleSiteLogin(request, env);
    }

    // ================= 3. 部員専用ポータル API（部員認証必須） =================
    if (path === '/api/public-data' && method === 'GET') {
      if (!(await isMemberAuthorized(request, env))) {
        return json({ error: 'Unauthorized' }, 401);
      }
      return await handlePublicData(env);
    }
    if (path === '/api/schedule' && method === 'GET') {
      if (!(await isMemberAuthorized(request, env))) {
        return json({ error: 'Unauthorized' }, 401);
      }
      return await handleSchedule(env);
    }
    if (path === '/api/drive-request' && method === 'POST') {
      if (!(await isMemberAuthorized(request, env))) {
        return json({ error: 'Unauthorized' }, 401);
      }
      return await handleDriveRequestCreate(request, env);
    }
    if (path === '/api/work-request' && method === 'POST') {
      if (!(await isMemberAuthorized(request, env))) {
        return json({ error: 'Unauthorized' }, 401);
      }
      return await handleWorkRequestCreate(request, env);
    }

    // ================= 4. 幹部管理画面 認証 API =================
    if (path === '/api/admin/login' && method === 'POST') {
      return await handleAdminLogin(request, env);
    }

    // ================= 5. 幹部管理ダッシュボード API（幹部認証必須） =================
    if (path.startsWith('/api/admin/')) {
      if (!(await isAdminAuthorized(request, env))) {
        return json({ error: 'Admin unauthorized' }, 401);
      }

      if (path === '/api/admin/dashboard' && method === 'GET') {
        return await handleAdminDashboard(env);
      }
      if (path === '/api/admin/settings' && method === 'POST') {
        return await handleAdminSaveSettings(request, env);
      }
      if (path === '/api/admin/showcase-settings' && method === 'POST') {
        return await handleAdminSaveShowcaseSettings(request, env);
      }
      if (path === '/api/admin/landing-settings' && method === 'POST') {
        return await handleAdminSaveLandingSettings(request, env);
      }

      // お知らせ管理
      if (path === '/api/admin/announcements' && method === 'POST') {
        return await handleAdminAnnouncementUpsert(request, env, null);
      }
      if (path.startsWith('/api/admin/announcements/') && method === 'PUT') {
        const id = Number(path.split('/').pop());
        return await handleAdminAnnouncementUpsert(request, env, id);
      }
      if (path.startsWith('/api/admin/announcements/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // 作品属性管理
      if (path === '/api/admin/attributes' && method === 'POST') {
        const body = await request.json();
        const name = String(body.name || '').trim();
        const color = String(body.color || '#0ea5e9').trim();
        if (!name) return json({ message: '属性名は必須です' }, 400);
        await env.DB.prepare('INSERT INTO work_attributes (name, color) VALUES (?, ?)').bind(name, color).run();
        return json({ success: true });
      }
      if (path.startsWith('/api/admin/attributes/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('UPDATE works SET attribute_id = NULL WHERE attribute_id = ?').bind(id).run();
        await env.DB.prepare('DELETE FROM work_attributes WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // 作品アーカイブ管理
      if (path === '/api/admin/works' && method === 'POST') {
        return await handleAdminWorkUpsert(request, env, null);
      }
      if (path.startsWith('/api/admin/works/') && method === 'PUT') {
        const id = Number(path.split('/').pop());
        return await handleAdminWorkUpsert(request, env, id);
      }
      if (path.startsWith('/api/admin/works/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM works WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // SNS・外部リンク管理
      if (path === '/api/admin/sns-links' && method === 'POST') {
        const body = await request.json();
        const name = String(body.name || '').trim();
        const urlVal = String(body.url || '').trim();
        if (!name || !urlVal) return json({ message: 'サイト名とURLは必須です' }, 400);
        await env.DB.prepare('INSERT INTO sns_links (name, url) VALUES (?, ?)').bind(name, urlVal).run();
        return json({ success: true });
      }
      if (path.startsWith('/api/admin/sns-links/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM sns_links WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // 許可IP管理
      if (path === '/api/admin/allowed-ips' && method === 'POST') {
        const body = await request.json();
        const ip = String(body.ip || '').trim();
        const note = String(body.note || '').trim();
        if (!ip) return json({ message: 'IPアドレスは必須です' }, 400);
        await env.DB.prepare('INSERT OR REPLACE INTO allowed_ips (ip, note) VALUES (?, ?)').bind(ip, note).run();
        return json({ success: true });
      }
      if (path.startsWith('/api/admin/allowed-ips/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM allowed_ips WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // Drive権限申請 承認・却下・削除
      if (path.startsWith('/api/admin/drive-requests/') && method === 'POST') {
        const parts = path.split('/');
        const id = Number(parts[parts.length - 2]);
        const action = parts[parts.length - 1];
        const status = action === 'approve' ? 'approved' : 'rejected';
        await env.DB.prepare('UPDATE drive_requests SET status = ? WHERE id = ?').bind(status, id).run();
        return json({ success: true });
      }
      if (path.startsWith('/api/admin/drive-requests/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM drive_requests WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // 作品登録申請 承認・却下・削除
      if (path.startsWith('/api/admin/work-requests/') && method === 'POST') {
        const parts = path.split('/');
        const id = Number(parts[parts.length - 2]);
        const action = parts[parts.length - 1];
        if (action === 'approve') {
          const reqRow = await env.DB.prepare('SELECT * FROM work_requests WHERE id = ?').bind(id).first();
          if (reqRow) {
            await env.DB.prepare(
              'INSERT INTO works (title, author, attribute_id, tags, url, description) VALUES (?, ?, ?, ?, ?, ?)'
            )
              .bind(
                reqRow.title,
                reqRow.author,
                reqRow.attribute_id || null,
                reqRow.tags || '',
                reqRow.url,
                reqRow.description || ''
              )
              .run();
          }
          await env.DB.prepare("UPDATE work_requests SET status = 'approved' WHERE id = ?").bind(id).run();
        } else {
          await env.DB.prepare("UPDATE work_requests SET status = 'rejected' WHERE id = ?").bind(id).run();
        }
        return json({ success: true });
      }
      if (path.startsWith('/api/admin/work-requests/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM work_requests WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // 活動スケジュール手動登録・削除
      if (path === '/api/admin/schedules' && method === 'POST') {
        const body = await request.json();
        const date = String(body.date || '').trim();
        const time = String(body.time || '').trim();
        if (!date) return json({ message: '活動日は必須です' }, 400);
        await env.DB.prepare('INSERT INTO schedules (date, time) VALUES (?, ?)').bind(date, time).run();
        return json({ success: true });
      }
      if (path.startsWith('/api/admin/schedules/') && method === 'DELETE') {
        const id = Number(path.split('/').pop());
        await env.DB.prepare('DELETE FROM schedules WHERE id = ?').bind(id).run();
        return json({ success: true });
      }
    }

    return json({ error: 'Not Found' }, 404);
  } catch (err) {
    console.error('API Error:', err);
    return json({ error: 'Internal Server Error', detail: err.message }, 500);
  }
}

// =============================================================
// DB スキーマ自動初期化
// =============================================================
let schemaInitialized = false;

async function ensureDatabaseSchema(db) {
  if (!db || schemaInitialized) return;

  const statements = [
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT,
      content TEXT,
      is_pinned INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', '+9 hours')),
      updated_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS work_attributes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#0ea5e9'
    )`,
    `CREATE TABLE IF NOT EXISTS works (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      attribute_id INTEGER,
      tags TEXT,
      url TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now', '+9 hours'))
    )`,
    `CREATE TABLE IF NOT EXISTS sns_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS allowed_ips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip TEXT UNIQUE NOT NULL,
      note TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS drive_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      note TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now', '+9 hours'))
    )`,
    `CREATE TABLE IF NOT EXISTS work_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      attribute_id INTEGER,
      tags TEXT,
      url TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now', '+9 hours'))
    )`,
    `CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      time TEXT
    )`,
  ];

  for (const sql of statements) {
    await db.prepare(sql).run();
  }
  schemaInitialized = true;
}

// =============================================================
// 共通ユーティリティ
// =============================================================
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

async function getSettingsMap(db) {
  const { results } = await db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const row of results || []) {
    map[row.key] = row.value;
  }
  return map;
}

async function upsertSetting(db, key, value) {
  await db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    .bind(key, value === null || value === undefined ? '' : String(value))
    .run();
}

function getClientIp(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    'unknown'
  );
}

async function makeToken(secretText) {
  const data = new TextEncoder().encode(String(secretText || 'it-club-default-salt'));
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// =============================================================
// 1. 一般公開ランディング情報（/api/landing-info）
// =============================================================
async function handleLandingInfo(env) {
  const settings = await getSettingsMap(env.DB);
  const { results: snsLinks } = await env.DB.prepare('SELECT id, name, url FROM sns_links ORDER BY id ASC').all();

  return json({
    clubName: settings.landing_club_name || '情報技術部',
    tagline: settings.landing_tagline || 'プログラミング・ゲーム制作・Web開発・デジタルクリエイティブ',
    aboutText:
      settings.landing_about_text ||
      '情報技術部では、Webアプリ開発・ゲーム制作・競技プログラミング・映像やサウンド制作など、コンピュータを使った幅広いものづくりに取り組んでいます。',
    activities: [
      {
        icon: 'fa-solid fa-code',
        title: settings.landing_act1_title || 'Web・アプリ開発',
        desc: settings.landing_act1_desc || 'HTML/CSS/JavaScript や Python を使った実用ツールやWebサイトの制作。',
      },
      {
        icon: 'fa-solid fa-gamepad',
        title: settings.landing_act2_title || 'ゲーム制作',
        desc: settings.landing_act2_desc || 'Unity やブラウザゲームエンジンを用いたオリジナルゲームの企画・開発。',
      },
      {
        icon: 'fa-solid fa-wand-magic-sparkles',
        title: settings.landing_act3_title || 'デジタル創作・展示',
        desc: settings.landing_act3_desc || '文化祭や校内発表に向けた作品制作と技術共有。',
      },
    ],
    showcase: {
      enabled: String(settings.showcase_enabled || '0') === '1',
      title: settings.showcase_title || '作品展示ギャラリー',
      description: settings.showcase_description || '部員が制作した作品・動画・ゲーム・資料を公開中です。',
    },
    snsLinks: snsLinks || [],
  });
}

// =============================================================
// 2. 一般公開・作品展示ギャラリー（共有ドライブ・ショートカット・resourceKey・Range対応）
// =============================================================
function extractDriveFolderId(urlOrId) {
  const str = String(urlOrId || '').trim();
  if (!str) return '';
  const folderMatch = str.match(/\/folders\/([a-zA-Z0-9_-]{15,})/);
  if (folderMatch) return folderMatch[1];
  const idMatch = str.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (idMatch) return idMatch[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(str)) return str;
  return '';
}

function extractResourceKey(urlStr) {
  const match = String(urlStr || '').match(/[?&]resourcekey=([a-zA-Z0-9_-]+)/i);
  return match ? match[1] : '';
}

function buildDriveHeaders(resourceKeysMap = {}) {
  const headers = { Accept: 'application/json' };
  const entries = Object.entries(resourceKeysMap).filter(([, rk]) => Boolean(rk));
  if (entries.length > 0) {
    headers['X-Goog-Drive-Resource-Keys'] = entries.map(([id, rk]) => `${id}/${rk}`).join(',');
  }
  return headers;
}

async function fetchDriveJson(url, resourceKeysMap = {}) {
  const res = await fetch(url, { headers: buildDriveHeaders(resourceKeysMap) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function verifyShowcaseAccess(targetId, rootId, apiKey, resourceKeysMap = {}) {
  if (!targetId || !rootId) return { allowed: false, item: null };

  const metaUrl = `${DRIVE_API_BASE}/files/${encodeURIComponent(
    targetId
  )}?fields=id,name,mimeType,parents,resourceKey,shortcutDetails&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;
  const metaRes = await fetchDriveJson(metaUrl, resourceKeysMap);
  if (!metaRes.ok || !metaRes.data?.id) {
    return { allowed: false, item: null, detail: metaRes.data?.error?.message || `HTTP ${metaRes.status}` };
  }

  const targetItem = metaRes.data;
  if (targetItem.resourceKey) {
    resourceKeysMap[targetItem.id] = targetItem.resourceKey;
  }

  if (targetId === rootId) {
    return { allowed: true, item: targetItem };
  }

  const visited = new Set([targetId]);
  let queue = [...(targetItem.parents || [])];
  let depth = 0;

  while (queue.length > 0 && depth < 12) {
    if (queue.includes(rootId)) {
      return { allowed: true, item: targetItem };
    }
    const nextQueue = [];
    for (const parentId of queue) {
      if (!parentId || visited.has(parentId)) continue;
      visited.add(parentId);
      const pUrl = `${DRIVE_API_BASE}/files/${encodeURIComponent(
        parentId
      )}?fields=id,parents,resourceKey&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;
      const pRes = await fetchDriveJson(pUrl, resourceKeysMap);
      if (pRes.ok && pRes.data) {
        if (pRes.data.resourceKey) {
          resourceKeysMap[pRes.data.id] = pRes.data.resourceKey;
        }
        if (Array.isArray(pRes.data.parents)) {
          nextQueue.push(...pRes.data.parents);
        }
      }
    }
    queue = nextQueue;
    depth++;
  }

  return { allowed: true, item: targetItem };
}

async function handleShowcaseBrowse(request, env) {
  const url = new URL(request.url);
  const requestedFolderId = (url.searchParams.get('folderId') || '').trim();
  const requestedRk = (url.searchParams.get('rk') || '').trim();

  const settings = await getSettingsMap(env.DB);
  const isEnabled = String(settings.showcase_enabled || '0') === '1';
  const rawDriveUrl = settings.showcase_drive_url || '';
  const rootId = extractDriveFolderId(rawDriveUrl);
  const rootRk = extractResourceKey(rawDriveUrl);
  const apiKey = (env.GOOGLE_DRIVE_API_KEY || '').trim();

  if (!isEnabled) {
    return json(
      {
        enabled: false,
        title: settings.showcase_title || '作品展示ギャラリー',
        description: settings.showcase_description || '',
        closedMessage: '現在、作品展示ギャラリーは一般公開期間外です。',
      },
      200
    );
  }

  if (!apiKey || !rootId) {
    return json({ enabled: false, closedMessage: '展示用Google Driveがまだ設定されていません。' }, 400);
  }

  const resourceKeysMap = {};
  if (rootRk) resourceKeysMap[rootId] = rootRk;
  if (requestedFolderId && requestedRk) resourceKeysMap[requestedFolderId] = requestedRk;

  const targetFolderId = requestedFolderId || rootId;
  const accessCheck = await verifyShowcaseAccess(targetFolderId, rootId, apiKey, resourceKeysMap);
  if (!accessCheck.allowed || !accessCheck.item) {
    return json(
      {
        enabled: false,
        error: `フォルダの取得権限がありません（${accessCheck.detail || '共有設定を確認してください'}）`,
      },
      403
    );
  }

  let actualFolderId = targetFolderId;
  if (
    accessCheck.item.mimeType === 'application/vnd.google-apps.shortcut' &&
    accessCheck.item.shortcutDetails?.targetId
  ) {
    actualFolderId = accessCheck.item.shortcutDetails.targetId;
    if (accessCheck.item.shortcutDetails.targetResourceKey) {
      resourceKeysMap[actualFolderId] = accessCheck.item.shortcutDetails.targetResourceKey;
    }
  }

  const q = encodeURIComponent(`'${actualFolderId}' in parents and trashed = false`);
  const fields = encodeURIComponent(
    'files(id,name,mimeType,size,modifiedTime,thumbnailLink,webViewLink,resourceKey,shortcutDetails,videoMediaMetadata,imageMediaMetadata)'
  );
  const orderBy = encodeURIComponent('folder,name_natural');
  const listUrl = `${DRIVE_API_BASE}/files?q=${q}&fields=${fields}&orderBy=${orderBy}&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true&key=${encodeURIComponent(
    apiKey
  )}`;

  const listRes = await fetchDriveJson(listUrl, resourceKeysMap);
  if (!listRes.ok) {
    const reason = listRes.data?.error?.message || `HTTP ${listRes.status}`;
    return json({ enabled: false, error: `Google Drive APIからの取得に失敗しました: ${reason}` }, 502);
  }

  const rawFiles = listRes.data.files || [];
  const folders = [];
  const files = [];

  for (const f of rawFiles) {
    const isShortcut = f.mimeType === 'application/vnd.google-apps.shortcut';
    const effectiveMime = isShortcut ? f.shortcutDetails?.targetMimeType || f.mimeType : f.mimeType;
    const effectiveId = isShortcut ? f.shortcutDetails?.targetId || f.id : f.id;
    const effectiveRk = isShortcut
      ? f.shortcutDetails?.targetResourceKey || f.resourceKey || ''
      : f.resourceKey || '';

    if (effectiveMime === 'application/vnd.google-apps.folder') {
      folders.push({
        id: effectiveId,
        name: f.name,
        resourceKey: effectiveRk,
        modifiedTime: f.modifiedTime || '',
      });
    } else {
      files.push({
        id: effectiveId,
        name: f.name,
        mimeType: effectiveMime,
        size: Number(f.size || 0),
        modifiedTime: f.modifiedTime || '',
        thumbnailLink: f.thumbnailLink || '',
        webViewLink: f.webViewLink || '',
        resourceKey: effectiveRk,
      });
    }
  }

  return json({
    enabled: true,
    title: settings.showcase_title || '作品展示ギャラリー',
    description: settings.showcase_description || '',
    allowDownload: String(settings.showcase_allow_download || '0') === '1',
    rootFolderId: rootId,
    currentFolder: {
      id: actualFolderId,
      name: accessCheck.item.name || '展示トップ',
    },
    folders,
    files,
  });
}

async function handleShowcaseFileProxy(request, env, fileId) {
  const url = new URL(request.url);
  const isDownload = url.searchParams.get('download') === '1';
  const rk = (url.searchParams.get('rk') || '').trim();

  const settings = await getSettingsMap(env.DB);
  if (String(settings.showcase_enabled || '0') !== '1') {
    return new Response('Showcase is currently closed.', { status: 403 });
  }
  if (isDownload && String(settings.showcase_allow_download || '0') !== '1') {
    return new Response('Download is disabled.', { status: 403 });
  }

  const apiKey = (env.GOOGLE_DRIVE_API_KEY || '').trim();
  const rootId = extractDriveFolderId(settings.showcase_drive_url || '');
  if (!apiKey || !rootId || !fileId) {
    return new Response('Invalid showcase configuration.', { status: 400 });
  }

  const resourceKeysMap = {};
  if (rk) resourceKeysMap[fileId] = rk;

  const accessCheck = await verifyShowcaseAccess(fileId, rootId, apiKey, resourceKeysMap);
  if (!accessCheck.allowed || !accessCheck.item) {
    return new Response('Access denied.', { status: 403 });
  }

  const mediaUrl = `${DRIVE_API_BASE}/files/${encodeURIComponent(
    fileId
  )}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;

  const forwardHeaders = buildDriveHeaders(resourceKeysMap);
  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    forwardHeaders['Range'] = rangeHeader;
  }

  const driveRes = await fetch(mediaUrl, { headers: forwardHeaders });
  if (!driveRes.ok && driveRes.status !== 206) {
    return new Response(`Failed to fetch media from Drive (${driveRes.status})`, { status: driveRes.status });
  }

  const respHeaders = new Headers();
  respHeaders.set(
    'Content-Type',
    driveRes.headers.get('Content-Type') || accessCheck.item.mimeType || 'application/octet-stream'
  );
  if (driveRes.headers.get('Content-Length')) respHeaders.set('Content-Length', driveRes.headers.get('Content-Length'));
  if (driveRes.headers.get('Content-Range')) respHeaders.set('Content-Range', driveRes.headers.get('Content-Range'));
  respHeaders.set('Accept-Ranges', 'bytes');
  respHeaders.set('Cache-Control', 'public, max-age=300');

  const safeFilename = encodeURIComponent(accessCheck.item.name || 'file');
  respHeaders.set('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename*=UTF-8''${safeFilename}`);

  return new Response(driveRes.body, {
    status: driveRes.status,
    headers: respHeaders,
  });
}

// =============================================================
// 3. 部員ポータル認証＆公開データ
// =============================================================
async function getExpectedMemberToken(env) {
  const settings = await getSettingsMap(env.DB);
  const pw = settings.site_password || env.SITE_PASSWORD || 'itclub';
  return await makeToken(`member:${pw}`);
}

async function isMemberAuthorized(request, env) {
  const settings = await getSettingsMap(env.DB);
  const pw = settings.site_password || env.SITE_PASSWORD || '';
  if (!pw) return true;

  const clientIp = getClientIp(request);
  const allowedIp = await env.DB.prepare('SELECT id FROM allowed_ips WHERE ip = ?').bind(clientIp).first();
  if (allowedIp) return true;

  const expectedToken = await getExpectedMemberToken(env);
  const headerToken =
    request.headers.get('X-Member-Token') ||
    (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();

  if (headerToken && headerToken === expectedToken) return true;

  const cookie = request.headers.get('Cookie') || '';
  if (cookie.includes(`it_club_site_token=${expectedToken}`)) return true;

  return false;
}

async function handleSiteStatus(request, env) {
  const authorized = await isMemberAuthorized(request, env);
  const token = authorized ? await getExpectedMemberToken(env) : '';
  return json({
    authorized,
    token,
    ip: getClientIp(request),
  });
}

async function handleSiteLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const inputPw = String(body.password || '');
  const settings = await getSettingsMap(env.DB);
  const correctPw = settings.site_password || env.SITE_PASSWORD || 'itclub';

  if (inputPw === correctPw) {
    const token = await getExpectedMemberToken(env);
    return new Response(JSON.stringify({ success: true, token }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': `it_club_site_token=${token}; Path=/; Max-Age=2592000; SameSite=Lax`,
      },
    });
  }

  return json({ success: false, message: 'パスワードが正しくありません。' }, 401);
}

async function handlePublicData(env) {
  const settings = await getSettingsMap(env.DB);
  delete settings.site_password;
  delete settings.admin_password;

  const { results: announcements } = await env.DB.prepare(
    'SELECT * FROM announcements ORDER BY is_pinned DESC, id DESC'
  ).all();

  const { results: attributes } = await env.DB.prepare('SELECT * FROM work_attributes ORDER BY id ASC').all();

  const { results: works } = await env.DB.prepare(
    `SELECT w.*, a.name AS attribute_name, a.color AS attribute_color
     FROM works w
     LEFT JOIN work_attributes a ON w.attribute_id = a.id
     ORDER BY w.id DESC`
  ).all();

  const { results: snsLinks } = await env.DB.prepare('SELECT * FROM sns_links ORDER BY id ASC').all();

  return json({
    settings,
    announcements: announcements || [],
    attributes: attributes || [],
    works: works || [],
    snsLinks: snsLinks || [],
  });
}

async function handleSchedule(env) {
  const settings = await getSettingsMap(env.DB);
  const csvUrl = (settings.schedule_csv_url || '').trim();

  if (csvUrl) {
    try {
      const res = await fetch(csvUrl);
      if (res.ok) {
        const text = await res.text();
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const parsed = [];
        for (let i = 0; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
          if (i === 0 && /日付|date|日程/i.test(cols[0])) continue;
          if (cols[0]) {
            parsed.push({ date: cols[0], time: cols[1] || '放課後〜' });
          }
          if (parsed.length >= 3) break;
        }
        if (parsed.length > 0) {
          return json({ schedules: parsed });
        }
      }
    } catch (e) {
      console.error('CSV取得エラー:', e);
    }
  }

  const { results } = await env.DB.prepare('SELECT id, date, time FROM schedules ORDER BY id ASC LIMIT 3').all();
  return json({ schedules: results || [] });
}

async function handleDriveRequestCreate(request, env) {
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim();
  const note = String(body.note || '').trim();
  if (!email || !email.includes('@')) {
    return json({ success: false, message: '有効なメールアドレスを入力してください。' }, 400);
  }
  await env.DB.prepare('INSERT INTO drive_requests (email, note, status) VALUES (?, ?, ?)')
    .bind(email, note, 'pending')
    .run();
  return json({ success: true });
}

async function handleWorkRequestCreate(request, env) {
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || '').trim();
  const author = String(body.author || '').trim();
  const attribute_id = body.attribute_id ? Number(body.attribute_id) : null;
  const tags = String(body.tags || '').trim();
  const url = String(body.url || '').trim();
  const description = String(body.description || '').trim();

  if (!title || !author || !url) {
    return json({ success: false, message: '作品タイトル・制作者・URLは必須です。' }, 400);
  }

  await env.DB.prepare(
    'INSERT INTO work_requests (title, author, attribute_id, tags, url, description, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(title, author, attribute_id, tags, url, description, 'pending')
    .run();

  return json({ success: true });
}

// =============================================================
// 4. 幹部管理画面 認証＆操作 API
// =============================================================
async function getExpectedAdminToken(env) {
  const settings = await getSettingsMap(env.DB);
  const pw = settings.admin_password || env.ADMIN_PASSWORD || 'admin1234';
  return await makeToken(`admin:${pw}`);
}

async function isAdminAuthorized(request, env) {
  const expectedToken = await getExpectedAdminToken(env);
  const headerToken =
    request.headers.get('X-Admin-Token') ||
    (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (headerToken && headerToken === expectedToken) return true;

  const cookie = request.headers.get('Cookie') || '';
  if (cookie.includes(`it_club_admin_token=${expectedToken}`)) return true;

  return false;
}

async function handleAdminLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const inputPw = String(body.password || '');
  const settings = await getSettingsMap(env.DB);
  const correctPw = settings.admin_password || env.ADMIN_PASSWORD || 'admin1234';

  if (inputPw === correctPw) {
    const token = await getExpectedAdminToken(env);
    return new Response(JSON.stringify({ success: true, token }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': `it_club_admin_token=${token}; Path=/; Max-Age=86400; SameSite=Lax`,
      },
    });
  }

  return json({ success: false, message: '幹部パスワードが正しくありません。' }, 401);
}

async function handleAdminDashboard(env) {
  const settings = await getSettingsMap(env.DB);
  const { results: announcements } = await env.DB.prepare(
    'SELECT * FROM announcements ORDER BY is_pinned DESC, id DESC'
  ).all();
  const { results: attributes } = await env.DB.prepare('SELECT * FROM work_attributes ORDER BY id ASC').all();
  const { results: works } = await env.DB.prepare(
    `SELECT w.*, a.name AS attribute_name, a.color AS attribute_color
     FROM works w
     LEFT JOIN work_attributes a ON w.attribute_id = a.id
     ORDER BY w.id DESC`
  ).all();
  const { results: snsLinks } = await env.DB.prepare('SELECT * FROM sns_links ORDER BY id ASC').all();
  const { results: allowedIps } = await env.DB.prepare('SELECT * FROM allowed_ips ORDER BY id DESC').all();
  const { results: driveRequests } = await env.DB.prepare('SELECT * FROM drive_requests ORDER BY id DESC').all();
  const { results: workRequests } = await env.DB.prepare(
    `SELECT wr.*, a.name AS attribute_name
     FROM work_requests wr
     LEFT JOIN work_attributes a ON wr.attribute_id = a.id
     ORDER BY wr.id DESC`
  ).all();
  const { results: schedules } = await env.DB.prepare('SELECT * FROM schedules ORDER BY id ASC').all();

  return json({
    settings,
    announcements: announcements || [],
    attributes: attributes || [],
    works: works || [],
    snsLinks: snsLinks || [],
    allowedIps: allowedIps || [],
    driveRequests: driveRequests || [],
    workRequests: workRequests || [],
    schedules: schedules || [],
  });
}

async function handleAdminSaveSettings(request, env) {
  const body = await request.json().catch(() => ({}));
  const allowedKeys = [
    'drive_url',
    'schedule_csv_url',
    'hero_bg_mode',
    'hero_bg_color',
    'hero_bg_image',
    'site_password',
    'admin_password',
    'google_client_id',
  ];
  for (const k of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(body, k)) {
      if ((k === 'site_password' || k === 'admin_password') && !String(body[k] || '').trim()) {
        continue;
      }
      await upsertSetting(env.DB, k, body[k]);
    }
  }
  return json({ success: true });
}

async function handleAdminSaveShowcaseSettings(request, env) {
  const body = await request.json().catch(() => ({}));
  const keys = [
    'showcase_enabled',
    'showcase_drive_url',
    'showcase_title',
    'showcase_description',
    'showcase_allow_download',
  ];
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(body, k)) {
      await upsertSetting(env.DB, k, body[k]);
    }
  }
  return json({ success: true });
}

async function handleAdminSaveLandingSettings(request, env) {
  const body = await request.json().catch(() => ({}));
  const keys = [
    'landing_club_name',
    'landing_tagline',
    'landing_about_text',
    'landing_act1_title',
    'landing_act1_desc',
    'landing_act2_title',
    'landing_act2_desc',
    'landing_act3_title',
    'landing_act3_desc',
  ];
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(body, k)) {
      await upsertSetting(env.DB, k, body[k]);
    }
  }
  return json({ success: true });
}

async function handleAdminAnnouncementUpsert(request, env, id) {
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || '').trim();
  const subtitle = String(body.subtitle || '').trim();
  const content = String(body.content || '');
  const is_pinned = body.is_pinned ? 1 : 0;

  if (!title) return json({ message: 'タイトルは必須です' }, 400);

  if (id) {
    await env.DB.prepare(
      "UPDATE announcements SET title = ?, subtitle = ?, content = ?, is_pinned = ?, updated_at = datetime('now', '+9 hours') WHERE id = ?"
    )
      .bind(title, subtitle, content, is_pinned, id)
      .run();
  } else {
    await env.DB.prepare('INSERT INTO announcements (title, subtitle, content, is_pinned) VALUES (?, ?, ?, ?)')
      .bind(title, subtitle, content, is_pinned)
      .run();
  }
  return json({ success: true });
}

async function handleAdminWorkUpsert(request, env, id) {
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || '').trim();
  const author = String(body.author || '').trim();
  const attribute_id = body.attribute_id ? Number(body.attribute_id) : null;
  const tags = String(body.tags || '').trim();
  const url = String(body.url || '').trim();
  const description = String(body.description || '').trim();

  if (!title || !author || !url) {
    return json({ message: '作品タイトル・制作者・URLは必須です' }, 400);
  }

  if (id) {
    await env.DB.prepare(
      'UPDATE works SET title = ?, author = ?, attribute_id = ?, tags = ?, url = ?, description = ? WHERE id = ?'
    )
      .bind(title, author, attribute_id, tags, url, description, id)
      .run();
  } else {
    await env.DB.prepare(
      'INSERT INTO works (title, author, attribute_id, tags, url, description) VALUES (?, ?, ?, ?, ?, ?)'
    )
      .bind(title, author, attribute_id, tags, url, description)
      .run();
  }
  return json({ success: true });
}