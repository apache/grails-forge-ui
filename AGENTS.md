# Grails Application Forge UI

## Project layout

- `app/launch/` contains the React application, built with Vite. Run its npm
  commands from this directory; the repository root has no `package.json`.
- `app/launch/src/components/` contains the UI, including the starter form,
  preview, and Upgrade dialog. Components use Material UI and local CSS.
- `app/launch/src/state/store.js` is the Zustand store and its React hooks.
  `state/factories/` provides the SDK and version-loader entry points.
- `app/launch/src/micronaut/` contains the Forge API client and command builders.
  The Micronaut names are inherited; keep existing names unless a rename is part
  of the task.
- `app/launch/src/helpers/` contains shared logic, including version ordering,
  support dates, and application diffs. Tests live in nearby `__tests__/` folders.
- `app/launch/public/grails-version-feed.json` maps publishing channels to Forge
  instances. Each instance's `/versions` endpoint supplies its actual version.
- `dev-proxy-server/` is a separate Node application for local API proxies.
- `build.gradle` wraps the frontend build and copies assets into `build/launch/`.
  The published application is served at `https://grails.apache.org/start/`.

## Development and validation

Use the Node version in `.nvmrc`. CI uses Node 24 and JDK 25; check
`.github/workflows/gradle.yml` when reproducing CI failures.

From `app/launch/`:

```sh
npm ci
npm test
npm run lint
npm run build
```

Run a focused test with, for example:

```sh
npm test -- src/components/Upgrade/__tests__/UpgradeDialog.test.jsx
```

From the repository root, `./gradlew build --console=plain` runs the frontend
build and assembles the publishing layout. It does not run the Vitest suite;
CI runs `npm test` separately afterward.

For local development, install the proxy's dependencies with `npm ci` in
`dev-proxy-server/`, then run `npm start` there. In a second terminal, run
`npm run start:local` from `app/launch/`. Vite serves the UI on port 3000 and
loads the proxied feed from port 8088. Use the `FORGE_END_OF_SUPPORT` overrides
documented in `README.md` to exercise unsupported-version behavior.

## Testing conventions

- Tests use Vitest, jsdom, and React Testing Library. Prefer accessible roles
  and names for UI queries; dialogs and menus render into portals, so use
  `screen` or `within` rather than assuming they are inside the render container.
- Importing `state/store.js` starts an asynchronous version load. The shared
  `src/setupTests.js` mocks `state/factories/versionLoader` before imports so a
  live response cannot overwrite seeded test state. Keep component tests
  independent of hosted Forge instances and their changing version data.
- Reset the singleton store with
  `useAppStore.setState(useAppStore.getInitialState())` before tests that use it,
  then seed the required versions, form options, and SDK factory. Clear browser
  storage where the test uses persisted state.
- Wrap direct store updates affecting mounted components in `act()`. Use
  `findBy*` or `waitFor` for asynchronous UI changes rather than fixed delays.
- SDK tests exercise the real client with mocked `fetch` responses. Restore
  global stubs and fake timers afterward, and clear session storage when testing
  responses cached by the SDK.
- Keep date-sensitive tests deterministic. End-of-support dates are UTC dates,
  and a version remains supported through its end-of-support day.

## Editing conventions

- Follow nearby code and `app/launch/.prettierrc`: two-space indentation, single
  quotes, no semicolons, and ES5 trailing commas. Use ES modules in the frontend;
  the proxy uses CommonJS.
- Format only the files you change. `npm run format` rewrites the whole frontend
  tree and can introduce unrelated changes.
- Keep dependency changes and `package-lock.json` synchronized. Both npm
  applications have their own dependency manifests and lockfiles.
- Treat `app/launch/build/`, root `build/`, `.gradle/`, and `node_modules/` as
  generated output. Change source files rather than generated assets.
- Preserve production's `/start/` base path when changing Vite or deployment
  configuration. The Publish workflow copies `build/launch` to the website repo.
