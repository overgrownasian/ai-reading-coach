import { randomUUID } from "node:crypto";
import { getPassageById } from "./passage-store.js";
import { buildSessionReport, summarizeScreening } from "./screening.js";

const sessions = new Map();

export function createSession({ childName, passageId, mode = "live_read_aloud" }) {
  const passage = getPassageById(passageId);
  const session = {
    id: randomUUID(),
    childName,
    passageId: passage.id,
    mode,
    createdAt: new Date().toISOString(),
    sentenceResults: [],
  };

  sessions.set(session.id, session);

  return {
    session,
    passage,
  };
}

export function getSession(sessionId) {
  return sessions.get(sessionId) ?? null;
}

export function appendSentenceResult(sessionId, result) {
  const session = sessions.get(sessionId);

  if (!session) {
    return null;
  }

  const passage = getPassageById(session.passageId);
  session.sentenceResults.push(result);
  sessions.set(sessionId, session);

  const screeningSummary = summarizeScreening(session.sentenceResults);

  return {
    session,
    screeningSummary,
    sessionReport: buildSessionReport({
      childName: session.childName,
      passageTitle: passage.title,
      sentenceResults: session.sentenceResults,
      screeningSummary,
    }),
  };
}
