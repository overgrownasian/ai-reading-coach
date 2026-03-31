export function normalizeWord(word) {
  return word.toLowerCase().replace(/[^a-z']/g, "");
}

export function tokenize(text) {
  return text
    .split(/\s+/)
    .map((word) => normalizeWord(word))
    .filter(Boolean);
}

export function sentenceToWordTimings(sentence, startAtMs = 0, wordDurationMs = 420) {
  const words = tokenize(sentence);

  return words.map((word, index) => ({
    word,
    start: startAtMs + index * wordDurationMs,
    end: startAtMs + index * wordDurationMs + wordDurationMs - 70,
  }));
}
