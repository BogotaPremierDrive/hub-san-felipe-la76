import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = 'c:/Users/PC/Documents/Origen y alquimia/propuesta_san_felipe';
const IMG_DIR = path.join(ROOT, 'img');
const VID_DIR = path.join(ROOT, 'video');
const AUDIO = path.join(VID_DIR, 'ambient_san_felipe.wav');
const OUT_MP4 = path.join(VID_DIR, 'recorrido_pov_3d_san_felipe.mp4');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const args = process.argv.slice(2);
const FPS = Number((args.find((a) => a.startsWith('--fps=')) || '--fps=30').split('=')[1]);
const DURATION = Number((args.find((a) => a.startsWith('--duration=')) || '--duration=36').split('=')[1]);
const CAP_W = Number((args.find((a) => a.startsWith('--w=')) || '--w=1920').split('=')[1]);
const CAP_H = Number((args.find((a) => a.startsWith('--h=')) || '--h=1080').split('=')[1]);
const TOTAL_FRAMES = Math.round(FPS * DURATION);

const KEYFRAMES = new Map([
  [Math.round(TOTAL_FRAMES * (0.0 / 36.0)),  'pov3d_01_fachada_portico.jpg'],
  [Math.round(TOTAL_FRAMES * (8.5 / 36.0)),  'pov3d_02_cafe_semicirculo.jpg'],
  [Math.round(TOTAL_FRAMES * (15.5 / 36.0)), 'pov3d_03_bdp_carro1_foto.jpg'],
  [Math.round(TOTAL_FRAMES * (20.5 / 36.0)), 'pov3d_04_eminencia_barberia_vapor.jpg'],
  [Math.round(TOTAL_FRAMES * (23.5 / 36.0)), 'pov3d_05_vitrina_streetwear_y_carro2.jpg'],
  [Math.round(TOTAL_FRAMES * (34.5 / 36.0)), 'pov3d_06_vista_general_fondo.jpg'],
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

fs.mkdirSync(IMG_DIR, { recursive: true });
fs.mkdirSync(VID_DIR, { recursive: true });

const vFilter = (CAP_W === 1920 && CAP_H === 1080 && FPS === 30)
  ? `[0:v]null[v]`
  : `[0:v]scale=1920:1080:flags=lanczos,fps=30[v]`;

const ffmpegArgs = [
  '-y',
  '-f', 'image2pipe',
  '-vcodec', 'mjpeg',
  '-framerate', String(FPS),
  '-i', '-',
  '-i', AUDIO,
  '-t', String(DURATION),
  '-filter_complex', `${vFilter};[1:a]afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, DURATION - 2.0).toFixed(2)}:d=2.0,volume=0.85[a]`,
  '-map', '[v]',
  '-map', '[a]',
  '-c:v', 'libx264',
  '-pix_fmt', 'yuv420p',
  '-preset', 'medium',
  '-crf', '18',
  '-c:a', 'aac',
  '-b:a', '192k',
  '-movflags', '+faststart',
  OUT_MP4,
];

console.log(`Starting FFmpeg (${DURATION}s @ ${FPS}fps = ${TOTAL_FRAMES} frames)...`);
const ff = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
let ffErr = '';
ff.stderr.on('data', (d) => { ffErr += d.toString(); });
const ffExit = new Promise((resolve, reject) => {
  ff.on('error', reject);
  ff.on('close', (code) => {
    if (code === 0) resolve();
    else reject(new Error(`FFmpeg exited ${code}:\n${ffErr.slice(-1500)}`));
  });
});

let chromeProc = null;
const t0 = Date.now();
let received = 0;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

let finishResolve, finishReject;
const finishPromise = new Promise((res, rej) => { finishResolve = res; finishReject = rej; });

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && url.pathname === '/frame') {
      const f = Number(url.searchParams.get('f'));
      const buf = await readBody(req);
      if (KEYFRAMES.has(f)) {
        const kfPath = path.join(IMG_DIR, KEYFRAMES.get(f));
        fs.writeFileSync(kfPath, buf);
        console.log(`Saved keyframe: ${KEYFRAMES.get(f)} (frame ${f})`);
      }
      if (!ff.stdin.write(buf)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      received++;
      if (received % 60 === 0 || received === TOTAL_FRAMES) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        const rate = (received / Math.max(0.1, (Date.now() - t0) / 1000)).toFixed(1);
        console.log(`Progress: ${received}/${TOTAL_FRAMES} frames (${elapsed}s, ${rate} fps)`);
      }
      res.writeHead(200);
      res.end('ok');
      return;
    }
    if (req.method === 'POST' && url.pathname === '/done') {
      res.writeHead(200);
      res.end('done');
      finishResolve();
      return;
    }
    if (req.method === 'POST' && url.pathname === '/error') {
      const msg = url.searchParams.get('msg') || 'Unknown browser error';
      res.writeHead(500);
      res.end('err');
      finishReject(new Error('Browser error: ' + msg));
      return;
    }

    // Static file serving
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/modelo_3d_pov.html';
    const filePath = path.join(ROOT, rel.replace(/^\/+/, ''));
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
    finishReject(e);
  }
});

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const targetUrl = `http://127.0.0.1:${port}/modelo_3d_pov.html?capture=1&fps=${FPS}&duration=${DURATION}&w=${CAP_W}&h=${CAP_H}`;
  console.log(`Serving at http://127.0.0.1:${port}/ -> launching headless Chrome...`);

  const tmpProfile = path.join(ROOT, '.chrome_capture_profile');
  fs.mkdirSync(tmpProfile, { recursive: true });

  chromeProc = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu-sandbox',
    '--ignore-gpu-blocklist',
    '--window-size=1920,1080',
    `--user-data-dir=${tmpProfile}`,
    '--enable-logging=stderr',
    '--v=0',
    targetUrl,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let chromeErr = '';
  chromeProc.stderr.on('data', (d) => {
    const s = d.toString();
    chromeErr += s;
    if (s.includes('CONSOLE') || s.includes('ERROR')) {
      process.stdout.write('[chrome] ' + s.slice(0, 400));
    }
  });

  try {
    await finishPromise;
    console.log(`All ${received} frames captured! Closing FFmpeg...`);
    ff.stdin.end();
    await ffExit;
    const sizeMB = (fs.statSync(OUT_MP4).size / 1e6).toFixed(2);
    console.log(`SUCCESS! Wrote ${OUT_MP4} (${sizeMB} MB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (err) {
    console.error('FAILED:', err.message);
    console.error('Chrome tail:', chromeErr.slice(-1200));
    process.exitCode = 1;
    try { ff.stdin.end(); } catch {}
    try { ff.kill('SIGKILL'); } catch {}
  } finally {
    try { chromeProc.kill('SIGKILL'); } catch {}
    server.close();
    setTimeout(() => {
      try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
      process.exit(process.exitCode || 0);
    }, 300);
  }
});
