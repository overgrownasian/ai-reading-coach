import test from "node:test";
import assert from "node:assert/strict";
import { analyzeReading } from "../lib/reading-analysis.js";

test("classifies substitutions and omissions", () => {
  const result = analyzeReading({
    expectedText: "Sam sat in the sun.",
    spokenText: "Sam sit in sun",
    wordTimings: [
      { word: "sam", start: 0, end: 300 },
      { word: "sit", start: 350, end: 650 },
      { word: "in", start: 700, end: 900 },
      { word: "sun", start: 1000, end: 1250 },
    ],
    audioDurationMs: 1400,
  });

  assert.equal(result.miscues.some((miscue) => miscue.type === "substitution"), true);
  assert.equal(result.miscues.some((miscue) => miscue.type === "omission"), true);
});

test("flags long pauses from word timings", () => {
  const result = analyzeReading({
    expectedText: "The ship on the shelf was shiny.",
    spokenText: "The ship on the shelf was shiny",
    wordTimings: [
      { word: "the", start: 0, end: 200 },
      { word: "ship", start: 230, end: 450 },
      { word: "on", start: 500, end: 650 },
      { word: "the", start: 700, end: 850 },
      { word: "shelf", start: 2400, end: 2700 },
      { word: "was", start: 2750, end: 2950 },
      { word: "shiny", start: 3000, end: 3300 },
    ],
    audioDurationMs: 3400,
  });

  assert.equal(result.miscues.some((miscue) => miscue.type === "long_pause"), true);
  assert.equal(result.fluency.longPauseCount, 1);
});
