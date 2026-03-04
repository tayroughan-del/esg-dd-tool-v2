import { useState, useEffect, useRef } from "react";
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RTooltip } from "recharts";

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
const EPC_ORDER = ["A","B","C","D","E","F","G"];
const BREEAM_ORDER = ["None","Pass","Good","Very Good","Excellent","Outstanding"];
const EPC_COSTS = {
  "G→F":{low:40,mid:65,high:90},"F→E":{low:65,mid:95,high:130},"E→D":{low:90,mid:140,high:200},
  "D→C":{low:180,mid:280,high:420},"C→B":{low:300,mid:450,high:650},"B→A":{low:400,mid:580,high:800},
};
const BREEAM_COSTS = {
  "None→Pass":{low:20,mid:40,high:70},"Pass→Good":{low:30,mid:55,high:85},"Good→Very Good":{low:55,mid:100,high:160},
  "Very Good→Excellent":{low:120,mid:220,high:380},"Excellent→Outstanding":{low:600,mid:950,high:1400},
  "None→Good":{low:50,mid:90,high:140},"None→Very Good":{low:90,mid:155,high:230},
  "None→Excellent":{low:200,mid:350,high:550},"None→Outstanding":{low:700,mid:1050,high:1500},
};
const GRESB_ASSET_TYPES = ["Office","Retail","Industrial / Logistics","Residential / BTR","Hotel / Lodging","Healthcare","Data Centre","Mixed Use / Diversified","Other"];
const GRESB_MARKETS = ["Benelux","CEE (Central & Eastern Europe)","France","Germany","Ireland","Nordics","Southern Europe","Spain","Switzerland","UK","Pan-European","Other Europe"];
const DATA_PLATFORMS = ["Deepki","Measurabl","SIERA (EVORA)","Yardi Elevate","JLL Hank","Siemens Desigo","Manual meter reads","Other platform","No data available"];

// Data quality tiers — per CRREM Reference Guide & document architecture
const DQ_TIERS = {
  MEASURED: {label:"MEASURED",desc:"Metered / third-party assured",bg:"#d1fae5",c:"#065f46"},
  DECLARED: {label:"DECLARED",desc:"Seller-provided, unverified",bg:"#ede9fe",c:"#5b21b6"},
  MODELLED: {label:"MODELLED",desc:"Engineering model / EPC-derived",bg:"#fef3c7",c:"#92400e"},
  PROXY:    {label:"PROXY",desc:"Benchmark estimate",bg:"#f3e8ff",c:"#7c3aed"},
  UNKNOWN:  {label:"UNKNOWN",desc:"No data",bg:"#f1f5f9",c:"#6b7280"},
};

// CRREM country → typical office carbon intensity (kgCO2e/m²/yr, proxy 2024)
// Source: CRREM v2 pathways dataset (44 countries)
const CRREM_COUNTRY_INTENSITY = {
  "UK":30,"France":28,"Germany":42,"Netherlands":35,"Belgium":38,"Sweden":15,
  "Spain":45,"Italy":48,"Ireland":35,"Denmark":22,"Finland":18,"Norway":8,
  "Poland":75,"Czech Republic":68,"Austria":40,"Switzerland":32,"Portugal":42,
  "Romania":70,"Hungary":65,"Luxembourg":30,"Other":45,
};

// TNFD hazard categories — Appendix A EU Taxonomy + TNFD LEAP
const TNFD_HAZARDS = {
  temperature: ["Heat stress","Cold wave/frost","Permafrost thawing","Changing temperature"],
  water:       ["Flood (fluvial/pluvial/coastal)","Water stress","Drought","Sea level rise","Precipitation variability"],
  wind:        ["Storm/cyclone","Tornado","Wind pattern change"],
  solidmass:   ["Landslide","Subsidence","Soil erosion","Avalanche"],
  ecological:  ["Habitat loss proximity","Protected area sensitivity","Invasive species risk","Pollinator dependency"],
};

// Green premium evidence — JLL/CBRE/MSCI studies
const GREEN_PREMIUMS = {
  rent:   {low:2,mid:6,high:12,source:"JLL London BREEAM analysis; CBRE academic review"},
  capval: {low:3,mid:8,high:18,source:"MSCI/IPF European certified vs uncertified"},
  exitYield:{low:-5,mid:-15,high:-30,source:"Yield compression basis points — green certified"},
};

// EU Taxonomy top-15% PED benchmark lookup table (kWh/m²/yr operational PED)
// Below this value = top 15% of national stock. Required by EC Commission Notice C/2023/267.
// PROXY VALUES — investment-grade assessment requires commissioned national study.
const TOP15_PED = {
  "UK":          {res:100,nonRes:120,source:"MHCLG EPC Open Data; UKGBC (NOT EU Taxonomy — indicative only)"},
  "France":      {res:90, nonRes:110,source:"ADEME national building stock analysis 2022"},
  "Germany":     {res:85, nonRes:105,source:"BBSR Federal Institute; dena building stock report"},
  "Netherlands": {res:80, nonRes:100,source:"RVO Netherlands Energy Survey 2023"},
  "Belgium":     {res:100,nonRes:115,source:"VEKA/SPW regional benchmarks"},
  "Sweden":      {res:70, nonRes:90, source:"SVEBY/Energimyndigheten benchmarks 2022"},
  "Spain":       {res:110,nonRes:130,source:"IDAE national building census"},
  "Italy":       {res:115,nonRes:135,source:"ENEA National Energy Atlas (SIPGATE)"},
  "Ireland":     {res:95, nonRes:115,source:"SEAI National Building Energy Ratings 2023"},
  "Denmark":     {res:65, nonRes:85, source:"Energistyrelsen building statistics"},
  "Finland":     {res:60, nonRes:80, source:"Statistics Finland building energy consumption"},
  "Norway":      {res:55, nonRes:75, source:"Enova national energy survey"},
  "Poland":      {res:140,nonRes:175,source:"KOBIZE / Polish Building Research Institute (indicative)"},
  "Czech Republic":{res:130,nonRes:160,source:"MPO Czech energy statistics (indicative)"},
  "Austria":     {res:90, nonRes:110,source:"Österreichische Energieagentur reports"},
  "Switzerland": {res:80, nonRes:100,source:"Bundesamt für Energie (SFOE)"},
  "Portugal":    {res:105,nonRes:125,source:"ADENE national EPC database"},
  "Romania":     {res:165,nonRes:195,source:"INCD URBAN-INCERC (estimated)"},
  "Pan-European":{res:110,nonRes:130,source:"JRC/EU Building Stock Observatory weighted average — use country-specific"},
  "Other":       {res:120,nonRes:145,source:"REPRESENTATIVE ESTIMATE — commission national study for investment-grade use"},
};

// BREEAM In-Use certificate validity (v5/v6 scheme documentation — BRE)
const BREEAM_CERT_VALIDITY_YRS = 3;

// Market landscape — competitors per research document
const MARKET_LANDSCAPE = [
  {name:"Deepki",focus:"ESG data management / portfolio monitoring",scale:"Multi-trillion AUM",gap:"Portfolio-level data platform — not a deal-speed pre-transaction IC tool. Acquisition scoping not core.",url:"deepki.com"},
  {name:"Measurabl",focus:"ESG reporting & data management",scale:"Billions sq ft managed",gap:"Reporting focus. No fund-policy-driven acquisition scoping router or regulatory engine stack.",url:"measurabl.com"},
  {name:"SIERA (EVORA Global)",focus:"Sustainability data management",scale:"European institutional focus",gap:"Operational portfolio tool. No blueprint → asset scoping → IC memo workflow.",url:"evoraglobal.com/siera"},
  {name:"Climate X Spectra",focus:"Physical climate risk analytics",scale:"Millions of assets",gap:"Physical risk only. No EU Taxonomy, CRREM, MEES or financial translation layer.",url:"climate-x.com"},
  {name:"JLL Hank",focus:"Building intelligence / operational data",scale:"Large institutional portfolios",gap:"Operational analytics. Not a pre-transaction regulatory DD engine.",url:"jll.com"},
];

const C = {
  bg: "#ffffff", bg2: "#f8f5ff", bg3: "#f0ebff",
  border: "#ddd5f5", border2: "#7c3aed",
  text: "#120c22", muted: "#7c6fa0", dim: "#9b7de0",
  cyan: "#7c3aed", green: "#059669", amber: "#d97706", red: "#dc2626", orange: "#ea580c",
};

const inp = {background:C.bg3,border:`1px solid ${C.border2}50`,color:C.text,borderRadius:5,padding:"8px 12px",fontSize:13,outline:"none",width:"100%",fontFamily:"'DM Mono',monospace"};
const sel = {background:C.bg3,border:`1px solid ${C.border2}50`,color:C.text,borderRadius:5,padding:"8px 12px",fontSize:13,outline:"none",width:"100%",cursor:"pointer",appearance:"none"};
const lbl = {display:"block",fontSize:10,fontWeight:500,color:C.muted,marginBottom:5,textTransform:"uppercase",letterSpacing:"0.08em"};

const fmt = (v, c="£") => {
  if (!v && v !== 0) return "—";
  if (v >= 1e9) return `${c}${(v/1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${c}${(v/1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${c}${(v/1e3).toFixed(0)}K`;
  return `${c}${Math.round(v).toLocaleString()}`;
};
const sym = (c) => c === "EUR" ? "€" : "£";

function estimateEPC(asset) {
  const yr = parseInt(asset.constructionYear) || 1990;
  if (yr < 1970) return "F"; if (yr < 1985) return "E";
  if (yr < 2000) return "D"; if (yr < 2018) return "C"; return "C";
}

// ─── EU TAXONOMY ─────────────────────────────────────────────────────────────
// Source: Commission Delegated Regulation (EU) 2021/2139, Annex I, Section 7.7
// + EC Commission Notice FAQ (C/2023/267) + INREV Dec 2024 guidance
//
// IMPORTANT JURISDICTIONAL NOTE:
// EU Taxonomy is an EU regulation. UK assets are NOT subject to EU Taxonomy
// post-Brexit. UK has its own taxonomy in development but it is not yet
// finalised or mandatory. UK assets can only be reported as "Not Applicable".
//
// ACTIVITY 7.7 STRUCTURE:
// Alignment requires: (1) Substantial Contribution [CCM OR CCA] + (2) DNSH +
// (3) Minimum Safeguards.
//
// ── CCM PATHWAY (most common for acquisitions) ──
// Substantial Contribution:
//   PRE-31/12/2020: EPC A  OR  top 15% national/regional stock by PED
//     + Non-residential with HVAC output >290kW: must have BMS / EPC contract
//   POST-31/12/2020: PED ≥10% below national NZEB threshold
//     + If GFA >5,000m²: thermal integrity test + GWP lifecycle disclosure
//     + HVAC >290kW: BMS / EPC contract
// DNSH (CCM track): ONLY DNSH to Climate Change Adaptation is specified.
//   Criteria 3–6 (water, circular economy, pollution, biodiversity) are NOT
//   specified as DNSH criteria for Activity 7.7. (INREV Dec 2024, fn.3)
//
// ── CCA PATHWAY (alternative) ──
// Substantial Contribution: full physical climate risk assessment + adaptation
//   solutions implemented for all material hazards.
// DNSH (CCA track): DNSH to CCM — pre-2020 must meet EPC C or top 30%;
//   post-2020 PED ≤ NZEB threshold.
//
// ── ELIGIBILITY vs ALIGNMENT ──
// Eligible = activity description matches Section 7.7 (all RE acquisitions)
// Aligned = SC + DNSH + Minimum Safeguards all met
//
function euTaxScreen(asset, fund) {
  const isUK = fund.geographies === "UK";
  const effEPC = asset.epcRating === "Unknown" ? estimateEPC(asset) : asset.epcRating;
  const epcIdx = EPC_ORDER.indexOf(effEPC);
  const yr = parseInt(asset.constructionYear) || 1990;
  const isPost2020 = yr > 2020;
  const gia = parseFloat(asset.gia) || 0;
  const epcConfirmed = asset.epcRating !== "Unknown";

  // ── SUBSTANTIAL CONTRIBUTION (CCM track) ──────────────────────────────────

  // SC1: Energy performance gate
  // Pre-2020: EPC A OR top 15% PED.  Post-2020: PED ≥10% below NZEB.
  // EPC B does NOT satisfy the pre-2020 threshold — only EPC A qualifies.
  let sc1Met, sc1Conf, sc1Detail, sc1Req;
  if (isPost2020) {
    sc1Req = "PED ≥10% below national NZEB threshold (built after 31/12/2020)";
    sc1Met = null; // NZEB threshold is national — cannot determine from EPC letter alone
    sc1Conf = "Requires Assessment";
    sc1Detail = "Post-2020 building. NZEB threshold is country-specific. Commission energy modeller to confirm PED vs national NZEB -10% requirement. An 'as-built' EPC should be available.";
  } else {
    sc1Req = "EPC A (national EPC class A) OR top 15% national/regional building stock by operational PED";
    const epcA = epcIdx === 0; // EPC A only — not B
    sc1Met = epcA ? true : false;
    sc1Conf = epcConfirmed ? "High" : "Estimated";
    if (epcA) {
      sc1Detail = "EPC A confirmed — meets the SC threshold for CCM pathway.";
    } else if (epcIdx === 1) {
      sc1Detail = "EPC B does NOT satisfy Section 7.7 SC. Must demonstrate top 15% PED via a technical study (e.g. JLL, CBRE, national authority benchmarks). EPC B alone is insufficient.";
    } else {
      sc1Detail = `EPC ${effEPC} — does not meet EPC A threshold. Top 15% PED pathway requires a commissioned national PED benchmark study. Upgrade to EPC A is the more reliable route.`;
    }
  }

  // SC2: HVAC monitoring (non-residential, HVAC output >290kW)
  // Required: BMS in accordance with EPBD Art.14(4)/15(4), or Energy Performance Contract
  const isNonResi = !["Residential / BTR"].includes(asset.assetType);
  const largeBuilding = gia > 2000; // proxy for likely >290kW HVAC — exact threshold requires M&E survey
  let sc2Met, sc2Conf, sc2Detail;
  if (!isNonResi) {
    sc2Met = true; sc2Conf = "N/A"; sc2Detail = "Residential — HVAC monitoring criterion applies to non-residential only.";
  } else if (!isPost2020 && largeBuilding) {
    const bmsOk = asset.bmsAge !== "Unknown" && parseInt(asset.bmsAge||"99") <= 15;
    sc2Met = bmsOk ? true : null;
    sc2Conf = asset.bmsAge !== "Unknown" ? "Medium" : "Requires Verification";
    sc2Detail = bmsOk
      ? `BMS present (${asset.bmsAge} yrs old) — likely satisfies EPBD Art.14/15 monitoring requirement. Confirm BMS is Art.14(4) compliant.`
      : "Non-residential building >2,000m² likely has HVAC >290kW. Must confirm BMS or Energy Performance Contract in data room. This is a mandatory SC criterion per Section 7.7.";
  } else {
    sc2Met = true; sc2Conf = "Low risk"; sc2Detail = "Smaller building or post-2020 — HVAC monitoring requirement lower risk. Verify if HVAC output exceeds 290kW.";
  }

  // SC3: Post-2020 additional requirements (>5,000m²)
  let sc3 = null;
  if (isPost2020 && gia > 5000) {
    sc3 = {
      c: "GWP & Thermal Integrity (post-2020, >5,000m²)",
      r: "Thermal integrity testing on completion + GWP lifecycle calculation disclosed per Appendix A",
      met: null, conf: "Requires Data",
      d: "Post-2020 building >5,000m². Request thermal integrity test report and GWP calculation from vendor. These are mandatory SC disclosures under Section 7.7."
    };
  }

  // ── DNSH (CCM TRACK) ──────────────────────────────────────────────────────
  // Section 7.7 specifies ONLY ONE DNSH criterion when pursuing CCM:
  // DNSH to Climate Change Adaptation (Appendix A assessment).
  // DNSH criteria 3–6 (water, circular economy, pollution, biodiversity) are
  // NOT specified for Activity 7.7. (Commission Delegated Reg 2021/2139;
  // confirmed in INREV Dec 2024 guidance footnote 3.)

  const physRiskScreened = asset.floodRisk !== "Unknown" || asset.overheatRisk !== "Unknown";
  const physRiskHigh = [asset.floodRisk, asset.overheatRisk].some(r => r?.includes("High") || r === "High");
  const hasBMSOrData = asset.bmsAge !== "Unknown" && parseInt(asset.bmsAge||"99") <= 15;

  const dnshCCA = {
    c: "DNSH — Climate Change Adaptation",
    r: "Physical climate risk & vulnerability assessment covering all material hazard categories (Appendix A). Adaptation solutions implemented within 5 years.",
    met: physRiskScreened && !physRiskHigh ? null : null, // Always null — requires formal assessment
    conf: physRiskScreened ? "Partial — formal assessment required" : "Requires Assessment",
    d: physRiskScreened
      ? "Physical risk screening undertaken. A formal climate risk assessment per Appendix A (covering all IPCC hazard categories) is required for full DNSH compliance. Adaptation plan must be in place or committed within 5 years."
      : "No physical risk data. A formal climate risk and vulnerability assessment covering all material hazard categories is mandatory. Without this, DNSH to CCA cannot be demonstrated — taxonomy alignment is blocked."
  };

  // ── CCA DNSH (when CCM is primary): also check fossil fuel use ─────────────
  const fossilFuelBuilding = asset.heatingSystem === "Gas Boiler" || asset.heatingSystem === "Oil";
  // Note: fossil fuel use does NOT automatically disqualify CCM track per 7.7,
  // but it is flagged under the CCA track's DNSH to CCM.

  // ── OVERALL ELIGIBILITY AND ALIGNMENT ────────────────────────────────────
  // Eligible: all real estate acquisitions are 7.7-eligible (NACE L68.1/L68.2)
  const overallEligible = !isUK; // UK assets: EU Taxonomy not applicable

  // Aligned requires:
  // 1. SC met (EPC A confirmed, or post-2020 NZEB demonstrated)
  // 2. DNSH to CCA met (formal assessment + adaptation plan)
  // 3. Minimum safeguards (corporate-level — assumed met if no flags)
  const scMet = sc1Met === true && sc2Met === true;
  // DNSH CCA is always 'requires assessment' — alignment cannot be confirmed without it
  const overallAligned = scMet && physRiskScreened && !physRiskHigh;

  // Confidence score
  let conf = 30; // baseline — taxonomy always requires formal work
  if (epcConfirmed) conf += 20;
  if (epcIdx === 0) conf += 15; // EPC A confirmed
  if (physRiskScreened) conf += 15;
  if (asset.bmsAge !== "Unknown") conf += 10;
  conf = Math.min(conf, 85); // cap — formal assessment always needed

  // Build criteria array for UI display
  const criteria = [
    {
      c: isPost2020 ? "SC — Primary Energy Demand (post-2020 NZEB)" : "SC — EPC A / Top 15% PED (pre-2020)",
      r: sc1Req, met: sc1Met, conf: sc1Conf, d: sc1Detail, tag: "Substantial Contribution"
    },
    {
      c: "SC — HVAC Energy Performance Monitoring",
      r: "Non-residential with HVAC >290kW: BMS (EPBD Art.14/15) or Energy Performance Contract",
      met: sc2Met, conf: sc2Conf, d: sc2Detail, tag: "Substantial Contribution"
    },
    ...(sc3 ? [{...sc3, tag:"Substantial Contribution"}] : []),
    {
      ...dnshCCA, tag: "DNSH"
    },
    {
      c: "Minimum Safeguards",
      r: "OECD MNE Guidelines + UN Guiding Principles: human rights, anti-corruption, tax, fair competition",
      met: null, conf: "Corporate-level assessment",
      d: "Minimum safeguards are assessed at the fund manager / corporate entity level — not asset-by-asset. Confirm fund manager has UNGP-aligned due diligence policy and no material controversies.",
      tag: "Min. Safeguards"
    },
  ];

  // ── CCA ALTERNATIVE PATHWAY NOTE ─────────────────────────────────────────
  // If CCM threshold cannot be met (e.g. EPC B, no top-15% evidence),
  // the CCA pathway may be available if a full physical risk assessment and
  // adaptation plan is in place — with DNSH to CCM requiring EPC C or top 30%.
  const ccaPathwayAvailable = epcIdx <= 2; // EPC A/B/C — CCA DNSH to CCM met
  const ccaNote = ccaPathwayAvailable
    ? `CCA alternative pathway: Asset at EPC ${effEPC} may qualify via the Climate Change Adaptation objective if a full physical risk & vulnerability assessment is commissioned and adaptation solutions implemented. DNSH to CCM on CCA track requires EPC C or top 30% PED — ${effEPC <= "C" ? "this asset qualifies" : "upgrade required"}.`
    : `CCA alternative pathway: EPC ${effEPC} does not satisfy the CCA track's DNSH to CCM requirement (min. EPC C or top 30% PED). CCM pathway with upgrade to EPC A is the viable route.`;

  return {
    criteria,
    overallEligible,
    overallAligned,
    scMet,
    conf,
    isUK,
    isPost2020,
    ccaPathwayAvailable,
    ccaNote,
    fossilFuelBuilding,
    keyGap: !epcConfirmed ? "EPC not confirmed — alignment cannot be assessed" :
             epcIdx > 0 && !isPost2020 ? `EPC ${effEPC}: top 15% PED study needed, or upgrade to EPC A` :
             "Physical risk assessment required to complete DNSH to CCA"
  };
}

// ─── EPBD RISK ────────────────────────────────────────────────────────────────
function epbdRisk(asset, fund) {
  const effEPC = asset.epcRating === "Unknown" ? estimateEPC(asset) : asset.epcRating;
  const epcIdx = EPC_ORDER.indexOf(effEPC);
  const yr = parseInt(asset.constructionYear) || 1990;
  const risks = []; let riskLevel = "LOW";
  if (epcIdx >= 5) {
    riskLevel = "CRITICAL";
    risks.push({risk:"EPBD Worst-Performing Obligation",detail:"EPC F/G — bottom ~15% of stock. Mandatory renovation by 2030 for non-residential. Potential unlettability without compliance.",level:"Critical",year:2030});
  } else if (epcIdx >= 4) {
    riskLevel = "HIGH";
    risks.push({risk:"EPBD Renovation Obligation (2033)",detail:"EPC E — worst-performing 26% cohort. EPBD requires renovation to minimum standard by 2033.",level:"High",year:2033});
  }
  if (epcIdx > 1) risks.push({risk:"EPBD Zero-Emission Building Standard",detail:"Assets below EPC B face escalating capex pressure through the 2030s.",level:epcIdx>3?"High":"Medium",year:2030});
  if (yr < 1980) risks.push({risk:"EPBD Deep Renovation Risk",detail:"Pre-1980 buildings typically require deep renovation. Heritage constraints may increase cost.",level:"Medium",year:2035});
  if (epcIdx >= 3) risks.push({risk:"EPC Disclosure & Lending Restrictions",detail:"EPBD strengthens EPC disclosure on sale/letting. Green lending increasingly excludes below EPC C.",level:epcIdx>=4?"High":"Medium",year:2027});
  const note = fund.geographies === "UK" ? "UK not subject to EPBD post-Brexit, but MEES trajectory mirrors obligations." : "EPBD applies across EU member states.";
  return { risks, riskLevel, note };
}

// ─── TNFD LEAP ENGINE ────────────────────────────────────────────────────────
// Source: TNFD Recommendations v1.0 (Sept 2023) + LEAP approach guidance
// Stages: Locate → Evaluate → Assess → Prepare
// For real assets: desktop screening grade — flags for assessment-grade follow-up
function tnfdLeap(asset, fund) {
  const floodH = [asset.floodRisk].some(r => r?.includes("High") || r?.includes("Very"));
  const overheatH = asset.overheatRisk === "High";
  const waterH = asset.waterStress === "High";
  const subsidenceH = asset.subsidenceRisk?.includes("High");

  // ── LOCATE: identify which hazards are potentially material ──────────────
  const locateHazards = [];
  if (floodH || asset.floodRisk?.includes("Medium")) locateHazards.push({h:"Flood (fluvial/pluvial/coastal)",cat:"Water",priority:floodH?"High":"Medium"});
  if (overheatH || asset.overheatRisk==="Medium") locateHazards.push({h:"Heat stress / overheating",cat:"Temperature",priority:overheatH?"High":"Medium"});
  if (waterH || asset.waterStress==="Medium") locateHazards.push({h:"Water stress / drought",cat:"Water",priority:waterH?"High":"Medium"});
  if (subsidenceH) locateHazards.push({h:"Subsidence / ground movement",cat:"Solid mass",priority:"High"});
  // Default hazards always worth screening
  locateHazards.push({h:"Sea level rise (long-term)",cat:"Water",priority:"Screening"});
  locateHazards.push({h:"Wildfire",cat:"Temperature",priority:"Screening"});
  locateHazards.push({h:"Storm / high winds",cat:"Wind",priority:"Screening"});

  const materialHazards = locateHazards.filter(h=>h.priority==="High");

  // ── EVALUATE: nature dependencies & impacts ──────────────────────────────
  // Real estate dependencies on nature: water, land, climate stability
  const dependencies = [
    {dep:"Freshwater provisioning",relevance:"High",basis:"HVAC / occupant wellbeing / fire suppression"},
    {dep:"Climate regulation",relevance:"High",basis:"Ambient temperature — overheating and cooling load"},
    {dep:"Soil stabilisation",relevance:subsidenceH?"High":"Medium",basis:"Structural foundation integrity"},
    {dep:"Pollinator/biodiversity",relevance:["Residential / BTR","Other"].includes(asset.assetType)?"Medium":"Low",basis:"Green space / amenity value"},
  ];
  const impacts = [
    {imp:"Land use / soil sealing",mag:"Medium",basis:"Building footprint — depends on greenfield vs brownfield"},
    {imp:"Water abstraction / runoff",mag:asset.assetType==="Data Centre"?"High":"Medium",basis:"Cooling / stormwater discharge"},
    {imp:"Light and noise pollution",mag:"Low",basis:"Operational — management mitigation available"},
  ];

  // ── ASSESS: materiality determination ────────────────────────────────────
  const highRiskCount = materialHazards.length;
  const rag = highRiskCount >= 2 ? "AMBER" : highRiskCount === 1 ? "AMBER" : "GREEN";
  const ragColor = rag === "GREEN" ? C.green : rag === "AMBER" ? C.amber : C.red;

  // ── PREPARE: recommended actions ─────────────────────────────────────────
  const actions = [];
  if (materialHazards.length > 0) actions.push("Commission site-specific climate risk assessment covering IPCC hazard categories");
  if (floodH) actions.push("Obtain specialist flood risk assessment; check insurance availability and premium trajectory");
  if (overheatH) actions.push("Commission overheating assessment per CIBSE TM52/TM59; model passive/active cooling needs");
  if (waterH) actions.push("Assess water efficiency and drainage capacity; review utility resilience for water-stressed region");
  actions.push("Confirm site is not within/adjacent to Natura 2000 or SSSI designated area");
  actions.push("Request ecological desktop review (Phase 1 Habitat Survey if any green/brown areas)");
  if (["Residential / BTR","Mixed Use / Diversified"].includes(asset.assetType)) {
    actions.push("Assess green space quality — amenity value and nature-based solution potential");
  }
  const natureObjective = fund.naturalObjective === "Yes";
  if (natureObjective) {
    actions.push("Full TNFD LEAP assessment required — fund has explicit nature/biodiversity objective");
    actions.push("Map asset to ENCORE framework nature dependencies and impacts");
  }

  // Data quality
  const physDataPresent = asset.floodRisk !== "Unknown" || asset.overheatRisk !== "Unknown";
  const dq = physDataPresent ? (asset.physRiskProvider !== "None / desktop" ? "DECLARED" : "MODELLED") : "UNKNOWN";

  return {
    locate: locateHazards,
    evaluate: {dependencies, impacts},
    materialHazards,
    rag,
    ragColor,
    actions,
    natureObjective,
    dq,
    screening: "Desktop screening grade — not assessment grade. Site-specific study required for investment-grade nature risk assessment.",
    source: "TNFD Recommendations v1.0 (Sept 2023) + EU Taxonomy Appendix A hazard list",
  };
}

// ─── UK MEES ENGINE ──────────────────────────────────────────────────────────
// Source: The Energy Efficiency (Private Rented Property) Regulations 2015
// + MHCLG non-domestic guidance (updated 2023)
// From 1 April 2023: non-domestic landlords MUST have min EPC E to let.
// This applies to ENGLAND & WALES only. Scotland has separate regulations.
function ukMeesEngine(asset, fund) {
  const isUK = fund.geographies === "UK";
  const effEPC = asset.epcRating === "Unknown" ? estimateEPC(asset) : asset.epcRating;
  const epcIdx = EPC_ORDER.indexOf(effEPC);
  const leaseType = asset.leaseType || "Unknown";
  const isResi = asset.assetType === "Residential / BTR";

  if (!isUK) return {applies:false, reason:"Asset not in UK — MEES does not apply (EU EPBD applies instead)"};
  if (isResi) return {applies:true, isResi:true, reason:"Residential MEES: EPC E from 2020 (existing tenancies). Domestic regime — different from commercial.", status:"SEPARATE_REGIME"};

  // Non-domestic MEES
  const meesFloor = "E"; // EPC E from 1 April 2023 — current legal minimum
  const meesFloorIdx = EPC_ORDER.indexOf(meesFloor);
  const compliant = epcIdx <= meesFloorIdx;

  // Future trajectory (proposed — not yet law as of 2026)
  const trajectory = [
    {year:2023,floor:"E",law:true,notes:"Current legal minimum — in force from 1 April 2023"},
    {year:2027,floor:"D",law:false,notes:"Proposed consultation — not yet enacted"},
    {year:2030,floor:"C",law:false,notes:"Proposed long-term trajectory — subject to consultation"},
  ];

  // Exemptions (material for DD)
  const exemptions = [
    "All relevant improvements made (7-year payback test met)",
    "High cost exemption (>5% of property value)",
    "Third party consent refused (planning, listed building)",
    "Temporary exemption (recent landlord — 6 months)",
    "Devaluation exemption (registered valuer confirms)",
  ];

  // Capex to MEES E (if not compliant)
  let meesCapex = null;
  if (!compliant && epcIdx > meesFloorIdx) {
    const gia = parseFloat(asset.gia) || 1000;
    let lo=0,mi=0,hi=0;
    for (let i = epcIdx; i > meesFloorIdx; i--) {
      const k = `${EPC_ORDER[i]}→${EPC_ORDER[i-1]}`;
      if (EPC_COSTS[k]) { lo+=EPC_COSTS[k].low*gia; mi+=EPC_COSTS[k].mid*gia; hi+=EPC_COSTS[k].high*gia; }
    }
    meesCapex = {lo,mi,hi};
  }

  return {
    applies:true,
    isResi:false,
    currentFloor:meesFloor,
    effEPC,
    compliant,
    status: !asset.epcRating || asset.epcRating==="Unknown" ? "UNKNOWN — EPC data required" :
            compliant ? "COMPLIANT" : "NON-COMPLIANT — lettings at risk",
    statusColor: !asset.epcRating || asset.epcRating==="Unknown" ? C.amber :
                 compliant ? C.green : C.red,
    trajectory,
    exemptions,
    meesCapex,
    epcDataSource: asset.epcRating !== "Unknown" ? "DECLARED" : "UNKNOWN — query EPC Open Data (epc.opendatacommunities.org) by address/UPRN",
    uprn: asset.uprn || null,
    urgency: !compliant ? "CRITICAL — asset may be unlettable from exchange if EPC not confirmed" :
             epcIdx >= 3 ? "MEDIUM — compliant now but proposed MEES trajectory to EPC C by 2030 requires upgrade plan" :
             "LOW — MEES compliant with headroom",
    source:"The Energy Efficiency (Private Rented Property) Regs 2015 + MHCLG guidance (April 2023)",
  };
}
function runAssessment(fund, asset, financial) {
  const R = {
    confidence:0, confBreakdown:[], actions:[], totalCost:{low:0,mid:0,high:0},
    alignment:0, ragDecision:"CONDITIONAL", ragLabel:"CONDITIONAL", ragColor:C.amber,
    dimScores:[], discount:0, strandingYear:null, strandingRisk:"",
    risks:[], opps:[], euTax:null, epbd:null, physRiskLevel:"Unknown", fundImpact:{},
    tnfd:null, mees:null, cvar:null, greenPremium:null, dqProfile:{}, verificationChecklist:[],
    enginesRun:[], scopingLog:[],
  };

  // ── DATA QUALITY PROFILE ────────────────────────────────────────────────
  // MEASURED/DECLARED/MODELLED/PROXY/UNKNOWN — per CRREM & document architecture
  const hasActualEnergy = asset.dataSource && asset.dataSource !== "No data available" && asset.carbonIntensity;
  R.dqProfile = {
    epc:       asset.epcRating !== "Unknown" ? "DECLARED" : "UNKNOWN",
    energy:    hasActualEnergy ? "MEASURED" : (asset.carbonIntensity ? "DECLARED" : "MODELLED"),
    floorArea: asset.gia ? "DECLARED" : "PROXY",
    certDate:  asset.certDate ? "DECLARED" : "UNKNOWN",
    physRisk:  asset.physRiskProvider !== "None / desktop" && asset.floodRisk !== "Unknown" ? "DECLARED" : asset.floodRisk !== "Unknown" ? "MODELLED" : "UNKNOWN",
    occupancy: asset.occupancy ? "DECLARED" : "UNKNOWN",
    country:   asset.country ? "DECLARED" : "PROXY",
  };

  // ── CONFIDENCE (upgraded) ───────────────────────────────────────────────
  let cs = 0, ms = 0;
  const add = (l,w,h,dq="confirmed") => { ms+=w; cs+=h?w:0; R.confBreakdown.push({label:l,status:h?dq:"estimated"}); };
  add("EPC Rating",20,asset.epcRating!=="Unknown", R.dqProfile.epc);
  add("Construction Year",10,!!asset.constructionYear);
  add("Floor Area (GIA)",10,!!asset.gia, R.dqProfile.floorArea);
  add("Heating System",15,asset.heatingSystem!=="Unknown");
  add("Glazing",8,asset.glazingType!=="Unknown");
  add("BMS Age",10,asset.bmsAge!=="Unknown");
  add("BMS Age",10,asset.bmsAge!=="Unknown");
  add("Green Cert",8,asset.greenCert!=="Unknown");
  add("LED Lighting",5,asset.hasLED!=="Unknown");
  add("Solar PV",5,asset.hasSolarPV!=="Unknown");
  add("Energy Data",8,!!hasActualEnergy, R.dqProfile.energy);
  add("Occupancy / Vacancy",5,!!asset.occupancy);
  add("Country",4,!!asset.country);
  add("Purchase Price",5,!!financial.purchasePrice);
  add("ESG Budget",4,!!financial.esgBudget);
  R.confidence = Math.round((cs/ms)*100);

  const effEPC = asset.epcRating === "Unknown" ? estimateEPC(asset) : asset.epcRating;
  const effCert = asset.greenCert === "Unknown"
    ? (parseInt(asset.constructionYear)||1990) < 2005 ? "None" : (parseInt(asset.constructionYear)||1990) < 2015 ? "Pass" : "Good"
    : asset.greenCert;
  const gia = parseFloat(asset.gia) || 1000;
  const pp = parseFloat(financial.purchasePrice) || 0;
  const budget = parseFloat(financial.esgBudget) || 0;
  const epcIdx = EPC_ORDER.indexOf(effEPC);
  const hasEPCTarget = fund.epcTarget && fund.epcTarget !== "None / No target";
  const tEPCIdx = hasEPCTarget ? EPC_ORDER.indexOf(fund.epcTarget) : -1;

  // EPC uplift costs
  let eL=0,eM=0,eH=0;
  if (hasEPCTarget && epcIdx > tEPCIdx && tEPCIdx !== -1) {
    for (let i = epcIdx; i > tEPCIdx; i--) {
      const k = `${EPC_ORDER[i]}→${EPC_ORDER[i-1]}`;
      if (EPC_COSTS[k]) { eL+=EPC_COSTS[k].low*gia; eM+=EPC_COSTS[k].mid*gia; eH+=EPC_COSTS[k].high*gia; }
    }
    R.actions.push({cat:"EPC Compliance",desc:`Upgrade EPC ${effEPC} → ${fund.epcTarget}`,lo:eL,mi:eM,hi:eH,priority:"Critical",reg:true});
  }

  // Green cert costs
  const bIdx = BREEAM_ORDER.indexOf(effCert);
  const hasCertTarget = fund.greenCertType && fund.greenCertType !== "No Certification";
  const tBIdx = hasCertTarget ? BREEAM_ORDER.indexOf(fund.greenBuildingTarget || "Excellent") : -1;
  let bL=0,bM=0,bH=0;
  if (hasCertTarget && bIdx < tBIdx && tBIdx !== -1) {
    const k = `${effCert}→${fund.greenBuildingTarget}`;
    const fb = BREEAM_COSTS[`None→${fund.greenBuildingTarget}`] || {low:150,mid:280,high:450};
    const c = BREEAM_COSTS[k] || fb;
    bL=c.low*gia; bM=c.mid*gia; bH=c.high*gia;
    R.actions.push({cat:`${fund.greenCertType} Certification`,desc:`Achieve ${fund.greenCertType} ${fund.greenBuildingTarget} (currently ${effCert})`,lo:bL,mi:bM,hi:bH,priority:"High",reg:false});
  }

  // Component costs
  let cL=0,cM=0,cH=0;
  if (asset.heatingSystem === "Gas Boiler" && fund.netZeroYear && parseInt(fund.netZeroYear) <= 2040) {
    const lo=100*gia,mi=175*gia,hi=250*gia; cL+=lo;cM+=mi;cH+=hi;
    R.actions.push({cat:"Decarbonisation",desc:"Replace gas boiler with heat pump",lo,mi,hi,priority:"High",reg:false});
    R.risks.push("Gas boiler incompatible with net zero trajectory — electrification required");
  }
  const bmsAge = asset.bmsAge === "Unknown" ? 12 : parseInt(asset.bmsAge) || 0;
  if (bmsAge > 10) {
    const lo=20*gia,mi=40*gia,hi=65*gia; cL+=lo;cM+=mi;cH+=hi;
    R.actions.push({cat:"Smart Controls",desc:`BMS upgrade (${bmsAge} yrs old)`,lo,mi,hi,priority:bmsAge>15?"High":"Medium",reg:false});
    if (bmsAge > 15) R.risks.push("BMS end-of-life — replacement likely within holding period");
  }
  if (asset.hasLED === "No" || asset.hasLED === "Unknown") {
    const lo=15*gia,mi=28*gia,hi=45*gia; cL+=lo;cM+=mi;cH+=hi;
    R.actions.push({cat:"Energy Efficiency",desc:"LED lighting upgrade",lo,mi,hi,priority:"Medium",reg:false});
    R.opps.push("LED lighting: 2–3 yr payback, immediate energy saving");
  }
  if (asset.hasSolarPV === "No" && fund.netZeroYear) {
    const lo=80*gia*0.3,mi=140*gia*0.3,hi=200*gia*0.3; cL+=lo;cM+=mi;cH+=hi;
    R.actions.push({cat:"Renewable Energy",desc:"Rooftop solar PV",lo,mi,hi,priority:"Medium",reg:false});
    R.opps.push("Solar PV: Scope 2 reduction, green finance eligibility");
  }
  if (asset.assetType === "Data Centre") {
    R.actions.push({cat:"Data Centre PUE",desc:"PUE optimisation — cooling & UPS upgrade",lo:80*gia,mi:150*gia,hi:280*gia,priority:"High",reg:false});
    R.risks.push("Data centres face EU EED PUE reporting obligations — mandatory from 2024");
    R.opps.push("Data centres with renewable PPAs command significant green premium");
  }
  R.totalCost = {low:eL+bL+cL,mid:eM+bM+cM,high:eH+bH+cH};

  // CRREM stranding
  const hasActualData = asset.dataSource && asset.dataSource !== "No data available" && asset.carbonIntensity;
  const energyI = hasActualData ? parseFloat(asset.carbonIntensity) : ([8,18,35,55,80,110,150][epcIdx] || 55);
  if (hasActualData) R.confBreakdown.push({label:"Carbon Intensity (metered)",status:"confirmed"});
  const pyears=[2023,2025,2027,2030,2032,2035,2040,2050],pvals=[50,44,37,28,22,15,8,3];
  let sy = 2050;
  for (let i = 0; i < pvals.length; i++) { if (energyI > pvals[i]) { sy = pyears[i]; break; } }
  R.strandingYear = sy;
  const isEvergreen = fund.exitYear === "Evergreen";
  const exitYr = isEvergreen ? 2060 : parseInt(fund.exitYear) || (2025 + parseInt(financial.holdingPeriod || 7));
  R.strandingRisk = sy <= 2025 ? "STRANDED NOW" : sy < exitYr ? "HIGH" : sy < exitYr+5 ? "MEDIUM" : "LOW";
  if (R.strandingRisk === "HIGH" || R.strandingRisk === "STRANDED NOW") R.risks.push(`CRREM 1.5°C stranding risk before ${isEvergreen?"2040":exitYr} — impacts exit value`);
  else R.opps.push(`CRREM pathway aligned through ${Math.min(sy,2040)}`);

  // Physical risk
  const fm={Unknown:null,"Low — 1 in 1000yr or less":0,"Medium — 1 in 100–1000yr":1,"High — 1 in 30–100yr":2,"Very High — 1 in 30yr or more frequent":3};
  const om={Unknown:null,Low:0,Medium:1,High:2};
  const sm={Unknown:null,"Low / Not flagged":0,"Medium — monitor":1,"High — survey required":2};
  const wm={Unknown:null,Low:0,Medium:1,High:2};
  const fs=fm[asset.floodRisk]??null,os=om[asset.overheatRisk]??null,ss=sm[asset.subsidenceRisk]??null,ws=wm[asset.waterStress]??null;
  const knownRisks = [fs,os,ss,ws].filter(x=>x!==null);
  const prl = knownRisks.length===0?"Unknown":Math.max(...knownRisks)===0?"LOW":Math.max(...knownRisks)===1?"MEDIUM":"HIGH";
  const physScore = prl==="LOW"?15:prl==="MEDIUM"?9:prl==="HIGH"?3:10;
  if (fs!==null&&fs>=2) R.risks.push(`Flood risk: ${asset.floodRisk} — commission physical risk assessment`);
  if (os!==null&&os>=2) R.risks.push("High overheating risk — assess cooling strategy");
  if (prl==="Unknown") R.opps.push("Physical risk not screened — commission desktop assessment to complete DD");

  R.euTax = euTaxScreen(asset, fund);
  R.epbd = epbdRisk(asset, fund);
  R.physRiskLevel = prl;
  if (R.epbd.riskLevel === "CRITICAL" || R.epbd.riskLevel === "HIGH") R.risks.push(`EPBD: ${R.epbd.risks[0]?.risk || "renovation obligation"}`);

  // ── SCOPING ROUTER — "default off, reason on" ──────────────────────────
  // Each engine runs only if the fund blueprint or jurisdiction requires it
  R.enginesRun = [];
  const addEngine = (name, reason) => { R.enginesRun.push({name, reason}); };
  if (fund.euTaxTarget) addEngine("EU Taxonomy 7.7","Fund taxonomy alignment % target set");
  addEngine("CRREM","Net-zero / CRREM target active");
  addEngine("EPBD","EU building energy regulation — applies to all EU assets");
  if (fund.geographies === "UK") addEngine("UK MEES","UK jurisdiction — MEES is mandatory national law");
  if (fund.geographies === "UK") addEngine("UK SDR","UK-marketed fund — SDR anti-greenwashing rules apply");
  if (fund.naturalObjective === "Yes" || prl === "HIGH") addEngine("TNFD LEAP","Nature objective set OR high physical risk location");
  if (fund.greenCertType && fund.greenCertType !== "No Certification") addEngine("BREEAM In-Use","Green certification target in fund blueprint");

  // ── TNFD LEAP ──────────────────────────────────────────────────────────
  R.tnfd = tnfdLeap(asset, fund);
  if (R.tnfd.rag === "AMBER") R.risks.push("TNFD: Nature/climate hazards require formal assessment before exchange");

  // ── UK MEES ─────────────────────────────────────────────────────────────
  R.mees = ukMeesEngine(asset, fund);
  if (R.mees.applies && !R.mees.compliant && !R.mees.isResi) {
    R.risks.push(`UK MEES: EPC ${R.mees.effEPC} below minimum EPC E — lettings at risk`);
    if (R.mees.meesCapex) R.actions.push({cat:"UK MEES Compliance",desc:`Upgrade EPC ${R.mees.effEPC} → E (MEES legal minimum)`,lo:R.mees.meesCapex.lo,mi:R.mees.meesCapex.mi,hi:R.mees.meesCapex.hi,priority:"Critical",reg:true});
  }

  // ── BREEAM IN-USE STALENESS ─────────────────────────────────────────────
  // Source: BRE BREEAM In-Use scheme docs — v5/v6 cert validity = 3 years
  const certDateRaw = asset.certDate || "";
  const hasCertDate = certDateRaw && certDateRaw.length >= 4;
  const certYear = hasCertDate ? parseInt(certDateRaw.substring(0,4)) : null;
  const currentYear = 2026;
  const certAge = certYear ? currentYear - certYear : null;
  const certValid = certAge !== null && certAge <= BREEAM_CERT_VALIDITY_YRS;
  const certStale = certAge !== null && certAge > BREEAM_CERT_VALIDITY_YRS;
  R.breeamStaleness = {
    certDate: certDateRaw,
    certAge,
    certValid,
    certStale,
    validityYrs: BREEAM_CERT_VALIDITY_YRS,
    status: !hasCertDate ? "UNKNOWN — cert date not provided" :
            certStale    ? `STALE — issued ${certAge}yr ago (limit ${BREEAM_CERT_VALIDITY_YRS}yr). Re-certification required.` :
                           `VALID — issued ${certAge}yr ago (${BREEAM_CERT_VALIDITY_YRS - certAge}yr remaining)`,
    statusColor: !hasCertDate ? C.amber : certStale ? C.red : C.green,
  };
  if (certStale) R.risks.push(`BREEAM In-Use certificate STALE (${certAge}yr old) — re-certification required before claiming certification status`);

  // ── COUNTRY PED TOP-15% LOOKUP ─────────────────────────────────────────
  const assetCountry = asset.country || fund.geographies || "Pan-European";
  const ped15 = TOP15_PED[assetCountry] || TOP15_PED["Other"];
  const isResiAsset = asset.assetType === "Residential / BTR";
  const pedThreshold = isResiAsset ? ped15.res : ped15.nonRes;
  const hasPED = !!asset.pedValue; // operational PED in kWh/m²/yr if user provides it
  const pedBelowThreshold = hasPED ? parseFloat(asset.pedValue) <= pedThreshold : null;
  R.pedLookup = {
    country: assetCountry,
    threshold: pedThreshold,
    type: isResiAsset ? "Residential" : "Non-residential",
    pedValue: hasPED ? parseFloat(asset.pedValue) : null,
    belowThreshold: pedBelowThreshold,
    source: ped15.source,
    note: ped15.note || "",
    isProxy: true, // always flag as proxy — regulation requires "adequate evidence"
  };

  // ── GREEN PREMIUM CALCULATOR ────────────────────────────────────────────
  // JLL London BREEAM analysis + CBRE academic summary + MSCI/IPF studies
  // NOTE: these are market-period-specific estimates — must be treated as scenarios
  const currentRent = parseFloat(financial.currentRent) || 0;
  const hasCert = effCert !== "None" && effCert !== "Unknown";
  if (hasCertTarget && pp > 0) {
    const rentPremiumMid = (GREEN_PREMIUMS.rent.mid / 100) * currentRent;
    const capvalPremiumMid = (GREEN_PREMIUMS.capval.mid / 100) * pp;
    const capvalPremiumLow = (GREEN_PREMIUMS.capval.low / 100) * pp;
    const capvalPremiumHigh = (GREEN_PREMIUMS.capval.high / 100) * pp;
    R.greenPremium = {
      hasCert,
      targetCert: fund.greenBuildingTarget || "Excellent",
      rentUpliftPct: {low:GREEN_PREMIUMS.rent.low, mid:GREEN_PREMIUMS.rent.mid, high:GREEN_PREMIUMS.rent.high},
      rentUpliftAbs: currentRent > 0 ? {low:(GREEN_PREMIUMS.rent.low/100)*currentRent, mid:rentPremiumMid, high:(GREEN_PREMIUMS.rent.high/100)*currentRent} : null,
      capvalUplift: {low:capvalPremiumLow, mid:capvalPremiumMid, high:capvalPremiumHigh},
      exitYieldShift: GREEN_PREMIUMS.exitYield,
      source: GREEN_PREMIUMS.capval.source,
      disclaimer: "Market-period-specific estimates — JLL (London), CBRE (pan-European academic review), MSCI/IPF. Apply as scenario parameters, not deterministic assumptions. Premium evidence varies by market, vintage and asset class.",
    };
  } else {
    R.greenPremium = null;
  }

  // ── VERIFICATION CHECKLIST (enhanced) ──────────────────────────────────
  // Structured by criticality — critical items block taxonomy/MEES compliance
  R.verificationChecklist = [
    ...(asset.epcRating === "Unknown" ? [{item:"Obtain EPC certificate from data room / EPC Open Data (epc.opendatacommunities.org) — critical for taxonomy and MEES",priority:"Critical",engine:"EU Taxonomy + MEES",blocker:true}] : []),
    ...(R.euTax?.scMet === false && !R.euTax?.isUK ? [{item:`Confirm top-15% PED evidence OR upgrade pathway to EPC A (proxy threshold: ${pedThreshold} kWh/m²/yr ${ped15.source})`,priority:"Critical",engine:"EU Taxonomy 7.7",blocker:true}] : []),
    {item:"Commission formal physical climate risk & vulnerability assessment (Appendix A hazard list, IPCC scenarios) — required for DNSH to CCA",priority:"Critical",engine:"EU Taxonomy DNSH",blocker:true},
    ...(R.mees?.applies && !R.mees?.compliant ? [{item:`MEES: EPC ${R.mees?.effEPC} below minimum E — resolve before exchange or obtain valid exemption`,priority:"Critical",engine:"UK MEES",blocker:true}] : []),
    ...(certStale ? [{item:`BREEAM In-Use re-certification required — certificate ${certAge}yr old, validity limit is ${BREEAM_CERT_VALIDITY_YRS}yr`,priority:"High",engine:"BREEAM In-Use",blocker:false}] : []),
    {item:"Confirm whole-building energy consumption (12 months, kWh by fuel, with coverage % and vacancy normalisation)",priority:"High",engine:"CRREM",blocker:false},
    ...(asset.bmsAge === "Unknown" && asset.assetType !== "Residential / BTR" ? [{item:"Confirm HVAC output and BMS presence for Art.14/15 EPBD compliance — mandatory SC criterion for non-residential assets with >290kW HVAC",priority:"High",engine:"EU Taxonomy SC",blocker:false}] : []),
    {item:"Confirm lease structure (FRI vs gross, service charge energy access) — affects energy attribution and capex feasibility",priority:"High",engine:"CRREM / ESG DD",blocker:false},
    {item:"Obtain CRREM IPMS 2 (GIA) floor area confirmation and vacancy rate — required for CRREM intensity normalisation",priority:"Medium",engine:"CRREM",blocker:false},
    ...(R.tnfd?.materialHazards?.length > 0 ? [{item:`TNFD: Commission site-specific nature risk assessment for ${R.tnfd.materialHazards.length} material hazard(s) identified in desktop screening`,priority:"Medium",engine:"TNFD LEAP",blocker:false}] : []),
    {item:"Draft adaptation plan with commitment to implement solutions within 5 years (EU Taxonomy DNSH requirement for existing assets)",priority:"Medium",engine:"EU Taxonomy DNSH",blocker:false},
    {item:"Confirm fund manager compliance with Minimum Safeguards (OECD MNE Guidelines, UNGP due diligence policy, no material controversies)",priority:"Medium",engine:"EU Taxonomy Min. Safeguards",blocker:false},
    {item:"Validate seller-provided energy and EPC data against independent sources (EPC Open Data / utility bills)",priority:"Medium",engine:"Data Quality",blocker:false},
  ];
  // NPV-style indicator derived from GAV and carbon price assumptions
  // Source: CRREM Risk Assessment Reference Guide v2 (Feb 2025)
  if (pp > 0) {
    // CVaR = f(excess emissions over pathway × carbon price curve × GAV)
    const energyIForCvar = hasActualData ? parseFloat(asset.carbonIntensity) : ([8,18,35,55,80,110,150][epcIdx] || 55);
    const excessIntensity = Math.max(0, energyIForCvar - 28); // vs office 2024 pathway proxy
    const carbonPriceProxy = 85; // €/tonne CO2 — ETS proxy 2025 average
    const holdYrs = parseInt(financial.holdingPeriod||"7");
    const cvarAbsolute = excessIntensity * (gia/1000) * carbonPriceProxy * holdYrs * 0.85;
    const cvarPctGAV = Math.min(15, (cvarAbsolute / pp) * 100);
    R.cvar = {
      absolute: Math.round(cvarAbsolute),
      pctGAV: Math.round(cvarPctGAV * 10) / 10,
      excessIntensity: Math.round(excessIntensity),
      carbonPrice: carbonPriceProxy,
      dq: hasActualData ? "MEASURED" : "MODELLED",
      note:"CVaR = NPV-style indicator of transition risk from excess emissions vs CRREM 1.5°C pathway. Source: CRREM Reference Guide v2 Feb 2025. Sensitivity: ±40% on carbon price assumption.",
    };
    if (cvarPctGAV > 5) R.risks.push(`CRREM CVaR: ${R.cvar.pctGAV}% of GAV at transition risk`);
  }

  // Fund impact
  const portSize = parseInt(fund.portfolioAssets) || 0;
  const curEUTax = parseFloat(fund.currentEuTax) || 0;
  const eutTarget = parseFloat(fund.euTaxTarget) || 30;
  const newEUT = portSize > 0 ? ((curEUTax/100*portSize+(R.euTax.overallAligned?1:0))/(portSize+1))*100 : (R.euTax.overallAligned?100:0);
  R.fundImpact = {euTaxBefore:curEUTax,euTaxAfter:Math.round(newEUT*10)/10,euTaxTarget:eutTarget,euTaxDelta:Math.round((newEUT-curEUTax)*10)/10,portSize};


  // Alignment scoring
  let as = 0;
  const epcGap = hasEPCTarget ? Math.max(0,epcIdx-tEPCIdx) : 0;
  const epcS = !hasEPCTarget?20:epcGap===0?25:epcGap===1?18:epcGap===2?10:3; as+=epcS;
  R.dimScores.push({subject:"EPC",A:Math.round((epcS/25)*100),fullMark:100});
  const bGap = hasCertTarget ? Math.max(0,tBIdx-bIdx) : 0;
  const bS = !hasCertTarget?16:bGap===0?20:bGap===1?14:bGap===2?8:3; as+=bS;
  R.dimScores.push({subject:"Green Cert",A:Math.round((bS/20)*100),fullMark:100});
  const crS = isEvergreen?20:sy>=exitYr+5?25:sy>=exitYr?15:sy>=exitYr-5?8:2; as+=crS;
  R.dimScores.push({subject:"Net Zero",A:Math.round((crS/25)*100),fullMark:100});
  // EU Taxonomy alignment scoring — corrected per 2021/2139:
  // Only EPC A (pre-2020) OR demonstrated top-15% PED qualifies for CCM SC.
  // EPC B scores partial only (CCA pathway possible but SC not met for CCM).
  const euTaxAligned = R.euTax.overallAligned;
  const euTaxEligible = R.euTax.overallEligible;
  const euTaxSCMet = R.euTax.scMet;
  const euS = R.euTax.isUK ? 8 : euTaxAligned ? 15 : euTaxSCMet ? 10 : euTaxEligible ? 6 : 3;
  as += euS;
  R.dimScores.push({subject:"EU Taxonomy",A:Math.round((euS/15)*100),fullMark:100});
  const epbdS = R.epbd.riskLevel==="LOW"?10:R.epbd.riskLevel==="MEDIUM"?7:R.epbd.riskLevel==="HIGH"?4:2; as+=epbdS;
  R.dimScores.push({subject:"EPBD",A:Math.round((epbdS/10)*100),fullMark:100});
  R.dimScores.push({subject:"Physical Risk",A:prl==="LOW"?100:prl==="MEDIUM"?65:prl==="HIGH"?25:50,fullMark:100});
  as += physScore;
  const capR = budget>0?R.totalCost.mid/budget:R.totalCost.mid/((pp*0.05)||1);
  R.alignment = Math.min(100,Math.round((as/100)*100));

  const isVA = fund.fundType==="Value-Add"||fund.fundType==="Opportunistic";
  if (R.alignment>=(isVA?55:70)&&capR<=1&&(isEvergreen||sy>exitYr)) {
    R.ragDecision="BUY";R.ragLabel="BUY";R.ragColor=C.green;R.discount=Math.round(R.totalCost.mid*0.05/(pp||1)*100);
  } else if (R.alignment>=(isVA?35:45)&&capR<=1.5&&(isEvergreen||sy>exitYr-3)) {
    R.ragDecision="CONDITIONAL";R.ragLabel="CONDITIONAL";R.ragColor=C.amber;R.discount=Math.round(R.totalCost.mid*0.6/(pp||1)*100);
    R.opps.push("Negotiate vendor-funded works or price reduction");
  } else {
    R.ragDecision="NO_BUY";R.ragLabel="NO BUY";R.ragColor=C.red;R.discount=Math.round(R.totalCost.mid*1.1/(pp||1)*100);
  }
  if (effEPC<="B"||(hasEPCTarget&&fund.epcTarget<="B")) R.opps.push("Green loan financing eligible (5–15bps interest rate benefit)");
  return R;
}

// ─── SHARED UI ────────────────────────────────────────────────────────────────
const F = ({label,hint,tip,children,span}) => (
  <div style={{marginBottom:14,gridColumn:span?`span ${span}`:undefined}}>
    <label style={lbl}>{label}</label>
    {children}
    {hint&&<p style={{fontSize:10,color:C.dim,marginTop:3}}>{hint}</p>}
  </div>
);
const SH = ({icon,title,sub}) => (
  <div style={{marginBottom:18,paddingBottom:12,borderBottom:`1px solid ${C.border}`}}>
    <div style={{display:"flex",alignItems:"center",gap:8}}>
      <span style={{fontSize:15}}>{icon}</span>
      <h3 style={{color:"#120c22",fontSize:"1.05rem",fontFamily:"'PT Sans',sans-serif"}}>{title}</h3>
    </div>
    {sub&&<p style={{fontSize:11,color:C.muted,marginTop:3,paddingLeft:24}}>{sub}</p>}
  </div>
);
const Box = ({children,s={}}) => <div style={{padding:14,borderRadius:7,background:C.bg,border:`1px solid ${C.border}`,...s}}>{children}</div>;
const SubTabs = ({tabs,active,onChange}) => (
  <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,marginBottom:20,overflowX:"auto"}}>
    {tabs.map((t,i)=>(
      <button key={i} onClick={()=>onChange(i)} style={{padding:"8px 16px",fontSize:11,fontWeight:500,whiteSpace:"nowrap",background:"none",border:"none",borderBottom:active===i?`2px solid ${C.cyan}`:"2px solid transparent",color:active===i?C.cyan:C.muted,cursor:"pointer"}}>
        {t}
      </button>
    ))}
  </div>
);
const Inp = (p) => <input style={inp} {...p}/>;
const Sel = ({children,...p}) => <select style={sel} {...p}>{children}</select>;

const RL = {LOW:{bg:"#d1fae5",c:"#10b981"},MEDIUM:{bg:"#fef3c7",c:"#f59e0b"},HIGH:{bg:"#fee2e2",c:"#ef4444"},CRITICAL:{bg:"#fee2e2",c:"#ef4444"},Unknown:{bg:"#f1f5f9",c:"#6b7280"}};

// ─── STEP 1: FUND STRATEGY ────────────────────────────────────────────────────
function Step1Fund({fund,setFund}) {
  const [tab,setTab] = useState(0);
  const u = (k,v) => setFund(p=>({...p,[k]:v}));
  const isSFDR = (fund.regulatoryRegime||"SFDR").includes("SFDR");

  return (
    <div>
      <SubTabs tabs={["Fund Profile","Regulatory","ESG Targets","Portfolio"]} active={tab} onChange={setTab}/>
      {tab===0&&<div>
        <SH icon="🏦" title="Fund Profile" sub="Fund identity and strategy — determines risk appetite and RAG calibration"/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Fund Name" span={2}><Inp placeholder="e.g. European Core Real Estate Fund IV" value={fund.name||""} onChange={e=>u("name",e.target.value)}/></F>
          <F label="Fund Type / Strategy" hint="Sets risk thresholds">
            <Sel value={fund.fundType||"Core"} onChange={e=>u("fundType",e.target.value)}>
              <option>Core</option><option>Core+</option><option>Value-Add</option><option>Opportunistic</option><option>Debt / Credit</option>
            </Sel>
          </F>
          <F label="Vintage Year"><Inp type="number" placeholder="e.g. 2022" value={fund.vintageYear||""} onChange={e=>u("vintageYear",e.target.value)}/></F>
          <F label="Target Fund Size">
            <div style={{display:"flex",gap:6}}>
              <Sel value={fund.fundSizeCcy||"GBP"} onChange={e=>u("fundSizeCcy",e.target.value)} style={{...sel,width:72}}>
                <option value="GBP">£</option><option value="EUR">€</option>
              </Sel>
              <Inp type="number" placeholder="e.g. 500000000" value={fund.fundSize||""} onChange={e=>u("fundSize",e.target.value)}/>
            </div>
          </F>
          <F label="Target Exit Year">
            <Sel value={fund.exitYear||""} onChange={e=>u("exitYear",e.target.value)}>
              <option value="">Not set</option>
              <option value="Evergreen">Evergreen (no fixed exit)</option>
              {Array.from({length:26},(_,i)=>2026+i).map(y=><option key={y}>{y}</option>)}
            </Sel>
          </F>
          <F label="Primary Market(s)" span={2}>
            <Sel value={fund.geographies||"Pan-European"} onChange={e=>u("geographies",e.target.value)}>
              {GRESB_MARKETS.map(m=><option key={m}>{m}</option>)}
            </Sel>
          </F>
        </div>
        <div style={{padding:"11px 14px",borderRadius:6,background:C.bg3,border:`1px solid ${C.border}`}}>
          <p style={{fontSize:11,color:C.muted}}>
            <span style={{color:C.cyan,fontWeight:600}}>Risk calibration: </span>
            {{Core:"Strict ESG thresholds — assets must meet targets at or near acquisition.",
              "Core+":"Minor gaps accepted with a costed improvement pathway.",
              "Value-Add":"ESG gaps treated as opportunity. RAG thresholds widened — uplift must be priced.",
              "Opportunistic":"Significant ESG risk accepted where returns justify. Full capex modelled.",
              "Debt / Credit":"Lender perspective — MEES/EPBD compliance and stranding risk are primary filters."}[fund.fundType||"Core"]}
          </p>
        </div>
      </div>}
      {tab===1&&<div>
        <SH icon="📋" title="Regulatory Strategy" sub="Disclosure framework and fund classifications"/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Regulatory Regime" span={2}>
            <Sel value={fund.regulatoryRegime||"SFDR (EU-domiciled)"} onChange={e=>u("regulatoryRegime",e.target.value)}>
              <option>SFDR (EU-domiciled)</option><option>UK SDR (FCA-regulated)</option><option>Both SFDR + SDR</option><option>Neither</option>
            </Sel>
          </F>
          {isSFDR&&<F label="SFDR Classification">
            <Sel value={fund.sfdrClass||"Article 8 — Promotes E/S characteristics"} onChange={e=>u("sfdrClass",e.target.value)}>
              <option>Article 6 — No sustainability characteristics</option>
              <option>Article 8 — Promotes E/S characteristics</option>
              <option>Article 8+ — Min % sustainable investments</option>
              <option>Article 9 — Sustainable investment objective</option>
            </Sel>
          </F>}
          {(fund.regulatoryRegime||"").includes("SDR")&&<F label="UK SDR Label">
            <Sel value={fund.sdrLabel||"No label"} onChange={e=>u("sdrLabel",e.target.value)}>
              <option>No label</option><option>Sustainability Focus</option><option>Sustainability Improvers</option><option>Sustainability Impact</option><option>Sustainability Mixed Goals</option>
            </Sel>
          </F>}
          <F label="EU Taxonomy Target (%)" hint="% of fund GAV required to be aligned">
            <Inp type="number" min="0" max="100" placeholder="e.g. 30" value={fund.euTaxTarget||""} onChange={e=>u("euTaxTarget",e.target.value)}/>
          </F>
          <F label="Min Sustainable Investment (%)" hint="Art 8+/9 — % meeting sustainable investment definition">
            <Inp type="number" min="0" max="100" placeholder="e.g. 50" value={fund.minSustainableInv||""} onChange={e=>u("minSustainableInv",e.target.value)}/>
          </F>
          <F label="GRESB Participation" span={2}>
            <Sel value={fund.gresbParticipant||"Yes — active participant"} onChange={e=>u("gresbParticipant",e.target.value)}>
              <option>Yes — active participant</option><option>Yes — intend to join</option><option>No</option>
            </Sel>
          </F>
          {(fund.gresbParticipant||"").startsWith("Yes")&&<>
            <F label="Previous GRESB Score"><Inp type="number" min="0" max="100" placeholder="e.g. 68" value={fund.gresbScore2025||""} onChange={e=>u("gresbScore2025",e.target.value)}/></F>
            <F label="GRESB Target">
              <Sel value={fund.gresbTarget||"No target set"} onChange={e=>u("gresbTarget",e.target.value)}>
                <option>No target set</option>
                <optgroup label="Score targets"><option>60+</option><option>65+</option><option>70+</option><option>75+</option><option>80+</option><option>85+</option></optgroup>
                <optgroup label="Star rating"><option>⭐⭐⭐ (3 Star)</option><option>⭐⭐⭐⭐ (4 Star)</option><option>⭐⭐⭐⭐⭐ (5 Star)</option></optgroup>
              </Sel>
            </F>
          </>}
          <F label="Nature / Biodiversity Objective" hint="Triggers TNFD LEAP assessment module" span={2}>
            <Sel value={fund.naturalObjective||"No"} onChange={e=>u("naturalObjective",e.target.value)}>
              <option value="No">No explicit nature objective</option>
              <option value="Yes">Yes — TNFD LEAP assessment required</option>
              <option value="Monitor">Monitor only — desktop screen sufficient</option>
            </Sel>
          </F>
        </div>
      </div>}
      {tab===2&&<div>
        <SH icon="🎯" title="ESG Targets" sub="Environmental commitments — each asset screened against these on acquisition"/>
        <div style={{marginBottom:14,padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
          <p style={{...lbl,marginBottom:10}}>Green Building Certification</p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <F label="Certification Standard">
              <Sel value={fund.greenCertType||"BREEAM"} onChange={e=>u("greenCertType",e.target.value)}>
                <option>BREEAM</option><option>LEED</option><option>NABERS</option><option>No Certification</option>
              </Sel>
            </F>
            {fund.greenCertType!=="No Certification"&&<F label="Minimum Target Rating">
              <Sel value={fund.greenBuildingTarget||"Excellent"} onChange={e=>u("greenBuildingTarget",e.target.value)}>
                {fund.greenCertType==="LEED"?["Certified","Silver","Gold","Platinum"].map(o=><option key={o}>{o}</option>):["None","Pass","Good","Very Good","Excellent","Outstanding"].map(o=><option key={o}>{o}</option>)}
              </Sel>
            </F>}
          </div>
        </div>
        <div style={{marginBottom:14,padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
          <p style={{...lbl,marginBottom:10}}>EPC & Energy</p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <F label="EPC Target">
              <Sel value={fund.epcTarget||"B"} onChange={e=>u("epcTarget",e.target.value)}>
                <option value="None / No target">None / No target</option>
                <option>A</option><option>B</option><option>C</option><option>D</option><option>E</option>
              </Sel>
            </F>
            <F label="Energy Reduction Target (%)">
              <Inp type="number" min="0" max="100" placeholder="e.g. 40" value={fund.energyTarget||""} onChange={e=>u("energyTarget",e.target.value)}/>
            </F>
          </div>
        </div>
        <div style={{marginBottom:14,padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
          <p style={{...lbl,marginBottom:10}}>Net Zero & Carbon</p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <F label="Net Zero Target Year">
              <Sel value={fund.netZeroYear||"2040"} onChange={e=>u("netZeroYear",e.target.value)}>
                <option value="">No commitment</option><option>2030</option><option>2035</option><option>2040</option><option>2045</option><option>2050</option>
              </Sel>
            </F>
            <F label="Carbon Reduction Target (%)">
              <Inp type="number" min="0" max="100" placeholder="e.g. 50" value={fund.carbonTarget||""} onChange={e=>u("carbonTarget",e.target.value)}/>
            </F>
            <F label="NZC Framework">
              <Sel value={fund.nzFramework||"CRREM 1.5°C pathway"} onChange={e=>u("nzFramework",e.target.value)}>
                <option>CRREM 1.5°C pathway</option><option>CRREM 2°C pathway</option><option>SBTi Buildings</option><option>UKGBC NZC Framework</option>
              </Sel>
            </F>
            <F label="CRREM Scenario">
              <Sel value={fund.crremScenario||"1.5°C"} onChange={e=>u("crremScenario",e.target.value)}>
                <option>1.5°C (Paris-aligned)</option><option>2°C</option>
              </Sel>
            </F>
          </div>
        </div>
        <div style={{padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
          <p style={{...lbl,marginBottom:10}}>Hard Exclusions</p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <F label="Minimum EPC at Acquisition">
              <Sel value={fund.epcFloor||"E"} onChange={e=>u("epcFloor",e.target.value)}>
                <option>No hard floor</option><option>G</option><option>F</option><option>E</option><option>D</option><option>C</option>
              </Sel>
            </F>
            <F label="Fossil Fuel Exclusion">
              <Sel value={fund.fossilExclusion||"Gas heating only"} onChange={e=>u("fossilExclusion",e.target.value)}>
                <option>No exclusion</option><option>Gas heating only</option><option>All fossil fuels</option>
              </Sel>
            </F>
          </div>
        </div>
      </div>}
      {tab===3&&<div>
        <SH icon="📊" title="Portfolio Context" sub="Current portfolio state — calculates this acquisition's impact on fund-level metrics"/>
        <div style={{marginBottom:14,padding:"11px 14px",borderRadius:6,background:"#d1fae5",border:`1px solid ${C.green}20`}}>
          <p style={{fontSize:11,color:C.green,fontWeight:500,marginBottom:4}}>Why this matters</p>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.7}}>See exactly how this deal moves your EU Taxonomy %, GRESB score, and CRREM pathway — whether it helps or hurts your fund's position.</p>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Assets in Portfolio (excl. this)"><Inp type="number" placeholder="e.g. 10" value={fund.portfolioAssets||""} onChange={e=>u("portfolioAssets",e.target.value)}/></F>
          <F label="Total Portfolio GAV"><Inp type="number" placeholder="e.g. 400000000" value={fund.portfolioGAV||""} onChange={e=>u("portfolioGAV",e.target.value)}/></F>
          <F label="Current EU Taxonomy Alignment (%)"><Inp type="number" min="0" max="100" placeholder="e.g. 20" value={fund.currentEuTax||""} onChange={e=>u("currentEuTax",e.target.value)}/></F>
          <F label="Current GRESB Score"><Inp type="number" min="0" max="100" placeholder="e.g. 68" value={fund.currentGresbScore||""} onChange={e=>u("currentGresbScore",e.target.value)}/></F>
          <F label="EPC B or Above (%)"><Inp type="number" min="0" max="100" placeholder="e.g. 35" value={fund.currentEpcBPct||""} onChange={e=>u("currentEpcBPct",e.target.value)}/></F>
          <F label="Portfolio Avg. EPC">
            <Sel value={fund.currentAvgEPC||"D"} onChange={e=>u("currentAvgEPC",e.target.value)}>
              {EPC_ORDER.map(e=><option key={e}>{e}</option>)}
            </Sel>
          </F>
        </div>
      </div>}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:18,paddingTop:14,borderTop:`1px solid ${C.border}`}}>
        <button onClick={()=>setTab(t=>Math.max(0,t-1))} disabled={tab===0} style={{padding:"6px 16px",borderRadius:4,fontSize:11,background:"none",border:`1px solid ${C.border}`,color:tab===0?C.border:C.muted,cursor:tab===0?"not-allowed":"pointer"}}>← Prev</button>
        <div style={{display:"flex",gap:5}}>{[0,1,2,3].map(i=><div key={i} style={{width:5,height:5,borderRadius:"50%",background:i===tab?C.cyan:C.border}}/>)}</div>
        {tab<3?<button onClick={()=>setTab(t=>t+1)} style={{padding:"6px 16px",borderRadius:4,fontSize:11,background:"#7c3aed",border:"none",color:"#fff",cursor:"pointer"}}>Next →</button>:<div style={{width:60}}/>}
      </div>
    </div>
  );
}

// ─── STEP 2: ASSET ────────────────────────────────────────────────────────────
function Step2Asset({asset,setAsset}) {
  const u = (k,v) => setAsset(p=>({...p,[k]:v}));
  const hasCD = asset.dataSource && asset.dataSource !== "No data available";
  return (
    <div style={{display:"flex",flexDirection:"column",gap:16}}>
      <div style={{padding:"10px 14px",borderRadius:6,background:"#f0ebff",border:`1px solid ${C.border2}50`,display:"flex",gap:10}}>
        <span style={{color:C.cyan,fontSize:13,flexShrink:0}}>ⓘ</span>
        <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}><span style={{color:"#7c6fa0",fontWeight:600}}>Pre-transaction screening: </span>Enter what's available in the data room. Unknown fields are estimated from construction year benchmarks and flagged in the confidence score.</p>
      </div>
      <div style={{padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
        <p style={{...lbl,marginBottom:10}}>Asset Identity</p>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Asset Name / Address" span={2}><Inp placeholder="e.g. Rijnsburgstraat 10, Amsterdam" value={asset.address||""} onChange={e=>u("address",e.target.value)}/></F>
          <F label="Country" hint="Drives CRREM pathway and EU/UK jurisdiction logic">
            <Sel value={asset.country||""} onChange={e=>u("country",e.target.value)}>
              <option value="">Select country</option>
              {["UK","France","Germany","Netherlands","Belgium","Sweden","Spain","Italy","Ireland","Denmark","Finland","Norway","Poland","Czech Republic","Austria","Switzerland","Portugal","Romania","Hungary","Luxembourg","Other"].map(c=><option key={c}>{c}</option>)}
            </Sel>
          </F>
          <F label="UPRN (UK only)" hint="Used for EPC Open Data lookup (epc.opendatacommunities.org)"><Inp placeholder="e.g. 100023336956" value={asset.uprn||""} onChange={e=>u("uprn",e.target.value)}/></F>
          <F label="Asset Type (GRESB)">
            <Sel value={asset.assetType||"Office"} onChange={e=>u("assetType",e.target.value)}>
              {GRESB_ASSET_TYPES.map(t=><option key={t}>{t}</option>)}
            </Sel>
          </F>
          <F label="Construction Year"><Inp type="number" placeholder="e.g. 1988" value={asset.constructionYear||""} onChange={e=>u("constructionYear",e.target.value)}/></F>
          <F label="Gross Internal Area (m²)" hint="IPMS 2 standard preferred (CRREM denominator)"><Inp type="number" placeholder="e.g. 5000" value={asset.gia||""} onChange={e=>u("gia",e.target.value)}/></F>
          <F label="Occupancy / Vacancy" hint="CRREM uses vacancy for normalisation">
            <Sel value={asset.occupancy||"Unknown"} onChange={e=>u("occupancy",e.target.value)}>
              <option value="Unknown">Unknown</option>
              <option value="100">100% occupied</option><option value="95">~95%</option><option value="90">~90%</option>
              <option value="80">~80%</option><option value="70">~70%</option><option value="60">60% or below</option>
            </Sel>
          </F>
          <F label="Lease Structure" hint="Determines energy attribution and capex feasibility">
            <Sel value={asset.leaseType||"Unknown"} onChange={e=>u("leaseType",e.target.value)}>
              <option value="Unknown">Unknown</option>
              <option>FRI (Tenant pays rates/maintenance)</option>
              <option>Gross/Internal (Landlord responsible)</option>
              <option>Hybrid / Service charge</option>
              <option>Multi-let / Mixed</option>
            </Sel>
          </F>
          <F label="Current EPC Rating">
            <Sel value={asset.epcRating||"Unknown"} onChange={e=>u("epcRating",e.target.value)}>
              <option>Unknown</option><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option><option>F</option><option>G</option>
            </Sel>
          </F>
          <F label="Current Green Certificate" span={2}>
            <Sel value={asset.greenCert||"Unknown"} onChange={e=>u("greenCert",e.target.value)}>
              <option>Unknown</option><option>None</option>
              <optgroup label="BREEAM"><option>Pass</option><option>Good</option><option>Very Good</option><option>Excellent</option><option>Outstanding</option></optgroup>
              <optgroup label="LEED"><option>LEED Certified</option><option>LEED Silver</option><option>LEED Gold</option><option>LEED Platinum</option></optgroup>
            </Sel>
          </F>
          <F label="Cert Issue Year" hint="BREEAM In-Use validity typically 3 years — stale if older">
            <Sel value={asset.certDate||"Unknown"} onChange={e=>u("certDate",e.target.value)}>
              <option value="Unknown">Unknown</option>
              {[2025,2024,2023,2022,2021,2020,2019,"Pre-2019"].map(y=><option key={y}>{y}</option>)}
            </Sel>
          </F>
        </div>
      </div>
      <div style={{padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
        <p style={{...lbl,marginBottom:10}}>Building Systems</p>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Heating System">
            <Sel value={asset.heatingSystem||"Unknown"} onChange={e=>u("heatingSystem",e.target.value)}>
              <option>Unknown</option><option>Gas Boiler</option><option>Heat Pump (ASHP)</option><option>Heat Pump (GSHP)</option><option>District Heating</option><option>Electric</option><option>Mixed</option>
            </Sel>
          </F>
          <F label="Glazing Type">
            <Sel value={asset.glazingType||"Unknown"} onChange={e=>u("glazingType",e.target.value)}>
              <option>Unknown</option><option>Single</option><option>Double</option><option>Triple</option>
            </Sel>
          </F>
          <F label="BMS Age">
            <Sel value={asset.bmsAge||"Unknown"} onChange={e=>u("bmsAge",e.target.value)}>
              <option value="Unknown">Unknown</option><option value="2">0–2 yrs (New)</option><option value="5">3–5 yrs</option><option value="8">6–10 yrs</option><option value="12">11–15 yrs</option><option value="18">15–20 yrs</option><option value="25">20+ yrs</option>
            </Sel>
          </F>
          <F label="LED Lighting">
            <Sel value={asset.hasLED||"Unknown"} onChange={e=>u("hasLED",e.target.value)}>
              <option>Unknown</option><option>Yes</option><option>No</option><option>Partial</option>
            </Sel>
          </F>
          <F label="Solar PV">
            <Sel value={asset.hasSolarPV||"Unknown"} onChange={e=>u("hasSolarPV",e.target.value)}>
              <option>Unknown</option><option>Yes</option><option>No</option>
            </Sel>
          </F>
          <F label="EV Charging">
            <Sel value={asset.hasEVCharging||"Unknown"} onChange={e=>u("hasEVCharging",e.target.value)}>
              <option>Unknown</option><option>Yes</option><option>No</option>
            </Sel>
          </F>
        </div>
      </div>
      <div style={{padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <p style={lbl}>Consumption Data</p>
          {hasCD&&<span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:"#d1fae5",color:C.green}}>✓ Connected</span>}
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Data Source / Platform" span={2}>
            <Sel value={asset.dataSource||"No data available"} onChange={e=>u("dataSource",e.target.value)}>
              {DATA_PLATFORMS.map(p=><option key={p}>{p}</option>)}
            </Sel>
          </F>
          {hasCD&&<>
            <F label="Annual Electricity (kWh/m²)"><Inp type="number" placeholder="e.g. 145" value={asset.electricityIntensity||""} onChange={e=>u("electricityIntensity",e.target.value)}/></F>
            <F label="Annual Gas / Heat (kWh/m²)"><Inp type="number" placeholder="e.g. 62" value={asset.gasIntensity||""} onChange={e=>u("gasIntensity",e.target.value)}/></F>
            <F label="Total Carbon Intensity (kgCO₂e/m²/yr)" hint="Overrides EPC benchmark — most impactful input"><Inp type="number" placeholder="e.g. 48" value={asset.carbonIntensity||""} onChange={e=>u("carbonIntensity",e.target.value)}/></F>
            <F label="Operational PED (kWh/m²/yr)" hint="Primary Energy Demand — used for top-15% EU Taxonomy calculation"><Inp type="number" placeholder="e.g. 95" value={asset.pedValue||""} onChange={e=>u("pedValue",e.target.value)}/></F>
            <F label="Data Coverage Year">
              <Sel value={asset.dataCoverageYear||"2024"} onChange={e=>u("dataCoverageYear",e.target.value)}>
                <option>2024</option><option>2023</option><option>2022</option><option>2021</option>
              </Sel>
            </F>
            <F label="Metering Boundary" hint="Affects CRREM energy attribution">
              <Sel value={asset.meterBoundary||"Unknown"} onChange={e=>u("meterBoundary",e.target.value)}>
                <option value="Unknown">Unknown</option>
                <option>Whole-building (landlord + tenant)</option>
                <option>Landlord common parts only</option>
                <option>Tenant submetered only</option>
                <option>Shared services / sub-metered</option>
              </Sel>
            </F>
            <F label="On-site Generation (kWh/yr)" hint="Solar PV, CHP etc — net of exports">
              <Inp type="number" placeholder="e.g. 45000" value={asset.onSiteGenKwh||""} onChange={e=>u("onSiteGenKwh",e.target.value)}/>
            </F>
            <F label="PPA / Green Tariff in Place">
              <Sel value={asset.ppaInPlace||"Unknown"} onChange={e=>u("ppaInPlace",e.target.value)}>
                <option value="Unknown">Unknown</option>
                <option>Yes — renewable PPA</option>
                <option>Yes — green tariff (REGO backed)</option>
                <option>No</option>
              </Sel>
            </F>
          </>}
        </div>
        {!hasCD&&<p style={{fontSize:10,color:C.dim,marginTop:4}}>No consumption data — CRREM modelled from EPC benchmark (±30% accuracy).</p>}
      </div>
      <div style={{padding:14,borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <p style={lbl}>Physical Risk Screening</p>
          <span style={{fontSize:10,color:C.muted,fontStyle:"italic"}}>Indicative — full assessment required for IC</span>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <F label="Flood Risk">
            <Sel value={asset.floodRisk||"Unknown"} onChange={e=>u("floodRisk",e.target.value)}>
              <option>Unknown</option><option>Low — 1 in 1000yr or less</option><option>Medium — 1 in 100–1000yr</option><option>High — 1 in 30–100yr</option><option>Very High — 1 in 30yr or more frequent</option>
            </Sel>
          </F>
          <F label="Flood Type">
            <Sel value={asset.floodType||"N/A"} onChange={e=>u("floodType",e.target.value)}>
              <option>N/A</option><option>River / Fluvial</option><option>Surface water</option><option>Coastal</option><option>Multiple</option>
            </Sel>
          </F>
          <F label="Overheating Risk">
            <Sel value={asset.overheatRisk||"Unknown"} onChange={e=>u("overheatRisk",e.target.value)}>
              <option>Unknown</option><option>Low</option><option>Medium</option><option>High</option>
            </Sel>
          </F>
          <F label="Subsidence / Ground Risk">
            <Sel value={asset.subsidenceRisk||"Unknown"} onChange={e=>u("subsidenceRisk",e.target.value)}>
              <option>Unknown</option><option>Low / Not flagged</option><option>Medium — monitor</option><option>High — survey required</option>
            </Sel>
          </F>
          <F label="Water Stress">
            <Sel value={asset.waterStress||"Unknown"} onChange={e=>u("waterStress",e.target.value)}>
              <option>Unknown</option><option>Low</option><option>Medium</option><option>High</option>
            </Sel>
          </F>
          <F label="Physical Risk Provider">
            <Sel value={asset.physRiskProvider||"None / desktop"} onChange={e=>u("physRiskProvider",e.target.value)}>
              <option>None / desktop</option><option>JBA Risk Management</option><option>Fathom</option><option>Climate X Spectra</option><option>Swiss Re CatNet</option><option>Vendor-provided</option>
            </Sel>
          </F>
        </div>
      </div>
    </div>
  );
}

// ─── STEP 3: FINANCIAL ────────────────────────────────────────────────────────
function Step3Financial({financial,setFinancial}) {
  const u = (k,v) => setFinancial(p=>({...p,[k]:v}));
  return (
    <div>
      <SH icon="💷" title="Financial Information" sub="Acquisition economics — for ESG capex modelling, return impact and negotiation"/>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
        <F label="Purchase Price"><Inp type="number" placeholder="e.g. 25000000" value={financial.purchasePrice||""} onChange={e=>u("purchasePrice",e.target.value)}/></F>
        <F label="Holding Period (years)"><Inp type="number" placeholder="e.g. 7" value={financial.holdingPeriod||""} onChange={e=>u("holdingPeriod",e.target.value)}/></F>
        <F label="ESG Capex Budget" hint="Budget earmarked for ESG uplift post-acquisition"><Inp type="number" placeholder="e.g. 1500000" value={financial.esgBudget||""} onChange={e=>u("esgBudget",e.target.value)}/></F>
        <F label="Currency">
          <Sel value={financial.currency||"GBP"} onChange={e=>u("currency",e.target.value)}>
            <option value="GBP">GBP (£)</option><option value="EUR">EUR (€)</option><option value="USD">USD ($)</option>
          </Sel>
        </F>
        <F label="Passing Rent (per yr)"><Inp type="number" placeholder="e.g. 1200000" value={financial.currentRent||""} onChange={e=>u("currentRent",e.target.value)}/></F>
        <F label="Net Yield (%)"><Inp type="number" step="0.1" placeholder="e.g. 5.5" value={financial.currentYield||""} onChange={e=>u("currentYield",e.target.value)}/></F>
      </div>
      <div style={{marginTop:6,padding:"11px 14px",borderRadius:6,background:"#fef3c7",border:"1px solid #78350f40"}}>
        <p style={{fontSize:11,color:"#92400e"}}><span style={{color:C.amber,fontWeight:600}}>Cost methodology: </span>BCIS benchmark rates, Spon's M&E 2024, UKGBC Retrofit Study Jan 2024. P10/P50/P90 excl. VAT, OH&P (12–18%) and contingency (10–15%).</p>
      </div>
    </div>
  );
}

// ─── RESULTS ─────────────────────────────────────────────────────────────────
function Results({results,fund,asset,financial}) {
  const [tab,setTab] = useState(0);
  const c = sym(financial.currency||"GBP");
  const fmtC = v => fmt(v,c);
  const scColor = {LOW:C.green,MEDIUM:C.amber,HIGH:C.orange,"STRANDED NOW":C.red}[results.strandingRisk]||"#7c6fa0";
  const barData = results.actions.map(a=>({name:a.cat,base:Math.round(a.lo),mid:Math.round(a.mi-a.lo),hi:Math.round(a.hi-a.mi)})).filter(d=>d.base+d.mid+d.hi>0);

  return (
    <div style={{display:"flex",flexDirection:"column",gap:14}}>
      {/* Header */}
      <div style={{borderRadius:10,border:`1px solid ${results.ragColor}30`,background:`${results.ragColor}08`,padding:18}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:10,marginBottom:14}}>
          <div>
            <p style={{fontSize:9,color:C.muted,textTransform:"uppercase",letterSpacing:"0.12em",marginBottom:4}}>ESG Pre-Transaction Screening</p>
            <h2 style={{color:"#120c22",fontSize:"1.15rem",fontFamily:"'PT Sans',sans-serif"}}>{asset.address||"Asset Assessment"}</h2>
            <p style={{fontSize:11,color:C.muted,marginTop:2}}>{fund.name||"—"} · {fund.sfdrClass||"SFDR"} · {fund.fundType||"Core"}</p>
          </div>
          <div style={{borderRadius:7,border:`2px solid ${results.ragColor}`,background:`${results.ragColor}15`,padding:"10px 18px",textAlign:"center",flexShrink:0}}>
            <p style={{fontSize:9,color:results.ragColor,opacity:0.7,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:2}}>Decision</p>
            <p style={{fontSize:"1.15rem",fontWeight:700,color:results.ragColor,fontFamily:"monospace"}}>{results.ragLabel}</p>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
          {[
            {l:"ESG Alignment",v:`${results.alignment}%`,s:"to fund strategy",c:results.alignment>=70?C.green:results.alignment>=40?C.amber:C.red},
            {l:"Uplift Cost P50",v:fmtC(results.totalCost.mid),s:`${fmtC(results.totalCost.low)}–${fmtC(results.totalCost.high)}`,c:C.text},
            {l:"CRREM Stranding",v:fund.exitYear==="Evergreen"?"Evergreen":String(results.strandingYear),s:results.strandingRisk,c:scColor},
            {l:"CVaR % GAV",v:results.cvar?`${results.cvar.pctGAV}%`:"—",s:results.cvar?`${results.cvar.dq} · €${results.cvar.carbonPrice}/t`:"No GAV data",c:results.cvar?.pctGAV>5?C.red:results.cvar?.pctGAV>2?C.amber:C.green},
          ].map((m,i)=>(
            <div key={i} style={{background:C.bg3,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}>
              <p style={{fontSize:9,color:C.muted,marginBottom:3}}>{m.l}</p>
              <p style={{fontSize:"1.05rem",fontWeight:700,color:m.c,fontFamily:"monospace"}}>{m.v}</p>
              <p style={{fontSize:9,color:C.dim,marginTop:2}}>{m.s}</p>
            </div>
          ))}
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginTop:8}}>
          {[
            {l:"Data Confidence",v:`${results.confidence}%`,s:`${results.confBreakdown.filter(x=>x.status!=="estimated").length}/${results.confBreakdown.length} fields confirmed`,c:results.confidence>=70?C.green:results.confidence>=50?C.amber:C.red},
            {l:"EU Taxonomy",v:results.euTax?.isUK?"N/A (UK)":results.euTax?.overallAligned?"ALIGNED":results.euTax?.scMet?"SC MET":"NOT ALIGNED",s:"Activity 7.7",c:results.euTax?.isUK?C.muted:results.euTax?.overallAligned?C.green:results.euTax?.scMet?C.amber:C.red},
            {l:"UK MEES",v:results.mees?.applies?(results.mees.isResi?"RESI REGIME":results.mees.compliant?"COMPLIANT":"NON-COMPLIANT"):"N/A",s:results.mees?.applies?`EPC ${results.mees.effEPC} vs min E`:"Non-UK asset",c:results.mees?.applies&&!results.mees?.isResi?(results.mees?.compliant?C.green:C.red):C.muted},
            {l:"TNFD Nature",v:results.tnfd?.rag||"—",s:`${results.tnfd?.materialHazards?.length||0} material hazards`,c:results.tnfd?.ragColor||C.muted},
          ].map((m,i)=>(
            <div key={i} style={{background:C.bg3,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}>
              <p style={{fontSize:9,color:C.muted,marginBottom:3}}>{m.l}</p>
              <p style={{fontSize:"0.9rem",fontWeight:700,color:m.c,fontFamily:"monospace"}}>{m.v}</p>
              <p style={{fontSize:9,color:C.dim,marginTop:2}}>{m.s}</p>
            </div>
          ))}
        </div>
      </div>

      <SubTabs tabs={["Decision","EU Taxonomy","Physical Risk","EPBD & MEES","Fund Impact","Actions","TNFD / Nature","✓ Checklist","Market Context"]} active={tab} onChange={setTab}/>

      {/* TAB 0: DECISION */}
      {tab===0&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <Box>
            <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Fund Strategy Alignment</p>
            <ResponsiveContainer width="100%" height={200}>
              <RadarChart data={results.dimScores}>
                <PolarGrid stroke={C.border}/>
                <PolarAngleAxis dataKey="subject" tick={{fill:C.muted,fontSize:9}}/>
                <Radar dataKey="A" stroke={C.cyan} fill={C.cyan} fillOpacity={0.12} strokeWidth={1.5}/>
              </RadarChart>
            </ResponsiveContainer>
          </Box>
          <Box>
            <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>Data Confidence — <span style={{color:results.confidence>=70?C.green:C.amber}}>{results.confidence}%</span></p>
            <div style={{display:"flex",flexDirection:"column",gap:5}}>
              {results.confBreakdown.map((item,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:8}}>
                  <div style={{width:5,height:5,borderRadius:"50%",background:item.status==="confirmed"?C.green:C.amber,flexShrink:0}}/>
                  <span style={{fontSize:10,color:C.muted,flex:1}}>{item.label}</span>
                  <span style={{fontSize:9,color:item.status==="confirmed"?C.green:"#7c6fa0"}}>{item.status==="confirmed"?"✓":"~ est."}</span>
                </div>
              ))}
            </div>
          </Box>
        </div>
        {results.discount>0&&<Box s={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{flex:1}}>
            <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:6}}>Negotiation Position</p>
            <p style={{fontSize:12,color:"#7c6fa0",lineHeight:1.6,maxWidth:480}}>
              {results.ragDecision==="BUY"?"Asset viable within ESG budget. Minor vendor contribution negotiation available.":results.ragDecision==="CONDITIONAL"?"Negotiate vendor-funded works or price reduction tied to specific ESG works programme.":"Significant ESG capex required. Full discount needed or exclude from pipeline."}
            </p>
          </div>
          <div style={{textAlign:"right",flexShrink:0,marginLeft:16}}>
            <p style={{fontSize:9,color:C.muted,marginBottom:3}}>Recommended Discount</p>
            <p style={{fontSize:"1.8rem",fontWeight:700,color:C.amber,fontFamily:"monospace"}}>{results.discount}%</p>
            <p style={{fontSize:9,color:C.dim}}>of purchase price</p>
          </div>
        </Box>}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          {results.risks.length>0&&<Box s={{border:`1px solid ${C.red}25`,background:"#fee2e210"}}>
            <p style={{fontSize:10,color:C.red,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Key Risks</p>
            {results.risks.map((r,i)=><div key={i} style={{display:"flex",gap:7,marginBottom:7}}><span style={{color:C.red,fontSize:11,flexShrink:0}}>▲</span><span style={{fontSize:11,color:"#7c6fa0",lineHeight:1.5}}>{r}</span></div>)}
          </Box>}
          {results.opps.length>0&&<Box s={{border:`1px solid ${C.green}25`,background:"#d1fae510"}}>
            <p style={{fontSize:10,color:C.green,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Opportunities</p>
            {results.opps.map((o,i)=><div key={i} style={{display:"flex",gap:7,marginBottom:7}}><span style={{color:C.green,fontSize:9,flexShrink:0}}>●</span><span style={{fontSize:11,color:"#7c6fa0",lineHeight:1.5}}>{o}</span></div>)}
          </Box>}
        </div>
      </div>}

      {/* TAB 1: EU TAXONOMY */}
      {tab===1&&results.euTax&&<div style={{display:"flex",flexDirection:"column",gap:12}}>

        {/* UK Jurisdiction Warning */}
        {results.euTax.isUK&&<div style={{padding:"12px 16px",borderRadius:7,background:"#fef3c7",border:`1px solid ${C.amber}40`}}>
          <p style={{fontSize:12,color:C.amber,fontWeight:600,marginBottom:4}}>⚠ UK Asset — EU Taxonomy Does Not Apply</p>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}>The EU Taxonomy Regulation is EU law. UK assets are not subject to it post-Brexit. The UK Green Taxonomy is in development but not yet finalised or mandatory. UK SFDR-reporting funds should disclose UK assets as "not applicable" for EU Taxonomy purposes. MEES and EPC obligations under UK law apply separately.</p>
        </div>}

        {/* Status summary */}
        {!results.euTax.isUK&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
          {[
            {l:"7.7 Eligible",v:"ELIGIBLE",c:C.green,sub:"All RE acquisitions qualify"},
            {l:"CCM Alignment",v:results.euTax.overallAligned?"ALIGNED":results.euTax.scMet?"SC MET — DNSH PENDING":"NOT ALIGNED",c:results.euTax.overallAligned?C.green:results.euTax.scMet?C.amber:C.red,sub:results.euTax.keyGap},
            {l:"Screen Confidence",v:`${results.euTax.conf}%`,c:results.euTax.conf>=60?C.green:C.amber,sub:"Formal assessment always required"},
          ].map((m,i)=><Box key={i}><p style={{fontSize:9,color:C.muted,marginBottom:3}}>{m.l}</p><p style={{fontSize:"0.85rem",fontWeight:700,color:m.c,fontFamily:"monospace",lineHeight:1.2}}>{m.v}</p><p style={{fontSize:9,color:C.dim,marginTop:3}}>{m.sub}</p></Box>)}
        </div>}

        {/* Criteria */}
        {!results.euTax.isUK&&<Box>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:4}}>EU Taxonomy Activity 7.7 — Assessment</p>
          <p style={{fontSize:10,color:C.dim,marginBottom:12}}>Reg. (EU) 2021/2139 · CCM pathway · {parseInt(asset.constructionYear)||1990 > 2020 ? "Post-31/12/2020 building (NZEB track)":"Pre-31/12/2020 building (EPC A / top 15% PED track)"}</p>
          <div style={{display:"flex",flexDirection:"column",gap:7}}>
            {results.euTax.criteria.map((cr,i)=>(
              <div key={i} style={{padding:"10px 12px",borderRadius:5,background:C.bg3,border:`1px solid ${cr.met===true?`${C.green}20`:cr.met===false?`${C.red}20`:C.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:4}}>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",gap:5,marginBottom:4,flexWrap:"wrap"}}>
                      <span style={{display:"inline-flex",padding:"2px 8px",borderRadius:20,fontSize:10,background:cr.tag==="Substantial Contribution"?"#ede9fe":cr.tag==="DNSH"?"#ede9fe":"#f5f5f5",color:cr.tag==="Substantial Contribution"?"#5b21b6":cr.tag==="DNSH"?"#7c3aed":"#7c6fa0"}}>{cr.tag}</span>
                      <span style={{display:"inline-flex",padding:"2px 8px",borderRadius:20,fontSize:10,background:cr.met===true?"#d1fae5":cr.met===false?"#fee2e2":"#f1f5f9",color:cr.met===true?C.green:cr.met===false?C.red:"#7c6fa0"}}>
                        {cr.met===true?"✓ Met":cr.met===false?"✗ Fails":"⊘ Requires Assessment"}
                      </span>
                    </div>
                    <p style={{fontSize:11,color:C.text,fontWeight:500}}>{cr.c}</p>
                  </div>
                </div>
                <p style={{fontSize:10,color:C.muted,marginBottom:4,fontStyle:"italic"}}>{cr.r}</p>
                <p style={{fontSize:10,color:"#7c6fa0",lineHeight:1.55}}>{cr.d}</p>
              </div>
            ))}
          </div>
        </Box>}

        {/* CCA Alternative Pathway */}
        {!results.euTax.isUK&&<Box s={{background:C.bg3,border:`1px solid #2e1065`}}>
          <p style={{fontSize:10,color:"#7c3aed",textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:6}}>CCA Alternative Pathway</p>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.65}}>{results.euTax.ccaNote}</p>
        </Box>}

        {/* Country PED Benchmark */}
        {!results.euTax.isUK&&results.pedLookup&&<Box s={{border:`1px solid ${C.border}`}}>
          <p style={{fontSize:10,color:C.cyan,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Top 15% PED Benchmark — {results.pedLookup.country}</p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
            <div style={{padding:"10px 12px",borderRadius:5,background:C.bg3}}>
              <p style={{fontSize:9,color:C.muted,marginBottom:3}}>{results.pedLookup.type} Threshold</p>
              <p style={{fontSize:"1.1rem",fontWeight:700,color:C.cyan,fontFamily:"monospace"}}>{results.pedLookup.threshold} kWh/m²/yr</p>
              <p style={{fontSize:9,color:C.dim,marginTop:2}}>Assets at or below qualify as top 15%</p>
            </div>
            <div style={{padding:"10px 12px",borderRadius:5,background:C.bg3}}>
              <p style={{fontSize:9,color:C.muted,marginBottom:3}}>Asset PED Value</p>
              <p style={{fontSize:"1.1rem",fontWeight:700,fontFamily:"monospace",color:results.pedLookup.pedValue===null?C.amber:results.pedLookup.belowThreshold?C.green:C.red}}>
                {results.pedLookup.pedValue===null?"Not entered":results.pedLookup.pedValue+" kWh/m²/yr"}
              </p>
              <p style={{fontSize:9,color:C.dim,marginTop:2}}>
                {results.pedLookup.pedValue===null?"Enter operational PED in Asset tab":results.pedLookup.belowThreshold?"✓ Below threshold — top 15% pathway available":"✗ Exceeds threshold — EPC A track preferred"}
              </p>
            </div>
          </div>
          <p style={{fontSize:10,color:C.muted,lineHeight:1.6,marginBottom:6}}>
            <span style={{color:C.amber,fontWeight:600}}>⚠ Proxy values: </span>
            These thresholds are indicative estimates based on national building stock studies. Investment-grade taxonomy assessment requires commissioned country-specific evidence (e.g. national authority benchmarks, World Green Building Council studies, or property sector association data). The regulation requires "adequate evidence" — a proxy table alone does not satisfy this.
          </p>
          <p style={{fontSize:9,color:C.dim,fontStyle:"italic"}}>Source: {results.pedLookup.source}</p>
        </Box>}

        {/* Key legal correction note */}
        <Box s={{background:"#f0ebff",border:`1px solid ${C.border}`}}>
          <p style={{fontSize:10,color:C.cyan,marginBottom:5,fontWeight:600}}>⚖ Key legal points — Section 7.7 (2021/2139)</p>
          <div style={{fontSize:10,color:C.muted,lineHeight:1.8}}>
            <p>· DNSH criteria 3–6 (water, circular economy, pollution, biodiversity) are <span style={{color:"#120c22"}}>not specified</span> for Activity 7.7 — only DNSH to Climate Adaptation applies</p>
            <p>· EPC B does <span style={{color:"#120c22"}}>not satisfy</span> the CCM substantial contribution threshold — only EPC A or top 15% PED</p>
            <p>· Buildings built after 31/12/2020 use a different track: PED ≥10% below national NZEB, not EPC class</p>
            <p>· Non-residential buildings with HVAC output >290kW require BMS or Energy Performance Contract</p>
            <p>· Source: Commission Delegated Regulation (EU) 2021/2139 + EC Commission Notice C/2023/267 + INREV Dec 2024</p>
          </div>
        </Box>
      </div>}

      {/* TAB 2: PHYSICAL RISK */}
      {tab===2&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <div style={{padding:"11px 14px",borderRadius:6,background:"#f0ebff",border:`1px solid ${C.border2}50`,display:"flex",gap:10}}>
          <span style={{color:C.cyan,fontSize:13,flexShrink:0}}>ⓘ</span>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}><span style={{color:"#7c6fa0",fontWeight:600}}>Screening only: </span>Full climate risk assessment covering all 28 IPCC hazard categories required before exchange — a DNSH requirement for EU Taxonomy alignment.</p>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
          {[
            {l:"Flood Risk",v:asset.floodRisk||"Not entered",c:asset.floodRisk?.includes("High")?C.red:asset.floodRisk?.includes("Medium")?C.amber:asset.floodRisk?.includes("Low")?C.green:C.muted},
            {l:"Overheating",v:asset.overheatRisk||"Not entered",c:asset.overheatRisk==="High"?C.red:asset.overheatRisk==="Medium"?C.amber:asset.overheatRisk==="Low"?C.green:C.muted},
            {l:"Subsidence",v:asset.subsidenceRisk||"Not entered",c:asset.subsidenceRisk?.includes("High")?C.red:asset.subsidenceRisk?.includes("Medium")?C.amber:asset.subsidenceRisk?.includes("Low")?C.green:C.muted},
            {l:"Water Stress",v:asset.waterStress||"Not entered",c:asset.waterStress==="High"?C.red:asset.waterStress==="Medium"?C.amber:asset.waterStress==="Low"?C.green:C.muted},
          ].map((m,i)=><Box key={i}><p style={{fontSize:9,color:C.muted,marginBottom:3}}>{m.l}</p><p style={{fontSize:"0.85rem",fontWeight:700,color:m.c,fontFamily:"monospace",lineHeight:1.3}}>{m.v.split("—")[0].trim()}</p></Box>)}
        </div>
        <Box>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
            <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em"}}>Overall Physical Risk</p>
            <span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:RL[results.physRiskLevel]?.bg,color:RL[results.physRiskLevel]?.c}}>{results.physRiskLevel}</span>
          </div>
          {results.physRiskLevel==="Unknown"&&<p style={{fontSize:11,color:C.muted,lineHeight:1.6}}>No physical risk data entered — treated as neutral in alignment score. Commission a desktop screen to complete pre-IC screening.</p>}
          {results.physRiskLevel==="LOW"&&<p style={{fontSize:11,color:C.green,lineHeight:1.6}}>Physical risk profile acceptable. Standard monitoring recommended in asset management plan.</p>}
          {results.physRiskLevel==="MEDIUM"&&<p style={{fontSize:11,color:C.amber,lineHeight:1.6}}>Medium physical risk — flag for full assessment pre-exchange. May be manageable through adaptation measures but must be costed.</p>}
          {results.physRiskLevel==="HIGH"&&<p style={{fontSize:11,color:C.red,lineHeight:1.6}}>High physical risk — full climate risk assessment required before proceeding. May face insurance increases and brown discount at exit.</p>}
        </Box>
      </div>}

      {/* TAB 3: EPBD */}
      {tab===3&&results.epbd&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <div style={{padding:"12px 16px",borderRadius:7,background:C.bg2,border:`1px solid ${RL[results.epbd.riskLevel]?.c}30`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
            <p style={{fontSize:12,color:C.text,fontWeight:600}}>EPBD Overall Risk</p>
            <span style={{display:"inline-flex",alignItems:"center",padding:"3px 14px",borderRadius:20,fontSize:12,fontWeight:600,background:RL[results.epbd.riskLevel]?.bg,color:RL[results.epbd.riskLevel]?.c}}>{results.epbd.riskLevel}</span>
          </div>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}>{results.epbd.note}</p>
        </div>
        <Box>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>EPBD Recast 2024 — Risk Factors</p>
          {results.epbd.risks.length===0?<p style={{fontSize:11,color:C.green}}>✓ No significant EPBD risks identified.</p>:
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {results.epbd.risks.map((r,i)=>(
              <div key={i} style={{padding:"10px 12px",borderRadius:5,background:C.bg3,border:`1px solid ${RL[r.level]?.c}25`}}>
                <div style={{display:"flex",justifyContent:"space-between",gap:10,marginBottom:4}}>
                  <p style={{fontSize:11,color:C.text,fontWeight:500}}>{r.risk}</p>
                  <div style={{display:"flex",gap:5,flexShrink:0}}>
                    <span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:RL[r.level]?.bg,color:RL[r.level]?.c}}>{r.level}</span>
                    {r.year&&<span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:C.border,color:C.muted}}>{r.year}</span>}
                  </div>
                </div>
                <p style={{fontSize:10,color:C.muted,lineHeight:1.55}}>{r.detail}</p>
              </div>
            ))}
          </div>}
        </Box>
        <Box s={{background:C.bg3}}>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Key Obligations Timeline</p>
          {[
            {y:"2026",t:"National renovation plans. EPC reform — EPC A = zero-emission standard"},
            {y:"2027",t:"Strengthened EPC disclosure on sale/letting. Green lending restrictions tighten"},
            {y:"2028",t:"All new public buildings zero-emission. Smart Readiness Indicator mandatory"},
            {y:"2030",t:"All new buildings zero-emission. Non-residential worst-performing 16% must renovate"},
            {y:"2033",t:"Non-residential worst-performing 26% must meet minimum energy performance standards"},
            {y:"2040",t:"Residential worst-performing 26% renovated. Near-zero energy for all renovations"},
          ].map((item,i)=>(
            <div key={i} style={{display:"flex",gap:12,marginBottom:6,alignItems:"flex-start"}}>
              <span style={{fontSize:10,color:C.cyan,flexShrink:0,fontFamily:"monospace",marginTop:1}}>{item.y}</span>
              <p style={{fontSize:11,color:C.muted,lineHeight:1.5}}>{item.t}</p>
            </div>
          ))}
        </Box>
      </div>}

      {/* TAB 4: FUND IMPACT */}
      {tab===4&&results.fundImpact&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <Box>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:12}}>Impact of This Acquisition on Fund-Level Metrics</p>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div style={{padding:12,borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`}}>
              <p style={{fontSize:10,color:C.muted,marginBottom:8}}>EU Taxonomy Alignment</p>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:8}}>
                <div><p style={{fontSize:9,color:C.muted}}>Before</p><p style={{fontSize:"1.2rem",color:C.muted,fontWeight:600,fontFamily:"monospace"}}>{results.fundImpact.euTaxBefore}%</p></div>
                <span style={{color:C.dim,fontSize:16}}>→</span>
                <div style={{textAlign:"right"}}><p style={{fontSize:9,color:C.muted}}>After</p><p style={{fontSize:"1.2rem",fontWeight:700,fontFamily:"monospace",color:results.fundImpact.euTaxAfter>=(results.fundImpact.euTaxTarget||30)?C.green:results.fundImpact.euTaxAfter>results.fundImpact.euTaxBefore?C.cyan:C.red}}>{results.fundImpact.euTaxAfter}%</p></div>
              </div>
              <div style={{height:3,background:C.border,borderRadius:2,overflow:"hidden",marginBottom:4}}>
                <div style={{width:`${Math.min(100,(results.fundImpact.euTaxAfter/(results.fundImpact.euTaxTarget||30))*100)}%`,height:"100%",background:C.cyan,borderRadius:2}}/>
              </div>
              <div style={{display:"flex",justifyContent:"space-between"}}>
                <p style={{fontSize:9,color:C.dim}}>Target: {results.fundImpact.euTaxTarget||30}%</p>
                <p style={{fontSize:9,color:results.fundImpact.euTaxDelta>=0?C.green:C.red}}>{results.fundImpact.euTaxDelta>=0?"▲":""}{results.fundImpact.euTaxDelta}%</p>
              </div>
            </div>
            <div style={{padding:12,borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`}}>
              <p style={{fontSize:10,color:C.muted,marginBottom:8}}>CRREM Pathway</p>
              <div style={{marginBottom:6}}>
                <span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:{LOW:"#d1fae5",MEDIUM:"#fef3c7",HIGH:"#fee2e2","STRANDED NOW":"#fee2e2"}[results.strandingRisk],color:{LOW:C.green,MEDIUM:C.amber,HIGH:C.orange,"STRANDED NOW":C.red}[results.strandingRisk]}}>
                  {results.strandingRisk}{fund.exitYear!=="Evergreen"?" — "+results.strandingYear:""}
                </span>
              </div>
              <p style={{fontSize:10,color:C.muted,lineHeight:1.6}}>{results.strandingRisk==="LOW"?"Asset aligned with fund NZC pathway. Positive contribution to portfolio CRREM trajectory.":"Stranding risk — ESG capex plan required within hold to protect exit value."}</p>
            </div>
            <div style={{padding:12,borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`}}>
              <p style={{fontSize:10,color:C.muted,marginBottom:6}}>GRESB Impact</p>
              <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}>{fund.gresbScore2025?`Previous score: ${fund.gresbScore2025}/100. `:""}{fund.gresbTarget&&fund.gresbTarget!=="No target set"?`Target: ${fund.gresbTarget}. `:""}{results.euTax?.overallAligned?"EU Tax alignment contributes positively to GRESB RA6 (ESG DD indicator).":"Planned upgrades will improve GRESB Performance score over hold."}</p>
            </div>
            <div style={{padding:12,borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`}}>
              <p style={{fontSize:10,color:C.muted,marginBottom:6}}>PAI 18 — Energy-Inefficient Real Estate</p>
              <div style={{marginBottom:6}}>
                {(asset.epcRating==="A")
                  ?<span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:"#d1fae5",color:C.green}}>✓ EPC A — not PAI 18 adverse</span>
                  :<span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:"#fee2e2",color:C.red}}>✗ PAI 18 adverse indicator</span>}
              </div>
              <p style={{fontSize:10,color:C.muted,lineHeight:1.5}}>{(fund.sfdrClass||"").includes("8")||(fund.sfdrClass||"").includes("9")?"Must disclose PAI 18 in SFDR annual reports. ":""}PAI 18 classifies assets below EPC A (or top 15% national PED) as energy-inefficient real estate. EPC B and below triggers the indicator.</p>
            </div>
          </div>
        </Box>

        {/* BREEAM In-Use staleness */}
        {results.breeamStaleness&&<Box s={{border:`1px solid ${results.breeamStaleness.statusColor}30`}}>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>BREEAM In-Use Certificate Status</p>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
            <span style={{display:"inline-flex",padding:"3px 12px",borderRadius:20,fontSize:11,background:`${results.breeamStaleness.statusColor}15`,color:results.breeamStaleness.statusColor,fontWeight:600}}>
              {results.breeamStaleness.certStale?"⚠ STALE":results.breeamStaleness.certValid?"✓ VALID":"⊘ UNKNOWN"}
            </span>
          </div>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}>{results.breeamStaleness.status}</p>
          <p style={{fontSize:10,color:C.dim,marginTop:6}}>Source: BRE BREEAM In-Use scheme documentation (v5/v6) — certificate validity period {BREEAM_CERT_VALIDITY_YRS} years. Stale certificates cannot be used for marketing, reporting or fund alignment purposes without re-assessment.</p>
        </Box>}

        {/* Green Premium Calculator */}
        {results.greenPremium&&<Box s={{border:`1px solid ${C.green}25`,background:"#d1fae508"}}>
          <p style={{fontSize:10,color:C.green,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:4}}>Green Premium — Certification Uplift Scenarios</p>
          <p style={{fontSize:10,color:C.dim,marginBottom:12}}>On achievement of {results.greenPremium.targetCert} certification. Scenario parameters — not deterministic assumptions.</p>
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:10}}>
            {[
              {l:"Capital Value Uplift",lo:fmt(results.greenPremium.capvalUplift.low,c),mid:fmt(results.greenPremium.capvalUplift.mid,c),hi:fmt(results.greenPremium.capvalUplift.high,c),pct:`${GREEN_PREMIUMS.capval.low}–${GREEN_PREMIUMS.capval.high}%`},
              ...(results.greenPremium.rentUpliftAbs?[{l:"Rent Uplift (Annual)",lo:fmt(results.greenPremium.rentUpliftAbs.low,c),mid:fmt(results.greenPremium.rentUpliftAbs.mid,c),hi:fmt(results.greenPremium.rentUpliftAbs.high,c),pct:`${GREEN_PREMIUMS.rent.low}–${GREEN_PREMIUMS.rent.high}%`}]:[]),
              {l:"Exit Yield Shift",lo:`${GREEN_PREMIUMS.exitYield.high}bps`,mid:`${GREEN_PREMIUMS.exitYield.mid}bps`,hi:`${GREEN_PREMIUMS.exitYield.low}bps`,pct:"yield compression"},
            ].map((m,i)=>(
              <div key={i} style={{padding:"10px 12px",borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`}}>
                <p style={{fontSize:9,color:C.muted,marginBottom:4}}>{m.l}</p>
                <p style={{fontSize:"0.9rem",fontWeight:700,color:C.green,fontFamily:"monospace"}}>{m.mid}</p>
                <p style={{fontSize:9,color:C.dim,marginTop:2}}>{m.lo} — {m.hi}</p>
                <p style={{fontSize:9,color:"#7c6fa0",marginTop:2}}>{m.pct}</p>
              </div>
            ))}
          </div>
          <p style={{fontSize:9,color:C.dim,lineHeight:1.6,fontStyle:"italic"}}>{results.greenPremium.disclaimer}</p>
        </Box>}

        {/* Scoping router log */}
        <Box s={{background:C.bg3}}>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>Scoping Router — Engines Triggered</p>
          <p style={{fontSize:10,color:C.dim,marginBottom:10}}>Principle: "default off, reason on" — each engine runs only if the fund blueprint or jurisdiction requires it.</p>
          {results.enginesRun.map((e,i)=>(
            <div key={i} style={{display:"flex",gap:10,marginBottom:6,alignItems:"flex-start"}}>
              <span style={{fontSize:10,color:C.cyan,flexShrink:0,marginTop:1}}>▶</span>
              <div>
                <span style={{fontSize:11,color:"#120c22",fontWeight:500}}>{e.name}</span>
                <span style={{fontSize:10,color:C.muted}}> — {e.reason}</span>
              </div>
            </div>
          ))}
        </Box>
      </div>}

      {/* TAB 5: ACTIONS */}
      {tab===5&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        {barData.length>0&&<Box>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:4}}>ESG Uplift Cost by Category</p>
          <p style={{fontSize:10,color:C.dim,marginBottom:12}}>P10 / P50 / P90 ({c})</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={barData} layout="vertical" margin={{left:20,right:20}}>
              <XAxis type="number" tick={{fill:C.muted,fontSize:9}} tickFormatter={v=>v>=1e6?`${c}${(v/1e6).toFixed(1)}M`:v>=1e3?`${c}${(v/1e3).toFixed(0)}K`:`${c}${v}`}/>
              <YAxis type="category" dataKey="name" tick={{fill:"#7c6fa0",fontSize:9}} width={140}/>
              <RTooltip contentStyle={{background:C.bg3,border:`1px solid ${C.border}`,borderRadius:4,fontSize:10}} formatter={(v,n)=>[`${c}${Math.round(v).toLocaleString()}`,n==="base"?"P10":n==="mid"?"P50":"P90"]}/>
              <Bar dataKey="base" stackId="a" fill="#ede9fe"/>
              <Bar dataKey="mid" stackId="a" fill="#7c3aed"/>
              <Bar dataKey="hi" stackId="a" fill="#5b21b6"/>
            </BarChart>
          </ResponsiveContainer>
        </Box>}
        <Box>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>Required Actions</p>
          <div style={{display:"flex",flexDirection:"column",gap:7}}>
            {results.actions.length===0&&<p style={{fontSize:11,color:C.green}}>✓ No material ESG actions identified with current inputs.</p>}
            {results.actions.map((a,i)=>(
              <div key={i} style={{padding:"10px 12px",borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10}}>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",gap:5,marginBottom:5,flexWrap:"wrap"}}>
                      <span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:{Critical:"#fee2e2",High:"#fef3c7",Medium:"#ede9fe",Low:C.border}[a.priority],color:{Critical:C.red,High:C.orange,Medium:"#5b21b6",Low:C.muted}[a.priority]}}>{a.priority}</span>
                      {a.reg&&<span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:"#ede9fe",color:"#7c3aed"}}>Regulatory</span>}
                      <span style={{display:"inline-flex",alignItems:"center",padding:"3px 10px",borderRadius:20,fontSize:11,background:C.border,color:C.muted}}>{a.cat}</span>
                    </div>
                    <p style={{fontSize:11,color:C.text}}>{a.desc}</p>
                  </div>
                  <div style={{textAlign:"right",flexShrink:0}}>
                    <p style={{fontSize:"0.95rem",fontWeight:600,color:"#120c22",fontFamily:"monospace"}}>{fmtC(a.mi)}</p>
                    <p style={{fontSize:9,color:C.dim}}>{fmtC(a.lo)}–{fmtC(a.hi)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {results.actions.length>0&&<div style={{marginTop:10,paddingTop:10,borderTop:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontSize:11,color:C.muted}}>Total ESG Uplift — P50</span>
            <span style={{fontSize:"1.1rem",fontWeight:700,color:"#120c22",fontFamily:"monospace"}}>{fmtC(results.totalCost.mid)}</span>
          </div>}
        </Box>
        <Box s={{background:C.bg3}}>
          <p style={{fontSize:10,color:C.muted,lineHeight:1.7}}>All costs indicative P10/P50/P90. Exclude VAT, OH&P (12–18%) and contingency (10–15%). Sources: BCIS, Spon's M&E 2024, UKGBC Retrofit Study Jan 2024, Gardiner & Theobald.</p>
        </Box>
      </div>}

      {/* TAB 6: TNFD / NATURE */}
      {tab===6&&results.tnfd&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <div style={{padding:"11px 14px",borderRadius:6,background:"#f0ebff",border:`1px solid ${C.border2}50`,display:"flex",gap:10}}>
          <span style={{color:C.cyan,fontSize:13,flexShrink:0}}>ⓘ</span>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}><span style={{color:"#7c6fa0",fontWeight:600}}>TNFD LEAP — Desktop screening grade: </span>Locate → Evaluate → Assess → Prepare. Site-specific ecological assessment required for investment-grade nature risk. Source: TNFD Recommendations v1.0 (Sept 2023) + LEAP approach guidance.</p>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
          {[
            {l:"TNFD RAG",v:results.tnfd.rag,c:results.tnfd.ragColor},
            {l:"Material Hazards",v:`${results.tnfd.materialHazards.length}`,c:results.tnfd.materialHazards.length>1?C.red:results.tnfd.materialHazards.length===1?C.amber:C.green},
            {l:"Nature Objective",v:results.tnfd.natureObjective?"ACTIVE":"Not set",c:results.tnfd.natureObjective?C.cyan:C.muted},
          ].map((m,i)=><Box key={i}><p style={{fontSize:9,color:C.muted,marginBottom:3}}>{m.l}</p><p style={{fontSize:"0.9rem",fontWeight:700,color:m.c,fontFamily:"monospace"}}>{m.v}</p></Box>)}
        </div>
        <Box>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>L — Locate: Hazard Screening</p>
          <div style={{display:"flex",flexDirection:"column",gap:5}}>
            {results.tnfd.locate.map((h,i)=>(
              <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 10px",borderRadius:4,background:C.bg3,border:`1px solid ${h.priority==="High"?`${C.red}25`:h.priority==="Medium"?`${C.amber}20`:C.border}`}}>
                <div>
                  <span style={{fontSize:10,color:"#7c6fa0"}}>{h.h}</span>
                  <span style={{fontSize:9,color:C.muted,marginLeft:8}}>{h.cat}</span>
                </div>
                <span style={{display:"inline-flex",padding:"2px 8px",borderRadius:12,fontSize:10,background:h.priority==="High"?"#fee2e2":h.priority==="Medium"?"#fef3c7":"#f1f5f9",color:h.priority==="High"?C.red:h.priority==="Medium"?C.amber:C.muted}}>{h.priority}</span>
              </div>
            ))}
          </div>
        </Box>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <Box>
            <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>E — Evaluate: Dependencies</p>
            {results.tnfd.evaluate.dependencies.map((d,i)=>(
              <div key={i} style={{marginBottom:6}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
                  <span style={{fontSize:10,color:"#7c6fa0"}}>{d.dep}</span>
                  <span style={{fontSize:9,color:d.relevance==="High"?C.amber:C.muted}}>{d.relevance}</span>
                </div>
                <p style={{fontSize:9,color:C.dim}}>{d.basis}</p>
              </div>
            ))}
          </Box>
          <Box>
            <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>E — Evaluate: Impacts</p>
            {results.tnfd.evaluate.impacts.map((imp,i)=>(
              <div key={i} style={{marginBottom:6}}>
                <div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
                  <span style={{fontSize:10,color:"#7c6fa0"}}>{imp.imp}</span>
                  <span style={{fontSize:9,color:imp.mag==="High"?C.amber:C.muted}}>{imp.mag}</span>
                </div>
                <p style={{fontSize:9,color:C.dim}}>{imp.basis}</p>
              </div>
            ))}
          </Box>
        </div>
        <Box s={{border:`1px solid ${C.green}25`}}>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>P — Prepare: Recommended Actions</p>
          {results.tnfd.actions.length===0?<p style={{fontSize:11,color:C.green}}>✓ No high-priority nature actions from desktop screening.</p>:
          results.tnfd.actions.map((a,i)=>(
            <div key={i} style={{display:"flex",gap:8,marginBottom:6}}>
              <span style={{color:"#10b981",fontSize:10,flexShrink:0,marginTop:1}}>→</span>
              <p style={{fontSize:11,color:"#7c6fa0",lineHeight:1.5}}>{a}</p>
            </div>
          ))}
          <p style={{fontSize:9,color:C.dim,marginTop:8,fontStyle:"italic"}}>{results.tnfd.screening}</p>
        </Box>
      </div>}

      {/* TAB 7: VERIFICATION CHECKLIST */}
      {tab===7&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <div style={{padding:"11px 14px",borderRadius:6,background:"#f0ebff",border:`1px solid ${C.border2}50`,display:"flex",gap:10}}>
          <span style={{color:C.cyan,fontSize:13,flexShrink:0}}>ⓘ</span>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.6}}><span style={{color:"#7c6fa0",fontWeight:600}}>Verification checklist: </span>Actions ranked by criticality. Blocker items must be resolved before exchange. Evidence-trail requirement per EU Taxonomy anti-greenwashing obligations.</p>
        </div>
        {["Critical","High","Medium"].map(pri=>{
          const items = (results.verificationChecklist||[]).filter(i=>i.priority===pri);
          if (!items.length) return null;
          return (
            <Box key={pri} s={{border:`1px solid ${pri==="Critical"?`${C.red}25`:pri==="High"?`${C.amber}20`:C.border}`}}>
              <p style={{fontSize:10,color:pri==="Critical"?C.red:pri==="High"?C.amber:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>{pri} {pri==="Critical"?"— BLOCKS EXCHANGE":pri==="High"?"— RESOLVE PRE-IC":""}</p>
              <div style={{display:"flex",flexDirection:"column",gap:6}}>
                {items.map((it,i)=>(
                  <div key={i} style={{padding:"9px 12px",borderRadius:5,background:C.bg3,border:`1px solid ${C.border}`,display:"flex",gap:10,alignItems:"flex-start"}}>
                    <span style={{color:pri==="Critical"?C.red:pri==="High"?C.amber:C.muted,flexShrink:0,fontSize:12,marginTop:1}}>{pri==="Critical"?"⊘":pri==="High"?"△":"○"}</span>
                    <div style={{flex:1}}>
                      <p style={{fontSize:11,color:"#120c22",lineHeight:1.5}}>{it.item}</p>
                      <div style={{display:"flex",gap:5,marginTop:5,flexWrap:"wrap"}}>
                        <span style={{display:"inline-flex",padding:"1px 7px",borderRadius:10,fontSize:9,background:C.border,color:C.muted}}>{it.engine}</span>
                        {it.blocker&&<span style={{display:"inline-flex",padding:"1px 7px",borderRadius:10,fontSize:9,background:"#fee2e2",color:C.red}}>Blocks alignment</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Box>
          );
        })}
      </div>}

      {/* TAB 8: MARKET CONTEXT */}
      {tab===8&&<div style={{display:"flex",flexDirection:"column",gap:12}}>
        <Box s={{border:`1px solid ${C.cyan}20`}}>
          <p style={{fontSize:10,color:C.cyan,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:4}}>Competitive Positioning</p>
          <p style={{fontSize:11,color:C.muted,lineHeight:1.7,marginBottom:10}}>The tool's differentiator is <span style={{color:"#120c22"}}>fund-policy-driven scoping + regulatory engine stack + financial translation at deal speed</span>, anchored in official rule texts and evidence trails. This is a different workflow from existing ESG data management platforms.</p>
          <p style={{fontSize:10,color:C.dim,lineHeight:1.6}}>Source: research document — Deepki 2025 report, Measurabl platform, SIERA/EVORA, Climate X Spectra; reviewed against product positioning claims.</p>
        </Box>
        {MARKET_LANDSCAPE.map((co,i)=>(
          <div key={i} style={{padding:"12px 14px",borderRadius:7,background:C.bg3,border:`1px solid ${C.border}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
              <p style={{fontSize:12,color:"#120c22",fontWeight:600}}>{co.name}</p>
              <a href={`https://${co.url}`} target="_blank" rel="noreferrer" style={{fontSize:9,color:C.cyan,textDecoration:"none"}}>{co.url} ↗</a>
            </div>
            <p style={{fontSize:10,color:C.muted,marginBottom:4}}><span style={{color:"#7c6fa0"}}>Focus: </span>{co.focus}</p>
            <p style={{fontSize:10,color:C.muted,marginBottom:6}}><span style={{color:"#7c6fa0"}}>Scale: </span>{co.scale}</p>
            <div style={{padding:"7px 10px",borderRadius:4,background:`${C.green}08`,border:`1px solid ${C.green}15`}}>
              <p style={{fontSize:10,color:C.green}}>↳ Gap vs this tool: <span style={{color:"#7c6fa0"}}>{co.gap}</span></p>
            </div>
          </div>
        ))}
        <Box s={{background:C.bg3}}>
          <p style={{fontSize:10,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8}}>This Tool's Differentiators</p>
          {[
            "Fund-blueprint layer encodes binding ESG strategy — each engine scoped per policy, not run blanket",
            "Regulatory engines tied to versioned rule texts (2021/2139, MEES Regs 2015, EPBD 2024/1275, TNFD v1.0)",
            "Deal-speed workflow: fund → asset → financial → IC memo in one session",
            "Financial translation: CVaR (CRREM methodology), capex P10/P50/P90, green premium scenarios",
            "Jurisdiction routing: EU Taxonomy vs UK MEES vs EPBD — no conflation",
            "Evidence trail: every conclusion traceable to rule text or data source (anti-greenwashing)",
          ].map((d,i)=>(
            <div key={i} style={{display:"flex",gap:8,marginBottom:6}}>
              <span style={{color:C.cyan,fontSize:10,flexShrink:0}}>✦</span>
              <p style={{fontSize:11,color:"#7c6fa0",lineHeight:1.5}}>{d}</p>
            </div>
          ))}
        </Box>
      </div>}
    </div>
  );
}

// ─── APP ─────────────────────────────────────────────────────────────────────
const GLOBAL_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #ffffff; font-family: 'Instrument Sans', 'PT Sans', sans-serif; }
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: #f0ebff; }
  ::-webkit-scrollbar-thumb { background: #7c3aed; border-radius: 2px; }
  select option { background: #f0ebff; color: #120c22; }
`;

export default function App() {
  const [step, setStep] = useState(1);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  const [fund, setFund] = useState({
    name:"", fundType:"Core", regulatoryRegime:"SFDR (EU-domiciled)",
    sfdrClass:"Article 8 — Promotes E/S characteristics",
    epcTarget:"B", greenCertType:"BREEAM", greenBuildingTarget:"Excellent",
    netZeroYear:"2040", nzFramework:"CRREM 1.5°C pathway", crremScenario:"1.5°C",
    euTaxTarget:"30", carbonTarget:"", energyTarget:"", exitYear:"",
    epcFloor:"E", gresbParticipant:"Yes — active participant",
    gresbScore2025:"", gresbTarget:"No target set",
    portfolioAssets:"", portfolioGAV:"", currentEuTax:"",
    currentGresbScore:"", currentEpcBPct:"", currentAvgEPC:"D",
    fossilExclusion:"Gas heating only", vintageYear:"", fundSize:"",
    fundSizeCcy:"GBP", geographies:"Pan-European", minSustainableInv:""
  });

  const [asset, setAsset] = useState({
    address:"", country:"", uprn:"", assetType:"Office", constructionYear:"", gia:"",
    epcRating:"Unknown", certDate:"", greenCert:"Unknown", heatingSystem:"Unknown",
    glazingType:"Unknown", bmsAge:"Unknown", hasLED:"Unknown",
    hasSolarPV:"Unknown", hasEVCharging:"Unknown",
    dataSource:"No data available", electricityIntensity:"", gasIntensity:"",
    carbonIntensity:"", pedValue:"", dataCoverageYear:"2024",
    occupancy:"", vacancyPct:"", meterBoundary:"Unknown", leaseType:"Unknown",
    onSiteGenKwh:"", ppaInPlace:"Unknown",
    floodRisk:"Unknown", floodType:"N/A", overheatRisk:"Unknown",
    subsidenceRisk:"Unknown", waterStress:"Unknown", physRiskProvider:"None / desktop"
  });

  const [financial, setFinancial] = useState({
    purchasePrice:"", holdingPeriod:"7", esgBudget:"",
    currency:"GBP", currentRent:"", currentYield:""
  });

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@300;400;500;600&display=swap";
    document.head.appendChild(link);
    const style = document.createElement("style");
    style.textContent = GLOBAL_CSS;
    document.head.appendChild(style);
    return () => { document.head.removeChild(link); document.head.removeChild(style); };
  }, []);

  const calc = () => {
    try {
      setError(null);
      const r = runAssessment(fund, asset, financial);
      setResults(r);
      setStep(4);
    } catch(e) {
      setError(e.message);
      console.error(e);
    }
  };

  const steps = [{n:1,l:"Fund Strategy"},{n:2,l:"Asset"},{n:3,l:"Financials"},{n:4,l:"Assessment"}];

  return (
    <div style={{minHeight:"100vh",background:C.bg,color:C.text}}>
      {/* Header */}
      <div style={{background:C.bg2,borderBottom:`1px solid ${C.border}`,padding:"12px 24px",position:"sticky",top:0,zIndex:20}}>
        <div style={{maxWidth:940,margin:"0 auto",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div style={{display:"flex",alignItems:"center"}}>
            <svg width="100" height="27" viewBox="0 0 148 44" xmlns="http://www.w3.org/2000/svg">
              <path d="M22 2C28 8 40 18 40 30A18 18 0 0 1 4 30C4 18 16 8 22 2Z" fill="#7c3aed"/>
              <circle cx="22" cy="14" r="4" fill="white"/>
              <rect x="19.5" y="21" width="5" height="13" rx="2.5" fill="white"/>
              <text x="48" y="31" fontFamily="'Instrument Sans',sans-serif" fontSize="26" fontWeight="700" fill="#120c22">ntrinsi</text>
            </svg>
          </div>
          <div style={{display:"flex",gap:4}}>
            {steps.map(s=>(
              <button key={s.n} onClick={()=>s.n<=step?setStep(s.n):null}
                style={{padding:"5px 13px",borderRadius:4,fontSize:11,fontWeight:500,border:`1px solid ${step===s.n?C.cyan:C.border}`,background:step===s.n?"#7c3aed20":"transparent",color:step===s.n?C.cyan:s.n<step?C.muted:C.border,cursor:s.n<=step?"pointer":"default"}}>
                {s.n<step&&s.n!==step?"✓ ":""}{s.n}. {s.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{maxWidth:940,margin:"0 auto",padding:"24px 24px 60px"}}>
        {/* Progress bar */}
        {step<4&&<div style={{display:"flex",gap:3,marginBottom:22}}>
          {[1,2,3].map(n=><div key={n} style={{flex:1,height:2,borderRadius:2,background:n<=step?"#7c3aed":C.border}}/>)}
        </div>}

        {/* Error display */}
        {error&&<div style={{padding:"12px 16px",borderRadius:6,background:"#fee2e2",border:`1px solid ${C.red}40`,marginBottom:16,color:C.red,fontSize:12}}>
          ⚠ Error running assessment: {error}. Please check your inputs and try again.
        </div>}

        {step===1&&<Step1Fund fund={fund} setFund={setFund}/>}
        {step===2&&<Step2Asset asset={asset} setAsset={setAsset}/>}
        {step===3&&<Step3Financial financial={financial} setFinancial={setFinancial}/>}
        {step===4&&results&&<Results results={results} fund={fund} asset={asset} financial={financial}/>}

        {step<4&&(
          <div style={{display:"flex",justifyContent:"space-between",marginTop:24,paddingTop:16,borderTop:`1px solid ${C.border}`}}>
            <button onClick={()=>setStep(s=>Math.max(1,s-1))} disabled={step===1}
              style={{padding:"9px 22px",borderRadius:4,fontSize:13,background:"none",border:`1px solid ${C.border}`,color:step===1?C.border:C.muted,cursor:step===1?"not-allowed":"pointer"}}>
              Back
            </button>
            <button onClick={step===3?calc:()=>setStep(s=>s+1)}
              style={{padding:"9px 26px",borderRadius:4,fontSize:13,fontWeight:600,background:step===3?"#7c3aed":"transparent",border:`1px solid ${step===3?"#7c3aed":C.dim}`,color:step===3?"#fff":C.muted,cursor:"pointer"}}>
              {step===3?"Run ESG Assessment →":"Next →"}
            </button>
          </div>
        )}

        {step===4&&(
          <div style={{display:"flex",gap:10,marginTop:18,paddingTop:16,borderTop:`1px solid ${C.border}`}}>
            <button onClick={()=>{setStep(1);setResults(null);setError(null);}}
              style={{padding:"8px 18px",borderRadius:4,fontSize:12,background:"none",border:`1px solid ${C.border}`,color:C.muted,cursor:"pointer"}}>
              ← New Assessment
            </button>
            <button onClick={()=>setStep(2)}
              style={{padding:"8px 18px",borderRadius:4,fontSize:12,background:"none",border:`1px solid ${C.dim}`,color:"#7c6fa0",cursor:"pointer"}}>
              Edit Inputs
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
