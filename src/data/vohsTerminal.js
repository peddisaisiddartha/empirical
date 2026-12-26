// src/data/vohsTerminal.js
// VOHS (RGIA) Terminal 4 indoor map graph, zones, POIs, gates & turn-by-turn instructions.
// Coordinate space: 1000 x 560 (scales responsively via SVG viewBox).

export const VOHS_ZONES = [
  { id: "curb", label: "Departures Curb", x: 20, y: 210, w: 110, h: 120, color: "rgba(56,189,248,0.08)" },
  { id: "checkin", label: "Check-in Hall", x: 150, y: 170, w: 190, h: 200, color: "rgba(129,140,248,0.08)" },
  { id: "sec", label: "Security", x: 360, y: 185, w: 115, h: 170, color: "rgba(245,158,11,0.09)" },
  { id: "atrium", label: "Central Concourse", x: 495, y: 195, w: 130, h: 150, color: "rgba(16,185,129,0.08)" },
  { id: "pierA", label: "Domestic Pier A", x: 650, y: 40, w: 310, h: 130, color: "rgba(56,189,248,0.06)" },
  { id: "pierB", label: "Intl Pier B", x: 650, y: 215, w: 310, h: 130, color: "rgba(129,140,248,0.07)" },
  { id: "pierC", label: "Intl Pier C", x: 650, y: 390, w: 310, h: 130, color: "rgba(16,185,129,0.07)" },
];

export const VOHS_NODES = {
  // Departures curb
  CURB_W: { id: "CURB_W", label: "Curb West", sub: "Drop-off", x: 65, y: 245, type: "entry" },
  CURB_E: { id: "CURB_E", label: "Curb East", sub: "Drop-off", x: 65, y: 305, type: "entry" },

  // Check-in & Bag Drop
  CHK_A: { id: "CHK_A", label: "Check-in A", sub: "Rows A–B", x: 195, y: 205, type: "checkin" },
  BAG_DROP: { id: "BAG_DROP", label: "Bag Drop", sub: "Self / Counter", x: 205, y: 265, type: "bagdrop" },
  CHK_C: { id: "CHK_C", label: "Check-in C", sub: "Intl counters", x: 195, y: 325, type: "checkin" },
  BUGGY_DESK: { id: "BUGGY_DESK", label: "Buggy Desk", sub: "Assistance", x: 285, y: 320, type: "amenity" },

  // Security
  SEC_GEN: { id: "SEC_GEN", label: "Security General", sub: "Main lane", x: 415, y: 240, type: "security" },
  SEC_FAST: { id: "SEC_FAST", label: "Fast Track", sub: "Premium / DigiYatra", x: 415, y: 305, type: "security" },

  // Atrium & Amenities
  ATRIUM: { id: "ATRIUM", label: "Atrium", sub: "Duty Free", x: 545, y: 265, type: "hub" },
  FOOD_COURT: { id: "FOOD_COURT", label: "Food Court", sub: "Biryani · Coffee", x: 545, y: 195, type: "food" },
  LOUNGE_PLAZA: { id: "LOUNGE_PLAZA", label: "Plaza Premium", sub: "Lounge", x: 545, y: 340, type: "lounge" },
  RESTROOM_1: { id: "RESTROOM_1", label: "Restrooms", sub: "Near Atrium · Open 24h", x: 485, y: 335, type: "restroom", hours: "24h", open: true },
  RESTROOM_2: { id: "RESTROOM_2", label: "Restrooms B", sub: "Pier B · Open 24h", x: 685, y: 200, type: "restroom", hours: "24h", open: true },
  RESTROOM_3: { id: "RESTROOM_3", label: "Restrooms C", sub: "Pier C · Open 24h", x: 685, y: 400, type: "restroom", hours: "24h", open: true },
  WATER_1: { id: "WATER_1", label: "Water Point", sub: "Refill · Atrium", x: 485, y: 200, type: "amenity", hours: "24h", open: true },
  WATER_2: { id: "WATER_2", label: "Water Point B", sub: "Refill · Pier B", x: 745, y: 250, type: "amenity", hours: "24h", open: true },

  // Pier A (Domestic)
  A_JUNCTION: { id: "A_JUNCTION", label: "Pier A Split", sub: "Domestic", x: 710, y: 108, type: "junction" },
  A05: { id: "A05", label: "Gate A05", sub: "Domestic", x: 815, y: 70, type: "gate" },
  A09: { id: "A09", label: "Gate A09", sub: "Domestic", x: 865, y: 70, type: "gate" },
  A12: { id: "A12", label: "Gate A12", sub: "Domestic", x: 915, y: 70, type: "gate" },
  A13: { id: "A13", label: "Gate A13", sub: "Domestic", x: 815, y: 135, type: "gate" },
  A14: { id: "A14", label: "Gate A14", sub: "Domestic", x: 865, y: 135, type: "gate" },
  A15: { id: "A15", label: "Gate A15", sub: "Domestic", x: 915, y: 135, type: "gate" },
  A21: { id: "A21", label: "Gate A21", sub: "Domestic", x: 935, y: 108, type: "gate" },

  // Pier B (International)
  B_JUNCTION: { id: "B_JUNCTION", label: "Pier B Split", sub: "International", x: 710, y: 280, type: "junction" },
  B19: { id: "B19", label: "Gate B19", sub: "Intl · KLM/British", x: 815, y: 240, type: "gate" },
  B22: { id: "B22", label: "Gate B22", sub: "Intl · BA276", x: 865, y: 240, type: "gate" },
  GATE_29: { id: "GATE_29", label: "Gate 29", sub: "Intl · EY353/358", x: 915, y: 240, type: "gate" },
  B26: { id: "B26", label: "Gate 27B", sub: "Intl", x: 815, y: 305, type: "gate" },
  B28: { id: "B28", label: "Gate B28", sub: "Intl", x: 875, y: 305, type: "gate" },
  B31: { id: "B31", label: "Gate B31", sub: "Intl", x: 935, y: 305, type: "gate" },

  // Pier C (International widebody)
  C_JUNCTION: { id: "C_JUNCTION", label: "Pier C Split", sub: "Widebody", x: 710, y: 455, type: "junction" },
  C32: { id: "C32", label: "Gate C32", sub: "Intl · SQ523", x: 825, y: 425, type: "gate" },
  C38: { id: "C38", label: "Gate C38", sub: "Intl · EK528/529", x: 895, y: 425, type: "gate" },
  C34: { id: "C34", label: "Gate C34", sub: "Intl", x: 825, y: 485, type: "gate" },
  C40: { id: "C40", label: "Gate C40", sub: "Intl", x: 895, y: 485, type: "gate" },
};

// Directed/bidirectional edges with walking minutes, meters, accessibility & turn instructions.
// `ins` = instruction when going from -> to; `rev` = instruction when going to -> from.
export const VOHS_EDGES = [
  { from: "CURB_W", to: "CHK_A", minutes: 2, meters: 130, accessible: true, ins: "Enter Terminal 4 and walk toward Check-in Row A", rev: "Exit toward Curb West" },
  { from: "CURB_W", to: "BAG_DROP", minutes: 2, meters: 150, accessible: true, ins: "Head straight to Bag Drop counters", rev: "Walk to Curb West" },
  { from: "CURB_E", to: "BAG_DROP", minutes: 2, meters: 140, accessible: true, ins: "Enter via East doors to Bag Drop", rev: "Exit toward Curb East" },
  { from: "CURB_E", to: "CHK_C", minutes: 2, meters: 135, accessible: true, ins: "Walk into International Check-in Row C", rev: "Exit toward Curb East" },

  { from: "CHK_A", to: "BAG_DROP", minutes: 1, meters: 55, accessible: true, ins: "Move to Bag Drop counters", rev: "Proceed to Check-in A" },
  { from: "BAG_DROP", to: "CHK_C", minutes: 1, meters: 60, accessible: true, ins: "Continue past Row C", rev: "Move to Bag Drop" },
  { from: "CHK_C", to: "BUGGY_DESK", minutes: 1, meters: 50, accessible: true, ins: "Pass Buggy Assistance desk", rev: "Walk toward Check-in C" },
  { from: "BAG_DROP", to: "BUGGY_DESK", minutes: 1.5, meters: 70, accessible: true, ins: "Walk via Buggy desk", rev: "Return to Bag Drop" },

  { from: "BAG_DROP", to: "SEC_GEN", minutes: 3, meters: 180, accessible: true, ins: "Follow signs to Security General screening", rev: "Return to Check-in Hall" },
  { from: "CHK_C", to: "SEC_FAST", minutes: 3, meters: 170, accessible: true, ins: "Proceed to Fast Track security lane", rev: "Return to Check-in Row C" },
  { from: "BUGGY_DESK", to: "SEC_FAST", minutes: 2.5, meters: 150, accessible: true, ins: "Take buggy path to Fast Track security", rev: "Head back to Buggy Desk" },
  { from: "SEC_GEN", to: "SEC_FAST", minutes: 1, meters: 40, accessible: true, ins: "Switch to Fast Track lane", rev: "Switch to General screening" },

  { from: "SEC_GEN", to: "WATER_1", minutes: 1.5, meters: 80, accessible: true, ins: "Clear security and refill water at Water Point", rev: "Head back to Security General" },
  { from: "SEC_FAST", to: "RESTROOM_1", minutes: 1.5, meters: 85, accessible: true, ins: "Clear Fast Track; restrooms on right", rev: "Return to Fast Track exit" },

  { from: "WATER_1", to: "FOOD_COURT", minutes: 1, meters: 50, accessible: true, ins: "Enter Food Court near Atrium", rev: "Walk toward Water Point" },
  { from: "RESTROOM_1", to: "RESTROOM_2", minutes: 2.2, meters: 140, accessible: true, ins: "Walk along corridor toward Pier B Restrooms", rev: "Return to Atrium Restrooms" },
  { from: "RESTROOM_1", to: "RESTROOM_3", minutes: 2.8, meters: 175, accessible: true, ins: "Follow signs south to Pier C Restrooms", rev: "Return to Atrium Restrooms" },
  { from: "WATER_1", to: "WATER_2", minutes: 2.4, meters: 150, accessible: true, ins: "Walk to Pier B Water Point", rev: "Return to Atrium Water Point" },
  { from: "ATRIUM", to: "RESTROOM_2", minutes: 2, meters: 125, accessible: true, ins: "Head toward Pier B Restrooms", rev: "Return to Atrium" },
  { from: "ATRIUM", to: "RESTROOM_3", minutes: 2.6, meters: 165, accessible: true, ins: "Head toward Pier C Restrooms", rev: "Return to Atrium" },
  { from: "B_JUNCTION", to: "RESTROOM_2", minutes: 1, meters: 60, accessible: true, ins: "Restrooms on right near Pier B", rev: "Return to Pier B Split" },
  { from: "B_JUNCTION", to: "WATER_2", minutes: 1, meters: 55, accessible: true, ins: "Water refill station on Pier B", rev: "Return to Pier B Split" },
  { from: "C_JUNCTION", to: "RESTROOM_3", minutes: 1.2, meters: 70, accessible: true, ins: "Restrooms on Pier C corridor", rev: "Return to Pier C Split" },
  { from: "SEC_GEN", to: "ATRIUM", minutes: 2, meters: 110, accessible: true, ins: "Enter Central Atrium past Duty Free", rev: "Head to Security exit" },
  { from: "SEC_FAST", to: "LOUNGE_PLAZA", minutes: 2, meters: 95, accessible: true, ins: "Walk to Plaza Premium Lounge entrance", rev: "Exit Lounge toward security" },
  { from: "RESTROOM_1", to: "LOUNGE_PLAZA", minutes: 1, meters: 45, accessible: true, ins: "Continue to Plaza Premium Lounge", rev: "Walk to Restrooms" },
  { from: "RESTROOM_1", to: "ATRIUM", minutes: 1, meters: 55, accessible: true, ins: "Step into Central Concourse", rev: "Walk to Restrooms" },
  { from: "FOOD_COURT", to: "ATRIUM", minutes: 1, meters: 60, accessible: true, ins: "Walk down to Central Concourse", rev: "Go up to Food Court" },
  { from: "ATRIUM", to: "LOUNGE_PLAZA", minutes: 1.5, meters: 80, accessible: true, ins: "Proceed toward Plaza Premium Lounge", rev: "Return to Central Concourse" },

  // Atrium to piers
  { from: "ATRIUM", to: "A_JUNCTION", minutes: 2.5, meters: 155, accessible: true, ins: "Turn left/north into Domestic Pier A", rev: "Return to Central Concourse" },
  { from: "ATRIUM", to: "B_JUNCTION", minutes: 2.5, meters: 160, accessible: true, ins: "Continue straight into International Pier B", rev: "Return to Central Concourse" },
  { from: "ATRIUM", to: "C_JUNCTION", minutes: 3, meters: 190, accessible: true, ins: "Turn right/south into International Pier C", rev: "Return to Central Concourse" },

  // Pier A gates
  { from: "A_JUNCTION", to: "A05", minutes: 1.5, meters: 85, accessible: true, ins: "Bear right toward Gate A05", rev: "Walk back toward Pier A Split" },
  { from: "A05", to: "A09", minutes: 0.8, meters: 45, accessible: true, ins: "Continue along domestic corridor to Gate A09", rev: "Walk toward Gate A05" },
  { from: "A09", to: "A12", minutes: 1, meters: 55, accessible: true, ins: "Walk to Gate A12 at end of Pier A", rev: "Head back to Gate A09" },
  { from: "A_JUNCTION", to: "A13", minutes: 1.5, meters: 90, accessible: true, ins: "Take inner side to Gate A13", rev: "Return to Pier A Split" },
  { from: "A13", to: "A14", minutes: 0.8, meters: 45, accessible: true, ins: "Continue to Gate A14", rev: "Go to Gate A13" },
  { from: "A14", to: "A15", minutes: 0.9, meters: 50, accessible: true, ins: "Proceed to Gate A15", rev: "Walk back to Gate A14" },
  { from: "A15", to: "A21", minutes: 1.2, meters: 65, accessible: true, ins: "Follow signs to Gate A21", rev: "Walk toward Gate A15" },

  // Pier B gates
  { from: "B_JUNCTION", to: "B19", minutes: 1.5, meters: 90, accessible: true, ins: "Pass immigration and walk to Gate B19", rev: "Return toward Pier B Split" },
  { from: "B19", to: "B22", minutes: 1, meters: 55, accessible: true, ins: "Continue along international corridor to Gate B22", rev: "Walk to Gate B19" },
  { from: "B22", to: "GATE_29", minutes: 1.2, meters: 70, accessible: true, ins: "Proceed to Gate 29 (Etihad / Intl)", rev: "Walk back to Gate B22" },
  { from: "B_JUNCTION", to: "B26", minutes: 1.5, meters: 90, accessible: true, ins: "Take inner lane to Gate 27B", rev: "Head back to Pier B Split" },
  { from: "B26", to: "B28", minutes: 0.9, meters: 50, accessible: true, ins: "Walk to Gate B28", rev: "Move to Gate 27B" },
  { from: "B28", to: "B31", minutes: 1, meters: 60, accessible: true, ins: "Continue to Gate B31", rev: "Head to Gate B28" },

  // Pier C gates (widebody)
  { from: "C_JUNCTION", to: "C32", minutes: 1.8, meters: 110, accessible: true, ins: "Follow widebody signs to Gate C32", rev: "Return to Pier C Split" },
  { from: "C32", to: "C38", minutes: 1.2, meters: 75, accessible: true, ins: "Continue along Pier C to Gate C38", rev: "Walk to Gate C32" },
  { from: "C_JUNCTION", to: "C34", minutes: 1.8, meters: 110, accessible: true, ins: "Take lower lane to Gate C34", rev: "Return to Pier C Split" },
  { from: "C34", to: "C40", minutes: 1.2, meters: 75, accessible: true, ins: "Walk to Gate C40", rev: "Walk to Gate C34" },
];

// Map flight gate strings to node IDs
export const GATE_TO_NODE = {
  "29": "GATE_29",
  "27B": "B26",
  "B19": "B19",
  "B22": "B22",
  "C32": "C32",
  "C38": "C38",
  "A05": "A05",
  "A07": "A09",
  "A09": "A09",
  "A11": "A12",
  "A12": "A12",
  "A13": "A13",
  "A14": "A14",
  "A15": "A15",
  "A21": "A21",
  "A22": "A21",
  "A23": "A21",
};