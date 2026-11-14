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

// ダブルクォーテーション内のカンマを考慮したCSV1行パーサー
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

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/$/, '') || '/';
  const method = request.method;

  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const isAuthorized = () => {
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '').trim();
    const adminPass = (env.ADMIN_PASSWORD || '').trim();
    return adminPass !== '' && token === adminPass;
  };

  try {
    // 1. 幹部ログイン
    if (path === '/login' && method === 'POST') {
      const { password } = await request.json();
      const inputPass = (password || '').trim();
      const adminPass = (env.ADMIN_PASSWORD || '').trim();

      if (adminPass !== '' && inputPass === adminPass) {
        return json({ success: true, token: adminPass });
      }
      return json({ success: false, message: 'パスワードが違います' }, 401);
    }

    // 2. 公開データ一括取得
    if (path === '/public-data' && method === 'GET') {
      const settingsRes = await env.DB.prepare('SELECT key, value FROM settings').all();
      const settings = {};
      settingsRes.results.forEach((row) => (settings[row.key] = row.value));

      const newsRes = await env.DB.prepare(
        'SELECT id, title, subtitle, content, created_at FROM announcements ORDER BY id DESC'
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

    // 3. Google スプレッドシートからシート（ページ）・範囲指定＆フィルタ適用で予定を取得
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
    if (!isAuthorized()) {
      return json({ error: 'Unauthorized' }, 401);
    }

    // 5. サイト内URL・スプレッドシートページ/範囲・フィルタ設定の更新
    if (path === '/admin/settings' && method === 'POST') {
      const body = await request.json();
      const keys = [
        'drive_url',
        'sheet_url',
        'instagram_url',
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

    // 6. お知らせの追加・削除
    if (path === '/admin/announcements' && method === 'POST') {
      const { title, subtitle, content } = await request.json();
      await env.DB.prepare('INSERT INTO announcements (title, subtitle, content) VALUES (?, ?, ?)')
        .bind(title, subtitle, content)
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

    return json({ error: 'Not Found' }, 404);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}