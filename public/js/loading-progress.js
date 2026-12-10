(() => {
  const bar = document.createElement('div');
  bar.id = 'site-loading-progress';
  bar.className = 'site-loading-progress is-active';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'ページを読み込み中');
  bar.setAttribute('aria-valuetext', '読み込み中');
  bar.innerHTML = '<span></span>';
  document.body.prepend(bar);

  let activeRequests = 0;
  let manualLoads = 0;
  let hideTimer = 0;

  const show = () => {
    window.clearTimeout(hideTimer);
    bar.classList.add('is-active');
    bar.setAttribute('aria-hidden', 'false');
  };

  const scheduleHide = () => {
    window.clearTimeout(hideTimer);
    if (activeRequests || manualLoads) return;
    hideTimer = window.setTimeout(() => {
      if (activeRequests || manualLoads) return;
      bar.classList.remove('is-active');
      bar.setAttribute('aria-hidden', 'true');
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
    activeRequests += 1;
    show();
    return nativeFetch(...args).finally(() => {
      activeRequests = Math.max(0, activeRequests - 1);
      scheduleHide();
    });
  };

  document.addEventListener('DOMContentLoaded', scheduleHide, { once: true });
})();
