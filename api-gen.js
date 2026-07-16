// ═══════════════════════════════════════════════════════════════════════════════
// API Generator & Live Tester — Pure JS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Mock Server Registry ─────────────────────────────────────────────────────
const mockApis = new Map(); // key: "METHOD /path" → config

// ─── DOM References ───────────────────────────────────────────────────────────
// Generator panel
const genMethod   = document.getElementById('gen-method');
const genEndpoint = document.getElementById('gen-endpoint');
const genDesc     = document.getElementById('gen-desc');
const genStatus   = document.getElementById('gen-status');
const genBody     = document.getElementById('gen-body');
const btnGenerate = document.getElementById('btn-generate');
const genPreview  = document.getElementById('gen-preview');
const genBadge    = document.getElementById('gen-badge');
const genEndpointText = document.getElementById('gen-endpoint-text');
const genPreviewDesc  = document.getElementById('gen-preview-desc');

// Tester panel
const reqMethod = document.getElementById('req-method');
const reqUrl    = document.getElementById('req-url');
const btnSend   = document.getElementById('btn-send');
const reqBody   = document.getElementById('req-body');
const responseSection = document.getElementById('response-section');
const emptyState = document.getElementById('empty-state');
const resStatus  = document.getElementById('res-status');
const resTimeVal = document.getElementById('res-time-val');
const resSizeVal = document.getElementById('res-size-val');
const resBodyText = document.getElementById('res-body-text');
const resHeadersBody = document.getElementById('res-headers-body');
const btnCopyResponse = document.getElementById('btn-copy-response');

// ─── KV Pair Management ───────────────────────────────────────────────────────
function createKvRow(container, key = '', value = '') {
  const row = document.createElement('div');
  row.className = 'kv-row';
  row.innerHTML = `
    <input type="text" class="kv-key" placeholder="Key" value="${escapeAttr(key)}" />
    <input type="text" class="kv-val" placeholder="Value" value="${escapeAttr(value)}" />
    <button class="btn-remove" title="Remove">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
    </button>
  `;
  row.querySelector('.btn-remove').addEventListener('click', () => row.remove());
  container.appendChild(row);
}

function getKvPairs(containerId) {
  const container = document.getElementById(containerId);
  const rows = container.querySelectorAll('.kv-row');
  const pairs = {};
  rows.forEach(row => {
    const key = row.querySelector('.kv-key').value.trim();
    const val = row.querySelector('.kv-val').value.trim();
    if (key) pairs[key] = val;
  });
  return pairs;
}

function getKvArray(containerId) {
  const container = document.getElementById(containerId);
  const rows = container.querySelectorAll('.kv-row');
  const arr = [];
  rows.forEach(row => {
    const key = row.querySelector('.kv-key').value.trim();
    const val = row.querySelector('.kv-val').value.trim();
    if (key) arr.push({ key, val });
  });
  return arr;
}

function escapeAttr(str) {
  return str.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Init some default KV pairs
createKvRow(document.getElementById('gen-headers'), 'Content-Type', 'application/json');
createKvRow(document.getElementById('gen-headers'), 'X-Mock-Server', 'true');
createKvRow(document.getElementById('gen-params'), 'page', '1');
createKvRow(document.getElementById('gen-params'), 'limit', '10');

createKvRow(document.getElementById('req-headers'), 'Accept', 'application/json');
createKvRow(document.getElementById('req-params'), 'page', '1');

// Add KV button handlers
document.querySelectorAll('.btn-add').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.target);
    createKvRow(target);
  });
});

// ─── Request Tabs ─────────────────────────────────────────────────────────────
document.querySelectorAll('.req-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.req-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    document.querySelectorAll('.req-tab-panel').forEach(p => p.hidden = true);
    document.getElementById(`panel-${tab.dataset.tab}`).hidden = false;
  });
});

// ─── JSON Syntax Highlighting ─────────────────────────────────────────────────
function highlightJson(obj) {
  const json = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
  return json.replace(/("(?:[^"\\]|\\.)*")\s*:/g, '<span class="json-key">$1</span>:')
    .replace(/:\s*("(?:[^"\\]|\\.)*")/g, ': <span class="json-string">$1</span>')
    .replace(/:\s*(-?\d+\.?\d*)/g, ': <span class="json-number">$1</span>')
    .replace(/:\s*(true|false)/g, ': <span class="json-bool">$1</span>')
    .replace(/:\s*(null)/g, ': <span class="json-null">$1</span>')
    .replace(/([{}\[\]])/g, '<span class="json-brace">$1</span>');
}

// ─── Format Bytes ─────────────────────────────────────────────────────────────
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

// ─── Status Badge ─────────────────────────────────────────────────────────────
function statusClass(code) {
  if (code >= 200 && code < 300) return 'success';
  if (code >= 300 && code < 400) return 'warning';
  return 'error';
}

function statusText(code) {
  const map = {
    200: '200 OK', 201: '201 Created', 204: '204 No Content',
    301: '301 Moved', 304: '304 Not Modified',
    400: '400 Bad Request', 401: '401 Unauthorized', 403: '403 Forbidden',
    404: '404 Not Found', 405: '405 Method Not Allowed', 409: '409 Conflict',
    500: '500 Server Error', 502: '502 Bad Gateway', 503: '503 Unavailable'
  };
  return map[code] || `${code} Unknown`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GENERATE API
// ═══════════════════════════════════════════════════════════════════════════════
btnGenerate.addEventListener('click', () => {
  const method = genMethod.value;
  const endpoint = genEndpoint.value.trim() || '/api/endpoint';
  const desc = genDesc.value.trim();
  const status = parseInt(genStatus.value);
  const headers = getKvPairs('gen-headers');
  const params = getKvArray('gen-params');
  const bodyText = genBody.value.trim();

  let bodyObj;
  try {
    bodyObj = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    alert('Invalid JSON in Response Body. Please fix it.');
    genBody.focus();
    return;
  }

  const key = `${method} ${endpoint}`;
  mockApis.set(key, {
    method, endpoint, desc, status, headers, params, body: bodyObj, bodyText
  });

  // Update preview
  genPreview.hidden = false;
  genEndpointText.textContent = key;
  genPreviewDesc.textContent = desc || 'No description';
  genBadge.textContent = 'MOCK API READY';
  genBadge.className = 'gen-badge gen-badge-success';

  // Auto-fill tester
  reqMethod.value = method;
  reqUrl.value = endpoint;

  // Flash effect
  btnGenerate.style.transform = 'scale(0.97)';
  setTimeout(() => { btnGenerate.style.transform = ''; }, 150);
});

// ═══════════════════════════════════════════════════════════════════════════════
// SEND REQUEST
// ═══════════════════════════════════════════════════════════════════════════════
btnSend.addEventListener('click', async () => {
  const method = reqMethod.value;
  let url = reqUrl.value.trim();
  if (!url) { reqUrl.focus(); return; }

  const reqHeaders = getKvPairs('req-headers');
  const reqParams = getKvParams('req-params');
  const reqBodyText = reqBody.value.trim();

  btnSend.disabled = true;
  btnSend.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="spin">
      <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
    </svg>
    Sending...
  `;

  // Build URL with query params
  const urlObj = new URL(url, 'http://localhost');
  Object.entries(reqParams).forEach(([k, v]) => urlObj.searchParams.set(k, v));
  const fullUrl = urlObj.pathname + urlObj.search;

  const startTime = performance.now();

  // Check mock server first
  const mockKey = `${method} ${urlObj.pathname}`;
  const mockApi = mockApis.get(mockKey);

  try {
    if (mockApi) {
      // ─── Mock Response ───────────────────────────────────
      await new Promise(r => setTimeout(r, 50 + Math.random() * 150)); // Simulate latency
      const elapsed = performance.now() - startTime;
      const resHeaders = { ...mockApi.headers };
      const bodyStr = mockApi.bodyText || JSON.stringify(mockApi.body, null, 2);
      const bodySize = new Blob([bodyStr]).size;

      showResponse({
        status: mockApi.status,
        headers: resHeaders,
        body: mockApi.body,
        bodyText: bodyStr,
        time: elapsed,
        size: bodySize
      });
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      // ─── Real HTTP Request ───────────────────────────────
      const fetchOpts = {
        method,
        headers: reqHeaders,
      };
      if (method !== 'GET' && method !== 'HEAD' && reqBodyText) {
        fetchOpts.body = reqBodyText;
      }

      const resp = await fetch(url, fetchOpts);
      const elapsed = performance.now() - startTime;
      const text = await resp.text();
      const size = new Blob([text]).size;

      let body;
      try { body = JSON.parse(text); } catch { body = text; }

      const resHeaders = {};
      resp.headers.forEach((v, k) => { resHeaders[k] = v; });

      showResponse({
        status: resp.status,
        headers: resHeaders,
        body,
        bodyText: text,
        time: elapsed,
        size
      });
    } else {
      // No mock found for relative URL
      showResponse({
        status: 404,
        headers: {},
        body: { error: 'No mock API generated for this endpoint', hint: 'Generate a mock API first, or use a full URL (http://...)' },
        bodyText: JSON.stringify({ error: 'No mock API generated for this endpoint' }, null, 2),
        time: performance.now() - startTime,
        size: 0
      });
    }
  } catch (err) {
    const elapsed = performance.now() - startTime;
    showResponse({
      status: 0,
      headers: {},
      body: { error: err.message },
      bodyText: JSON.stringify({ error: err.message }, null, 2),
      time: elapsed,
      size: 0
    });
  } finally {
    btnSend.disabled = false;
    btnSend.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <line x1="22" y1="2" x2="11" y2="13"></line>
        <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
      </svg>
      Send
    `;
  }
});

function getKvParams(containerId) {
  return getKvPairs(containerId);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHOW RESPONSE
// ═══════════════════════════════════════════════════════════════════════════════
function showResponse({ status, headers, body, bodyText, time, size }) {
  emptyState.hidden = true;
  responseSection.hidden = false;

  // Status
  resStatus.textContent = status === 0 ? 'ERROR' : statusText(status);
  resStatus.className = `status-badge ${status === 0 ? 'error' : statusClass(status)}`;

  // Meta
  resTimeVal.textContent = `${Math.round(time)}ms`;
  resSizeVal.textContent = formatBytes(size);

  // Response Headers
  const headerKeys = Object.keys(headers);
  if (headerKeys.length > 0) {
    resHeadersBody.innerHTML = headerKeys.map(k =>
      `<div><span class="res-header-key">${escapeHtml(k)}</span>: <span class="res-header-val">${escapeHtml(String(headers[k]))}</span></div>`
    ).join('');
  } else {
    resHeadersBody.innerHTML = '<span style="color:var(--text-muted)">No headers</span>';
  }

  // Response Body
  if (typeof body === 'object' && body !== null) {
    const formatted = JSON.stringify(body, null, 2);
    resBodyText.innerHTML = highlightJson(formatted);
  } else {
    resBodyText.textContent = bodyText || String(body);
  }

  // Store for copy
  btnCopyResponse.dataset.body = bodyText || JSON.stringify(body, null, 2);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ─── Copy Response ────────────────────────────────────────────────────────────
btnCopyResponse.addEventListener('click', () => {
  const text = btnCopyResponse.dataset.body || resBodyText.textContent;
  navigator.clipboard.writeText(text).then(() => {
    btnCopyResponse.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-green)" stroke-width="2">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    `;
    setTimeout(() => {
      btnCopyResponse.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
      `;
    }, 1500);
  });
});

// ─── Enter key on URL input ──────────────────────────────────────────────────
reqUrl.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !btnSend.disabled) btnSend.click();
});

// ─── Spin animation (for send button) ────────────────────────────────────────
const spinStyle = document.createElement('style');
spinStyle.textContent = `@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}.spin{animation:spin 0.8s linear infinite}`;
document.head.appendChild(spinStyle);
