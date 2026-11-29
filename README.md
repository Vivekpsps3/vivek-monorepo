# Personal site

The public portfolio and private workspace share one Angular build, FastAPI
service, and SQLite database. Finance and Health plaintext stay in the browser
vault. Travel, Media, and Town use the shared account session and owner-scoped records.

| Entry | What it opens |
| --- | --- |
| `/` | Public portfolio |
| `/auth/login` | Shared sign-in |
| `/hub` | Workspace and upcoming activity |
| `/finance/`, `/travel/`, `/media/` | Finance, trips and PTO, and the Media journal |
| `/town`, `/pixels` | Town, private Health, and dated activity views |
| `/settings` | Account, application preferences, and calendar subscriptions |

```sh
make install
make build-frontends
make dev
```

Open http://127.0.0.1:8000. Development state lives under `.local/`. Run
`make test` for the main regression suites and follow the
[quality gates](docs/QUALITY.md) for affected code and browser journeys.

The root Dockerfile packages the site, and the root Compose file runs it behind
nginx-edge. Use [Operations](docs/OPERATIONS.md) for release and recovery,
[Migrations](docs/MIGRATIONS.md) for schema changes, and
[Development](docs/DEVELOPMENT.md) for local setup.

See the [feature reference](FEATURES.md), [documentation index](docs/README.md),
and [roadmap](planning/README.md).
