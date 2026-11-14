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

// 必要なテーブル・カラムを自動補完（マイグレーション不要化）
async function ensureSchema(db) {
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS trusted_ips (ip TEXT PRIMARY KEY, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)'
  ).run();
  try {
    await db.prepare('ALTER TABLE announcements ADD COLUMN is_pinned INTEGER DEFAULT 0').run();
  } catch (_) {
    // 既にカラムが存在する場合は無視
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

  // 部員用パスワード（未設定なら幹部パスワードで代用）
  const getMemberPass = () => (env.MEMBER_PASSWORD || env.ADMIN_PASSWORD || '').trim();
  const getAdminPass = () => (env.ADMIN_PASSWORD || '').trim();

  // 幹部認証チェック
  const isAdminAuthorized = () => {
    const token = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
    const adminPass = getAdminPass();
    return adminPass !== '' && token === adminPass;
  };

  // 部員サイト閲覧認証チェック（トークン一致 または 記憶済みIP）
  const isMemberAuthorized = async () => {
    if (isAdminAuthorized()) return true;
    const memberToken = (request.headers.get('X-Site-Token') || '').trim();
    const memberPass = getMemberPass();
    if (memberPass !== '' && memberToken === memberPass) return true;

    if (clientIp !== 'unknown') {
      const row = await env.DB.prepare('SELECT ip FROM trusted_ips WHERE ip = ?').bind(clientIp).first();
      if (row) return true;
    }
    return false;
  };

  try {
    await ensureSchema(env.DB);

    // 0. サイトロック状態確認（IP自動認証チェック）
    if (path === '/site-status' && method === 'GET') {
      const authorized = await isMemberAuthorized();
      return json({
        authorized,
        ip: clientIp,
        token: authorized ? getMemberPass() : '',
      });
    }

    // 0-2. サイト全体ロック解除ログイン（IP記憶選択対応）
    if (path === '/site-login' && method === 'POST') {
      const { password, rememberMode } = await request.json();
      const inputPass = (password || '').trim();
      const memberPass = getMemberPass();
      const adminPass = getAdminPass();

      if ((memberPass && inputPass === memberPass) || (adminPass && inputPass === adminPass)) {
        if (rememberMode === 'ip' && clientIp !== 'unknown') {
          await env.DB.prepare('INSERT OR REPLACE INTO trusted_ips (ip) VALUES (?)').bind(clientIp).run();
        }
        return json({
          success: true,
          token: memberPass,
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

    // ================= ここから下はサイト閲覧権限必須 =================
    if (!(await isMemberAuthorized())) {
      return json({ error: 'Site Locked' }, 401);
    }

    // 2. 公開データ一括取得（ピン留め優先ソート）
    if (path === '/public-data' && method === 'GET') {
      const settingsRes = await env.DB.prepare('SELECT key, value FROM settings').all();
      const settings = {};
      settingsRes.results.forEach((row) => (settings[row.key] = row.value));

      const newsRes = await env.DB.prepare(
        'SELECT id, title, subtitle, content, is_pinned, created_at FROM announcements ORDER BY is_pinned DESC, id DESC'
      ).all();

      const worksRes = await env.DB.prepare(
        'SELECT id, title, author, description, url, created_at FROM works ORDER BY id DESC'
      ).all();

      return json({
        settings,
        announcements: newsRes.results,
        works: worksRes.results,
      });
    }

    // 3. Google スプレッドシートから予定を取得
    if (path === '/schedule' && method === 'GET') {
      const settingsRes = await env.DB.prepare('SELECT key, value FROM settings').all();
      const settings = {};
      settingsRes.results.forEach((row) => (settings[row.key] = row.value));

      const sheetUrl = settings.sheet_url || '';
      if (!sheetUrl) return json({ schedules: [] });

      const match = sheetUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
      if (!match) return json({ schedules: [], error: 'URL形式が不正です' });

      const spreadsheetId = match[1];
      const sheetPage = (settings.sheet_page || '').trim();

      let csvUrl = '';
      if (sheetPage !== '') {
        if (/^\d+$/.test(sheetPage)) {
          const sheetIndex = Math.max(0, parseInt(sheetPage, 10) - 1);
          csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${sheetIndex}`;
        } else {
          csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetPage)}`;
        }
      } else {
        const gidMatch = sheetUrl.match(/[?&#]gid=(\d+)/);
        const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
        csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv${gidParam}`;
      }

      const csvRes = await fetch(csvUrl);
      if (!csvRes.ok) {
        return json({ schedules: [], error: 'スプレッドシートが公開設定になっていないか、指定したシートが見つかりません' });
      }

      const csvText = await csvRes.text();
      const rows = csvText.split(/\r?\n/).map(parseCSVLine);

      const dateRange = parseA1Range(settings.sheet_date_range || 'A2:A100', 0, 1, 99);
      const timeRange = parseA1Range(settings.sheet_time_range || 'B2:B100', 1, 1, 99);

      const filterMode = settings.sheet_filter_mode || 'exclude';
      const keywords = (settings.sheet_filter_keywords || '')
        .split(/[,、\n]/)
        .map((k) => k.trim())
        .filter(Boolean);

      const schedules = [];
      const count = dateRange.endRow - dateRange.startRow + 1;

      for (let i = 0; i < count; i++) {
        const dRowIdx = dateRange.startRow + i;
        const tRowIdx = timeRange.startRow + i;
        if (dRowIdx >= rows.length) break;

        const dateVal = (rows[dRowIdx][dateRange.col] || '').trim();
        const timeVal =
          tRowIdx < rows.length && rows[tRowIdx][timeRange.col]
            ? rows[tRowIdx][timeRange.col].trim()
            : '';

        if (!dateVal) continue;

        if (keywords.length > 0) {
          const combined = `${dateVal} ${timeVal}`;
          const hit = keywords.some((kw) => combined.includes(kw));
          if (filterMode === 'exclude' && hit) continue;
          if (filterMode === 'include' && !hit) continue;
        }

        schedules.push({
          date: dateVal,
          time: timeVal || '時間未定',
        });

        if (schedules.length >= 3) break;
      }

      return json({ schedules });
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

    // ================= ここから下は幹部認証必須 =================
    if (!isAdminAuthorized()) {
      return json({ error: 'Unauthorized' }, 401);
    }

    // 5. サイト内URL・スプレッドシート・GoogleクライアントID設定の更新
    if (path === '/admin/settings' && method === 'POST') {
      const body = await request.json();
      const keys = [
        'drive_url',
        'sheet_url',
        'instagram_url',
        'google_client_id',
        'sheet_page',
        'sheet_date_range',
        'sheet_time_range',
        'sheet_filter_mode',
        'sheet_filter_keywords',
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

    // 6. お知らせの追加・ピン留め切替・削除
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
    if (path.startsWith('/admin/announcements/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 7. 作品URLの追加・削除
    if (path === '/admin/works' && method === 'POST') {
      const { title, author, description, url: workUrl } = await request.json();
      await env.DB.prepare('INSERT INTO works (title, author, description, url) VALUES (?, ?, ?, ?)')
        .bind(title, author, description || '', workUrl)
        .run();
      return json({ success: true });
    }
    if (path.startsWith('/admin/works/') && method === 'DELETE') {
      const id = path.split('/').pop();
      await env.DB.prepare('DELETE FROM works WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 8. Drive権限申請一覧の取得・ステータス更新
    if (path === '/admin/drive-requests' && method === 'GET') {
      const res = await env.DB.prepare('SELECT * FROM drive_requests ORDER BY id DESC').all();
      return json({ requests: res.results });
    }
    if (path.startsWith('/admin/drive-requests/') && method === 'PATCH') {
      const id = path.split('/').pop();
      await env.DB.prepare("UPDATE drive_requests SET status = '付与済み' WHERE id = ?").bind(id).run();
      return json({ success: true });
    }

    // 9. 記憶済みIP一覧の取得・リセット（管理用）
    if (path === '/admin/trusted-ips' && method === 'GET') {
      const res = await env.DB.prepare('SELECT * FROM trusted_ips ORDER BY created_at DESC').all();
      return json({ ips: res.results });
    }
    if (path === '/admin/trusted-ips' && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM trusted_ips').run();
      return json({ success: true });
    }

    return json({ error: 'Not Found' }, 404);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}