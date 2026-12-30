# The daily report email: how to set it up

Every day at **08:00 Israel time** one email arrives in your Gmail. It is about **yesterday**: a status (ALL GOOD / CHECK / ACTION NEEDED),
the number of errors, the AI cost, what went wrong and for whom, and two charts of the last 14 days.
The job is the function `dailyReport` (Tel Aviv, `functions/index.js`). The logic is in `functions/src/dailyjob.js`.

You do three things yourself. I never see the password.

## 1. Make a Gmail app password

An app password lets this one program send mail from your Gmail. You can delete it any time.

1. Open your Google account: **Security**. Turn on **2-Step Verification** if it is off (Google only gives app passwords with it on).
2. Open **https://myaccount.google.com/apppasswords**.
3. Name it `Slay the Word report`, press **Create**.
4. Google shows 16 letters in four groups. **Copy them now.** Google shows them only once.

If the page does not exist for you: 2-Step Verification is off, or your account is a work or school account that does not allow app passwords.

## 2. Put the password in Google's safe (Secret Manager)

In **your own Terminal** (not in the chat):

```
cd ~/codeProjects/word-quest
npx --yes firebase-tools@15.36.0 functions:secrets:set GMAIL_APP_PASSWORD --project slay-the-word
```

It asks for the value. Paste the 16 letters (you will not see them), press Enter. Spaces do not matter.

## 3. Type your settings in the database (Firebase console)

Firebase console → **Firestore Database**. The collection **config** does not exist yet (the server creates its own collections by itself, but this one you create by hand):
press **Start collection**, Collection ID **`config`**, **Next**. If `config` is already there, open it and press **Add document**.
Then Document ID **`report`**, with these fields:

| Field | Type | Value |
|---|---|---|
| `to` | string | your Gmail address (the one that should get the report) |
| `dryRun` | boolean | `true` for the first test (see below) |
| `from` | string | only if the app password belongs to a DIFFERENT Gmail than `to`: that Gmail address. Otherwise leave it out. |
| `alertUsd` | number | optional. The daily cost warning level. Default `0.5`. |

**The safe rule:** the report is only really sent when `dryRun` is the boolean **false**. If the field is missing, or anything else, the job builds the whole email, checks it, and sends **nothing**.

## First test, then the real thing

1. Tell me when steps 1 to 3 are done (with `dryRun` = `true`). I deploy the function (this needs your yes).
2. Run it once by hand: Google Cloud console → **Cloud Scheduler** → the job whose name starts with `firebase-schedule-dailyReport` → **Force run**.
3. Look at the result: Firestore → collection **reportRuns** → a document named like the report day. `status` should be `dry-run`. (The logs say the same: `daily report {"day":...,"status":"dry-run"...}`.)
4. Change `dryRun` to **false** in `config/report`. Force run again. The email arrives (the first one may be in **Spam**: mark it "not spam"). The `reportRuns` document now says `sent`.
5. From now on it runs by itself every day at 08:00.

## Good to know

- **One email per day.** Once a day is `sent`, a second run for the same day does nothing. To send it again on purpose, delete that day's document in `reportRuns`.
- **If the job fails**, the scheduler tries again, at most twice. If all three fail, no email comes: that is how you notice. The reason is in the logs (`firebase functions:log --only dailyReport`).
- **A quiet day still sends an email** (ALL GOOD, 0 errors). A missing email always means "the report is broken".
- **Names.** People are shown by the part of their email before the `@`. If the job is not allowed to read the names, the rows say **Unknown user** and the log says "could not look up the names".
- **History.** The charts start when the problem records started (30 Dec 2026), so the first emails show fewer than 14 days of data. Problem records older than 45 days are removed after each real send.
- **To stop the report:** set `dryRun` to `true`, or delete the Cloud Scheduler job, or delete the function.
- **To change the time or the address:** the address is `to` in `config/report` (no deploy needed). The time is in `functions/index.js` (`schedule`) and needs a deploy.
