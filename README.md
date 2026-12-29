# BriefReady

**See your guesses before you price them.**

Paste a client's project request. Say what you would assume. BriefReady shows which of those assumptions the client really said, labels every point Confirmed, Unclear or Missing with the client's own words, and gives you an editable brief, a checklist and the questions to send back.

Team Phoenix (Woonna Venkat Ashrith), CodeOfDuty Hackathon, Round 2.

## Try it in one minute

1. Open the site and choose **Bakery website**, or paste your own message.
2. Press **Read this request** and fill in a few guesses.
3. Press **Show me the review**. Click any underlined phrase to see its label.
4. Edit the brief or the questions, then copy them.

No sign-in is needed.

## Completed in Round 2

- One pasted request, kept unchanged next to the review
- **Guess Check**: five prompts before the review (four for design jobs), each marked "The client said this", "The client said something else" or "This is your guess"
- Confirmed, Unclear and Missing labels, with the exact phrase highlighted in the message
- Vague, optional and undated wording is flagged ("modern", "ASAP", "maybe", "next month")
- Ten project decisions are checked, such as deadline, budget, content and definition of done
- Editable brief and checklist, filled from confirmed points only. The rest reads "To be confirmed"
- Up to seven ranked questions, with unsupported guesses first. Edit, add, delete and copy
- Sentences that could not be sorted are listed, so nothing is dropped silently
- Works without AI: if Gemini is off or does not answer, a rules engine takes over
- "Keep it on this device" mode that never sends the message anywhere
- Draft kept in the browser, with a "Clear all" button
- Phone layout, keyboard use and automated accessibility checks

## How it works

```
Browser                         Server                     Google
paste message  ─────────────►  /api/analyze  ──────────►  Gemini
enter guesses                  length limit,              suggests points,
     │                         hides the key              each with a phrase
     ▼                              │
evidence gate  ◄────────────────────┘  suggestions only, checked by Zod
rules engine
     ▼
labels, guess results, brief, questions
```

**The AI is never asked what is confirmed.** It only suggests points. `lib/gate.ts` decides, using these checks:

1. **Is the phrase real?** It must be in the message, ignoring only spacing and quote-mark or dash style. If not, the point is blocked.
2. **Any new numbers or dates?** If the wording adds one, the point becomes Unclear.
3. **Any vague, optional or negative wording?** The gate also reads the rest of the clause, so an AI cannot hide a "maybe" by cutting it off the quote.
4. **Is each topic covered?** Topics that no point mentions become Missing.

If the AI's wording drifts too far from the phrase, the client's own words are used instead.

| File | Job |
|---|---|
| `lib/gate.ts` | Evidence gate |
| `lib/rules.ts` | Finds plainly stated points without AI |
| `lib/analyze.ts` | Joins AI and rules, finds missing topics |
| `lib/guess.ts` | Guess Check |
| `lib/brief.ts` | Brief, checklist and ranked questions |
| `lib/ai.ts` | Gemini prompt, data format, second model if the first fails |
| `components/` | The three screens |

### Main technical decisions

- **The gate runs in the browser.** The same code works with AI, without AI and offline, and nothing needs a second server call when the user removes a point.
- **Rules run beside the AI.** If they disagree about the same words, doubt wins.
- **No database.** Client messages are not stored on the server or written to its logs.
- **Two Gemini models in order.** If the first is over its limit, the second is tried, then the rules engine.

## Changes from the Round 1 plan

| Change | Reason |
|---|---|
| Backup mode without AI moved from Round 3 to Round 2 | The core must work even when the AI limit is reached |
| Backup mode can mark points Confirmed. The plan said it would confirm nothing | Its points pass the same evidence gate, with exact quotes |
| New Round 3 improvement: conflict finder | It replaces the backup mode, which is already done |
| The gate runs in the browser, not on the server | One path for AI, offline and private mode |
| Unsorted sentences are shown now. The plan had this after the event | Testing showed the rules can miss sentences |

## Three improvements for Round 3

1. **Guess results after the client's reply.** Paste the reply. Open points close with a quote from it, and each guess is marked right or wrong.
2. **My guessing habits.** A private count, kept in the browser, of the topics you guess wrong most often. Those questions move up next time.
3. **Conflict finder.** If a message says "one-page site" and later lists five pages, both phrases are shown together and the point becomes Unclear.

## Tests

- `npm test`: unit tests for the gate, the Guess Check, the brief, simulated Gemini replies and six sample requests with hand-written expected labels
- `npm run test:e2e`: the full journey in a real browser at desktop and phone size, including accessibility checks. Run `npm run build` first. With Google Chrome installed, set `PW_CHANNEL=chrome`. Otherwise run `npx playwright install chromium`

The sample requests are few and were written for this project. They show that known cases work. They do not measure accuracy on real client messages.

## Known limits

- A phrase can be real while the wording stretches its meaning. Code cannot fully judge that, so the phrase is always shown and the user has the last word.
- The rules engine is built for English, with a few common Hinglish phrases. It misses unusual wording.
- The visitor limit is kept in memory, so it is only approximate.
- Contradictions inside one message are not detected yet.

## Run it yourself

Needs Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # add a Gemini key, or leave it empty
npm run dev
```

Get a free key at https://aistudio.google.com/apikey. On Vercel, add it as the environment variable `GEMINI_API_KEY`.

Google may use free-tier content to improve its products. Use the free tier for sample messages only, and a paid key for real client messages.

## Disclosures

- **AI assistance:** Claude, by Anthropic, was used heavily. It wrote most of the code, tests and documentation in this repository, working from the Round 1 plan. Woonna Venkat Ashrith is responsible for the project, its direction and its submission.
- **AI model in the product:** Google Gemini (`gemini-3.8-flash`, then `gemini-3.5-flash-lite`).
- **Libraries:** Next.js, React, Vercel AI SDK, Zod, Vitest, Playwright, axe-core, TypeScript.
- **Fonts:** Fira Sans and Bitter, through Fontsource.
- **Datasets and templates:** none. The word lists, rules and sample messages were written for this project.
- **Earlier code:** none. Development started after Round 2 opened on 29 December 2026.

## Team contribution

Woonna Venkat Ashrith is the only member and is responsible for all parts of the project.
