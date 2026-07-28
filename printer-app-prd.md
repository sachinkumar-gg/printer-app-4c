# 4C Photobooth — Product Requirements Document

**Event:** 4C Film & Media Showcase
**Status:** Draft for review — no implementation started
**Last updated:** 2026-07-28

---

## 1. Overview

An interactive photo-booth installation for the 4C showcase. A guest steps in front of a Sony ZV-E10 camera connected to a MacBook via USB, a live preview is shown, they press Capture, the photo is composited onto a static branded template, and the result becomes available on a local web page. A second person on a phone (same local network) opens that page, downloads the image, and prints it via the thermal printer's own mobile app.

The printer app handles all thermal-specific image processing (grayscale/dithering) at print time — this system only needs to produce a good, normal-quality composited image on the template, not a pre-dithered thermal-ready file.

---

## 2. Goals

1. Reliable, unattended operation across a multi-hour live event.
2. Fast capture-to-availability time (a few seconds).
3. Simple enough to recover from on the spot without debugging.
4. Fully offline — no internet dependency.
5. Minimal moving parts, minimal dependencies.

## 2.1 Non-goals

- No direct printer integration (explicitly out of scope — printing happens via the printer's own app on the phone).
- No thermal-specific image processing (dithering/thresholding) on our side — the printer app does this.
- No user accounts, no cloud storage, no analytics.
- No fine-grained gallery management (search/filter/delete) — a simple reverse-chronological scroll is sufficient.

---

## 3. Hardware

| Component | Detail |
|---|---|
| Camera | Sony ZV-E10, connected via USB (UVC/UAC streaming mode) |
| Computer | MacBook Air M2 — runs the entire application |
| Printer | 57/58mm thermal printer, **not** directly connected to the Mac |
| Print path | Second person's phone, on the same local network, running the printer's own app |

---

## 4. Camera integration decision

**Decision: capture a still frame from the live UVC webcam stream. Do not use tethered full-resolution still capture.**

Rationale:
- The final printed image is small and, since the printer app handles thermal conversion, we no longer even need to target thermal-specific pixel dimensions ourselves — but even so, a UVC frame (720p–1080p) is already far more resolution than a 57mm print needs.
- Tethered still capture requires a proprietary Sony SDK, a separate and less reliable connection/control lifecycle, and adds a second failure mode for zero visible benefit at this print size.
- UVC is a standard OS-level device class — once streaming, the ZV-E10 behaves like any generic webcam to macOS/the browser. This is the single biggest reliability win available.

### Known ZV-E10 / macOS constraints

- Camera must be set to **USB Streaming mode** in-menu *before* the USB cable is connected — cannot be toggled while already connected.
- The camera offers **Stability** vs **Quality** streaming modes. **Use Stability** for the event — a steady lower framerate is more valuable than a marginal resolution/framerate bump.
- Output resolution is capped at 720p when negotiated over USB 2.0, even if set higher — this is a non-issue at our target output size.
- **Sony explicitly warns against sleeping/waking/restarting the connected computer, or power-cycling the camera, while USB streaming is active.** This makes disabling Mac sleep a hard requirement, not an optimization.
- No drivers or Sony software required — the camera enumerates natively via UVC/UAC.

---

## 5. User experience

### Booth screen (MacBook)
- Live camera preview (fullscreen/kiosk browser)
- Large "Capture" button
- Status indicator: Camera Connected / Processing / Photo Ready / Error

### Flow
```
Sony ZV-E10 (USB/UVC)
    → Live preview in browser
    → User presses Capture
    → Frame grabbed from live stream
    → Composited onto static 4C template
    → Saved to disk
    → Available via local web server
    → Phone opens gallery page
    → Downloads image
    → Prints via thermal printer's own app
```

### Phone-side page
- "Latest Capture" shown large, with a Download/Save button
- Auto-refreshes (polling) when a newer capture exists
- Scrollable list of previous captures below, each downloadable — so a missed capture doesn't require a retake

---

## 6. System architecture

Single MacBook, single local server process, no external services, no internet dependency.

```
┌─────────────────────────────────────────────┐
│                  MacBook Air M2               │
│                                                │
│  ┌──────────────┐      ┌────────────────────┐ │
│  │ Booth App     │      │ Local Web Server    │ │
│  │ (browser UI)  │─────▶│ (booth + gallery +  │ │
│  │               │writes│  static file serve) │ │
│  └──────────────┘ files └────────────────────┘ │
│         │                        ▲              │
│    reads UVC frames        polls/reads          │
│         │                        │              │
│  ┌──────────────┐         ┌─────────────┐       │
│  │ ZV-E10 (UVC)  │         │  /captures/  │      │
│  └──────────────┘         └─────────────┘       │
└─────────────────────────────────────────────┘
                     │ Wi-Fi hotspot (LAN only)
                     ▼
              ┌───────────────┐
              │  Friend's      │
              │  Phone (web)   │
              └───────────────┘
```

- One web app serves both the booth kiosk view and the phone gallery view (different routes, same server).
- `getUserMedia`/`<canvas>` in the browser handles camera preview and frame capture — no custom native camera code.
- The filesystem is the only source of truth. No database. "Latest capture" is computed as "most recently modified file," never a fixed filename — this eliminates browser caching issues and makes the server fully restartable with no state loss.

---

## 7. Image processing pipeline

Since the printer app performs thermal-specific processing (dithering/grayscale conversion) at print time, our pipeline stays deliberately light:

1. **Capture** a frame from the live UVC stream.
2. **Crop** to the template's photo-slot aspect ratio.
3. **Resize** to a reasonable resolution for that slot (e.g. 600–800px on the long side) — enough detail for the printer app to work with.
4. **Light auto-correction only**, if needed (basic exposure/contrast normalization for inconsistent venue lighting). Skip entirely if lighting is stable and captures already look good.
5. **Composite** onto the static 4C template (logo, QR code, and text are pre-made static assets, untouched by this pipeline).
6. **Save** as a normal color PNG/JPEG.

No CLAHE, no manual dithering, no thresholding — these were considered and explicitly dropped once we confirmed the printer app handles thermal conversion itself.

**Open item to confirm before Phase 4:** does the printer app crop/scale the received image to its own canvas, or print it edge-to-edge as supplied? This determines whether the template's output dimensions need to precisely match the printer app's expected input.

---

## 8. Template & assets

- 4C logo: static asset, provided.
- QR code: static asset, predefined, does not need to be dynamically generated.
- Template layout: logo top, photo slot center, "Scan to Apply" + QR bottom.
- Only the photo slot changes per capture; template is a single compositing target.

---

## 9. File & folder structure

```
/4c-photobooth/
  /assets/
    template.png       (logo, QR, text baked in; defines photo cutout region)
  /captures/
    raw/               (unprocessed frame — kept for reprocessing if needed)
      2026-07-28_193044_001.png
    final/             (composited output — what the phone gallery serves)
      2026-07-28_193044_001.png
  /server.*
  /booth-ui/
```

- Filenames: `YYYY-MM-DD_HHMMSS_<counter>.png` — sortable, unique, human-readable.
- Every capture gets a new filename — nothing is ever overwritten.
- Raw frames are retained cheaply, allowing reprocessing without re-shooting guests if an issue is found mid-event.

---

## 10. Networking

- MacBook runs its own Wi-Fi hotspot (preferred over venue Wi-Fi, which may have client isolation or captive portals that break phone-to-Mac traffic).
- Self-hosted hotspot gives a stable, self-controlled IP — avoids the "IP changed on DHCP renewal" failure mode.
- URL (e.g. `http://192.168.x.x:8000/gallery`) printed on a card at the booth, optionally with its own access QR code (distinct from the static printed QR on the template).

---

## 11. Reliability, error handling & recovery

Core design principle: **the filesystem is the only state that matters, and every part of the system is safe to restart at any time.**

| Risk | Mitigation |
|---|---|
| Camera disconnects | Visible status tile; documented reconnect procedure (replug cable) |
| USB webcam disappears | Same — reload booth page, documented as a normal recovery step |
| Browser permissions | Camera permission granted once during setup; verified to persist across reload before doors open |
| Mac sleeping | Sleep fully disabled for event duration — required per Sony's own USB guidance |
| Local IP changing | Solved by using the Mac's own hotspot instead of external Wi-Fi |
| Phone loses connection | Reconnect to hotspot, reload page — all state lives on the Mac |
| Rapid/double capture presses | Capture button debounced (~1–2s) after each press |
| Image processing failure | Falls back to saving the raw frame rather than losing the capture entirely |
| Files overwritten | Structurally impossible — unique filename per capture |
| Storage accumulating | Non-issue at this image size/scale for a single-day event |
| QR unreadable | Structurally impossible — QR is a static, untouched asset |
| Browser caching "latest" | Structurally impossible — no fixed filename; gallery re-queries file listing |
| App restart mid-event | No in-memory state; restart recovers in seconds with zero data loss |

---

## 12. Dependencies

- Browser `getUserMedia` + `<canvas>` — camera access and frame capture, no native camera code needed.
- A minimal server (e.g. Python `http.server`/Flask or Node's built-in `http`/Express) — file serving and one capture endpoint only.
- A basic image library (e.g. Pillow or `sharp`) — crop/resize/light correction/composite only.

Deliberately excluded: databases, message queues, heavy frameworks, QR-generation libraries (QR is static), dithering libraries (no longer needed).

---

## 13. Testing plan

1. **Camera reliability** — multi-hour streaming test, repeated unplug/replug, confirm no sleep, confirm recovery.
2. **Template/compositing check** — confirm printer app's cropping/scaling behavior against our template output.
3. **Network test** — multiple phones on the hotspot simultaneously.
4. **Rapid-capture test** — debounce and unique-filename behavior under button mashing.
5. **Restart test** — kill and restart the server mid-simulation, confirm zero data loss.
6. **End-to-end dry run** — full flow with several people in a row, ideally at the actual venue.

---

## 14. Pre-event checklist

- [ ] Mac sleep/display-sleep disabled, verified day-of
- [ ] Camera set to USB Streaming → Stability mode before cable connection
- [ ] Camera permission granted in browser, confirmed to persist across reload
- [ ] Hotspot active, IP confirmed, printed on access card/QR
- [ ] Booth browser running fullscreen/kiosk
- [ ] Template compositing confirmed against actual printer app cropping behavior
- [ ] Spare charged camera battery and spare USB cable on hand
- [ ] Restart procedure documented and rehearsed

---

## 15. Implementation phases

| Phase | Goal | Success criteria |
|---|---|---|
| 1. Camera PoC | Confirm stable UVC streaming to browser on this MacBook | Stable preview; predictable reconnect behavior; sleep confirmed disabled |
| 2. Capture system | Frame-grab on button press, correct file naming | Every press produces exactly one uniquely-named file |
| 3. Image processing | Build the light crop/resize/correction pipeline | Output looks good pre-print; printer app handles the rest |
| 4. Template generation | Composite photo into static template | Confirmed against printer app's actual cropping/scaling behavior |
| 5. Local server | Booth + gallery + capture endpoint | Fully restartable with no state loss |
| 6. Phone interface | Gallery page, auto-refresh, download | Correct on multiple phones/devices simultaneously |
| 7. Integration | Full flow on real hardware | Works unattended over an extended session |
| 8. Event hardening | Stress test under realistic conditions | Survives hours of use with only documented recovery steps needed |

---

## 16. Open questions

1. Does the printer app crop/scale the image to its own canvas, or print as-supplied? (Confirm before Phase 4.)
2. Confirm actual printable width/behavior of the specific thermal printer model, if it affects template aspect ratio.
