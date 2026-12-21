(() => {
  const manifest = chrome.runtime.getManifest();
  const button = document.getElementById('checkUpdate');
  const status = document.getElementById('updateStatus');
  const link = document.getElementById('download');
  const reload = document.getElementById('reloadExtension');
  const help = document.getElementById('updateHelp');
  const repo = 'morezaGeek/persian-ai-rtl';
  const base = 'https://github.com/' + repo + '/releases';
  const firefox = !!manifest.browser_specific_settings?.gecko;
  document.getElementById('version').textContent = 'v' + manifest.version;
  reload.hidden = firefox;
  reload.addEventListener('click', () => chrome.runtime.reload());

  function show(tag) {
    const match = /^v(\d{1,5}\.\d{1,5}\.\d{1,5})$/.exec(tag);
    if (!match) throw Error('Invalid release');
    const remote = match[1].split('.').map(Number);
    const current = manifest.version.split('.').map(Number);
    const diff = remote.findIndex((part, i) => part !== current[i]);
    if (diff < 0 || remote[diff] < current[diff]) {
      status.textContent = 'نسخهٔ جدیدتری منتشر نشده است.';
      return;
    }
    const zip = (firefox ? 'ai-rtl-firefox-' : 'ai-rtl-') + match[1] + '.zip';
    status.textContent = 'نسخهٔ ' + match[1] + ' منتشر شده است.';
    link.href = base + '/download/' + tag + '/' + zip;
    link.textContent = 'دانلود برای ' + (firefox ? 'Firefox' : 'Chrome / Edge');
    link.hidden = false;
    help.hidden = firefox;
  }

  async function check(manual) {
    button.disabled = true;
    link.hidden = true;
    help.hidden = true;
    status.textContent = manual ? 'در حال بررسی…' : '';
    try {
      const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw Error('GitHub unavailable');
      const release = await response.json();
      if (release.draft || release.prerelease) throw Error('Unpublished');
      show(release.tag_name);
      if (!manual && link.hidden) status.textContent = "";
      try { localStorage.setItem('latestRelease', JSON.stringify({tag: release.tag_name, time: Date.now()})); } catch {}
    } catch {
      status.textContent = 'بررسی نسخه انجام نشد.';
      link.href = base + '/latest';
      link.textContent = 'مشاهدهٔ نسخه‌ها در GitHub';
      link.hidden = false;
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener('click', () => check(true));
  try {
    const cached = JSON.parse(localStorage.getItem('latestRelease'));
    const age = Date.now() - cached?.time;
    if (age >= 0 && age < 86400000) {
      show(cached.tag);
      if (link.hidden) status.textContent = "";
      return;
    }
  } catch {}
  check(false);
})();
