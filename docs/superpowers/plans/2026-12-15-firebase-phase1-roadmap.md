# Firebase Phase 1 — roadmap (AI + moving the game)

> This is the map, not a task list. Each step gets its own detailed plan file when we reach it,
> is built on its own branch, tested, and merged to `main` ONLY when the user says so.
> Step 0 plan: `2026-12-15-backup-export-import.md`.

**Goal:** the game runs on Google Firebase, family members can use two AI helpers (fill in a word, write a short story), and nobody loses saved words.

## Decisions (made by the user)

- Server: **Google Firebase** (chosen over Supabase). Region: **Tel Aviv `me-west1`** for server code (2nd gen functions) and, in Phase 2, Firestore (the Firestore location cannot be changed later: confirm on the official Firestore locations page before creating it).
- **No login to play.** Only the AI buttons need sign-in. Sign-in = email + password inside the app (no redirects, no "Sign in with Google", no email links), because it must work in an iPhone home-screen app.
- **iPhone is a red light:** if the game or sign-in does not work as an iPhone home-screen app, we stop and rethink.
- Users: the user and their family. Everyone gets a personal daily limit for AI calls.
- AI models: Haiku 5.5 for "fill in a word", Sonnet 5.5 for stories. The Anthropic key lives only in Google Secret Manager, never in a file or in chat.
- Stories use up to 6 words. Entry points: (1) a "Story" button on a group (optional topic), (2) a "Story from these words" button on the flashcards summary (words marked "לא ידעתי" first, then "כמעט ידעתי"). Pressing it again makes another story from the next words.
- Phase 2 (later, separate design): saved words and progress stored in Firebase per person.
- GitHub Pages stays online until everyone has moved. The repo becomes private only after that.

## Steps

| # | Step | Done when | Stop point |
|---|------|-----------|------------|
| 0 | **Backup export/import** on the current GitHub site (this branch). Everything under `wq*` keys goes into one file; import replaces what is on the device. A device with nothing imported keeps today's default (10 starter words). | Tests pass; user tries export + import on their phone. | Merge only on "merge it". Must be live before Step 1 so the user can export. |
| 1 | **Game on Firebase Hosting** (same code, new address). | User imports their file, adds the app to the iPhone Home Screen, closes and reopens it, and words are still there. | **Red light:** if this fails on iPhone, stop. |
| 2 | **In-app sign-in** (Firebase Auth, email + password; family emails added by the user; each person sets their own password by email). | Works as a Home Screen app on iPhone, stays signed in. | Red light again. |
| 3 | **AI server** (Cloud Functions in `me-west1`): checks sign-in and daily limit, adds the rulebook (from `ai-test/rules.js`), calls Claude, validates the answer, returns it. Built and tested with fake answers first. | Fake-answer tests pass; one real call costs about a cent. | User creates the new Anthropic key via a command, never in chat. |
| 4 | **"Fill in a word" button** in the add-word form (Hebrew translation, Hebrew explanation, 3 simple sentences, "Did you mean…?"). | User approves the results on real words. | |
| 5 | **Story buttons** (group + flashcards summary). | User approves a few stories. | |
| 6 | **Move everyone**: everyone exports/imports, GitHub Pages becomes a "we moved" page, repo becomes private. | Family is on the new address. | |

## What the user must do (outside the code)

1. Create the Firebase project with their Google account (free, no card; Analytics off; the project ID becomes the address `<id>.web.app` and cannot be changed). Needed for Step 1. The pay-as-you-go (Blaze) plan, the card and a $1–$5 budget alert are needed only at Step 3, because Hosting and sign-in run on the free plan but server code (Cloud Functions) does not. I guide step by step.
2. Run `firebase login` once in their own Terminal (Step 1).
3. Give family names and emails (Step 2).
4. Create a new Anthropic key and store it with a command (Step 3). Delete the key that was pasted in chat earlier, in the Anthropic Console.
