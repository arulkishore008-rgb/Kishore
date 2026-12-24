(async function () {
  const { config: C, helpers: H } = Portfolio;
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
  const normalizeExternalUrl = url => {
    const trimmed = (url || '').trim();
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
  };
  const mountContactDrawer = data => {
    const email = (data.email || '').trim();
    const phone = (data.phone || '').trim();
    const socials = [
      ['LinkedIn', normalizeExternalUrl(data.linkedin)],
      ['GitHub', normalizeExternalUrl(data.github)],
      ['itch.io', normalizeExternalUrl(data.itch)]
    ].filter(([, href]) => !!href);
    if (!email && !phone && !socials.length) return;
    if (document.getElementById('floating-contact-drawer')) return;

    const style = document.createElement('style');
    style.textContent = `
      .fc-drawer{position:fixed;left:0;top:50%;transform:translate3d(calc(-100% + 40px),-50%,0);z-index:9999;display:flex;align-items:flex-start;font-family:Inter,system-ui,-apple-system,sans-serif;transition:transform .28s cubic-bezier(.22,1,.36,1);pointer-events:none}
      .fc-drawer.is-open{transform:translate3d(0,-50%,0)}
      .fc-panel{width:272px;max-width:calc(100vw - 52px);background:rgba(16,20,20,.96);backdrop-filter:blur(12px);border:1px solid rgba(195,242,107,.22);border-left:none;border-radius:0 0 12px 0;padding:18px;box-shadow:0 14px 36px rgba(0,0,0,.48);color:#f2f6f2;pointer-events:auto}
      .fc-title{margin:0 0 14px;font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#c3f26b}
      .fc-card{display:block;border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:12px 13px;margin-bottom:10px;background:rgba(255,255,255,.025);text-decoration:none;color:inherit;transition:border-color .18s ease,background .18s ease}
      .fc-card:hover{border-color:rgba(195,242,107,.55);background:rgba(195,242,107,.06)}
      .fc-label{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#9aa89c;margin-bottom:5px}
      .fc-value{display:block;font-size:14px;font-weight:700;color:#f5f8f5;overflow-wrap:anywhere;line-height:1.35}
      .fc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}
      .fc-btn{display:flex;align-items:center;justify-content:center;padding:11px 10px;border:1px solid rgba(255,255,255,.13);border-radius:6px;background:rgba(255,255,255,.025);color:#d7e2d8;font-size:13px;font-weight:600;text-decoration:none;transition:border-color .18s ease,color .18s ease,background .18s ease}
      .fc-btn:hover{border-color:#c3f26b;color:#c3f26b;background:rgba(195,242,107,.07)}
      .fc-tab{width:40px;padding:14px 0;background:rgba(16,20,20,.96);backdrop-filter:blur(12px);border:1px solid rgba(195,242,107,.28);border-left:none;border-radius:0 10px 10px 0;color:#f2f6f2;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:10px;box-shadow:6px 8px 24px rgba(0,0,0,.38);pointer-events:auto;transition:border-color .18s ease,background .18s ease}
      .fc-tab:hover{border-color:#c3f26b;background:rgba(24,31,28,.98)}
      .fc-arrow{font-size:15px;line-height:1;color:#c3f26b;font-weight:700;transition:transform .22s ease}
      .fc-drawer.is-open .fc-arrow{transform:rotate(180deg)}
      .fc-tab-text{writing-mode:vertical-rl;text-orientation:mixed;font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#e6eee6}
      @media(max-width:600px){.fc-drawer{top:auto;bottom:20px;transform:translate3d(calc(-100% + 38px),0,0)}.fc-drawer.is-open{transform:translate3d(0,0,0)}.fc-tab{width:38px;padding:12px 0}}
    `;
    document.head.append(style);

    const drawer = document.createElement('aside');
    drawer.id = 'floating-contact-drawer';
    drawer.className = 'fc-drawer';
    drawer.setAttribute('aria-label', 'Contact details');

    const panel = document.createElement('div');
    panel.className = 'fc-panel';

    const title = document.createElement('div');
    title.className = 'fc-title';
    title.textContent = 'Contact';
    panel.append(title);

    if (email) {
      const card = document.createElement('a');
      card.className = 'fc-card';
      card.href = 'mailto:' + email;
      const lbl = document.createElement('span');
      lbl.className = 'fc-label';
      lbl.textContent = 'Email';
      const val = document.createElement('span');
      val.className = 'fc-value';
      val.textContent = email;
      card.append(lbl, val);
      panel.append(card);
    }

    if (phone) {
      const card = document.createElement('a');
      card.className = 'fc-card';
      card.href = 'tel:' + phone.replace(/[^+\d]/g, '');
      const lbl = document.createElement('span');
      lbl.className = 'fc-label';
      lbl.textContent = 'Phone';
      const val = document.createElement('span');
      val.className = 'fc-value';
      val.textContent = phone;
      card.append(lbl, val);
      panel.append(card);
    }

    if (socials.length) {
      const grid = document.createElement('div');
      grid.className = 'fc-grid';
      for (const [label, href] of socials) {
        const a = document.createElement('a');
        a.className = 'fc-btn';
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = label;
        grid.append(a);
      }
      panel.append(grid);
    }

    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'fc-tab';
    tab.setAttribute('aria-expanded', 'false');
    tab.setAttribute('aria-label', 'Toggle contact details');

    const arrow = document.createElement('span');
    arrow.className = 'fc-arrow';
    arrow.textContent = '›';

    const tabText = document.createElement('span');
    tabText.className = 'fc-tab-text';
    tabText.textContent = 'Contact';

    tab.append(arrow, tabText);
    drawer.append(panel, tab);
    document.body.append(drawer);

    const setOpen = open => {
      drawer.classList.toggle('is-open', open);
      tab.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    tab.addEventListener('click', () => setOpen(!drawer.classList.contains('is-open')));
    document.addEventListener('click', e => {
      if (drawer.classList.contains('is-open') && !drawer.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) setOpen(false);
    });
  };

  try {
    const response = await fetch('portfolio.json?v=' + Date.now(), { cache: 'no-store' });
    if (!response.ok) throw Error();
    const data = await response.json();
    const hasOwnerToken = !!(localStorage.getItem('kishore_gh_token') || sessionStorage.getItem('kishore_gh_token'));
    const t = H.text, link = H.link;
    const assetURL = a => a.url || a.path || ('media/' + a.id);
    const cover = p => {
      const image = (p.assets || []).find(a => a.kind === 'image');
      if (image) return H.image(assetURL(image), image.caption || p.title + ' screenshot');
      const illustrated = ['kill-dream', 'lamput', 'where-light-leads', 'connect-4'].includes(p.id);
      return illustrated ? H.image('assets/images/' + p.id + '.webp', 'Illustration of the project mechanic') : null;
    };
    C.global.siteTitle = data.name + ' · ' + data.role;
    C.global.description = data.intro;
    C.navigation.brand.label.value = data.name;
    C.navigation.menu.items = [
      link('Projects', 'index.html#projects', { newTab: false }),
      link('About', 'index.html#about', { newTab: false }),
      link('Contact', 'index.html#contact', { newTab: false })
    ];
    C.navigation.socials.items = data.github ? [link('GitHub', normalizeExternalUrl(data.github))] : [];
    C.navigation.socials.enabled = !!data.github;
    C.footer.links.items = [link('Email me', 'mailto:' + data.email, { newTab: false })];
    if (data.github) C.footer.links.items.push(link('GitHub', normalizeExternalUrl(data.github)));
    if (data.linkedin) C.footer.links.items.push(link('LinkedIn', normalizeExternalUrl(data.linkedin)));
    if (data.itch) C.footer.links.items.push(link('itch.io', normalizeExternalUrl(data.itch)));
    if (hasOwnerToken) C.footer.links.items.push(link('Edit portfolio', 'editor.html', { newTab: false }));
    C.footer.name.value = data.name;
    C.footer.note.value = data.role;
    C.footer.eyebrow.enabled = false;
    C.footer.copyright.value = '© {year} ' + data.name;
    C.contact.enabled = false;
    if (C.home) {
      const h = C.home.content;
      h.name.value = data.name;
      h.role.value = data.role;
      h.description.value = data.intro;
      h.eyebrow.value = 'Unity  /  C#';
      if (data.heroBackground) {
        C.home.backgroundImage = H.image(data.heroBackground, (data.name || 'Portfolio') + ' hero background', {
          objectPosition: '50% 50%'
        });
      }
      C.home.overlay = H.background(['#06130fdf', '#0c1a1730'], 90);
      C.home.bottomNote.enabled = false;
      C.about.eyebrow.enabled = false;
      C.about.paragraphs.items = [t(data.about)];
      C.about.groups.items[0].tags.items = ['Unity', 'C#', 'Enemy AI', 'Pathfinding', 'Gameplay systems'].map(x => H.tag(x));
      C.about.groups.items[1].title.value = 'Tools';
      C.about.groups.items[1].tags.items = ['Git', 'Visual Studio', 'Unity Profiler', 'Maya'].map(x => H.tag(x));
    }
    C.projects.eyebrow.enabled = false;
    C.projects.title.value = 'Selected projects';
    C.projects.intro.enabled = false;
    C.projects.grid.columns = 2;
    C.projects.filters.categories = ['all', ...new Set(data.projects.map(p => p.category))].map(id => ({
      id,
      label: t(id === 'all' ? 'All projects' : id, 'label'),
      surface: H.surface()
    }));
    const base = C.projects.cards[0];
    C.projects.cards = data.projects.map(p => H.merge(base, {
      id: p.id,
      categoryIds: [p.category],
      title: t(p.title, 'subheading'),
      thumbnail: cover(p) || { enabled: false },
      summary: t(p.summary),
      index: t(p.role, 'eyebrow'),
      metadata: { items: p.tags.split(',').map(x => x.trim()).filter(Boolean).map(x => H.tag(x)) },
      open: link('View project', 'project.html?id=' + encodeURIComponent(p.id), { newTab: false })
    }));
    C.projects.cards.forEach((card, i) => { card.thumbnail = cover(data.projects[i]); });
    if (C.projectPage) {
      for (const p of data.projects) {
        const assets = p.assets || [];
        const media = assets.filter(a => a.kind !== 'file').map(a => {
          if (a.kind === 'youtube') {
            const ytId = extractYoutubeId(a.url || '');
            const poster = ytId ? H.image('https://i.ytimg.com/vi/' + ytId + '/hqdefault.jpg', a.caption || a.name || p.title) : cover(p);
            return {
              type: 'youtube',
              title: a.name || a.caption || 'Gameplay video',
              url: a.url,
              poster,
              caption: t(a.caption || a.name || '')
            };
          }
          const src = assetURL(a);
          return {
            type: a.kind,
            title: a.name,
            src,
            image: H.image(src, a.caption || a.name),
            caption: t(a.caption || a.name)
          };
        });
        C.projectDetails[p.id] = {
          hero: {
            fitScreen: false,
            title: t(p.title, 'display'),
            tags: { items: [p.role, ...p.tags.split(',')].map(x => H.tag(x.trim())) },
            description: t(p.summary),
            backgroundImage: cover(p)
          },
          gallery: { enabled: media.length > 0, items: media },
          content: {
            title: t('Programming breakdown', 'heading'),
            subtitle: { enabled: false },
            works: [{ description: t(p.description, 'body', { style: { whiteSpace: 'pre-line' } }) }]
          },
          files: assets.filter(a => a.kind === 'file').map(a => ({ ...a, path: assetURL(a) }))
        };
      }
    }
    mountContactDrawer(data);
    const script = document.createElement('script');
    script.src = 'js/app.js';
    document.body.append(script);
  } catch {
    document.getElementById('app').textContent = 'The portfolio could not load. Refresh to try again.';
  }
})();
