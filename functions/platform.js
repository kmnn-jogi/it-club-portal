import {
  APP_VERSION,
  DEFAULT_TENANT_ID,
  constantTimeEqual,
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './tenant.js';

const SESSION_DAYS = 30;
const RESERVED_SLUGS = new Set([
  'admin',
  'admin.html',
  'admin-panel.htm',
  'api',
  'assets',
  'blog',
  'css',
  'default',
  'favicon.ico',
  'forms',
  'index.html',
  'js',
  'links',
  'portal',
  'schedule',
  'superadmin',
  'superadmin.html',
  'works',
]);

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function handlePlatformRequest(request, env, db, path, method) {
  if (path === '/platform/login' && method === 'POST') {
    if (!String(env.SUPERADMIN_PASSWORD || '')) {
      return json({ message: 'Cloudflare環境変数 SUPERADMIN_PASSWORD が設定されていません。' }, 503);
    }

    const body = await readJson(request);
    if (!body) return json({ message: 'ログイン情報を読み取れません。' }, 400);
    const suppliedPassword = String(body.password || '');
    if (!constantTimeEqual(suppliedPassword, String(env.SUPERADMIN_PASSWORD))) {
      return json({ message: '最高管理者パスワードが違います。' }, 401);
    }

    const token = createSessionToken();
    const expiresAt = sessionExpiry();
    await db.prepare('INSERT INTO platform_sessions (token_hash, expires_at) VALUES (?, ?)')
      .bind(await hashSessionToken(token), expiresAt)
      .run();
    return json({ success: true, token, expiresAt });
  }

  if (!path.startsWith('/platform/')) return null;

  const authorized = await isPlatformSessionValid(request, db);
  if (!authorized) return json({ message: '最高管理者としてログインしてください。' }, 401);

  if (path === '/platform/logout' && method === 'POST') {
    const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (token) {
      await db.prepare('DELETE FROM platform_sessions WHERE token_hash = ?')
        .bind(await hashSessionToken(token))
        .run();
    }
    return json({ success: true });
  }

  if (path === '/platform/tenants' && method === 'GET') {
    return json(await getTenantOverview(db));
  }

  if (path === '/platform/version' && method === 'GET') {
    const commit = String(env.CF_PAGES_COMMIT_SHA || '');
    return json({
      semver: APP_VERSION,
      version: commit ? commit.slice(0, 7) : 'local',
      commit,
      branch: env.CF_PAGES_BRANCH || 'unknown',
    });
  }

  if (path === '/platform/settings' && method === 'GET') {
    const result = await db.prepare(
      'SELECT key, value FROM platform_settings WHERE key = ?'
    ).bind('clubs_page_title').first();
    return json({ clubs_page_title: result?.value || '部活サイト一覧' });
  }

  if (path === '/platform/settings' && method === 'PUT') {
    const body = await readJson(request);
    if (!body) return json({ message: '設定を読み取れません。' }, 400);
    const title = String(body.clubs_page_title || '').trim();
    if (!title || title.length > 80) {
      return json({ message: 'タイトルは1〜80文字で入力してください。' }, 400);
    }
    await db.prepare(
      'INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?, ?)'
    ).bind('clubs_page_title', title).run();
    return json({ success: true, clubs_page_title: title });
  }

  const tenantSettingsMatch = path.match(/^\/platform\/tenants\/([a-f0-9-]+|default)\/settings$/i);
  if (tenantSettingsMatch && method === 'GET') {
    const tenant = await db.prepare(
      'SELECT id, name, slug FROM platform_tenants WHERE id = ?'
    ).bind(tenantSettingsMatch[1]).first();
    if (!tenant) return json({ message: 'クラブが見つかりません。' }, 404);
    const result = await db.prepare(
      'SELECT key, value FROM settings WHERE tenant_id = ? ORDER BY key COLLATE NOCASE ASC'
    ).bind(tenant.id).all();
    return json({
      tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug },
      settings: result.results || [],
    });
  }

  const tenantAccessMatch = path.match(/^\/platform\/tenants\/([a-f0-9-]+|default)\/access-ticket$/i);
  if (tenantAccessMatch && method === 'POST') {
    const body = await readJson(request);
    if (!body) return json({ message: 'アクセス先を読み取れません。' }, 400);
    const target = String(body.target || '');
    if (!['portal', 'admin'].includes(target)) {
      return json({ message: 'アクセス先が正しくありません。' }, 400);
    }
    const tenant = await db.prepare(
      'SELECT id, slug FROM platform_tenants WHERE id = ? AND is_active = 1'
    ).bind(tenantAccessMatch[1]).first();
    if (!tenant) return json({ message: '稼働中のクラブが見つかりません。' }, 404);
    const ticket = createSessionToken();
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
    await Promise.all([
      db.prepare(
        `DELETE FROM platform_access_tickets
         WHERE expires_at <= ? OR (consumed_at IS NOT NULL AND created_at < datetime('now', '-1 day'))`
      ).bind(new Date().toISOString()).run(),
      db.prepare('DELETE FROM platform_access_sessions WHERE expires_at <= ?')
        .bind(new Date().toISOString()).run(),
    ]);
    await db.prepare(
      `INSERT INTO platform_access_tickets (token_hash, tenant_id, target, expires_at)
       VALUES (?, ?, ?, ?)`
    ).bind(await hashSessionToken(ticket), tenant.id, target, expiresAt).run();
    return json({
      ticket,
      slug: tenant.slug,
      expiresAt,
      target,
    });
  }

  if (path === '/platform/notices' && method === 'GET') {
    const [notices, targets] = await Promise.all([
      db.prepare(
        'SELECT id, title, content_html, created_at FROM platform_admin_notices ORDER BY id DESC'
      ).all(),
      db.prepare(
        `SELECT t.notice_id, t.tenant_id, t.dismissed_at, p.name, p.slug
         FROM platform_notice_targets t
         INNER JOIN platform_tenants p ON p.id = t.tenant_id
         ORDER BY p.name COLLATE NOCASE ASC`
      ).all(),
    ]);
    const targetsByNotice = new Map();
    for (const target of targets.results || []) {
      const noticeTargets = targetsByNotice.get(target.notice_id) || [];
      noticeTargets.push({
        id: target.tenant_id,
        name: target.name,
        slug: target.slug,
        dismissed_at: target.dismissed_at,
      });
      targetsByNotice.set(target.notice_id, noticeTargets);
    }
    return json({
      notices: (notices.results || []).map((notice) => ({
        ...notice,
        targets: targetsByNotice.get(notice.id) || [],
      })),
    });
  }

  if (path === '/platform/messages' && method === 'GET') {
    const tenantId = new URL(request.url).searchParams.get('tenantId');
    if (tenantId) {
      const tenant = await db.prepare(
        'SELECT id, name, slug FROM platform_tenants WHERE id = ?'
      ).bind(tenantId).first();
      if (!tenant) return json({ message: 'クラブが見つかりません。' }, 404);
      return json({
        tenant,
        threads: await getPlatformMessageThreads(db, tenantId, 'superadmin'),
      });
    }

    const tenants = await db.prepare(
      'SELECT id, name, slug FROM platform_tenants ORDER BY name COLLATE NOCASE ASC'
    ).all();
    const threads = await getPlatformMessageThreads(db, null, 'superadmin');
    const tenantById = new Map((tenants.results || []).map((tenant) => [tenant.id, tenant]));
    return json({
      threads: threads.map((thread) => ({
        ...thread,
        tenant: tenantById.get(thread.tenant_id) || null,
      })),
    });
  }

  const platformMessageDeleteMatch = path.match(
    /^\/platform\/messages\/(\d+)\/messages\/(\d+)$/
  );
  if (platformMessageDeleteMatch && method === 'DELETE') {
    const threadId = Number(platformMessageDeleteMatch[1]);
    const messageId = Number(platformMessageDeleteMatch[2]);
    if (!Number.isSafeInteger(threadId) || !Number.isSafeInteger(messageId)) {
      return json({ message: '削除対象のメッセージが正しくありません。' }, 400);
    }
    const result = await db.prepare(
      `DELETE FROM platform_messages
       WHERE id = ? AND thread_id = ?`
    ).bind(messageId, threadId).run();
    if (!result.meta?.changes) {
      return json({ message: 'メッセージが見つかりません。' }, 404);
    }
    await db.prepare(
      `UPDATE platform_message_threads
       SET updated_at = COALESCE(
         (SELECT MAX(created_at) FROM platform_messages WHERE thread_id = ?),
         created_at
       )
       WHERE id = ?`
    ).bind(threadId, threadId).run();
    return json({ success: true, deletedMessageId: messageId });
  }

  const platformThreadDeleteMatch = path.match(/^\/platform\/messages\/(\d+)$/);
  if (platformThreadDeleteMatch && method === 'DELETE') {
    const threadId = Number(platformThreadDeleteMatch[1]);
    if (!Number.isSafeInteger(threadId)) {
      return json({ message: '削除対象の件名が正しくありません。' }, 400);
    }
    const thread = await db.prepare(
      'SELECT id FROM platform_message_threads WHERE id = ?'
    ).bind(threadId).first();
    if (!thread) return json({ message: 'メッセージスレッドが見つかりません。' }, 404);
    await db.batch([
      db.prepare('DELETE FROM platform_messages WHERE thread_id = ?').bind(threadId),
      db.prepare('DELETE FROM platform_message_threads WHERE id = ?').bind(threadId),
    ]);
    return json({ success: true, deletedThreadId: threadId });
  }

  const platformMessagesMatch = path.match(/^\/platform\/messages\/(\d+)$/);
  if (platformMessagesMatch && method === 'GET') {
    const threadId = Number(platformMessagesMatch[1]);
    const thread = await db.prepare(
      `SELECT t.id, t.tenant_id, t.subject, t.created_at, t.updated_at,
              p.name AS tenant_name, p.slug AS tenant_slug
       FROM platform_message_threads t
       INNER JOIN platform_tenants p ON p.id = t.tenant_id
       WHERE t.id = ?`
    ).bind(threadId).first();
    if (!thread) return json({ message: 'メッセージスレッドが見つかりません。' }, 404);
    await db.prepare(
      `UPDATE platform_message_threads
       SET superadmin_last_read_message_id = COALESCE(
         (SELECT MAX(id) FROM platform_messages WHERE thread_id = ?), 0
       )
       WHERE id = ?`
    ).bind(threadId, threadId).run();
    const messages = await db.prepare(
      `SELECT id, sender_role, body_html, created_at
       FROM platform_messages WHERE thread_id = ? ORDER BY id ASC`
    ).bind(threadId).all();
    return json({ thread, messages: messages.results || [] });
  }

  if (path === '/platform/messages' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return json({ message: 'メッセージを読み取れません。' }, 400);
    const tenantId = String(body.tenantId || '');
    const rawBodyHtml = String(body.bodyHtml || '');
    if (!rawBodyHtml.trim() || rawBodyHtml.length > 30000) {
      return json({ message: '本文を入力してください（30,000文字以内）。' }, 400);
    }
    const bodyHtml = await sanitizeNoticeHtml(rawBodyHtml);
    if (!bodyHtml.trim()) return json({ message: '本文に表示可能な内容がありません。' }, 400);
    const tenant = await db.prepare(
      'SELECT id FROM platform_tenants WHERE id = ?'
    ).bind(tenantId).first();
    if (!tenant) return json({ message: 'クラブが見つかりません。' }, 404);

    const requestedThreadId = body.threadId ? Number(body.threadId) : 0;
    if (body.threadId && (!Number.isSafeInteger(requestedThreadId) || requestedThreadId < 1)) {
      return json({ message: '返信先のスレッドが正しくありません。' }, 400);
    }
    let threadId = requestedThreadId;
    if (threadId) {
      const thread = await db.prepare(
        'SELECT id FROM platform_message_threads WHERE id = ? AND tenant_id = ?'
      ).bind(threadId, tenantId).first();
      if (!thread) return json({ message: '返信先のスレッドが見つかりません。' }, 404);
    } else {
      const subject = String(body.subject || '').trim();
      if (!subject || subject.length > 160) {
        return json({ message: '件名は1〜160文字で入力してください。' }, 400);
      }
      const result = await db.prepare(
        'INSERT INTO platform_message_threads (tenant_id, subject) VALUES (?, ?) RETURNING id'
      ).bind(tenantId, subject).first();
      threadId = Number(result?.id);
      if (!Number.isSafeInteger(threadId) || threadId < 1) {
        throw new Error('メッセージスレッドを作成できませんでした。');
      }
    }

    const message = await db.prepare(
      `INSERT INTO platform_messages (thread_id, tenant_id, sender_role, body_html)
       VALUES (?, ?, 'superadmin', ?) RETURNING id`
    ).bind(threadId, tenantId, bodyHtml).first();
    const messageId = Number(message?.id);
    if (!Number.isSafeInteger(messageId) || messageId < 1) {
      throw new Error('メッセージを保存できませんでした。');
    }
    await db.prepare(
      `UPDATE platform_message_threads
       SET updated_at = CURRENT_TIMESTAMP, superadmin_last_read_message_id = ?
       WHERE id = ? AND tenant_id = ?`
    ).bind(messageId, threadId, tenantId).run();
    return json({ success: true, threadId }, 201);
  }

  if (path === '/platform/notices' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return json({ message: 'お知らせの内容を読み取れません。' }, 400);
    const title = String(body.title || '').trim();
    const content = String(body.contentHtml || '');
    if (Array.isArray(body.tenantIds) && body.tenantIds.length > 500) {
      return json({ message: '配信先は500クラブ以下にしてください。' }, 400);
    }
    const tenantIds = Array.isArray(body.tenantIds)
      ? [...new Set(body.tenantIds.map((id) => String(id)))]
      : [];
    if (!title || title.length > 150) {
      return json({ message: 'タイトルは1〜150文字で入力してください。' }, 400);
    }
    if (!content.trim() || content.length > 30000) {
      return json({ message: '本文を入力してください（30,000文字以内）。' }, 400);
    }
    if (tenantIds.length === 0 || tenantIds.length > 500) {
      return json({ message: '配信するクラブを選択してください。' }, 400);
    }
    const placeholders = tenantIds.map(() => '?').join(', ');
    const activeTenants = await db.prepare(
      `SELECT id FROM platform_tenants WHERE is_active = 1 AND id IN (${placeholders})`
    ).bind(...tenantIds).all();
    const activeIds = new Set((activeTenants.results || []).map((tenant) => tenant.id));
    if (activeIds.size !== tenantIds.length) {
      return json({ message: '停止中または存在しないクラブが選択されています。画面を更新してください。' }, 400);
    }

    const contentHtml = await sanitizeNoticeHtml(content);
    if (!contentHtml.trim()) return json({ message: '本文に表示可能な内容がありません。' }, 400);
    const insert = await db.prepare(
      'INSERT INTO platform_admin_notices (title, content_html) VALUES (?, ?)'
    ).bind(title, contentHtml).run();
    const noticeId = Number(insert.meta?.last_row_id);
    if (!Number.isInteger(noticeId) || noticeId < 1) {
      throw new Error('お知らせのIDを取得できませんでした。');
    }
    await db.batch(tenantIds.map((tenantId) => db.prepare(
      'INSERT INTO platform_notice_targets (notice_id, tenant_id) VALUES (?, ?)'
    ).bind(noticeId, tenantId)));
    return json({ success: true, id: noticeId }, 201);
  }

  const noticeMatch = path.match(/^\/platform\/notices\/(\d+)$/);
  if (noticeMatch && method === 'DELETE') {
    const noticeId = Number(noticeMatch[1]);
    await db.batch([
      db.prepare('DELETE FROM platform_notice_targets WHERE notice_id = ?').bind(noticeId),
      db.prepare('DELETE FROM platform_admin_notices WHERE id = ?').bind(noticeId),
    ]);
    return json({ success: true });
  }

  if (path === '/platform/backup/export' && method === 'GET') {
    const exportedAt = new Date().toISOString();
    let backup;
    try {
      backup = await createPlatformBackup(db, exportedAt);
    } catch (error) {
      if (String(error?.message || error).includes('50,000件')) {
        return json({ message: '全サイトのバックアップ対象が50,000件を超えています。' }, 413);
      }
      throw error;
    }
    const body = JSON.stringify(backup);
    if (new TextEncoder().encode(body).byteLength > 50 * 1024 * 1024) {
      return json({ message: '全サイトのバックアップが50MBを超えています。' }, 413);
    }
    return new Response(body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="it-club-platform-backup-${exportedAt.replace(/[:.]/g, '-')}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (path === '/platform/backup/import' && method === 'POST') {
    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > 50 * 1024 * 1024) {
      return json({ message: 'バックアップファイルは50MB以下にしてください。' }, 413);
    }
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 50 * 1024 * 1024) {
      return json({ message: 'バックアップファイルは50MB以下にしてください。' }, 413);
    }
    let backup;
    try {
      backup = JSON.parse(rawBody);
    } catch (_) {
      return json({ message: 'JSONファイルを読み取れません。' }, 400);
    }
    const validationError = await validatePlatformBackup(db, backup);
    if (validationError) return json({ message: validationError }, 400);
    let rollbackBackup;
    try {
      rollbackBackup = await createPlatformBackup(db, new Date().toISOString());
    } catch (error) {
      if (String(error?.message || error).includes('50,000件')) {
        return json({
          message: '現在のデータが50,000件を超えているため、安全に復元できません。先に全サイトバックアップを整理してください。',
        }, 409);
      }
      throw error;
    }
    try {
      await restorePlatformBackup(db, backup);
    } catch (restoreError) {
      console.error('Platform backup restore failed; attempting rollback.', restoreError);
      try {
        await restorePlatformBackup(db, rollbackBackup);
      } catch (rollbackError) {
        console.error('Platform backup rollback failed.', rollbackError);
        return json({
          message: '復元と変更前状態への復旧の両方に失敗しました。データが一部復元されている可能性があります。直ちにD1の復旧を確認してください。',
        }, 500);
      }
      return json({
        message: '復元に失敗したため、変更前の状態へ戻しました。バックアップ内容とデータベース状態を確認してください。',
      }, 500);
    }
    return json({ success: true });
  }

  if (path === '/platform/tenants' && method === 'POST') {
    const body = await readJson(request);
    if (!body) return json({ message: 'クラブ情報を読み取れません。' }, 400);
    const name = cleanName(body.name);
    const slug = cleanSlug(body.slug);
    const adminPassword = String(body.adminPassword || '').trim();
    const memberPassword = String(body.memberPassword || '').trim();
    const validation = validateTenantInput(name, slug, adminPassword, memberPassword);
    if (validation) return json({ message: validation }, 400);

    const id = crypto.randomUUID();
    const admin = await hashPassword(adminPassword);
    const member = await hashPassword(memberPassword);
    try {
      await db.batch([
        db.prepare(
          `INSERT INTO platform_tenants
            (id, slug, name, is_active, admin_salt, admin_hash, member_salt, member_hash)
           VALUES (?, ?, ?, 1, ?, ?, ?, ?)`
        ).bind(id, slug, name, admin.salt, admin.hash, member.salt, member.hash),
        db.prepare(
          'INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?, ?, ?)'
        ).bind(id, 'site_name', name),
      ]);
    } catch (error) {
      if (/unique|constraint/i.test(String(error?.message || error))) {
        return json({ message: 'このクラブ名のURLはすでに使用されています。' }, 409);
      }
      throw error;
    }
    return json({ success: true, tenant: { id, slug, name, is_active: 1 } }, 201);
  }

  const passwordMatch = path.match(/^\/platform\/tenants\/([a-f0-9-]+|default)\/passwords$/i);
  if (passwordMatch && method === 'PUT') {
    const body = await readJson(request);
    if (!body) return json({ message: 'パスワード情報を読み取れません。' }, 400);
    const updated = await setTenantPasswords(db, passwordMatch[1], body);
    return updated.error
      ? json({ message: updated.error }, updated.status || 400)
      : json({ success: true });
  }

  const tenantMatch = path.match(/^\/platform\/tenants\/([a-f0-9-]+|default)$/i);
  if (tenantMatch && method === 'PUT') {
    const body = await readJson(request);
    if (!body) return json({ message: 'クラブ情報を読み取れません。' }, 400);
    const name = cleanName(body.name);
    const slug = cleanSlug(body.slug);
    const currentTenant = await db.prepare('SELECT name, is_active FROM platform_tenants WHERE id = ?')
      .bind(tenantMatch[1]).first();
    if (!currentTenant) return json({ message: 'クラブが見つかりません。' }, 404);
    const hasStatus = Object.prototype.hasOwnProperty.call(body, 'is_active');
    const isActive = hasStatus
      ? (body.is_active === false || Number(body.is_active) === 0 ? 0 : 1)
      : Number(currentTenant.is_active);
    const validation = validateNameAndSlug(name, slug, tenantMatch[1] === DEFAULT_TENANT_ID);
    if (validation) return json({ message: validation }, 400);

    try {
      const currentSiteName = await db.prepare(
        'SELECT value FROM settings WHERE tenant_id = ? AND key = ?'
      ).bind(tenantMatch[1], 'site_name').first();
      const statements = [db.prepare(
        `UPDATE platform_tenants
         SET name = ?, slug = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).bind(name, slug, tenantMatch[1] === DEFAULT_TENANT_ID ? 1 : isActive, tenantMatch[1])];
      if (tenantMatch[1] !== DEFAULT_TENANT_ID &&
          Number(currentTenant.is_active) === 1 && isActive === 0) {
        statements.push(db.prepare('DELETE FROM tenant_sessions WHERE tenant_id = ?')
          .bind(tenantMatch[1]));
      }
      if (!currentSiteName || currentSiteName.value === currentTenant.name) {
        statements.push(db.prepare(
          'INSERT OR REPLACE INTO settings (tenant_id, key, value) VALUES (?, ?, ?)'
        ).bind(tenantMatch[1], 'site_name', name));
      }
      await db.batch(statements);
    } catch (error) {
      if (/unique|constraint/i.test(String(error?.message || error))) {
        return json({ message: 'このクラブ名のURLはすでに使用されています。' }, 409);
      }
      throw error;
    }
    return json({ success: true });
  }

  if (tenantMatch && method === 'DELETE') {
    if (tenantMatch[1] === DEFAULT_TENANT_ID) {
      return json({ message: '既定サイトは停止できません。' }, 400);
    }
    await db.prepare(
      'UPDATE platform_tenants SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).bind(tenantMatch[1]).run();
    await db.prepare('DELETE FROM tenant_sessions WHERE tenant_id = ?')
      .bind(tenantMatch[1])
      .run();
    return json({ success: true });
  }

  return json({ message: '最高管理者APIが見つかりません。' }, 404);
}

export async function createTenantSession(db, tenantId, role, password) {
  const tenant = await db.prepare(
    `SELECT id, admin_salt, admin_hash, member_salt, member_hash, is_active
     FROM platform_tenants WHERE id = ?`
  ).bind(tenantId).first();
  if (!tenant || Number(tenant.is_active) !== 1) return null;

  let sessionRole = role;
  const passwordValue = String(password || '').trim();
  let valid = false;
  if (role === 'admin') {
    valid = await verifyPassword(passwordValue, tenant.admin_salt, tenant.admin_hash);
  } else {
    valid = await verifyPassword(passwordValue, tenant.member_salt, tenant.member_hash);
    if (!valid && await verifyPassword(passwordValue, tenant.admin_salt, tenant.admin_hash)) {
      sessionRole = 'admin';
      valid = true;
    }
  }
  if (!valid) return null;

  const token = createSessionToken();
  await db.prepare(
    'INSERT INTO tenant_sessions (token_hash, tenant_id, role, expires_at) VALUES (?, ?, ?, ?)'
  ).bind(await hashSessionToken(token), tenantId, sessionRole, sessionExpiry()).run();
  return { token, role: sessionRole };
}

export async function authenticateTenantRequest(db, request, tenantId) {
  const authorization = request.headers.get('Authorization') || '';
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  const siteToken = (request.headers.get('X-Site-Token') || '').trim();
  const tokens = [...new Set([bearer, siteToken].filter(Boolean))];
  let isAdmin = false;
  let isMember = false;

  for (const token of tokens) {
    const session = await db.prepare(
      `SELECT role FROM tenant_sessions
       WHERE token_hash = ? AND tenant_id = ? AND expires_at > ?`
    ).bind(await hashSessionToken(token), tenantId, new Date().toISOString()).first();
    if (session?.role === 'admin') isAdmin = true;
    if (session?.role === 'member') isMember = true;
  }

  return { isAdmin, isMember };
}

export async function ensureDefaultTenantPasswords(db, env) {
  const tenant = await db.prepare(
    'SELECT admin_hash, member_hash FROM platform_tenants WHERE id = ?'
  ).bind(DEFAULT_TENANT_ID).first();
  if (!tenant) return;

  const adminPassword = String(env.ADMIN_PASSWORD || '').trim();
  const memberPassword = String(env.MEMBER_PASSWORD || adminPassword).trim();
  const updates = [];
  if (!tenant.admin_hash && adminPassword) {
    const credentials = await hashPassword(adminPassword);
    updates.push(db.prepare(
      'UPDATE platform_tenants SET admin_salt = ?, admin_hash = ? WHERE id = ?'
    ).bind(credentials.salt, credentials.hash, DEFAULT_TENANT_ID));
  }
  if (!tenant.member_hash && memberPassword) {
    const credentials = await hashPassword(memberPassword);
    updates.push(db.prepare(
      'UPDATE platform_tenants SET member_salt = ?, member_hash = ? WHERE id = ?'
    ).bind(credentials.salt, credentials.hash, DEFAULT_TENANT_ID));
  }
  if (updates.length) await db.batch(updates);
}

export async function setTenantPasswords(db, tenantId, body) {
  const adminPassword = body.adminPassword === undefined ? null : String(body.adminPassword).trim();
  const memberPassword = body.memberPassword === undefined ? null : String(body.memberPassword).trim();
  if (adminPassword === null && memberPassword === null) {
    return { error: '変更するパスワードを入力してください。' };
  }
  if (adminPassword !== null && (adminPassword.length < 4 || adminPassword.length > 256)) {
    return { error: '管理者パスワードは4〜256文字で入力してください。' };
  }
  if (memberPassword !== null && (memberPassword.length < 4 || memberPassword.length > 256)) {
    return { error: '部員用パスワードは4〜256文字で入力してください。' };
  }

  const tenant = await db.prepare('SELECT id FROM platform_tenants WHERE id = ?')
    .bind(tenantId).first();
  if (!tenant) return { error: 'クラブが見つかりません。', status: 404 };

  const statements = [];
  if (adminPassword !== null) {
    const credentials = await hashPassword(adminPassword);
    statements.push(db.prepare(
      `UPDATE platform_tenants
       SET admin_salt = ?, admin_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(credentials.salt, credentials.hash, tenantId));
    statements.push(db.prepare('DELETE FROM tenant_sessions WHERE tenant_id = ? AND role = ?')
      .bind(tenantId, 'admin'));
  }
  if (memberPassword !== null) {
    const credentials = await hashPassword(memberPassword);
    statements.push(db.prepare(
      `UPDATE platform_tenants
       SET member_salt = ?, member_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(credentials.salt, credentials.hash, tenantId));
    statements.push(db.prepare('DELETE FROM tenant_sessions WHERE tenant_id = ? AND role = ?')
      .bind(tenantId, 'member'));
  }
  await db.batch(statements);
  return { success: true };
}

async function isPlatformSessionValid(request, db) {
  const token = (request.headers.get('Authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return false;
  const session = await db.prepare(
    'SELECT token_hash FROM platform_sessions WHERE token_hash = ? AND expires_at > ?'
  ).bind(await hashSessionToken(token), new Date().toISOString()).first();
  return Boolean(session);
}

async function getTenantOverview(db) {
  const [tenantRows, settingRows, viewRows, workRows] = await Promise.all([
    db.prepare(
      `SELECT id, slug, name, is_active, created_at, updated_at,
              CASE WHEN admin_hash <> '' THEN 1 ELSE 0 END AS admin_password_configured,
              CASE WHEN member_hash <> '' THEN 1 ELSE 0 END AS member_password_configured
       FROM platform_tenants ORDER BY created_at ASC`
    ).all(),
    db.prepare(
      `SELECT tenant_id, key, value FROM settings
       WHERE key IN ('site_name', 'site_subtitle', 'site_main_color')`
    ).all(),
    db.prepare(
      `SELECT tenant_id, COALESCE(SUM(count), 0) AS total, MAX(view_date) AS last_view
       FROM page_views GROUP BY tenant_id`
    ).all(),
    db.prepare('SELECT tenant_id, COUNT(*) AS total FROM works GROUP BY tenant_id').all(),
  ]);
  const currentJstHour = new Date(Date.now() + 9 * 60 * 60 * 1000);
  currentJstHour.setUTCMinutes(0, 0, 0);
  const recentBuckets = Array.from({ length: 24 }, (_, index) => {
    const bucket = new Date(currentJstHour.getTime() - (23 - index) * 60 * 60 * 1000);
    return `${bucket.toISOString().slice(0, 10)}:${bucket.getUTCHours()}`;
  });
  const firstRecentDate = recentBuckets[0].split(':')[0];
  const lastRecentDate = recentBuckets[recentBuckets.length - 1].split(':')[0];
  const recentViewRows = await db.prepare(
    `SELECT tenant_id, view_date, hour, count FROM page_views
     WHERE view_date BETWEEN ? AND ?`
  ).bind(firstRecentDate, lastRecentDate).all();
  const settingsByTenant = new Map();
  for (const row of settingRows.results || []) {
    const settings = settingsByTenant.get(row.tenant_id) || {};
    settings[row.key] = row.value;
    settingsByTenant.set(row.tenant_id, settings);
  }
  const viewsByTenant = new Map((viewRows.results || []).map((row) => [row.tenant_id, row]));
  const worksByTenant = new Map((workRows.results || []).map((row) => [row.tenant_id, row]));
  const recentViewsByTenant = new Map();
  const recentHourlyByTenant = new Map();
  for (const row of recentViewRows.results || []) {
    const bucketIndex = recentBuckets.indexOf(`${row.view_date}:${row.hour}`);
    if (bucketIndex < 0) continue;
    recentViewsByTenant.set(
      row.tenant_id,
      (recentViewsByTenant.get(row.tenant_id) || 0) + Number(row.count || 0)
    );
    const hourly = recentHourlyByTenant.get(row.tenant_id) || Array(24).fill(0);
    hourly[bucketIndex] = Number(row.count || 0);
    recentHourlyByTenant.set(row.tenant_id, hourly);
  }
  const tenants = (tenantRows.results || []).map((row) => {
    const siteSettings = settingsByTenant.get(row.id) || {};
    const views = viewsByTenant.get(row.id);
    const works = worksByTenant.get(row.id);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      is_default: row.id === DEFAULT_TENANT_ID,
      is_active: Number(row.is_active),
      created_at: row.created_at,
      updated_at: row.updated_at,
      site_name: siteSettings.site_name || row.name,
      site_subtitle: siteSettings.site_subtitle || '',
      site_main_color: siteSettings.site_main_color || '#0ea5e9',
      total_views: Number(views?.total || 0),
      recent_views: recentViewsByTenant.get(row.id) || 0,
      recent_hourly: recentHourlyByTenant.get(row.id) || Array(24).fill(0),
      recent_hour_labels: recentBuckets.map((bucket) => Number(bucket.split(':')[1])),
      last_view: views?.last_view || '',
      works_count: Number(works?.total || 0),
      admin_password_configured: Number(row.admin_password_configured) === 1,
      member_password_configured: Number(row.member_password_configured) === 1,
    };
  });
  return {
    tenants,
    summary: {
      total: tenants.length,
      active: tenants.filter((tenant) => tenant.is_active === 1).length,
      totalViews: tenants.reduce((sum, tenant) => sum + tenant.total_views, 0),
      recentViews: tenants.reduce((sum, tenant) => sum + tenant.recent_views, 0),
      totalWorks: tenants.reduce((sum, tenant) => sum + tenant.works_count, 0),
    },
  };
}

const PLATFORM_BACKUP_EXCLUDED_TABLES = new Set([
  'platform_sessions',
  'tenant_sessions',
  'settings__tenant_migration',
  'page_views__tenant_migration',
]);

const PLATFORM_BACKUP_OPTIONAL_TABLES = new Set([
  'platform_message_threads',
  'platform_messages',
  'platform_settings',
]);

async function getPlatformMessageThreads(db, tenantId, viewerRole) {
  const tenantFilter = tenantId ? 'WHERE t.tenant_id = ?' : '';
  const unreadColumn = viewerRole === 'admin'
    ? 'admin_last_read_message_id'
    : 'superadmin_last_read_message_id';
  const bind = tenantId ? [tenantId] : [];
  const result = await db.prepare(
    `SELECT t.id, t.tenant_id, t.subject, t.created_at, t.updated_at,
            (SELECT m.sender_role FROM platform_messages m
             WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_sender_role,
            (SELECT m.body_html FROM platform_messages m
             WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_body_html,
            (SELECT m.created_at FROM platform_messages m
             WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_message_at,
            (SELECT COUNT(*) FROM platform_messages unread
             WHERE unread.thread_id = t.id
               AND unread.sender_role != ?
               AND unread.id > t.${unreadColumn}
            ) AS unread_count
     FROM platform_message_threads t
     ${tenantFilter}
     ORDER BY t.updated_at DESC, t.id DESC`
  ).bind(viewerRole, ...bind).all();
  return (result.results || []).map((thread) => ({
    ...thread,
    unread_count: Number(thread.unread_count || 0),
    preview: plainTextFromHtml(thread.last_body_html || '').slice(0, 180),
  }));
}

function plainTextFromHtml(rawHtml) {
  return String(rawHtml || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function getPlatformBackupTables(db) {
  const result = await db.prepare(
    `SELECT name, sql FROM sqlite_master
     WHERE type = 'table'
       AND name NOT LIKE 'sqlite_%'
       AND name NOT LIKE '_cf_%'
     ORDER BY name ASC`
  ).all();
  const tables = [];
  for (const row of result.results || []) {
    const name = String(row.name);
    if (PLATFORM_BACKUP_EXCLUDED_TABLES.has(name)) continue;
    const columnsResult = await db.prepare(`PRAGMA table_info("${name}")`).all();
    tables.push({
      name,
      schema: row.sql,
      columns: (columnsResult.results || []).map((column) => String(column.name)),
    });
  }
  return tables;
}

async function createPlatformBackup(db, exportedAt) {
  const tables = await getPlatformBackupTables(db);
  const rowsByTable = {};
  let totalRows = 0;
  for (const table of tables) {
    const result = await db.prepare(`SELECT * FROM "${table.name}"`).all();
    const rows = result.results || [];
    totalRows += rows.length;
    if (totalRows > 50000) {
      throw new Error('全サイトのバックアップ対象が50,000件を超えています。');
    }
    rowsByTable[table.name] = {
      columns: table.columns,
      schema: table.schema,
      rows: rows.map((row) =>
        Object.fromEntries(table.columns.map((column) => [column, row[column] ?? null]))
      ),
    };
  }
  return {
    format: 'it-club-platform-backup',
    version: 1,
    exportedAt,
    tables: rowsByTable,
  };
}

async function validatePlatformBackup(db, backup) {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup) ||
      backup.format !== 'it-club-platform-backup' || backup.version !== 1 ||
      !backup.tables || typeof backup.tables !== 'object' || Array.isArray(backup.tables)) {
    return '対応していない全サイトバックアップ形式です。';
  }
  const currentTables = await getPlatformBackupTables(db);
  const currentByName = new Map(currentTables.map((table) => [table.name, table]));
  const backupNames = Object.keys(backup.tables).sort();
  const requiredNames = currentTables
    .map((table) => table.name)
    .filter((name) => !PLATFORM_BACKUP_OPTIONAL_TABLES.has(name))
    .sort();
  const hasMessageThreads = Object.prototype.hasOwnProperty.call(
    backup.tables,
    'platform_message_threads'
  );
  const hasMessages = Object.prototype.hasOwnProperty.call(backup.tables, 'platform_messages');
  if (requiredNames.some((name) => !Object.prototype.hasOwnProperty.call(backup.tables, name)) ||
      backupNames.some((name) => !currentByName.has(name)) ||
      hasMessageThreads !== hasMessages) {
    return 'バックアップ時と現在のデータベース構成が異なります。同じバージョンの環境で復元してください。';
  }
  if (!backup.tables.platform_tenants) return 'クラブ情報を含まないバックアップは復元できません。';

  let totalRows = 0;
  for (const tableName of backupNames) {
    const tableData = backup.tables[tableName];
    const currentTable = currentByName.get(tableName);
    if (!tableData || typeof tableData !== 'object' ||
        !Array.isArray(tableData.columns) || !Array.isArray(tableData.rows) ||
        tableData.columns.length !== currentTable.columns.length ||
        tableData.columns.some((column, index) => column !== currentTable.columns[index])) {
      return `テーブル「${tableName}」の構造が一致しません。`;
    }
    totalRows += tableData.rows.length;
    if (totalRows > 50000) return '復元できる全レコード数は50,000件までです。';
    for (const row of tableData.rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row) ||
          currentTable.columns.some((column) =>
            !Object.prototype.hasOwnProperty.call(row, column) ||
            (row[column] !== null && !['string', 'number', 'boolean'].includes(typeof row[column]))
          )) {
        return `テーブル「${tableName}」に不正な行データがあります。`;
      }
    }
  }
  return '';
}

async function restorePlatformBackup(db, backup) {
  const tables = await getPlatformBackupTables(db);
  const deletes = tables.map((table) => db.prepare(`DELETE FROM "${table.name}"`));
  deletes.push(db.prepare('DELETE FROM tenant_sessions'));
  await db.batch(deletes);

  for (const table of tables) {
    const rows = backup.tables[table.name]?.rows || [];
    if (!rows.length) continue;
    const columns = table.columns.map((column) => `"${column}"`).join(', ');
    const placeholders = `(${table.columns.map(() => '?').join(', ')})`;
    const statements = rows.map((row) =>
      db.prepare(`INSERT INTO "${table.name}" (${columns}) VALUES ${placeholders}`)
        .bind(...table.columns.map((column) => row[column]))
    );
    for (let offset = 0; offset < statements.length; offset += 100) {
      await db.batch(statements.slice(offset, offset + 100));
    }
  }
}

export async function sanitizeNoticeHtml(rawHtml) {
  const allowedTags = new Set([
    'B', 'STRONG', 'I', 'EM', 'U', 'S', 'H2', 'H3', 'H4', 'HR', 'BR', 'P', 'DIV',
    'SPAN', 'UL', 'OL', 'LI', 'A', 'IMG', 'IFRAME', 'BLOCKQUOTE', 'CODE', 'PRE',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
  ]);
  const sanitizedResponse = new HTMLRewriter()
    .on('*', {
      element(element) {
        const tag = element.tagName.toUpperCase();
        if (!allowedTags.has(tag)) {
          element.removeAndKeepContent();
          return;
        }
        const href = element.getAttribute('href') || '';
        const src = element.getAttribute('src') || '';
        const alt = element.getAttribute('alt') || '画像';
        for (const attributeName of Object.keys(element.attributes || {})) {
          element.removeAttribute(attributeName);
        }
        if (tag === 'A' && /^https?:\/\//i.test(href)) {
          element.setAttribute('href', href);
          element.setAttribute('target', '_blank');
          element.setAttribute('rel', 'noopener noreferrer');
        } else if (tag === 'IMG' &&
            (/^https:\/\//i.test(src) || /^\/api\/blog\/media\/\d+$/.test(src))) {
          element.setAttribute('src', src);
          element.setAttribute('alt', alt.slice(0, 250));
          element.setAttribute('loading', 'lazy');
        } else if (tag === 'IFRAME' && /^https:\/\//i.test(src)) {
          element.setAttribute('src', src);
          element.setAttribute('sandbox', 'allow-scripts');
          element.setAttribute('loading', 'lazy');
          element.setAttribute('frameborder', '0');
          element.setAttribute('allowfullscreen', 'true');
        } else if (tag === 'IMG' || tag === 'IFRAME') {
          element.remove();
        }
      },
    })
    .transform(new Response(`<div data-platform-notice-root>${rawHtml}</div>`));
  const html = await sanitizedResponse.text();
  return html.replace(/^<div data-platform-notice-root>/, '').replace(/<\/div>$/, '');
}

function cleanName(value) {
  return String(value || '').trim().slice(0, 100);
}

function cleanSlug(value) {
  return String(value || '').trim().toLowerCase();
}

function validateTenantInput(name, slug, adminPassword, memberPassword) {
  return validateNameAndSlug(name, slug) ||
    (adminPassword.length < 4 || adminPassword.length > 256
      ? '管理者パスワードは4〜256文字で入力してください。'
      : '') ||
    (memberPassword.length < 4 || memberPassword.length > 256
      ? '部員用パスワードは4〜256文字で入力してください。'
      : '');
}

function validateNameAndSlug(name, slug, allowDefault = false) {
  if (!name || name.length > 100) return 'クラブ名は1〜100文字で入力してください。';
  if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)) {
    return 'URL用クラブ名は半角英小文字・数字・ハイフンで1〜40文字にしてください。';
  }
  if (RESERVED_SLUGS.has(slug) && !(allowDefault && slug === DEFAULT_TENANT_ID)) {
    return 'このURL名はシステムで予約されています。';
  }
  return '';
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch (_) {
    return null;
  }
}

function sessionExpiry() {
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + SESSION_DAYS);
  return expiry.toISOString();
}
