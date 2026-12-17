export const DEFAULT_TENANT_ID = 'default';
export const APP_VERSION = '1.0.0';

export const TENANT_DATA_TABLES = [
  'settings',
  'announcements',
  'works',
  'forms',
  'drive_requests',
  'page_views',
  'work_attributes',
  'work_requests',
  'sns_links',
  'bio_links',
  'calendar_sources',
  'calendar_events',
  'surveys',
  'blog_media',
  'blog_posts',
];

export const PLATFORM_TABLES = [
  'platform_tenants',
  'platform_sessions',
  'tenant_sessions',
  'platform_access_tickets',
  'platform_access_sessions',
  'tenant_access_logs',
  'platform_admin_notices',
  'platform_notice_targets',
  'platform_message_threads',
  'platform_messages',
];

const PASSWORD_HASH_ITERATIONS = 100000;

let platformSchemaPromise = null;
let tenantDataSchemaPromise = null;

export async function ensurePlatformSchema(db) {
  if (!platformSchemaPromise) {
    platformSchemaPromise = (async () => {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_tenants (
          id TEXT PRIMARY KEY,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 1,
          admin_salt TEXT DEFAULT '',
          admin_hash TEXT DEFAULT '',
          member_salt TEXT DEFAULT '',
          member_hash TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_sessions (
          token_hash TEXT PRIMARY KEY,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS tenant_sessions (
          token_hash TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          role TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_access_tickets (
          token_hash TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          target TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          consumed_at TEXT DEFAULT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_access_sessions (
          token_hash TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL,
          target TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS tenant_access_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          tenant_id TEXT NOT NULL,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          target TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        'CREATE INDEX IF NOT EXISTS idx_tenant_access_logs_tenant_created ON tenant_access_logs (tenant_id, id DESC)'
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_admin_notices (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          content_html TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_notice_targets (
          notice_id INTEGER NOT NULL,
          tenant_id TEXT NOT NULL,
          dismissed_at TEXT DEFAULT NULL,
          PRIMARY KEY (notice_id, tenant_id)
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_message_threads (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          tenant_id TEXT NOT NULL,
          subject TEXT NOT NULL,
          admin_last_read_message_id INTEGER NOT NULL DEFAULT 0,
          superadmin_last_read_message_id INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS platform_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          thread_id INTEGER NOT NULL,
          tenant_id TEXT NOT NULL,
          sender_role TEXT NOT NULL CHECK (sender_role IN ('admin', 'superadmin')),
          body_html TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      ).run();
      await ensurePlatformTableColumns(db, 'platform_message_threads', {
        tenant_id: "TEXT NOT NULL DEFAULT 'default'",
        admin_last_read_message_id: 'INTEGER NOT NULL DEFAULT 0',
        superadmin_last_read_message_id: 'INTEGER NOT NULL DEFAULT 0',
      });
      await ensurePlatformTableColumns(db, 'platform_messages', {
        tenant_id: "TEXT NOT NULL DEFAULT 'default'",
      });
      await db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_platform_message_threads_tenant_updated
         ON platform_message_threads (tenant_id, updated_at DESC)`
      ).run();
      await db.prepare(
        `CREATE INDEX IF NOT EXISTS idx_platform_messages_thread_created
         ON platform_messages (thread_id, created_at ASC, id ASC)`
      ).run();
      await db.prepare(
        `INSERT OR IGNORE INTO platform_tenants (id, slug, name, is_active)
         VALUES (?, ?, ?, 1)`
      ).bind(DEFAULT_TENANT_ID, DEFAULT_TENANT_ID, '情報技術部').run();
    })();
  }

  try {
    await platformSchemaPromise;
  } catch (error) {
    platformSchemaPromise = null;
    throw error;
  }
}

async function ensurePlatformTableColumns(db, table, definitions) {
  const columns = await db.prepare(`PRAGMA table_info("${table}")`).all();
  const existing = new Set((columns.results || []).map((column) => column.name));
  for (const [name, definition] of Object.entries(definitions)) {
    if (!existing.has(name)) {
      await db.prepare(`ALTER TABLE "${table}" ADD COLUMN "${name}" ${definition}`).run();
    }
  }
}

export async function ensureTenantDataSchema(db) {
  if (!tenantDataSchemaPromise) {
    tenantDataSchemaPromise = (async () => {
      const tableRows = await db.prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'table'
           AND name NOT LIKE 'sqlite_%'
           AND name NOT LIKE '_cf_%'
           AND name NOT IN ('platform_tenants', 'platform_sessions', 'tenant_sessions',
                            'platform_admin_notices', 'platform_notice_targets',
                            'platform_message_threads', 'platform_messages',
                            'settings__tenant_migration', 'page_views__tenant_migration')`
      ).all();
      const existingTables = new Set(
        (tableRows.results || [])
          .map((row) => String(row.name))
          .filter((name) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
      );

      if (existingTables.has('settings')) {
        await migrateSettingsTable(db);
      }
      if (existingTables.has('page_views')) {
        await migratePageViewsTable(db);
      }

      for (const table of TENANT_DATA_TABLES) {
        if (!existingTables.has(table) || table === 'settings' || table === 'page_views') continue;
        const columns = await db.prepare(`PRAGMA table_info("${table}")`).all();
        if (!(columns.results || []).some((column) => column.name === 'tenant_id')) {
          await db.prepare(
            `ALTER TABLE "${table}" ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'default'`
          ).run();
        }
      }

      for (const table of existingTables) {
        if (table === 'settings' || table === 'page_views') continue;
        const columns = await db.prepare(`PRAGMA table_info("${table}")`).all();
        if (!(columns.results || []).some((column) => column.name === 'tenant_id')) {
          await db.prepare(
            `ALTER TABLE "${table}" ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'default'`
          ).run();
        }
      }

      for (const table of existingTables) {
        const safeIndex = table.replace(/[^A-Za-z0-9_]/g, '_');
        await db.prepare(
          `CREATE INDEX IF NOT EXISTS "idx_${safeIndex}_tenant_id" ON "${table}" (tenant_id)`
        ).run();
      }
      return existingTables;
    })();
  }

  try {
    return await tenantDataSchemaPromise;
  } catch (error) {
    tenantDataSchemaPromise = null;
    throw error;
  }
}

async function migrateSettingsTable(db) {
  const info = await db.prepare('PRAGMA table_info("settings")').all();
  const columns = info.results || [];
  const createSql = await db.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'settings'"
  ).first();
  if (!columns.some((column) => column.name === 'key') ||
      !columns.some((column) => column.name === 'value')) {
    throw new Error('settings table must contain key and value columns before tenant migration');
  }

  const tenantColumn = columns.find((column) => column.name === 'tenant_id');
  const hasCompositeKey =
    /PRIMARY\s+KEY\s*\(\s*["`\[]?tenant_id["`\]]?\s*,\s*["`\[]?key["`\]]?\s*\)/i.test(
      createSql?.sql || ''
    );
  if (tenantColumn && hasCompositeKey) return;

  const dataColumns = columns.filter((column) => column.name !== 'tenant_id');
  const definitions = [
    `"tenant_id" TEXT NOT NULL DEFAULT 'default'`,
    ...dataColumns.map((column) => columnDefinition(column)),
    'PRIMARY KEY (tenant_id, key)',
  ];
  const tenantValue = tenantColumn ? '"tenant_id"' : "'default'";
  const copyColumns = ['tenant_id', ...dataColumns.map((column) => column.name)];
  const quotedColumns = copyColumns.map(quoteIdentifier).join(', ');
  const selectedColumns = [tenantValue, ...dataColumns.map((column) => quoteIdentifier(column.name))].join(', ');

  await db.batch([
    db.prepare('DROP TABLE IF EXISTS settings__tenant_migration'),
    db.prepare(`CREATE TABLE settings__tenant_migration (${definitions.join(', ')})`),
    db.prepare(
      `INSERT OR REPLACE INTO settings__tenant_migration (${quotedColumns})
       SELECT ${selectedColumns} FROM settings`
    ),
    db.prepare('DROP TABLE settings'),
    db.prepare('ALTER TABLE settings__tenant_migration RENAME TO settings'),
  ]);
}

async function migratePageViewsTable(db) {
  const info = await db.prepare('PRAGMA table_info("page_views")').all();
  const columns = info.results || [];
  const createSql = await db.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'page_views'"
  ).first();
  const hasColumns = ['view_date', 'hour', 'count'].every((name) =>
    columns.some((column) => column.name === name)
  );
  if (!hasColumns) {
    throw new Error('page_views table has an unsupported schema');
  }

  const hasTenantKey =
    /PRIMARY\s+KEY\s*\(\s*["`\[]?tenant_id["`\]]?\s*,\s*["`\[]?view_date["`\]]?\s*,\s*["`\[]?hour["`\]]?\s*\)/i.test(
      createSql?.sql || ''
    );
  if (columns.some((column) => column.name === 'tenant_id') && hasTenantKey) return;
  const tenantColumn = columns.some((column) => column.name === 'tenant_id');
  const tenantValue = tenantColumn ? '"tenant_id"' : "'default'";

  await db.batch([
    db.prepare('DROP TABLE IF EXISTS page_views__tenant_migration'),
    db.prepare(
      `CREATE TABLE page_views__tenant_migration (
        tenant_id TEXT NOT NULL DEFAULT 'default',
        view_date TEXT NOT NULL,
        hour INTEGER NOT NULL,
        count INTEGER DEFAULT 0,
        PRIMARY KEY (tenant_id, view_date, hour)
      )`
    ),
    db.prepare(
      `INSERT OR REPLACE INTO page_views__tenant_migration (tenant_id, view_date, hour, count)
       SELECT ${tenantValue}, view_date, hour, count FROM page_views`
    ),
    db.prepare('DROP TABLE page_views'),
    db.prepare('ALTER TABLE page_views__tenant_migration RENAME TO page_views'),
  ]);
}

export function createTenantDatabase(db, tenantId, tenantTables = TENANT_DATA_TABLES) {
  const tenant = quoteSqlString(tenantId);
  const scopedTables = tenantTables instanceof Set ? tenantTables : new Set(tenantTables);
  return {
    prepare(sql) {
      const sourceSql = String(sql);
      const prepared = db.prepare(scopeTenantSql(sourceSql, tenantId, tenant, scopedTables));
      const tenantBindIndexes = findTenantInsertBindIndexes(sourceSql, scopedTables);
      if (!tenantBindIndexes.length) return prepared;
      return {
        bind(...values) {
          for (const index of tenantBindIndexes) {
            if (index < values.length) values[index] = tenantId;
          }
          return prepared.bind(...values);
        },
      };
    },
    batch(statements) {
      return db.batch(statements);
    },
    exec(sql) {
      return db.exec(scopeTenantSql(String(sql), tenantId, tenant, scopedTables));
    },
  };
}

function scopeTenantSql(sql, tenantId, quotedTenant, scopedTables) {
  const trimmed = sql.trimStart();
  if (/^(?:PRAGMA|EXPLAIN)\b/i.test(trimmed)) return sql;

  const insertMatch = trimmed.match(
    /^(INSERT(?:\s+OR\s+\w+)?\s+INTO\s+)(?:(?:main)\.)?([`"\[]?[\w]+[`"\]]?)\s*\(([\s\S]*?)\)\s*VALUES\b/i
  );
  if (insertMatch) {
    const table = unquoteIdentifier(insertMatch[2]);
    if (scopedTables.has(table)) {
      return scopeTenantInsert(sql, insertMatch, table, quotedTenant);
    }
  }

  const createMatch = trimmed.match(
    /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:(?:main)\.)?([`"\[]?[\w]+[`"\]]?)\s*\(/i
  );
  if (createMatch) {
    const table = unquoteIdentifier(createMatch[1]);
    if (scopedTables.has(table)) {
      return addTenantColumnToCreate(sql, createMatch, table);
    }
  }

  const updateMatch = trimmed.match(
    /^UPDATE\s+(?:OR\s+\w+\s+)?(?:(?:main)\.)?([`"\[]?[\w]+[`"\]]?)(?![A-Za-z0-9_])/i
  );
  if (updateMatch && scopedTables.has(unquoteIdentifier(updateMatch[1]))) {
    return addTenantPredicate(sql, quotedTenant);
  }

  const deleteMatch = trimmed.match(
    /^DELETE\s+FROM\s+(?:(?:main)\.)?([`"\[]?[\w]+[`"\]]?)(?![A-Za-z0-9_])/i
  );
  if (deleteMatch && scopedTables.has(unquoteIdentifier(deleteMatch[1]))) {
    return addTenantPredicate(sql, quotedTenant);
  }

  return sql.replace(
    /\b(FROM|JOIN)\s+([`"\[]?[\w]+[`"\]]?)(?:\s+(?:AS\s+)?((?!(?:WHERE|ON|LEFT|RIGHT|INNER|OUTER|FULL|CROSS|ORDER|GROUP|LIMIT|OFFSET|UNION|JOIN|HAVING)\b)[A-Za-z_]\w*))?/gi,
    (match, keyword, rawTable, rawAlias) => {
      const table = unquoteIdentifier(rawTable);
      if (!scopedTables.has(table)) return match;
      const hasAlias = rawAlias && !SQL_KEYWORDS.has(rawAlias.toUpperCase());
      const alias = hasAlias ? rawAlias : table;
      const trailingKeyword = rawAlias && !hasAlias ? ` ${rawAlias}` : '';
      return `${keyword} (SELECT * FROM "${table}" WHERE tenant_id = ${quotedTenant}) AS "${alias}"${trailingKeyword}`;
    }
  );
}

const SQL_KEYWORDS = new Set([
  'WHERE', 'ON', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS',
  'ORDER', 'GROUP', 'LIMIT', 'OFFSET', 'UNION', 'JOIN', 'HAVING',
]);

function scopeTenantInsert(sql, match, table, quotedTenant) {
  const leadingLength = sql.length - sql.trimStart().length;
  const prefixLength = leadingLength + match[1].length + match[2].length + 2;
  const columnsEnd = sql.indexOf(')', prefixLength);
  const valuesKeywordEnd = sql.toUpperCase().indexOf('VALUES', columnsEnd) + 'VALUES'.length;
  if (columnsEnd < 0 || valuesKeywordEnd < 'VALUES'.length) {
    throw new Error(`Unable to scope INSERT statement for ${table}`);
  }

  const columnText = sql.slice(prefixLength, columnsEnd);
  const columns = splitTopLevel(columnText).map((column) => column.trim());
  const tenantColumnIndex = columns.findIndex(
    (column) => unquoteIdentifier(column).toLowerCase() === 'tenant_id'
  );
  if (tenantColumnIndex < 0) columns.push('tenant_id');

  const valuesText = sql.slice(valuesKeywordEnd);
  const scopedValues = transformValueTuples(valuesText, (tuple) => {
    const values = splitTopLevel(tuple);
    if (tenantColumnIndex >= 0) {
      if (values[tenantColumnIndex].trim() !== '?') {
        values[tenantColumnIndex] = quotedTenant;
      }
    } else {
      values.push(quotedTenant);
    }
    return values.join(', ');
  });

  let result =
    sql.slice(0, prefixLength) +
    columns.join(', ') +
    sql.slice(columnsEnd, valuesKeywordEnd) +
    scopedValues;

  if (table === 'settings') {
    result = result.replace(/\bON\s+CONFLICT\s*\(\s*key\s*\)/i, 'ON CONFLICT (tenant_id, key)');
  } else if (table === 'page_views') {
    result = result.replace(
      /\bON\s+CONFLICT\s*\(\s*view_date\s*,\s*hour\s*\)/i,
      'ON CONFLICT (tenant_id, view_date, hour)'
    );
  }

  return result;
}

function findTenantInsertBindIndexes(sql, scopedTables) {
  const trimmed = sql.trimStart();
  const match = trimmed.match(
    /^(INSERT(?:\s+OR\s+\w+)?\s+INTO\s+)(?:(?:main)\.)?([`"\[]?[\w]+[`"\]]?)\s*\(([\s\S]*?)\)\s*VALUES\b/i
  );
  if (!match || !scopedTables.has(unquoteIdentifier(match[2]))) return [];
  const columns = splitTopLevel(match[3]).map((column) => unquoteIdentifier(column.trim()).toLowerCase());
  const tenantColumnIndex = columns.indexOf('tenant_id');
  if (tenantColumnIndex < 0) return [];

  const leadingLength = sql.length - trimmed.length;
  const prefixLength = leadingLength + match[1].length + match[2].length + 2;
  const columnsEnd = sql.indexOf(')', prefixLength);
  const valuesKeywordEnd = sql.toUpperCase().indexOf('VALUES', columnsEnd) + 'VALUES'.length;
  if (columnsEnd < 0 || valuesKeywordEnd < 'VALUES'.length) return [];

  let parameterIndex = countSqlParameters(sql.slice(0, valuesKeywordEnd));
  const indexes = [];
  transformValueTuples(sql.slice(valuesKeywordEnd), (tuple) => {
    const values = splitTopLevel(tuple);
    for (let index = 0; index < values.length; index++) {
      if (index === tenantColumnIndex && values[index].trim() === '?') {
        indexes.push(parameterIndex);
      }
      parameterIndex += countSqlParameters(values[index]);
    }
    return tuple;
  });
  return indexes;
}

function countSqlParameters(sql) {
  let count = 0;
  let quote = '';
  for (let index = 0; index < sql.length; index++) {
    const character = sql[index];
    if (quote) {
      if (character === quote) {
        if (sql[index + 1] === quote) index++;
        else quote = '';
      }
      continue;
    }
    if (character === "'" || character === '"' || character === '`') quote = character;
    else if (character === '?') count++;
  }
  return count;
}

function addTenantColumnToCreate(sql, match, table) {
  const openIndex = sql.indexOf('(', sql.length - sql.trimStart().length + match[0].length - 1);
  if (openIndex < 0) return sql;
  const closeIndex = findMatchingParen(sql, openIndex);
  if (closeIndex < 0) return sql;
  const definition = sql.slice(openIndex + 1, closeIndex);
  if (/\btenant_id\b/i.test(definition)) {
    if (table === 'page_views') {
      return sql.replace(
        /PRIMARY\s+KEY\s*\(\s*view_date\s*,\s*hour\s*\)/i,
        'PRIMARY KEY (tenant_id, view_date, hour)'
      );
    }
    return sql;
  }
  const key = table === 'page_views'
    ? 'PRIMARY KEY (tenant_id, view_date, hour)'
    : null;
  let updatedDefinition = `tenant_id TEXT NOT NULL DEFAULT 'default',\n      ${definition.trim()}`;
  if (table === 'page_views') {
    updatedDefinition = updatedDefinition.replace(
      /PRIMARY\s+KEY\s*\(\s*view_date\s*,\s*hour\s*\)/i,
      'PRIMARY KEY (tenant_id, view_date, hour)'
    );
  }
  if (key && !updatedDefinition.includes(key)) {
    throw new Error('Unable to create tenant-scoped page_views table');
  }
  return sql.slice(0, openIndex + 1) + updatedDefinition + sql.slice(closeIndex);
}

function addTenantPredicate(sql, quotedTenant) {
  const whereMatch = /\bWHERE\b/i.exec(sql);
  if (!whereMatch) return `${sql} WHERE tenant_id = ${quotedTenant}`;
  const whereStart = whereMatch.index + whereMatch[0].length;
  const suffixMatch = /\b(ORDER\s+BY|GROUP\s+BY|LIMIT|RETURNING)\b/i.exec(sql.slice(whereStart));
  const conditionEnd = suffixMatch ? whereStart + suffixMatch.index : sql.length;
  const condition = sql.slice(whereStart, conditionEnd).trim();
  return `${sql.slice(0, whereStart)} (${condition}) AND tenant_id = ${quotedTenant} ${sql.slice(conditionEnd)}`.trimEnd();
}

function transformValueTuples(valuesText, transform) {
  let result = '';
  let index = 0;
  while (index < valuesText.length) {
    while (index < valuesText.length && /\s/.test(valuesText[index])) {
      result += valuesText[index++];
    }
    if (valuesText[index] !== '(') {
      result += valuesText.slice(index);
      break;
    }
    const closeIndex = findMatchingParen(valuesText, index);
    if (closeIndex < 0) throw new Error('Unable to parse INSERT values');
    const tuple = valuesText.slice(index + 1, closeIndex);
    result += `(${transform(tuple)})`;
    index = closeIndex + 1;
    while (index < valuesText.length && /\s/.test(valuesText[index])) {
      result += valuesText[index++];
    }
    if (valuesText[index] === ',') {
      result += valuesText[index++];
      continue;
    }
    result += valuesText.slice(index);
    break;
  }
  return result;
}

function splitTopLevel(value) {
  const result = [];
  let start = 0;
  let depth = 0;
  let quote = '';
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if (quote) {
      if (character === quote) {
        if (value[index + 1] === quote) index++;
        else quote = '';
      }
      continue;
    }
    if (character === "'" || character === '"' || character === '`') {
      quote = character;
    } else if (character === '(') {
      depth++;
    } else if (character === ')') {
      depth--;
    } else if (character === ',' && depth === 0) {
      result.push(value.slice(start, index));
      start = index + 1;
    }
  }
  result.push(value.slice(start));
  return result;
}

function findMatchingParen(value, openIndex) {
  let depth = 0;
  let quote = '';
  for (let index = openIndex; index < value.length; index++) {
    const character = value[index];
    if (quote) {
      if (character === quote) {
        if (value[index + 1] === quote) index++;
        else quote = '';
      }
      continue;
    }
    if (character === "'" || character === '"' || character === '`') {
      quote = character;
    } else if (character === '(') {
      depth++;
    } else if (character === ')') {
      depth--;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function unquoteIdentifier(identifier) {
  return String(identifier).replace(/^[`"\[]|[`"\]]$/g, '');
}

function quoteSqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function columnDefinition(column) {
  const name = quoteIdentifier(column.name);
  const type = String(column.type || 'TEXT');
  const notNull = column.name === 'key' || Number(column.notnull) === 1;
  const defaultValue = column.dflt_value === null || column.dflt_value === undefined
    ? ''
    : ` DEFAULT ${column.dflt_value}`;
  return `${name} ${type}${notNull ? ' NOT NULL' : ''}${defaultValue}`;
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hash = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PASSWORD_HASH_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return { salt: bytesToBase64Url(salt), hash: bytesToBase64Url(new Uint8Array(hash)) };
}

export async function verifyPassword(password, saltValue, expectedHash) {
  if (!saltValue || !expectedHash) return false;
  const salt = base64UrlToBytes(saltValue);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hash = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PASSWORD_HASH_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return constantTimeEqual(bytesToBase64Url(new Uint8Array(hash)), expectedHash);
}

export function createSessionToken() {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashSessionToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

export function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  let mismatch = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index++) {
    mismatch |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return mismatch === 0;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
