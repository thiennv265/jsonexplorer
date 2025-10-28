/* JSON Explorer — vanilla JS */
(() => {
  // helpers
  const $ = (s, ctx = document) => ctx.querySelector(s);
  const $$ = (s, ctx = document) => Array.from((ctx || document).querySelectorAll(s));
  const container = $('#tree');
  const input = $('#json-input');
  const parseBtn = $('#parse-btn');
  const prettifyBtn = $('#prettify-btn');
  const minifyBtn = $('#minify-btn');
  const clearBtn = $('#clear-btn');
  const fetchBtn = $('#fetch-btn');
  const urlInput = $('#url-input');
  const fileInput = $('#file-input');
  const expandAllBtn = $('#expand-all');
  const collapseAllBtn = $('#collapse-all');
  const status = $('#status');
  const searchInput = $('#search-input');
  const searchBtn = $('#search-btn');
  const clearSearchBtn = $('#clear-search');
  const downloadBtn = $('#download-btn');
  const copyRaw = $('#copy-raw');
  const copyPretty = $('#copy-pretty');
  const meta = $('#meta');

  let currentJson = null;       // actual object
  let nodeIdCounter = 1;        // unique id for nodes

  // utilities
  function setStatus(msg, type = 'info') {
    status.textContent = msg;
    status.className = type === 'error' ? 'info small muted error' : 'info small muted';
  }

  function safeParse(text) {
    try {
      return { ok: true, data: JSON.parse(text) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function formatPretty(obj) { return JSON.stringify(obj, null, 2); }
  function formatMin(obj) { return JSON.stringify(obj); }

  // Build tree DOM
  function createNode(key, value, parentPath = '') {
    const nodeId = nodeIdCounter++;
    const el = document.createElement('div');
    el.className = 'node';
    el.dataset.nodeId = nodeId;

    const row = document.createElement('div');
    row.className = 'node-row';
    row.tabIndex = 0;

    const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
    const isArray = Array.isArray(value);
    const isPrimitive = !isObject && !isArray;

    // toggle for collapsible
    const toggle = document.createElement('button');
    toggle.className = 'toggle';
    toggle.type = 'button';
    toggle.title = isPrimitive ? 'No children' : 'Toggle expand/collapse';
    toggle.innerText = isPrimitive ? '' : '+';
    toggle.disabled = isPrimitive;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', `children-${nodeId}`);

    // key label
    const keySpan = document.createElement('span');
    keySpan.className = 'key';
    keySpan.textContent = key === null ? '' : String(key);

    // separator
    const sep = document.createElement('span');
    sep.className = 'sep';
    sep.textContent = key === null ? '' : ':';

    // value representation
    const valSpan = document.createElement('span');
    valSpan.className = 'value';

    if (isObject) {
      valSpan.innerHTML = `<span class="object-brace">{…}</span> <span class="type-badge">object</span>`;
    } else if (isArray) {
      valSpan.innerHTML = `<span class="array-brace">[${value.length} items]</span> <span class="type-badge">array</span>`;
    } else if (value === null) {
      valSpan.textContent = 'null';
      valSpan.classList.add('null', 'value');
    } else {
      const t = typeof value;
      valSpan.textContent = String(value);
      valSpan.classList.add(t, 'value');
      // add quotes for strings for clarity
      if (t === 'string') {
        valSpan.textContent = `"${value}"`;
      }
    }

    // path (for hover)
    const path = parentPath === '' ? (key === null ? '' : String(key)) : (key === null ? parentPath : `${parentPath}.${key}`);
    const pathSpan = document.createElement('span');
    pathSpan.className = 'path';
    pathSpan.textContent = path;
    pathSpan.title = path;

    // assemble row
    row.appendChild(toggle);
    if (key !== null) row.appendChild(keySpan);
    if (key !== null) row.appendChild(sep);
    row.appendChild(valSpan);
    row.appendChild(pathSpan);

    el.appendChild(row);

    // children container
    const childrenWrap = document.createElement('div');
    childrenWrap.className = 'children';
    childrenWrap.id = `children-${nodeId}`;
    childrenWrap.style.display = 'none';
    childrenWrap.style.paddingLeft = '14px';

    // attach events
    if (!isPrimitive) {
      // populate children lazily when expanded
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        if (expanded) {
          // collapse
          childrenWrap.style.display = 'none';
          toggle.innerText = '+';
          toggle.setAttribute('aria-expanded', 'false');
        } else {
          // expand
          if (!childrenWrap.hasChildNodes()) {
            // build children fragment
            const frag = document.createDocumentFragment();
            if (isArray) {
              value.forEach((v, i) => frag.appendChild(createNode(i, v, path)));
            } else {
              Object.keys(value).forEach(k => frag.appendChild(createNode(k, value[k], path)));
            }
            childrenWrap.appendChild(frag);
          }
          childrenWrap.style.display = 'block';
          toggle.innerText = '−';
          toggle.setAttribute('aria-expanded', 'true');
        }
      });

      // keyboard accessibility for row (Enter or Space toggle)
      row.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          toggle.click();
        }
      });
    }

    el.appendChild(childrenWrap);
    return el;
  }

  function renderTree(obj) {
    nodeIdCounter = 1;
    container.innerHTML = '';
    const frag = document.createDocumentFragment();
    const rootNode = createNode('(root)', obj, '');
    // autosexpand root children
    const rootToggle = rootNode.querySelector('.toggle');
    if (rootToggle && !rootToggle.disabled) rootToggle.click();
    frag.appendChild(rootNode);
    container.appendChild(frag);

    meta.textContent = `Type: ${Array.isArray(obj) ? 'array' : typeof obj === 'object' ? 'object' : typeof obj} • Top keys: ${Object.keys(obj || {}).length || (Array.isArray(obj) ? obj.length : 0)}`;
  }

  // Expand / Collapse all
  function setAll(expand = true) {
    const toggles = $$('.toggle', container).filter(t => !t.disabled);
    toggles.forEach(t => {
      const ctrl = t;
      const id = ctrl.getAttribute('aria-controls');
      const wrap = document.getElementById(id);
      if (!wrap) return;
      if (expand) {
        if (wrap.style.display === 'none') {
          ctrl.click();
        }
      } else {
        if (wrap.style.display !== 'none') {
          ctrl.click();
        }
      }
    });
  }

  // Search and highlight
  function highlightMatches(q) {
    clearHighlights();
    if (!q) return 0;
    const norm = String(q).toLowerCase();
    let count = 0;
    // scan keys and values
    const nodes = $$('.node', container);
    nodes.forEach(node => {
      const keyEl = node.querySelector('.key');
      const valEl = node.querySelector('.value');
      const pathEl = node.querySelector('.path');

      const keyText = keyEl ? keyEl.textContent.toLowerCase() : '';
      const valText = valEl ? valEl.textContent.toLowerCase() : '';
      const pathText = pathEl ? pathEl.textContent.toLowerCase() : '';

      if (keyText.includes(norm) || valText.includes(norm) || pathText.includes(norm)) {
        // expand parent chain to reveal this node
        let parent = node.parentElement;
        while (parent && parent !== container) {
          if (parent.classList.contains('children') && parent.style.display === 'none') {
            // find toggle that controls this parent and open it
            const id = parent.id;
            const toggle = container.querySelector(`.toggle[aria-controls="${id}"]`);
            if (toggle) toggle.click();
          }
          parent = parent.parentElement;
        }
        // highlight matched substrings in key and value
        [keyEl, valEl, pathEl].forEach(el => {
          if (!el) return;
          const original = el.textContent;
          const lower = original.toLowerCase();
          const idx = lower.indexOf(norm);
          if (idx >= 0) {
            const before = original.slice(0, idx);
            const match = original.slice(idx, idx + q.length);
            const after = original.slice(idx + q.length);
            el.innerHTML = `${escapeHtml(before)}<span class="highlight">${escapeHtml(match)}</span>${escapeHtml(after)}`;
            count++;
          }
        });
      }
    });
    return count;
  }

  function clearHighlights() {
    // restore text content for key/value/path elements
    const elems = $$('.key, .value, .path', container);
    elems.forEach(el => {
      // If the element contains highlight spans, replace with plain text (strip tags)
      if (el.querySelector('.highlight')) {
        el.textContent = el.textContent; // resets innerHTML to textContent
      }
    });
  }

  // helpers to escape HTML when inserting fragments
  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Parse action
  parseBtn.addEventListener('click', () => {
    const txt = input.value.trim();
    if (!txt) { setStatus('Paste or load JSON first', 'error'); return; }
    const res = safeParse(txt);
    if (!res.ok) { setStatus(`Parse error: ${res.error}`, 'error'); return; }
    currentJson = res.data;
    renderTree(currentJson);
    setStatus('JSON parsed successfully');
  });

  // Prettify / Minify
  prettifyBtn.addEventListener('click', () => {
    if (!input.value.trim()) { setStatus('No JSON to prettify', 'error'); return; }
    const res = safeParse(input.value);
    if (!res.ok) { setStatus(`Parse error: ${res.error}`, 'error'); return; }
    input.value = formatPretty(res.data);
    setStatus('Prettified JSON');
  });
  minifyBtn.addEventListener('click', () => {
    if (!input.value.trim()) { setStatus('No JSON to minify', 'error'); return; }
    const res = safeParse(input.value);
    if (!res.ok) { setStatus(`Parse error: ${res.error}`, 'error'); return; }
    input.value = formatMin(res.data);
    setStatus('Minified JSON');
  });

  // Clear
  clearBtn.addEventListener('click', () => {
    input.value = '';
    container.innerHTML = '';
    currentJson = null;
    setStatus('Cleared');
    meta.textContent = 'No JSON loaded';
  });

  // File open
  fileInput.addEventListener('change', (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      input.value = e.target.result;
      setStatus(`Loaded file: ${f.name}`);
    };
    reader.onerror = () => setStatus('Failed to read file', 'error');
    reader.readAsText(f);
    // reset to allow same file again
    fileInput.value = '';
  });

  // Fetch from URL
  fetchBtn.addEventListener('click', async () => {
    const url = urlInput.value.trim();
    if (!url) { setStatus('Enter a URL', 'error'); return; }
    setStatus('Fetching...', 'info');
    try {
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`);
      const text = await resp.text();
      // attempt parse to validate
      const res = safeParse(text);
      if (!res.ok) {
        // maybe it's JSONP or requires trimming — try to find first '{' or '['
        const start = text.indexOf('{') >= 0 ? text.indexOf('{') : text.indexOf('[');
        if (start > 0) {
          const sliced = text.slice(start);
          const r2 = safeParse(sliced);
          if (r2.ok) {
            input.value = formatPretty(r2.data);
            setStatus('Loaded (trimmed JSON) from URL');
            return;
          }
        }
        throw new Error('Response is not valid JSON');
      }
      input.value = formatPretty(res.data);
      setStatus('Loaded JSON from URL');
    } catch (err) {
      setStatus(`Fetch error: ${err.message}`, 'error');
    }
  });

  // Expand / Collapse
  expandAllBtn.addEventListener('click', () => setAll(true));
  collapseAllBtn.addEventListener('click', () => setAll(false));

  // Download JSON
  downloadBtn.addEventListener('click', () => {
    if (!input.value.trim()) { setStatus('Nothing to download', 'error'); return; }
    const blob = new Blob([input.value], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'data.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus('Download started');
  });

  // Copy raw / pretty
  copyRaw.addEventListener('click', async () => {
    if (!input.value.trim()) { setStatus('No JSON to copy', 'error'); return; }
    try {
      await navigator.clipboard.writeText(input.value);
      setStatus('Raw JSON copied to clipboard');
    } catch (e) {
      setStatus('Clipboard copy failed', 'error');
    }
  });
  copyPretty.addEventListener('click', async () => {
    if (!input.value.trim()) { setStatus('No JSON to copy', 'error'); return; }
    const res = safeParse(input.value);
    if (!res.ok) { setStatus('Cannot copy pretty: invalid JSON', 'error'); return; }
    try {
      await navigator.clipboard.writeText(formatPretty(res.data));
      setStatus('Pretty JSON copied to clipboard');
    } catch (e) {
      setStatus('Clipboard copy failed', 'error');
    }
  });

  // Search
  function doSearch() {
    const q = searchInput.value.trim();
    if (!q) { setStatus('Enter a search query', 'error'); return; }
    const matches = highlightMatches(q);
    setStatus(`Search complete — ${matches} matches`);
  }
  searchBtn.addEventListener('click', doSearch);
  searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
  clearSearchBtn.addEventListener('click', () => { searchInput.value = ''; clearHighlights(); setStatus('Search cleared'); });

  // Utility: escape HTML already handled in helper

  // initial sample JSON for convenience
  const sample = {
    "company": "Aurora Labs",
    "employees": [
      { "id": 1, "name": "Alice", "roles": ["designer", "frontend"], "meta": { "active": true, "since": "2018-11-01" } },
      { "id": 2, "name": "Bob", "roles": ["backend"], "meta": { "active": false, "since": "2017-07-15" } }
    ],
    "features": {
      "auth": true,
      "payments": { "enabled": false, "providers": ["stripe", "paypal"] },
      "limits": { "requestsPerMinute": 1200, "storageMB": 2048 }
    },
    "notes": null
  };
  input.value = JSON.stringify(sample, null, 2);
  setStatus('Sample JSON loaded — press Parse & View to explore');

  // keyboard accessibility: focus outline for keyboard only
  (function keyboardOutline(){
    let usingMouse = false;
    document.addEventListener('mousedown', () => usingMouse = true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') usingMouse = false; });
    document.addEventListener('focusin', (e) => {
      if (!usingMouse) e.target.classList.add('focus-visible');
    });
    document.addEventListener('focusout', (e) => e.target.classList.remove('focus-visible'));
  })();

})();
