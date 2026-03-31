const CUE_MAP = {
  b: {
    sound: "/b/",
    prompt: "Let's try the /b/ sound again. Lips together first, then a quick pop of air.",
  },
  p: {
    sound: "/p/",
    prompt: "Start with your lips together and puff a little air for /p/.",
  },
  m: {
    sound: "/m/",
    prompt: "Close your lips gently and let the sound hum for /m/.",
  },
  s: {
    sound: "/s/",
    prompt: "Smile a little and let the /s/ sound slide out like a soft snake.",
  },
  sh: {
    sound: "/sh/",
    prompt: "Round your lips a bit and make a quiet /sh/ sound.",
  },
  ch: {
    sound: "/ch/",
    prompt: "Start with a tiny stop, then let /ch/ burst out.",
  },
  th: {
    sound: "/th/",
    prompt: "Put your tongue lightly between your teeth for /th/.",
  },
  r: {
    sound: "/r/",
    prompt: "Pull your tongue back a little for /r/ and keep your lips relaxed.",
  },
  l: {
    sound: "/l/",
    prompt: "Touch the tip of your tongue just behind your top teeth for /l/.",
  },
};

function severityFromMiscues(miscues, fluency) {
  const weightedCount = miscues.reduce((total, miscue) => {
    if (miscue.type === "substitution" || miscue.type === "omission") {
      return total + 2;
    }

    if (miscue.type === "long_pause") {
      return total + 1.5;
    }

    return total + 1;
  }, 0);

  if (weightedCount >= 5 || fluency.accuracy < 65) {
    return "high";
  }

  if (weightedCount >= 2 || fluency.accuracy < 85) {
    return "medium";
  }

  return "low";
}

export function generateFeedback(analysis) {
  const { miscues, expectedText, fluency } = analysis;
  const severity = severityFromMiscues(miscues, fluency);

  if (!miscues.length) {
    return {
      severity: "low",
      childMessage: "Nice reading. You kept a steady pace and matched the sentence well.",
      caregiverNote:
        "This sentence was read accurately with no obvious miscue pattern. Continue to the next sentence.",
      suggestedAction: "continue",
      focusGrapheme: null,
    };
  }

  const priorityMiscue =
    miscues.find((miscue) => miscue.type === "substitution") ??
    miscues.find((miscue) => miscue.type === "omission") ??
    miscues[0];

  const focusWord = priorityMiscue.expected ?? priorityMiscue.spoken ?? "";
  const digraph = focusWord.slice(0, 2);
  const graphemeKey = CUE_MAP[digraph] ? digraph : focusWord[0];
  const cue = CUE_MAP[graphemeKey];

  let childMessage = "Let's try that sentence one more time together.";

  if (cue) {
    childMessage = `${cue.prompt} Then read the sentence once more.`;
  } else if (priorityMiscue.type === "long_pause") {
    childMessage = "Take a breath, point to the next word, and try the whole sentence smoothly once more.";
  }

  const caregiverNote = [
    `Observed ${miscues.length} likely miscues in: "${expectedText}"`,
    fluency.longPauseCount
      ? `There were ${fluency.longPauseCount} long pauses, which may reflect decoding effort.`
      : "Pacing stayed mostly steady.",
    cue
      ? `Prompt the child with the ${cue.sound} sound and a short mouth-shape cue, then retry once.`
      : "Use a brief retry with encouragement, then move on."
  ].join(" ");

  return {
    severity,
    childMessage,
    caregiverNote,
    suggestedAction: severity === "high" ? "retry" : "continue",
    focusGrapheme: graphemeKey ?? null,
  };
}
