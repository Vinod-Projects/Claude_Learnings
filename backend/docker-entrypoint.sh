#!/bin/sh
# FeedbackHub backend entrypoint.
# 1. Apply database migrations.
# 2. Exec the container command (default: uvicorn, see Dockerfile CMD).
#    docker-compose.dev.yml overrides the command to add --reload.
set -e

echo "Running database migrations (alembic upgrade head)..."
alembic upgrade head

echo "Starting: $*"
exec "$@"
