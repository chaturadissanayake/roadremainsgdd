/* ==========================================================================
   main.js — page behaviour: cover, section navigation (with shareable links),
   tabs, mobile menu, scenario buttons, collapsible table rows, previous/next,
   reading progress, "on this page", scroll reveal, display preferences,
   image lightbox, dense-page notices for phones, back-to-top and print.
   ========================================================================== */

(function () {
    'use strict';

    window.GDD = window.GDD || {};

    const DEFAULT_VIEW = 'cover-view';

    /* Pages that are built for a large screen. On a phone they open with a short
       notice and a way in; everything else is shown in full. Change this list to
       change which pages are "desktop first". */
    const DESKTOP_FOCUS = ['technical-view', 'production-view', 'scope-view', 'achievements-view', 'network-view'];

    const root = document.documentElement;
    const sidebar = document.querySelector('.sidebar');
    const menuButton = document.getElementById('menuButton');
    const views = Array.from(document.querySelectorAll('.view-section'));
    const viewIds = views.map(v => v.id);
    const SITE = 'Road Remains: Game Design Document';

    const store = {
        get(key, fallback) { try { const v = localStorage.getItem('rr.' + key); return v === null ? fallback : v; } catch (e) { return fallback; } },
        set(key, value) { try { localStorage.setItem('rr.' + key, value); } catch (e) { /* private mode: fine */ } }
    };

    const osReduces = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => root.dataset.motion === 'reduced';
    const behavior = () => (reduced() ? 'auto' : 'smooth');
    const isNarrow = () => window.matchMedia('(max-width: 900px)').matches;

    /* ---------- Display preferences: theme, text size, motion ---------- */

    const themeBtn = document.getElementById('themeBtn');
    const motionBtn = document.getElementById('motionBtn');
    const SIZES = [0.9, 1, 1.1, 1.2, 1.3];

    function applyTheme(theme) {
        root.dataset.theme = theme;
        if (themeBtn) themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = theme === 'dark' ? '#111619' : '#f2f4f3';
    }

    function applyMotion(setting) {
        const off = setting === 'off' || (setting !== 'on' && osReduces.matches);
        if (off) root.dataset.motion = 'reduced'; else delete root.dataset.motion;
        if (motionBtn) { motionBtn.setAttribute('aria-pressed', String(off)); motionBtn.textContent = off ? 'Motion off' : 'Motion'; }
        if (off) document.querySelectorAll('.reveal').forEach(el => el.classList.remove('reveal'));
        else setupReveal();
        if (GDD.cover) GDD.cover.setActive(document.body.classList.contains('is-cover'));
    }

    function applySize(scale) {
        root.style.setProperty('--text-scale', String(scale));
        const down = document.getElementById('sizeDown');
        const up = document.getElementById('sizeUp');
        if (down) down.disabled = scale <= SIZES[0];
        if (up) up.disabled = scale >= SIZES[SIZES.length - 1];
    }

    applyTheme(root.dataset.theme || 'light');
    applySize(parseFloat(store.get('size', '1')) || 1);

    if (themeBtn) themeBtn.addEventListener('click', () => {
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        store.set('theme', next);
        applyTheme(next);
    });
    if (motionBtn) motionBtn.addEventListener('click', () => {
        const next = reduced() ? 'on' : 'off';
        store.set('motion', next);
        applyMotion(next);
    });
    ['sizeDown', 'sizeUp'].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.addEventListener('click', () => {
            const cur = parseFloat(store.get('size', '1')) || 1;
            const i = Math.max(0, SIZES.findIndex(s => Math.abs(s - cur) < 0.01));
            const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, i + (id === 'sizeUp' ? 1 : -1)))];
            store.set('size', String(next));
            applySize(next);
        });
    });

    /* ---------- Headings get a small label saying which part of the document they belong to ---------- */

    document.querySelectorAll('.nav-group').forEach(group => {
        const name = group.querySelector('.nav-heading').textContent.trim();
        group.querySelectorAll('.nav-link[data-view-target]').forEach(link => {
            const header = document.querySelector(`#${link.dataset.viewTarget} .page-header`);
            if (!header) return;
            const eyebrow = document.createElement('p');
            eyebrow.className = 'eyebrow';
            eyebrow.textContent = name;
            header.insertBefore(eyebrow, header.firstChild);
        });
    });

    /* ---------- Dense pages on a phone ---------- */

    DESKTOP_FOCUS.forEach(id => {
        const section = document.getElementById(id);
        const link = document.querySelector(`.nav-link[data-view-target="${id}"]`);
        if (!section) return;
        section.setAttribute('data-desktop-focus', '');
        if (link) link.setAttribute('data-desktop-focus', '');

        const note = document.createElement('div');
        note.className = 'desktop-note';
        note.setAttribute('role', 'note');
        note.innerHTML =
            '<p class="desktop-note-title">Best on a laptop or desktop</p>' +
            '<p>This part is dense: wide tables, long lists and detailed specifications. ' +
            'On a phone the essentials are Overview, World &amp; characters, How the game works, Scenarios &amp; endings, Gallery and Progress.</p>' +
            '<div class="desktop-note-actions">' +
            '<button class="btn btn-primary" type="button" data-open-anyway>Read it anyway</button>' +
            '<button class="btn" type="button" data-view-target="overview-view">Go to Overview</button></div>';
        const header = section.querySelector('.page-header');
        header.insertAdjacentElement('afterend', note);
        note.querySelector('[data-open-anyway]').addEventListener('click', () => {
            section.classList.add('mobile-open');
            if (id === 'network-view' && GDD.initNetwork) requestAnimationFrame(() => GDD.initNetwork());
        });
    });

    /* ---------- Sections ---------- */

    const toc = document.getElementById('toc');
    const tocList = toc ? toc.querySelector('ul') : null;
    const progressBar = document.getElementById('readProgress');

    function currentView() { return views.find(v => v.classList.contains('active')); }
    function currentTabId() {
        const view = currentView();
        const panel = view && view.querySelector('.tab-panel.active');
        return panel ? panel.id : '';
    }

    function showView(id, options) {
        const opts = Object.assign({ scroll: true, push: true, tab: null, el: null }, options);
        const view = document.getElementById(id);
        if (!view || !viewIds.includes(id)) return;

        views.forEach(v => v.classList.toggle('active', v === view));

        document.querySelectorAll('.nav-link').forEach(link => {
            const isCurrent = link.dataset.viewTarget === id;
            if (isCurrent) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });

        document.body.classList.toggle('is-cover', id === DEFAULT_VIEW);
        if (GDD.cover) GDD.cover.setActive(id === DEFAULT_VIEW);

        if (opts.tab) showTab(opts.tab, { hash: false });
        syncHash(opts.push ? 'push' : 'none');

        if (id !== DEFAULT_VIEW) {
            store.set('last', id + (currentTabId() ? '/' + currentTabId() : ''));
        }
        if (opts.el && view.hasAttribute('data-desktop-focus')) view.classList.add('mobile-open');

        if (id === 'network-view' && GDD.initNetwork) {
            requestAnimationFrame(() => GDD.initNetwork());
        }

        const heading = view.querySelector('h1, h2');
        document.title = id === DEFAULT_VIEW ? SITE : `${heading ? heading.textContent.trim() : ''} · Road Remains`;

        if (opts.scroll) {
            window.scrollTo(0, 0);
            /* A link like #technical-view makes the browser jump to that id: put the page back at the top */
            requestAnimationFrame(() => window.scrollTo(0, 0));
        }
        if (heading && opts.scroll) {
            heading.setAttribute('tabindex', '-1');
            heading.focus({ preventScroll: true });
        }

        buildToc();
        refreshProgressUI();
        closeMenu();

        if (opts.el) {
            requestAnimationFrame(() => requestAnimationFrame(() => scrollToElement(opts.el)));
        }
    }

    function scrollToElement(el) {
        const hiddenByReveal = el.closest('.reveal');
        if (hiddenByReveal) hiddenByReveal.classList.add('in');
        el.scrollIntoView({ block: 'center', behavior: behavior() });
        const target = el;
        target.classList.remove('hit-flash');
        void target.offsetWidth;
        target.classList.add('hit-flash');
        setTimeout(() => target.classList.remove('hit-flash'), 2000);
    }

    /* Anyone can open any page and tab from the search box */
    GDD.go = function (viewId, tabId, el) {
        showView(viewId, { tab: tabId || null, el: el || null, scroll: !el });
    };

    /* ---------- Links that can be shared: #view or #view/tab ---------- */

    function syncHash(mode) {
        const id = currentView() ? currentView().id : DEFAULT_VIEW;
        const tab = currentTabId();
        const want = id === DEFAULT_VIEW ? '' : '#' + id + (tab && document.querySelectorAll(`#${id} .tab`).length ? '/' + tab : '');
        if (mode === 'none' || window.location.hash === want || (want === '' && !window.location.hash)) return;
        const url = want || window.location.pathname + window.location.search;
        if (mode === 'push') window.history.pushState(null, '', url);
        else window.history.replaceState(null, '', url);
    }

    function parseHash() {
        const [view, tab] = window.location.hash.slice(1).split('/');
        return { view: viewIds.includes(view) ? view : DEFAULT_VIEW, tab: tab || null };
    }

    document.addEventListener('click', (event) => {
        const target = event.target.closest('[data-view-target]');
        if (!target) return;
        showView(target.dataset.viewTarget, { tab: target.dataset.specificTab || null });
    });

    window.addEventListener('popstate', () => {
        const h = parseHash();
        showView(h.view, { push: false, scroll: true, tab: h.tab });
    });

    /* ---------- Tabs ---------- */

    function showTab(tabId, options) {
        const opts = Object.assign({ hash: true }, options);
        const button = document.querySelector(`[data-tab-target="${tabId}"]`);
        if (!button) return;

        const tablist = button.closest('[role="tablist"]');
        const panels = tablist.nextElementSibling && tablist.nextElementSibling.classList.contains('tab-panels')
            ? tablist.nextElementSibling
            : tablist.parentElement.querySelector('.tab-panels');

        tablist.querySelectorAll('.tab').forEach(tab => {
            const selected = tab === button;
            tab.setAttribute('aria-selected', String(selected));
            tab.classList.toggle('active', selected);
            tab.tabIndex = selected ? 0 : -1;
        });

        if (panels) {
            panels.querySelectorAll(':scope > .tab-panel').forEach(panel => {
                panel.classList.toggle('active', panel.id === tabId);
            });
        }

        if (opts.hash) {
            syncHash('replace');
            const view = currentView();
            if (view && view.id !== DEFAULT_VIEW) store.set('last', view.id + '/' + tabId);
            buildToc();
            refreshProgressUI();
        }
    }

    GDD.showTab = showTab;

    document.querySelectorAll('[role="tablist"]').forEach(tablist => {
        const tabs = Array.from(tablist.querySelectorAll('.tab'));
        tabs.forEach(tab => { tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1; });

        tablist.addEventListener('click', (event) => {
            const tab = event.target.closest('.tab');
            if (!tab) return;
            showTab(tab.dataset.tabTarget);

            /* A shorter panel can leave the page scrolled past its end, which reads as a jump.
               If the tabs have scrolled out of view, bring them back to the top. */
            const top = tablist.getBoundingClientRect().top;
            if (top < 0) window.scrollTo({ top: window.scrollY + top - 16, behavior: behavior() });
        });

        tablist.addEventListener('keydown', (event) => {
            const current = tabs.indexOf(document.activeElement);
            if (current === -1) return;

            let next = null;
            if (event.key === 'ArrowRight') next = tabs[(current + 1) % tabs.length];
            if (event.key === 'ArrowLeft')  next = tabs[(current - 1 + tabs.length) % tabs.length];
            if (event.key === 'Home')       next = tabs[0];
            if (event.key === 'End')        next = tabs[tabs.length - 1];

            if (next) {
                event.preventDefault();
                next.focus();
                showTab(next.dataset.tabTarget);
            }
        });
    });

    /* ---------- Mobile menu ---------- */

    function closeMenu() {
        if (!sidebar) return;
        sidebar.classList.remove('open');
        if (!GDD.searchIsOpen || !GDD.searchIsOpen()) document.body.classList.remove('menu-open');
        if (menuButton) {
            menuButton.setAttribute('aria-expanded', 'false');
            menuButton.setAttribute('aria-label', 'Open menu');
        }
    }

    if (menuButton && sidebar) {
        menuButton.addEventListener('click', () => {
            const opening = !sidebar.classList.contains('open');
            sidebar.classList.toggle('open', opening);
            document.body.classList.toggle('menu-open', opening);
            menuButton.setAttribute('aria-expanded', String(opening));
            menuButton.setAttribute('aria-label', opening ? 'Close menu' : 'Open menu');
        });
    }

    window.matchMedia('(min-width: 901px)').addEventListener('change', closeMenu);

    /* ---------- Scenario buttons: show one result at a time ---------- */

    document.addEventListener('click', (event) => {
        const choice = event.target.closest('.btn-interact');
        if (!choice) return;

        const wasOpen = choice.getAttribute('aria-expanded') === 'true';

        choice.closest('.choices').querySelectorAll('.btn-interact').forEach(button => {
            const result = document.getElementById(button.getAttribute('aria-controls'));
            const open = button === choice && !wasOpen;
            button.setAttribute('aria-expanded', String(open));
            if (result) result.hidden = !open;
        });
    });

    /* Gauge effects inside a result (+10 CT, -20 IH) read at a glance: colour and sign together */
    (function markDeltas() {
        const re = /([+\-\u2212]\d+\*?)(\s?)(CT|IH|VP)\b/g;
        document.querySelectorAll('.consequence').forEach(box => {
            const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
            const nodes = [];
            while (walker.nextNode()) nodes.push(walker.currentNode);
            nodes.forEach(node => {
                if (!re.test(node.nodeValue)) { re.lastIndex = 0; return; }
                re.lastIndex = 0;
                const frag = document.createDocumentFragment();
                let last = 0, m;
                const text = node.nodeValue;
                while ((m = re.exec(text))) {
                    frag.append(text.slice(last, m.index));
                    const span = document.createElement('span');
                    span.className = 'delta ' + (m[1][0] === '+' ? 'delta-pos' : 'delta-neg');
                    span.textContent = m[1] + m[2] + m[3];
                    frag.append(span);
                    last = m.index + m[0].length;
                }
                frag.append(text.slice(last));
                node.replaceWith(frag);
            });
        });
    })();

    /* ---------- Tables: labelled cells for phones, collapsible groups ---------- */

    document.querySelectorAll('.data-table').forEach(table => {
        const heads = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim());
        table.querySelectorAll('tbody tr:not(.table-group)').forEach(row => {
            Array.from(row.children).forEach((cell, i) => { if (heads[i]) cell.setAttribute('data-label', heads[i]); });
        });
    });

    document.querySelectorAll('.data-table tr.table-group').forEach(row => {
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-expanded', 'true');

        const set = (expanded) => {
            row.setAttribute('aria-expanded', String(expanded));
            for (let next = row.nextElementSibling; next && !next.classList.contains('table-group'); next = next.nextElementSibling) {
                next.hidden = !expanded;
            }
        };
        const toggle = () => set(row.getAttribute('aria-expanded') !== 'true');

        row.addEventListener('click', toggle);
        row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggle();
            }
        });
        row._set = set;
    });

    /* On a phone, long grouped tables start folded (all but the first group) so the page is not endless */
    if (window.matchMedia('(max-width: 760px)').matches) {
        document.querySelectorAll('.data-table').forEach(table => {
            const groups = table.querySelectorAll('tr.table-group');
            groups.forEach((row, i) => { if (i > 0 && groups.length > 2) row._set(false); });
        });
    }

    /* ---------- Previous / next at the end of every section ---------- */

    function buildPagers() {
        const navLinks = Array.from(document.querySelectorAll('.nav-link[data-view-target]'));

        navLinks.forEach((link, index) => {
            const view = document.getElementById(link.dataset.viewTarget);
            if (!view) return;

            const nav = document.createElement('nav');
            nav.className = 'pager';
            nav.setAttribute('aria-label', 'Continue reading');

            [[navLinks[index - 1], 'Previous'], [navLinks[index + 1], 'Next']].forEach(([target, label]) => {
                if (!target) { nav.appendChild(document.createElement('span')); return; }

                const button = document.createElement('button');
                button.type = 'button';
                button.className = `pager-link pager-${label.toLowerCase()}`;
                button.dataset.viewTarget = target.dataset.viewTarget;

                const small = document.createElement('span');
                small.className = 'pager-label';
                small.textContent = label;
                const title = document.createElement('span');
                title.className = 'pager-title';
                title.textContent = target.textContent.trim();

                button.append(small, title);
                nav.appendChild(button);
            });

            view.appendChild(nav);
        });
    }

    buildPagers();

    /* ---------- "On this page" ---------- */

    const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    const tocObserver = 'IntersectionObserver' in window
        ? new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                tocList.querySelectorAll('a').forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === '#' + entry.target.id));
            });
        }, { rootMargin: '-8% 0px -80% 0px' })
        : null;

    function buildToc() {
        if (!toc || !tocList) return;
        const view = currentView();
        if (tocObserver) tocObserver.disconnect();
        tocList.replaceChildren();
        if (!view || view.id === DEFAULT_VIEW || view.id === 'network-view') { toc.hidden = true; return; }

        const scope = view.querySelector('.tab-panel.active') || view;
        const heads = Array.from(scope.querySelectorAll('h3'));
        if (heads.length < 2) { toc.hidden = true; return; }

        heads.forEach((h, i) => {
            if (!h.id) h.id = `${view.id}-s${i}-${slug(h.textContent)}`;
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = '#' + h.id;
            a.textContent = h.textContent.replace(/\s+/g, ' ').trim();
            a.addEventListener('click', (e) => {
                e.preventDefault();
                h.scrollIntoView({ behavior: behavior(), block: 'start' });
            });
            li.appendChild(a);
            tocList.appendChild(li);
            if (tocObserver) tocObserver.observe(h);
        });
        toc.hidden = false;
    }

    /* ---------- Reading progress ---------- */

    const progress = (function () { try { return JSON.parse(store.get('progress', '{}')) || {}; } catch (e) { return {}; } })();
    let saveTimer = 0;

    function keyNow() { const v = currentView(); return v ? v.id + '/' + currentTabId() : ''; }

    function viewProgress(viewId) {
        const view = document.getElementById(viewId);
        if (!view) return 0;
        const tabs = Array.from(view.querySelectorAll('.tab'));
        if (!tabs.length) return progress[viewId + '/'] || 0;
        return tabs.reduce((sum, t) => sum + (progress[viewId + '/' + t.dataset.tabTarget] || 0), 0) / tabs.length;
    }

    function refreshProgressUI() {
        document.querySelectorAll('.nav-link[data-view-target]').forEach(link => {
            link.style.setProperty('--read', String(Math.round(viewProgress(link.dataset.viewTarget) * 100)));
        });
        updateScroll();
    }

    let ticking = false;
    function updateScroll() {
        ticking = false;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = max > 8 ? Math.min(1, Math.max(0, window.scrollY / max)) : 1;
        if (progressBar) progressBar.style.setProperty('--progress', String(ratio));
        if (backToTop) backToTop.classList.toggle('visible', window.scrollY > 400);

        const key = keyNow();
        if (key && !document.body.classList.contains('is-cover') && ratio > (progress[key] || 0) + 0.02) {
            progress[key] = Math.min(1, ratio >= 0.97 ? 1 : ratio);
            clearTimeout(saveTimer);
            saveTimer = setTimeout(() => {
                store.set('progress', JSON.stringify(progress));
                const v = currentView();
                const link = v && document.querySelector(`.nav-link[data-view-target="${v.id}"]`);
                if (link) link.style.setProperty('--read', String(Math.round(viewProgress(v.id) * 100)));
            }, 350);
        }
    }

    /* ---------- Blocks rise in as they scroll into view ---------- */

    const REVEAL = [
        '.block > *:not(.block):not(.grid):not(.stages):not(.card-grid):not(.decision-list):not(.gallery-grid):not(.credits-grid)',
        '.stages > *', '.card-grid > *', '.grid > *', '.decision-list > *', '.gallery-grid > *', '.credits-grid > *'
    ].join(',');

    let revealObserver = null;
    function setupReveal() {
        if (reduced() || !('IntersectionObserver' in window)) return;
        if (!revealObserver) {
            revealObserver = new IntersectionObserver((entries) => {
                let n = 0;
                entries.filter(e => e.isIntersecting).forEach(entry => {
                    entry.target.style.setProperty('--rd', Math.min(n++ * 60, 360) + 'ms');
                    entry.target.classList.add('in');
                    revealObserver.unobserve(entry.target);
                });
            }, { threshold: 0.06, rootMargin: '0px 0px -6% 0px' });
        }
        document.querySelectorAll(REVEAL).forEach(el => {
            if (el.classList.contains('in') || el.classList.contains('reveal')) return;
            const r = el.getBoundingClientRect();
            const hidden = el.offsetParent === null;
            if (!hidden && r.top < window.innerHeight * 0.9 && r.bottom > 0) return;   // already on screen
            el.classList.add('reveal');
            revealObserver.observe(el);
        });
    }

    /* ---------- Image lightbox ---------- */

    const lightbox = document.createElement('div');
    lightbox.className = 'lightbox';
    lightbox.hidden = true;
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Enlarged image. Press Escape or click to close.');
    lightbox.innerHTML = '<img alt=""><p></p>';
    document.body.appendChild(lightbox);

    document.addEventListener('click', (event) => {
        const img = event.target.closest('figure img');
        if (!img) return;
        const cap = img.closest('figure').querySelector('figcaption');
        lightbox.querySelector('img').src = img.currentSrc || img.src;
        lightbox.querySelector('img').alt = img.alt;
        lightbox.querySelector('p').textContent = cap ? cap.textContent.trim() : img.alt;
        lightbox.hidden = false;
    });
    lightbox.addEventListener('click', () => { lightbox.hidden = true; });

    /* ---------- Keys ---------- */

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            if (!lightbox.hidden) { lightbox.hidden = true; return; }
            if (sidebar && sidebar.classList.contains('open')) {
                closeMenu();
                if (menuButton) menuButton.focus();
            }
            return;
        }
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
        if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
        if (GDD.searchIsOpen && GDD.searchIsOpen()) return;
        if (event.key === '[' || event.key === ']') {
            const links = Array.from(document.querySelectorAll('.nav-link[data-view-target]'));
            const view = currentView();
            const i = links.findIndex(l => l.dataset.viewTarget === (view && view.id));
            const next = links[i + (event.key === ']' ? 1 : -1)];
            if (i >= 0 && next) showView(next.dataset.viewTarget);
        }
    });

    /* ---------- Back to top and print ---------- */

    const backToTop = document.getElementById('backToTop');
    if (backToTop) backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: behavior() }));

    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(updateScroll);
    }, { passive: true });
    window.addEventListener('resize', () => { if (!ticking) { ticking = true; requestAnimationFrame(updateScroll); } });

    const pdfButton = document.getElementById('pdfExportBtn');
    if (pdfButton) pdfButton.addEventListener('click', () => window.print());

    /* ---------- Images that fail to load ---------- */

    document.addEventListener('error', (event) => {
        const img = event.target;
        if (!img || img.tagName !== 'IMG' || img.closest('.lightbox')) return;
        const note = document.createElement('p');
        note.className = 'img-missing';
        note.textContent = `Image not available: ${img.alt || 'untitled'}`;
        img.replaceWith(note);
    }, true);

    /* ---------- Cover: where you left off ---------- */

    (function resume() {
        const slot = document.getElementById('coverResume');
        const last = store.get('last', '');
        if (!slot || !last) return;
        const [view, tab] = last.split('/');
        const link = document.querySelector(`.nav-link[data-view-target="${view}"]`);
        if (!link || view === DEFAULT_VIEW) return;
        const a = slot.querySelector('a');
        a.textContent = link.textContent.trim();
        a.addEventListener('click', (e) => { e.preventDefault(); showView(view, { tab: tab || null }); });
        slot.hidden = false;
    })();

    /* ---------- Start on the right section ---------- */

    applyMotion(store.get('motion', null));
    const start = parseHash();
    showView(start.view, { push: false, scroll: false, tab: start.tab });
    setupReveal();
    refreshProgressUI();
})();