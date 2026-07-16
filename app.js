// ─── Config ───────────────────────────────────────────────────────────────────
const API_KEY   = '2d26fef217c82c6c4161d66a2ae711be77b404c5f333932e0d7e6b422add46df';
const API_BASE  = '/api/';

// ─── DOM Elements ─────────────────────────────────────────────────────────────
const urlInput   = document.getElementById('yt-url');
const btnPaste   = document.getElementById('btn-paste');
const qualitySel = document.getElementById('quality');
const btnDl      = document.getElementById('btn-download');
const btnText    = document.getElementById('btn-text');
const statusArea = document.getElementById('status-area');
const statusIcon = document.getElementById('status-icon');
const statusText = document.getElementById('status-text');
const resultCard = document.getElementById('result-card');
const resultThumb= document.getElementById('result-thumb');
const resultTitle= document.getElementById('result-title');
const resultMeta = document.getElementById('result-meta');
const btnSave    = document.getElementById('btn-save');
const saveText   = document.getElementById('save-text');
const progressBar= document.getElementById('progress-bar');
const progressFill= document.getElementById('progress-fill');
const progressText= document.getElementById('progress-text');
const urlHint    = document.getElementById('url-hint');

// Store current download URL
let currentDownloadUrl = null;

// ─── Utility Functions ─────────────────────────────────────────────────────────

// Extract YouTube video ID from various URL formats
function extractVideoId(url) {
  url = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

// Get thumbnail URL from video ID
function getThumbnail(videoId) {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

// Validate URL on input
function validateUrl() {
  const val = urlInput.value.trim();
  if (!val) {
    urlHint.textContent = '';
    urlHint.className = 'input-hint';
    return false;
  }
  const id = extractVideoId(val);
  if (id) {
    urlHint.textContent = `Video ID: ${id}`;
    urlHint.className = 'input-hint ok';
    return true;
  } else {
    urlHint.textContent = 'Invalid YouTube URL';
    urlHint.className = 'input-hint error';
    return false;
  }
}

// Show status message
function showStatus(msg, type) {
  statusArea.hidden = false;
  statusArea.className = `status-area ${type}`;
  statusText.textContent = msg;
}

// Hide status
function hideStatus() {
  statusArea.hidden = true;
}

// Set loading state
function setLoading(on) {
  btnDl.disabled = on;
  if (on) {
    btnDl.classList.add('btn-loading');
  } else {
    btnDl.classList.remove('btn-loading');
  }
}

// ─── Paste Button ──────────────────────────────────────────────────────────────
btnPaste.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    urlInput.value = text;
    urlInput.dispatchEvent(new Event('input'));
    urlInput.focus();
  } catch {
    // Fallback: focus input for manual paste
    urlInput.focus();
    urlInput.select();
  }
});

// ─── URL Validation on Input ────────────────────────────────────────────────────
urlInput.addEventListener('input', validateUrl);

// ─── Enter key triggers download ───────────────────────────────────────────────
urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !btnDl.disabled) btnDl.click();
});

// ─── Download Handler ──────────────────────────────────────────────────────────
btnDl.addEventListener('click', async () => {
  // Reset previous result
  resultCard.hidden = true;
  hideStatus();

  const rawUrl = urlInput.value.trim();
  if (!rawUrl) {
    showStatus('Please enter a YouTube URL.', 'error');
    urlInput.focus();
    return;
  }

  const videoId = extractVideoId(rawUrl);
  if (!videoId) {
    showStatus('Invalid YouTube URL. Please check and try again.', 'error');
    return;
  }

  const quality = qualitySel.value;
  const ytUrl   = `https://www.youtube.com/watch?v=${videoId}`;

  // Show thumbnail immediately
  resultThumb.style.backgroundImage = `url('${getThumbnail(videoId)}')`;

  setLoading(true);
  showStatus('Connecting to server...', 'success');

  try {
    // ── Step 1: Call the asitha.top API ──────────────────────────────────────
    //    Endpoint: YouTube Downloader API
    //    Method:   GET with Authorization header
    //    Params:   url  = YouTube URL
    //              fo   = 1 (MP4 Video)
    //              qu   = quality (144 / 240 / 360 / 480 / 720 / 1080)

    const apiUrl = new URL(`${API_BASE}ytapi`, window.location.origin);
    apiUrl.searchParams.set('url', ytUrl);
    apiUrl.searchParams.set('fo', '1');   // MP4 Video
    apiUrl.searchParams.set('qu', quality);

    const res = await fetch(apiUrl.toString(), {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`API error ${res.status}: ${errBody.slice(0, 120)}`);
    }

    const data = await res.json();
    console.log('API Response:', data);

    // ── Step 2: Parse response ──────────────────────────────────────────────
    //    Expected fields: downloadData / url / link / downloadUrl
    let downloadUrl = null;
    let title       = data.title || data.name || 'YouTube Video';
    let duration    = data.duration || '';
    let fileSize    = data.size || data.fileSize || '';

    // Try common response field names
    if (data.url)              downloadUrl = data.url;
    else if (data.link)        downloadUrl = data.link;
    else if (data.downloadUrl) downloadUrl = data.downloadUrl;
    else if (data.downloadData) {
      // downloadData may be an object or string
      if (typeof data.downloadData === 'string') {
        downloadUrl = data.downloadData;
      } else if (data.downloadData.url) {
        downloadUrl = data.downloadData.url;
      } else if (data.downloadData.link) {
        downloadUrl = data.downloadData.link;
      }
    }

    if (!downloadUrl) {
      // Show raw response for debugging
      showStatus(
        `Could not find download URL. Response: ${JSON.stringify(data).slice(0, 200)}`,
        'error'
      );
      setLoading(false);
      return;
    }

    // Try to extract title from download URL if not in response
    if (title === 'YouTube Video' && downloadUrl) {
      try {
        const titleParam = new URL(downloadUrl).searchParams.get('title');
        if (titleParam) title = decodeURIComponent(titleParam);
      } catch {}
    }

    // Fetch real title from YouTube oEmbed in background
    if (title === 'YouTube Video') {
      try {
        const oResp = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(ytUrl)}&format=json`);
        if (oResp.ok) {
          const oData = await oResp.json();
          if (oData.title) title = oData.title;
        }
      } catch {}
    }

    // ── Step 3: Show result ─────────────────────────────────────────────────
    resultTitle.textContent = title;

    const metaParts = [];
    if (quality)  metaParts.push(`${quality}p MP4`);
    if (duration) metaParts.push(duration);
    if (fileSize) metaParts.push(fileSize);
    resultMeta.textContent = metaParts.join('  •  ') || 'Ready to download';

    // Store download URL and enable save button
    currentDownloadUrl = downloadUrl;
    btnSave.disabled = false;
    const safeName = title.replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 60) || 'video';
    btnSave.dataset.filename = `${safeName}.mp4`;

    resultCard.hidden = false;
    showStatus('Download link ready! Click "Save Video" below.', 'success');

  } catch (err) {
    console.error(err);
    showStatus(`Error: ${err.message}`, 'error');
  } finally {
    setLoading(false);
  }
});

// ─── Save Button Handler: Fetch blob and download ──────────────────────────────
btnSave.addEventListener('click', async () => {
  if (!currentDownloadUrl || btnSave.disabled) return;

  btnSave.disabled = true;
  btnSave.classList.add('downloading');
  progressBar.hidden = false;
  progressText.hidden = false;
  progressFill.style.width = '0%';
  progressText.textContent = 'Starting download...';

  try {
    const resp = await fetch(`/download?url=${encodeURIComponent(currentDownloadUrl)}`);
    if (!resp.ok) throw new Error(`Download failed (${resp.status})`);

    const contentLength = resp.headers.get('content-length');
    const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
    let receivedBytes = 0;

    const reader = resp.body.getReader();
    const chunks = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      receivedBytes += value.length;

      if (totalBytes > 0) {
        const pct = Math.round((receivedBytes / totalBytes) * 100);
        progressFill.style.width = `${pct}%`;
        const mbDone = (receivedBytes / 1048576).toFixed(1);
        const mbTotal = (totalBytes / 1048576).toFixed(1);
        progressText.textContent = `${mbDone} MB / ${mbTotal} MB  (${pct}%)`;
      } else {
        const mbDone = (receivedBytes / 1048576).toFixed(1);
        progressText.textContent = `${mbDone} MB downloaded...`;
        progressFill.style.width = '60%';
      }
    }

    progressFill.style.width = '100%';
    progressText.textContent = 'Preparing file...';

    const blob = new Blob(chunks, { type: 'video/mp4' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = btnSave.dataset.filename || 'video.mp4';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);

    progressText.textContent = 'Download complete!';
    showStatus('Video downloaded successfully!', 'success');

  } catch (err) {
    console.error(err);
    progressText.textContent = `Download failed: ${err.message}`;
    showStatus(`Download error: ${err.message}`, 'error');
  } finally {
    btnSave.disabled = false;
    btnSave.classList.remove('downloading');
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// ─── TAB SWITCHING ─────────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
const tabs   = document.querySelectorAll('.tab');
const panels = document.querySelectorAll('.tab-panel');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    panels.forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`panel-${tab.dataset.tab}`).classList.add('active');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ─── PH DOWNLOADER ─────────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
const phQuery       = document.getElementById('ph-query');
const btnPhSearch   = document.getElementById('btn-ph-search');
const phSearchText  = document.getElementById('ph-search-text');
const phStatusArea  = document.getElementById('ph-status-area');
const phStatusText  = document.getElementById('ph-status-text');
const phResults     = document.getElementById('ph-results');
const phDlSection   = document.getElementById('ph-dl-section');
const phDlThumb     = document.getElementById('ph-dl-thumb');
const phDlTitle     = document.getElementById('ph-dl-title');
const phQualityList = document.getElementById('ph-quality-list');
const btnPhBack     = document.getElementById('btn-ph-back');
const phDlStatusArea= document.getElementById('ph-dl-status-area');
const phDlStatusText= document.getElementById('ph-dl-status-text');
const phProgressBar = document.getElementById('ph-progress-bar');
const phProgressFill= document.getElementById('ph-progress-fill');
const phProgressText= document.getElementById('ph-progress-text');

// PH Direct URL elements
const phUrlInput    = document.getElementById('ph-url');
const btnPhPaste    = document.getElementById('btn-ph-paste');
const btnPhUrlDl    = document.getElementById('btn-ph-url-download');
const phUrlHint     = document.getElementById('ph-url-hint');

function phShowStatus(msg, type) {
  phStatusArea.hidden = false;
  phStatusArea.className = `status-area ${type}`;
  phStatusText.textContent = msg;
}
function phHideStatus() { phStatusArea.hidden = true; }

function phShowDlStatus(msg, type) {
  phDlStatusArea.hidden = false;
  phDlStatusArea.className = `status-area ${type}`;
  phDlStatusText.textContent = msg;
}
function phHideDlStatus() { phDlStatusArea.hidden = true; }

// ─── PH Search ───────────────────────────────────────────────────────────────
btnPhSearch.addEventListener('click', async () => {
  const q = phQuery.value.trim();
  if (!q) { phShowStatus('Please enter a search keyword.', 'error'); return; }

  // Reset
  phResults.hidden = true;
  phResults.innerHTML = '';
  phDlSection.hidden = true;
  phHideStatus();
  btnPhSearch.disabled = true;
  btnPhSearch.classList.add('btn-loading');
  phShowStatus('Searching...', 'success');

  try {
    const apiUrl = new URL('/api/ph/search', window.location.origin);
    apiUrl.searchParams.set('q', q);

    const res = await fetch(apiUrl.toString(), {
      headers: { 'Accept': 'application/json' },
    });
    if (!res.ok) throw new Error(`Search failed (${res.status})`);
    const data = await res.json();
    console.log('PH Search:', data);

    // Parse results - try common response structures
    let videos = [];
    if (Array.isArray(data)) {
      videos = data;
    } else if (data.data && Array.isArray(data.data)) {
      videos = data.data;
    } else if (data.results && Array.isArray(data.results)) {
      videos = data.results;
    } else if (data.videos && Array.isArray(data.videos)) {
      videos = data.videos;
    }

    if (videos.length === 0) {
      phShowStatus('No results found. Try different keywords.', 'error');
      return;
    }

    phShowStatus(`Found ${videos.length} result(s)`, 'success');
    renderPhResults(videos);

  } catch (err) {
    console.error(err);
    phShowStatus(`Error: ${err.message}`, 'error');
  } finally {
    btnPhSearch.disabled = false;
    btnPhSearch.classList.remove('btn-loading');
  }
});

// Enter key triggers search
phQuery.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !btnPhSearch.disabled) btnPhSearch.click();
});

function renderPhResults(videos) {
  phResults.innerHTML = '';
  videos.forEach(v => {
    const title    = v.title || v.name || 'Untitled';
    const thumb    = v.thumb || v.thumbnail || v.image || '';
    const duration = v.duration || v.time || '';
    const url      = v.url || v.link || v.video_url || '';

    const card = document.createElement('div');
    card.className = 'ph-result';
    card.innerHTML = `
      <div class="ph-result-thumb" style="background-image:url('${thumb}')"></div>
      <div class="ph-result-info">
        <div class="ph-result-title">${escapeHtml(title)}</div>
        ${duration ? `<div class="ph-result-duration">${escapeHtml(duration)}</div>` : ''}
      </div>
    `;
    card.addEventListener('click', () => phSelectVideo({ title, thumb, url }));
    phResults.appendChild(card);
  });
  phResults.hidden = false;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ─── PH Direct URL: Validate, paste, and fetch ───────────────────────────────
function validatePhUrl() {
  const val = phUrlInput.value.trim();
  if (!val) { phUrlHint.textContent = ''; phUrlHint.className = 'input-hint'; return false; }
  if (val.includes('pornhub.com') && (val.includes('view_video') || val.includes('viewkey'))) {
    phUrlHint.textContent = 'Valid PH video URL';
    phUrlHint.className = 'input-hint ok';
    return true;
  } else {
    phUrlHint.textContent = 'Not a valid PH video URL';
    phUrlHint.className = 'input-hint error';
    return false;
  }
}
phUrlInput.addEventListener('input', validatePhUrl);

btnPhPaste.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    phUrlInput.value = text;
    phUrlInput.dispatchEvent(new Event('input'));
    phUrlInput.focus();
  } catch {
    phUrlInput.focus();
    phUrlInput.select();
  }
});

phUrlInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !btnPhUrlDl.disabled) btnPhUrlDl.click();
});

// "Get Video" button: fetch PH page directly and show qualities
btnPhUrlDl.addEventListener('click', async () => {
  const rawUrl = phUrlInput.value.trim();
  if (!rawUrl) {
    phShowStatus('Please enter a PH video URL.', 'error');
    phUrlInput.focus();
    return;
  }
  if (!rawUrl.includes('pornhub.com')) {
    phShowStatus('Please enter a valid PH video URL.', 'error');
    return;
  }

  // Hide results, show download section
  phResults.hidden = true;
  phDlSection.hidden = false;
  phHideDlStatus();
  phProgressBar.hidden = true;
  phProgressText.hidden = true;
  phProgressFill.style.width = '0%';

  phDlTitle.textContent = 'Loading video info...';
  phDlThumb.style.backgroundImage = '';
  phQualityList.innerHTML = '<p style="color:var(--text-dim);font-size:0.85rem;">Fetching video info...</p>';

  btnPhUrlDl.disabled = true;
  btnPhUrlDl.classList.add('btn-loading');

  try {
    const proxyUrl = `/download?url=${encodeURIComponent(rawUrl)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error(`Failed to fetch video page (${res.status})`);
    const html = await res.text();

    // Extract title from page
    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    if (titleMatch) {
      let pageTitle = titleMatch[1].replace(/\s*-\s*Pornhub\.com$/i, '').trim();
      if (pageTitle) phDlTitle.textContent = pageTitle;
    }

    // Extract thumbnail
    const thumbMatch = html.match(/"thumbnailUrl"\s*:\s*"([^"]+)"/);
    if (thumbMatch) {
      phDlThumb.style.backgroundImage = `url('${thumbMatch[1]}')`;
    }

    // Parse flashvars
    const flashvarsMatch = html.match(/flashvars_\d+\s*=\s*(\{[\s\S]+?\});/);
    if (!flashvarsMatch) throw new Error('Could not find video data on page');

    const fv = JSON.parse(flashvarsMatch[1]);
    if (!fv.mediaDefinitions || !Array.isArray(fv.mediaDefinitions)) {
      throw new Error('No media definitions found');
    }

    const links = fv.mediaDefinitions
      .filter(md => md.videoUrl && md.quality)
      .map(md => ({ quality: `${md.quality}p`, url: md.videoUrl, isHls: md.videoUrl.includes('.m3u8') }));

    if (links.length === 0) throw new Error('No playable qualities found');
    links.sort((a, b) => parseInt(b.quality) - parseInt(a.quality));

    renderPhQualities(links);
    phShowDlStatus(`${links.length} quality option(s) found. Click to open stream.`, 'success');

  } catch (err) {
    console.error(err);
    phQualityList.innerHTML = '';
    phShowDlStatus(`Error: ${err.message}`, 'error');
  } finally {
    btnPhUrlDl.disabled = false;
    btnPhUrlDl.classList.remove('btn-loading');
  }
});

// ─── PH Select Video → Fetch page & extract video URLs ───────────────────────
async function phSelectVideo(video) {
  phResults.hidden = true;
  phDlSection.hidden = false;
  phHideDlStatus();
  phProgressBar.hidden = true;
  phProgressText.hidden = true;
  phProgressFill.style.width = '0%';

  phDlTitle.textContent = video.title;
  if (video.thumb) phDlThumb.style.backgroundImage = `url('${video.thumb}')`;

  phQualityList.innerHTML = '<p style="color:var(--text-dim);font-size:0.85rem;">Fetching video info...</p>';

  try {
    // Fetch the PH video page directly through our proxy
    const proxyUrl = `/download?url=${encodeURIComponent(video.url)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error(`Failed to fetch video page (${res.status})`);
    const html = await res.text();

    // Parse flashvars JSON from the page
    const flashvarsMatch = html.match(/flashvars_\d+\s*=\s*(\{[\s\S]+?\});/);
    if (!flashvarsMatch) throw new Error('Could not find video data on page');

    const fv = JSON.parse(flashvarsMatch[1]);
    if (!fv.mediaDefinitions || !Array.isArray(fv.mediaDefinitions)) {
      throw new Error('No media definitions found');
    }

    const links = fv.mediaDefinitions
      .filter(md => md.videoUrl && md.quality)
      .map(md => ({ quality: `${md.quality}p`, url: md.videoUrl, isHls: md.videoUrl.includes('.m3u8') }));

    if (links.length === 0) throw new Error('No playable qualities found');

    // Sort by quality descending
    links.sort((a, b) => parseInt(b.quality) - parseInt(a.quality));
    console.log('PH qualities:', links);

    renderPhQualities(links);

  } catch (err) {
    console.error(err);
    phQualityList.innerHTML = '';
    phShowDlStatus(`Error: ${err.message}`, 'error');
  }
}

function renderPhQualities(links) {
  phQualityList.innerHTML = '';
  links.forEach(link => {
    const quality = link.quality || link.res || link.label || 'Default';
    const dlUrl   = link.url || link.link || link.src || link.downloadUrl || '';
    const size    = link.size || link.fileSize || '';
    const isHls   = link.isHls || (dlUrl && dlUrl.includes('.m3u8'));
    if (!dlUrl) return;

    const btn = document.createElement('button');
    btn.className = 'btn-quality';
    btn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        ${isHls
          ? '<polygon points="5 3 19 12 5 21 5 3"></polygon>'
          : '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>'
        }
      </svg>
      ${escapeHtml(String(quality))}
      <span class="q-label">${isHls ? 'HLS Stream' : (size || 'MP4')}</span>
    `;
    btn.addEventListener('click', () => {
      if (isHls) {
        // HLS: open in new tab for browser video player
        window.open(dlUrl, '_blank');
      } else {
        // Direct MP4: blob download
        phDownloadFile(dlUrl, btn);
      }
    });
    phQualityList.appendChild(btn);
  });
}

// ─── PH Download File (blob fetch via proxy) ──────────────────────────────────
async function phDownloadFile(dlUrl, btn) {
  // Disable all quality buttons
  phQualityList.querySelectorAll('.btn-quality').forEach(b => b.disabled = true);
  btn.classList.add('downloading-quality');

  phProgressBar.hidden = false;
  phProgressText.hidden = false;
  phProgressFill.style.width = '0%';
  phProgressText.textContent = 'Starting download...';
  phShowDlStatus('Downloading...', 'success');

  try {
    const proxyUrl = `/download?url=${encodeURIComponent(dlUrl)}`;
    const resp = await fetch(proxyUrl);
    if (!resp.ok) throw new Error(`Download failed (${resp.status})`);

    const contentLength = resp.headers.get('content-length');
    const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
    let receivedBytes = 0;

    const reader = resp.body.getReader();
    const chunks = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      receivedBytes += value.length;

      if (totalBytes > 0) {
        const pct = Math.round((receivedBytes / totalBytes) * 100);
        phProgressFill.style.width = `${pct}%`;
        phProgressText.textContent = `${(receivedBytes / 1048576).toFixed(1)} MB / ${(totalBytes / 1048576).toFixed(1)} MB  (${pct}%)`;
      } else {
        phProgressText.textContent = `${(receivedBytes / 1048576).toFixed(1)} MB downloaded...`;
        phProgressFill.style.width = '60%';
      }
    }

    phProgressFill.style.width = '100%';
    phProgressText.textContent = 'Preparing file...';

    const blob = new Blob(chunks, { type: 'video/mp4' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    const safeName = phDlTitle.textContent.replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 60) || 'video';
    a.download = `${safeName}.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);

    phProgressText.textContent = 'Download complete!';
    phShowDlStatus('Video downloaded successfully!', 'success');

  } catch (err) {
    console.error(err);
    phProgressText.textContent = `Download failed: ${err.message}`;
    phShowDlStatus(`Download error: ${err.message}`, 'error');
  } finally {
    phQualityList.querySelectorAll('.btn-quality').forEach(b => b.disabled = false);
    btn.classList.remove('downloading-quality');
  }
}

// ─── Back to results ──────────────────────────────────────────────────────────
btnPhBack.addEventListener('click', () => {
  phDlSection.hidden = true;
  phResults.hidden = false;
  phHideDlStatus();
  phProgressBar.hidden = true;
  phProgressText.hidden = true;
});

// ─── Initial focus ──────────────────────────────────────────────────────────
urlInput.focus();

// ═══════════════════════════════════════════════════════════════════════════════
// ═══ TIKTOK TAB ═══════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════════
const ttUrlInput     = document.getElementById('tt-url');
const btnTtPaste     = document.getElementById('btn-tt-paste');
const ttUrlHint      = document.getElementById('tt-url-hint');
const btnTtFetch     = document.getElementById('btn-tt-fetch');
const ttFetchText    = document.getElementById('tt-fetch-text');
const ttStatusArea   = document.getElementById('tt-status-area');
const ttStatusText   = document.getElementById('tt-status-text');
const ttResult       = document.getElementById('tt-result');
const ttThumb        = document.getElementById('tt-thumb');
const ttTitle        = document.getElementById('tt-title');
const ttMeta         = document.getElementById('tt-meta');
const ttDlNoWm       = document.getElementById('tt-dl-no-wm');
const ttDlHd         = document.getElementById('tt-dl-hd');
const ttDlWm         = document.getElementById('tt-dl-wm');
const ttDlAudio      = document.getElementById('tt-dl-audio');
const ttSizeNoWm     = document.getElementById('tt-size-no-wm');
const ttSizeHd       = document.getElementById('tt-size-hd');
const ttSizeWm       = document.getElementById('tt-size-wm');
const ttSizeAudio    = document.getElementById('tt-size-audio');
const ttProgressBar  = document.getElementById('tt-progress-bar');
const ttProgressFill = document.getElementById('tt-progress-fill');
const ttProgressText = document.getElementById('tt-progress-text');

let ttVideoData = null; // stores fetched video data

function ttShowStatus(msg, type) {
  ttStatusArea.hidden = false;
  ttStatusText.textContent = msg;
  ttStatusText.className = `status-text ${type}`;
}
function ttHideStatus() { ttStatusArea.hidden = true; }

function ttFormatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function ttFormatDuration(sec) {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ─── URL Validation ──────────────────────────────────────────────────────────
function validateTtUrl() {
  const val = ttUrlInput.value.trim();
  if (!val) { ttUrlHint.textContent = ''; ttUrlHint.className = 'input-hint'; return false; }
  if (val.includes('tiktok.com') || val.includes('vm.tiktok.com') || val.includes('vt.tiktok.com')) {
    ttUrlHint.textContent = 'Valid TikTok URL';
    ttUrlHint.className = 'input-hint ok';
    return true;
  } else {
    ttUrlHint.textContent = 'Not a valid TikTok URL';
    ttUrlHint.className = 'input-hint error';
    return false;
  }
}
ttUrlInput.addEventListener('input', validateTtUrl);

// ─── Paste ───────────────────────────────────────────────────────────────────
btnTtPaste.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    ttUrlInput.value = text;
    ttUrlInput.dispatchEvent(new Event('input'));
    ttUrlInput.focus();
  } catch {
    ttUrlInput.focus();
    ttUrlInput.select();
  }
});

// ─── Enter key ──────────────────────────────────────────────────────────────
ttUrlInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !btnTtFetch.disabled) btnTtFetch.click();
});

// ─── Fetch Video Info ────────────────────────────────────────────────────────
btnTtFetch.addEventListener('click', async () => {
  const rawUrl = ttUrlInput.value.trim();
  if (!rawUrl) {
    ttShowStatus('Please enter a TikTok video URL.', 'error');
    ttUrlInput.focus();
    return;
  }

  ttResult.hidden = true;
  ttHideStatus();
  ttProgressBar.hidden = true;
  ttProgressText.hidden = true;
  btnTtFetch.disabled = true;
  btnTtFetch.classList.add('btn-loading');

  ttShowStatus('Fetching video info...', 'info');

  try {
    const apiUrl = `/api/tiktok/download?url=${encodeURIComponent(rawUrl)}`;
    const res = await fetch(apiUrl);
    if (!res.ok) throw new Error(`API error (${res.status})`);
    const json = await res.json();

    if (json.data && json.data.code === -1) {
      throw new Error(json.data.msg || 'Could not process this URL');
    }
    if (!json.data || !json.data.data) {
      throw new Error('Invalid API response');
    }

    const d = json.data.data;
    ttVideoData = d;

    // Populate card
    ttTitle.textContent = d.title || 'TikTok Video';
    if (d.cover) {
      ttThumb.style.backgroundImage = `url('${d.cover}')`;
    } else {
      ttThumb.style.backgroundImage = '';
    }

    // Meta info
    let metaHtml = '';
    if (d.duration) metaHtml += `<span>⏱ ${ttFormatDuration(d.duration)}</span>`;
    if (d.play_count) metaHtml += `<span>👁 ${(d.play_count / 1000).toFixed(1)}K views</span>`;
    if (d.digg_count) metaHtml += `<span>❤️ ${(d.digg_count / 1000).toFixed(1)}K likes</span>`;
    ttMeta.innerHTML = metaHtml;

    // Download sizes
    ttSizeNoWm.textContent = d.size ? ttFormatSize(d.size) : '';
    ttSizeHd.textContent = d.hd_size ? ttFormatSize(d.hd_size) : '';
    ttSizeWm.textContent = d.wm_size ? ttFormatSize(d.wm_size) : '';
    ttSizeAudio.textContent = '';

    // Show/hide buttons based on available URLs
    ttDlNoWm.style.display = d.play ? '' : 'none';
    ttDlHd.style.display = d.hdplay ? '' : 'none';
    ttDlWm.style.display = d.wmplay ? '' : 'none';
    ttDlAudio.style.display = d.music ? '' : 'none';

    ttResult.hidden = false;
    ttHideStatus();
    ttShowStatus('Video info loaded! Choose a download option.', 'success');

  } catch (err) {
    console.error(err);
    ttShowStatus(`Error: ${err.message}`, 'error');
  } finally {
    btnTtFetch.disabled = false;
    btnTtFetch.classList.remove('btn-loading');
  }
});

// ─── Download Handler ─────────────────────────────────────────────────────────
async function ttDownload(videoUrl, filename, mimeType) {
  ttProgressBar.hidden = false;
  ttProgressText.hidden = false;
  ttProgressFill.style.width = '0%';
  ttProgressText.textContent = 'Starting download...';

  const btns = [ttDlNoWm, ttDlHd, ttDlWm, ttDlAudio];
  btns.forEach(b => b.disabled = true);

  try {
    const proxyUrl = `/download?url=${encodeURIComponent(videoUrl)}`;
    const resp = await fetch(proxyUrl);
    if (!resp.ok) throw new Error(`Download failed (${resp.status})`);

    const contentLength = resp.headers.get('content-length');
    const total = contentLength ? parseInt(contentLength) : 0;
    const reader = resp.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      const pct = total ? Math.round((received / total) * 100) : 0;
      ttProgressFill.style.width = `${pct}%`;
      ttProgressText.textContent = total
        ? `Downloading... ${ttFormatSize(received)} / ${ttFormatSize(total)} (${pct}%)`
        : `Downloading... ${ttFormatSize(received)}`;
    }

    ttProgressFill.style.width = '100%';
    ttProgressText.textContent = 'Preparing file...';

    const blob = new Blob(chunks, { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);

    ttProgressText.textContent = 'Download complete!';
    ttShowStatus('Video downloaded successfully!', 'success');

  } catch (err) {
    console.error(err);
    ttProgressText.textContent = 'Download failed.';
    ttShowStatus(`Error: ${err.message}`, 'error');
  } finally {
    btns.forEach(b => b.disabled = false);
  }
}

// ─── Download Button Handlers ─────────────────────────────────────────────────
function ttGetFilename(suffix) {
  const title = (ttVideoData && ttVideoData.title ? ttVideoData.title : 'tiktok').replace(/[^a-zA-Z0-9 ]/g, '').substring(0, 50).trim();
  return `${title}_${suffix}`;
}

ttDlNoWm.addEventListener('click', () => {
  if (!ttVideoData || !ttVideoData.play) return;
  ttDownload(ttVideoData.play, ttGetFilename('no_watermark.mp4'), 'video/mp4');
});

ttDlHd.addEventListener('click', () => {
  if (!ttVideoData || !ttVideoData.hdplay) return;
  ttDownload(ttVideoData.hdplay, ttGetFilename('HD.mp4'), 'video/mp4');
});

ttDlWm.addEventListener('click', () => {
  if (!ttVideoData || !ttVideoData.wmplay) return;
  ttDownload(ttVideoData.wmplay, ttGetFilename('watermark.mp4'), 'video/mp4');
});

ttDlAudio.addEventListener('click', () => {
  if (!ttVideoData || !ttVideoData.music) return;
  ttDownload(ttVideoData.music, ttGetFilename('audio.mp3'), 'audio/mpeg');
});
