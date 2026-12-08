#!/usr/bin/env bash
set -euo pipefail
# Never use this fixture on a real database. The CI service is disposable.
[[ "${PGDATABASE:-}" == h06_test && "${PGHOST:-}" == localhost ]] || { echo 'Isolated CI database required'; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
psql -X -v ON_ERROR_STOP=1 -f tests/sql/h06-concurrency-fixture.sql
exam=20000000-0000-0000-0000-000000000001
attempt=50000000-0000-0000-0000-000000000001
question=40000000-0000-0000-0000-000000000001
actor=00000000-0000-0000-0000-000000000001
# Hold the exam row with a correction; publication must wait for commit.
# The psql shell marker is written only after the function obtains its locks.
PGAPPNAME=h06-correction psql -X -qAt -v ON_ERROR_STOP=1 >"$tmp/correction" 2>&1 <<SQL &
begin;
set local statement_timeout='15s';
set local role authenticated;
select set_config('request.jwt.claim.sub','$actor',true);
select set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
select public.correct_advanced_grade('$attempt','$question',1,8,'corrected','Reviewed answer',true);
\! touch "$tmp/locked"
select pg_sleep(3);
commit;
SQL
first=$!
for i in $(seq 1 100); do
  [[ -f "$tmp/locked" ]] && break
  sleep 0.05
done
if [[ ! -f "$tmp/locked" ]]; then wait "$first" || true; cat "$tmp/correction"; exit 1; fi
PGAPPNAME=h06-publication psql -X -qAt -v ON_ERROR_STOP=1 >"$tmp/release" 2>&1 <<SQL &
begin;
set local statement_timeout='15s';
set local role authenticated;
select set_config('request.jwt.claim.sub','$actor',true);
select set_config('request.jwt.claims','{"session_id":"90000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
select public.release_advanced_exam_results('$exam',true);
commit;
SQL
second=$!
blocked=false
for i in $(seq 1 40); do
 if [[ "$(psql -X -qAt -c "select exists(select 1 from pg_stat_activity where application_name='h06-publication' and wait_event_type='Lock')")" == t ]]; then blocked=true; break; fi
 sleep 0.05
done
wait "$first" || { cat "$tmp/correction"; exit 1; }
wait "$second" || { cat "$tmp/release"; exit 1; }
[[ "$blocked" == true ]] || { echo 'Publication lock contention not observed'; exit 1; }
grep -qx corrected "$tmp/correction"
grep -qx released "$tmp/release"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
 if not exists(select 1 from private.advanced_exam_attempts where id='50000000-0000-0000-0000-000000000001' and score=8 and grading_revision=2) then raise exception 'Lost correction';end if;
 if not exists(select 1 from private.advanced_rank_snapshots where exam_id='20000000-0000-0000-0000-000000000001' and student_id='00000000-0000-0000-0000-000000000002' and score=8) then raise exception 'Snapshot missed committed correction';end if;
 if (select count(*) from private.advanced_exam_result_audit)<>1 then raise exception 'Duplicate release audit';end if;
 if (select count(*) from private.advanced_exam_grade_audit where action='correction')<>1 then raise exception 'Correction audit mismatch';end if;
end $$;
SQL
