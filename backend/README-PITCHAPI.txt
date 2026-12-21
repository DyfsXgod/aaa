FOOTLY — PitchAPI integration patch

1. Extract this archive into:
   C:\Users\dyfs\Desktop\footly\backend

   Allow replacing src/config/env.ts.

2. In backend/.env add:
   PITCH_API_KEY=YOUR_PRIVATE_API_KEY
   PITCH_API_BASE_URL=https://api.pitchapi.dev/v1
   PITCH_API_TIMEOUT_MS=20000

   Do not send the API key in chat or commit it to Git.

3. Add this entry to the "scripts" section of backend/package.json:
   "sync:pitchapi": "tsx src/cli/syncPitchApi.ts",

   Keep all existing scripts. Add a comma to the preceding entry if required.

4. From the backend folder run:
   npm.cmd run typecheck
   npm.cmd run build

5. First run is read-only:
   npm.cmd run sync:pitchapi -- --season=2026/2027

   It reads league catalog and match data, checks existing FOOTLY leagues,
   and prints a report. It does NOT write to the database.

6. Only after reviewing the dry-run output and explicitly deciding to import:
   npm.cmd run sync:pitchapi -- --season=2026/2027 --apply

   You can limit the first import to one league:
   npm.cmd run sync:pitchapi -- --season=2026/2027 --leagues=premier-league --max-matches=10

Important:
- The sync currently imports leagues' match schedules/results and embedded team identities/logos.
- Player profiles, standings, match events, live minute, and detailed match statistics are not included yet.
- Existing internal league/team IDs are preserved when matched.
- API-Football files and scripts are not removed.
- Do not deploy or push these changes until local checks and a dry-run have passed.
