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

  // Load master SVG template graphic
  const templateImg = new Image();
  templateImg.src = '/assets/template.svg';
  let isTemplateLoaded = false;

  templateImg.onload = () => {
    isTemplateLoaded = true;
    renderPreview();
  };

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
      if (video.readyState === video.HAVE_ENOUGH_DATA && isTemplateLoaded) {
        renderPreview();
      }
      requestAnimationFrame(loop);
    }
    loop();
  }

  // Render template + center-cropped photo onto canvas
  function renderPreview() {
    if (!isTemplateLoaded) return;

    // 1. Draw Template SVG Base onto Master Canvas
    masterCtx.clearRect(0, 0, masterCanvas.width, masterCanvas.height);
    masterCtx.drawImage(templateImg, 0, 0, 570, 1140);

    // 2. Center-crop Video Frame to 1:1 Square Slot (480x480)
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const minDim = Math.min(vw, vh);

      const sx = (vw - minDim) / 2;
      const sy = (vh - minDim) / 2;

      // Save context & apply clipping mask matching rounded rect slot (x=45, y=150, w=480, h=480, r=12)
      masterCtx.save();
      masterCtx.beginPath();
      masterCtx.roundRect(45, 150, 480, 480, 12);
      masterCtx.clip();

      // Mirror horizontally to match webcam feel
      masterCtx.translate(45 + 480, 150);
      masterCtx.scale(-1, 1);

      // Draw cropped video frame inside photo slot
      masterCtx.drawImage(video, sx, sy, minDim, minDim, 0, 0, 480, 480);
      masterCtx.restore();
    }

    // 3. Mirror master canvas to visible sidebar preview canvas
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
