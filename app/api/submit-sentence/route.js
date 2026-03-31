import { NextResponse } from "next/server";
import { getPassageById } from "@/lib/passage-store";
import { getSession, appendSentenceResult } from "@/lib/session-store";
import { transcribeSentence } from "@/lib/transcription";
import { analyzeReading } from "@/lib/reading-analysis";
import { generateFeedback } from "@/lib/coaching";

export async function POST(request) {
  const body = await request.json();
  const sessionId = body.sessionId?.trim();
  const sentenceIndex = Number(body.sentenceIndex);

  if (!sessionId || Number.isNaN(sentenceIndex)) {
    return NextResponse.json(
      { error: "sessionId and sentenceIndex are required." },
      { status: 400 }
    );
  }

  const session = getSession(sessionId);

  if (!session) {
    return NextResponse.json({ error: "Unknown session." }, { status: 404 });
  }

  const passage = getPassageById(session.passageId);
  const expectedText = passage.sentences[sentenceIndex];

  if (!expectedText) {
    return NextResponse.json({ error: "Unknown sentence index." }, { status: 404 });
  }

  try {
    const transcription = await transcribeSentence({
      audioBase64: body.audioBase64,
      transcriptOverride: body.transcriptOverride,
      expectedText,
      capturedAudioDurationMs: body.audioDurationMs,
      apiKey: body.apiKey,
      fileName: body.fileName,
    });

    const analysis = analyzeReading({
      expectedText,
      spokenText: transcription.transcript,
      wordTimings: transcription.wordTimings,
      audioDurationMs: transcription.audioDurationMs,
    });

    const feedback = generateFeedback(analysis);
    const appended = appendSentenceResult(sessionId, {
      sentenceIndex,
      transcription,
      analysis,
      feedback,
    });

    if (!appended) {
      return NextResponse.json({ error: "Could not update session." }, { status: 500 });
    }

    return NextResponse.json({
      transcriptionResult: {
        transcript: transcription.transcript,
        confidence: transcription.confidence,
        wordTimings: transcription.wordTimings,
        audioClipRef: `${sessionId}:${sentenceIndex}`,
        source: transcription.source,
        reason: transcription.reason,
      },
      readingAnalysisResult: analysis,
      feedbackResult: feedback,
      screeningSummary: appended.screeningSummary,
      sessionReport: appended.sessionReport,
      completedSentenceCount: appended.session.sentenceResults.length,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unexpected processing error.",
      },
      { status: 500 }
    );
  }
}
