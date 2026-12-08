# Contributing to SmartDoc web

SmartDoc is test-driven. Every change starts with a test that fails, and nothing merges or deploys until every
check passes. `main` is protected: pull requests only, with the required checks green and up to date with `main`.

## The loop

1. **Write the test first.** Describe what a person does and what they should see, and run it. It must fail, for
   the reason you expect.
2. **Make it pass** with the smallest change that does.
3. **Tidy up** with the tests still green.
4. **Open a pull request.** CI runs everything below; fix anything red before asking for review.

Fixing a bug? Write the test that reproduces it first. That test is the proof the bug is gone and stays gone.

## Which test to write

| You're changing… | Write | Where |
|---|---|---|
| A helper, formatter, hook or small component | A unit test | `tests/unit/` |
| A screen or a flow (anything a person clicks through) | A flow test: the whole app rendered at a URL, against a fake API | `tests/flows/` |
| Something that crosses the website and the API (sign-in, consultations, roles) | An end-to-end test: real browser, real API, real database | `e2e/` |

Most work needs a flow test. Add an end-to-end test when the change matters across the website/API boundary.

### Flow tests (`tests/flows/`)

```ts
useGeneratedApi();                                    // every other request gets realistic, spec-shaped data
const sent = respond('post', '/api/v1/support/tickets', { id: 't-1', reference: 'SD-1', emergency: false }, 201);
const { user, screen } = renderApp('/app/support/new', { user: me('PATIENT') });
await user.type(await screen.findByLabelText('Subject'), 'Charged twice');
await user.click(screen.getByRole('button', { name: /send request/i }));
await waitFor(() => expect(sent[0]!.body).toMatchObject({ subject: 'Charged twice' }));
```

- `renderApp(path, { user })` renders the real app, signed in through the real session restore.
- `respond(method, path, body, status)` answers a request and returns the calls made, so you can check what was sent.
- `useGeneratedApi()` answers everything else with data generated from the API's OpenAPI spec
  (`tests/fixtures/openapi.json`; `npm run api:types` refreshes it). A request to a route the API doesn't have
  still fails, so a wrong path is caught.
- Any request a test doesn't answer fails the test.
- Find things the way people and screen readers do: `getByRole`, `getByLabelText`, visible text. If a control
  can't be found by role and name, it isn't accessible yet: fix the control rather than the query.
- Made-up passwords come from `testPassword()`, never a literal (secret scanners flag literals).

### End-to-end tests (`e2e/`)

They sign in as the demo accounts the API's seed creates, with real browsers. Clean up after yourself: for
example, end any consultation the test opened (`endConsultation(page)`), because demo patients may only have a
few open. See `playwright.config.ts` for running them locally.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit and flow tests (Vitest) |
| `npm run test:watch` | The same, re-running as you edit |
| `npm run test:coverage` | With the coverage report (`coverage/index.html`) |
| `npm run test:e2e` | End-to-end tests (needs a seeded API; see `playwright.config.ts`) |
| `npm run lint` / `npm run build` | Lint; type-check and production build |

## What CI requires before merging

- **Lint, type-check and build**
- **Tests**: every unit and flow test passes, and coverage stays at or above the thresholds in
  `vitest.config.ts` (85% of lines). Raise the thresholds when coverage grows; never lower them to make a
  change pass.
- **End-to-end**: the website and the API's `main` work together in real browsers. The API repository runs the
  same tests against this repository's `main`.

Vercel deploys production only from `main`, and `main` only receives changes that passed all of the above.
