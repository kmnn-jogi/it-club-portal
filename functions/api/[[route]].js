// A1表記（例: "A2:A100" や "Sheet1!B2:B50"）を解析するヘルパー
function parseA1Range(rangeStr, defaultCol = 0, defaultStart = 1, defaultEnd = 99) {
  if (!rangeStr) return { col: defaultCol, startRow: defaultStart, endRow: defaultEnd };
  const clean = rangeStr.includes('!') ? rangeStr.split('!')[1] : rangeStr;
  const match = clean.trim().toUpperCase().match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  if (!match) return { col: defaultCol, startRow: defaultStart, endRow: defaultEnd };

  const colToIdx = (letters) => {
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx - 1;
  };

  const col = colToIdx(match[1]);
  const startRow = Math.max(0, parseInt(match[2], 10) - 1);
  const endRow = match[4] ? Math.max(startRow, parseInt(match[4], 10) - 1) : startRow;
  return { col, startRow, endRow };
}

function parseCSVLine(line) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function unfoldIcalLines(icsText) {
  return icsText.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
}

function parseIcalDateValue(rawVal) {
  const val = rawVal.includes(':') ? rawVal.split(':').pop().trim() : rawVal.trim();
  const mDateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (mDateOnly) {
    const y = Number(mDateOnly[1]);
    const mo = Number(mDateOnly[2]) - 1;
    const d = Number(mDateOnly[3]);
    return { date: new Date(Date.UTC(y, mo, d)), allDay: true };
  }
  const mDateTime = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (mDateTime) {
    const y = Number(mDateTime[1]);
    const mo = Number(mDateTime[2]) - 1;
    const d = Number(mDateTime[3]);
    const hh = Number(mDateTime[4]);
    const mm = Number(mDateTime[5]);
    const ss = Number(mDateTime[6]);
    if (mDateTime[7] === 'Z') {
      const jst = new Date(Date.UTC(y, mo, d, hh + 9, mm, ss));
      return { date: jst, allDay: false };
    }
    return { date: new Date(Date.UTC(y, mo, d, hh, mm, ss)), allDay: false };
  }
  return null;
}

function formatJstDateLabel(dt) {
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const w = weekdays[dt.getUTCDay()];
  return `${y}/${m}/${d} (${w})`;
}

function formatJstTimeLabel(dt) {
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseIcalEvents(icsText, source, todayStart) {
  const lines = unfoldIcalLines(icsText);
  const events = [];
  let inEvent = false;
  let cur = {};

  const filterMode = source.filter_mode || 'exclude';
  const keywords = (source.filter_keywords || '')
    .split(/[,、\n]/)
    .map((k) => k.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      cur = {};
    } else if (line === 'END:VEVENT' && inEvent) {
      inEvent = false;
      if (!cur.dtstart) continue;
      const startInfo = parseIcalDateValue(cur.dtstart);
      if (!startInfo) continue;

      const eventDayUtc = new Date(
        Date.UTC(startInfo.date.getUTCFullYear(), startInfo.date.getUTCMonth(), startInfo.date.getUTCDate())
      );
      if (eventDayUtc.getTime() < todayStart.getTime()) continue;

      const summary = (cur.summary || '予定').replace(/\\n/g, ' ').replace(/\\,/g, ',');
      const location = (cur.location || '').replace(/\\n/g, ' ').replace(/\\,/g, ',');
      const desc = (cur.description || '').replace(/\\n/g, ' ').replace(/\\,/g, ',');

      let timeLabel = '終日';
      if (!startInfo.allDay) {
        const startStr = formatJstTimeLabel(startInfo.date);
        const endInfo = cur.dtend ? parseIcalDateValue(cur.dtend) : null;
        timeLabel = endInfo && !endInfo.allDay ? `${startStr}〜${formatJstTimeLabel(endInfo.date)}` : startStr;
      }

      const extras = [{ label: '予定', value: summary }];
      if (location) extras.push({ label: '場所', value: location });
      if (desc) extras.push({ label: '詳細', value: desc });

      if (keywords.length > 0) {
        const combined = `${summary} ${location} ${desc}`;
        const hit = keywords.some((kw) => combined.includes(kw));
        if (filterMode === 'exclude' && hit) continue;
        if (filterMode === 'include' && !hit) continue;
      }

      events.push({
        sourceId: source.id,
        sourceName: source.name,
        sourceColor: source.color || '#0ea5e9',
        sourceType: 'ical',
        isoDate: eventDayUtc.toISOString().slice(0, 10),
        sortTs: startInfo.date.getTime(),
        date: formatJstDateLabel(eventDayUtc),
        time: timeLabel,
        title: summary,
        extras,
      });
    } else if (inEvent) {
      if (line.startsWith('DTSTART')) cur.dtstart = line;
      else if (line.startsWith('DTEND')) cur.dtend = line;
      else if (line.startsWith('SUMMARY:')) cur.summary = line.slice(8);
      else if (line.startsWith('LOCATION:')) cur.location = line.slice(9);
      else if (line.startsWith('DESCRIPTION:')) cur.description = line.slice(12);
    }
  }
  return events;
}

// 必要なテーブル・カラムを自動補完
async function ensureSchema(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS page_views (
      view_date TEXT NOT NULL,
      hour INTEGER NOT NULL,
      count INTEGER DEFAULT 0,
      PRIMARY KEY (view_date, hour)
    )`
  ).run();

  await db.prepare(
    "CREATE TABLE IF NOT EXISTS work_attributes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, color TEXT DEFAULT '#0ea5e9')"
  ).run();

  await db.prepare(
    `CREATE TABLE IF NOT EXISTS work_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      description TEXT DEFAULT '',
      url TEXT NOT NULL,
      attribute_id INTEGER,
      tags TEXT DEFAULT '',
      is_public INTEGER DEFAULT 0,
      page_template TEXT DEFAULT 'standard',
      page_content TEXT DEFAULT '',
      status TEXT DEFAULT '未承認',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();

  await db.prepare(
    `CREATE TABLE IF NOT EXISTS sns_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();

  await db.prepare(
    `CREATE TABLE IF NOT EXISTS bio_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      icon_mode TEXT DEFAULT 'auto',
      icon_url TEXT DEFAULT '',
      is_visible INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();

  const alterQueries = [
    'ALTER TABLE announcements ADD COLUMN is_pinned INTEGER DEFAULT 0',
    'ALTER TABLE announcements ADD COLUMN updated_at TEXT',
    'ALTER TABLE works ADD COLUMN attribute_id INTEGER',
    "ALTER TABLE works ADD COLUMN tags TEXT DEFAULT ''",
    'ALTER TABLE sns_links ADD COLUMN sort_order INTEGER DEFAULT 0',
    'ALTER TABLE sns_links ADD COLUMN show_on_index INTEGER DEFAULT 1',
    'ALTER TABLE works ADD COLUMN is_public INTEGER DEFAULT 0',
    "ALTER TABLE works ADD COLUMN page_template TEXT DEFAULT 'standard'",
    "ALTER TABLE works ADD COLUMN page_content TEXT DEFAULT ''",
    'ALTER TABLE work_requests ADD COLUMN is_public INTEGER DEFAULT 0',
    "ALTER TABLE work_requests ADD COLUMN page_template TEXT DEFAULT 'standard'",
    "ALTER TABLE work_requests ADD COLUMN page_content TEXT DEFAULT ''",
  ];

  await db.prepare(
    `CREATE TABLE IF NOT EXISTS calendar_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      source_type TEXT DEFAULT 'sheet',
      color TEXT DEFAULT '#0ea5e9',
      url TEXT NOT NULL,
      sheet_page TEXT DEFAULT '',
      date_range TEXT DEFAULT 'A2:A100',
      time_range TEXT DEFAULT 'B2:B100',
      extra_columns TEXT DEFAULT '[]',
      filter_mode TEXT DEFAULT 'exclude',
      filter_keywords TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();

  await db.prepare(
    `CREATE TABLE IF NOT EXISTS surveys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      form_url TEXT NOT NULL,
      embed_height INTEGER DEFAULT 680,
      deadline TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  ).run();

  for (const q of alterQueries) {
    try {
      await db.prepare(q).run();
    } catch (_) {
      // 既にカラムが存在する場合は無視
    }
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/$/, '') || '/';
  const method = request.method;
  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';

  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const getMemberPass = () => (env.MEMBER_PASSWORD || env.ADMIN_PASSWORD || '').trim();
  const getAdminPass = () => (env.ADMIN_PASSWORD || '').trim();

  const isAdminAuthorized = () => {
    const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
    const adminPass = getAdminPass();
    return adminPass !== '' && token === adminPass;
  };

  const isMemberAuthorized = async () => {
    if (isAdminAuthorized()) return true;
    const memberToken = (request.headers.get('X-Site-Token') || '').trim();
    const memberPass = getMemberPass();
    const adminPass = getAdminPass();
    if (memberToken !== '') {
      if (memberPass !== '' && memberToken === memberPass) return true;
      if (adminPass !== '' && memberToken === adminPass) return true;
    }

    return false;
  };

  try {
    await ensureSchema(env.DB);

    // 0-0. 一般公開トップページ用データ（パスワード不要・公開情報のみ）
    if (path === '/landing-info' && method === 'GET') {
      const settingsRes = await env.DB.prepare(
        `SELECT key, value FROM settings
         WHERE key IN ('showcase_enabled', 'showcase_drive_url', 'showcase_title', 'showcase_description', 'showcase_allow_download', 'showcase_video_mode', 'showcase_r2_base_url')`
      ).all();
      const settings = {};
      settingsRes.results.forEach((row) => (settings[row.key] = row.value));

      const snsRes = await env.DB.prepare(
        'SELECT id, name, url, sort_order FROM sns_links WHERE COALESCE(show_on_index, 1) = 1 ORDER BY sort_order ASC, id ASC'
      ).all();

      return json({
        settings,
        snsLinks: snsRes.results || [],
      });
    }

    // 0-1. 一般公開・作品展示ギャラリー（階層取得 & 共有ドライブ・ショートカット対応）
    if (path === '/showcase/browse' && method === 'GET') {
      const settingsRes = await env.DB.prepare(
        `SELECT key, value FROM settings
         WHERE key IN ('showcase_enabled', 'showcase_drive_url', 'showcase_title', 'showcase_description', 'showcase_allow_download', 'showcase_video_mode', 'showcase_r2_base_url')`
      ).all();
      const s = {};
      settingsRes.results.forEach((r) => (s[r.key] = r.value));

      if (s.showcase_enabled !== '1' && s.showcase_enabled !== 'true') {
        return json({ enabled: false, closedMessage: '現在、作品展示ギャラリーは公開期間外です。' }, 403);
      }

      const publicWorksRes = await env.DB.prepare(
        `SELECT w.id, w.title, w.author, w.description, w.url, w.attribute_id, w.tags,
                COALESCE(w.is_public, 0) AS is_public,
                COALESCE(w.page_template, 'standard') AS page_template,
                COALESCE(w.page_content, '') AS page_content,
                w.created_at,
                a.name AS attribute_name, a.color AS attribute_color
         FROM works w
         LEFT JOIN work_attributes a ON w.attribute_id = a.id
         WHERE COALESCE(w.is_public, 0) = 1
         ORDER BY w.id DESC`
      ).all();

      const publicWorks = publicWorksRes.results || [];

      const apiKey = (env.GOOGLE_DRIVE_API_KEY || '').trim();
      const rawUrl = (s.showcase_drive_url || '').trim();
      const rootMatch = rawUrl.match(/\/folders\/([-\w]{15,})/) || rawUrl.match(/[-\w]{25,}/);
      if (!apiKey || !rootMatch) {
        if (publicWorks.length > 0) {
          return json({
            enabled: true,
            rootFolderId,
            currentFolderId: actualFolderId,
            config: {
              title: s.showcase_title || '情報技術部 作品展示ギャラリー',
              description: s.showcase_description || '',
              allowDownload: s.showcase_allow_download === '1' || s.showcase_allow_download === 'true',
              videoMode: s.showcase_video_mode || 'drive_blob',
              r2BaseUrl: (s.showcase_r2_base_url || '').replace(/\/+$/, ''),
            },
            folders,
            files,
            publicWorks,
          });
        }
        return json({ enabled: false, closedMessage: '展示用Google Driveがまだ設定されていません。' }, 400);
      }

      const rootFolderId = rootMatch[1] || rootMatch[0];
      const requestedFolderId = (url.searchParams.get('folderId') || rootFolderId).trim();

      // 対象フォルダのメタデータ取得＆ショートカット解決（共有ドライブ対応）
      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          requestedFolderId
        )}?fields=id,name,mimeType,parents,shortcutDetails&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`
      );
      if (!metaRes.ok) {
        const errData = await metaRes.json().catch(() => ({}));
        const reason = errData?.error?.message || `HTTP ${metaRes.status}`;
        return json(
          {
            enabled: false,
            error: `指定されたフォルダの取得権限がありません（${reason}）。下位フォルダの共有設定も「リンクを知っている全員」になっているか確認してください。`,
          },
          403
        );
      }
      const meta = await metaRes.json();

      let actualFolderId = requestedFolderId;
      if (meta.mimeType === 'application/vnd.google-apps.shortcut' && meta.shortcutDetails?.targetId) {
        actualFolderId = meta.shortcutDetails.targetId;
      }

      const q = `'${actualFolderId}' in parents and trashed = false`;
      const fields = 'files(id,name,mimeType,size,modifiedTime,description,thumbnailLink,shortcutDetails)';
      const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(
        fields
      )}&orderBy=folder,name&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true&key=${encodeURIComponent(
        apiKey
      )}`;

      const driveRes = await fetch(listUrl);
      if (!driveRes.ok) {
        const errData = await driveRes.json().catch(() => ({}));
        const reason = errData?.error?.message || `HTTP ${driveRes.status}`;
        return json({ enabled: false, error: `Google Drive APIからの取得に失敗しました: ${reason}` }, 502);
      }
      const driveData = await driveRes.json();
      const items = driveData.files || [];

      const folders = [];
      const files = [];

      for (const item of items) {
        const isShortcut = item.mimeType === 'application/vnd.google-apps.shortcut';
        const effectiveMime = isShortcut ? item.shortcutDetails?.targetMimeType || item.mimeType : item.mimeType;
        const effectiveId = isShortcut ? item.shortcutDetails?.targetId || item.id : item.id;

        if (effectiveMime === 'application/vnd.google-apps.folder') {
          folders.push({
            id: effectiveId,
            name: item.name,
            description: item.description || '',
          });
        } else {
          files.push({
            id: effectiveId,
            name: item.name,
            mimeType: effectiveMime,
            size: item.size || null,
            modifiedTime: item.modifiedTime || null,
            description: item.description || '',
            thumbnailUrl: item.thumbnailLink ? item.thumbnailLink.replace(/=s\d+$/, '=s640') : '',
            streamUrl: `/api/showcase/file?fileId=${encodeURIComponent(effectiveId)}`,
          });
        }
      }

      return json({
        enabled: true,
        rootFolderId,
        currentFolderId: actualFolderId,
        config: {
          title: s.showcase_title || '情報技術部 作品展示ギャラリー',
          description: s.showcase_description || '',
          allowDownload: s.showcase_allow_download === '1' || s.showcase_allow_download === 'true',
        },
        folders,
        files,
        publicWorks,
      });
    }

    // 0-2. 一般公開・作品ファイルプロキシ（APIキー隠蔽＋共有ドライブ対応＋スライドPDF変換）
    if (path === '/showcase/file' && method === 'GET') {
      const settingsRes = await env.DB.prepare(
        `SELECT key, value FROM settings WHERE key IN ('showcase_enabled', 'showcase_drive_url', 'showcase_allow_download')`
      ).all();
      const s = {};
      settingsRes.results.forEach((r) => (s[r.key] = r.value));

      if (s.showcase_enabled !== '1' && s.showcase_enabled !== 'true') {
        return new Response('Forbidden', { status: 403 });
      }

      const apiKey = (env.GOOGLE_DRIVE_API_KEY || '').trim();
      const rawUrl = (s.showcase_drive_url || '').trim();
      const rootMatch = rawUrl.match(/\/folders\/([-\w]{15,})/) || rawUrl.match(/[-\w]{25,}/);
      const fileId = (url.searchParams.get('fileId') || '').trim();
      if (!apiKey || !rootMatch || !fileId) {
        return new Response('Bad Request', { status: 400 });
      }

      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          fileId
        )}?fields=id,name,mimeType,parents,shortcutDetails&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`
      );
      if (!metaRes.ok) return new Response('Not Found or Forbidden', { status: metaRes.status });
      const meta = await metaRes.json();

      const actualFileId =
        meta.mimeType === 'application/vnd.google-apps.shortcut' && meta.shortcutDetails?.targetId
          ? meta.shortcutDetails.targetId
          : fileId;
      const actualMime =
        meta.mimeType === 'application/vnd.google-apps.shortcut'
          ? meta.shortcutDetails?.targetMimeType || meta.mimeType
          : meta.mimeType;

      const exportPdf = url.searchParams.get('exportPdf') === '1';
      const isGoogleWorkspaceDoc = (actualMime || '').startsWith('application/vnd.google-apps.');

      let fetchTargetUrl = '';
      if (isGoogleWorkspaceDoc || (exportPdf && actualMime !== 'application/pdf')) {
        fetchTargetUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          actualFileId
        )}/export?mimeType=application/pdf&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;
      } else {
        fetchTargetUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          actualFileId
        )}?alt=media&acknowledgeAbuse=true&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;
      }

      const rangeHeader = request.headers.get('Range');
      const fetchHeaders = {};
      if (rangeHeader) fetchHeaders['Range'] = rangeHeader;

      const mediaRes = await fetch(fetchTargetUrl, { headers: fetchHeaders });
      if (!mediaRes.ok) {
        const errText = await mediaRes.text().catch(() => '');
        return new Response(errText || `Drive API Error: ${mediaRes.status}`, {
          status: mediaRes.status,
          headers: { 'Content-Type': mediaRes.headers.get('Content-Type') || 'text/plain; charset=utf-8' },
        });
      }
      const respHeaders = new Headers();
      respHeaders.set('Content-Type', mediaRes.headers.get('Content-Type') || 'application/octet-stream');
      if (mediaRes.headers.get('Content-Length')) respHeaders.set('Content-Length', mediaRes.headers.get('Content-Length'));
      if (mediaRes.headers.get('Content-Range')) respHeaders.set('Content-Range', mediaRes.headers.get('Content-Range'));
      if (mediaRes.headers.get('Accept-Ranges')) respHeaders.set('Accept-Ranges', mediaRes.headers.get('Accept-Ranges'));

      if (
        url.searchParams.get('download') === '1' &&
        (s.showcase_allow_download === '1' || s.showcase_allow_download === 'true')
      ) {
        respHeaders.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(meta.name)}`);
      }

      return new Response(mediaRes.body, {
        status: mediaRes.status,
        headers: respHeaders,
      });
    }

    // 0. サイトロック状態確認
    if (path === '/site-status' && method === 'GET') {
      const authorized = await isMemberAuthorized();
      return json({
        authorized,
        ip: clientIp,
        token: authorized ? getMemberPass() : '',
      });
    }

    // 0-2. サイト全体ロック解除ログイン
    if (path === '/site-login' && method === 'POST') {
      const { password, rememberMode } = await request.json();
      const inputPass = (password || '').trim();
      const memberPass = getMemberPass();
      const adminPass = getAdminPass();

      if ((memberPass !== '' && inputPass === memberPass) || (adminPass !== '' && inputPass === adminPass)) {
        return json({
          success: true,
          token: inputPass,
          ipSaved: rememberMode === 'ip',
        });
      }
      return json({ success: false, message: '部員用パスワードが違います' }, 401);
    }

    // 1. 幹部ログイン
    if (path === '/login' && method === 'POST') {
      const { password } = await request.json();
      const inputPass = (password || '').trim();
      const adminPass = getAdminPass();

      if (adminPass !== '' && inputPass === adminPass) {
        return json({ success: true, token: adminPass });
      }
      return json({ success: false, message: '幹部パスワードが違います' }, 401);
    }

    // 0-3. 一般公開・SNSリンクプロフィールページ取得（パスワード不要）
    if (path === '/bio-links/public' && method === 'GET') {
      const bioKeys = [
        'bio_enabled',
        'bio_name',
        'bio_description',
        'bio_avatar_url',
        'bio_bg_mode',
        'bio_bg_color',
        'bio_bg_color2',
        'bio_text_color',
        'bio_theme',
        'bio_button_style',
        'bio_qr_enabled',
        'bio_qr_dot_style',
        'bio_qr_corner_style',
        'bio_qr_fg_color',
        'bio_qr_bg_color',
        'bio_qr_show_icon',
      ];
      const placeholders = bioKeys.map(() => '?').join(', ');
      const settingsRes = await env.DB.prepare(
        `SELECT key, value FROM settings WHERE key IN (${placeholders})`
      )
        .bind(...bioKeys)
        .all();

      const s = {};
      (settingsRes.results || []).forEach((row) => (s[row.key] = row.value));

      const isEnabled = s.bio_enabled === '1' || s.bio_enabled === 'true';
      if (!isEnabled) {
        return json({
          enabled: false,
          message: 'このサイトは公開されていない',
        });
      }

      const linksRes = await env.DB.prepare(
        'SELECT id, title, url, icon_mode, icon_url, sort_order FROM bio_links WHERE COALESCE(is_visible, 1) = 1 ORDER BY sort_order ASC, id ASC'
      ).all();

      return json({
        enabled: true,
        profile: {
          name: s.bio_name || '情報技術部',
          description: s.bio_description || '',
          avatarUrl: s.bio_avatar_url || '',
          bgMode: s.bio_bg_mode || 'gradient',
          bgColor: s.bio_bg_color || '#0ea5e9',
          bgColor2: s.bio_bg_color2 || '#2563eb',
          textColor: s.bio_text_color || 'auto',
          theme: s.bio_theme || 'glass',
          buttonStyle: s.bio_button_style || 'rounded',
          qrEnabled: s.bio_qr_enabled === '1' || s.bio_qr_enabled === 'true',
          qrDotStyle: s.bio_qr_dot_style || 'rounded',
          qrCornerStyle: s.bio_qr_corner_style || 'extra-rounded',
          qrFgColor: s.bio_qr_fg_color || '#0f172a',
          qrBgColor: s.bio_qr_bg_color || '#ffffff',
          qrShowIcon: s.bio_qr_show_icon === '1' || s.bio_qr_show_icon === 'true',
        },
        links: linksRes.results || [],
      });
    }

    // 0-4. サイト全体ブランディング・公開表示設定の取得（パスワード不要）
    if (path === '/site-branding' && method === 'GET') {
      const brandingKeys = [
        'site_name',
        'site_subtitle',
        'site_logo_mode',
        'site_logo_icon',
        'site_logo_image',
        'site_main_color',
        'portal_show_schedule',
        'portal_show_news',
        'portal_show_works',
        'portal_show_drive',
        'portal_show_sns',
        'index_show_about',
        'index_show_showcase',
        'index_show_sns',
        'index_show_portal_link',
      ];
      const placeholders = brandingKeys.map(() => '?').join(', ');
      const res = await env.DB.prepare(
        `SELECT key, value FROM settings WHERE key IN (${placeholders})`
      )
        .bind(...brandingKeys)
        .all();

      const branding = {};
      (res.results || []).forEach((row) => (branding[row.key] = row.value));
      return json({ branding });
    }

    // ================= ここから下はサイト閲覧権限必須 =================
    if (!(await isMemberAuthorized())) {
      return json({ error: 'Site Locked' }, 401);
    }

    // 2. 公開データ一括取得（本日の時間帯別閲覧数をカウント）
    if (path === '/public-data' && method === 'GET') {
      const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000);
      const todayStr = nowJst.toISOString().slice(0, 10);
      const currentHour = nowJst.getUTCHours();
      await env.DB.prepare(
        `INSERT INTO page_views (view_date, hour, count) VALUES (?, ?, 1)
         ON CONFLICT(view_date, hour) DO UPDATE SET count = count + 1`
      )
        .bind(todayStr, currentHour)
        .run();
      const settingsRes = await env.DB.prepare('SELECT key, value FROM settings').all();
      const settings = {};
      settingsRes.results.forEach((row) => (settings[row.key] = row.value));

      const newsRes = await env.DB.prepare(
        'SELECT id, title, subtitle, content, is_pinned, created_at, updated_at FROM announcements ORDER BY is_pinned DESC, id DESC'
      ).all();

      const attrsRes = await env.DB.prepare(
        'SELECT id, name, color FROM work_attributes ORDER BY id ASC'
      ).all();

      const worksRes = await env.DB.prepare(
        `SELECT w.id, w.title, w.author, w.description, w.url, w.attribute_id, w.tags,
                COALESCE(w.is_public, 0) AS is_public,
                COALESCE(w.page_template, 'standard') AS page_template,
                COALESCE(w.page_content, '') AS page_content,
                w.created_at,
                a.name AS attribute_name, a.color AS attribute_color
         FROM works w
         LEFT JOIN work_attributes a ON w.attribute_id = a.id
         ORDER BY w.id DESC`
      ).all();

      const snsRes = await env.DB.prepare(
        'SELECT id, name, url, sort_order, COALESCE(show_on_index, 1) AS show_on_index, created_at FROM sns_links ORDER BY sort_order ASC, id ASC'
      ).all();

      return json({
        settings,
        announcements: newsRes.results,
        attributes: attrsRes.results,
        works: worksRes.results,
        snsLinks: snsRes.results,
      });
    }

    // 3. Google スプレッドシートから予定を取得
    // 3. 複数カレンダー（スプレッドシート＋iCal）から活動予定を統合取得
    if (path === '/schedule' && method === 'GET') {
      const limitParam = parseInt(url.searchParams.get('limit') || '0', 10);
      const sourcesRes = await env.DB.prepare(
        'SELECT * FROM calendar_sources WHERE COALESCE(is_active, 1) = 1 ORDER BY sort_order ASC, id ASC'
      ).all();
      let sources = sourcesRes.results || [];

      // 旧単一スプレッドシート設定の自動フォールバック移行
      if (sources.length === 0) {
        const settingsRes = await env.DB.prepare('SELECT key, value FROM settings').all();
        // 各追加項目列（extraColumns）のセル配列を rowIndex ごとに結合する例
        const extraColumnsData = await Promise.all(
          (cal.extraColumns || []).map(async (col) => {
            if (!col.label || !col.range) return { label: col.label, values: [] };
            const values = await fetchSheetColumnValues(sheetId, cal.sheetPage, col.range);
            return { label: col.label, values };
          })
        );

        // 各行のスケジュールオブジェクト生成時（i は行インデックス）
        const extras = extraColumnsData
          .map((col) => ({
            label: col.label,
            value: col.values[i] !== undefined ? String(col.values[i]).trim() : '',
          }))
          .filter((ex) => ex.label && ex.value !== '');

        schedules.push({
          calendarName: cal.name || '',
          color: cal.color || '#0ea5e9',
          isoDate,
          date: dateVal,
          time: timeVal,
          extras, // ← フロント側で「名前:そのセルに書いてあること」として描画されます
        });
        const s = {};
        (settingsRes.results || []).forEach((r) => (s[r.key] = r.value));
        if (s.sheet_url) {
          sources = [
            {
              id: 0,
              name: '活動予定',
              source_type: 'sheet',
              color: s.site_main_color || '#0ea5e9',
              url: s.sheet_url,
              sheet_page: s.sheet_page || '',
              date_range: s.sheet_date_range || 'A2:A100',
              time_range: s.sheet_time_range || 'B2:B100',
              extra_columns: '[]',
              filter_mode: s.sheet_filter_mode || 'exclude',
              filter_keywords: s.sheet_filter_keywords || '',
            },
          ];
        }
      }

      if (sources.length === 0) {
        return json({ schedules: [], sources: [] });
      }

      const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000);
      const todayStart = new Date(Date.UTC(nowJst.getUTCFullYear(), nowJst.getUTCMonth(), nowJst.getUTCDate()));

      const parseSheetDate = (str) => {
        const m = str.match(/(?:(\d{4})[\/\-年])?\s*(\d{1,2})[\/\-月](\d{1,2})/);
        if (!m) return null;
        const y = m[1] ? parseInt(m[1], 10) : nowJst.getUTCFullYear();
        const mo = parseInt(m[2], 10) - 1;
        const d = parseInt(m[3], 10);
        let dt = new Date(Date.UTC(y, mo, d));
        if (!m[1] && dt.getTime() < todayStart.getTime() - 60 * 24 * 60 * 60 * 1000) {
          dt = new Date(Date.UTC(y + 1, mo, d));
        }
        return dt;
      };

      const fetchSourceEvents = async (src) => {
        try {
          if (src.source_type === 'ical') {
            const targetUrl = src.url.trim().replace(/^webcal:\/\//i, 'https://');
            const res = await fetch(targetUrl);
            if (!res.ok) return [];
            const icsText = await res.text();
            return parseIcalEvents(icsText, src, todayStart);
          }

          const match = (src.url || '').match(/\/d\/([a-zA-Z0-9-_]+)/);
          if (!match) return [];
          const spreadsheetId = match[1];
          const sheetPage = (src.sheet_page || '').trim();
          let csvUrl = '';
          if (sheetPage !== '') {
            if (/^\d+$/.test(sheetPage)) {
              const sheetIndex = Math.max(0, parseInt(sheetPage, 10) - 1);
              csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${sheetIndex}`;
            } else {
              csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetPage)}`;
            }
          } else {
            const gidMatch = src.url.match(/[?&#]gid=(\d+)/);
            const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
            csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv${gidParam}`;
          }

          const csvRes = await fetch(csvUrl);
          if (!csvRes.ok) return [];
          const csvText = await csvRes.text();
          const rows = csvText.split(/\r?\n/).map(parseCSVLine);

          const dateRange = parseA1Range(src.date_range || 'A2:A100', 0, 1, 99);
          const timeRange = parseA1Range(src.time_range || 'B2:B100', 1, 1, 99);
          let extraDefs = [];
          try {
            extraDefs = JSON.parse(src.extra_columns || '[]');
            if (!Array.isArray(extraDefs)) extraDefs = [];
          } catch (_) {
            extraDefs = [];
          }
          const parsedExtras = extraDefs
            .filter((d) => d && d.label && d.range)
            .map((d) => ({
              label: d.label.trim(),
              range: parseA1Range(d.range, 2, dateRange.startRow, dateRange.endRow),
            }));

          const filterMode = src.filter_mode || 'exclude';
          const keywords = (src.filter_keywords || '')
            .split(/[,、\n]/)
            .map((k) => k.trim())
            .filter(Boolean);

          const items = [];
          const count = dateRange.endRow - dateRange.startRow + 1;
          for (let i = 0; i < count; i++) {
            const dRowIdx = dateRange.startRow + i;
            const tRowIdx = timeRange.startRow + i;
            if (dRowIdx >= rows.length) break;

            const dateVal = (rows[dRowIdx][dateRange.col] || '').trim();
            if (!dateVal) continue;

            const timeVal =
              tRowIdx < rows.length && rows[tRowIdx][timeRange.col] ? rows[tRowIdx][timeRange.col].trim() : '';

            const parsedDate = parseSheetDate(dateVal);
            if (parsedDate && parsedDate.getTime() < todayStart.getTime()) continue;

            const extras = [];
            for (const ex of parsedExtras) {
              const exRowIdx = ex.range.startRow + i;
              const val = exRowIdx < rows.length && rows[exRowIdx][ex.range.col] ? rows[exRowIdx][ex.range.col].trim() : '';
              if (val) extras.push({ label: ex.label, value: val });
            }

            if (keywords.length > 0) {
              const extraText = extras.map((e) => e.value).join(' ');
              const combined = `${dateVal} ${timeVal} ${extraText}`;
              const hit = keywords.some((kw) => combined.includes(kw));
              if (filterMode === 'exclude' && hit) continue;
              if (filterMode === 'include' && !hit) continue;
            }

            items.push({
              sourceId: src.id,
              sourceName: src.name,
              sourceColor: src.color || '#0ea5e9',
              sourceType: 'sheet',
              isoDate: parsedDate ? parsedDate.toISOString().slice(0, 10) : '',
              sortTs: parsedDate ? parsedDate.getTime() : Number.MAX_SAFE_INTEGER,
              date: dateVal,
              time: timeVal || '時間未定',
              title: extras.length > 0 ? extras[0].value : '',
              extras,
            });
          }
          return items;
        } catch (_) {
          return [];
        }
      };

      const nested = await Promise.all(sources.map(fetchSourceEvents));
      const allSchedules = nested.flat().sort((a, b) => a.sortTs - b.sortTs);
      const sliced = limitParam > 0 ? allSchedules.slice(0, limitParam) : allSchedules;

      return json({
        schedules: sliced,
        sources: sources.map((s) => ({
          id: s.id,
          name: s.name,
          color: s.color || '#0ea5e9',
          sourceType: s.source_type || 'sheet',
        })),
      });
    }

    // 3-2. 公開中アンケート・フォーム一覧取得（部員向け）
    if (path === '/forms' && method === 'GET') {
      const res = await env.DB.prepare(
        'SELECT id, title, description, form_url, embed_height, deadline, sort_order, created_at FROM surveys WHERE COALESCE(is_active, 1) = 1 ORDER BY sort_order ASC, id DESC'
      ).all();
      return json({ forms: res.results || [] });
    }

    // 4. Google Drive 権限申請
    if (path === '/drive-request' && method === 'POST') {
      const { email, note } = await request.json();
      if (!email || !email.includes('@')) {
        return json({ success: false, message: '有効なメールアドレスを入力してください' }, 400);
      }
      await env.DB.prepare('INSERT INTO drive_requests (email, note) VALUES (?, ?)')
        .bind(email, note || '')
        .run();
      return json({ success: true });
    }

    // 4-2. 部員からの作品登録申請（一覧取得・新規申請・申請中の編集）
    if (path === '/work-requests' && method === 'GET') {
      const res = await env.DB.prepare(
        `SELECT r.id, r.title, r.author, r.description, r.url, r.attribute_id, r.tags,
                COALESCE(r.is_public, 0) AS is_public,
                COALESCE(r.page_template, 'standard') AS page_template,
                COALESCE(r.page_content, '') AS page_content,
                r.status, r.created_at,
                a.name AS attribute_name, a.color AS attribute_color
         FROM work_requests r
         LEFT JOIN work_attributes a ON r.attribute_id = a.id
         WHERE r.status != '追加済み'
         ORDER BY r.id DESC`
      ).all();
      return json({ requests: res.results || [] });
    }

    if (path === '/work-request' && method === 'POST') {
      const {
        title,
        author,
        description,
        url: workUrl,
        attribute_id,
        tags,
        is_public,
        page_template,
        page_content,
      } = await request.json();
      if (!title || !title.trim() || !author || !author.trim()) {
        return json({ success: false, message: '作品タイトルと制作者名は必須です' }, 400);
      }
      const attrVal = attribute_id ? parseInt(attribute_id, 10) : null;
      const pubVal = Number(is_public) === 1 ? 1 : 0;
      const tplVal = (page_template || 'standard').trim();
      const contentVal = page_content || '';
      await env.DB.prepare(
        `INSERT INTO work_requests (title, author, description, url, attribute_id, tags, is_public, page_template, page_content)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          title.trim(),
          author.trim(),
          (description || '').trim(),
          (workUrl || '').trim(),
          attrVal,
          (tags || '').trim(),
          pubVal,
          tplVal,
          contentVal
        )
        .run();
      return json({ success: true });
    }

    if (path.startsWith('/work-requests/') && method === 'PUT') {
      const id = path.split('/').pop();
      const existing = await env.DB.prepare('SELECT status FROM work_requests WHERE id = ?').bind(id).first();
      if (!existing) {
        return json({ success: false, message: '対象の申請が見つかりません' }, 404);
      }
      if (existing.status === '追加済み') {
        return json({ success: false, message: '既に承認・追加済みの申請は編集できません' }, 400);
      }

      const {
        title,
        author,
        description,
        url: workUrl,
        attribute_id,
        tags,
        is_public,
        page_template,
        page_content,
      } = await request.json();
      if (!title || !title.trim() || !author || !author.trim()) {
        return json({ success: false, message: '作品タイトルと制作者名は必須です' }, 400);
      }
      const attrVal = attribute_id ? parseInt(attribute_id, 10) : null;
      const pubVal = Number(is_public) === 1 ? 1 : 0;
      const tplVal = (page_template || 'standard').trim();
      const contentVal = page_content || '';
      await env.DB.prepare(
        `UPDATE work_requests
         SET title = ?, author = ?, description = ?, url = ?, attribute_id = ?, tags = ?, is_public = ?, page_template = ?, page_content = ?
         WHERE id = ?`
      )
        .bind(
          title.trim(),
          author.trim(),
          (description || '').trim(),
          (workUrl || '').trim(),
          attrVal,
          (tags || '').trim(),
          pubVal,
          tplVal,
          contentVal,
          id
        )
        .run();
      return json({ success: true });
    }

    // ================= ここから下は幹部認証必須 =================
    if (!isAdminAuthorized()) {
      return json({ error: 'Unauthorized' }, 401);
    }

    // 13. 複数カレンダーソース管理 CRUD
    if (path === '/admin/calendars' && method === 'GET') {
      const res = await env.DB.prepare(
        'SELECT * FROM calendar_sources ORDER BY sort_order ASC, id ASC'
      ).all();
      return json({ calendars: res.results || [] });
    }
    if (path === '/admin/calendars' && method === 'POST') {
      const b = await request.json();
      if (!b.name || !b.url) return json({ success: false, message: 'カレンダー名とURLは必須です' }, 400);
      const extraJson = JSON.stringify(Array.isArray(b.extra_columns) ? b.extra_columns : []);
      await env.DB.prepare(
        `INSERT INTO calendar_sources (name, source_type, color, url, sheet_page, date_range, time_range, extra_columns, filter_mode, filter_keywords, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          b.name.trim(),
          b.source_type === 'ical' ? 'ical' : 'sheet',
          b.color || '#0ea5e9',
          b.url.trim(),
          (b.sheet_page || '').trim(),
          (b.date_range || 'A2:A100').trim(),
          (b.time_range || 'B2:B100').trim(),
          extraJson,
          b.filter_mode || 'exclude',
          (b.filter_keywords || '').trim(),
          Number(b.is_active) === 0 ? 0 : 1
        )
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/calendars/') && method === 'PUT') {
      const id = path.split('/').pop();
      const b = await request.json();
      const extraJson = JSON.stringify(Array.isArray(b.extra_columns) ? b.extra_columns : []);
      await env.DB.prepare(
        `UPDATE calendar_sources
         SET name = ?, source_type = ?, color = ?, url = ?, sheet_page = ?, date_range = ?, time_range = ?, extra_columns = ?, filter_mode = ?, filter_keywords = ?, is_active = ?
         WHERE id = ?`
      )
        .bind(
          (b.name || '').trim(),
          b.source_type === 'ical' ? 'ical' : 'sheet',
          b.color || '#0ea5e9',
          (b.url || '').trim(),
          (b.sheet_page || '').trim(),
          (b.date_range || 'A2:A100').trim(),
          (b.time_range || 'B2:B100').trim(),
          extraJson,
          b.filter_mode || 'exclude',
          (b.filter_keywords || '').trim(),
          Number(b.is_active) === 0 ? 0 : 1,
          id
        )
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/calendars/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM calendar_sources WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 14. アンケート・フォーム管理 CRUD
    if (path === '/admin/forms' && method === 'GET') {
      const res = await env.DB.prepare('SELECT * FROM surveys ORDER BY sort_order ASC, id DESC').all();
      return json({ forms: res.results || [] });
    }
    if (path === '/admin/forms' && method === 'POST') {
      const b = await request.json();
      if (!b.title || !b.form_url) return json({ success: false, message: 'タイトルとフォームURLは必須です' }, 400);
      await env.DB.prepare(
        `INSERT INTO surveys (title, description, form_url, embed_height, deadline, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(
          b.title.trim(),
          (b.description || '').trim(),
          b.form_url.trim(),
          parseInt(b.embed_height, 10) || 680,
          (b.deadline || '').trim(),
          Number(b.is_active) === 0 ? 0 : 1
        )
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/forms/') && method === 'PUT') {
      const id = path.split('/').pop();
      const b = await request.json();
      await env.DB.prepare(
        `UPDATE surveys SET title = ?, description = ?, form_url = ?, embed_height = ?, deadline = ?, is_active = ? WHERE id = ?`
      )
        .bind(
          (b.title || '').trim(),
          (b.description || '').trim(),
          (b.form_url || '').trim(),
          parseInt(b.embed_height, 10) || 680,
          (b.deadline || '').trim(),
          Number(b.is_active) === 0 ? 0 : 1,
          id
        )
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/forms/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM surveys WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 5. サイト設定の更新
    if (path === '/admin/settings' && method === 'POST') {
      const body = await request.json();
      const keys = [
        'drive_url',
        'sheet_url',
        'google_client_id',
        'sheet_page',
        'sheet_date_range',
        'sheet_time_range',
        'sheet_filter_mode',
        'sheet_filter_keywords',
        'hero_bg_mode',
        'hero_bg_color',
        'hero_bg_image',
        'showcase_enabled',
        'showcase_drive_url',
        'showcase_title',
        'showcase_description',
        'showcase_allow_download',
        'showcase_video_mode',
        'showcase_r2_base_url',
        'bio_enabled',
        'bio_name',
        'bio_description',
        'bio_avatar_url',
        'bio_bg_mode',
        'bio_bg_color',
        'bio_bg_color2',
        'bio_text_color',
        'bio_theme',
        'bio_button_style',
        'bio_qr_enabled',
        'bio_qr_dot_style',
        'bio_qr_corner_style',
        'bio_qr_fg_color',
        'bio_qr_bg_color',
        'bio_qr_show_icon',
        'news_new_days',
        'site_name',
        'site_subtitle',
        'site_logo_mode',
        'site_logo_icon',
        'site_logo_image',
        'site_main_color',
        'portal_show_schedule',
        'portal_show_news',
        'portal_show_works',
        'portal_show_drive',
        'portal_show_sns',
        'index_show_about',
        'index_show_showcase',
        'index_show_sns',
        'index_show_portal_link',
      ];
      for (const k of keys) {
        if (body[k] !== undefined) {
          await env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
            .bind(k, body[k])
            .run();
        }
      }
      return json({ success: true });
    }

    // 6. お知らせの追加・編集・ピン留め切替・削除
    if (path === '/admin/announcements' && method === 'POST') {
      const { title, subtitle, content, is_pinned } = await request.json();
      await env.DB.prepare('INSERT INTO announcements (title, subtitle, content, is_pinned) VALUES (?, ?, ?, ?)')
        .bind(title, subtitle, content, is_pinned ? 1 : 0)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/announcements/') && path.endsWith('/pin') && method === 'PATCH') {
      const parts = path.split('/');
      const id = parts[parts.length - 2];
      const { is_pinned } = await request.json();
      await env.DB.prepare('UPDATE announcements SET is_pinned = ? WHERE id = ?')
        .bind(is_pinned ? 1 : 0, id)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/announcements/') && method === 'PUT') {
      const id = path.split('/').pop();
      const { title, subtitle, content, is_pinned } = await request.json();
      const nowJst = new Date().toLocaleString('ja-JP', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
      await env.DB.prepare(
        'UPDATE announcements SET title = ?, subtitle = ?, content = ?, is_pinned = ?, updated_at = ? WHERE id = ?'
      )
        .bind(title, subtitle, content, is_pinned ? 1 : 0, nowJst, id)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/announcements/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 7. 作品属性の追加・削除
    if (path === '/admin/attributes' && method === 'POST') {
      const { name, color } = await request.json();
      if (!name || !name.trim()) return json({ success: false, message: '属性名を入力してください' }, 400);
      await env.DB.prepare('INSERT INTO work_attributes (name, color) VALUES (?, ?)')
        .bind(name.trim(), color || '#0ea5e9')
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/attributes/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('UPDATE works SET attribute_id = NULL WHERE attribute_id = ?').bind(id).run();
      await env.DB.prepare('UPDATE work_requests SET attribute_id = NULL WHERE attribute_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM work_attributes WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 8. 作品URL・詳細ページの追加・編集・公開切替・削除
    if (path === '/admin/works' && method === 'POST') {
      const {
        title,
        author,
        description,
        url: workUrl,
        attribute_id,
        tags,
        is_public,
        page_template,
        page_content,
      } = await request.json();
      const attrVal = attribute_id ? parseInt(attribute_id, 10) : null;
      const pubVal = Number(is_public) === 1 ? 1 : 0;
      const tplVal = (page_template || 'standard').trim();
      const contentVal = page_content || '';
      await env.DB.prepare(
        `INSERT INTO works (title, author, description, url, attribute_id, tags, is_public, page_template, page_content)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(title, author, description || '', workUrl || '', attrVal, tags || '', pubVal, tplVal, contentVal)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/works/') && path.endsWith('/public') && method === 'PATCH') {
      const parts = path.split('/');
      const id = parts[parts.length - 2];
      const { is_public } = await request.json();
      const pubVal = Number(is_public) === 1 ? 1 : 0;
      await env.DB.prepare('UPDATE works SET is_public = ? WHERE id = ?').bind(pubVal, id).run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/works/') && method === 'PUT') {
      const id = path.split('/').pop();
      const {
        title,
        author,
        description,
        url: workUrl,
        attribute_id,
        tags,
        is_public,
        page_template,
        page_content,
      } = await request.json();
      const attrVal = attribute_id ? parseInt(attribute_id, 10) : null;
      const pubVal = Number(is_public) === 1 ? 1 : 0;
      const tplVal = (page_template || 'standard').trim();
      const contentVal = page_content || '';
      await env.DB.prepare(
        `UPDATE works
         SET title = ?, author = ?, description = ?, url = ?, attribute_id = ?, tags = ?, is_public = ?, page_template = ?, page_content = ?
         WHERE id = ?`
      )
        .bind(title, author, description || '', workUrl || '', attrVal, tags || '', pubVal, tplVal, contentVal, id)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/works/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM works WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 8-2. 作品登録申請の一覧取得・承認追加・削除
    if (path === '/admin/work-requests' && method === 'GET') {
      const res = await env.DB.prepare(
        `SELECT r.id, r.title, r.author, r.description, r.url, r.attribute_id, r.tags,
                COALESCE(r.is_public, 0) AS is_public,
                COALESCE(r.page_template, 'standard') AS page_template,
                COALESCE(r.page_content, '') AS page_content,
                r.status, r.created_at,
                a.name AS attribute_name, a.color AS attribute_color
         FROM work_requests r
         LEFT JOIN work_attributes a ON r.attribute_id = a.id
         ORDER BY r.id DESC`
      ).all();
      return json({ requests: res.results });
    }
    if (path.startsWith('/admin/work-requests/') && path.endsWith('/approve') && method === 'POST') {
      const parts = path.split('/');
      const id = parts[parts.length - 2];
      const reqRow = await env.DB.prepare('SELECT * FROM work_requests WHERE id = ?').bind(id).first();
      if (!reqRow) return json({ success: false, message: '申請が見つかりません' }, 404);

      await env.DB.prepare(
        `INSERT INTO works (title, author, description, url, attribute_id, tags, is_public, page_template, page_content)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          reqRow.title,
          reqRow.author,
          reqRow.description || '',
          reqRow.url || '',
          reqRow.attribute_id,
          reqRow.tags || '',
          Number(reqRow.is_public) === 1 ? 1 : 0,
          reqRow.page_template || 'standard',
          reqRow.page_content || ''
        )
        .run();

      await env.DB.prepare("UPDATE work_requests SET status = '追加済み' WHERE id = ?").bind(id).run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/work-requests/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM work_requests WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 9. Drive権限申請一覧の取得・ステータス更新・削除
    if (path === '/admin/drive-requests' && method === 'GET') {
      const res = await env.DB.prepare('SELECT * FROM drive_requests ORDER BY id DESC').all();
      return json({ requests: res.results });
    }
    if (path.startsWith('/admin/drive-requests/') && method === 'PATCH') {
      const id = path.split('/').pop();
      await env.DB.prepare("UPDATE drive_requests SET status = '付与済み' WHERE id = ?").bind(id).run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/drive-requests/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM drive_requests WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 9-2. 外部リンク・SNSリンクの追加・並び替え・編集・削除
    if (path === '/admin/sns-links' && method === 'POST') {
      const { name, url: snsUrl, show_on_index } = await request.json();
      if (!name || !name.trim() || !snsUrl || !snsUrl.trim()) {
        return json({ success: false, message: 'サイト名とURLは必須です' }, 400);
      }
      const maxRow = await env.DB.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM sns_links').first();
      const nextOrder = (maxRow?.max_order || 0) + 1;
      const showIndexVal = Number(show_on_index) === 0 ? 0 : 1;
      await env.DB.prepare('INSERT INTO sns_links (name, url, sort_order, show_on_index) VALUES (?, ?, ?, ?)')
        .bind(name.trim(), snsUrl.trim(), nextOrder, showIndexVal)
        .run();
      return json({ success: true });
    }
    if (path === '/admin/sns-links/reorder' && method === 'POST') {
      const { ids } = await request.json();
      if (!Array.isArray(ids)) {
        return json({ success: false, message: '並び順データが不正です' }, 400);
      }
      for (let i = 0; i < ids.length; i++) {
        await env.DB.prepare('UPDATE sns_links SET sort_order = ? WHERE id = ?')
          .bind(i + 1, ids[i])
          .run();
      }
      return json({ success: true });
    }
    if (path.startsWith('/admin/sns-links/') && method === 'PUT') {
      const id = path.split('/').pop();
      const { name, url: snsUrl, show_on_index } = await request.json();
      if (!name || !name.trim() || !snsUrl || !snsUrl.trim()) {
        return json({ success: false, message: 'サイト名とURLは必須です' }, 400);
      }
      const showIndexVal = Number(show_on_index) === 0 ? 0 : 1;
      await env.DB.prepare('UPDATE sns_links SET name = ?, url = ?, show_on_index = ? WHERE id = ?')
        .bind(name.trim(), snsUrl.trim(), showIndexVal, id)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/sns-links/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM sns_links WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 10. 本日の閲覧数（時間帯ごと・JST）取得
    if (path === '/admin/hourly-views' && method === 'GET') {
      const nowJst = new Date(Date.now() + 9 * 60 * 60 * 1000);
      const todayStr = nowJst.toISOString().slice(0, 10);
      const res = await env.DB.prepare(
        'SELECT hour, count FROM page_views WHERE view_date = ? ORDER BY hour ASC'
      )
        .bind(todayStr)
        .all();

      const hourly = Array.from({ length: 24 }, (_, h) => {
        const found = (res.results || []).find((r) => r.hour === h);
        return { hour: h, count: found ? found.count : 0 };
      });
      const total = hourly.reduce((sum, item) => sum + item.count, 0);

      return json({ date: todayStr, total, hourly });
    }

    // 11. Cloudflare Pages デプロイバージョン情報
    if (path === '/admin/system-info' && method === 'GET') {
      const fullSha = env.CF_PAGES_COMMIT_SHA || '';
      const shortSha = fullSha ? fullSha.slice(0, 7) : '未取得';
      const branch = env.CF_PAGES_BRANCH || 'main';
      const pagesUrl = env.CF_PAGES_URL || url.origin;

      let commitMessage = env.CF_PAGES_COMMIT_MESSAGE || '';
      let deployedAtRaw = env.CF_PAGES_DEPLOYED_AT || env.DEPLOYED_AT || '';

      if (fullSha && (!commitMessage || !deployedAtRaw)) {
        try {
          const repoHint = env.GITHUB_REPO || '';
          if (repoHint) {
            const ghRes = await fetch(`https://api.github.com/repos/${repoHint}/commits/${fullSha}`, {
              headers: { 'User-Agent': 'IT-Club-Portal' },
            });
            if (ghRes.ok) {
              const ghData = await ghRes.json();
              if (!commitMessage) commitMessage = ghData.commit?.message || '';
              if (!deployedAtRaw) deployedAtRaw = ghData.commit?.committer?.date || '';
            }
          }
        } catch (_) {
          // 取得不可時は無視
        }
      }

      let deployedAtJst = '';
      if (deployedAtRaw) {
        const parsedDate = new Date(deployedAtRaw);
        if (!Number.isNaN(parsedDate.getTime())) {
          deployedAtJst = parsedDate.toLocaleString('ja-JP', {
            timeZone: 'Asia/Tokyo',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
        } else {
          deployedAtJst = deployedAtRaw;
        }
      }

      return json({
        cfPagesBranch: branch,
        cfPagesCommitSha: shortSha,
        cfPagesCommitShaFull: fullSha,
        cfPagesCommitMessage: commitMessage,
        cfPagesDeployedAt: deployedAtJst,
        cfPagesUrl: pagesUrl,
      });
    }

    // 12. リンクプロフィール用リンク一覧の取得・追加・並び替え・編集・削除
    if (path === '/admin/bio-links' && method === 'GET') {
      const res = await env.DB.prepare(
        'SELECT id, title, url, icon_mode, icon_url, COALESCE(is_visible, 1) AS is_visible, sort_order FROM bio_links ORDER BY sort_order ASC, id ASC'
      ).all();
      return json({ links: res.results || [] });
    }
    if (path === '/admin/bio-links' && method === 'POST') {
      const { title, url: linkUrl, icon_mode, icon_url, is_visible } = await request.json();
      if (!title || !title.trim() || !linkUrl || !linkUrl.trim()) {
        return json({ success: false, message: 'リンク名とURLは必須です' }, 400);
      }
      const maxRow = await env.DB.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM bio_links').first();
      const nextOrder = (maxRow?.max_order || 0) + 1;
      const modeVal = icon_mode === 'custom' ? 'custom' : 'auto';
      const visibleVal = Number(is_visible) === 0 ? 0 : 1;
      await env.DB.prepare(
        'INSERT INTO bio_links (title, url, icon_mode, icon_url, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
      )
        .bind(title.trim(), linkUrl.trim(), modeVal, (icon_url || '').trim(), visibleVal, nextOrder)
        .run();
      return json({ success: true });
    }
    if (path === '/admin/bio-links/reorder' && method === 'POST') {
      const { ids } = await request.json();
      if (!Array.isArray(ids)) {
        return json({ success: false, message: '並び順データが不正です' }, 400);
      }
      for (let i = 0; i < ids.length; i++) {
        await env.DB.prepare('UPDATE bio_links SET sort_order = ? WHERE id = ?')
          .bind(i + 1, ids[i])
          .run();
      }
      return json({ success: true });
    }
    if (path.startsWith('/admin/bio-links/') && method === 'PUT') {
      const id = path.split('/').pop();
      const { title, url: linkUrl, icon_mode, icon_url, is_visible } = await request.json();
      if (!title || !title.trim() || !linkUrl || !linkUrl.trim()) {
        return json({ success: false, message: 'リンク名とURLは必須です' }, 400);
      }
      const modeVal = icon_mode === 'custom' ? 'custom' : 'auto';
      const visibleVal = Number(is_visible) === 0 ? 0 : 1;
      await env.DB.prepare(
        'UPDATE bio_links SET title = ?, url = ?, icon_mode = ?, icon_url = ?, is_visible = ? WHERE id = ?'
      )
        .bind(title.trim(), linkUrl.trim(), modeVal, (icon_url || '').trim(), visibleVal, id)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/bio-links/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM bio_links WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    return json({ error: 'Not Found' }, 404);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}