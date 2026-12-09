/* ==========================================================================
   search.js — search the whole document. Ctrl or Cmd + K, or "/".

   The document is long and split over pages and tabs, so a reader who knows
   what they want should not have to hunt. The index is built from the page
   itself the first time the palette opens, so new content is searchable with
   no extra work. Picking a result opens the right page and tab, scrolls to
   the passage and flashes it.
   ========================================================================== */

(function () {
    'use strict';
    window.GDD = window.GDD || {};

    const palette = document.getElementById('palette');
    if (!palette) return;
    const input = palette.querySelector('.palette-input');
    const list = palette.querySelector('.palette-list');

    let index = null;
    let results = [];
    let selected = 0;
    let returnFocus = null;

    const clean = (t) => t.replace(/\s+/g, ' ').trim();

    /* ---------- Index ---------- */

    function buildIndex() {
        const out = [];

        document.querySelectorAll('.nav-link[data-view-target]').forEach(link => {
            const view = link.dataset.viewTarget;
            const title = clean(link.textContent);
            const lead = document.querySelector(`#${view} .page-header .lead`);
            out.push({ kind: 'Page', view, tab: '', el: null, title, text: clean(title + ' ' + (lead ? lead.textContent : '')), snippet: lead ? clean(lead.textContent) : '' });
        });

        document.querySelectorAll('.view-section:not(#cover-view)').forEach(section => {
            const view = section.id;
            const pageTitle = clean((section.querySelector('h2') || {}).textContent || '');
            section.querySelectorAll('.tab').forEach(tab => {
                out.push({ kind: 'Tab', view, tab: tab.dataset.tabTarget, el: null, title: clean(tab.querySelector('.tab-title').textContent), text: clean(tab.textContent), snippet: pageTitle + ': ' + clean(tab.querySelector('.tab-meta').textContent) });
            });

            let heading = pageTitle;
            section.querySelectorAll('h3, h4, h5, p, li, tr, figcaption').forEach(el => {
                if (el.closest('.tabs, .pager, .desktop-note, .network-controls, .toc')) return;
                if (el.closest('li') && el.tagName !== 'LI') return;
                if (el.tagName === 'TR' && (el.closest('thead') || el.classList.contains('table-group'))) return;
                if (el.tagName === 'LI' && el.closest('.chips, .legend-list, .conn-list')) return;
                if (el.tagName === 'P' && el.closest('.callout-title')) return;
                const text = clean(el.textContent);
                if (!text) return;
                const panel = el.closest('.tab-panel');
                const tab = panel ? panel.id : '';
                const isHeading = /^H[345]$/.test(el.tagName);
                if (isHeading) heading = text;
                out.push({ kind: isHeading ? 'Section' : 'Text', view, tab, el, title: isHeading ? text : heading, text, snippet: isHeading ? pageTitle : text });
            });
        });

        if (window.GDD.network) {
            GDD.network.nodes.forEach(n => {
                out.push({ kind: 'Map', view: 'network-view', tab: '', node: n.id, el: null, title: n.label, text: clean(n.label + ' ' + n.role), snippet: n.role });
            });
        }

        out.forEach(e => { e.hay = e.text.toLowerCase(); e.titleLow = e.title.toLowerCase(); });
        return out;
    }

    /* ---------- Search ---------- */

    function search(query) {
        const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
        if (!tokens.length) return index.filter(e => e.kind === 'Page').slice(0, 8);

        const scored = [];
        for (const e of index) {
            let score = 0, ok = true;
            for (const t of tokens) {
                const at = e.hay.indexOf(t);
                if (at < 0) { ok = false; break; }
                score += 2 + (e.titleLow.includes(t) ? 6 : 0) + (at === 0 ? 2 : 0);
            }
            if (!ok) continue;
            score += { Page: 6, Tab: 4, Map: 3, Section: 3, Text: 0 }[e.kind];
            scored.push([score, e]);
        }
        scored.sort((a, b) => b[0] - a[0]);
        return scored.slice(0, 8).map(x => x[1]);
    }

    function highlight(text, tokens, max) {
        const frag = document.createDocumentFragment();
        let t = text;
        if (max && t.length > max) {
            const low = t.toLowerCase();
            const first = tokens.map(k => low.indexOf(k)).filter(i => i >= 0).sort((a, b) => a - b)[0] || 0;
            const from = Math.max(0, first - 40);
            t = (from > 0 ? '… ' : '') + t.slice(from, from + max) + (from + max < text.length ? ' …' : '');
        }
        if (!tokens.length) { frag.append(t); return frag; }
        const re = new RegExp('(' + tokens.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig');
        t.split(re).forEach((part, i) => {
            if (i % 2) { const m = document.createElement('mark'); m.textContent = part; frag.append(m); }
            else if (part) frag.append(part);
        });
        return frag;
    }

    function render() {
        const tokens = input.value.toLowerCase().split(/\s+/).filter(Boolean);
        list.replaceChildren();
        if (!results.length) {
            const li = document.createElement('li');
            li.className = 'palette-empty';
            li.textContent = 'Nothing found. Try fewer or different words.';
            list.appendChild(li);
            input.removeAttribute('aria-activedescendant');
            return;
        }
        results.forEach((r, i) => {
            const li = document.createElement('li');
            li.className = 'palette-item';
            li.id = 'palette-opt-' + i;
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', String(i === selected));
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.tabIndex = -1;
            const kind = document.createElement('span');
            kind.className = 'palette-kind';
            kind.textContent = r.kind;
            const body = document.createElement('span');
            const title = document.createElement('span');
            title.className = 'palette-title';
            title.append(highlight(r.title, tokens, 90));
            const snip = document.createElement('span');
            snip.className = 'palette-snippet';
            snip.append(highlight(r.snippet, tokens, 140));
            body.append(title, snip);
            btn.append(kind, body);
            btn.addEventListener('click', () => choose(i));
            btn.addEventListener('mousemove', () => { if (selected !== i) { selected = i; mark(); } });
            li.appendChild(btn);
            list.appendChild(li);
        });
        input.setAttribute('aria-activedescendant', 'palette-opt-' + selected);
    }

    function mark() {
        list.querySelectorAll('.palette-item').forEach((li, i) => li.setAttribute('aria-selected', String(i === selected)));
        input.setAttribute('aria-activedescendant', 'palette-opt-' + selected);
        const cur = list.children[selected];
        if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    }

    function choose(i) {
        const r = results[i];
        if (!r) return;
        close(false);
        if (r.node && GDD.selectNetworkNode) {
            GDD.go(r.view, '', null);
            requestAnimationFrame(() => setTimeout(() => GDD.selectNetworkNode(r.node), 120));
            return;
        }
        GDD.go(r.view, r.tab, r.el);
    }

    /* ---------- Open and close ---------- */

    function open() {
        if (!index) index = buildIndex();
        returnFocus = document.activeElement;
        palette.hidden = false;
        document.body.classList.add('menu-open');
        input.value = '';
        results = search('');
        selected = 0;
        render();
        input.focus();
    }

    function close(restore) {
        palette.hidden = true;
        document.body.classList.remove('menu-open');
        if (restore !== false && returnFocus && returnFocus.focus) returnFocus.focus();
    }

    input.addEventListener('input', () => {
        results = search(input.value.trim());
        selected = 0;
        render();
    });

    input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (results.length) { selected = (selected + 1) % results.length; mark(); } }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (results.length) { selected = (selected - 1 + results.length) % results.length; mark(); } }
        else if (e.key === 'Enter') { e.preventDefault(); choose(selected); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'Tab') { e.preventDefault(); }   // keep focus in the box
    });

    palette.querySelector('.palette-scrim').addEventListener('click', () => close());

    document.addEventListener('keydown', (e) => {
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
        const combo = (e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey);
        if (combo || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
            e.preventDefault();
            palette.hidden ? open() : close();
        }
    });

    document.querySelectorAll('[data-open-search]').forEach(btn => btn.addEventListener('click', open));

    GDD.openSearch = open;
    GDD.closeSearch = () => close();
    GDD.searchIsOpen = () => !palette.hidden;
})();