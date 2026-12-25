// Runs the real supabase/schema.sql in an in-memory Postgres.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { before, beforeEach, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { getLimits } from "../lib/limits.ts";

const pg = new PGlite();
const schema = await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8");

type Started = { error?: string; interviewId: string; answered: number[] };
const one = async <T>(sql: string, args: unknown[] = []) =>
  Object.values((await pg.query<Record<string, T>>(sql, args)).rows[0])[0];
// Roomy by default, so each test tightens only what it is about.
const roomy = () => {
  const l = getLimits();
  l.day = { transcribeRequests: 1e6, audioSeconds: 1e6, scoreRequests: 1e6, scoreTokens: 1e9 };
  l.hourAudioSeconds = 1e6;
  return l;
};
const start = (device: string = randomUUID(), { limits = roomy(), code = null as string | null, ip = randomUUID() as string } = {}) =>
  one<Started>("select start_interview($1, $2, 'Ali', $3, $4)", [device, ip, code, JSON.stringify(limits)]);
const claim = (id: string, device: string, q: number) =>
  one<string>("select claim_answer($1, $2, $3)", [id, device, q]);
async function answer(id: string, device: string, q: number) {
  assert.equal(await claim(id, device, q), "ok");
  await pg.query("select save_answer($1, $2, $3, 20, 0.001)", [id, q, `answer ${q}`]);
}
async function complete(device: string, code: string | null = null) {
  const { interviewId } = await start(device, { code });
  for (let q = 1; q <= 5; q++) await answer(interviewId, device, q);
  await pg.query("select finish_interview($1, 7, '{\"total\":7}')", [interviewId]);
  return interviewId;
}
const issue = () => one<string>("select issue_code('Sana', '0300')");

before(async () => {
  await pg.exec("create role anon; create role authenticated; create role service_role;");
  await pg.exec(schema);
  await pg.exec(schema); // safe to run twice
});
beforeEach(() =>
  pg.exec("truncate interviews, access_codes, answers, events, ai_usage restart identity cascade"));

test("the browser roles can't call functions or read tables", async () => {
  const open = await pg.query(`select p.proname from pg_proc p, (values ('anon'), ('authenticated')) r(role)
    where p.pronamespace = 'public'::regnamespace and has_function_privilege(r.role, p.oid, 'execute')`);
  assert.deepEqual(open.rows, []);
  assert.equal(await one("select has_function_privilege('service_role', 'issue_code(text,text)', 'execute')"), false);
  assert.equal(await one("select has_function_privilege('service_role', 'start_interview(uuid,text,text,text,jsonb)', 'execute')"), true);
  assert.equal(await one("select bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'"), true);
});

test("one free interview per device, used up only when finished", async () => {
  const device = randomUUID();
  const first = await start(device);
  await answer(first.interviewId, device, 1);
  const again = await start(device);
  assert.equal(again.interviewId, first.interviewId);
  assert.deepEqual(again.answered, [1]);
  for (let q = 2; q <= 5; q++) await answer(first.interviewId, device, q);
  await pg.query("select finish_interview($1, 7, '{}')", [first.interviewId]);
  assert.equal((await start(device)).error, "free_used");
  assert.ok((await start()).interviewId);
});

test("IP limit counts new interviews, not resumed ones", async () => {
  const limits = { ...roomy(), ipPerDay: 2 };
  const device = randomUUID();
  await start(device, { limits, ip: "a" });
  await start(randomUUID(), { limits, ip: "a" });
  assert.equal((await start(randomUUID(), { limits, ip: "a" })).error, "ip_limit");
  assert.ok((await start(device, { limits, ip: "a" })).interviewId);
  assert.ok((await start(randomUUID(), { limits, ip: "b" })).interviewId);
});

test("free users stop at 60% of the quota and paid users get the rest", async () => {
  const limits = getLimits(); // real defaults: 100 requests = 20 interviews
  limits.hourAudioSeconds = 1e6;
  for (let i = 0; i < 12; i++) assert.ok((await start(undefined, { limits })).interviewId, `free ${i}`);
  assert.equal((await start(undefined, { limits })).error, "quota_today");
  for (let i = 0; i < 8; i++) {
    assert.ok((await start(undefined, { limits, code: await issue() })).interviewId, `paid ${i}`);
  }
  assert.equal((await start(undefined, { limits, code: await issue() })).error, "quota_today");
});

test("the hourly audio quota says busy, not tomorrow", async () => {
  const limits = getLimits(); // 1800s an hour, 60% free = 4 interviews
  for (let i = 0; i < 4; i++) assert.ok((await start(undefined, { limits })).interviewId);
  assert.equal((await start(undefined, { limits })).error, "busy");
  assert.ok((await start(undefined, { limits, code: await issue() })).interviewId);
});

test("free and paid spending caps are separate", async () => {
  const limits = roomy();
  limits.capUsd = { free: limits.need.costUsd * 1.5, paid: limits.need.costUsd * 1.5 };
  assert.ok((await start(undefined, { limits })).interviewId);
  assert.equal((await start(undefined, { limits })).error, "quota_today");
  assert.ok((await start(undefined, { limits, code: await issue() })).interviewId);
  assert.equal((await start(undefined, { limits, code: await issue() })).error, "quota_today");
});

test("an abandoned interview gives its quota back, then can be resumed", async () => {
  const limits = roomy();
  limits.day.transcribeRequests = 9; // free share is 5.4: one interview
  const device = randomUUID();
  const { interviewId } = await start(device, { limits });
  assert.equal((await start(undefined, { limits })).error, "quota_today");
  await pg.query("update interviews set held_until = now() - interval '1 minute'");
  assert.equal(await claim(interviewId, device, 1), "expired");
  assert.equal((await start(device, { limits })).interviewId, interviewId);
  assert.equal(await claim(interviewId, device, 1), "ok");
});

test("access code: one device, one interview a day, 30 days", async () => {
  const code = await issue();
  const device = randomUUID();
  await complete(device, code.toLowerCase());
  assert.equal((await start(device, { code })).error, "code_used_today");
  assert.equal((await start(randomUUID(), { code })).error, "code_other_device");
  await pg.query("update interviews set finished_at = finished_at - interval '1 day'");
  assert.ok((await start(device, { code })).interviewId);
  await pg.query("update access_codes set expires_at = now()");
  assert.equal((await start(device, { code })).error, "code_expired");
  assert.equal((await start(device, { code: "nope" })).error, "code_invalid");
});

test("reset_code moves a code to a new phone", async () => {
  const code = await issue();
  const [oldPhone, newPhone] = [randomUUID(), randomUUID()];
  await start(oldPhone, { code });
  assert.equal((await start(newPhone, { code })).error, "code_other_device");
  assert.match(await one<string>("select reset_code($1)", [code]), /^Done/);
  assert.ok((await start(newPhone, { code })).interviewId);
  assert.equal((await start(oldPhone, { code })).error, "code_other_device");
  assert.equal(await one("select reset_code('nope')"), "Code not found");
});

test("answers: wrong device, double upload and retry after failure", async () => {
  const device = randomUUID();
  const { interviewId } = await start(device);
  assert.equal(await claim(interviewId, randomUUID(), 1), "not_found");
  assert.equal(await claim(interviewId, device, 1), "ok");
  assert.equal(await claim(interviewId, device, 1), "busy");
  await pg.query("select release_answer($1, 1)", [interviewId]);
  await answer(interviewId, device, 1);
  assert.equal(await claim(interviewId, device, 1), "done");
});

test("an unclear upload costs quota, stores no text, and is limited to 4 tries", async () => {
  const device = randomUUID();
  const { interviewId } = await start(device);
  for (let i = 0; i < 4; i++) {
    assert.equal(await claim(interviewId, device, 1), "ok");
    await pg.query("select mark_unclear($1, 1, 12, 0.001)", [interviewId]);
  }
  assert.equal(await claim(interviewId, device, 1), "unclear_limit");
  assert.equal(Number(await one("select count(*) from ai_usage")), 4);
  assert.equal(await one("select transcript from answers"), null);
  assert.deepEqual((await start(device)).answered, []);
});

const skip = (id: string, device: string, q: number) =>
  one<string>("select skip_answer($1, $2, $3)", [id, device, q]);

test("four clear answers and one skip can still be scored", async () => {
  const device = randomUUID();
  const { interviewId } = await start(device);
  assert.equal(await skip(interviewId, randomUUID(), 1), "not_found");
  for (let q = 1; q <= 4; q++) await answer(interviewId, device, q);
  assert.equal(await skip(interviewId, device, 4), "ok", "never erases a clear answer");
  assert.equal(await skip(interviewId, device, 5), "ok");
  assert.equal(await skip(interviewId, device, 5), "ok", "repeating a skip is harmless");
  const scoring = await one<{ state: string; answers: string[] }>("select claim_scoring($1, $2)", [interviewId, device]);
  assert.equal(scoring.state, "ok");
  assert.deepEqual(scoring.answers, ["answer 1", "answer 2", "answer 3", "answer 4", ""]);
});

test("under four clear answers: no score, and the free interview is kept", async () => {
  const device = randomUUID();
  const { interviewId } = await start(device);
  for (let q = 1; q <= 3; q++) await answer(interviewId, device, q);
  assert.equal(await skip(interviewId, device, 4), "ok");
  assert.equal(await skip(interviewId, device, 5), "ended");
  assert.equal((await one<{ state: string }>("select claim_scoring($1, $2)", [interviewId, device])).state, "unclear");
  await pg.query("select finish_interview($1, 7, '{}')", [interviewId]);
  assert.equal(await one("select status from interviews"), "unclear", "can't be finished later");
  assert.deepEqual((await pg.query("select type from events")).rows, [{ type: "started" }]);
  const again = await start(device);
  assert.ok(again.interviewId && again.interviewId !== interviewId);
  assert.deepEqual(again.answered, []);
});

test("an unclear interview doesn't use up a paid day either", async () => {
  const [device, code] = [randomUUID(), await issue()];
  const { interviewId } = await start(device, { code });
  await skip(interviewId, device, 1);
  assert.equal(await skip(interviewId, device, 2), "ended");
  assert.ok((await start(device, { code })).interviewId);
});

test("the new schema upgrades a database made with the first version", async () => {
  const old = new PGlite();
  await old.exec("create role anon; create role authenticated; create role service_role;");
  const { execFileSync } = await import("node:child_process");
  const first = execFileSync("git", ["show", "c9a8f71:supabase/schema.sql"], { encoding: "utf8" });
  await old.exec(first);
  await old.exec("insert into interviews (device_id, name, held_until) values (gen_random_uuid(), 'Old', now())");
  await old.exec(schema);
  await old.exec("update interviews set status = 'unclear'");
  assert.equal((await old.query("select unclear_attempts from answers")).rows.length, 0);
  await old.close();
});

test("scoring: needs all answers, runs once, then returns the saved result", async () => {
  const device = randomUUID();
  const { interviewId } = await start(device);
  const scoring = () =>
    one<{ state: string; answers?: string[]; result?: unknown }>("select claim_scoring($1, $2)", [interviewId, device]);
  for (let q = 1; q <= 4; q++) await answer(interviewId, device, q);
  assert.equal((await scoring()).state, "incomplete");
  await pg.query("select claim_answer($1, $2, 5)", [interviewId, device]);
  await pg.query("select save_answer($1, 5, 'answer 5', 10, 0)", [interviewId]);
  assert.deepEqual((await scoring()).answers, ["answer 1", "answer 2", "answer 3", "answer 4", "answer 5"]);
  assert.equal((await scoring()).state, "busy");
  await pg.query("select finish_interview($1, 7, '{\"total\":7}')", [interviewId]);
  await pg.query("select finish_interview($1, 1, '{\"total\":1}')", [interviewId]);
  assert.deepEqual(await scoring(), { state: "finished", result: { total: 7 } });
});

test("scoring gives up after three paid attempts", async () => {
  const device = randomUUID();
  const { interviewId } = await start(device);
  for (let q = 1; q <= 5; q++) await answer(interviewId, device, q);
  for (let i = 0; i < 6; i++) await pg.query("select save_score_usage($1, 100, 0.001)", [interviewId]);
  assert.equal((await one<{ state: string }>("select claim_scoring($1, $2)", [interviewId, device])).state, "failed");
});

test("all five events are tracked", async () => {
  const device = randomUUID();
  await issue();
  await complete(device);
  for (const type of ["shared", "clicked_pay", "paid"]) await pg.query("select track_event($1, $2)", [device, type]);
  const { rows } = await pg.query<{ type: string }>("select type from events order by type");
  assert.deepEqual(rows.map((r) => r.type), ["clicked_pay", "finished", "paid", "shared", "started"]);
});

test("after 30 days text and name are gone but the free limit still works", async () => {
  const [old, recent] = [randomUUID(), randomUUID()];
  const id = await complete(old);
  await complete(recent);
  await pg.query("update interviews set created_at = now() - interval '31 days' where id = $1", [id]);
  await pg.query("update answers set created_at = now() - interval '31 days' where interview_id = $1", [id]);
  await pg.query("select purge_old_data()");
  assert.equal(Number(await one("select count(*) from answers")), 5);
  assert.deepEqual((await pg.query("select name, ip_hash, result from interviews where id = $1", [id])).rows[0],
    { name: "", ip_hash: null, result: null });
  assert.equal((await start(old)).error, "free_used");
});
