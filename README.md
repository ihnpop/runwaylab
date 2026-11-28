# RunwayLab

> **Startup Cash Runway, Default Alive/Dead & 500-Trial Monte Carlo Stress-Test Workbench**  
> Built for **Silicon Valley Buildathon 2026**

[![Live App](https://img.shields.io/badge/Live_Demo-GitHub_Pages-15803D?style=flat-square)](https://ihnpop.github.io/runwaylab/)
[![Video Demo](https://img.shields.io/badge/YouTube-Demo_Video-DC2626?style=flat-square)](https://youtu.be/mTocCKrGt-c)
[![License](https://img.shields.io/badge/License-MIT-B45309?style=flat-square)](./LICENSE)

![RunwayLab Cover](./docs/cover.png)

---

## Problem & Builder Motivation
Early founders, indie hackers, and student SaaS teams routinely rely on fragile spreadsheets that hide cash cliffs—omitting per-user LLM/API inference COGS, monthly logo churn compounding, hiring step-functions, and upfront annual-billing working capital.

**RunwayLab** is a zero-server, 100% browser-private financial workbench that lets builders stress-test their operating model in seconds:
- **Paul Graham Default Alive / Default Dead Verdict:** Interpolates exact fractional zero-cash cliff month and profitability crossover month across a 24-month horizon.
- **500-Trial Seeded Monte Carlo Fan Chart:** Uses a deterministic Mulberry32 PRNG to perturb churn (`±35%`), MoM growth (`±32%`), and per-user LLM/infra COGS (`±25%`), plotting P10 (Bear), P50 (Median), and P90 (Bull) cash bands live in responsive SVG.
- **One-Click Survival Levers:** Test `-40% LLM COGS`, `+Annual Billing`, `Delay Hire +6m`, or `Run Full Survival Playbook` to watch a `DEFAULT DEAD` seed startup flip to `DEFAULT ALIVE` with exact before/after delta metrics.
- **Unit Economics & Exports:** Computes Gross Margin %, Customer LTV (with 0%-churn division-by-zero floor), `LTV:CAC`, CAC Payback Months, 12m Burn Multiple, plus one-click `.csv` 24-month cashflow and `.md` Investor Snapshot export.

## Design & Testing Iterations
1. **Iteration 1 (Core Cashflow Engine):** Built the deterministic 24-month cohort & cashflow loop (`js/sim-engine.js`) with linear zero-cash cliff interpolation.
2. **Iteration 2 (Edge-Case Hardening):** Discovered during unit testing that `0%` monthly churn caused `Infinity` LTV and `NaN` in exports; added a `0.5%/mo` effective churn floor and deterministic Mulberry32 seeding so Monte Carlo trials are 100% reproducible across browser sessions.
3. **Iteration 3 (Visual & UX Polish):** Added the custom SVG P10–P90 fan chart with profitability and zero-cash callout pins, live before/after delta banner when toggling survival levers, and a dark ledger theme verified with headless Chromium CDP QA (`0` runtime exceptions).

## Run Locally & Test
```bash
node --test tests/runwaylab.test.mjs
python -m http.server 8099
```
