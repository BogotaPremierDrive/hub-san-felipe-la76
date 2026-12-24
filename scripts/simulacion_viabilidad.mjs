import fs from 'node:fs';
import path from 'node:path';

const BASE = 'c:\\Users\\PC\\Documents\\Origen y alquimia\\propuesta_san_felipe';

// =========================================================================
// 1. DETERMINISTIC FACTORIAL MATRIX: 3 x 4 x 3 x 2 x 2 = 144 SCENARIOS
// =========================================================================
const ALLY_STATES = [
  {
    id: '2A',
    label: '2 Aliados (Café + Barbería)',
    short: '2 Aliados',
    steady: 6_150_000,   // Café $3.35M (barra + grano + retail) + Barbería $2.80M (2 sillas)
    floor: 3_150_000,    // Bases mínimas garantizadas: $1.45M + $1.70M
    ramp: [0.55, 0.78, 0.92, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
  {
    id: '1A',
    label: '1 Aliado / Vacancia Parcial',
    short: '1 Aliado',
    steady: 2_950_000,
    floor: 1_550_000,
    ramp: [0.50, 0.72, 0.88, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
  {
    id: '0A',
    label: '0 Aliados (Solo Vitrina Propia)',
    short: '0 Aliados',
    steady: 600_000,
    floor: 300_000,
    ramp: [0.50, 0.75, 0.90, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
];

const CAR_VOLUMES = [
  { id: '0C', cars: 0.0, label: '0 carros/mes' },
  { id: '1C', cars: 1.0, label: '1.0 carro/mes' },
  { id: '2.5C', cars: 2.5, label: '2.5 carros/mes' },
  { id: '4.5C', cars: 4.5, label: '4.5 carros/mes' },
];

const COMMISSIONS = [
  { id: 'LOW', label: 'Castigada 2.2% neto ($1.21M)', pctLabel: '2.2% neto', ticket: 55_000_000, netPerCar: 1_210_000 },
  { id: 'MID', label: 'Mercado 3.2% neto ($1.92M)', pctLabel: '3.2% neto', ticket: 60_000_000, netPerCar: 1_920_000 },
  { id: 'HIGH', label: 'Meta 4% bruto / 3.65% neto ($2.37M)', pctLabel: '3.65% neto', ticket: 65_000_000, netPerCar: 2_372_500 },
];

const COST_STRUCTS = [
  { id: 'BASE', label: 'Base Controlada ($8.80M/mes)', monthly: 8_800_000, rentWithIva: 4_500_000 },
  { id: 'REAL', label: 'IVA + Sobrecostos ($10.45M/mes)', monthly: 10_450_000, rentWithIva: 5_355_000 },
];

const CAPEX_OPTIONS = [
  { id: 'LEAN', label: 'Lean + 45d Gracia ($28.0M)', capex: 28_000_000, deadRent: 0 },
  { id: 'HIGH', label: 'Sobrecosto + Sin Gracia ($44.75M)', capex: 38_000_000, deadRent: 6_750_000 },
];

const CAR_RAMP = [0.50, 0.80, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

const scenarios = [];
let idx = 1;
for (const ally of ALLY_STATES) {
  for (const vol of CAR_VOLUMES) {
    for (const comm of COMMISSIONS) {
      for (const cost of COST_STRUCTS) {
        for (const cx of CAPEX_OPTIONS) {
          const initialInvestment = cx.capex + cx.deadRent;
          const steadyCarIncome = vol.cars * comm.netPerCar;
          const steadyIncome = ally.steady + steadyCarIncome;
          const steadyNet = steadyIncome - cost.monthly;

          let year1Net = 0;
          let cumOp = 0;
          let minCumOp = 0;
          for (let m = 0; m < 12; m++) {
            const allyInc = Math.max(ally.floor, ally.steady * ally.ramp[m]);
            const carInc = vol.cars * CAR_RAMP[m] * comm.netPerCar;
            const netM = allyInc + carInc - cost.monthly;
            year1Net += netM;
            cumOp += netM;
            if (cumOp < minCumOp) minCumOp = cumOp;
          }

          // Recommended cushion covers max operating deficit or at least 2 months of fixed cost gap
          const maxDeficit = Math.abs(Math.min(0, minCumOp));
          const totalCapReq = initialInvestment + maxDeficit;
          const paybackMonths = steadyNet > 0 ? +(initialInvestment / steadyNet).toFixed(1) : null;
          const roiYear1Pct = +((year1Net / initialInvestment) * 100).toFixed(1);

          let verdict = 'NO VIABLE / RECHAZAR';
          if (steadyNet >= 2_500_000 && year1Net >= 18_000_000 && paybackMonths !== null && paybackMonths <= 18) {
            verdict = 'VIABLE SÓLIDO';
          } else if (steadyNet > 0 && year1Net > 0) {
            verdict = 'VIABLE FRÁGIL';
          }

          scenarios.push({
            id: `ESC-${String(idx).padStart(3, '0')}`,
            allyId: ally.id,
            allyLabel: ally.label,
            allyShort: ally.short,
            carsPerMonth: vol.cars,
            carLabel: vol.label,
            commId: comm.id,
            commPctLabel: comm.pctLabel,
            netPerCar: comm.netPerCar,
            costId: cost.id,
            costLabel: cost.label,
            monthlyCost: cost.monthly,
            capexId: cx.id,
            capexLabel: cx.label,
            initialInvestment,
            steadyAllyIncome: ally.steady,
            steadyCarIncome: Math.round(steadyCarIncome),
            steadyIncome: Math.round(steadyIncome),
            steadyNet: Math.round(steadyNet),
            year1Net: Math.round(year1Net),
            maxDeficit: Math.round(maxDeficit),
            totalCapReq: Math.round(totalCapReq),
            paybackMonths,
            roiYear1Pct,
            verdict,
          });
          idx++;
        }
      }
    }
  }
}

// =========================================================================
// 2. MONTE CARLO SIMULATION: 5,000 STOCHASTIC 12-MONTH PATHS
// =========================================================================
// Deterministic Mulberry32 PRNG for reproducibility
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poisson(lambda, rand) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= rand(); } while (p > L);
  return k - 1;
}

const rand = mulberry32(20261220);
const N_RUNS = 5000;
const mcResults = [];
const monthlyCashPaths = Array.from({ length: 12 }, () => new Float64Array(N_RUNS));

const capTests = [38_000_000, 50_000_000, 62_000_000, 75_000_000];
const ruinCounts = Object.fromEntries(capTests.map(c => [c, 0]));

let opPosMonth6 = 0;
let year1Pos = 0;
let viablePayback24 = 0;

// Sensitivity tracking: split runs into high/low halves on each factor
const driverData = {
  carsMean: [],
  allyActiveMonths: [],
  commPct: [],
  hasIvaOverrun: [],
  initialInv: [],
};

for (let r = 0; r < N_RUNS; r++) {
  // Structural uncertainty drawn once per business realization
  const baseCarMean = 0.8 + rand() * 3.4; // 0.8 to 4.2 cars/month average velocity
  const ticket = 52_000_000 + rand() * 18_000_000; // $52M - $70M avg vehicle
  const commPct = 0.020 + rand() * 0.020; // 2.0% to 4.0% gross -> subtract ~0.30% prep costs
  const netCommPerCar = Math.max(950_000, ticket * (commPct - 0.003));

  const hasIvaOverrun = rand() < 0.35; // 35% chance rent carries IVA 19% + hidden ops
  const monthlyFixed = (hasIvaOverrun ? 10_450_000 : 8_800_000) + (rand() - 0.5) * 900_000;

  const capex = 25_000_000 + rand() * 19_000_000; // $25M - $44M
  const noGraceMonths = rand() < 0.45 ? 1.5 : 0; // 45% chance no grace period obtained
  const initialInv = capex + noGraceMonths * (hasIvaOverrun ? 5_355_000 : 4_500_000);

  // Ally launch delay & H2 churn risk
  const cafeDelay = Math.floor(rand() * 3); // starts month 0, 1, or 2
  const barberDelay = Math.floor(rand() * 4); // starts month 0, 1, 2, or 3
  const barberChurnMonth = rand() < 0.22 ? 6 + Math.floor(rand() * 5) : 99;
  const barberReopenDelay = 2;

  let cumOp = 0;
  let minCumOp = 0;
  let month6Net = 0;
  let allyMonthsScore = 0;

  for (let m = 0; m < 12; m++) {
    let allyInc = 450_000; // small direct coffee retail even without allies
    const cafeActive = m >= cafeDelay;
    const barberActive = m >= barberDelay && !(m >= barberChurnMonth && m < barberChurnMonth + barberReopenDelay);

    if (cafeActive) {
      allyMonthsScore += 1;
      const ramp = Math.min(1, 0.65 + 0.18 * (m - cafeDelay));
      const noise = 0.85 + rand() * 0.35;
      allyInc += Math.max(1_450_000, 3_350_000 * ramp * noise);
    }
    if (barberActive) {
      allyMonthsScore += 1;
      const ramp = Math.min(1, 0.60 + 0.20 * (m - barberDelay));
      const noise = 0.82 + rand() * 0.38;
      allyInc += Math.max(1_700_000, 2_800_000 * ramp * noise);
    }

    const carLambda = baseCarMean * (m === 0 ? 0.35 : m === 1 ? 0.72 : 1.0);
    const carsSold = poisson(carLambda, rand);
    const carInc = carsSold * netCommPerCar;

    const netM = allyInc + carInc - monthlyFixed;
    if (m === 5) month6Net = netM;
    cumOp += netM;
    if (cumOp < minCumOp) minCumOp = cumOp;

    monthlyCashPaths[m][r] = cumOp - initialInv;
  }

  const maxCashBurn = initialInv + Math.abs(Math.min(0, minCumOp));
  if (month6Net > 0) opPosMonth6++;
  if (cumOp > 0) year1Pos++;
  if (cumOp > 0 && initialInv / (cumOp / 12) <= 24) viablePayback24++;

  for (const cap of capTests) {
    if (maxCashBurn > cap) ruinCounts[cap]++;
  }

  mcResults.push({
    year1Net: cumOp,
    finalCash: cumOp - initialInv,
    maxCashBurn,
    monthlyAvgNet: cumOp / 12,
  });

  driverData.carsMean.push([baseCarMean, cumOp]);
  driverData.allyActiveMonths.push([allyMonthsScore, cumOp]);
  driverData.commPct.push([commPct, cumOp]);
  driverData.hasIvaOverrun.push([hasIvaOverrun ? 1 : 0, cumOp]);
  driverData.initialInv.push([initialInv, cumOp - initialInv]);
}

function percentile(arr, p) {
  const sorted = Float64Array.from(arr).sort();
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// Compute correlation-based tornado impact (delta between top quartile and bottom quartile mean)
function tornadoImpact(pairs, label) {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  const q = Math.floor(sorted.length * 0.25);
  const lowMean = sorted.slice(0, q).reduce((s, p) => s + p[1], 0) / q;
  const highMean = sorted.slice(sorted.length - q).reduce((s, p) => s + p[1], 0) / q;
  return {
    label,
    lowMean: Math.round(lowMean),
    highMean: Math.round(highMean),
    spread: Math.round(Math.abs(highMean - lowMean)),
  };
}

// For binary IVA overrun compute exact group means
const ivaYes = driverData.hasIvaOverrun.filter(p => p[0] === 1).map(p => p[1]);
const ivaNo = driverData.hasIvaOverrun.filter(p => p[0] === 0).map(p => p[1]);
const ivaSpread = {
  label: 'IVA 19% + Sobrecostos Fijos',
  lowMean: Math.round(ivaYes.reduce((a, b) => a + b, 0) / ivaYes.length),
  highMean: Math.round(ivaNo.reduce((a, b) => a + b, 0) / ivaNo.length),
  spread: Math.round(Math.abs((ivaNo.reduce((a, b) => a + b, 0) / ivaNo.length) - (ivaYes.reduce((a, b) => a + b, 0) / ivaYes.length))),
};

const tornado = [
  tornadoImpact(driverData.carsMean, 'Velocidad de venta (carros/mes)'),
  tornadoImpact(driverData.allyActiveMonths, 'Continuidad de Aliados (meses activos)'),
  tornadoImpact(driverData.commPct, 'Comisión neta real (2% a 4%)'),
  ivaSpread,
  tornadoImpact(driverData.initialInv, 'CAPEX obra + arriendo sin gracia'),
].sort((a, b) => b.spread - a.spread);

const fanChart = Array.from({ length: 12 }, (_, m) => ({
  month: m + 1,
  p10: Math.round(percentile(monthlyCashPaths[m], 0.10)),
  p25: Math.round(percentile(monthlyCashPaths[m], 0.25)),
  p50: Math.round(percentile(monthlyCashPaths[m], 0.50)),
  p75: Math.round(percentile(monthlyCashPaths[m], 0.75)),
  p90: Math.round(percentile(monthlyCashPaths[m], 0.90)),
}));

const year1Nets = mcResults.map(x => x.year1Net);
const cashBurns = mcResults.map(x => x.maxCashBurn);

const counts = {
  total: scenarios.length,
  solid: scenarios.filter(s => s.verdict === 'VIABLE SÓLIDO').length,
  fragile: scenarios.filter(s => s.verdict === 'VIABLE FRÁGIL').length,
  reject: scenarios.filter(s => s.verdict === 'NO VIABLE / RECHAZAR').length,
};

// Breakdown by ally state
const byAlly = ALLY_STATES.map(a => {
  const sub = scenarios.filter(s => s.allyId === a.id);
  return {
    label: a.short,
    total: sub.length,
    solid: sub.filter(s => s.verdict === 'VIABLE SÓLIDO').length,
    fragile: sub.filter(s => s.verdict === 'VIABLE FRÁGIL').length,
    reject: sub.filter(s => s.verdict === 'NO VIABLE / RECHAZAR').length,
  };
});

// Breakdown by car volume
const byCars = CAR_VOLUMES.map(v => {
  const sub = scenarios.filter(s => s.carsPerMonth === v.cars);
  return {
    label: v.label,
    total: sub.length,
    solid: sub.filter(s => s.verdict === 'VIABLE SÓLIDO').length,
    fragile: sub.filter(s => s.verdict === 'VIABLE FRÁGIL').length,
    reject: sub.filter(s => s.verdict === 'NO VIABLE / RECHAZAR').length,
  };
});

// Exact break-even car counts for key configurations
const breakEvenTable = [
  { case: '2 Aliados + Base $8.8M + Com. 3.65% ($2.37M)', carsNeeded: +(Math.max(0, 8_800_000 - 6_150_000) / 2_372_500).toFixed(2) },
  { case: '2 Aliados + Base $8.8M + Com. 3.20% ($1.92M)', carsNeeded: +(Math.max(0, 8_800_000 - 6_150_000) / 1_920_000).toFixed(2) },
  { case: '2 Aliados + IVA $10.45M + Com. 3.20% ($1.92M)', carsNeeded: +(Math.max(0, 10_450_000 - 6_150_000) / 1_920_000).toFixed(2) },
  { case: '1 Aliado + IVA $10.45M + Com. 3.20% ($1.92M)', carsNeeded: +(Math.max(0, 10_450_000 - 2_950_000) / 1_920_000).toFixed(2) },
  { case: '0 Aliados + Base $8.8M + Com. 3.20% ($1.92M)', carsNeeded: +(Math.max(0, 8_800_000 - 600_000) / 1_920_000).toFixed(2) },
  { case: '0 Aliados + IVA $10.45M + Com. 2.20% ($1.21M)', carsNeeded: +(Math.max(0, 10_450_000 - 600_000) / 1_210_000).toFixed(2) },
];

const summary = {
  generatedAt: '2026-12-20',
  deterministic: {
    counts,
    byAlly,
    byCars,
    breakEvenTable,
    best: [...scenarios].sort((a, b) => b.year1Net - a.year1Net)[0],
    worst: [...scenarios].sort((a, b) => a.year1Net - b.year1Net)[0],
    medianYear1Net: Math.round(percentile(scenarios.map(s => s.year1Net), 0.5)),
  },
  monteCarlo: {
    runs: N_RUNS,
    opPosMonth6Pct: +((opPosMonth6 / N_RUNS) * 100).toFixed(1),
    year1PosPct: +((year1Pos / N_RUNS) * 100).toFixed(1),
    paybackUnder24Pct: +((viablePayback24 / N_RUNS) * 100).toFixed(1),
    year1NetPercentiles: {
      p10: Math.round(percentile(year1Nets, 0.10)),
      p25: Math.round(percentile(year1Nets, 0.25)),
      p50: Math.round(percentile(year1Nets, 0.50)),
      p75: Math.round(percentile(year1Nets, 0.75)),
      p90: Math.round(percentile(year1Nets, 0.90)),
    },
    cashBurnPercentiles: {
      p50: Math.round(percentile(cashBurns, 0.50)),
      p75: Math.round(percentile(cashBurns, 0.75)),
      p90: Math.round(percentile(cashBurns, 0.90)),
    },
    ruinByCapital: capTests.map(cap => ({
      capital: cap,
      ruinPct: +((ruinCounts[cap] / N_RUNS) * 100).toFixed(1),
      survivalPct: +((100 - (ruinCounts[cap] / N_RUNS) * 100)).toFixed(1),
    })),
    fanChart,
    tornado,
  },
  scenarios,
};

// =========================================================================
// 3. EXPORT CSV, JSON, AND JS DATA BUNDLE
// =========================================================================
const csvHeader = [
  'ID', 'Aliados', 'Carros_Mes', 'Comision_Neta', 'Ingreso_Neto_Por_Carro',
  'Estructura_Costos', 'Costo_Mensual', 'CAPEX_Escenario', 'Inversion_Inicial',
  'Ingreso_Aliados_Estab', 'Ingreso_Carros_Estab', 'Ingreso_Total_Estab',
  'Flujo_Neto_Mensual_Estab', 'Flujo_Neto_Ano1_Con_Rampa', 'Deficit_Max_Colchon',
  'Capital_Total_Requerido', 'Payback_Meses', 'ROI_Operativo_Ano1_Pct', 'Veredicto',
].join(',');

const csvRows = scenarios.map(s => [
  s.id, `"${s.allyLabel}"`, s.carsPerMonth, `"${s.commPctLabel}"`, s.netPerCar,
  `"${s.costLabel}"`, s.monthlyCost, `"${s.capexLabel}"`, s.initialInvestment,
  s.steadyAllyIncome, s.steadyCarIncome, s.steadyIncome,
  s.steadyNet, s.year1Net, s.maxDeficit,
  s.totalCapReq, s.paybackMonths ?? 'Nunca', s.roiYear1Pct, `"${s.verdict}"`,
].join(','));

fs.writeFileSync(path.join(BASE, 'simulacion_144_escenarios.csv'), '\uFEFF' + [csvHeader, ...csvRows].join('\n'), 'utf8');
fs.writeFileSync(path.join(BASE, 'simulacion_resumen.json'), JSON.stringify(summary, null, 2), 'utf8');
fs.writeFileSync(path.join(BASE, 'scripts', 'sim_data.js'), `window.SIM_DATA = ${JSON.stringify(summary)};\n`, 'utf8');

// =========================================================================
// 4. GENERATE HIGH-RES SVG DASHBOARD HTML (1920x1200)
// =========================================================================
const fmtM = v => `${v < 0 ? '-' : ''}$${(Math.abs(v) / 1_000_000).toFixed(1)}M`;

// Fan chart coordinates inside SVG (width 680, height 270)
const fcW = 680, fcH = 260, padL = 62, padR = 20, padT = 18, padB = 34;
const allVals = fanChart.flatMap(d => [d.p10, d.p90, 0]);
const yMin = Math.min(...allVals) * 1.08;
const yMax = Math.max(...allVals) * 1.12;
const xPos = m => padL + ((m - 1) / 11) * (fcW - padL - padR);
const yPos = v => padT + (1 - (v - yMin) / (yMax - yMin)) * (fcH - padT - padB);

const poly = (topKey, botKey) => [
  ...fanChart.map(d => `${xPos(d.month).toFixed(1)},${yPos(d[topKey]).toFixed(1)}`),
  ...[...fanChart].reverse().map(d => `${xPos(d.month).toFixed(1)},${yPos(d[botKey]).toFixed(1)}`),
].join(' ');
const linePath = key => fanChart.map((d, i) => `${i === 0 ? 'M' : 'L'}${xPos(d.month).toFixed(1)},${yPos(d[key]).toFixed(1)}`).join(' ');

// Stacked bars for Ally breakdown
const stackedAllySvg = byAlly.map((b, i) => {
  const y = 32 + i * 54;
  const wMax = 380;
  const wS = (b.solid / b.total) * wMax;
  const wF = (b.fragile / b.total) * wMax;
  const wR = (b.reject / b.total) * wMax;
  return `
    <text x="0" y="${y + 18}" fill="#F4EFE6" font-size="13" font-weight="700">${b.label}</text>
    <g transform="translate(110, ${y})">
      <rect x="0" y="0" width="${wS}" height="28" rx="4" fill="#4E9A51" />
      <rect x="${wS}" y="0" width="${wF}" height="28" fill="#D4A359" />
      <rect x="${wS + wF}" y="0" width="${wR}" height="28" rx="4" fill="#B84B3C" />
      ${wS > 28 ? `<text x="${wS / 2}" y="19" fill="#0F140E" font-size="11.5" font-weight="800" text-anchor="middle">${b.solid}</text>` : ''}
      ${wF > 28 ? `<text x="${wS + wF / 2}" y="19" fill="#0F140E" font-size="11.5" font-weight="800" text-anchor="middle">${b.fragile}</text>` : ''}
      ${wR > 28 ? `<text x="${wS + wF + wR / 2}" y="19" fill="#FFFFFF" font-size="11.5" font-weight="800" text-anchor="middle">${b.reject}</text>` : ''}
      <text x="${wMax + 10}" y="19" fill="#B7B0A1" font-size="11" font-weight="700">${Math.round((b.reject / b.total) * 100)}% riesgo</text>
    </g>
  `;
}).join('');

// Tornado SVG
const maxSpread = Math.max(...tornado.map(t => t.spread));
const tornadoSvg = tornado.map((t, i) => {
  const y = 26 + i * 50;
  const barW = Math.max(24, (t.spread / maxSpread) * 290);
  return `
    <text x="0" y="${y + 13}" fill="#F4EFE6" font-size="12" font-weight="700">${t.label}</text>
    <rect x="0" y="${y + 20}" width="290" height="14" rx="4" fill="rgba(244,239,230,0.08)" />
    <rect x="0" y="${y + 20}" width="${barW.toFixed(1)}" height="14" rx="4" fill="${i === 0 ? '#E06452' : i === 1 ? '#D4A359' : '#6F9C69'}" />
    <text x="300" y="${y + 32}" fill="#E8D5A0" font-size="12" font-weight="800">${fmtM(t.spread)} / año</text>
  `;
}).join('');

// Stacked bars by Car volume
const stackedCarsSvg = byCars.map((b, i) => {
  const y = 24 + i * 44;
  const wMax = 350;
  const wS = (b.solid / b.total) * wMax;
  const wF = (b.fragile / b.total) * wMax;
  const wR = (b.reject / b.total) * wMax;
  return `
    <text x="0" y="${y + 17}" fill="#F4EFE6" font-size="12.5" font-weight="700">${b.label}</text>
    <g transform="translate(125, ${y})">
      <rect x="0" y="0" width="${wS}" height="24" rx="3" fill="#4E9A51" />
      <rect x="${wS}" y="0" width="${wF}" height="24" fill="#D4A359" />
      <rect x="${wS + wF}" y="0" width="${wR}" height="24" rx="3" fill="#B84B3C" />
      ${wS > 24 ? `<text x="${wS / 2}" y="16" fill="#0F140E" font-size="11" font-weight="800" text-anchor="middle">${b.solid}</text>` : ''}
      ${wF > 24 ? `<text x="${wS + wF / 2}" y="16" fill="#0F140E" font-size="11" font-weight="800" text-anchor="middle">${b.fragile}</text>` : ''}
      ${wR > 24 ? `<text x="${wS + wF + wR / 2}" y="16" fill="#FFF" font-size="11" font-weight="800" text-anchor="middle">${b.reject}</text>` : ''}
    </g>
  `;
}).join('');

const ruinRows = summary.monteCarlo.ruinByCapital.map(r => {
  const barColor = r.ruinPct > 45 ? '#C95140' : r.ruinPct > 20 ? '#D4A359' : '#4E9A51';
  return `
    <tr>
      <td style="font-weight:800;color:#F4EFE6;">${fmtM(r.capital)} COP</td>
      <td>
        <div style="background:rgba(255,255,255,0.09);height:12px;border-radius:99px;overflow:hidden;width:100%;">
          <div style="width:${r.survivalPct}%;background:${barColor};height:100%;"></div>
        </div>
      </td>
      <td style="text-align:right;font-weight:800;color:${barColor};">${r.ruinPct}%</td>
      <td style="text-align:right;font-weight:700;color:#E8D5A0;">${r.survivalPct}%</td>
    </tr>
  `;
}).join('');

const beRows = breakEvenTable.map(b => `
  <tr>
    <td>${b.case}</td>
    <td style="text-align:right;font-weight:800;color:${b.carsNeeded > 3.5 ? '#E06452' : b.carsNeeded > 2.0 ? '#E8D5A0' : '#7BC47F'};">${b.carsNeeded.toFixed(1)} carros/mes</td>
  </tr>
`).join('');

const dashboardHtml = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>Dashboard Simulación 144 Escenarios + 5.000 Monte Carlo</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1920px; height: 1200px; overflow: hidden; background: #141A13; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; color: #F4EFE6; }
  .sheet {
    width: 1920px; height: 1200px; padding: 28px 34px;
    background: radial-gradient(circle at 12% 8%, rgba(200,162,78,0.10), transparent 40%), radial-gradient(circle at 88% 92%, rgba(56,74,52,0.32), transparent 45%), #141A13;
    border: 1px solid rgba(200,162,78,0.28);
    display: grid; grid-template-rows: 84px 128px 1fr 44px; gap: 16px;
  }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(200,162,78,0.35); padding-bottom: 12px; }
  .header .sub { font-size: 12px; letter-spacing: 2.2px; text-transform: uppercase; color: #C8A24E; font-weight: 800; margin-bottom: 4px; }
  .header h1 { font-family: 'Playfair Display', Georgia, serif; font-size: 32px; color: #F4EFE6; }
  .verdict-pill { background: rgba(212,163,89,0.14); border: 1.5px solid #D4A359; border-radius: 10px; padding: 10px 20px; text-align: right; }
  .verdict-pill .vk { font-size: 10.5px; letter-spacing: 1.6px; text-transform: uppercase; color: #D4A359; font-weight: 800; }
  .verdict-pill .vv { font-size: 18px; font-weight: 800; color: #F4EFE6; }

  .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
  .kpi { background: rgba(30,40,29,0.9); border: 1px solid rgba(200,162,78,0.28); border-radius: 12px; padding: 16px 20px; display: flex; flex-direction: column; justify-content: space-between; }
  .kpi .lbl { font-size: 11px; letter-spacing: 1.2px; text-transform: uppercase; color: #B7B0A1; font-weight: 700; }
  .kpi .val { font-size: 34px; font-weight: 800; line-height: 1.05; margin-top: 6px; }
  .kpi .hint { font-size: 11.5px; color: #D5CEBF; margin-top: 4px; }

  .grid { display: grid; grid-template-columns: 740px 560px 1fr; gap: 16px; min-height: 0; }
  .col { display: flex; flex-direction: column; gap: 14px; }
  .card { background: rgba(26,35,25,0.94); border: 1px solid rgba(200,162,78,0.24); border-radius: 12px; padding: 18px 20px; }
  .card h2 { font-size: 12px; letter-spacing: 1.6px; text-transform: uppercase; color: #C8A24E; font-weight: 800; margin-bottom: 10px; border-bottom: 1px solid rgba(200,162,78,0.18); padding-bottom: 7px; }
  .legend { display: flex; gap: 14px; font-size: 11px; color: #D8D1C2; margin-bottom: 6px; }
  .dot { width: 11px; height: 11px; border-radius: 3px; display: inline-block; margin-right: 5px; vertical-align: middle; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 8px 6px; border-bottom: 1px solid rgba(244,239,230,0.08); text-align: left; }
  th { font-size: 10.5px; text-transform: uppercase; color: #B7B0A1; letter-spacing: 0.9px; }
  .alert-box { background: rgba(184,75,60,0.14); border: 1px solid rgba(224,100,82,0.45); border-radius: 10px; padding: 13px 15px; font-size: 12px; line-height: 1.45; color: #F5E1DD; }
  .alert-box strong { color: #FFAEA3; }
  .footer { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(200,162,78,0.25); font-size: 11px; color: #B7B0A1; padding-top: 6px; }
</style>
</head>
<body>
<div class="sheet">
  <div class="header">
    <div>
      <div class="sub">Auditoría Cuantitativa de Riesgo · 144 Escenarios + 5.000 Corridas Monte Carlo</div>
      <h1>Simulación de Viabilidad — Hub San Felipe (Calle 76 · 125 m²)</h1>
    </div>
    <div class="verdict-pill">
      <div class="vk">Veredicto Ejecutivo</div>
      <div class="vv">CONDICIONADO: NO FIRMAR SIN 2 ALIADOS + SIN IVA + GRACIA</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="lbl">Viables Sólidos (144 esc.)</div>
      <div class="val" style="color:#7BC47F;">${counts.solid} <span style="font-size:18px;color:#B7B0A1;">/ 144 (${Math.round(counts.solid / 144 * 100)}%)</span></div>
      <div class="hint">Flujo ≥ $2.5M/mes y payback ≤ 18 meses</div>
    </div>
    <div class="kpi">
      <div class="lbl">Viables Frágiles (144 esc.)</div>
      <div class="val" style="color:#D4A359;">${counts.fragile} <span style="font-size:18px;color:#B7B0A1;">/ 144 (${Math.round(counts.fragile / 144 * 100)}%)</span></div>
      <div class="hint">Positivo leve, vulnerable a cualquier bache</div>
    </div>
    <div class="kpi">
      <div class="lbl">No Viables / Rechazar</div>
      <div class="val" style="color:#E06452;">${counts.reject} <span style="font-size:18px;color:#B7B0A1;">/ 144 (${Math.round(counts.reject / 144 * 100)}%)</span></div>
      <div class="hint">Destruyen caja en el Año 1</div>
    </div>
    <div class="kpi">
      <div class="lbl">Éxito Operativo Año 1 (MC)</div>
      <div class="val" style="color:#E8D5A0;">${summary.monteCarlo.year1PosPct}%</div>
      <div class="hint">5.000 corridas con demora aliados + Poisson</div>
    </div>
    <div class="kpi">
      <div class="lbl">Caja P90 Necesaria (MC)</div>
      <div class="val" style="color:#F4EFE6;">${fmtM(summary.monteCarlo.cashBurnPercentiles.p90)}</div>
      <div class="hint">Mediana P50: ${fmtM(summary.monteCarlo.cashBurnPercentiles.p50)} · P75: ${fmtM(summary.monteCarlo.cashBurnPercentiles.p75)}</div>
    </div>
  </div>

  <div class="grid">
    <!-- Col 1: Fan Chart + Ruin Table -->
    <div class="col">
      <div class="card" style="flex:1;">
        <h2>Abanico de Caja Acumulada 12 Meses (Monte Carlo · 5.000 Trayectorias)</h2>
        <div class="legend">
          <span><span class="dot" style="background:rgba(123,196,127,0.32);"></span>P10–P90 (80% casos)</span>
          <span><span class="dot" style="background:rgba(212,163,89,0.48);"></span>P25–P75</span>
          <span><span class="dot" style="background:#F4EFE6;"></span>Mediana (P50)</span>
          <span><span class="dot" style="background:#E06452;"></span>Línea $0 (Recuperación CAPEX)</span>
        </div>
        <svg viewBox="0 0 ${fcW} ${fcH}" width="100%" height="260">
          ${[yMin, yMin / 2, 0, yMax / 2, yMax].map(v => `
            <line x1="${padL}" y1="${yPos(v).toFixed(1)}" x2="${fcW - padR}" y2="${yPos(v).toFixed(1)}" stroke="${Math.abs(v) < 1000 ? '#E06452' : 'rgba(244,239,230,0.12)'}" stroke-width="${Math.abs(v) < 1000 ? 1.8 : 1}" stroke-dasharray="${Math.abs(v) < 1000 ? '6 4' : ''}" />
            <text x="${padL - 8}" y="${(yPos(v) + 4).toFixed(1)}" fill="#B7B0A1" font-size="10.5" text-anchor="end">${fmtM(v)}</text>
          `).join('')}
          <polygon points="${poly('p90', 'p10')}" fill="rgba(123,196,127,0.22)" />
          <polygon points="${poly('p75', 'p25')}" fill="rgba(212,163,89,0.32)" />
          <path d="${linePath('p50')}" fill="none" stroke="#F4EFE6" stroke-width="3" />
          <path d="${linePath('p10')}" fill="none" stroke="#E06452" stroke-width="1.6" stroke-dasharray="4 3" />
          <path d="${linePath('p90')}" fill="none" stroke="#7BC47F" stroke-width="1.6" />
          ${fanChart.map(d => `<text x="${xPos(d.month).toFixed(1)}" y="${fcH - 10}" fill="#B7B0A1" font-size="11" text-anchor="middle">M${d.month}</text>`).join('')}
          <text x="${fcW - padR}" y="${(yPos(fanChart[11].p90) - 6).toFixed(1)}" fill="#7BC47F" font-size="10.5" font-weight="800" text-anchor="end">P90: ${fmtM(fanChart[11].p90)}</text>
          <text x="${fcW - padR}" y="${(yPos(fanChart[11].p50) - 6).toFixed(1)}" fill="#F4EFE6" font-size="10.5" font-weight="800" text-anchor="end">P50: ${fmtM(fanChart[11].p50)}</text>
          <text x="${fcW - padR}" y="${(yPos(fanChart[11].p10) + 14).toFixed(1)}" fill="#E06452" font-size="10.5" font-weight="800" text-anchor="end">P10: ${fmtM(fanChart[11].p10)}</text>
        </svg>
      </div>
      <div class="card">
        <h2>Probabilidad de Quiebra de Caja Antes del Mes 12 según Capital Disponible</h2>
        <table>
          <thead><tr><th>Capital Inicial Total</th><th style="width:200px;">Supervivencia Año 1</th><th style="text-align:right;">Quiebra</th><th style="text-align:right;">Sobrevive</th></tr></thead>
          <tbody>${ruinRows}</tbody>
        </table>
      </div>
    </div>

    <!-- Col 2: Ally & Car breakdowns -->
    <div class="col">
      <div class="card">
        <h2>144 Escenarios según Estado de Aliados</h2>
        <div class="legend">
          <span><span class="dot" style="background:#4E9A51;"></span>Sólido</span>
          <span><span class="dot" style="background:#D4A359;"></span>Frágil</span>
          <span><span class="dot" style="background:#B84B3C;"></span>Rechazar</span>
        </div>
        <svg viewBox="0 0 560 200" width="100%" height="190">${stackedAllySvg}</svg>
      </div>
      <div class="card" style="flex:1;">
        <h2>144 Escenarios según Velocidad de Carros / Mes</h2>
        <svg viewBox="0 0 510 205" width="100%" height="195">${stackedCarsSvg}</svg>
      </div>
      <div class="card">
        <h2>Carros / Mes Necesarios para Punto de Equilibrio (Operativo)</h2>
        <table>
          <thead><tr><th>Configuración</th><th style="text-align:right;">Equilibrio</th></tr></thead>
          <tbody>${beRows}</tbody>
        </table>
      </div>
    </div>

    <!-- Col 3: Tornado & Deal Breakers -->
    <div class="col">
      <div class="card">
        <h2>Análisis Tornado: Variables Críticas (Impacto en Año 1)</h2>
        <svg viewBox="0 0 430 285" width="100%" height="285">${tornadoSvg}</svg>
      </div>
      <div class="card" style="flex:1;">
        <h2>5 Reglas Duras para Rechazar la Oferta ("Deal-Breakers")</h2>
        <div class="alert-box" style="margin-bottom:10px;"><strong>1. Sin cláusula escrita de subarriendo:</strong> Sin permiso expreso del propietario, el 98% del riesgo recae sobre ti.</div>
        <div class="alert-box" style="margin-bottom:10px;"><strong>2. Arriendo + IVA > $5.35M sin baja:</strong> Eleva el equilibrio a más de 2.2–4 carros/mes incluso con aliados.</div>
        <div class="alert-box" style="margin-bottom:10px;"><strong>3. Sin mínimo 30–45 días de gracia:</strong> Quemas $4.5M–$6.75M en obra antes de facturar el primer peso.</div>
        <div class="alert-box" style="margin-bottom:10px;"><strong>4. Capital total disponible &lt; $50M COP:</strong> Riesgo de iliquidez de ${summary.monteCarlo.ruinByCapital.find(x => x.capital === 50_000_000).ruinPct}% antes del mes 12.</div>
        <div class="alert-box"><strong>5. Firmar sin al menos 1 aliado firmado (LOI):</strong> Si abres con 0 aliados, el <strong>${Math.round(byAlly.find(x => x.label === '0 Aliados').reject / 48 * 100)}%</strong> de escenarios fracasan.</div>
      </div>
    </div>
  </div>

  <div class="footer">
    <div><strong>ORIGEN &amp; ALQUIMIA</strong> · Simulación reproducible (semilla 20261220) · Datos completos en simulacion_144_escenarios.csv</div>
    <div>Percentiles Utilidad Operativa Año 1 (MC): P10 ${fmtM(summary.monteCarlo.year1NetPercentiles.p10)} · P50 ${fmtM(summary.monteCarlo.year1NetPercentiles.p50)} · P90 ${fmtM(summary.monteCarlo.year1NetPercentiles.p90)}</div>
  </div>
</div>
</body>
</html>`;

fs.writeFileSync(path.join(BASE, 'planos', 'dashboard_simulacion.html'), dashboardHtml, 'utf8');

console.log(JSON.stringify({
  counts: summary.deterministic.counts,
  byAlly: summary.deterministic.byAlly,
  byCars: summary.deterministic.byCars,
  breakEvenTable: summary.deterministic.breakEvenTable,
  best: { id: summary.deterministic.best.id, steadyNet: summary.deterministic.best.steadyNet, year1Net: summary.deterministic.best.year1Net, payback: summary.deterministic.best.paybackMonths },
  worst: { id: summary.deterministic.worst.id, steadyNet: summary.deterministic.worst.steadyNet, year1Net: summary.deterministic.worst.year1Net },
  monteCarlo: {
    runs: summary.monteCarlo.runs,
    opPosMonth6Pct: summary.monteCarlo.opPosMonth6Pct,
    year1PosPct: summary.monteCarlo.year1PosPct,
    paybackUnder24Pct: summary.monteCarlo.paybackUnder24Pct,
    year1NetPercentiles: summary.monteCarlo.year1NetPercentiles,
    cashBurnPercentiles: summary.monteCarlo.cashBurnPercentiles,
    ruinByCapital: summary.monteCarlo.ruinByCapital,
    tornado: summary.monteCarlo.tornado,
  },
}, null, 2));
