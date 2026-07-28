#!/usr/bin/env bash
#
# Chạy một file test SQL trên local HOẶC remote.
#
#   bash scripts/run-sql-tests.sh <local|remote> <duong-dan.sql>
#
# Xem các script test:* trong package.json để biết các suite hiện có.
#
# Vì sao dùng psql trên host thay vì `docker exec`: một đường code cho cả hai môi
# trường. Thêm nữa Direct connection của Supabase là IPv6-only, mà container
# docker không có route IPv6 — chỉ host mới tới được.
#
# Toàn bộ test nằm trong một transaction và rollback ở cuối, nên chạy trên remote
# cũng không để lại dấu vết.

set -euo pipefail

TARGET="${1:-local}"
SQL_FILE="${2:-}"

if [ -z "$SQL_FILE" ] || [ ! -f "$SQL_FILE" ]; then
  echo "✗ Thiếu hoặc không thấy file test: ${SQL_FILE:-<trống>}" >&2
  echo "  Dùng: bash scripts/run-sql-tests.sh <local|remote> <duong-dan.sql>" >&2
  exit 1
fi

# libpq của brew là keg-only nên không nằm sẵn trong PATH.
if command -v brew >/dev/null 2>&1; then
  LIBPQ_BIN="$(brew --prefix libpq 2>/dev/null)/bin"
  [ -d "$LIBPQ_BIN" ] && PATH="$LIBPQ_BIN:$PATH"
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "✗ Không có psql. Cài: brew install libpq" >&2
  exit 1
fi

case "$TARGET" in
  local)
    DB_URL="$(npx supabase status -o env 2>/dev/null | grep '^DB_URL=' | cut -d'"' -f2)"
    if [ -z "${DB_URL:-}" ]; then
      echo "✗ Không đọc được DB_URL của local stack. Chạy \`npm run db:start\` trước." >&2
      exit 1
    fi
    LABEL="LOCAL"
    ;;
  remote)
    if [ ! -f .env.db-remote ]; then
      echo "✗ Không thấy .env.db-remote. Xem .env.db-remote để biết cách điền." >&2
      exit 1
    fi
    DB_URL="$(grep '^SUPABASE_DB_URL=' .env.db-remote | cut -d= -f2-)"
    if [ -z "${DB_URL:-}" ]; then
      echo "✗ .env.db-remote chưa điền SUPABASE_DB_URL." >&2
      exit 1
    fi
    LABEL="REMOTE"
    ;;
  *)
    echo "✗ Target không hợp lệ: $TARGET (chỉ nhận local|remote)" >&2
    exit 1
    ;;
esac

echo ""
echo "$(basename "$SQL_FILE" .sql) · $LABEL"
echo ""

# ON_ERROR_STOP để exit code phản ánh kết quả — suite này phải chặn được CI,
# không chỉ để đọc cho vui.
PGCONNECT_TIMEOUT=30 psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$SQL_FILE" 2>&1 \
  | sed -E 's/^psql:[^:]+:[0-9]+: (NOTICE|ERROR):  ?//'
