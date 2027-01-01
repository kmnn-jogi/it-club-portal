(() => {
  const bar = document.getElementById('site-loading-progress') || document.createElement('div');
  bar.id = 'site-loading-progress';
  bar.className = 'site-loading-progress is-active';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'ページを読み込み中');
  bar.setAttribute('aria-valuetext', '読み込み中');
  bar.setAttribute('aria-hidden', 'false');
  if (!bar.firstElementChild) bar.innerHTML = '<span></span>';
  if (!bar.parentNode) document.body.prepend(bar);

  let activeRequests = 0;
  let manualLoads = 0;
  let hideTimer = 0;
  let pageReady = false;

  const show = () => {
    window.clearTimeout(hideTimer);
    bar.classList.add('is-active');
    bar.setAttribute('aria-hidden', 'false');
  };

  const scheduleHide = () => {
    window.clearTimeout(hideTimer);
    if (!pageReady || activeRequests || manualLoads) return;
    hideTimer = window.setTimeout(() => {
      if (!pageReady || activeRequests || manualLoads) return;
      bar.classList.remove('is-active');
      bar.setAttribute('aria-hidden', 'true');
      const root = document.documentElement;
      const loadingScreen = document.getElementById('site-index-loading-screen');
      root.classList.remove('site-index-loading');
      if (loadingScreen) {
        root.classList.add('site-index-revealing');
        const removeLoadingScreen = () => loadingScreen.remove();
        const fallbackTimer = window.setTimeout(removeLoadingScreen, 500);
        loadingScreen.addEventListener('transitionend', (event) => {
          if (event.target !== loadingScreen || event.propertyName !== 'opacity') return;
          window.clearTimeout(fallbackTimer);
          removeLoadingScreen();
        }, { once: true });
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            root.classList.remove('site-index-revealing');
            loadingScreen.classList.add('is-hiding');
            loadingScreen.setAttribute('aria-hidden', 'true');
          });
        });
      }
    }, 450);
  };

  window.siteLoadingProgress = {
    start() {
      manualLoads += 1;
      show();
    },
    finish() {
      manualLoads = Math.max(0, manualLoads - 1);
      scheduleHide();
    },
  };

  const nativeFetch = window.fetch.bind(window);
  window.fetch = (...args) => {
    if (pageReady) return nativeFetch(...args);
    activeRequests += 1;
    show();
    return nativeFetch(...args).finally(() => {
      activeRequests = Math.max(0, activeRequests - 1);
      scheduleHide();
    });
  };

  const markPageReady = async () => {
    try {
      await document.fonts?.ready;
    } catch (_) {}
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        pageReady = true;
        scheduleHide();
      });
    });
  };

  if (document.readyState === 'complete') {
    markPageReady();
  } else {
    window.addEventListener('load', markPageReady, { once: true });
  }
})();
