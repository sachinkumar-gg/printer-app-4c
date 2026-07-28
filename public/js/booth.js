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

  // Load graphic assets: Logo and QR Code
  const logoImg = new Image();
  logoImg.src = '/assets/logo.png';
  let isLogoLoaded = false;
  logoImg.onload = () => { isLogoLoaded = true; };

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

  // Render template + center-cropped photo onto master canvas
  function renderPreview() {
    // 1. Draw Master Tag Container (White thermal paper background with border)
    masterCtx.fillStyle = '#FFFFFF';
    masterCtx.fillRect(0, 0, 570, 1140);

    // Tag outer border
    strokeRoundRect(masterCtx, 3, 3, 564, 1134, 12, '#000000', 6);

    // 2. Draw Top 4C NMIMS MPSTME Logo (Extra large header size)
    if (isLogoLoaded) {
      const maxH = 165;
      const maxW = 500;
      const aspect = (logoImg.naturalWidth || logoImg.width) / (logoImg.naturalHeight || logoImg.height || 1);
      let logoW = maxH * aspect;
      let logoH = maxH;

      if (logoW > maxW) {
        logoW = maxW;
        logoH = maxW / aspect;
      }

      const logoX = (570 - logoW) / 2;
      const logoY = 5 + (165 - logoH) / 2;

      masterCtx.drawImage(logoImg, logoX, logoY, logoW, logoH);
    } else {
      masterCtx.font = '900 80px Inter, sans-serif';
      masterCtx.fillStyle = '#000000';
      masterCtx.textAlign = 'center';
      masterCtx.fillText('4C', 285, 110);
    }

    // 3. Draw Photo Frame Background (F4F4F5 gray placeholder)
    masterCtx.fillStyle = '#F4F4F5';
    masterCtx.beginPath();
    masterCtx.roundRect(45, 180, 480, 480, 12);
    masterCtx.fill();
    strokeRoundRect(masterCtx, 45, 180, 480, 480, 12, '#000000', 6);

    // 4. Center-crop Video Frame to 1:1 Square Slot (480x480) with boosted contrast
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const minDim = Math.min(vw, vh);

      const sx = (vw - minDim) / 2;
      const sy = (vh - minDim) / 2;

      // Clip context to rounded rect photo slot (x=45, y=180, w=480, h=480, r=12)
      masterCtx.save();
      masterCtx.beginPath();
      masterCtx.roundRect(45, 180, 480, 480, 12);
      masterCtx.clip();

      // Apply light contrast & clarity boost filter for optimal thermal printing
      masterCtx.filter = 'contrast(1.20) brightness(1.05) saturate(1.08)';

      // Mirror horizontally to match natural webcam feel
      masterCtx.translate(45 + 480, 180);
      masterCtx.scale(-1, 1);

      // Draw cropped video frame inside photo slot
      masterCtx.drawImage(video, sx, sy, minDim, minDim, 0, 0, 480, 480);
      masterCtx.restore();

      // Re-apply frame border over video
      strokeRoundRect(masterCtx, 45, 180, 480, 480, 12, '#000000', 6);
    }

    // 5. Draw Sub-text "Scan to apply" Below Photo
    masterCtx.font = '700 32px Inter, sans-serif';
    masterCtx.fillStyle = '#111111';
    masterCtx.textAlign = 'center';
    masterCtx.fillText('Scan to apply', 285, 705);

    // 6. Draw Bottom QR Code Box & Image (270x270 size)
    const qrBoxSize = 270;
    const qrBoxX = (570 - qrBoxSize) / 2; // 150
    const qrBoxY = 730;
    strokeRoundRect(masterCtx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 12, '#000000', 5);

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

    // 7. Draw Footer Text "4C NMIMS" Below QR Code
    masterCtx.font = '800 36px Inter, sans-serif';
    masterCtx.fillStyle = '#000000';
    masterCtx.textAlign = 'center';
    masterCtx.fillText('4C NMIMS', 285, 1050);

    // 7. Mirror master canvas to visible sidebar preview canvas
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

  // Start Camera
  initCamera();
});
