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
    C.navigation.socials.items = data.github ? [link('GitHub', data.github)] : [];
    C.navigation.socials.enabled = !!data.github;
    C.footer.links.items = [link('Email me', 'mailto:' + data.email, { newTab: false })];
    if (data.github) C.footer.links.items.push(link('GitHub', data.github));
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
    const script = document.createElement('script');
    script.src = 'js/app.js';
    document.body.append(script);
  } catch {
    document.getElementById('app').textContent = 'The portfolio could not load. Refresh to try again.';
  }
})();
