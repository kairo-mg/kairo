#!/usr/bin/env node
// V04-13 · Mesure du chemin HTTP/RPC de confirmation après validation de la preuve QR.
// Ne mesure ni la caméra ni le rendu Next.js : ces parcours sont couverts par Playwright.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { lireStatutSupabase } from "./lib/statut-supabase.mjs";
import { isLocalUrl, percentile } from "./lib/load-attendance.mjs";

const status = spawnSync("pnpm", ["supabase", "status", "-o", "json"], { encoding: "utf8" });
const local = lireStatutSupabase(status.stdout);
if (
  status.status !== 0 ||
  "erreur" in local ||
  !isLocalUrl(local.url) ||
  !local.secrete ||
  (process.env.DOCKER_HOST && !process.env.DOCKER_HOST.startsWith("unix://"))
) {
  throw new Error("Ce test exige Supabase local et un moteur Docker local.");
}
const community = "0a000000-0000-4000-8000-000000000001";
const church = "0c000000-0000-4000-8000-000000000001";
const service = randomUUID(),
  schedule = randomUUID(),
  type = randomUUID();
const users = Array.from({ length: 300 }, () => randomUUID());
function sql(query) {
  const result = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_kairo",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-Atq",
    ],
    { input: query, encoding: "utf8" },
  );
  if (result.status !== 0)
    throw new Error(
      `La préparation ou la vérification SQL locale a échoué : ${result.stderr.split("\n")[0]}`,
    );
  return result.stdout.trim();
}
let prepared = false;
try {
  // Aucun compte utilisable : identités techniques sans mot de passe, données toutes fictives.
  sql(`begin;
    insert into public.service_types(id,community_id,church_id,name) values('${type}','${community}','${church}','Charge (fictif)');
    insert into public.service_schedules(id,community_id,church_id,service_type_id,title,local_start,duration_minutes,audience,location)
      values('${schedule}','${community}','${church}','${type}','Charge (fictif)',now()::timestamp,90,'church','Salle (fictif)');
    insert into public.services(id,community_id,church_id,schedule_id,service_type_id,title,starts_at,ends_at,occurrence_at,audience,location)
      values('${service}','${community}','${church}','${schedule}','${type}','Charge (fictif)',now(),now()+interval '90 minutes',now(),'church','Salle (fictif)');
    insert into auth.users(id,email) values ${users.map((id) => `('${id}','charge-${id}@test.local')`).join(",")};
    insert into public.persons(id,community_id,user_id,first_name,last_name) values ${users.map((id) => `('${id}','${community}','${id}','Charge','Fictive')`).join(",")};
    insert into public.memberships(community_id,church_id,person_id,status,is_home_church) values ${users.map((id) => `('${community}','${church}','${id}','assembly',true)`).join(",")};
    commit;`);
  prepared = true;
  const latencies = [],
    failures = [];
  async function scan(user) {
    const start = performance.now();
    try {
      const response = await fetch(`${local.url}/rest/v1/rpc/confirm_scanned_family`, {
        method: "POST",
        headers: { apikey: local.secrete, "Content-Type": "application/json" },
        body: JSON.stringify({
          p_community: community,
          p_slug: "saint-hyacinthe",
          p_service: service,
          p_user: user,
          p_scanned_at: new Date().toISOString(),
          p_children: [],
        }),
        signal: AbortSignal.timeout(30000),
      });
      const id = await response.json();
      if (!response.ok || typeof id !== "string" || !/^[-0-9a-f]{36}$/.test(id))
        throw new Error("Confirmation refusée");
      latencies.push(performance.now() - start);
      return id;
    } catch {
      failures.push(true);
      return null;
    }
  }
  // Horaires absolus : un appel lent n’abaisse pas artificiellement la charge des suivants.
  const start = performance.now(),
    pending = [];
  for (let i = 0; i < users.length; i++) {
    await wait(Math.max(0, start + i * 1000 - performance.now()));
    pending.push(scan(users[i]));
    if ((i + 1) % 60 === 0) console.log(`${i + 1}/300 confirmations envoyées`);
  }
  const ids = await Promise.all(pending);
  const duration = performance.now() - start;
  const duplicates = await Promise.all([scan(users[0]), scan(users[0])]);
  const counts = JSON.parse(
    sql(`select json_build_object('rows',count(*),'persons',count(distinct person_id),'audit',
    (select count(*) from public.audit_log where table_name='attendances' and action='insert' and row_id in(select id from public.attendances where service_id='${service}')))
    from public.attendances where service_id='${service}' and archived_at is null;`),
  );
  const report = {
    sent: 300,
    durationSeconds: Math.round(duration / 100) / 10,
    errors: failures.length,
    p50Ms: Math.round(percentile(latencies, 50)),
    p95Ms: Math.round(percentile(latencies, 95)),
    p99Ms: Math.round(percentile(latencies, 99)),
    ...counts,
    duplicateProbes: duplicates.every((id) => id !== null && id === ids[0]),
  };
  console.log(JSON.stringify(report, null, 2));
  if (
    report.errors ||
    counts.rows !== 300 ||
    counts.persons !== 300 ||
    counts.audit !== 300 ||
    !report.duplicateProbes ||
    duration > 300000
  )
    throw new Error("Objectif de charge non atteint ; voir les compteurs ci-dessus.");
} finally {
  if (prepared) {
    sql(`begin;
      update public.attendances set archived_at=now() where service_id='${service}';
      update public.memberships set archived_at=now() where person_id in(${users.map((id) => `'${id}'`).join(",")});
      update public.services set archived_at=now() where id='${service}';
      update public.service_schedules set archived_at=now() where id='${schedule}';
      update public.service_types set archived_at=now() where id='${type}';
      commit;`);
    console.log(
      "Données de charge archivées ; identités fictives supprimées au prochain db:reset.",
    );
  }
}
