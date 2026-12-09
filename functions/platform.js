import {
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
    const isActive = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;
    const validation = validateNameAndSlug(name, slug, tenantMatch[1] === DEFAULT_TENANT_ID);
    if (validation) return json({ message: validation }, 400);

    try {
      const currentTenant = await db.prepare('SELECT name FROM platform_tenants WHERE id = ?')
        .bind(tenantMatch[1]).first();
      if (!currentTenant) return json({ message: 'クラブが見つかりません。' }, 404);
      const currentSiteName = await db.prepare(
        'SELECT value FROM settings WHERE tenant_id = ? AND key = ?'
      ).bind(tenantMatch[1], 'site_name').first();
      const statements = [db.prepare(
        `UPDATE platform_tenants
         SET name = ?, slug = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).bind(name, slug, tenantMatch[1] === DEFAULT_TENANT_ID ? 1 : isActive, tenantMatch[1])];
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
  for (const password of [adminPassword, memberPassword]) {
    if (password !== null && (password.length < 8 || password.length > 256)) {
      return { error: 'パスワードは8〜256文字で入力してください。' };
    }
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
  const settingsByTenant = new Map();
  for (const row of settingRows.results || []) {
    const settings = settingsByTenant.get(row.tenant_id) || {};
    settings[row.key] = row.value;
    settingsByTenant.set(row.tenant_id, settings);
  }
  const viewsByTenant = new Map((viewRows.results || []).map((row) => [row.tenant_id, row]));
  const worksByTenant = new Map((workRows.results || []).map((row) => [row.tenant_id, row]));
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
      totalWorks: tenants.reduce((sum, tenant) => sum + tenant.works_count, 0),
    },
  };
}

function cleanName(value) {
  return String(value || '').trim().slice(0, 100);
}

function cleanSlug(value) {
  return String(value || '').trim().toLowerCase();
}

function validateTenantInput(name, slug, adminPassword, memberPassword) {
  return validateNameAndSlug(name, slug) ||
    (adminPassword.length < 8 || adminPassword.length > 256
      ? '管理者パスワードは8〜256文字で入力してください。'
      : '') ||
    (memberPassword.length < 8 || memberPassword.length > 256
      ? '部員用パスワードは8〜256文字で入力してください。'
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
