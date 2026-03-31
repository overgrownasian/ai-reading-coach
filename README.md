# AI Reading Coach MVP

A Next.js prototype for an early-reader coaching app that listens sentence-by-sentence, detects likely reading miscues, and gives caregiver-safe screening summaries.

## What this includes

- Live read-aloud session flow for a parent/caregiver and child
- Sentence-level audio or transcript submission
- OpenAI transcription integration via `gpt-4o-transcribe`
- Reading analysis for substitutions, omissions, insertions, repetitions, self-corrections, and long pauses
- Coaching prompts tied to phonics cues and simple mouth-shape guidance
- Session-level screening summaries framed as observations, not diagnoses
- Mock transcript path so you can demo the UX before wiring a production audio pipeline

## Run locally

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env.local` and add your OpenAI key.
3. Start the app:

```bash
npm run dev
```

4. Open `http://localhost:3000`.

## Notes

- If `OPENAI_API_KEY` is missing, the app still works with transcript override mode.
- The current OpenAI integration requests JSON transcript output and derives approximate word timings locally for analysis.
- Audio clips are kept in memory in this MVP. Replace the in-memory store with durable storage before production use.
- This app is intentionally scoped to `screening + coaching`, not diagnosis.
