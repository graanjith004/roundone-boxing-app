# Jab-Cross drill demo

`src/components/DrillDemo.tsx` cycles 4 still frames on a timer (3 s each) with play/pause, tap-a-bar to jump, and an optional voice. It is shown on the Round Summary screen.

## Images you add (from Gemini)

Put these four files in `public/drills/jab-cross/`:

| File | Frame |
|:---|:---|
| `frame-1.png` | Guard stance |
| `frame-2.png` | Jab |
| `frame-3.png` | Cross with hip turn |
| `frame-4.png` | Back to guard |

Until a file exists the demo shows an "Image not added yet" placeholder for that frame. Landscape 4:3 works best. Other names or formats: edit `JAB_CROSS_FRAMES` in `DrillDemo.tsx`.

## Voice

Voice is off until the user taps the speaker (browsers block autoplay).

1. The component plays `public/drills/jab-cross/voice-N.wav`.
2. If that file is missing or fails, it speaks the same line with the browser voice (SpeechSynthesis).

Generate the WAV files with Gemini text-to-speech (reads `GEMINI_API_KEY` from `.env`, never prints it):

```powershell
npm run generate-voice
npm run generate-voice -- --force
```

Model: `gemini-3.8-flash-tts` (current model in https://ai.google.dev/gemini-api/docs/speech-generation, checked 2026-11-20), voice `Kore`. Override with `GEMINI_TTS_MODEL` and `GEMINI_TTS_VOICE` in `.env`. Needs `@google/genai` 2.24 or newer (3.6.1 is installed).
