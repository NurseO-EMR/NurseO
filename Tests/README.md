# Testing NurseO with an agent

An AI agent opens NurseO in a real browser, uses it like an instructor or a student would, and tells you what is broken or confusing.

## Run it

Start a thread in T3 Code on the branch you want to test and send:

> Follow Tests/AGENT_PROMPT.md

You can add a focus, which makes it faster:

> Follow Tests/AGENT_PROMPT.md. I just fixed saving a patient's age, focus on the patient editor.

It tests the code in that thread's folder, including changes you haven't committed. The report is its answer, and it is also saved in `Tests/reports/` (not committed).

A run on two areas took about 20 minutes. Run it with a focus after each fix, and without one before a release. Two runs at the same time on one computer don't work.

There is no bug list to maintain: every report lists everything that is broken at that moment. When you add a feature, add a line to `TEST_PLAN.md` so it gets tested.

## Is it safe?

Yes. It runs a copy of the app (in `~/.cache/nurseo-e2e`) with its own temporary database and fake data. It ignores your `.env`, never touches your real database, and removes the data when it stops. Sign in is turned off in the copy, so Google sign in and permissions are not tested.

## Needs

Docker, Node and `curl`. The first run downloads a browser image (about 3.7 GB on disk).

## Try the copy yourself

```
cd Tests
./app.sh up      # then open http://localhost:3998/nurseo/nurseo_admin
./app.sh sync    # after changing code
./app.sh down
```

## Files

| File | What it is |
|---|---|
| `AGENT_PROMPT.md` | The instructions the agent follows |
| `TEST_PLAN.md` | What to test and what should happen |
| `app.sh` | Starts and stops the test copy |
| `browser.sh` | Lets the agent see and click the app |
| `seed.sql` | The fake patients, courses and students |
| `support/` | Code used by the two scripts |
