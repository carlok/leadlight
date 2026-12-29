'use strict';

/* =========================================================================
 * 2. SEVEN CENTERED & SYMMETRIC CATHEDRAL LEVELS & TEST VECTORS
 * ========================================================================= */
/* things: the furniture, see furniture.js. slow: how much longer than usual the day lasts, for the
 * hours with more to walk round. */
const dayOf = (level, pace) => Math.round(pace * (level.slow || 1) * 8) / 8;

const LEVELS = [
  {
    id: "01-lauds", name: "I · Lauds", tale: "First light. The red glass wakes, and so does she.", desc: "Follow the red light home",
    teach: "Stay in light of your own colour. White circles are always safe.",
    sun0: 0.0, start: { x: 13.5, y: 4.5, mask: 4 }, goal: { x: 2.5, y: 4.5, r: 0.55, mask: 4 },
    candles: [{ x: 13.5, y: 4.5, r: 0.85 }, { x: 2.5, y: 4.5, r: 0.85 }], kilns: [],
    things: [{ kind: "table", x: 10.4, y: 2.1, turn: -12 },
             { kind: "armchair", x: 7.9, y: 6.9, turn: 165 }],
    panels: [{
      y: 0, outside: "opaque",
      regions: [{ poly: [[6.5, 1], [9.5, 1], [9.5, 4.6], [8.0, 5.65], [6.5, 4.6]], mask: 4 }]
    }]
  },
  {
    id: "02-terce", name: "II · Terce", tale: "Mid-morning. The second window is blue, and the glazier left his kiln warm.", desc: "Two windows, and a kiln between them",
    teach: "Blue light would break her. Take its colour at the kiln, then walk on.",
    sun0: 0.0, start: { x: 13.5, y: 4.5, mask: 4 }, goal: { x: 2.5, y: 4.5, r: 0.55, mask: 1 },
    candles: [{ x: 13.5, y: 4.5, r: 0.85 }, { x: 8.0, y: 2.4, r: 0.92 }, { x: 2.5, y: 4.5, r: 0.85 }],
    kilns: [{ x: 8.0, y: 2.4, r: 0.52, mask: 1 }],
    slow: 1.1,
    things: [{ kind: "chess", x: 10.45, y: 1.8 },
             { kind: "armchair", x: 5.45, y: 1.6, turn: 150 },
             { kind: "chest", x: 9.2, y: 7.0, turn: 8 }],
    panels: [{
      y: 0, outside: "opaque",
      regions: [
        { poly: [[8.2, 1], [11.8, 1], [11.8, 4.6], [10.0, 5.65], [8.2, 4.6]], mask: 4 },
        { poly: [[4.2, 1], [7.8, 1], [7.8, 4.6], [6.0, 5.65], [4.2, 4.6]], mask: 1 }
      ]
    }]
  },
  {
    id: "03-sext", name: "III · Sext", tale: "Noon. One pane hangs behind the other, and the light has to pass both.", desc: "Gold through cyan makes green",
    teach: "Two panes in a row let through only what they share: gold and cyan leave green.",
    sun0: 0.0, start: { x: 13.4, y: 5.2, mask: 2 }, goal: { x: 2.6, y: 5.2, r: 0.55, mask: 2 },
    candles: [{ x: 13.4, y: 5.2, r: 0.85 }, { x: 2.6, y: 5.2, r: 0.85 }], kilns: [],
    slow: 1.1,
    things: [{ kind: "table", x: 9.9, y: 3.4, turn: -30 },
             { kind: "chest", x: 5.35, y: 2.85, turn: 150 },
             { kind: "harp", x: 7.9, y: 6.7, turn: 20 },
             { kind: "stool", x: 7.35, y: 7.05 }],
    panels: [
      { y: 0, outside: "opaque", regions: [{ poly: [[4.8, 1], [11.2, 1], [11.2, 4.6], [8.0, 5.65], [4.8, 4.6]], mask: 6 }] },
      { y: 1.3, outside: "clear", regions: [{ poly: [[5.6, 1.5], [10.4, 1.5], [10.4, 4.6], [5.6, 4.6]], mask: 3 }] }
    ]
  },
  {
    id: "04-vespers", name: "IV · Vespers", tale: "The evening colours are slow to arrive. She has learned to wait.", desc: "Green in the morning, blue by evening",
    teach: "Wait for the light to reach the kiln, and change there.",
    sun0: 0.0, start: { x: 13.5, y: 5.0, mask: 2 }, goal: { x: 2.5, y: 5.0, r: 0.55, mask: 1 },
    candles: [{ x: 13.5, y: 5.0, r: 0.85 }, { x: 8.0, y: 2.4, r: 0.92 }, { x: 2.5, y: 5.0, r: 0.85 }],
    kilns: [{ x: 8.0, y: 2.4, r: 0.52, mask: 1 }],
    slow: 1.15,
    things: [{ kind: "harp", x: 11.5, y: 3.3, turn: 50 },
             { kind: "chest", x: 5.5, y: 2.2, turn: 70 },
             { kind: "table", x: 8.1, y: 7.0, turn: 4 }],
    panels: [
      {
        y: 0, outside: "opaque",
        regions: [
          { poly: [[8.2, 1], [12.8, 1], [12.8, 4.6], [10.5, 5.65], [8.2, 4.6]], mask: 6 },
          { poly: [[3.2, 1], [7.8, 1], [7.8, 4.6], [5.5, 5.65], [3.2, 4.6]], mask: 5 }
        ]
      },
      {
        y: 1.2, outside: "clear",
        regions: [
          { poly: [[8.2, 1.5], [12.2, 1.5], [12.2, 4.6], [8.2, 4.6]], mask: 3 },
          { poly: [[3.8, 1.5], [7.8, 1.5], [7.8, 4.6], [3.8, 4.6]], mask: 3 }
        ]
      }
    ]
  },
  {
    id: "05-compline", name: "V · Compline", tale: "Three windows, three colours, and she has to be each of them.", desc: "Three windows, two kilns, one day",
    teach: "Each window needs its own colour. Change twice on the way.",
    sun0: 0.0, start: { x: 13.5, y: 4.5, mask: 4 }, goal: { x: 2.5, y: 4.5, r: 0.55, mask: 5 },
    candles: [
      { x: 13.5, y: 4.5, r: 0.85 },
      { x: 9.65, y: 2.4, r: 0.92 },
      { x: 6.35, y: 2.4, r: 0.92 },
      { x: 2.5, y: 4.5, r: 0.85 }
    ],
    kilns: [{ x: 9.65, y: 2.4, r: 0.52, mask: 3 }, { x: 6.35, y: 2.4, r: 0.52, mask: 5 }],
    slow: 1.2,
    things: [{ kind: "armchair", x: 11.4, y: 2.4, turn: 220 },
             { kind: "chest", x: 4.7, y: 2.55, turn: -40 },
             { kind: "chess", x: 8.2, y: 6.5 },
             { kind: "stool", x: 8.85, y: 6.75 }],
    panels: [{
      y: 0, outside: "opaque",
      regions: [
        { poly: [[9.8, 1], [12.8, 1], [12.8, 4.6], [11.3, 5.65], [9.8, 4.6]], mask: 4 },
        { poly: [[6.5, 1], [9.5, 1], [9.5, 4.6], [8.0, 5.65], [6.5, 4.6]], mask: 3 },
        { poly: [[3.2, 1], [6.2, 1], [6.2, 4.6], [4.7, 5.65], [3.2, 4.6]], mask: 5 }
      ]
    }]
  },
  {
    id: "06-matins", name: "VI · Matins", tale: "Somebody has hung a veil across the great window.", desc: "One great window, half of it veiled",
    teach: "The veil turns gold to red. Past the kiln the light is gold again.",
    sun0: 0.0, start: { x: 13.5, y: 5.0, mask: 4 }, goal: { x: 2.5, y: 5.0, r: 0.55, mask: 6 },
    candles: [{ x: 13.5, y: 5.0, r: 0.85 }, { x: 8.0, y: 2.4, r: 0.92 }, { x: 2.5, y: 5.0, r: 0.85 }],
    kilns: [{ x: 8.0, y: 2.4, r: 0.52, mask: 6 }],
    slow: 1.15,
    things: [{ kind: "table", x: 10.7, y: 2.9, turn: -45 },
             { kind: "harp", x: 5.1, y: 1.35, turn: 80 },
             { kind: "armchair", x: 7.7, y: 6.8, turn: 195 }],
    panels: [
      { y: 0, outside: "opaque", regions: [{ poly: [[3.6, 1], [12.4, 1], [12.4, 4.6], [8.0, 5.65], [3.6, 4.6]], mask: 6 }] },
      { y: 1.2, outside: "clear", regions: [{ poly: [[8.1, 1.5], [12.2, 1.5], [12.2, 4.6], [8.1, 4.6]], mask: 5 }] }
    ]
  },
  {
    id: "07-vigils", name: "VII · Vigils", tale: "The last walk. Her own window is waiting for her, in green.", desc: "The last walk before dusk",
    teach: "Both windows are veiled. Look at the floor, not at the glass.",
    sun0: 0.0, start: { x: 13.5, y: 5.0, mask: 4 }, goal: { x: 2.5, y: 5.0, r: 0.55, mask: 2 },
    candles: [{ x: 13.5, y: 5.0, r: 0.85 }, { x: 8.0, y: 2.4, r: 0.92 }, { x: 2.5, y: 5.0, r: 0.85 }],
    kilns: [{ x: 8.0, y: 2.4, r: 0.52, mask: 2 }],
    slow: 1.2,
    things: [{ kind: "chest", x: 11.5, y: 3.5, turn: 40 },
             { kind: "armchair", x: 5.4, y: 2.3, turn: 240 },
             { kind: "table", x: 8.4, y: 6.9, turn: -6 }],
    panels: [
      {
        y: 0, outside: "opaque",
        regions: [
          { poly: [[8.2, 1], [12.8, 1], [12.8, 4.6], [10.5, 5.65], [8.2, 4.6]], mask: 6 },
          { poly: [[3.2, 1], [7.8, 1], [7.8, 4.6], [5.5, 5.65], [3.2, 4.6]], mask: 3 }
        ]
      },
      {
        y: 1.2, outside: "clear",
        regions: [
          { poly: [[8.2, 1.5], [12.2, 1.5], [12.2, 4.6], [8.2, 4.6]], mask: 5 },
          { poly: [[3.8, 1.5], [7.8, 1.5], [7.8, 4.6], [3.8, 4.6]], mask: 6 }
        ]
      }
    ]
  },
  {
    id: "08-nocturne", name: "Extra · Nocturne", tale: "The hall is locked and the moon is up. She steps out of the glass once more.", desc: "After hours, by moonlight",
    teach: "The moon keeps the same rules as the sun.",
    moonlit: true,
    extra: true,
    sun0: 0.0, start: { x: 13.5, y: 5.0, mask: 1 }, goal: { x: 2.5, y: 5.0, r: 0.55, mask: 3 },
    candles: [{ x: 13.5, y: 5.0, r: 0.85 }, { x: 8.0, y: 2.4, r: 0.92 }, { x: 2.5, y: 5.0, r: 0.85 }],
    kilns: [{ x: 8.0, y: 2.4, r: 0.52, mask: 3 }],
    slow: 1.2,
    things: [{ kind: "table", x: 11.6, y: 2.7, turn: -50 },
             { kind: "harp", x: 5.3, y: 2.05, turn: -30 },
             { kind: "chess", x: 8.1, y: 6.5 },
             { kind: "stool", x: 7.45, y: 6.7 },
             { kind: "stool", x: 8.72, y: 6.2 }],
    panels: [
      {
        y: 0, outside: "opaque",
        regions: [
          { poly: [[8.2, 1], [12.8, 1], [12.8, 4.6], [10.5, 5.65], [8.2, 4.6]], mask: 3 },
          { poly: [[3.2, 1], [7.8, 1], [7.8, 4.6], [5.5, 5.65], [3.2, 4.6]], mask: 7 }
        ]
      },
      {
        y: 1.2, outside: "clear",
        regions: [
          { poly: [[8.2, 1.5], [12.2, 1.5], [12.2, 4.6], [8.2, 4.6]], mask: 5 },
          { poly: [[3.8, 1.5], [7.8, 1.5], [7.8, 4.6], [3.8, 4.6]], mask: 3 }
        ]
      }
    ]
  }
];

const INTRO_LEVEL = {
  id: "00-prologue",
  name: "Prologue",
  sun0: 0.18,
  start: { x: 6.2, y: 3.4, mask: 4 },
  goal: { x: 2.5, y: 4.5, r: 0.55, mask: 4 },
  candles: [{ x: 13.5, y: 4.5, r: 0.85 }, { x: 2.5, y: 4.5, r: 0.85 }],
  kilns: [],
  panels: [{
    y: 0, outside: "opaque",
    regions: [{ poly: [[3.6, 1.0], [12.4, 1.0], [12.4, 5.2], [8.0, 5.75], [3.6, 5.2]], mask: 7 }]
  }]
};

const TEST_VECTORS = [
  ["01-lauds", 13.5, 4.5, 0.25, 7],
  ["01-lauds", 4.29, 1.21, 0.58, 0],
  ["01-lauds", 8.0, 2.0, 0.50, 4],
  ["02-terce", 10.0, 2.0, 0.50, 4],
  ["02-terce", 6.0, 2.0, 0.50, 1],
  ["03-sext", 8.0, 2.5, 0.50, 2],
  ["03-sext", 5.2, 2.0, 0.50, 6],
  ["04-vespers", 10.5, 2.4, 0.50, 2],
  ["04-vespers", 5.5, 2.4, 0.50, 1],
  ["06-matins", 10.0, 2.4, 0.50, 4],
  ["06-matins", 6.0, 2.4, 0.50, 6],
  ["07-vigils", 10.5, 2.4, 0.50, 4],
  ["07-vigils", 5.5, 2.4, 0.50, 2],
  ["08-nocturne", 10.5, 2.4, 0.50, 1],
  ["08-nocturne", 5.5, 2.4, 0.50, 3]
];
