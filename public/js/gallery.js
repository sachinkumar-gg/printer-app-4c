// 4C Photobooth — Mobile Gallery Controller

document.addEventListener('DOMContentLoaded', () => {
  const heroWrapper = document.getElementById('latest-wrapper');
  const btnLatestDownload = document.getElementById('btn-latest-download');
  const galleryGrid = document.getElementById('gallery-grid');
  const capturesCount = document.getElementById('captures-count');
  const statusText = document.getElementById('gallery-status-text');

  let currentCaptures = [];
  let lastHeroId = null;

  // Poll captures API every 2 seconds
  async function fetchCaptures() {
    try {
      const res = await fetch('/api/captures');
      if (!res.ok) throw new Error('API response failed');

      const captures = await res.json();
      currentCaptures = captures;

      updateUI(captures);
      statusText.textContent = 'Live Auto-Sync Active';
    } catch (err) {
      console.error('Gallery sync error:', err);
      statusText.textContent = 'Connection Re-trying...';
    }
  }

  // Render / Refresh Gallery UI
  function updateUI(captures) {
    capturesCount.textContent = `${captures.length} ${captures.length === 1 ? 'photo' : 'photos'}`;

    if (captures.length === 0) {
      heroWrapper.innerHTML = `
        <div class="empty-state">
          <p style="padding: 2rem 1rem;">No photos captured yet.<br>Step up to the 4C Photobooth to take one!</p>
        </div>`;
      btnLatestDownload.style.display = 'none';
      galleryGrid.innerHTML = '';
      return;
    }

    const latest = captures[0];

    // 1. Update Hero (Latest Capture) if new ID detected
    if (latest.id !== lastHeroId) {
      lastHeroId = latest.id;

      heroWrapper.innerHTML = `
        <img src="${latest.url}" alt="Latest 4C Photo Tag" id="latest-img" />
      `;

      btnLatestDownload.href = latest.url;
      btnLatestDownload.download = `4C_Photo_${latest.id}.png`;
      btnLatestDownload.style.display = 'inline-flex';
    }

    // 2. Render History Grid (Skip latest hero or include all)
    const historyItems = captures.slice(1);
    galleryGrid.innerHTML = historyItems
      .map((item) => {
        const timeFormatted = new Date(item.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        return `
          <div class="grid-item-card">
            <div class="grid-item-thumb">
              <img src="${item.url}" alt="Photo Tag ${item.id}" loading="lazy" />
            </div>
            <span class="grid-item-time">${timeFormatted}</span>
            <a href="${item.url}" download="4C_Photo_${item.id}.png" class="btn-sm-download">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span>Download</span>
            </a>
          </div>
        `;
      })
      .join('');
  }

  // Initial Fetch & Polling interval
  fetchCaptures();
  setInterval(fetchCaptures, 2000);
});
