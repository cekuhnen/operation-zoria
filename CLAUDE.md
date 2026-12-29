# Operation Zoria

## Running tests

- While working, run only the tests that belong to what you changed, by name: `npx vitest run tests/radar.test.ts tests/identity.test.ts`. Run `npx tsc --noEmit` as well.
- After a change that reaches many missions (flight, weapons, fighters, terrain, `sortie.ts`), also run everything except the flown missions: `npx vitest run --exclude 'tests/*Flown*'`.
- Run the full set, `npx vitest run`, once, when the work is finished and before you report it as done. If it fails, fix the cause, run the failing files until they pass, then run the full set once more.
- A change to text, documents or pictures alone needs only the tests that read them, if there are any.
- Several sessions often share this Mac. Do not start a second full run while one is still going.
- In the final report, say which tests ran.

## Writing tests

- `*Flown*` tests fly whole missions and are the slow ones. Put a new one in a file of its own, and split a file that takes more than about 30 seconds: files run side by side, tests inside one file do not.
- Never make a test faster by flying fewer seeds or loosening its limits. Look for wasted work first (`--cpu-prof`), and keep the results the same.
