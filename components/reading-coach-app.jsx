"use client";

import { useEffect, useRef, useState, useTransition } from "react";

const EMPTY_RESULT = {
  transcriptionResult: null,
  readingAnalysisResult: null,
  feedbackResult: null,
  screeningSummary: null,
  sessionReport: null,
};

export function ReadingCoachApp({ passages }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [childName, setChildName] = useState("Maya");
  const [passageId, setPassageId] = useState(passages[0]?.id ?? "");
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState("Start a session, then tap Record and let the child read the sentence aloud.");
  const [errorMessage, setErrorMessage] = useState("");
  const [result, setResult] = useState(EMPTY_RESULT);
  const [isRecording, setIsRecording] = useState(false);
  const [audioBase64, setAudioBase64] = useState("");
  const [audioDurationMs, setAudioDurationMs] = useState(0);
  const [audioFileName, setAudioFileName] = useState("sentence.webm");
  const [isPending, startTransition] = useTransition();
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  const activePassage =
    passages.find((passage) => passage.id === (session?.passage.id ?? passageId)) ?? passages[0];
  const sentenceIndex = session?.sentenceIndex ?? 0;
  const activeSentence = activePassage?.sentences?.[sentenceIndex] ?? "";
  const allDone = session ? sentenceIndex >= activePassage.sentences.length : false;

  useEffect(() => {
    const savedApiKey = window.localStorage.getItem("brightbird-openai-api-key") || "";
    setApiKey(savedApiKey);

    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function startSession() {
    setErrorMessage("");
    setReportOpen(false);
    startTransition(async () => {
      try {
        const response = await fetch("/api/start-session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            childName,
            passageId,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not start session.");
        }

        setSession({
          sessionId: data.sessionId,
          childName: data.childName,
          passage: data.passage,
          sentenceIndex: 0,
        });
        setResult(EMPTY_RESULT);
        setAudioBase64("");
        setAudioDurationMs(0);
        setStatus(`Session started for ${data.childName}. Tap Record when the child is ready.`);
      } catch (error) {
        setErrorMessage(error.message);
      }
    });
  }

  function endSession() {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
    }

    setSession(null);
    setResult(EMPTY_RESULT);
    setAudioBase64("");
    setAudioDurationMs(0);
    setReportOpen(false);
    setErrorMessage("");
    setStatus("Session ended. Choose a passage and start again when you're ready.");
  }

  async function beginRecording() {
    setErrorMessage("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const nextFileName = `sentence-${Date.now()}.${mimeType?.includes("mp4") ? "m4a" : "webm"}`;
      chunksRef.current = [];
      streamRef.current = stream;
      recorderRef.current = recorder;
      setAudioFileName(nextFileName);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const base64 = await blobToDataUrl(blob);
        const durationMs = await getAudioDurationMs(blob);
        setAudioBase64(base64);
        setAudioDurationMs(durationMs);
        setStatus("Audio captured. Analyzing the sentence now.");
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        await submitSentence(base64, nextFileName, durationMs);
      };

      recorder.start();
      setIsRecording(true);
      setStatus("Recording. Tap again to stop and analyze.");
    } catch (error) {
      setErrorMessage("Microphone access failed. Check browser microphone permission and try again.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    setIsRecording(false);
  }

  async function submitSentence(overrideAudioBase64, overrideFileName, overrideAudioDurationMs) {
    if (!session || !activeSentence) {
      return;
    }

    setErrorMessage("");
    const audioToSend = overrideAudioBase64 ?? audioBase64;
    const fileNameToSend = overrideFileName ?? audioFileName;
    const audioDurationToSend = overrideAudioDurationMs ?? audioDurationMs;

    const runSubmission = async () => {
      try {
        const response = await fetch("/api/submit-sentence", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sessionId: session.sessionId,
            sentenceIndex,
            audioBase64: audioToSend,
            audioDurationMs: audioDurationToSend,
            apiKey,
            fileName: fileNameToSend,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not submit sentence.");
        }

        setResult(data);
        setAudioBase64("");
        setAudioDurationMs(0);
        setStatus(
          data.feedbackResult?.suggestedAction === "retry"
            ? "Try the sentence once more with the cue, then continue."
            : "Sentence analyzed. Review the note, then continue."
        );
      } catch (error) {
        setErrorMessage(error.message);
      }
    };

    if (overrideAudioBase64 !== undefined) {
      await runSubmission();
      return;
    }

    startTransition(runSubmission);
  }

  function nextSentence() {
    if (!session) {
      return;
    }

    setResult((current) => ({
      ...EMPTY_RESULT,
      screeningSummary: current.screeningSummary,
      sessionReport: current.sessionReport,
    }));
    setAudioBase64("");
    setAudioDurationMs(0);
    setSession((current) => ({
      ...current,
      sentenceIndex: current.sentenceIndex + 1,
    }));
    setStatus("Next sentence ready. Tap Record when the child is ready.");
  }

  function saveApiKey() {
    window.localStorage.setItem("brightbird-openai-api-key", apiKey.trim());
    setSettingsOpen(false);
    setStatus(apiKey.trim() ? "OpenAI key saved in this browser." : "OpenAI key removed from this browser.");
  }

  function clearApiKey() {
    setApiKey("");
    window.localStorage.removeItem("brightbird-openai-api-key");
    setSettingsOpen(false);
    setStatus("OpenAI key removed from this browser.");
  }

  const canRecord = Boolean(session && !allDone) && !isPending;

  return (
    <main className="shell">
      <section className="main-grid main-grid--single">
        <div className="workspace">
          <div className="workspace-head">
            <div>
              <p className="eyebrow">Brightbird Reading Coach</p>
              <h2>Read one sentence at a time</h2>
              <p className="microcopy">
                Choose a passage, start the session, then use the record button while the child
                reads aloud.
              </p>
            </div>
            <div className="workspace-tools">
              <div className="badge">{apiKey.trim() ? "API key saved" : "Add API key in settings"}</div>
              <button
                className="icon-button"
                type="button"
                onClick={() => setSettingsOpen((current) => !current)}
                aria-label="Open settings"
                aria-expanded={settingsOpen}
              >
                <span className="icon-button__glyph">{"\u2699"}</span>
              </button>
            </div>
          </div>

          <div className="controls controls--two">
            <div className="field">
              <label htmlFor="child-name">Child name</label>
              <input
                id="child-name"
                value={childName}
                onChange={(event) => setChildName(event.target.value)}
                placeholder="Maya"
              />
            </div>
            <div className="field">
              <label htmlFor="passage">Passage</label>
              <select
                id="passage"
                value={passageId}
                onChange={(event) => setPassageId(event.target.value)}
                disabled={Boolean(session)}
              >
                {passages.map((passage) => (
                  <option key={passage.id} value={passage.id}>
                    {passage.title} - {passage.difficulty}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="actions" style={{ marginTop: "1rem" }}>
            <button
              className="button button-primary"
              onClick={session ? endSession : startSession}
              disabled={isPending || (session ? false : !childName.trim())}
            >
              {session ? "End Session" : "Start Session"}
            </button>
            <button
              className={`record-button ${isRecording ? "recording" : ""}`}
              onClick={isRecording ? stopRecording : beginRecording}
              disabled={!canRecord}
              aria-label={isRecording ? "Stop recording" : "Start recording"}
            >
              <span className="record-button__dot" />
              <span>{isRecording ? "Stop" : "Record"}</span>
            </button>
            {isRecording ? (
              <div className="recording-indicator fade-in" aria-live="polite">
                <span className="recording-indicator__label">Listening now</span>
                <span className="recording-indicator__wave" aria-hidden="true">
                  <span className="recording-indicator__bar" />
                  <span className="recording-indicator__bar" />
                  <span className="recording-indicator__bar" />
                  <span className="recording-indicator__bar" />
                  <span className="recording-indicator__bar" />
                </span>
              </div>
            ) : null}
            <button className="button button-secondary" onClick={nextSentence} disabled={!session || !result.feedbackResult || allDone}>
              Next Sentence
            </button>
            {result.sessionReport ? (
              <button className="button button-secondary" onClick={() => setReportOpen(true)}>
                View Report
              </button>
            ) : null}
          </div>

          <div className={`status ${errorMessage ? "error" : ""}`} style={{ marginTop: "1rem" }}>
            {errorMessage || status}
          </div>

          {session && !allDone ? (
            <div className="sentence-stage fade-in">
              <div className="sentence-label">
                Sentence {sentenceIndex + 1} of {activePassage.sentences.length}
              </div>
              <p className="sentence-text">{activeSentence}</p>
            </div>
          ) : null}

          {session && allDone ? (
            <div className="sentence-stage fade-in">
              <div className="sentence-label">Session complete</div>
              <p className="sentence-text">The passage is finished. Open the report for the full summary or restart for another read.</p>
            </div>
          ) : null}

          {result.feedbackResult ? (
            <div className="analysis-block fade-in">
              <div className="feedback-grid">
                <div className="detail">
                  <h3>Try with the child</h3>
                  <p className="quote">{result.feedbackResult.childMessage}</p>
                </div>
                <div className="detail">
                  <h3>What to notice</h3>
                  <p className="quote">{result.feedbackResult.caregiverNote}</p>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="side-column">
          <div className="strip">
            <h3>Current Passage</h3>
            <p>{activePassage.description}</p>
            <div className="chips">
              <span className="chip">{activePassage.title}</span>
              <span className="chip">{activePassage.difficulty}</span>
            </div>
          </div>

          <div className="strip">
            <h3>Sentence Analysis</h3>
            {result.readingAnalysisResult ? (
              <div className="summary-grid fade-in">
                <div className="metric-row">
                  <span className="metric-label">Heard</span>
                  <span className="metric-value">{result.transcriptionResult?.transcript || "Waiting"}</span>
                </div>
                <div className="metric-row">
                  <span className="metric-label">Accuracy</span>
                  <span className="metric-value">{result.readingAnalysisResult.fluency.accuracy}%</span>
                </div>
                <div className="metric-row">
                  <span className="metric-label">Words/minute</span>
                  <span className="metric-value">{result.readingAnalysisResult.fluency.wordsPerMinute}</span>
                </div>
                <div className="metric-row">
                  <span className="metric-label">Miscues</span>
                  <span className="metric-value">{result.readingAnalysisResult.miscues.length}</span>
                </div>
                <div className="chips">
                  {result.readingAnalysisResult.miscues.length ? (
                    result.readingAnalysisResult.miscues.map((miscue, index) => (
                      <span
                        key={`${miscue.type}-${index}`}
                        className={`chip ${
                          miscue.type === "substitution" || miscue.type === "omission"
                            ? "warn"
                            : miscue.type === "long_pause"
                              ? "danger"
                              : "success"
                        }`}
                      >
                        {miscue.type.replaceAll("_", " ")}
                      </span>
                    ))
                  ) : (
                    <span className="chip success">steady read</span>
                  )}
                </div>
              </div>
            ) : (
              <p>The child’s transcript, pace, and reading miscues will appear here after the first sentence.</p>
            )}
          </div>

          <div className="detail">
            <h3>Screening Summary</h3>
            {result.screeningSummary ? (
              <>
                <div className="chips" style={{ marginBottom: "0.9rem" }}>
                  <span
                    className={`chip ${
                      result.screeningSummary.signalLevel === "recommend_evaluation"
                        ? "danger"
                        : result.screeningSummary.signalLevel === "watch"
                          ? "warn"
                          : "success"
                    }`}
                  >
                    {result.screeningSummary.signalLevel.replaceAll("_", " ")}
                  </span>
                  <span className="chip">confidence: {result.screeningSummary.confidenceBand}</span>
                </div>
                <p>{result.screeningSummary.recommendation}</p>
                <p className="microcopy">Rationale: {result.screeningSummary.rationale}</p>
                <ul className="list">
                  {result.screeningSummary.associatedIndicators.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <ul className="list">
                  <li>{result.screeningSummary.disclaimer}</li>
                </ul>
              </>
            ) : (
              <p>Patterns across sentences will roll up here as the child reads through the passage.</p>
            )}
          </div>
        </div>
      </section>

      {reportOpen && result.sessionReport ? (
        <div className="modal-backdrop" onClick={() => setReportOpen(false)}>
          <div className="modal-card fade-in" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Session Report</p>
                <h3>{result.sessionReport.childName} - {result.sessionReport.passageTitle}</h3>
              </div>
              <button className="icon-button" type="button" onClick={() => setReportOpen(false)} aria-label="Close report">
                <span className="icon-button__glyph">x</span>
              </button>
            </div>
            <div className="summary-grid">
              <div className="metric-row">
                <span className="metric-label">Sentences heard</span>
                <span className="metric-value">{result.sessionReport.sentenceCount}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Average words/minute</span>
                <span className="metric-value">{result.sessionReport.averageWordsPerMinute}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Total miscues</span>
                <span className="metric-value">{result.sessionReport.totalMiscues}</span>
              </div>
              <div className="metric-row">
                <span className="metric-label">Long pauses</span>
                <span className="metric-value">{result.sessionReport.longPauses}</span>
              </div>
            </div>
            <div className="detail" style={{ marginTop: "1rem" }}>
              <h3>Screening Notes</h3>
              <p>{result.sessionReport.screeningSummary.recommendation}</p>
              <p className="microcopy">Rationale: {result.sessionReport.screeningSummary.rationale}</p>
              <ul className="list">
                {result.sessionReport.screeningSummary.associatedIndicators.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <ul className="list">
                <li>{result.sessionReport.screeningSummary.disclaimer}</li>
              </ul>
            </div>
            <div className="detail" style={{ marginTop: "1rem" }}>
              <h3>Sentence Breakdown</h3>
              <div className="report-list">
                {result.sessionReport.sentenceBreakdown.map((entry) => (
                  <div key={entry.sentenceIndex} className="report-item">
                    <strong>Sentence {entry.sentenceIndex + 1}</strong>
                    <p className="microcopy">Expected: {entry.expectedText}</p>
                    <p className="microcopy">Heard: {entry.heardText}</p>
                    <p className="microcopy">Accuracy: {entry.accuracy}% - WPM: {entry.wordsPerMinute}</p>
                    <p className="microcopy">
                      Miscues:{" "}
                      {entry.miscues.length
                        ? entry.miscues.map((miscue) => miscue.type.replaceAll("_", " ")).join(", ")
                        : "none observed"}
                    </p>
                    <p className="microcopy">{entry.caregiverNote}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {settingsOpen ? (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal-card modal-card--settings fade-in" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Settings</p>
                <h3>Live transcription</h3>
              </div>
              <button className="icon-button" type="button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">
                <span className="icon-button__glyph">x</span>
              </button>
            </div>
            <div className="field">
              <label htmlFor="api-key">OpenAI API key</label>
              <input
                id="api-key"
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="sk-proj-..."
              />
            </div>
            <div className="actions" style={{ marginTop: "1rem" }}>
              <button className="button button-primary" type="button" onClick={saveApiKey}>
                Save Key
              </button>
              <button className="button button-secondary" type="button" onClick={clearApiKey}>
                Clear Key
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function getAudioDurationMs(blob) {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    const objectUrl = URL.createObjectURL(blob);

    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      const seconds = Number.isFinite(audio.duration) ? audio.duration : 0;
      URL.revokeObjectURL(objectUrl);
      resolve(Math.max(0, Math.round(seconds * 1000)));
    };
    audio.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(0);
    };
    audio.src = objectUrl;
  });
}

function getSupportedMimeType() {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }

  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
}
