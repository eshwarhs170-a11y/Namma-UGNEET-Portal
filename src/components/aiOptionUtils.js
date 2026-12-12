// Pure helpers for the AI option-entry strategy generator.
// Kept out of AiOptionAnalyser.jsx so that file only exports a component
// (required for React Fast Refresh).

// Expanded category eligibility according to KEA & AIQ Counselling seat allotment rules
export function getEligibleCategories(userCategory, dataset = 'KEA') {
  const cat = (userCategory || (dataset === 'AIQ' ? 'GN' : 'GM')).trim();
  const catUpper = cat.toUpperCase();
  const eligible = new Set();

  if (dataset === 'AIQ') {
    // Open / General merit is available to all candidates in AIQ
    eligible.add('GN');
    eligible.add('Open');
    eligible.add('OPN');
    eligible.add(cat);
    eligible.add(catUpper);

    if (catUpper.includes('OBC') || catUpper.includes('BC')) {
      eligible.add('OBC');
      eligible.add('BC');
      eligible.add('OBC-NCL');
    }
    if (catUpper.includes('EWS') || catUpper.includes('EW')) {
      eligible.add('EWS');
      eligible.add('EW');
    }
    if (catUpper.includes('SC')) {
      eligible.add('SC');
    }
    if (catUpper.includes('ST')) {
      eligible.add('ST');
    }
    return eligible;
  }

  // KEA Category Expansion
  eligible.add('GM');
  // GMP = General Merit Private (Karnataka domicile open merit seat in private colleges)
  eligible.add('GMP');
  eligible.add('OPN');
  eligible.add(cat);
  eligible.add(catUpper);

  if (catUpper === 'GM') return eligible;

  // Rural quota: eligible for GMR, parent category General, and parent base
  if (catUpper.endsWith('R')) {
    eligible.add('GMR');
    const base = catUpper.slice(0, -1);
    eligible.add(base + 'G');
    eligible.add(base);
  }

  // Kannada Medium quota
  if (catUpper.endsWith('K')) {
    eligible.add('GMK');
    const base = catUpper.slice(0, -1);
    eligible.add(base + 'G');
    eligible.add(base);
  }

  // Hyderabad-Karnataka / 371(J) quota
  if (catUpper.endsWith('H')) {
    eligible.add('GMH');
    eligible.add('GMPH');
    const base = catUpper.slice(0, -1);
    eligible.add(base);
    if (base.endsWith('R')) eligible.add('GMRH');
    if (base.endsWith('K')) eligible.add('GMKH');
  }

  // General quota of category
  if (catUpper.endsWith('G')) {
    const base = catUpper.slice(0, -1);
    eligible.add(base);
  }

  // Category families
  if (catUpper.startsWith('3B')) { eligible.add('3B'); eligible.add('3BG'); }
  if (catUpper.startsWith('3A')) { eligible.add('3A'); eligible.add('3AG'); }
  if (catUpper.startsWith('2B')) { eligible.add('2B'); eligible.add('2BG'); }
  if (catUpper.startsWith('2A')) { eligible.add('2A'); eligible.add('2AG'); }
  if (catUpper.startsWith('1'))  { eligible.add('1');  eligible.add('1G'); }
  if (catUpper.startsWith('SC')) { eligible.add('SC'); eligible.add('SCG'); }
  if (catUpper.startsWith('ST')) { eligible.add('ST'); eligible.add('STG'); }

  return eligible;
}

// Special reservation quotas to exclude from general calculation unless candidate specifically belongs to them
export const SPECIAL_QUOTAS = new Set(['PH', 'PHM', 'XD', 'SPO', 'NCC', 'DEF', 'JK', 'SP', 'DF']);

// Fee tier bracket helper: lower amount = lower tier number (1 is cheapest)
// "less amount give first": Govt (1) -> Govt in Pvt (2) -> Private (3) -> High/Management (4)
export function getFeeTier(fees, stream) {
  const f = Number(fees) || 0;
  if (stream === 'DENTAL') {
    if (f <= 65000) return 1; // Govt Dental (~₹50k)
    if (f <= 150000) return 2; // Govt Quota in Pvt Dental (~₹96k)
    if (f <= 600000) return 3; // Standard Private Dental (~₹4-5L)
    return 4; // High / Deemed / Management Dental
  }
  if (stream === 'AYUSH') {
    if (f <= 75000) return 1; // Govt AYUSH (~₹25k-₹65k)
    if (f <= 175000) return 2; // Govt Quota in Pvt AYUSH (~₹1.5L)
    if (f <= 400000) return 3; // Standard Private AYUSH (~₹3L)
    return 4; // High / Management AYUSH
  }
  // MEDICAL (MBBS)
  if (f <= 75000) return 1; // Govt Medical Colleges (BMC, MMC, etc. ~₹65k)
  if (f <= 175000) return 2; // Govt Quota in Private Colleges (~₹1.5L)
  if (f <= 1300000) return 3; // Standard Private Quota (~₹12L)
  return 4; // High Quotas / Deemed / NRI / Management (₹22L - ₹45L+)
}

// Stream-tailored fee brackets according to real KEA & AIQ fee structures
export const BUDGET_OPTIONS_BY_STREAM = {
  MEDICAL: [
    { value: 50000000, label: 'No Fee Limit (Any Budget / Up to ₹50L+)' },
    { value: 4550000, label: 'Up to ₹45 Lakh / yr (Institutional / NRI / MNG Quota)' },
    { value: 3800000, label: 'Up to ₹38 Lakh / yr (Deemed / High Quotas)' },
    { value: 2600000, label: 'Up to ₹26 Lakh / yr (Ramaiah / Sapthagiri / PES Private Quota)' },
    { value: 1650000, label: 'Up to ₹16.5 Lakh / yr (Higher Private Quota)' },
    { value: 1250000, label: 'Up to ₹12.5 Lakh / yr (Standard ₹12L Private MBBS)' },
    { value: 165000, label: 'Up to ₹1.65 Lakh / yr (Govt Quota in Private Colleges)' },
    { value: 75000, label: 'Up to ₹75,000 / yr (Government Colleges Only)' },
  ],
  DENTAL: [
    { value: 50000000, label: 'No Fee Limit (Any Budget / All Dental Quotas)' },
    { value: 1100000, label: 'Up to ₹11 Lakh / yr (Deemed / Management Dental)' },
    { value: 870000, label: 'Up to ₹8.7 Lakh / yr (Higher Private Dental Quota)' },
    { value: 500000, label: 'Up to ₹5 Lakh / yr (Standard Private Dental Quota)' },
    { value: 125000, label: 'Up to ₹1.25 Lakh / yr (Govt Quota in Private Dental)' },
    { value: 75000, label: 'Up to ₹75,000 / yr (Government Dental Colleges Only)' },
  ],
  AYUSH: [
    { value: 50000000, label: 'No Fee Limit (Any Budget / All AYUSH Quotas)' },
    { value: 650000, label: 'Up to ₹6.5 Lakh / yr (Higher Private / Deemed AYUSH)' },
    { value: 350000, label: 'Up to ₹3.5 Lakh / yr (Standard Private AYUSH Quota)' },
    { value: 150000, label: 'Up to ₹1.5 Lakh / yr (Govt Quota in Private AYUSH)' },
    { value: 65000, label: 'Up to ₹65,000 / yr (Government AYUSH Colleges Only)' },
  ],
};

// One stable id for an option entry, shared by the dashboard and the AI planner.
export const makeOptionId = (item) =>
  `${item.year}-${item.stream}-${item.round}-${item.serialNo}-${item.collegeCode}-${item.rank}-${item.category}`;

// Fee ceilings used by the "college type" questionnaire, per stream.
export const GOVT_FEE_LIMITS = {
  MEDICAL: { GOVT_ONLY: 75000, GOVT_PVT_GOVT_FEE: 165000 },
  DENTAL: { GOVT_ONLY: 75000, GOVT_PVT_GOVT_FEE: 125000 },
  AYUSH: { GOVT_ONLY: 65000, GOVT_PVT_GOVT_FEE: 150000 },
};
