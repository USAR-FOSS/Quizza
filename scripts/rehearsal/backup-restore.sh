#!/usr/bin/env bash
# Real backup/restore rehearsal in a throwaway Postgres container. No production data.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="quizza-rehearsal-$$"
docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=rehearsal postgres:16-alpine >/dev/null
trap 'docker rm -f "$name" >/dev/null' EXIT
# -h 127.0.0.1: the init-time server listens on the socket only, so this waits for the real one.
until docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 0.5; done

run() { docker exec -i "$name" psql -v ON_ERROR_STOP=1 -qtAX -U postgres "$@"; }
run -c 'create database source' -c 'create database restored'
for f in drizzle/0*.sql; do run -d source < "$f" >/dev/null; done
run -d source >/dev/null <<'SQL'
insert into users (id, email, name) values ('00000000-0000-4000-8000-000000000001', 'host@example.test', 'Host');
insert into quizzes (id, owner_id, title) values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Rehearsal');
insert into uploads (quiz_id, owner_id, content_type, data) values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'image/png', decode('89504e470d0a1a0a00ff10', 'hex'));
insert into questions (id, quiz_id, type, position, prompt) values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'multiple_choice', 0, 'Q');
insert into sessions (id, quiz_id, code, mode, status, host_token) values ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002', '123456', 'live', 'ended', 't');
insert into participants (id, session_id, nickname, client_token, score) values ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000004', 'Asha', 'c', 100);
insert into answers (session_id, question_id, participant_id, points) values ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000005', 100);
SQL

check="select (select count(*) from quizzes), (select md5(string_agg(data::text, '' order by id)) from uploads), (select count(*) from information_schema.tables where table_schema = 'public'), (select string_agg(p.nickname || ':' || p.score || ':' || a.points, ',') from answers a join participants p on p.id = a.participant_id)"
start=$(date +%s%N)
docker exec "$name" pg_dump -U postgres -Fc source > "${TMPDIR:-/tmp}/$name.dump"
docker exec -i "$name" pg_restore --exit-on-error -U postgres -d restored < "${TMPDIR:-/tmp}/$name.dump"
rm "${TMPDIR:-/tmp}/$name.dump"
echo "backup and restore took $(( ($(date +%s%N) - start) / 1000000 )) ms for this small sample"
before=$(run -d source -c "$check")
after=$(run -d restored -c "$check")
[ "$before" = "$after" ] || { echo "MISMATCH: $before vs $after"; exit 1; }
echo "OK: restored database matches source ($after)"
