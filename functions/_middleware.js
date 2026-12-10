import { DEFAULT_TENANT_ID, ensurePlatformSchema } from './tenant.js';

// functions/_middleware.js
const TENANT_DIRECTORY_PATHS = new Set([
  '/portal',
  '/portal/schedule',
  '/portal/works',
  '/portal/work',
  '/portal/blog',
  '/portal/blog-editor',
  '/portal/forms',
  '/blog',
  '/blog/post',
]);

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function adjustHexColor(hex, amount) {
  const clean = (hex || '#0ea5e9').replace('#', '');
  if (clean.length !== 6) return hex || '#0ea5e9';
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00ff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0x0000ff) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function hexToHsl(hex) {
  const clean = (hex || '#0ea5e9').replace('#', '');
  if (clean.length !== 6) return { h: 199, s: 89, l: 48 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export async function onRequest(context) {
  const { request, next, env } = context;
  const headers = new Headers(request.headers);
  const requestedTenantSlug = (headers.get('X-Portal-Tenant-Slug') || '').trim();
  headers.delete('X-Portal-Tenant');
  headers.delete('X-Portal-Tenant-Slug');
  headers.set('X-Portal-Tenant', DEFAULT_TENANT_ID);
  let routedRequest = new Request(request, { headers });
  let response = null;
  let nextCalled = false;
  let tenantId = DEFAULT_TENANT_ID;
  let tenantPrefix = '';

  try {
    const url = new URL(request.url);
    if (env && env.DB) {
      await ensurePlatformSchema(env.DB);

      const firstSegment = url.pathname.split('/')[1];
      if (firstSegment) {
        let slug = firstSegment;
        try {
          slug = decodeURIComponent(firstSegment);
        } catch (_) {}
        const tenant = await env.DB.prepare(
          'SELECT id, slug, is_active FROM platform_tenants WHERE slug = ?'
        ).bind(slug).first();
        if (tenant) {
          if (Number(tenant.is_active) !== 1) {
            return new Response('このクラブサイトは現在一時停止中です。', {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            });
          }
          tenantId = String(tenant.id);
          tenantPrefix = `/${tenant.slug}`;
          url.pathname = url.pathname.slice(tenantPrefix.length) || '/';
          if (!url.pathname.startsWith('/')) url.pathname = `/${url.pathname}`;
        }
      }

      if (!tenantPrefix && requestedTenantSlug) {
        const tenant = await env.DB.prepare(
          'SELECT id, is_active FROM platform_tenants WHERE slug = ?'
        ).bind(requestedTenantSlug).first();
        if (tenant) {
          if (Number(tenant.is_active) !== 1) {
            return new Response('このクラブサイトは現在一時停止中です。', {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            });
          }
          tenantId = String(tenant.id);
        }
      }

      if (tenantPrefix && (url.pathname === '/admin' || url.pathname === '/admin/')) {
        url.pathname = '/admin-panel.htm';
      }

      if (
        !tenantPrefix &&
        (url.pathname === '/admin' || url.pathname === '/admin/' ||
          url.pathname === '/admin.html')
      ) {
        const defaultTenant = await env.DB.prepare(
          'SELECT slug FROM platform_tenants WHERE id = ? AND is_active = 1'
        ).bind(DEFAULT_TENANT_ID).first();
        if (defaultTenant?.slug) {
          const redirectUrl = new URL(
            `/${encodeURIComponent(defaultTenant.slug)}/admin`,
            url.origin
          );
          redirectUrl.search = url.search;
          return Response.redirect(redirectUrl.toString(), 302);
        }
      }

      if (!tenantPrefix && (url.pathname === '/portal' || url.pathname.startsWith('/portal/'))) {
        const defaultTenant = await env.DB.prepare(
          'SELECT slug FROM platform_tenants WHERE id = ? AND is_active = 1'
        ).bind(DEFAULT_TENANT_ID).first();
        if (defaultTenant?.slug) {
          const portalPath = url.pathname === '/portal' ? '/portal/' : url.pathname;
          const redirectUrl = new URL(`/${encodeURIComponent(defaultTenant.slug)}${portalPath}`, url.origin);
          redirectUrl.search = url.search;
          return Response.redirect(redirectUrl.toString(), 302);
        }
      }

      if (!tenantPrefix && (url.pathname === '/' || url.pathname === '/index.html')) {
        url.pathname = '/clubs.html';
      }

      const rewrittenRequest = new Request(url.toString(), routedRequest);
      const trustedHeaders = new Headers(rewrittenRequest.headers);
      trustedHeaders.set('X-Portal-Tenant', tenantId);
      routedRequest = new Request(rewrittenRequest, { headers: trustedHeaders });
    }

    // APIや静的ファイルはそのまま返す
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/js/') ||
      url.pathname.startsWith('/css/') ||
      /\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|json|xml|txt)$/i.test(url.pathname)
    ) {
      nextCalled = true;
      return await next(routedRequest);
    }

    let s = {};
    if (env && env.DB) {
      try {
        const rows = await env.DB.prepare(
          `SELECT key, value FROM settings WHERE tenant_id = ? AND key IN (
            'direct_portal_mode', 'site_name', 'site_subtitle',
            'site_logo_mode', 'site_logo_icon', 'site_logo_image', 'site_main_color',
            'site_theme_mode', 'site_font_style', 'site_font_family', 'site_font_url',
            'site_font_url_type', 'site_font_file_family', 'site_card_style',
            'hero_bg_mode', 'hero_bg_color', 'hero_bg_color2', 'hero_bg_angle', 'hero_bg_image',
            'site_density', 'site_nav_style',
            'index_show_about', 'index_show_showcase', 'index_show_sns', 'index_show_portal_link',
            'portal_show_schedule', 'portal_show_news', 'portal_show_works', 'portal_show_drive',
            'portal_show_sns', 'portal_show_forms', 'portal_show_blog',
            'blog_enabled', 'blog_allow_member_post'
          )`
        ).bind(tenantId).all();
        for (const row of rows.results || []) {
          s[row.key] = row.value;
        }
      } catch (_) {
        // DBエラー時はデフォルト値で続行
      }
    }

    // 直接ポータル接続モードがONなら /portal/ へ移動
    if (
      (url.pathname === '/' || url.pathname === '/index.html') &&
      (s.direct_portal_mode === '1' || s.direct_portal_mode === 'true')
    ) {
      const portalUrl = new URL(`${tenantPrefix}/portal/`, url.origin);
      portalUrl.search = url.search;
      return Response.redirect(portalUrl.toString(), 302);
    }

    response = await next(routedRequest);
    nextCalled = true;
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      return response;
    }

    const siteName = (s.site_name || '').trim() || '情報技術部';
    const siteSubtitle = (s.site_subtitle || '').trim() || 'スケジュール・共有ドライブ・作品一覧';
    const mainColor = /^#[0-9A-Fa-f]{6}$/.test(s.site_main_color || '') ? s.site_main_color : '#0ea5e9';
    const lightColor = adjustHexColor(mainColor, 32);
    const deepColor = adjustHexColor(mainColor, -24);
    const hsl = hexToHsl(mainColor);
    const logoMode = s.site_logo_mode === 'image' ? 'image' : 'icon';
    const logoIcon = s.site_logo_icon || 'fa-solid fa-laptop-code';
    const logoImage = s.site_logo_image || '';
    const themeMode = ['light', 'dark', 'system'].includes(s.site_theme_mode)
      ? s.site_theme_mode
      : 'system';
    const fontStyle = ['sans', 'rounded', 'serif', 'mono'].includes(s.site_font_style)
      ? s.site_font_style
      : 'sans';
    const cardStyle = ['standard', 'sharp', 'rounded'].includes(s.site_card_style)
      ? s.site_card_style
      : 'rounded';

    const logoInnerHtml =
      logoMode === 'image' && logoImage
        ? `<img src="${escapeHtmlAttr(tenantAssetPath(logoImage, tenantPrefix))}" alt="logo" style="width: 1.35em; height: 1.35em; object-fit: cover; border-radius: 6px; vertical-align: middle;" />`
        : `<i class="${escapeHtmlAttr(logoIcon)}"></i>`;

    const brandingPayload = JSON.stringify({
      site_name: siteName,
      site_subtitle: siteSubtitle,
      site_logo_mode: logoMode,
      site_logo_icon: logoIcon,
      site_logo_image: logoImage,
      site_main_color: mainColor,
      site_theme_mode: themeMode,
      site_font_style: fontStyle,
      site_font_family: s.site_font_family || '',
      site_font_url: s.site_font_url || '',
      site_font_url_type: s.site_font_url_type || 'google',
      site_font_file_family: s.site_font_file_family || '',
      hero_bg_mode: s.hero_bg_mode || 'default',
      hero_bg_color: s.hero_bg_color || '',
      hero_bg_color2: s.hero_bg_color2 || '',
      hero_bg_angle: s.hero_bg_angle || '135',
      hero_bg_image: s.hero_bg_image || '',
      site_card_style: cardStyle,
      site_density: s.site_density || 'comfortable',
      site_nav_style: s.site_nav_style || 'glass',
      index_show_about: s.index_show_about,
      index_show_showcase: s.index_show_showcase,
      index_show_sns: s.index_show_sns,
      index_show_portal_link: s.index_show_portal_link,
      portal_show_schedule: s.portal_show_schedule,
      portal_show_news: s.portal_show_news,
      portal_show_works: s.portal_show_works,
      portal_show_drive: s.portal_show_drive,
      portal_show_sns: s.portal_show_sns,
      portal_show_forms: s.portal_show_forms,
      portal_show_blog: s.portal_show_blog,
      blog_enabled: s.blog_enabled,
      blog_allow_member_post: s.blog_allow_member_post,
    }).replace(/</g, '\\u003c');

    const injectedHeadHtml = `
      <script>window.__PORTAL_TENANT_PREFIX__ = ${JSON.stringify(tenantPrefix)};</script>
      <script>
        (() => {
          let activeRequests = 0;
          let activeInitializers = 0;
          let pageLoaded = false;
          let loaderShown = false;
          let loaderShowTimer;
          let loaderRemoveTimer;
          const isPageReady = () =>
            pageLoaded && activeRequests === 0 && activeInitializers === 0;
          const hideLoader = () => {
            if (!isPageReady()) return;
            clearTimeout(loaderShowTimer);
            const loader = document.getElementById('site-page-loader');
            if (!loader) return;
            if (!loaderShown) {
              loader.remove();
              return;
            }
            loader.classList.remove('is-visible');
            loader.classList.add('is-hidden');
            loader.setAttribute('aria-hidden', 'true');
            clearTimeout(loaderRemoveTimer);
            loaderRemoveTimer = setTimeout(() => loader.remove(), 350);
          };
          const finishInitializer = () => {
            activeInitializers = Math.max(0, activeInitializers - 1);
            hideLoader();
          };
          const addEventListener = document.addEventListener.bind(document);
          document.addEventListener = (type, listener, options) => {
            if (type !== 'DOMContentLoaded' || typeof listener !== 'function') {
              return addEventListener(type, listener, options);
            }
            return addEventListener(type, function (event) {
              activeInitializers++;
              let result;
              try {
                result = listener.call(this, event);
              } catch (error) {
                finishInitializer();
                throw error;
              }
              if (result && typeof result.then === 'function') {
                result.then(finishInitializer, (error) => {
                  finishInitializer();
                  console.error('ページの初期化に失敗しました', error);
                });
              } else {
                finishInitializer();
              }
            }, options);
          };
          const trackResponseBody = (response) => {
            for (const method of ['arrayBuffer', 'blob', 'formData', 'json', 'text']) {
              const readBody = response[method].bind(response);
              response[method] = (...args) => {
                activeRequests++;
                return readBody(...args).finally(() => {
                  activeRequests = Math.max(0, activeRequests - 1);
                  hideLoader();
                });
              };
            }
            return response;
          };
          const nativeFetch = window.fetch.bind(window);
          window.fetch = (...args) => {
            activeRequests++;
            return nativeFetch(...args).then((response) => {
              activeRequests = Math.max(0, activeRequests - 1);
              hideLoader();
              return trackResponseBody(response);
            }, (error) => {
              activeRequests = Math.max(0, activeRequests - 1);
              hideLoader();
              throw error;
            });
          };
          window.addEventListener('load', () => {
            pageLoaded = true;
            hideLoader();
          }, { once: true });
          loaderShowTimer = setTimeout(() => {
            if (isPageReady()) return;
            const loader = document.getElementById('site-page-loader');
            if (!loader) return;
            loaderShown = true;
            loader.classList.add('is-visible');
            loader.setAttribute('aria-hidden', 'false');
          }, 700);
          setTimeout(() => {
            pageLoaded = true;
            activeRequests = 0;
            activeInitializers = 0;
            hideLoader();
          }, 15000);
        })();
      </script>
      <script id="ssr-site-branding-script">
        window.__SITE_BRANDING__ = ${brandingPayload};
        try {
          localStorage.setItem('it_club_site_branding_cache', JSON.stringify(window.__SITE_BRANDING__));
        } catch (_) {}
      </script>
      <style id="ssr-site-branding-style">
        :root {
          --aqua-primary: ${mainColor} !important;
          --aqua-light: ${lightColor} !important;
          --aqua-deep: ${deepColor} !important;
          --bulma-info-h: ${hsl.h}deg !important;
          --bulma-info-s: ${hsl.s}% !important;
          --bulma-info-l: ${hsl.l}% !important;
          --bulma-link-h: ${hsl.h}deg !important;
          --bulma-link-s: ${hsl.s}% !important;
          --bulma-link-l: ${hsl.l}% !important;
        }
        html[data-site-theme="dark"] {
          color-scheme: dark;
          --bulma-scheme-main: #111827;
          --bulma-scheme-main-bis: #1f2937;
          --bulma-text: #e5e7eb;
          --bulma-text-strong: #f9fafb;
          --bulma-border: #374151;
          --site-bg: #111827;
          --site-surface: #1f2937;
          --site-text: #e5e7eb;
          --site-muted-text: #cbd5e1;
          --site-border: #4b5563;
        }
        html[data-site-theme="light"] {
          color-scheme: light;
          --bulma-scheme-main: #ffffff;
          --bulma-scheme-main-bis: #f5f7fa;
          --bulma-text: #1f2937;
          --site-bg: #ffffff;
          --site-surface: #f5f7fa;
          --site-text: #1f2937;
        }
        @media (prefers-color-scheme: dark) {
          html[data-site-theme="system"] {
            color-scheme: dark;
            --bulma-scheme-main: #111827;
            --bulma-scheme-main-bis: #1f2937;
            --bulma-text: #e5e7eb;
            --bulma-text-strong: #f9fafb;
            --bulma-border: #374151;
            --site-bg: #111827;
            --site-surface: #1f2937;
            --site-text: #e5e7eb;
            --site-muted-text: #cbd5e1;
            --site-border: #4b5563;
          }
        }
        html[data-site-theme="dark"] body { background-color: var(--site-bg, #111827); color: var(--site-text, #e5e7eb); }
        html[data-site-theme="system"] body { background-color: var(--site-bg, #ffffff); color: var(--site-text, #1f2937); }
        html[data-site-theme="light"] body { background-color: var(--site-bg, #ffffff); color: var(--site-text, #1f2937); }
        @media (prefers-color-scheme: dark) {
          html[data-site-theme="system"] body { background-color: var(--site-bg, #111827); color: var(--site-text, #e5e7eb); }
        }
        html[data-site-font="rounded"] { --site-font-family: "Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", "Yu Gothic", sans-serif; }
        html[data-site-font="serif"] { --site-font-family: "Yu Mincho", "Hiragino Mincho ProN", "Shippori Mincho", serif; }
        html[data-site-font="mono"] { --site-font-family: "JetBrains Mono", "Yu Gothic Mono", Consolas, monospace; }
        html[data-site-card-style="standard"] { --site-radius: 8px; --site-shadow: 0 4px 14px rgba(15, 23, 42, .08); }
        html[data-site-card-style="sharp"] { --site-radius: 2px; --site-shadow: 0 2px 6px rgba(15, 23, 42, .10); }
        html[data-site-card-style="rounded"] { --site-radius: 12px; --site-shadow: 0 8px 24px rgba(15, 23, 42, .10); }
        html[data-site-density="compact"] { --site-section-space: 1.25rem; --site-navbar-height: 56px; }
        html[data-site-density="standard"] { --site-section-space: 2rem; --site-navbar-height: 60px; }
        html[data-site-density="comfortable"] { --site-section-space: 3rem; --site-navbar-height: 64px; }
        #site-page-loader {
          position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center;
          background: var(--site-bg, #fff); color: var(--site-text, #1f2937);
          opacity: 0; visibility: hidden; pointer-events: none;
          transition: opacity .28s ease, visibility .28s ease;
        }
        #site-page-loader.is-visible { opacity: 1; visibility: visible; pointer-events: auto; }
        #site-page-loader.is-hidden { opacity: 0; visibility: hidden; pointer-events: none; }
        #site-page-loader .loader-content { display: grid; justify-items: center; gap: 1rem; }
        #site-page-loader .loader-mark {
          width: 3.5rem; height: 3.5rem; display: grid; place-items: center; border-radius: 1.2rem;
          background: color-mix(in srgb, ${mainColor} 14%, var(--site-bg, #fff)); color: ${mainColor};
          animation: site-loader-pulse 1.1s ease-in-out infinite;
        }
        #site-page-loader .loader-mark::after {
          content: ""; width: 1.35rem; height: 1.35rem; border: 3px solid currentColor;
          border-right-color: transparent; border-radius: 50%; animation: site-loader-spin .75s linear infinite;
        }
        #site-page-loader .loader-label { margin: 0; font: 600 .85rem/1.4 system-ui, sans-serif; }
        @keyframes site-loader-spin { to { transform: rotate(360deg); } }
        @keyframes site-loader-pulse { 50% { transform: scale(1.06); } }
        @media (prefers-reduced-motion: reduce) {
          #site-page-loader, #site-page-loader .loader-mark, #site-page-loader .loader-mark::after { animation: none; transition-duration: .01ms; }
        }
        .has-text-info { color: ${mainColor} !important; }
        .button.is-info:not(.is-outlined):not(.is-light) {
          background-color: ${mainColor} !important;
          border-color: ${mainColor} !important;
          color: #ffffff !important;
        }
        .button.is-info:not(.is-outlined):not(.is-light):hover {
          background-color: ${deepColor} !important;
          border-color: ${deepColor} !important;
        }
        .button.is-info.is-outlined {
          border-color: ${mainColor} !important;
          color: ${mainColor} !important;
        }
        .button.is-info.is-outlined:hover {
          background-color: ${mainColor} !important;
          color: #ffffff !important;
        }
        .button.is-info.is-light {
          background-color: color-mix(in srgb, ${mainColor} 14%, transparent) !important;
          color: ${deepColor} !important;
        }
        .tag.is-info:not(.is-light) {
          background-color: ${mainColor} !important;
          color: #ffffff !important;
        }
        .tag.is-info.is-light {
          background-color: color-mix(in srgb, ${mainColor} 14%, transparent) !important;
          color: ${deepColor} !important;
        }
        .hero-aqua.is-default-theme,
        .work-detail-hero,
        #site-lock-screen,
        #admin-login-screen {
          background: linear-gradient(135deg, ${lightColor} 0%, ${mainColor} 55%, ${deepColor} 100%) !important;
        }
      </style>
    `;

    let titleBuf = '';

    return new HTMLRewriter()
      .on('head', {
        element(el) {
          el.prepend(injectedHeadHtml, { html: true });
        },
      })
      .on('html', {
        element(el) {
          el.setAttribute('data-site-theme', themeMode);
          el.setAttribute('data-site-font', fontStyle);
          el.setAttribute('data-site-card-style', cardStyle);
          el.setAttribute('data-site-density', s.site_density || 'comfortable');
          el.setAttribute('data-site-nav-style', s.site_nav_style || 'glass');
        },
      })
      .on('body', {
        element(el) {
          el.prepend(
            '<div id="site-page-loader" role="status" aria-label="ページを読み込み中"><div class="loader-content"><span class="loader-mark" aria-hidden="true"></span><p class="loader-label">読み込み中...</p></div></div>',
            { html: true }
          );
        },
      })
      .on('[href], [src], [action]', {
        element(el) {
          if (!tenantPrefix) return;
          for (const attribute of ['href', 'src', 'action']) {
            const value = el.getAttribute(attribute);
            if (!value || !value.startsWith('/') || value.startsWith('//')) continue;
            const tenantValue = tenantAssetPath(value, tenantPrefix);
            if (tenantValue !== value) el.setAttribute(attribute, tenantValue);
          }
        },
      })
      .on('title', {
        text(chunk) {
          titleBuf += chunk.text;
          if (chunk.lastInTextNode) {
            const updatedTitle =
              siteName !== '情報技術部' ? titleBuf.replace(/情報技術部/g, siteName) : titleBuf;
            chunk.replace(updatedTitle);
            titleBuf = '';
          } else {
            chunk.remove();
          }
        },
      })
      .on('[data-site-name]', {
        element(el) {
          el.setInnerContent(siteName);
        },
      })
      .on('[data-site-subtitle]', {
        element(el) {
          el.setInnerContent(siteSubtitle);
        },
      })
      .on('[data-site-logo]', {
        element(el) {
          el.setInnerContent(logoInnerHtml, { html: true });
        },
      })
      .transform(response);
  } catch (err) {
    // ミドルウェア内で万が一エラーが起きてもページ自体は必ず表示させる
    if (nextCalled && response) return response;
    return await next(routedRequest);
  }
}

function tenantAssetPath(value, tenantPrefix) {
  const rawValue = String(value || '');
  if (!rawValue.startsWith('/') || rawValue.startsWith('//')) return rawValue;
  const suffixIndex = rawValue.search(/[?#]/);
  const pathname = suffixIndex < 0 ? rawValue : rawValue.slice(0, suffixIndex);
  const suffix = suffixIndex < 0 ? '' : rawValue.slice(suffixIndex);
  const sitePath = pathname.startsWith(`${tenantPrefix}/`)
    ? pathname.slice(tenantPrefix.length)
    : pathname;
  const normalizedSitePath = TENANT_DIRECTORY_PATHS.has(sitePath)
    ? `${sitePath}/`
    : sitePath;
  const normalizedPath = `${tenantPrefix}${normalizedSitePath}`;
  if (!tenantPrefix || normalizedPath === tenantPrefix ||
      normalizedPath.startsWith(`${tenantPrefix}/`)) {
    return `${normalizedPath}${suffix}`;
  }
  return `${tenantPrefix}${normalizedPath}${suffix}`;
}