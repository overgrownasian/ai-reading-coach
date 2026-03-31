import { tokenize } from "./text.js";

function createMatrix(expectedTokens, spokenTokens) {
  const rows = expectedTokens.length + 1;
  const cols = spokenTokens.length + 1;
  const matrix = Array.from({ length: rows }, () => Array(cols).fill(0));

  for (let row = 0; row < rows; row += 1) {
    matrix[row][0] = row;
  }

  for (let col = 0; col < cols; col += 1) {
    matrix[0][col] = col;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const substitutionCost = expectedTokens[row - 1] === spokenTokens[col - 1] ? 0 : 1;

      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + substitutionCost
      );
    }
  }

  return matrix;
}

function backtrackAlignment(matrix, expectedTokens, spokenTokens) {
  const steps = [];
  let row = expectedTokens.length;
  let col = spokenTokens.length;

  while (row > 0 || col > 0) {
    const current = matrix[row][col];
    const substitutionCost =
      row > 0 && col > 0 && expectedTokens[row - 1] === spokenTokens[col - 1] ? 0 : 1;

    if (
      row > 0 &&
      col > 0 &&
      current === matrix[row - 1][col - 1] + substitutionCost
    ) {
      steps.unshift({
        type: substitutionCost === 0 ? "match" : "substitution",
        expected: expectedTokens[row - 1],
        spoken: spokenTokens[col - 1],
        expectedIndex: row - 1,
        spokenIndex: col - 1,
      });
      row -= 1;
      col -= 1;
      continue;
    }

    if (col > 0 && current === matrix[row][col - 1] + 1) {
      steps.unshift({
        type: "insertion",
        expected: null,
        spoken: spokenTokens[col - 1],
        expectedIndex: row,
        spokenIndex: col - 1,
      });
      col -= 1;
      continue;
    }

    steps.unshift({
      type: "omission",
      expected: expectedTokens[row - 1],
      spoken: null,
      expectedIndex: row - 1,
      spokenIndex: col,
    });
    row -= 1;
  }

  return steps;
}

function classifyMiscue(step, previousStep, nextStep) {
  if (step.type === "insertion") {
    const repeatedExpected = previousStep?.expected && previousStep.expected === step.spoken;
    const repeatedSpoken = nextStep?.spoken && nextStep.spoken === step.spoken;

    if (repeatedExpected || repeatedSpoken) {
      return "repetition";
    }

    return "insertion";
  }

  if (step.type === "substitution") {
    if (nextStep?.type === "match" && nextStep.expected === step.expected) {
      return "self_correction";
    }

    return "substitution";
  }

  return step.type;
}

function detectPauseMetrics(wordTimings) {
  if (!wordTimings?.length) {
    return {
      longPauses: [],
      totalPauseMs: 0,
    };
  }

  const longPauses = [];
  let totalPauseMs = 0;

  for (let index = 1; index < wordTimings.length; index += 1) {
    const gap = wordTimings[index].start - wordTimings[index - 1].end;

    if (gap > 250) {
      totalPauseMs += gap;
    }

    if (gap > 1200) {
      longPauses.push({
        afterWord: wordTimings[index - 1].word,
        beforeWord: wordTimings[index].word,
        durationMs: gap,
      });
    }
  }

  return {
    longPauses,
    totalPauseMs,
  };
}

function countMatches(steps) {
  return steps.reduce((total, step) => total + (step.type === "match" ? 1 : 0), 0);
}

export function analyzeReading({ expectedText, spokenText, wordTimings = [], audioDurationMs = 0 }) {
  const expectedTokens = tokenize(expectedText);
  const spokenTokens = tokenize(spokenText);
  const matrix = createMatrix(expectedTokens, spokenTokens);
  const steps = backtrackAlignment(matrix, expectedTokens, spokenTokens);
  const pauseMetrics = detectPauseMetrics(wordTimings);
  const miscues = steps
    .map((step, index) => {
      if (step.type === "match") {
        return null;
      }

      const miscueType = classifyMiscue(step, steps[index - 1], steps[index + 1]);

      return {
        type: miscueType,
        expected: step.expected,
        spoken: step.spoken,
        tokenIndex: step.expectedIndex,
      };
    })
    .filter(Boolean);

  const totalWords = Math.max(expectedTokens.length, spokenTokens.length, 1);
  const accuracy = Math.max(0, Math.round((countMatches(steps) / totalWords) * 100));
  const durationMinutes = Math.max(audioDurationMs, wordTimings.at(-1)?.end ?? 0, 1) / 60000;
  const wordsPerMinute = Math.round(spokenTokens.length / durationMinutes);

  if (pauseMetrics.longPauses.length) {
    miscues.push(
      ...pauseMetrics.longPauses.map((pause) => ({
        type: "long_pause",
        expected: pause.beforeWord,
        spoken: pause.beforeWord,
        tokenIndex: expectedTokens.indexOf(pause.beforeWord),
        durationMs: pause.durationMs,
      }))
    );
  }

  const graphemeCounts = expectedTokens.reduce((accumulator, token, index) => {
    const firstDigraph = token.slice(0, 2);
    const key = ["sh", "ch", "th", "ph", "wh"].includes(firstDigraph) ? firstDigraph : token[0];
    const tokenHasMiscue = miscues.some((miscue) => miscue.tokenIndex === index);

    if (!key) {
      return accumulator;
    }

    const current = accumulator[key] ?? { seen: 0, miscues: 0 };
    current.seen += 1;
    current.miscues += tokenHasMiscue ? 1 : 0;
    accumulator[key] = current;
    return accumulator;
  }, {});

  return {
    expectedText,
    spokenText,
    alignedSpokenText: spokenTokens.join(" "),
    miscues,
    fluency: {
      accuracy,
      wordsPerMinute,
      totalPauseMs: pauseMetrics.totalPauseMs,
      longPauseCount: pauseMetrics.longPauses.length,
      selfCorrectionCount: miscues.filter((miscue) => miscue.type === "self_correction").length,
    },
    graphemeStats: graphemeCounts,
  };
}
