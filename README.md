# Teable for Dopame OS

## Upstream

- URL: https://github.com/teableio/teable
- Version: official `ghcr.io/teableio/teable:latest` production image (reported app version `1.10.0` at packaging time)
- Licence: AGPL-3.0 for the core applications; MIT for packages, preserved in `LICENSE` and `AGPL_LICENSE`

## Changes

The upstream source is not rewritten. The Dopame adapter packages the official production image and adds a thin local runtime:

- `server.js` starts the local runtime, exposes `/api/dopame/health`, and proxies application traffic.
- `src/runtime.js` extracts the bundled Teable application, Node.js, PostgreSQL and Redis into `ACDE_APP_DATA`.
- `src/services.js` starts PostgreSQL, Redis, Prisma migrations, the Teable plugin server and the Teable backend.
- `src/proxy.js` forwards requests, responses, cookies, redirects and streaming bodies on the Dopame app origin.
- `SOCKJS_DISABLE_WEBSOCKET=true` selects Teable's supported XHR-streaming realtime transport, which works through the Dopame HTTP proxy.
- The public app origin is `http://acde.local`; the backend uses its loopback app URL for server-side attachment and CSV-source reads.
- The bundle includes a small reproducibility overlay for CommonJS/ESM interop fixes in `agent-base` and `https-proxy-agent`.
- Production dependency links for Next.js external modules are repaired from the packaged pnpm store, and generated Next instrumentation is neutralized because the production image's Sentry/OpenTelemetry dependency set is internally inconsistent. Core application functionality does not require telemetry.

## Services

### Shipped

- Teable web/backend/plugin processes from the official production image.
- Node.js `24.22.2`, PostgreSQL `17.12` and Redis `7.2.4`.
- PostgreSQL and Redis listen on `127.0.0.1` at PID-derived ports.
- Local file storage is stored under `ACDE_APP_DATA/uploads`.

### Installed on site

None. The app does not require an external database, cache, object store or account.

All mutable data is under `ACDE_APP_DATA`: PostgreSQL data, Redis data, uploads and per-installation secrets.

## Checking the core features

1. **Register and log in**
   - Open Teable, register with email and password, then log in.
   - Expected: no email verification is required and the workspace opens.
2. **Create a space, base and table**
   - Create a space and base, add text, number, single-select and date fields, then enter records.
   - Expected: records save; filtering and sorting work in the grid view.
3. **Formula, linked table and rollup**
   - Add a formula field such as quantity × price, create a second table, link it with a relation field and add a rollup.
   - Expected: changing source records updates the formula and rollup.
4. **Two-window live editing**
   - Open the same table in two windows, edit a cell and add a record in one window.
   - Expected: the other window updates without a manual reload.
5. **CSV import and kanban view**
   - Import a CSV as a new table and create a kanban view grouped by a single-select field.
   - Expected: rows and columns match the CSV and cards are grouped by the selected value.

## Validation performed

- `acdev check --platform linux` and `acdev build`.
- Fresh Linux startup with PostgreSQL, Redis, Prisma migrations, plugin server and backend.
- Registration and login, space/base/table creation, text/number/single-select/date fields.
- Formula evaluation, linked records and rollup counts through the HTTP API.
- Grid sorting and filtering, kanban grouping, CSV import with three parsed rows.
- SockJS XHR-streaming realtime sessions and a two-page live update check.

## New features

- **Dopame window integration:** the File menu can open another Teable window or close the current window. Windows share the same PostgreSQL data and SockJS realtime stream.
- **Manager actions:** thirteen `acde:actions` cover account access, base/table discovery, table creation, record CRUD, formulas, relations, rollups, CSV import, kanban views and opening a table in a new window.
- **Automated bridge check:** `bun run test:bridge` exercises table creation, record lookup, CSV parsing/import and kanban creation without starting the full runtime.

## Manager AI

- **Operable:** the upstream UI uses named form fields, buttons, links, tables and dialogs. The gateway health state is exposed as text.
- **Callable:** the app declares `list_tables`, `create_table`, `add_records`, `update_records`, `find_records`, `add_formula`, `link_tables`, `add_rollup`, `import_csv`, `add_kanban`, `open_window`, `sign_up` and `sign_in`.
- **Window automation:** `open_window` opens the requested table/view in a second window; both windows stay synchronized through Teable's realtime transport.

## AI tools

- StepCode was used for code review, packaging, runtime validation and documentation.

## Build

```bash
bun install
acdev check --platform linux
acdev build
```

For a one-command local install after cloning, run `sh install.sh`.

The package targets Linux x86_64. Email delivery is not configured; registration uses email and password without email verification.
