# Finance frontend

Finance is a lazy feature of the root Angular application in `apps/web`. It owns the browser vault, encrypted records, import recovery, and financial calculations under `src/app`, with routes mounted at `/finance/`. Shared account/session behavior belongs to the root web platform.

Run commands from the repository root:

```sh
make install
make build-frontends
make dev
npm run test:finance -- --watch=false --browsers=ChromeHeadlessCI
npx playwright test --project=finance
```

Use `npm start` alongside the API for frontend development. The root build writes `dist/web/browser`. The root workspace owns dependencies and build configuration. The local test command forwards to the Finance Karma suite.

See [Development](../../../docs/DEVELOPMENT.md), [Frontend conventions](../../../docs/FRONTEND.md), and [Security](../../../docs/SECURITY_MODEL.md).
