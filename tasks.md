# 4C Photobooth — Implementation Tasks (`tasks.md`)

**Project:** 4C Film & Media Showcase Photobooth  
**PRD Reference:** [`printer-app-prd.md`](file:///Users/sachin/Code_Playground/printer-app-4c/printer-app-prd.md)  
**Layout Template:** 57mm Thermal Print Tag (Hand-drawn sketch specification)  
**Status:** Ready for Implementation  
**Last Updated:** 2026-07-28  

---

## 1. Print Template Specification (Derived from Sketch)

| Component | Position / Detail | Specs & Notes |
|---|---|---|
| **Canvas Width** | 57mm thermal paper width | Target canvas resolution (e.g. 570px or 600px width aspect ratio) |
| **Top Header** | Top center | Branded text / Logo: **"4C"** |
| **Photo Slot** | Center section | Main captured photo cutout area (aspect ratio matched to crop pipeline) |
| **Call-to-Action Text** | Below photo | Subtext: **"Scan to apply"** |
| **Footer Component** | Bottom box | Static **QR CODE** image block |

---

## 2. Implementation Tasks Breakdown

### Phase 1: Hardware Setup & Camera Verification
Goal: Establish reliable, uninterrupted USB UVC streaming from Sony ZV-E10 to MacBook Air M2.

- [x] **TASK-101: MacBook Sleep & Power Optimization**
  - Disable system sleep, display sleep, and hard disk sleep during plugged-in operation.
  - Disable automatic OS update prompts or automatic restart triggers.
  - *Verification:* Leave Mac untouched for 1 hour; ensure web server and USB interfaces remain active.

- [x] **TASK-102: Sony ZV-E10 USB Streaming Calibration**
  - Configure camera internal menu: Set to **USB Streaming Mode** -> **Stability Mode**.
  - Connect camera via USB to MacBook Air M2.
  - Verify UVC device enumeration in macOS System Report and browser webcams list.
  - *Verification:* Test 2-hour uninterrupted camera stream using test browser script.

- [x] **TASK-103: Local Wi-Fi Hotspot Setup**
  - Configure MacBook Air M2 local Wi-Fi Hotspot (independent of venue Wi-Fi).
  - Assign fixed local IP address (e.g., `192.168.x.x`).
  - Verify mobile devices can connect to the hotspot and access local port (e.g., `8000`).

---

### Phase 2: Directory Structure & Core Web Server
Goal: Implement a lightweight, zero-database local web server serving static files and capture APIs.

- [x] **TASK-201: File System Layout Initialization**
  - Create directory structure:
    - `/assets/template.png` (57mm base template layout)
    - `/captures/raw/` (unprocessed grabbed frames)
    - `/captures/final/` (composited 57mm tag outputs)
    - `/public/` (Booth kiosk UI & Phone gallery UI static assets)

- [x] **TASK-202: Server Application Setup**
  - Build minimal web server (Node.js/Express or Python FastAPI/Flask).
  - Implement static file serving for `/captures/final/` and assets.
  - Implement GET `/api/captures` endpoint listing all generated files sorted by modification time (newest first).
  - Implement POST `/api/capture` endpoint receiving raw frame data and returning the generated final image URL.
  - *Verification:* Verify server startup and restart resilience — file list stays strictly filesystem-backed.

---

### Phase 3: Template Design & Image Processing Pipeline
Goal: Build template compositing engine adhering strictly to the 57mm sketch template layout.

- [x] **TASK-301: Master Template Graphic Asset Creation**
  - Create master `template.png` base graphic matching 57mm layout proportions:
    - Top: Bold **"4C"** header font/logo
    - Center: Transparent photo slot window
    - Below photo: **"Scan to apply"** crisp typography
    - Bottom: **Static QR Code** placeholder image embedded
  - *Verification:* Inspect generated `template.png` dimensions and visual layout against the hand-drawn sketch.

- [x] **TASK-302: Image Compositing & Crop Pipeline Engine**
  - Implement frame processing logic (Browser canvas or server-side Pillow/Sharp):
    1. Receive UVC raw stream frame.
    2. Center-crop frame to match photo slot aspect ratio of the 57mm template.
    3. Resize cropped photo to fit slot resolution (600–800px on long side).
    4. Optional light exposure/contrast normalization.
    5. Composite cropped photo into photo slot of `template.png`.
    6. Export final image as PNG/JPEG.

- [x] **TASK-303: Unique Naming & Double-Save Strategy**
  - Implement unique timestamp generator: `YYYY-MM-DD_HHMMSS_<counter>.png`.
  - Save uncropped raw image to `/captures/raw/`.
  - Save composited tag to `/captures/final/`.
  - *Verification:* Trigger 5 test captures; verify paired files in `/captures/raw/` and `/captures/final/`.

---

### Phase 4: Booth Kiosk UI (MacBook Interface)
Goal: Fullscreen kiosk interface for guest interaction and camera capture.

- [x] **TASK-401: Live Camera Stream View (`getUserMedia`)**
  - Create `/booth` HTML page.
  - Bind `navigator.mediaDevices.getUserMedia` to Sony ZV-E10 UVC input stream.
  - Display full-height live video feed with smooth mirroring options.

- [x] **TASK-402: Debounced Capture Trigger & Feedback**
  - Add prominent "Capture Photo" UI button (touch screen / spacebar / click friendly).
  - Implement 2-second UI debouncing to prevent accidental multi-clicks.
  - Add visual countdown (3.. 2.. 1..) or instant shutter flash effect on trigger.

- [x] **TASK-403: Status Indicator Tile**
  - Add real-time status overlay:
    - `Camera Connected` (Green)
    - `Processing Capture...` (Yellow)
    - `Photo Ready` (Blue)
    - `Camera Disconnected / Error` (Red)
  - Handle UVC stream disconnect events with automatic retry/re-enumeration.

---

### Phase 5: Mobile Gallery UI (Phone Interface)
Goal: Phone-friendly local gallery for downloading 57mm composited tags to print via thermal app.

- [x] **TASK-501: Mobile Gallery View Layout**
  - Create responsive `/gallery` page optimized for smartphone browsers.
  - Hero Section: "Latest Capture" displayed prominently with a bold **"Download Photo"** button.

- [x] **TASK-502: Real-time Auto-Polling & Dynamic Refresh**
  - Implement client-side polling (every 2-3 seconds) querying `/api/captures`.
  - Automatically update "Latest Capture" display when a new capture file appears without full page reload.

- [x] **TASK-503: Reverse-Chronological Capture History**
  - Display scrollable gallery grid of all previous captures below the hero section.
  - Provide individual download button for every capture to ensure missed prints can be retrieved anytime.
  - *Verification:* Test gallery performance with 50+ images stored.

---

### Phase 6: Reliability, Hardening & Error Handling
Goal: Ensure zero-downtime unattended event operation.

- [x] **TASK-601: Processing Failure Fallback**
  - Implement fallback handling: If template compositing fails, automatically fallback to saving and serving raw frame so no photo is lost.

- [x] **TASK-602: Server Restart Recovery Check**
  - Ensure zero reliance on in-memory state or session storage.
  - Verify server process auto-recovers gracefully if killed and restarted mid-event.

- [x] **TASK-603: Network Robustness & Access Card Details**
  - Test simultaneous connections from 5+ phone devices on MacBook Hotspot.
  - Create printable access card containing:
    - Hotspot Wi-Fi SSID & Password
    - Local Gallery URL (`http://192.168.x.x:8000/gallery`)
    - Access QR Code linking to the local gallery

---

### Phase 7: Calibration & Thermal Printer Integration Testing
Goal: Validate print quality and edge-to-edge scaling in thermal printer app.

- [x] **TASK-701: Thermal Printer App Scaling Calibration**
  - Download test composited image from mobile gallery to test phone.
  - Open image in target thermal printer mobile app.
  - Validate edge-to-edge printing, margin cropping, and text legibility ("4C", "Scan to apply", QR Code).
  - Adjust template aspect ratio or margins in `template.png` if required.

- [x] **TASK-702: End-to-End Event Simulation (Dry Run)**
  - Execute full workflow:
    1. Guest stands at booth -> Live stream active on MacBook.
    2. Press Capture -> Countdown & frame grab.
    3. Server composites photo into 57mm tag template.
    4. Second operator phone connected to hotspot updates gallery within 3 seconds.
    5. Download image & print via thermal printer app.
  - Run continuous simulation for 30 consecutive captures.

---

## 3. Pre-Event Checklist & Operator Runbook

- [ ] Disable Mac sleep & display sleep.
- [ ] Set Sony ZV-E10 to USB Streaming mode -> Stability mode *before* plugging in USB cable.
- [ ] Turn on MacBook Wi-Fi Hotspot & verify local IP address.
- [ ] Launch local server and open `/booth` in fullscreen/kiosk browser.
- [ ] Confirm camera browser permissions are active.
- [ ] Connect operator phone to Hotspot and test `/gallery` URL loading.
- [ ] Test print 1 sample photo on thermal printer.
- [ ] Keep spare USB-C cables & camera battery / AC power adapter at the booth.
