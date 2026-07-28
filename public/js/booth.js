// 4C Photobooth — Kiosk Controller Script

document.addEventListener('DOMContentLoaded', () => {
  const video = document.getElementById('booth-video');
  const btnCapture = document.getElementById('btn-capture');
  const statusPill = document.getElementById('status-pill');
  const statusText = document.getElementById('status-text');
  const countdownOverlay = document.getElementById('countdown-overlay');
  const countdownNumber = document.getElementById('countdown-number');
  const shutterFlash = document.getElementById('shutter-flash');
  const previewCanvas = document.getElementById('tag-preview-canvas');
  const previewCtx = previewCanvas.getContext('2d');

  // Offscreen canvas for full 57mm high-res rendering (570x1140)
  const masterCanvas = document.createElement('canvas');
  masterCanvas.width = 570;
  masterCanvas.height = 1140;
  const masterCtx = masterCanvas.getContext('2d');

  // Load graphic assets: Logo, 4C Doodle Logo, and QR Code
  const logoImg = new Image();
  logoImg.src = '/assets/logo.png';
  let isLogoLoaded = false;
  logoImg.onload = () => { isLogoLoaded = true; };

  const logoDoodleImg = new Image();
  logoDoodleImg.src = '/assets/4c-doodle-logo.png';
  let isLogoDoodleLoaded = false;
  logoDoodleImg.onload = () => { isLogoDoodleLoaded = true; };

  const qrImg = new Image();
  qrImg.src = '/assets/qr-code.png';
  let isQrLoaded = false;
  qrImg.onload = () => { isQrLoaded = true; };

  // Status helper
  function setStatus(status, message) {
    statusPill.setAttribute('data-status', status);
    statusText.textContent = message;
  }

  // Initialize Sony ZV-E10 / UVC Webcam
  async function initCamera() {
    setStatus('processing', 'Accessing ZV-E10 Camera...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'user',
        },
        audio: false,
      });

      video.srcObject = stream;
      video.onloadedmetadata = () => {
        video.play();
        setStatus('connected', 'Sony ZV-E10 Connected');
        btnCapture.disabled = false;
        startLivePreviewLoop();
      };
    } catch (err) {
      console.error('Camera initialization failed:', err);
      setStatus('error', 'Camera Error / Disconnected');
      btnCapture.disabled = true;

      // Auto-retry camera connection every 3 seconds
      setTimeout(initCamera, 3000);
    }
  }

  // Continuous live preview loop to show video frame in sidebar canvas
  function startLivePreviewLoop() {
    function loop() {
      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        renderPreview();
      }
      requestAnimationFrame(loop);
    }
    loop();
  }

  // Helper to draw a rounded rectangle
  function strokeRoundRect(ctx, x, y, width, height, radius, strokeStyle, lineWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
    ctx.restore();
  }

  // Doodle Helpers
  function drawSparkleDoodle(ctx, cx, cy, size, color = '#000000') {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - size);
    ctx.quadraticCurveTo(cx, cy, cx + size, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy + size);
    ctx.quadraticCurveTo(cx, cy, cx - size, cy);
    ctx.quadraticCurveTo(cx, cy, cx, cy - size);
    ctx.fill();
    ctx.restore();
  }

  function drawWashiTape(ctx, x, y, width, height, angleDeg) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.fillStyle = 'rgba(245, 230, 200, 0.85)';
    ctx.fillRect(-width / 2, -height / 2, width, height);

    ctx.strokeStyle = 'rgba(210, 190, 150, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-width / 2, -height / 2, width, height);

    ctx.fillStyle = '#FFFFFF';
    for (let i = -height / 2; i < height / 2; i += 4) {
      ctx.fillRect(-width / 2 - 2, i, 2, 2);
      ctx.fillRect(width / 2, i + 2, 2, 2);
    }
    ctx.restore();
  }

  function drawCameraDoodle(ctx, x, y) {
    ctx.save();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Body
    ctx.beginPath();
    ctx.roundRect(x, y, 42, 30, 6);
    ctx.stroke();

    // Shutter button & flash bump
    ctx.beginPath();
    ctx.rect(x + 8, y - 5, 8, 5);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + 32, y - 3, 3, 0, Math.PI * 2);
    ctx.stroke();

    // Lens
    ctx.beginPath();
    ctx.arc(x + 21, y + 15, 9, 0, Math.PI * 2);
    ctx.stroke();

    // Inner lens dot
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(x + 23, y + 13, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFilmStripDoodle(ctx, x, y) {
    ctx.save();
    ctx.strokeStyle = '#111111';
    ctx.fillStyle = '#111111';
    ctx.lineWidth = 2.5;

    ctx.strokeRect(x, y, 45, 30);
    ctx.strokeRect(x + 10, y + 5, 25, 20);

    for (let sx = x + 3; sx < x + 42; sx += 12) {
      ctx.fillRect(sx, y + 2, 4, 3);
      ctx.fillRect(sx, y + 25, 4, 3);
    }

    ctx.restore();
  }

  function drawViewfinderBrackets(ctx, px, py, pw, ph) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';

    const bLen = 24;
    const pad = 20;

    // Top-left bracket
    ctx.beginPath();
    ctx.moveTo(px + pad, py + pad + bLen);
    ctx.lineTo(px + pad, py + pad);
    ctx.lineTo(px + pad + bLen, py + pad);
    ctx.stroke();

    // Bottom-left bracket
    ctx.beginPath();
    ctx.moveTo(px + pad, py + ph - pad - bLen);
    ctx.lineTo(px + pad, py + ph - pad);
    ctx.lineTo(px + pad + bLen, py + ph - pad);
    ctx.stroke();

    // Bottom-right bracket
    ctx.beginPath();
    ctx.moveTo(px + pw - pad - bLen, py + ph - pad);
    ctx.lineTo(px + pw - pad, py + ph - pad);
    ctx.lineTo(px + pw - pad, py + ph - pad - bLen);
    ctx.stroke();

    // Center crosshair dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Render template + center-cropped photo onto master canvas
  function renderPreview() {
    // 1. Draw Master Tag Container (White thermal paper background with border)
    masterCtx.fillStyle = '#FFFFFF';
    masterCtx.fillRect(0, 0, 570, 1140);

    // Tag outer border
    strokeRoundRect(masterCtx, 3, 3, 564, 1134, 12, '#000000', 6);

    // 2. Draw Polaroid Photo Card Container
    const cardX = 35;
    const cardY = 40;
    const cardW = 500;
    const cardH = 600;

    // Polaroid card background & outline
    masterCtx.fillStyle = '#FFFFFF';
    masterCtx.beginPath();
    masterCtx.roundRect(cardX, cardY, cardW, cardH, 10);
    masterCtx.fill();
    strokeRoundRect(masterCtx, cardX, cardY, cardW, cardH, 10, '#000000', 6);

    // 3. Center-crop Video Frame to 1:1 Square Slot (460x460) inside Polaroid
    const photoX = 55;
    const photoY = 60;
    const photoW = 460;
    const photoH = 460;

    // Photo slot background placeholder
    masterCtx.fillStyle = '#F4F4F5';
    masterCtx.beginPath();
    masterCtx.roundRect(photoX, photoY, photoW, photoH, 6);
    masterCtx.fill();

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const minDim = Math.min(vw, vh);

      const sx = (vw - minDim) / 2;
      const sy = (vh - minDim) / 2;

      // Clip context to rounded rect photo slot
      masterCtx.save();
      masterCtx.beginPath();
      masterCtx.roundRect(photoX, photoY, photoW, photoH, 6);
      masterCtx.clip();

      // Original contrast only: no canvas contrast/brightness filters applied
      masterCtx.filter = 'none';

      // Mirror horizontally to match natural webcam feel
      masterCtx.translate(photoX + photoW, photoY);
      masterCtx.scale(-1, 1);

      // Draw cropped video frame inside photo slot
      masterCtx.drawImage(video, sx, sy, minDim, minDim, 0, 0, photoW, photoH);
      masterCtx.restore();

      // Viewfinder camera doodle brackets inside photo
      drawViewfinderBrackets(masterCtx, photoX, photoY, photoW, photoH);

      // Re-apply photo inner border
      strokeRoundRect(masterCtx, photoX, photoY, photoW, photoH, 6, '#000000', 4);
    } else {
      // Placeholder photo border when camera loading
      strokeRoundRect(masterCtx, photoX, photoY, photoW, photoH, 6, '#000000', 4);
    }

    // 5. Polaroid Chin Doodles & Text
    // Washi Tape on Top Left Corner of Polaroid
    drawWashiTape(masterCtx, cardX + 35, cardY + 5, 80, 24, -16);

    // Photography Doodles on Polaroid Chin
    drawCameraDoodle(masterCtx, cardX + 35, cardY + 540);
    
    // Draw 4C Doodle Logo on right of chin instead of filmstrip (Enlarged)
    if (isLogoDoodleLoaded) {
      const maxH = 75;
      const maxW = 110;
      const aspect = (logoDoodleImg.naturalWidth || logoDoodleImg.width) / (logoDoodleImg.naturalHeight || logoDoodleImg.height || 1);
      let dW = maxH * aspect;
      let dH = maxH;
      if (dW > maxW) {
        dW = maxW;
        dH = maxW / aspect;
      }
      const dX = cardX + cardW - 20 - dW;
      const dY = cardY + 515 + (75 - dH) / 2;
      masterCtx.drawImage(logoDoodleImg, dX, dY, dW, dH);
    } else {
      drawFilmStripDoodle(masterCtx, cardX + cardW - 80, cardY + 540);
    }

    // Handwritten-style Polaroid Chin Text (2 lines, centered, 28px)
    masterCtx.font = '700 28px Inter, sans-serif';
    masterCtx.fillStyle = '#111111';
    masterCtx.textAlign = 'center';
    masterCtx.fillText('♡ With love,', cardX + cardW / 2, cardY + 518);
    masterCtx.fillText('Film & Media', cardX + cardW / 2, cardY + 554);

    // Sparkle Doodles on Polaroid Frame
    drawSparkleDoodle(masterCtx, cardX + cardW - 30, cardY + 25, 14, '#000000');
    drawSparkleDoodle(masterCtx, cardX + 90, cardY + 535, 10, '#000000');
    drawSparkleDoodle(masterCtx, cardX + cardW - 100, cardY + 535, 10, '#000000');

    // 6. Draw Sub-text "Scan to apply" Below Polaroid
    masterCtx.font = '700 32px Inter, sans-serif';
    masterCtx.fillStyle = '#111111';
    masterCtx.textAlign = 'center';
    masterCtx.fillText('Scan to apply', 285, 685);

    // Big Sparkles Beside "Scan to apply"
    drawSparkleDoodle(masterCtx, 95, 680, 20, '#000000');
    drawSparkleDoodle(masterCtx, 475, 680, 20, '#000000');

    // 7. Draw Bottom QR Code Box & Image (270x270 size)
    const qrBoxSize = 270;
    const qrBoxX = (570 - qrBoxSize) / 2; // 150
    const qrBoxY = 715;
    strokeRoundRect(masterCtx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 12, '#000000', 5);

    // Extra LARGE Sparkle Clusters around QR Code
    // Top-Left Sparkle Cluster
    drawSparkleDoodle(masterCtx, 90, 735, 26, '#000000');
    drawSparkleDoodle(masterCtx, 118, 712, 13, '#000000');

    // Top-Right Sparkle Cluster
    drawSparkleDoodle(masterCtx, 480, 725, 28, '#000000');
    drawSparkleDoodle(masterCtx, 455, 702, 14, '#000000');

    // Bottom-Left Sparkle Cluster
    drawSparkleDoodle(masterCtx, 90, 955, 26, '#000000');
    drawSparkleDoodle(masterCtx, 68, 980, 13, '#000000');

    // Bottom-Right Sparkle Cluster
    drawSparkleDoodle(masterCtx, 475, 955, 28, '#000000');
    drawSparkleDoodle(masterCtx, 498, 982, 14, '#000000');

    if (isQrLoaded) {
      const qrPadding = 6;
      masterCtx.drawImage(
        qrImg,
        qrBoxX + qrPadding,
        qrBoxY + qrPadding,
        qrBoxSize - (qrPadding * 2),
        qrBoxSize - (qrPadding * 2)
      );
    }

    // 8. Draw Footer Text "4C NMIMS" Below QR Code
    masterCtx.font = '800 36px Inter, sans-serif';
    masterCtx.fillStyle = '#000000';
    masterCtx.textAlign = 'center';
    masterCtx.fillText('4C NMIMS', 285, 1040);

    // 9. Mirror master canvas to visible sidebar preview canvas
    previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    previewCtx.drawImage(masterCanvas, 0, 0, previewCanvas.width, previewCanvas.height);
  }

  // Capture Trigger Functionality
  async function triggerCapture() {
    btnCapture.disabled = true;
    setStatus('processing', 'Capturing...');

    // 1. Countdown Sequence (3.. 2.. 1..)
    countdownOverlay.classList.add('active');
    for (let count = 3; count > 0; count--) {
      countdownNumber.textContent = count;
      await new Promise((res) => setTimeout(res, 850));
    }
    countdownOverlay.classList.remove('active');

    // 2. Shutter Flash Effect
    shutterFlash.classList.add('flash');
    setTimeout(() => shutterFlash.classList.remove('flash'), 200);

    // 3. Render Final Canvas
    renderPreview();

    // 4. Grab Raw Video Frame (Uncropped)
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = video.videoWidth || 1280;
    rawCanvas.height = video.videoHeight || 720;
    const rawCtx = rawCanvas.getContext('2d');
    rawCtx.drawImage(video, 0, 0, rawCanvas.width, rawCanvas.height);

    const rawData = rawCanvas.toDataURL('image/png');
    const finalData = masterCanvas.toDataURL('image/png');

    // 5. Send Payload to Local Server
    try {
      setStatus('processing', 'Saving Photo Tag...');
      const response = await fetch('/api/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawData, finalData }),
      });

      const result = await response.json();

      if (result.success) {
        setStatus('ready', 'Photo Ready on Gallery!');
        console.log('Capture successfully saved:', result.capture);
      } else {
        throw new Error(result.error || 'Server rejected save');
      }
    } catch (err) {
      console.error('Capture upload error:', err);
      setStatus('error', 'Save Failed!');
    } finally {
      // Debounce button re-enable (2 seconds pause)
      setTimeout(() => {
        btnCapture.disabled = false;
        setStatus('connected', 'Sony ZV-E10 Connected');
      }, 2000);
    }
  }

  // Event Listeners
  btnCapture.addEventListener('click', triggerCapture);

  // Keyboard shortcut (Spacebar trigger)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !btnCapture.disabled) {
      e.preventDefault();
      triggerCapture();
    }
  });

  // Fullscreen Kiosk Handler
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const fsIconExpand = document.getElementById('fs-icon-expand');
  const fsIconCompress = document.getElementById('fs-icon-compress');
  const fsText = document.getElementById('fs-text');

  function updateFullscreenUI() {
    const isFS = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFS) {
      if (fsIconExpand) fsIconExpand.style.display = 'none';
      if (fsIconCompress) fsIconCompress.style.display = 'inline-block';
      if (fsText) fsText.textContent = 'Exit Fullscreen';
    } else {
      if (fsIconExpand) fsIconExpand.style.display = 'inline-block';
      if (fsIconCompress) fsIconCompress.style.display = 'none';
      if (fsText) fsText.textContent = 'Fullscreen';
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const docEl = document.documentElement;
      if (docEl.requestFullscreen) {
        docEl.requestFullscreen().catch((err) => console.log('Fullscreen error:', err));
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch((err) => console.log('Exit fullscreen error:', err));
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  }

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', updateFullscreenUI);
    document.addEventListener('webkitfullscreenchange', updateFullscreenUI);
  }

  // Start Camera
  initCamera();
});
