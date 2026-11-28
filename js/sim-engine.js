export const PRESETS = {
  ai_devtool: {
    id: 'ai_devtool',
    label: 'AI DevTool (Seed)',
    tagline: 'High LLM inference COGS + aggressive Month-5 engineering hire',
    cash: 420000,
    fixedBurn: 34000,
    customers: 185,
    arpu: 79,
    cogsPerUser: 19,
    monthlyChurnPct: 5.8,
    momGrowthPct: 12,
    cac: 480,
    hireMonth: 5,
    hireMonthlyCost: 14000,
    annualSharePct: 0,
  },
  student_saas: {
    id: 'student_saas',
    label: 'Student Indie SaaS',
    tagline: 'Lean dorm-built subscription app with organic acquisition',
    cash: 18500,
    fixedBurn: 2100,
    customers: 140,
    arpu: 24,
    cogsPerUser: 3.5,
    monthlyChurnPct: 4.2,
    momGrowthPct: 14,
    cac: 45,
    hireMonth: 0,
    hireMonthlyCost: 0,
    annualSharePct: 15,
  },
  hardware_preseed: {
    id: 'hardware_preseed',
    label: 'Pre-Seed Robotics / IoT',
    tagline: 'Higher unit COGS + firmware hire at Month 4',
    cash: 280000,
    fixedBurn: 29500,
    customers: 42,
    arpu: 210,
    cogsPerUser: 62,
    monthlyChurnPct: 3.0,
    momGrowthPct: 10,
    cac: 920,
    hireMonth: 4,
    hireMonthlyCost: 11000,
    annualSharePct: 10,
  },
};

export function createSeededRng(seed = 42) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function runSimulation(rawParams, horizonMonths = 24) {
  const p = {
    cash: Math.max(0, Number(rawParams.cash) || 0),
    fixedBurn: Math.max(0, Number(rawParams.fixedBurn) || 0),
    customers: Math.max(0, Number(rawParams.customers) || 0),
    arpu: Math.max(1, Number(rawParams.arpu) || 1),
    cogsPerUser: Math.max(0, Number(rawParams.cogsPerUser) || 0),
    monthlyChurnPct: clamp(Number(rawParams.monthlyChurnPct) || 0, 0, 60),
    momGrowthPct: clamp(Number(rawParams.momGrowthPct) || 0, -25, 80),
    cac: Math.max(0, Number(rawParams.cac) || 0),
    hireMonth: Math.max(0, Math.round(Number(rawParams.hireMonth) || 0)),
    hireMonthlyCost: Math.max(0, Number(rawParams.hireMonthlyCost) || 0),
    annualSharePct: clamp(Number(rawParams.annualSharePct) || 0, 0, 100),
  };

  const churnRate = p.monthlyChurnPct / 100;
  const growthRate = p.momGrowthPct / 100;
  const annualShare = p.annualSharePct / 100;

  let cash = p.cash;
  let activeCustomers = p.customers;
  let zeroCashMonth = null;
  let profitableMonth = null;

  const months = [
    {
      month: 0,
      customers: Math.round(activeCustomers),
      newCustomers: 0,
      mrr: activeCustomers * p.arpu,
      grossProfit: activeCustomers * Math.max(0, p.arpu - p.cogsPerUser),
      totalOpex: p.fixedBurn,
      netCashflow: 0,
      cash,
    },
  ];

  for (let m = 1; m <= horizonMonths; m++) {
    const churned = activeCustomers * churnRate;
    const rawNew = Math.max(1, activeCustomers * growthRate);
    activeCustomers = Math.max(0, activeCustomers - churned + rawNew);

    const mrr = activeCustomers * p.arpu;
    const cogs = activeCustomers * p.cogsPerUser;
    const grossProfit = mrr - cogs;

    // Annual prepay bonus cash from new signups choosing annual plan (11 extra months upfront at 10% discount)
    const annualCashBoost = rawNew * annualShare * p.arpu * 10 * 0.9;
    const cacSpend = rawNew * p.cac;
    const hireCost = p.hireMonth > 0 && m >= p.hireMonth ? p.hireMonthlyCost : 0;
    const totalOpex = p.fixedBurn + hireCost + cacSpend;

    const netCashflow = grossProfit + annualCashBoost - totalOpex;
    const prevCash = cash;
    cash = prevCash + netCashflow;

    if (zeroCashMonth === null && cash <= 0) {
      const denom = prevCash - cash;
      const frac = denom > 0 ? prevCash / denom : 0;
      zeroCashMonth = Number((m - 1 + clamp(frac, 0, 1)).toFixed(1));
    }

    if (profitableMonth === null && grossProfit - totalOpex >= 0) {
      profitableMonth = m;
    }

    months.push({
      month: m,
      customers: Math.round(activeCustomers),
      newCustomers: Math.round(rawNew),
      mrr: Number(mrr.toFixed(2)),
      grossProfit: Number(grossProfit.toFixed(2)),
      totalOpex: Number(totalOpex.toFixed(2)),
      netCashflow: Number(netCashflow.toFixed(2)),
      cash: Number(cash.toFixed(2)),
    });
  }

  const grossMarginPct = p.arpu > 0 ? ((p.arpu - p.cogsPerUser) / p.arpu) * 100 : 0;
  const effectiveChurn = Math.max(0.005, churnRate); // floor 0.5%/mo to avoid infinite LTV division-by-zero
  const ltv = (p.arpu * (grossMarginPct / 100)) / effectiveChurn;
  const ltvCacRatio = p.cac > 0 ? ltv / p.cac : ltv > 0 ? 99 : 0;
  const monthlyGrossPerUser = Math.max(0.01, p.arpu - p.cogsPerUser);
  const cacPaybackMonths = p.cac > 0 ? p.cac / monthlyGrossPerUser : 0;

  const m1 = months[1];
  const m12 = months[Math.min(12, months.length - 1)];
  const m24 = months[months.length - 1];

  const netNewArrM12 = Math.max(0, (m12.mrr - months[0].mrr) * 12);
  const cumulativeBurnM12 = Math.max(0, p.cash - m12.cash);
  const burnMultiple = netNewArrM12 > 0 ? cumulativeBurnM12 / netNewArrM12 : 0;

  const defaultAlive = zeroCashMonth === null && (profitableMonth !== null || m24.netCashflow >= 0);
  const runwayMonths = zeroCashMonth !== null ? zeroCashMonth : Infinity;

  let verdict = 'DEFAULT ALIVE';
  let verdictTone = 'alive';
  if (!defaultAlive && zeroCashMonth !== null) {
    verdict = `DEFAULT DEAD (${zeroCashMonth} mo)`;
    verdictTone = 'dead';
  } else if (!defaultAlive) {
    verdict = 'WATCH · BURNING PAST 24M';
    verdictTone = 'warn';
  }

  return {
    params: p,
    months,
    defaultAlive,
    verdict,
    verdictTone,
    runwayMonths,
    zeroCashMonth,
    profitableMonth,
    grossMarginPct: Number(grossMarginPct.toFixed(1)),
    ltv: Number(ltv.toFixed(0)),
    ltvCacRatio: Number(ltvCacRatio.toFixed(2)),
    cacPaybackMonths: Number(cacPaybackMonths.toFixed(1)),
    burnMultiple: Number(burnMultiple.toFixed(2)),
    arrMonth12: Number((m12.mrr * 12).toFixed(0)),
    arrMonth24: Number((m24.mrr * 12).toFixed(0)),
    startingNetBurn: Number((-m1.netCashflow).toFixed(0)),
    endingCash24: Number(m24.cash.toFixed(0)),
  };
}

export function runMonteCarlo(params, trials = 500, seed = 42, horizonMonths = 24) {
  const rng = createSeededRng(seed);
  const perMonth = Array.from({ length: horizonMonths + 1 }, () => []);
  let survivedCount = 0;

  for (let t = 0; t < trials; t++) {
    // Triangular-ish centered perturbation using sum of two uniforms
    const u1 = rng() + rng() - 1; // [-1, 1]
    const u2 = rng() + rng() - 1;
    const u3 = rng() + rng() - 1;

    const perturbed = {
      ...params,
      monthlyChurnPct: clamp((Number(params.monthlyChurnPct) || 0) * (1 + u1 * 0.35), 0.3, 45),
      momGrowthPct: clamp((Number(params.momGrowthPct) || 0) * (1 + u2 * 0.32), -10, 65),
      cogsPerUser: Math.max(0, (Number(params.cogsPerUser) || 0) * (1 + u3 * 0.25)),
    };

    const sim = runSimulation(perturbed, horizonMonths);
    if (sim.zeroCashMonth === null) survivedCount++;
    for (let m = 0; m <= horizonMonths; m++) {
      perMonth[m].push(sim.months[m].cash);
    }
  }

  const p10 = [];
  const p50 = [];
  const p90 = [];

  for (let m = 0; m <= horizonMonths; m++) {
    const arr = perMonth[m].sort((a, b) => a - b);
    p10.push(Number(arr[Math.floor(trials * 0.1)].toFixed(0)));
    p50.push(Number(arr[Math.floor(trials * 0.5)].toFixed(0)));
    p90.push(Number(arr[Math.floor(trials * 0.9)].toFixed(0)));
  }

  return {
    trials,
    survivalProbPct: Number(((survivedCount / trials) * 100).toFixed(1)),
    p10,
    p50,
    p90,
  };
}

export function applySurvivalLever(params, leverId) {
  const next = { ...params };
  if (leverId === 'cut_llm_40') {
    next.cogsPerUser = Number((next.cogsPerUser * 0.6).toFixed(2));
  } else if (leverId === 'annual_billing') {
    next.annualSharePct = Math.min(60, Math.max(35, next.annualSharePct + 35));
    next.monthlyChurnPct = Number(Math.max(1.0, next.monthlyChurnPct * 0.82).toFixed(1));
  } else if (leverId === 'delay_hire_6') {
    if (next.hireMonth > 0) {
      next.hireMonth = Math.min(18, next.hireMonth + 6);
    } else {
      next.fixedBurn = Math.round(next.fixedBurn * 0.85);
    }
  } else if (leverId === 'optimize_all') {
    next.cogsPerUser = Number((next.cogsPerUser * 0.58).toFixed(2));
    next.monthlyChurnPct = Number(Math.max(1.0, next.monthlyChurnPct * 0.72).toFixed(1));
    next.arpu = Math.round(next.arpu * 1.15);
    next.annualSharePct = Math.min(50, Math.max(30, next.annualSharePct + 30));
    if (next.hireMonth > 0) {
      next.hireMonth = Math.min(18, next.hireMonth + 6);
    }
  }
  return next;
}

export function buildCashflowCsv(sim) {
  const header = 'Month,Active_Customers,New_Customers,MRR_USD,Gross_Profit_USD,Total_Opex_USD,Net_Cashflow_USD,Ending_Cash_USD';
  const rows = sim.months.map((m) =>
    [m.month, m.customers, m.newCustomers, m.mrr, m.grossProfit, m.totalOpex, m.netCashflow, m.cash].join(',')
  );
  return [header, ...rows].join('\n');
}

export function buildInvestorMemo(sim, mc) {
  const p = sim.params;
  const runwayText = sim.zeroCashMonth === null ? '24+ months (Default Alive)' : `${sim.zeroCashMonth} months`;
  const profText = sim.profitableMonth ? `Month ${sim.profitableMonth}` : 'Not reached within 24 months';
  return [
    `# RunwayLab Financial Stress-Test Snapshot`,
    ``,
    `- **Verdict:** ${sim.verdict}`,
    `- **Runway:** ${runwayText}`,
    `- **Profitability Milestone:** ${profText}`,
    `- **24-Month Survival Probability (500 Monte Carlo trials):** ${mc.survivalProbPct}%`,
    `- **Gross Margin:** ${sim.grossMarginPct}% (ARPU $${p.arpu} vs. COGS/User $${p.cogsPerUser})`,
    `- **Unit Economics:** LTV $${sim.ltv.toLocaleString()} · CAC $${p.cac.toLocaleString()} · LTV:CAC ${sim.ltvCacRatio}x · Payback ${sim.cacPaybackMonths} mo`,
    `- **Projected ARR:** Month 12 $${sim.arrMonth12.toLocaleString()} → Month 24 $${sim.arrMonth24.toLocaleString()}`,
    `- **Month-24 Cash Band (P10 / P50 / P90):** $${mc.p10[24].toLocaleString()} / $${mc.p50[24].toLocaleString()} / $${mc.p90[24].toLocaleString()}`,
  ].join('\n');
}
