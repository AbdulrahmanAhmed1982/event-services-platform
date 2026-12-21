#!/usr/bin/env bash
# Build on Vercel: apply migrations and idempotent seeds against the database, then build.
# Migrations use the direct (unpooled) connection when the Neon integration provides one.
set -euo pipefail
MIGRATE_URL="${DATABASE_URL_UNPOOLED:-${POSTGRES_URL_NON_POOLING:-$DATABASE_URL}}"
DATABASE_URL="$MIGRATE_URL" npx prisma migrate deploy
DATABASE_URL="$MIGRATE_URL" npx tsx prisma/seed.ts
DATABASE_URL="$MIGRATE_URL" npx tsx prisma/seed-launch.ts
npx next build
