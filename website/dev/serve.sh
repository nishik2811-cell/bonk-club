#!/bin/bash
# Runs the built site on port 3100 with made-up people and a throwaway database, well away from your own data in .data/.
# Build first: npm run build
cd "$(dirname "$0")/.."
export LOCAL_DB_DIR="$(mktemp -d)/db" ALLOW_LOCAL_DB=1 AUTH_SECRET=browser-test-secret-browser-test-secret INVITE_CODE=browser-test-invite SITE_URL=http://localhost:3100
export GOOGLE_CLIENT_ID=test-client GOOGLE_CLIENT_SECRET=test TEST_GOOGLE_AUTH_URL=http://localhost:4999/auth TEST_GOOGLE_TOKEN_URL=http://localhost:4999/token TEST_GOOGLE_REVOKE_URL=http://localhost:4999/revoke TEST_CLASSROOM_URL=http://localhost:4999 SMTP_HOST= DATABASE_URL= NVIDIA_API_KEY=test TAVILY_API_KEY=test NVIDIA_BASE_URL=http://localhost:4999/v1 TAVILY_BASE_URL=http://localhost:4999
trap 'trap - EXIT; kill $(jobs -p) 2>/dev/null; rm -rf "$(dirname "$LOCAL_DB_DIR")"; exit' EXIT INT TERM
node dev/seed.ts "$LOCAL_DB_DIR" || exit 1
node dev/google.mjs &
npx next start -H localhost -p 3100 &
wait
