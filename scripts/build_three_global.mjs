import fs from 'node:fs';
import path from 'node:path';

const base = 'c:/Users/PC/Documents/Origen y alquimia/propuesta_san_felipe';
const buildDir = path.join(base, 'node_modules/three/build');
const jsmDir = path.join(base, 'node_modules/three/examples/jsm');
const outDir = path.join(base, 'js');
fs.mkdirSync(outDir, { recursive: true });

const coreSrc = fs.readFileSync(path.join(buildDir, 'three.core.js'), 'utf8');
const modSrc = fs.readFileSync(path.join(buildDir, 'three.module.js'), 'utf8');

function splitExport(src, name) {
  const idx = src.lastIndexOf('\nexport {');
  if (idx === -1) throw new Error('Could not find export block in ' + name);
  const block = src.slice(idx);
  const endIdx = block.indexOf('}');
  const inner = block.slice(block.indexOf('{') + 1, endIdx);
  return { body: src.slice(0, idx), inner };
}

const parseNames = (s) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = x.match(/^(\S+)\s+as\s+(\S+)$/);
      return m ? [m[1], m[2]] : [x, x];
    });

const coreS = splitExport(coreSrc, 'three.core.js');
const modS = splitExport(modSrc, 'three.module.js');

const coreExports = parseNames(coreS.inner);
const coreReturnObj = coreExports.map(([loc, exp]) => `  ${JSON.stringify(exp)}: ${loc}`).join(',\n');

const importRegex = /import\s*\{([\s\S]*?)\}\s*from\s*['"]\.\/three\.core\.js['"]\s*;\s*/g;
let modImports = [];
const modBodyClean = modS.body
  .replace(importRegex, (_, inner) => {
    modImports.push(...parseNames(inner));
    return '';
  })
  .replace(/export\s*\{[\s\S]*?\}\s*from\s*['"]\.\/three\.core\.js['"]\s*;\s*/g, '');

const importDecls = modImports
  .map(([exp, loc]) => (exp === loc ? exp : `${exp}: ${loc}`))
  .join(', ');

const modExports = parseNames(modS.inner);
const modReturnObj = modExports.map(([loc, exp]) => `  ${JSON.stringify(exp)}: ${loc}`).join(',\n');

// Addon bundler in topological order
const ADDONS = [
  { file: 'utils/BufferGeometryUtils.js', namespace: 'BufferGeometryUtils' },
  { file: 'geometries/RoundedBoxGeometry.js' },
  { file: 'lights/RectAreaLightTexturesLib.js' },
  { file: 'lights/RectAreaLightUniformsLib.js' },
  { file: 'environments/RoomEnvironment.js' },
  { file: 'shaders/CopyShader.js' },
  { file: 'shaders/LuminosityHighPassShader.js' },
  { file: 'shaders/OutputShader.js' },
  { file: 'postprocessing/Pass.js' },
  { file: 'postprocessing/ShaderPass.js' },
  { file: 'postprocessing/MaskPass.js' },
  { file: 'postprocessing/RenderPass.js' },
  { file: 'postprocessing/UnrealBloomPass.js' },
  { file: 'postprocessing/OutputPass.js' },
  { file: 'postprocessing/EffectComposer.js' },
];

const addonChunks = [];
for (const addon of ADDONS) {
  let src = fs.readFileSync(path.join(jsmDir, addon.file), 'utf8');
  const needed = [];
  src = src.replace(/^import\s*\{([\s\S]*?)\}\s*from\s*['"][^'"]+['"]\s*;\s*/gm, (_, inner) => {
    needed.push(...parseNames(inner));
    return '';
  });
  const expSplit = splitExport(src, addon.file);
  const expList = parseNames(expSplit.inner);
  const returnMap = expList.map(([loc, exp]) => `  ${JSON.stringify(exp)}: ${loc}`).join(',\n');

  // Deduplicate imports by local variable name
  const uniqueNeeded = [];
  const seenLoc = new Set();
  for (const [exp, loc] of needed) {
    if (!seenLoc.has(loc)) {
      seenLoc.add(loc);
      uniqueNeeded.push(exp === loc ? exp : `${exp}: ${loc}`);
    }
  }
  const destruct = uniqueNeeded.length ? `const { ${uniqueNeeded.join(', ')} } = __CTX__;\n` : '';
  const assignTarget = addon.namespace
    ? `const _ns = {\n${returnMap}\n};\n    __CTX__[${JSON.stringify(addon.namespace)}] = _ns;\n    __EXTRA__[${JSON.stringify(addon.namespace)}] = _ns;`
    : `const _ex = {\n${returnMap}\n};\n    Object.assign(__CTX__, _ex);\n    Object.assign(__EXTRA__, _ex);`;

  addonChunks.push(`  // --- ADDON: ${addon.file} ---
  (function(){
    ${destruct}${expSplit.body}
    ${assignTarget}
  })();`);
}

const bundle = `/* Three.js r188 offline global bundle + PBR/Curves/Bloom addons (file:/// compatible) */
(function(global){
  const __CORE__ = (function(){
${coreS.body}
    return {
${coreReturnObj}
    };
  })();
  const __MOD__ = (function(__CORE__){
    const { ${importDecls} } = __CORE__;
${modBodyClean}
    return {
${modReturnObj}
    };
  })(__CORE__);
  const __CTX__ = Object.assign({}, __CORE__, __MOD__);
  const __EXTRA__ = {};
${addonChunks.join('\n')}
  global.THREE = Object.assign({}, __CORE__, __MOD__, __EXTRA__);
})(typeof window !== "undefined" ? window : globalThis);
`;

const outFile = path.join(outDir, 'three.global.js');
fs.writeFileSync(outFile, bundle, 'utf8');

// Verify syntax & runtime initialization
const win = {};
new Function('window', 'globalThis', bundle)(win, win);
const T = win.THREE;
console.log('OK! REVISION:', T.REVISION, 'total exports:', Object.keys(T).length);
console.log(
  'Addon checks:',
  'RoundedBoxGeometry=' + typeof T.RoundedBoxGeometry,
  'RectAreaLightUniformsLib.init=' + typeof T.RectAreaLightUniformsLib?.init,
  'RoomEnvironment=' + typeof T.RoomEnvironment,
  'EffectComposer=' + typeof T.EffectComposer,
  'RenderPass=' + typeof T.RenderPass,
  'UnrealBloomPass=' + typeof T.UnrealBloomPass,
  'OutputPass=' + typeof T.OutputPass,
  'toCreasedNormals=' + typeof T.BufferGeometryUtils?.toCreasedNormals,
  'mergeGeometries=' + typeof T.BufferGeometryUtils?.mergeGeometries
);
console.log('Size:', (fs.statSync(outFile).size / 1e6).toFixed(2), 'MB');
