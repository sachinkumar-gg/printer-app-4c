const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '25mb' }));

// Paths
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const CAPTURES_DIR = path.join(ROOT_DIR, 'captures');
const RAW_DIR = path.join(CAPTURES_DIR, 'raw');
const FINAL_DIR = path.join(CAPTURES_DIR, 'final');

// Ensure directories exist
[PUBLIC_DIR, ASSETS_DIR, CAPTURES_DIR, RAW_DIR, FINAL_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Static file serving
app.use('/public', express.static(PUBLIC_DIR));
app.use('/assets', express.static(ASSETS_DIR));
app.use('/captures', express.static(CAPTURES_DIR));
app.use(express.static(PUBLIC_DIR));

// Route Shortcuts
app.get('/', (req, res) => {
  res.redirect('/gallery');
});

app.get('/booth', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'booth.html'));
});

app.get('/gallery', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'gallery.html'));
});

// API: List all captures (newest first)
app.get('/api/captures', (req, res) => {
  try {
    if (!fs.existsSync(FINAL_DIR)) {
      return res.json([]);
    }

    const files = fs.readdirSync(FINAL_DIR);
    const captures = files
      .filter((file) => file.match(/\.(png|jpg|jpeg)$/i))
      .map((filename) => {
        const filePath = path.join(FINAL_DIR, filename);
        const stats = fs.statSync(filePath);
        return {
          id: path.parse(filename).name,
          filename,
          url: `/captures/final/${filename}`,
          rawUrl: fs.existsSync(path.join(RAW_DIR, filename))
            ? `/captures/raw/${filename}`
            : null,
          createdAt: stats.mtime.toISOString(),
          mtimeMs: stats.mtimeMs,
        };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    res.json(captures);
  } catch (err) {
    console.error('Error fetching captures:', err);
    res.status(500).json({ error: 'Failed to read captures directory' });
  }
});

// API: Save capture (raw + final)
app.post('/api/capture', (req, res) => {
  try {
    const { rawData, finalData } = req.body;

    if (!finalData) {
      return res.status(400).json({ error: 'finalData image payload is required' });
    }

    // Generate unique timestamp filename: YYYY-MM-DD_HHMMSS_xxx
    const now = new Date();
    const pad = (n, len = 2) => String(n).padStart(len, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timeStr = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const msStr = pad(now.getMilliseconds(), 3);
    const filename = `${dateStr}_${timeStr}_${msStr}.png`;

    // Save final composited image
    const finalBuffer = Buffer.from(
      finalData.replace(/^data:image\/\w+;base64,/, ''),
      'base64'
    );
    const finalPath = path.join(FINAL_DIR, filename);
    fs.writeFileSync(finalPath, finalBuffer);

    // Save raw image if present, else copy final
    if (rawData) {
      const rawBuffer = Buffer.from(
        rawData.replace(/^data:image\/\w+;base64,/, ''),
        'base64'
      );
      fs.writeFileSync(path.join(RAW_DIR, filename), rawBuffer);
    } else {
      fs.writeFileSync(path.join(RAW_DIR, filename), finalBuffer);
    }

    const capture = {
      id: path.parse(filename).name,
      filename,
      url: `/captures/final/${filename}`,
      rawUrl: `/captures/raw/${filename}`,
      createdAt: now.toISOString(),
    };

    console.log(`[Capture Saved] ${filename}`);
    res.status(201).json({ success: true, capture });
  } catch (err) {
    console.error('Error saving capture:', err);
    res.status(500).json({ error: 'Failed to save capture payload' });
  }
});

// Helper to get local network IPv4 addresses
function getNetworkIPs() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      // Filter for IPv4 and non-internal loopback addresses
      if ((net.family === 'IPv4' || net.family === 4) && !net.internal) {
        addresses.push({ interface: name, address: net.address });
      }
    }
  }
  return addresses;
}

// Start Server
const server = app.listen(PORT, '0.0.0.0', () => {
  const networkIPs = getNetworkIPs();
  console.log(`=================================================`);
  console.log(` 🚀 4C Photobooth Server Running!`);
  console.log(`-------------------------------------------------`);
  console.log(` 💻 Localhost (MacBook Screen):`);
  console.log(`    Booth Kiosk:   http://localhost:${PORT}/booth`);
  console.log(`    Gallery:       http://localhost:${PORT}/gallery`);
  console.log(`-------------------------------------------------`);
  if (networkIPs.length > 0) {
    console.log(` 📱 Phone Gallery Network URLs (Hotspot / LAN):`);
    networkIPs.forEach((net) => {
      console.log(`    👉 http://${net.address}:${PORT}  (${net.interface})`);
    });
  } else {
    console.log(` 📱 Network IP: Connect to Wi-Fi / Hotspot for LAN IP`);
  }
  console.log(`=================================================`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n[Error] Port ${PORT} is already in use by another process.`);
    console.error(`To fix this:`);
    console.error(`  1. Kill the process on port ${PORT}: npx kill-port ${PORT}`);
    console.error(`  2. Or run on a different port: PORT=8001 npm start\n`);
    process.exit(1);
  } else {
    console.error('Server error:', err);
  }
});

