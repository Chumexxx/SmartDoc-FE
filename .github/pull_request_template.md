## What and why

<!-- What changes for the person using SmartDoc, and why. -->

## Tests

- [ ] A test was written first and failed before the change (for a bug: a test that reproduces it)
- [ ] Flow tests for screens that changed (`tests/flows/`), unit tests for helpers (`tests/unit/`)
- [ ] An end-to-end test (`e2e/`) if the change crosses the website and API
- [ ] Controls are found by role and name in tests (so they work with screen readers)
- [ ] `npm test`, `npm run lint` and `npm run build` pass locally; coverage did not drop

## Safety

- [ ] No secrets, real passwords or patient data in code, tests, logs or screenshots
- [ ] No language picker in the UI (only the AI conversation is multilingual)
