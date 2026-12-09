#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORKSPACE="C:/Users/llwxy/star-hunter-work"
APP="/work/$(basename "$ROOT")"
SIM="/work/app-sim-cybersprout520-byte"

MSYS_NO_PATHCONV=1 docker run --rm --name teable-rebuild --platform linux/amd64 \
  -v "$WORKSPACE:/work" --workdir "$APP" -e "TEABLE_FAST_REPACK=${TEABLE_FAST_REPACK:-0}" node:22-bookworm sh -c '
set -eu
rm -rf /tmp/teable-bundle /tmp/sim-pg /tmp/teable-bundle.tar.gz
mkdir -p /tmp/teable-bundle /tmp/sim-pg
cat assets/teable-bundle.tar.gz.part* | tar -xzf - -C /tmp/teable-bundle
cat /work/app-sim-cybersprout520-byte/assets/sim-bundle.tar.gz.part* | tar -xzf - -C /tmp/sim-pg ./postgres ./runtime/lib
rm -rf /tmp/teable-bundle/postgres /tmp/teable-bundle/runtime/lib
mv /tmp/sim-pg/postgres /tmp/teable-bundle/postgres
mv /tmp/sim-pg/runtime/lib /tmp/teable-bundle/runtime/lib
if [ "${TEABLE_FAST_REPACK:-0}" != "1" ]; then
  cp scripts/pnpm-lock.yaml /tmp/teable-bundle/teable-app/pnpm-lock.yaml
  node scripts/repair-teable-deps.mjs /tmp/teable-bundle/teable-app scripts/pnpm-workspace.yaml
  npm install -g pnpm@12.11.2 >/dev/null
  cd /tmp/teable-bundle/teable-app
  pnpm install --prod --frozen-lockfile=false --ignore-scripts
  cd community/packages/db-main-prisma
  node scripts/run-prisma-command.mjs generate --schema ./prisma/postgres/schema.prisma
  cd ../db-data-prisma
  node scripts/run-prisma-command.mjs generate --schema ./prisma/schema.prisma
  cd /tmp/teable-bundle/teable-app/packages/db-main-prisma
  node scripts/run-prisma-command.mjs generate --schema ./prisma/postgres/schema.prisma
fi
cd /work/app-teable-cybersprout520-byte
mkdir -p /tmp/teable-bundle/teable-app/community/plugins/node_modules/@swc
cp -R /tmp/teable-bundle/teable-app/node_modules/.pnpm/@swc+helpers@0.5.23/node_modules/@swc/helpers /tmp/teable-bundle/teable-app/community/plugins/node_modules/@swc/helpers
mkdir -p /tmp/teable-bundle/teable-app/community/plugins/node_modules/@next
rm -rf /tmp/teable-bundle/teable-app/community/plugins/node_modules/@next
mkdir -p /tmp/teable-bundle/teable-app/community/plugins/node_modules/@next
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/next@16.4.5*; do cp -R "$src/node_modules/@next/." /tmp/teable-bundle/teable-app/community/plugins/node_modules/@next/; done
rm -rf /tmp/teable-bundle/teable-app/community/plugins/node_modules/@next/env
cp -R /tmp/teable-bundle/teable-app/node_modules/.pnpm/@next+env@16.4.5/node_modules/@next/env /tmp/teable-bundle/teable-app/community/plugins/node_modules/@next/env
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/core-js@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/core-js; cp -R "$src/node_modules/core-js" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/core-js; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/@babel+runtime@*; do mkdir -p /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@babel; rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@babel/runtime; cp -R "$src/node_modules/@babel/runtime" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@babel/runtime; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/hoist-non-react-statics@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/hoist-non-react-statics; cp -R "$src/node_modules/hoist-non-react-statics" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/hoist-non-react-statics; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/react-is@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/react-is; cp -R "$src/node_modules/react-is" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/react-is; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/clsx@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/clsx; cp -R "$src/node_modules/clsx" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/clsx; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/use-sync-external-store@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/use-sync-external-store; cp -R "$src/node_modules/use-sync-external-store" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/use-sync-external-store; done
for pkg in aria-hidden react-remove-scroll react-remove-scroll-bar react-style-singleton tslib use-callback-ref use-sidecar detect-node-es get-nonce; do for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/$pkg@*; do rm -rf "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/$pkg"; cp -R "$src/node_modules/$pkg" "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/$pkg"; done; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/stacktrace-parser@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/stacktrace-parser; cp -R "$src/node_modules/stacktrace-parser" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/stacktrace-parser; done
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/i18next-fs-backend@*; do rm -rf /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/i18next-fs-backend; cp -R "$src/node_modules/i18next-fs-backend" /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/i18next-fs-backend; done
mkdir -p /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@sentry
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/@sentry+*; do name=$(basename "$src" | sed "s/^@sentry+//; s/@.*//"); if [ -d "$src/node_modules/@sentry/$name" ]; then rm -rf "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@sentry/$name"; cp -R "$src/node_modules/@sentry/$name" "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@sentry/$name"; fi; done
mkdir -p /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@opentelemetry
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/@opentelemetry+*; do name=$(basename "$src" | sed "s/^@opentelemetry+//; s/@.*//"); if [ -d "$src/node_modules/@opentelemetry/$name" ]; then rm -rf "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@opentelemetry/$name"; cp -R "$src/node_modules/@opentelemetry/$name" "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@opentelemetry/$name"; fi; done
mkdir -p /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@radix-ui
for src in /tmp/teable-bundle/teable-app/node_modules/.pnpm/@radix-ui+*; do name=$(basename "$src" | sed "s/^@radix-ui+//; s/@.*//"); if [ -d "$src/node_modules/@radix-ui/$name" ]; then rm -rf "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@radix-ui/$name"; cp -R "$src/node_modules/@radix-ui/$name" "/tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/@radix-ui/$name"; fi; done
node scripts/repair-next-externals.mjs /tmp/teable-bundle/teable-app
rm -rf /tmp/teable-overlay
mkdir -p /tmp/teable-overlay/teable-app/enterprise/app-ee/.next/node_modules/agent-base/dist/src
mkdir -p /tmp/teable-overlay/teable-app/enterprise/app-ee/.next/node_modules/https-proxy-agent/dist
cp /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/agent-base/dist/src/index.js /tmp/teable-overlay/teable-app/enterprise/app-ee/.next/node_modules/agent-base/dist/src/index.js
cp /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/node_modules/https-proxy-agent/dist/index.js /tmp/teable-overlay/teable-app/enterprise/app-ee/.next/node_modules/https-proxy-agent/dist/index.js
printf "\nexports.Agent = createAgent.Agent;\n" >> /tmp/teable-overlay/teable-app/enterprise/app-ee/.next/node_modules/agent-base/dist/src/index.js
printf "\nexport default HttpsProxyAgent;\n" >> /tmp/teable-overlay/teable-app/enterprise/app-ee/.next/node_modules/https-proxy-agent/dist/index.js
rm -f assets/teable-overlay.tar.gz
tar -czf assets/teable-overlay.tar.gz -C /tmp/teable-overlay .
printf "module.exports = { register: async () => {}, onRequestError: async () => {} };\n" > /tmp/teable-bundle/teable-app/enterprise/app-ee/.next/server/instrumentation.js
node scripts/patch-teable-bundle.mjs /tmp/teable-bundle/teable-app
node -e "const fs=require(\"fs\");const p=\"/tmp/teable-bundle/postgres/bin/postgres\";const a=\"/usr/share/postgresql/17\";const c=\"/tmp/acde-pg17-share-dir\";if(a.length!==c.length)throw new Error(\"path length\");let s=fs.readFileSync(p).toString(\"latin1\");s=s.split(a).join(c);fs.writeFileSync(p,Buffer.from(s,\"latin1\"));"
rm -f assets/teable-bundle.tar.gz assets/teable-bundle.tar.gz.part*
tar -czf /tmp/teable-bundle.tar.gz -C /tmp/teable-bundle .
split -b 52428800 -d -a 3 /tmp/teable-bundle.tar.gz assets/teable-bundle.tar.gz.part
' "$SIM"
