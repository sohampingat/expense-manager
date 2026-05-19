#!/bin/sh
set -e

for file in prisma/sql/*.sql; do
  echo "Applying $file"
  psql "$DATABASE_URL" -f "$file"
done
