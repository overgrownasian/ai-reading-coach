import { sentenceToWordTimings, tokenize } from "./text.js";

function decodeDataUrl(dataUrl) {
  const [, base64 = ""] = dataUrl.split(",");
  return Buffer.from(base64, "base64");
}

function createMockTranscription(expectedText, transcriptOverride) {
  const transcript = transcriptOverride?.trim() || expectedText;

  return {
    transcript,
    confidence: transcript === expectedText ? 0.97 : 0.81,
    wordTimings: sentenceToWordTimings(transcript),
    audioDurationMs: tokenize(transcript).length * 420,
    source: "mock",
    reason: "transcript_override",
  };
}

export async function transcribeSentence({
  audioBase64,
  transcriptOverride,
  expectedText,
  capturedAudioDurationMs,
  apiKey,
  fileName = "sentence.webm",
}) {
  if (transcriptOverride?.trim()) {
    return createMockTranscription(expectedText, transcriptOverride);
  }

  if (!audioBase64) {
    throw new Error("No audio was captured for this sentence.");
  }

  const activeApiKey = apiKey?.trim() || process.env.OPENAI_API_KEY;

  if (!activeApiKey) {
    throw new Error("OpenAI API key is missing. Add it from the settings menu or set OPENAI_API_KEY on the server.");
  }

  const formData = new FormData();
  const buffer = decodeDataUrl(audioBase64);
  const file = new File([buffer], fileName, { type: "audio/webm" });

  formData.append("file", file);
  formData.append("model", process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-transcribe");
  formData.append("response_format", "json");
  formData.append("prompt", expectedText);

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${activeApiKey}`,
    },
    body: formData,
    cache: "no-store",
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Transcription failed: ${response.status} ${message}`);
  }

  const data = await response.json();
  const transcript = data.text ?? expectedText;
  const derivedWordTimings = sentenceToWordTimings(transcript);

  return {
    transcript,
    confidence: typeof data.confidence === "number" ? data.confidence : null,
    wordTimings: derivedWordTimings,
    audioDurationMs: capturedAudioDurationMs || tokenize(transcript).length * 420,
    source: "openai",
    reason: "live_audio",
  };
}
