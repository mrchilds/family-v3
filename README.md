# kin

A calm, voice-first family dashboard for the kitchen iPad. Built with React, TypeScript, and Vite. All fonts and illustrations are included locally.

## Run

Use Node.js 22.12+ or Node 24. From your local checkout:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000` on the same computer. Keep the server and browser open while developing: Vite updates the interface as files change. Open this checkout as a local Codex project so the agent edits the same files your browser serves.

The development server binds to `0.0.0.0:3000` and fails if that port is occupied. For an iPad preview, use an HTTPS deployment. Microphone recognition usually requires a secure context, microphone permission, and the browser's speech service. In Safari, Share → Add to Home Screen gives kin its own app icon and a standalone layout.

```sh
npm run build       # TypeScript and production build
npm test            # Assistant behavior and edge cases
npm run test:e2e    # Browser smoke checks; dev server must already run
npm run preview     # Serve the production build on port 3000
```

The browser suite uses `/usr/bin/chromium` when available, or a Playwright-installed Chromium browser. On a Mac, run `npx playwright install chromium` once before `npm run test:e2e`. `KIN_CHROMIUM_PATH` overrides the browser executable, and `KIN_TEST_URL` selects a different running instance. Browser installation is optional for ordinary development.

## What works

- Today: family schedule, contextual kit reminder, children’s routine progress, dinner, and groceries.
- Calendar: browse weeks, select days, filter family members, and add plans.
- Routines: complete or undo jobs, add assigned jobs, and pin a gentle kit reminder.
- Shopping: add, check off, remove, or clear groceries. Meal ingredient additions avoid duplicates.
- Meals: explore a sample week and send ingredients to shopping.
- Family: fridge notes, including notes created by voice, and individual progress.
- Voice: real browser dictation, optional spoken replies, tappable examples, and a keyboard alternative.
- Local persistence: plans, jobs, shopping, notes, preferences, and nudges survive a browser refresh.

Try these with **Talk to kin**:

> “What’s on today?”
>
> “Add strawberries and oat milk to shopping.”
>
> “Remind Leo to pack his PE kit at 8am.”
>
> “Mark Ella’s maths homework done.”
>
> “Add swimming tomorrow at 4pm.”
>
> “Leave a note: Pizza and a film on Saturday?”

## Demo boundaries

The starting data represents a fictional family on Friday, 4 December 2026, at 2:45pm. The weather and meal plan are illustrative. The on-device command interpreter is deterministic; there is no connected language model or hidden API key. Unsupported requests are explained rather than pretending to complete them.

Browser speech recognition can send audio to the browser vendor's speech service. This app does not record audio or run an always-listening microphone. Spoken replies use the browser’s text-to-speech capability. Automated checks exercise recognition event handling with a stub; a physical iPad microphone and its speech service still need to be tested on that device.

Data is stored in this browser’s local storage, not synced across devices or accounts. Reminders appear on the dashboard; background push notifications, real calendar integrations, email, live weather, dietary safety checks, and remote AI are not connected. A production family service needs authentication, a shared database, secure AI integration, and notification/calendar connections. The current demo makes no external bookings, sends no messages, and places no orders.

## Project map

- `src/App.tsx`: navigation, views, local state, and forms.
- `src/data.ts`: sample family, plans, jobs, groceries, and meals.
- `src/lib/assistant.ts`: typed local command interpreter.
- `src/components/VoiceAssistant.tsx`: browser dictation and accessible voice dialog.
- `src/styles.css`: responsive visual system.
- `tests/smoke.mjs`: functional browser checks and viewport checks.

For this cloud workspace, the checkout is `/workspace/family-v3`. Use `npm ci --cache /tmp/kin-npm-cache --no-audit --no-fund` if its default npm cache is unavailable. The cloud task already has an isolated checkout; no additional Git worktree is needed.
