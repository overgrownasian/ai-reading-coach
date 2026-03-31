function nextSignalLevel(totalMiscues, repeatedPatternCount) {
  if (totalMiscues >= 8 || repeatedPatternCount >= 2) {
    return "recommend_evaluation";
  }

  if (totalMiscues >= 4 || repeatedPatternCount >= 1) {
    return "watch";
  }

  return "low_risk";
}

function explainAssociations(repeatedPatterns, sentenceResults) {
  const longPauseCount = sentenceResults.reduce(
    (total, result) => total + result.analysis.fluency.longPauseCount,
    0
  );
  const omissionCount = sentenceResults.reduce(
    (total, result) =>
      total + result.analysis.miscues.filter((miscue) => miscue.type === "omission").length,
    0
  );
  const substitutionCount = sentenceResults.reduce(
    (total, result) =>
      total + result.analysis.miscues.filter((miscue) => miscue.type === "substitution").length,
    0
  );

  const associations = [];

  if (repeatedPatterns.some((pattern) => ["sh", "ch", "th", "r", "l"].includes(pattern.grapheme))) {
    associations.push(
      "Repeated sound-pattern difficulty can be present with phonological processing weaknesses and some speech sound disorders."
    );
  }

  if (longPauseCount >= 2 || omissionCount >= 2) {
    associations.push(
      "Frequent hesitations or skipped words can be present when a child is working hard to decode print, including in some reading disorders such as dyslexia."
    );
  }

  if (substitutionCount >= 2) {
    associations.push(
      "Consistent substitutions may be present with weak phonics mapping, phonological processing difficulty, or other early reading challenges."
    );
  }

  if (!associations.length) {
    associations.push(
      "No strong pattern stood out in this session, though isolated miscues can still happen in typical early reading."
    );
  }

  return associations;
}

export function summarizeScreening(sentenceResults) {
  const graphemeTotals = {};
  let totalMiscues = 0;

  for (const result of sentenceResults) {
    totalMiscues += result.analysis.miscues.length;

    for (const [grapheme, counts] of Object.entries(result.analysis.graphemeStats)) {
      const current = graphemeTotals[grapheme] ?? { seen: 0, miscues: 0 };
      current.seen += counts.seen;
      current.miscues += counts.miscues;
      graphemeTotals[grapheme] = current;
    }
  }

  const repeatedPatterns = Object.entries(graphemeTotals)
    .filter(([, counts]) => counts.seen >= 2 && counts.miscues / counts.seen >= 0.5)
    .map(([grapheme, counts]) => ({
      grapheme,
      seen: counts.seen,
      miscues: counts.miscues,
    }));

  const signalLevel = nextSignalLevel(totalMiscues, repeatedPatterns.length);

  const recommendation =
    signalLevel === "recommend_evaluation"
      ? "Multiple repeated decoding patterns were observed. Consider sharing these observations with a reading specialist or speech-language professional."
      : signalLevel === "watch"
        ? "A few repeated reading patterns were observed. Keep practicing and monitor whether the same sound patterns remain difficult."
        : "Current session shows low concern. Keep building confidence with short, successful reading turns.";

  const rationale = repeatedPatterns.length
    ? repeatedPatterns.map((pattern) => `${pattern.grapheme}: ${pattern.miscues}/${pattern.seen}`).join(", ")
    : "No repeated grapheme pattern stood out in this session.";

  return {
    signalLevel,
    confidenceBand: sentenceResults.length >= 3 ? "medium" : "low",
    recommendation,
    rationale,
    associatedIndicators: explainAssociations(repeatedPatterns, sentenceResults),
    repeatedPatterns,
    disclaimer:
      "This summary is a coaching and screening aid only. It does not diagnose dyslexia, speech disorders, or language disorders.",
  };
}

export function buildSessionReport({ childName, passageTitle, sentenceResults, screeningSummary }) {
  const totals = sentenceResults.reduce(
    (accumulator, result) => {
      accumulator.miscues += result.analysis.miscues.length;
      accumulator.wordsPerMinute.push(result.analysis.fluency.wordsPerMinute);
      accumulator.longPauses += result.analysis.fluency.longPauseCount;
      accumulator.selfCorrections += result.analysis.fluency.selfCorrectionCount;
      return accumulator;
    },
    {
      miscues: 0,
      wordsPerMinute: [],
      longPauses: 0,
      selfCorrections: 0,
    }
  );

  const averageWordsPerMinute = totals.wordsPerMinute.length
    ? Math.round(
        totals.wordsPerMinute.reduce((sum, value) => sum + value, 0) / totals.wordsPerMinute.length
      )
    : 0;

  return {
    childName,
    passageTitle,
    sentenceCount: sentenceResults.length,
    totalMiscues: totals.miscues,
    averageWordsPerMinute,
    longPauses: totals.longPauses,
    selfCorrections: totals.selfCorrections,
    screeningSummary,
    sentenceBreakdown: sentenceResults.map((result) => ({
      sentenceIndex: result.sentenceIndex,
      expectedText: result.analysis.expectedText,
      heardText: result.transcription.transcript,
      miscues: result.analysis.miscues,
      wordsPerMinute: result.analysis.fluency.wordsPerMinute,
      accuracy: result.analysis.fluency.accuracy,
      caregiverNote: result.feedback.caregiverNote,
    })),
  };
}
