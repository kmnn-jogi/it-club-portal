export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || '';
  const id = url.searchParams.get('id') || '';
  const method = request.method;

  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const isAuthorized = () => {
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '');
    return env.ADMIN_PASSWORD && token === env.ADMIN_PASSWORD;
  };

  try {
    // 1. 幹部ログイン
    if (action === 'login' && method === 'POST') {
      const { password } = await request.json();
      if (env.ADMIN_PASSWORD && password === env.ADMIN_PASSWORD) {
        return json({ success: true, token: env.ADMIN_PASSWORD });
      }
      return json({ success: false, message: 'パスワードが違います' }, 401);
    }

    // 2. 公開データ一括取得
    if (action === 'public-data' && method === 'GET') {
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

    // 3. Google スプレッドシートから直近3回分の予定を取得
    if (action === 'schedule' && method === 'GET') {
      const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sheet_url'").first();
      if (!row || !row.value) return json({ schedules: [] });

      const match = row.value.match(/\/d\/([a-zA-Z0-9-_]+)/);
      if (!match) return json({ schedules: [], error: 'URL形式が不正です' });

      const csvUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      const csvRes = await fetch(csvUrl);
      if (!csvRes.ok) return json({ schedules: [], error: 'スプレッドシートが公開設定になっていません' });

      const csvText = await csvRes.text();
      const lines = csvText
        .split(/\r?\n/)
        .slice(1)
        .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '').trim()))
        .filter((cols) => cols[0]);

      const schedules = lines.slice(0, 3).map((cols) => ({
        date: cols[0] || '',
        time: cols[1] || '時間未定',
      }));

      return json({ schedules });
    }

    // 4. Google Drive 権限申請
    if (action === 'drive-request' && method === 'POST') {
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

    // 5. サイト内URLの更新
    if (action === 'admin-settings' && method === 'POST') {
      const body = await request.json();
      const keys = ['drive_url', 'form_url', 'sheet_url', 'instagram_url'];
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
    if (action === 'admin-announcements' && method === 'POST') {
      const { title, subtitle, content } = await request.json();
      await env.DB.prepare('INSERT INTO announcements (title, subtitle, content) VALUES (?, ?, ?)')
        .bind(title, subtitle, content)
        .run();
      return json({ success: true });
    }
    if (action === 'admin-announcements' && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 7. 作品URLの追加・削除
    if (action === 'admin-works' && method === 'POST') {
      const { title, author, description, url: workUrl } = await request.json();
      await env.DB.prepare('INSERT INTO works (title, author, description, url) VALUES (?, ?, ?, ?)')
        .bind(title, author, description || '', workUrl)
        .run();
      return json({ success: true });
    }
    if (action === 'admin-works' && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM works WHERE id = ?').bind(id).run();
      return json({ success: true });
    }

    // 8. Drive権限申請一覧の取得・ステータス更新
    if (action === 'admin-drive-requests' && method === 'GET') {
      const res = await env.DB.prepare('SELECT * FROM drive_requests ORDER BY id DESC').all();
      return json({ requests: res.results });
    }
    if (action === 'admin-drive-requests' && method === 'PATCH') {
      await env.DB.prepare("UPDATE drive_requests SET status = '付与済み' WHERE id = ?").bind(id).run();
      return json({ success: true });
    }

    return json({ error: 'Not Found' }, 404);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}