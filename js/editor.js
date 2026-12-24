(async () => {
  const $ = id => document.getElementById(id);
  const TOKEN_KEY = 'kishore_gh_token';
  const CFG_KEY = 'kishore_gh_cfg';
  const MAX_BYTES = 50 * 1024 * 1024;
  const WARN_BYTES = 25 * 1024 * 1024;

  let cfg = { owner: 'arulkishore008-rgb', repo: 'Kishore', branch: 'main' };
  let token = '';
  let data = null;
  let portfolioSha = null;
  let current = null;
  let dirty = false;
  let busy = false;

  const pendingUploads = new Map();
  const pendingDeletes = new Set();
  const previewUrls = new Map();
  let pendingHeroUpload = null;
  let heroPreviewUrl = '';

  const status = msg => {
    $('status').textContent = msg;
    if ($('saved')) $('saved').textContent = msg;
  };

  const changed = () => {
    dirty = true;
    $('saved').textContent = 'Unsaved changes';
  };

  const el = (tag, parent, text) => {
    const n = document.createElement(tag);
    parent.append(n);
    if (text) n.textContent = text;
    return n;
  };

  const extractYoutubeId = url => {
    try {
      if (/^[\w-]{11}$/.test(url)) return url;
      const u = new URL(url);
      if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'].includes(u.hostname)) return null;
      const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop();
      return /^[\w-]{11}$/.test(id || '') ? id : null;
    } catch {
      return null;
    }
  };

  const slugify = str => str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || ('project-' + Date.now());

  const fileToBase64 = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read ' + file.name));
    reader.readAsDataURL(file);
  });

  const textToBase64 = str => {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  const base64ToText = b64 => {
    const binary = atob(b64.replace(/\s/g, ''));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  };

  async function ghRequest(path, options = {}) {
    const res = await fetch('https://api.github.com' + path, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + token,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.headers || {})
      }
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) {
      throw new Error(json?.message || ('GitHub API error ' + res.status));
    }
    return json;
  }

  async function verifyAccess() {
    const repoInfo = await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`);
    if (!repoInfo.permissions || !repoInfo.permissions.push) {
      throw new Error('This token does not have write access to ' + cfg.owner + '/' + cfg.repo + '.');
    }
  }

  async function loadPortfolio() {
    try {
      const file = await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/portfolio.json?ref=${encodeURIComponent(cfg.branch)}`);
      portfolioSha = file.sha;
      data = JSON.parse(base64ToText(file.content));
    } catch {
      const res = await fetch('portfolio.json?v=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load portfolio.json from GitHub or site.');
      data = await res.json();
      portfolioSha = null;
    }
    if (!Array.isArray(data.projects) || !data.projects.length) {
      data.projects = [{
        id: 'new-project',
        title: 'Untitled Project',
        role: 'Solo developer',
        category: '3D',
        tags: 'Unity, C#',
        summary: 'Short project summary.',
        description: 'Programming breakdown.',
        assets: []
      }];
    }
    data.projects.forEach(p => { if (!Array.isArray(p.assets)) p.assets = []; });
  }

  const optionalProfileKeys = new Set(['phone', 'github', 'linkedin', 'itch']);

  const profileFields = [
    ['name', 'Name', 120],
    ['role', 'Professional title', 160],
    ['intro', 'Homepage introduction', 1200, true],
    ['about', 'About me', 8000, true],
    ['email', 'Contact email', 254],
    ['phone', 'Phone number (optional)', 40],
    ['github', 'GitHub profile URL (optional)', 500],
    ['linkedin', 'LinkedIn profile URL (optional)', 500],
    ['itch', 'itch.io profile URL (optional)', 500]
  ];

  const projectFields = [
    ['title', 'Project title', 160],
    ['role', 'Your role', 160],
    ['category', 'Filter category', 40],
    ['tags', 'Technologies, separated by commas', 300],
    ['summary', 'Project card description', 1500, true],
    ['description', 'Programming breakdown', 16000, true]
  ];

  function renderFields(parent, obj, items) {
    parent.replaceChildren();
    for (const [key, name, max, multiline] of items) {
      const label = el('label', parent, name);
      const input = el(multiline ? 'textarea' : 'input', label);
      if (multiline) input.rows = key === 'description' ? 6 : 3;
      input.value = obj[key] || '';
      input.maxLength = max;
      input.required = !optionalProfileKeys.has(key);
      if (key === 'phone') input.type = 'tel';
      if (key === 'email') input.type = 'email';
      input.oninput = () => {
        obj[key] = input.value;
        changed();
        if (key === 'title') {
          const opt = $('picker').selectedOptions[0];
          if (opt) opt.textContent = input.value || 'Untitled project';
        }
      };
    }
  }

  function previewSrc(asset) {
    if (previewUrls.has(asset)) return previewUrls.get(asset);
    if (asset.kind === 'youtube') {
      const id = extractYoutubeId(asset.url || '');
      return id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : '';
    }
    return asset.url || asset.path || ('media/' + asset.id);
  }

  function renderMedia() {
    const root = $('media');
    root.replaceChildren();
    if (!current.assets.length) {
      el('p', root, 'No videos, screenshots, or files attached to this project yet.');
      return;
    }
    current.assets.forEach((a, idx) => {
      const row = el('div', root);
      row.className = 'asset';

      const prev = el('div', row);
      prev.className = 'asset-preview';
      const src = previewSrc(a);
      if (a.kind === 'image' && src) {
        const img = el('img', prev);
        img.src = src;
        img.alt = a.caption || a.name;
      } else if (a.kind === 'video' && src) {
        const vid = el('video', prev);
        vid.src = src;
        vid.muted = true;
        vid.controls = true;
        vid.preload = 'metadata';
      } else if (a.kind === 'youtube' && src) {
        const img = el('img', prev);
        img.src = src;
        img.alt = a.caption || 'YouTube video';
      } else {
        const badge = el('span', prev, a.kind);
        badge.className = 'asset-badge';
      }

      const info = el('div', row);
      const header = el('div', info);
      header.className = 'asset-header';
      const titleWrap = el('div', header);
      el('strong', titleWrap, a.name || a.url || 'Media item');
      const meta = el('div', titleWrap, a.kind.toUpperCase() + (pendingUploads.has(a) ? ' · Pending upload' : ''));
      meta.className = 'asset-meta';

      const actions = el('div', header);
      actions.className = 'btn-row';

      const up = el('button', actions, 'Up');
      up.type = 'button';
      up.disabled = idx === 0;
      up.onclick = () => {
        [current.assets[idx - 1], current.assets[idx]] = [current.assets[idx], current.assets[idx - 1]];
        renderMedia();
        changed();
      };

      const down = el('button', actions, 'Down');
      down.type = 'button';
      down.disabled = idx === current.assets.length - 1;
      down.onclick = () => {
        [current.assets[idx + 1], current.assets[idx]] = [current.assets[idx], current.assets[idx + 1]];
        renderMedia();
        changed();
      };

      const remove = el('button', actions, 'Remove');
      remove.type = 'button';
      remove.className = 'danger-btn';
      remove.onclick = () => {
        if (a.path && !pendingUploads.has(a)) pendingDeletes.add(a.path);
        if (previewUrls.has(a)) {
          URL.revokeObjectURL(previewUrls.get(a));
          previewUrls.delete(a);
        }
        pendingUploads.delete(a);
        current.assets = current.assets.filter(x => x !== a);
        renderMedia();
        changed();
      };

      const label = el('label', info, 'Description or caption');
      const input = el('textarea', label);
      input.rows = 2;
      input.maxLength = 1600;
      input.value = a.caption || '';
      input.oninput = () => {
        a.caption = input.value;
        changed();
      };
    });
  }

  function selectProject(p) {
    current = p;
    $('picker').replaceChildren();
    for (const item of data.projects) {
      const o = el('option', $('picker'), item.title || 'Untitled project');
      o.value = item.id;
      o.selected = item === p;
    }
    const idx = data.projects.indexOf(p);
    $('move-proj-up').disabled = idx <= 0;
    $('move-proj-down').disabled = idx < 0 || idx >= data.projects.length - 1;
    $('delete-proj').disabled = data.projects.length <= 1;
    renderFields($('project'), p, projectFields);
    renderMedia();
  }

  function renderHeroBackgroundControl() {
    let wrap = document.getElementById('hero-bg-control');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'hero-bg-control';
      wrap.style.marginTop = '16px';
      wrap.style.padding = '14px';
      wrap.style.border = '1px solid rgba(255,255,255,0.12)';
      wrap.style.borderRadius = '8px';
      $('profile').append(wrap);
    }
    wrap.replaceChildren();
    const heading = el('strong', wrap, 'Hero Background Image (behind your name)');
    heading.style.display = 'block';
    heading.style.marginBottom = '10px';

    const preview = el('img', wrap);
    preview.src = heroPreviewUrl || data.heroBackground || 'assets/images/orbital-1672.webp';
    preview.alt = 'Hero background preview';
    preview.style.width = '100%';
    preview.style.maxHeight = '180px';
    preview.style.objectFit = 'cover';
    preview.style.borderRadius = '6px';
    preview.style.marginBottom = '10px';
    preview.style.display = 'block';

    const row = el('div', wrap);
    row.style.display = 'flex';
    row.style.gap = '10px';
    row.style.flexWrap = 'wrap';
    row.style.alignItems = 'center';

    const input = el('input', row);
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (!file.size || file.size > MAX_BYTES) {
        status(file.name + ' is too large (max 50 MB).');
        return;
      }
      if (data.heroBackground && data.heroBackground.startsWith('media/') && (!pendingHeroUpload || pendingHeroUpload.path !== data.heroBackground)) {
        pendingDeletes.add(data.heroBackground);
      }
      if (heroPreviewUrl) URL.revokeObjectURL(heroPreviewUrl);
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = 'media/hero-' + crypto.randomUUID() + '.' + ext;
      data.heroBackground = path;
      pendingHeroUpload = { path, file };
      heroPreviewUrl = URL.createObjectURL(file);
      changed();
      renderHeroBackgroundControl();
      status('New hero background selected. Click Save & Publish to GitHub.');
    };

    if (data.heroBackground) {
      const reset = el('button', row, 'Reset to Default');
      reset.type = 'button';
      reset.className = 'danger-btn';
      reset.onclick = () => {
        if (data.heroBackground && data.heroBackground.startsWith('media/') && (!pendingHeroUpload || pendingHeroUpload.path !== data.heroBackground)) {
          pendingDeletes.add(data.heroBackground);
        }
        if (heroPreviewUrl) {
          URL.revokeObjectURL(heroPreviewUrl);
          heroPreviewUrl = '';
        }
        pendingHeroUpload = null;
        delete data.heroBackground;
        changed();
        renderHeroBackgroundControl();
        status('Hero background reset to default. Click Save & Publish to GitHub.');
      };
    }
  }

  async function openEditor() {
    status('Verifying owner access…');
    await verifyAccess();
    status('Loading portfolio from GitHub…');
    await loadPortfolio();
    $('auth-panel').hidden = true;
    $('form').hidden = false;
    $('logout').hidden = false;
    renderFields($('profile'), data, profileFields);
    renderHeroBackgroundControl();
    selectProject(data.projects[0]);
    status('Unlocked as owner (' + cfg.owner + '/' + cfg.repo + ').');
  }

  async function deleteRepoFile(path) {
    try {
      const existing = await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}?ref=${encodeURIComponent(cfg.branch)}`);
      await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'Remove portfolio media: ' + path,
          sha: existing.sha,
          branch: cfg.branch
        })
      });
    } catch {}
  }

  async function uploadRepoFile(path, file) {
    const content = await fileToBase64(file);
    await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Upload portfolio media: ' + file.name,
        content,
        branch: cfg.branch
      })
    });
  }

  async function savePortfolioJson() {
    let sha = portfolioSha;
    if (!sha) {
      try {
        const latest = await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/portfolio.json?ref=${encodeURIComponent(cfg.branch)}`);
        sha = latest.sha;
      } catch {}
    }
    const body = {
      message: 'Update portfolio.json via Portfolio Editor',
      content: textToBase64(JSON.stringify(data, null, 2) + '\n'),
      branch: cfg.branch
    };
    if (sha) body.sha = sha;
    const res = await ghRequest(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/portfolio.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    portfolioSha = res.content.sha;
  }

  $('auth-form').onsubmit = async e => {
    e.preventDefault();
    cfg = {
      owner: $('gh-owner').value.trim(),
      repo: $('gh-repo').value.trim(),
      branch: $('gh-branch').value.trim() || 'main'
    };
    token = $('gh-token').value.trim();
    const remember = $('gh-remember').checked;
    $('unlock-btn').disabled = true;
    try {
      await openEditor();
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      if (remember) {
        localStorage.setItem(TOKEN_KEY, token);
        sessionStorage.removeItem(TOKEN_KEY);
      } else {
        sessionStorage.setItem(TOKEN_KEY, token);
        localStorage.removeItem(TOKEN_KEY);
      }
      $('gh-token').value = '';
    } catch (err) {
      status('Access denied: ' + err.message);
    } finally {
      $('unlock-btn').disabled = false;
    }
  };

  $('logout').onclick = () => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    token = '';
    dirty = false;
    $('form').hidden = true;
    $('logout').hidden = true;
    $('auth-panel').hidden = false;
    status('Signed out. Enter your GitHub token to unlock again.');
  };

  $('picker').onchange = () => {
    const found = data.projects.find(p => p.id === $('picker').value);
    if (found) selectProject(found);
  };

  $('add').onclick = () => {
    const p = {
      id: slugify('project-' + (data.projects.length + 1)),
      title: 'Untitled Project',
      role: 'Solo developer',
      category: '3D',
      tags: 'Unity, C#',
      summary: 'Short project summary.',
      description: 'Programming breakdown.',
      assets: []
    };
    data.projects.push(p);
    selectProject(p);
    changed();
  };

  $('delete-proj').onclick = () => {
    if (data.projects.length <= 1) return;
    if (!confirm('Delete "' + current.title + '" and remove its media from the portfolio?')) return;
    for (const a of current.assets) {
      if (a.path && !pendingUploads.has(a)) pendingDeletes.add(a.path);
      pendingUploads.delete(a);
    }
    const idx = data.projects.indexOf(current);
    data.projects.splice(idx, 1);
    selectProject(data.projects[Math.max(0, idx - 1)]);
    changed();
  };

  $('move-proj-up').onclick = () => {
    const idx = data.projects.indexOf(current);
    if (idx <= 0) return;
    [data.projects[idx - 1], data.projects[idx]] = [data.projects[idx], data.projects[idx - 1]];
    selectProject(current);
    changed();
  };

  $('move-proj-down').onclick = () => {
    const idx = data.projects.indexOf(current);
    if (idx < 0 || idx >= data.projects.length - 1) return;
    [data.projects[idx + 1], data.projects[idx]] = [data.projects[idx], data.projects[idx + 1]];
    selectProject(current);
    changed();
  };

  for (const kind of ['image', 'video', 'file']) {
    $(kind).onchange = e => {
      const files = [...e.target.files];
      e.target.value = '';
      for (const file of files) {
        if (!file.size || file.size > MAX_BYTES) {
          status(file.name + ' is too large (max 50 MB for GitHub upload). Upload large videos to YouTube and paste the link instead.');
          continue;
        }
        if (file.size > WARN_BYTES) {
          status(file.name + ' is over 25 MB. It will upload, though YouTube links load faster for large videos.');
        }
        const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
        const id = crypto.randomUUID();
        const path = 'media/' + id + '.' + ext;
        const asset = { id, kind, name: file.name, path, caption: '' };
        current.assets.push(asset);
        pendingUploads.set(asset, file);
        if (kind === 'image' || kind === 'video') {
          previewUrls.set(asset, URL.createObjectURL(file));
        }
        changed();
      }
      renderMedia();
    };
  }

  $('yt-add').onclick = () => {
    const url = $('yt-url').value.trim();
    const caption = $('yt-caption').value.trim();
    const ytId = extractYoutubeId(url);
    if (!ytId) {
      status('Enter a valid YouTube URL (youtube.com/watch?v=... or youtu.be/...).');
      return;
    }
    const asset = {
      id: crypto.randomUUID(),
      kind: 'youtube',
      name: caption || 'YouTube Video',
      url,
      caption
    };
    current.assets.push(asset);
    $('yt-url').value = '';
    $('yt-caption').value = '';
    renderMedia();
    changed();
    status('YouTube video added. Click Save & Publish to update your live site.');
  };

  $('form').onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    for (const p of data.projects) {
      if (projectFields.some(([k]) => !(p[k] || '').trim())) {
        selectProject(p);
        $('form').reportValidity();
        return;
      }
    }
    busy = true;
    $('controls').disabled = true;
    $('form').querySelector('[type=submit]').disabled = true;
    try {
      if (pendingHeroUpload) {
        status('Uploading hero background: ' + pendingHeroUpload.file.name + '…');
        await uploadRepoFile(pendingHeroUpload.path, pendingHeroUpload.file);
        pendingHeroUpload = null;
      }
      const uploads = [...pendingUploads.entries()];
      for (let i = 0; i < uploads.length; i++) {
        const [asset, file] = uploads[i];
        status(`Uploading ${i + 1}/${uploads.length}: ${file.name}…`);
        await uploadRepoFile(asset.path, file);
        pendingUploads.delete(asset);
      }
      const deletes = [...pendingDeletes];
      for (let i = 0; i < deletes.length; i++) {
        status(`Removing old media ${i + 1}/${deletes.length}…`);
        await deleteRepoFile(deletes[i]);
        pendingDeletes.delete(deletes[i]);
      }
      status('Publishing portfolio.json…');
      await savePortfolioJson();
      dirty = false;
      renderHeroBackgroundControl();
      renderMedia();
      status('Published! Your live GitHub Pages site will refresh in about 30–60 seconds.');
    } catch (err) {
      status('Publish failed: ' + err.message);
    } finally {
      busy = false;
      $('controls').disabled = false;
      $('form').querySelector('[type=submit]').disabled = false;
    }
  };

  window.addEventListener('beforeunload', e => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  try {
    const savedCfg = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (savedCfg && savedCfg.owner && savedCfg.repo) {
      cfg = savedCfg;
      $('gh-owner').value = cfg.owner;
      $('gh-repo').value = cfg.repo;
      $('gh-branch').value = cfg.branch || 'main';
    }
  } catch {}

  const savedToken = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  if (savedToken) {
    token = savedToken;
    try {
      await openEditor();
    } catch (err) {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      status('Saved token expired or invalid: ' + err.message);
    }
  }
})();
