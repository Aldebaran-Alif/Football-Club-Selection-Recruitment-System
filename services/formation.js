const FORMATIONS = {
  '4-3-3': { GK: 1, DEF: 4, MID: 3, FWD: 3 },
  '4-4-2': { GK: 1, DEF: 4, MID: 4, FWD: 2 },
  '3-5-2': { GK: 1, DEF: 3, MID: 5, FWD: 2 }
};

// Absolute pitch coordinates (top/left %) matching reference formation diagrams.
// top: 0 = attacking end, 100 = own goal
const PITCH_LAYOUTS = {
  '4-3-3': [
    { slot: 0, label: 'GK', group: 'GK', top: 92, left: 50 },
    { slot: 1, label: 'LB', group: 'DEF', top: 76, left: 8 },
    { slot: 2, label: 'SW', group: 'DEF', top: 76, left: 32 },
    { slot: 3, label: 'CB', group: 'DEF', top: 76, left: 68 },
    { slot: 4, label: 'RB', group: 'DEF', top: 76, left: 92 },
    { slot: 5, label: 'CDM', group: 'MID', top: 58, left: 50 },
    { slot: 6, label: 'CAM', group: 'MID', top: 50, left: 22 },
    { slot: 7, label: 'CM', group: 'MID', top: 50, left: 78 },
    { slot: 8, label: 'LW', group: 'FWD', top: 22, left: 10 },
    { slot: 9, label: 'ST', group: 'FWD', top: 14, left: 50 },
    { slot: 10, label: 'RW', group: 'FWD', top: 22, left: 90 }
  ],
  '4-4-2': [
    { slot: 0, label: 'GK', group: 'GK', top: 92, left: 50 },
    { slot: 1, label: 'LB', group: 'DEF', top: 76, left: 8 },
    { slot: 2, label: 'CB', group: 'DEF', top: 76, left: 35 },
    { slot: 3, label: 'CB', group: 'DEF', top: 76, left: 65 },
    { slot: 4, label: 'RB', group: 'DEF', top: 76, left: 92 },
    { slot: 5, label: 'LM', group: 'MID', top: 52, left: 8 },
    { slot: 6, label: 'CM', group: 'MID', top: 52, left: 35 },
    { slot: 7, label: 'CM', group: 'MID', top: 52, left: 65 },
    { slot: 8, label: 'RM', group: 'MID', top: 52, left: 92 },
    { slot: 9, label: 'CF', group: 'FWD', top: 20, left: 38 },
    { slot: 10, label: 'CF', group: 'FWD', top: 20, left: 62 }
  ],
  '3-5-2': [
    { slot: 0, label: 'GK', group: 'GK', top: 92, left: 50 },
    { slot: 1, label: 'CB', group: 'DEF', top: 76, left: 18 },
    { slot: 2, label: 'CB', group: 'DEF', top: 76, left: 50 },
    { slot: 3, label: 'CB', group: 'DEF', top: 76, left: 82 },
    { slot: 4, label: 'LM', group: 'MID', top: 46, left: 6 },
    { slot: 5, label: 'CM', group: 'MID', top: 54, left: 35 },
    { slot: 6, label: 'CAM', group: 'MID', top: 44, left: 50 },
    { slot: 7, label: 'CM', group: 'MID', top: 54, left: 65 },
    { slot: 8, label: 'RM', group: 'MID', top: 46, left: 94 },
    { slot: 9, label: 'ST', group: 'FWD', top: 18, left: 38 },
    { slot: 10, label: 'ST', group: 'FWD', top: 18, left: 62 }
  ]
};

const POSITION_MAP = {
  GK: 'GK',
  Goalkeeper: 'GK',
  DEF: 'DEF',
  Defender: 'DEF',
  CB: 'DEF',
  SW: 'DEF',
  LB: 'DEF',
  RB: 'DEF',
  LFB: 'DEF',
  RFB: 'DEF',
  MID: 'MID',
  Midfielder: 'MID',
  CM: 'MID',
  CDM: 'MID',
  CAM: 'MID',
  LM: 'MID',
  RM: 'MID',
  FWD: 'FWD',
  Forward: 'FWD',
  ST: 'FWD',
  CF: 'FWD',
  LW: 'FWD',
  RW: 'FWD'
};

function normalizePosition(pos) {
  return POSITION_MAP[pos] || pos;
}

function getFormationQuotas(formation) {
  return FORMATIONS[formation] || FORMATIONS['4-3-3'];
}

function getPitchSlots(formation) {
  return PITCH_LAYOUTS[formation] || PITCH_LAYOUTS['4-3-3'];
}

module.exports = { FORMATIONS, normalizePosition, getFormationQuotas, getPitchSlots };
