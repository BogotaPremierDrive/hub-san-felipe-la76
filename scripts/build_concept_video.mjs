import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ART = 'C:\\Users\\PC\\.gemini\\antigravity\\brain\\ed5bab3d-8cad-4da6-bd0f-6688034aafde';
const BASE = 'c:\\Users\\PC\\Documents\\Origen y alquimia\\propuesta_san_felipe';
const IMG = path.join(BASE, 'img');
const VID = path.join(BASE, 'video');
const TMP = path.join(ART, 'scratch', 'vid_pov_clips');
fs.mkdirSync(TMP, { recursive: true });

function ff(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
}

const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const overlaySpecs = [
  { name: 'ov1.png', num: '01 / 07', title: 'VISITA REAL EN 1.ª PERSONA · CALLE 76 # 20C-08', sub: 'Registro real del espacio: techo plano bajo (~2.60 m), columnas cuadradas C1–C2 y piso terrazo' },
  { name: 'ov2.png', num: '02 / 07', title: 'MAPEO SUPERFICIAL & ESTRUCTURAL REAL', sub: 'Corrección aplicada: losa plana continua (sin cerchas altas), muros ciegos y eje real C1–C2' },
  { name: 'ov3.png', num: '03 / 07', title: 'MAQUETA 3D · NUEVA DISPOSICIÓN EN 125 m²', sub: '3 autos BDP en línea · Barra semicircular · Eminencia Barber Shop + vitrina · Oficina en cristal' },
  { name: 'ov4.png', num: '04 / 07', title: 'POV PASO 1 · ANDÉN CALLE 76 & FACHADA', sub: 'Pisos 2 y 3 reales intactos · Friso verde oliva, madera nogal y visual directa al techo plano' },
  { name: 'ov5.png', num: '05 / 07', title: 'POV PASO 2 · UMBRAL DEL PÓRTICO', sub: 'Losa plana 2.60 m, columnas C1–C2, 3 vehículos BDP uno tras otro y barra curva a la derecha' },
  { name: 'ov6.png', num: '06 / 07', title: 'POV PASO 3 · A MANO DERECHA: ORIGEN & ALQUIMIA', sub: 'Barra semicircular en mármol negro y planos seriados de madera · Métodos, vasos y termos' },
  { name: 'ov7.png', num: '07 / 07', title: 'POV PASOS 4–6 · EMINENCIA, VITRINA & OFICINA EN CRISTAL', sub: 'Vitrina de tenis/ropa urbana/joyería, limpieza de vapor, alistamiento #3 y oficina tras C2' },
];

for (const ov of overlaySpecs) {
  const htmlPath = path.join(TMP, `${ov.name}.html`);
  const pngPath = path.join(TMP, ov.name);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    * { margin:0; padding:0; box-sizing:border-box; }
    html,body { width:1920px; height:1080px; background:transparent; overflow:hidden; font-family:'Segoe UI',system-ui,sans-serif; }
    .grad { position:absolute; left:0; right:0; bottom:0; height:240px; background:linear-gradient(to top, rgba(16,22,15,0.9), rgba(16,22,15,0.0)); }
    .bar { position:absolute; left:64px; bottom:50px; display:flex; align-items:center; gap:22px; }
    .accent { width:5px; height:72px; background:#C8A24E; border-radius:3px; }
    .num { font-size:15px; font-weight:800; letter-spacing:3px; color:#C8A24E; margin-bottom:5px; }
    .title { font-size:30px; font-weight:800; letter-spacing:1px; color:#F4EFE6; text-shadow:0 2px 12px rgba(0,0,0,0.7); }
    .sub { font-size:17.5px; font-weight:500; color:#DCD5C7; margin-top:4px; text-shadow:0 2px 8px rgba(0,0,0,0.7); }
    .badge { position:absolute; right:64px; top:42px; background:rgba(20,26,19,0.82); border:1px solid rgba(200,162,78,0.6); color:#E8D5A0; padding:10px 20px; border-radius:99px; font-size:13.5px; font-weight:800; letter-spacing:1.8px; }
  </style></head><body>
    <div class="badge">RECORRIDO 1.ª PERSONA · SAN FELIPE</div>
    <div class="grad"></div>
    <div class="bar"><div class="accent"></div><div>
      <div class="num">${ov.num}</div>
      <div class="title">${ov.title}</div>
      <div class="sub">${ov.sub}</div>
    </div></div>
  </body></html>`;
  fs.writeFileSync(htmlPath, html, 'utf8');
  execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--default-background-color=00000000',
    '--window-size=1920,1080', '--hide-scrollbars', `--screenshot=${pngPath}`,
    `file:///${htmlPath.replace(/\\/g, '/')}`,
  ], { stdio: 'ignore' });
}
console.log('POV overlays generated.');

// Scene 1: Real visit walkthrough (seg 3.0 to 8.6)
const realVid = path.join(ART, 'scratch', '20261219_182019.mp4');
const c1 = path.join(TMP, 'clip1.mp4');
ff([
  '-ss', '3.0', '-t', '5.6', '-i', realVid, '-i', path.join(TMP, 'ov1.png'),
  '-filter_complex',
  '[0:v]split=2[bg][fg];' +
  '[bg]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=28:4,eq=brightness=-0.36:saturation=0.52,colorbalance=gs=0.06[bgout];' +
  '[fg]scale=-2:1020[fgout];' +
  '[bgout][fgout]overlay=(W-w)/2:(H-h)/2[comp];' +
  '[comp][1:v]overlay=0:0,fps=30,format=yuv420p[out]',
  '-map', '[out]', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-t', '5.6', c1,
]);
console.log('clip1 done.');

function makePovClip(imgFile, ovFile, outFile, mode, dur) {
  const frames = Math.round(dur * 30);
  let zp;
  if (mode === 'sheet') {
    zp = `zoompan=z='1.0+0.04*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1920x1080:fps=30`;
  } else if (mode === 'dolly') {
    // Forward first-person step-in
    zp = `zoompan=z='1.0+0.13*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih*0.52-(ih/zoom/2)':d=${frames}:s=1920x1080:fps=30`;
  } else if (mode === 'dollyRight') {
    // Gentle look right toward curved coffee bar
    zp = `zoompan=z='1.02+0.10*on/${frames}':x='(iw-iw/zoom)*(0.25+0.65*on/${frames})':y='ih*0.54-(ih/zoom/2)':d=${frames}:s=1920x1080:fps=30`;
  } else if (mode === 'povWalkFinal') {
    // Smooth walk sweeping slightly right past glass showcase then centering toward rear glass office & C2
    zp = `zoompan=z='1.0+0.18*on/${frames}':x='(iw-iw/zoom)*(0.52+0.18*sin(3.14159*on/${frames}))':y='ih*0.53-(ih/zoom/2)':d=${frames}:s=1920x1080:fps=30`;
  } else {
    zp = `zoompan=z='1.07-0.05*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1920x1080:fps=30`;
  }

  const baseFilter = mode === 'sheet'
    ? '[0:v]scale=5760:3240:force_original_aspect_ratio=decrease,pad=5760:3240:(ow-iw)/2:(oh-ih)/2:color=#141A13,setsar=1'
    : '[0:v]scale=5760:3240:force_original_aspect_ratio=increase,crop=5760:3240,setsar=1';

  ff([
    '-loop', '1', '-t', String(dur), '-i', imgFile, '-i', ovFile,
    '-filter_complex', `${baseFilter},${zp}[v];[v][1:v]overlay=0:0,format=yuv420p[out]`,
    '-map', '[out]', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-t', String(dur), outFile,
  ]);
}

const scenes = [
  ['mapeo_superficial_estructural.png', 'ov2.png', 'clip2.mp4', 'sheet', 5.6],
  ['maqueta_3d_estructura_real.jpg', 'ov3.png', 'clip3.mp4', 'out', 5.4],
  ['pov_01_anden_fachada_calle76.jpg', 'ov4.png', 'clip4.mp4', 'dolly', 6.0],
  ['pov_02_umbral_portico_entrada.jpg', 'ov5.png', 'clip5.mp4', 'dolly', 6.0],
  ['pov_03_mano_derecha_cafe_semicirculo.jpg', 'ov6.png', 'clip6.mp4', 'dollyRight', 6.0],
  ['pov_04_pasillo_central_3_carros_y_vitrina.jpg', 'ov7.png', 'clip7.mp4', 'povWalkFinal', 7.4],
];

for (const [imgF, ovF, outF, mode, dur] of scenes) {
  makePovClip(path.join(IMG, imgF), path.join(TMP, ovF), path.join(TMP, outF), mode, dur);
  console.log(`${outF} done.`);
}

const musicPath = path.join(VID, 'ambient_san_felipe.wav');
const finalOut = path.join(VID, 'concepto_hub_san_felipe.mp4');
const clips = ['clip1.mp4', 'clip2.mp4', 'clip3.mp4', 'clip4.mp4', 'clip5.mp4', 'clip6.mp4', 'clip7.mp4'].map(f => path.join(TMP, f));
const durs = [5.6, 5.6, 5.4, 6.0, 6.0, 6.0, 7.4];
const xfadeDur = 0.65;

let filter = '';
let last = '0:v';
let offset = durs[0] - xfadeDur;
for (let i = 1; i < clips.length; i++) {
  const outLabel = i === clips.length - 1 ? 'vout' : `v${i}`;
  filter += `[${last}][${i}:v]xfade=transition=fade:duration=${xfadeDur}:offset=${offset.toFixed(2)}[${outLabel}];`;
  last = outLabel;
  offset += (durs[i] - xfadeDur);
}
const totalDur = +(durs.reduce((a, b) => a + b, 0) - (clips.length - 1) * xfadeDur).toFixed(2);
filter += `[vout]fade=t=out:st=${(totalDur - 1.2).toFixed(2)}:d=1.2,format=yuv420p[vfinal];`;
filter += `[7:a]afade=t=in:st=0:d=1.5,afade=t=out:st=${(totalDur - 2.6).toFixed(2)}:d=2.6,atrim=0:${totalDur}[afinal]`;

const inputArgs = clips.flatMap(c => ['-i', c]);
inputArgs.push('-i', musicPath);

ff([
  ...inputArgs,
  '-filter_complex', filter,
  '-map', '[vfinal]', '-map', '[afinal]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
  '-t', String(totalDur), finalOut,
]);

console.log(`Final POV video created: ${finalOut} (${totalDur}s)`);
