import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAppServer } from "../server/index.mjs";
import { closeDb } from "../db/database.mjs";

const tmpDbPath = path.join(os.tmpdir(), `antbox-ims-test-${Date.now()}.sqlite`);
let server;
let baseUrl;

async function apiFetch(route, { method = "GET", persona = "admin", body, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-AntBox-Persona": persona,
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* CSV or plain text */ }
  return { status: res.status, json, text };
}

test.before(async () => {
  server = createAppServer({ dbPath: tmpDbPath });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise(resolve => server.close(resolve));
  closeDb();
  for (const suffix of ["", "-wal", "-shm"]) {
    if (fs.existsSync(tmpDbPath + suffix)) fs.unlinkSync(tmpDbPath + suffix);
  }
});

test("1. Health check, Rohit (Admin), Live Floor tab, and 45 seeded candidates with exact AntBox & Light emails", async () => {
  const health = await apiFetch("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);
  assert.equal(health.json.hrms, "https://people.theantbox.com/");

  const boot = await apiFetch("/api/bootstrap", { persona: "admin" });
  assert.equal(boot.status, 200);
  assert.equal(boot.json.persona.name, "Rohit");
  assert.ok(boot.json.persona.tabs.includes("Live Floor"));
  assert.equal(boot.json.counts.totalCandidates, 45);
  assert.equal(boot.json.counts.deployedTotal, 44);
  assert.equal(boot.json.counts.benchTotal, 1);

  const natasha = boot.json.candidates.find(c => c.name === "Natasha");
  assert.ok(natasha, "Natasha must exist in master candidates table");
  assert.equal(natasha.client, null, "Natasha starts unassigned (bench pool)");
  assert.equal(boot.json.candidates.filter(c => c.client === "Light").length, 34);
  assert.equal(boot.json.candidates.filter(c => c.client === "Qapita").length, 10);

  // Verify exact corrected AntBox HRMS emails & Light emails from the uploaded sheet
  const sheikh = boot.json.candidates.find(c => c.name === "Sheikh Asif Arhaan");
  const shruthi = boot.json.candidates.find(c => c.name === "Shruthi Pasupathy");
  const sambit = boot.json.candidates.find(c => c.name === "Sambit Kumar Das");
  const ishika = boot.json.candidates.find(c => c.name === "Ishika Verma");
  const ankit = boot.json.candidates.find(c => c.name === "Ankit Kumar");
  assert.equal(sheikh.email, "sheikh.asif@theantbox.com");
  assert.equal(sheikh.clientEmail, "aaron.a@light.inc");
  assert.equal(shruthi.email, "p.shruthi@theantbox.com");
  assert.equal(shruthi.clientEmail, "suzie.p@light.inc");
  assert.equal(sambit.email, "sambit.das@theantbox.com");
  assert.equal(sambit.clientEmail, "sam.kd@light.inc");
  assert.equal(ishika.clientEmail, "iris.v@light.inc");
  assert.equal(ankit.clientEmail, "alex.k@light.inc");
  const sudhanshu = boot.json.candidates.find(c => c.email === "sudhanshu.mohapatra@theantbox.com");
  assert.ok(sudhanshu, "Sudhanshu Mahapatra must match exact AntBox email");
  assert.equal(sudhanshu.name, "Sudhanshu Mahapatra");
});

test("2. Strict server-side RBAC: Kristine sees CSM & L&D in full, other 6 Light teams stripped", async () => {
  const boot = await apiFetch("/api/bootstrap", { persona: "light_csm" });
  assert.equal(boot.status, 200);
  assert.equal(boot.json.clients.length, 1);
  assert.equal(boot.json.clients[0].id, "Light");

  const fullAccess = boot.json.candidates.filter(c => c.fullAccess);
  const summaryOnly = boot.json.candidates.filter(c => !c.fullAccess);
  assert.equal(fullAccess.length, 10);
  assert.equal(summaryOnly.length, 24);
  assert.equal(summaryOnly[0].dailyScore, null);
  assert.equal(summaryOnly[0].clockIn, "");
  assert.deepEqual(summaryOnly[0].actionItems, []);
});

test("3. Light 3-state tasks (Not started -> In progress -> Completed) + End-of-Day Automatic Rollover", async () => {
  // Intern adds a new task -> defaults to 'not_started'
  const add = await apiFetch("/api/action-items", {
    method: "POST",
    persona: "intern_light",
    body: { title: "Verify FX journal entry schema" }
  });
  assert.equal(add.status, 200);
  assert.equal(add.json.status, "not_started");

  // Intern clicks In Progress
  const ip = await apiFetch(`/api/action-items/${add.json.id}`, {
    method: "PATCH",
    persona: "intern_light",
    body: { status: "in_progress" }
  });
  assert.equal(ip.status, 200);
  assert.equal(ip.json.status, "in_progress");

  // End-of-day automatic rollover moves unfinished ('not_started' / 'in_progress') tasks to next day!
  const roll = await apiFetch("/api/action-items/rollover", {
    method: "POST",
    persona: "admin",
    body: {}
  });
  assert.equal(roll.status, 200);
  assert.ok(roll.json.rolledCount > 0);
  assert.equal(roll.json.nextDate, "2026-12-24");

  const bootAfter = await apiFetch("/api/bootstrap", { persona: "intern_light" });
  const me = bootAfter.json.candidates.find(c => c.id === "cand-l-10");
  const rolledTask = me.actionItems.find(t => t.id === add.json.id);
  assert.ok(rolledTask, "Unfinished in_progress task must auto-rollover to next day");
  assert.equal(rolledTask.rolledOverFrom, "2026-12-23");
  assert.equal(me.actionItems.some(t => t.status === "completed"), false, "Prior day completed tasks stay archived on prior day");

  // Now complete the rolled-over task -> score rises!
  const done = await apiFetch(`/api/action-items/${add.json.id}`, {
    method: "PATCH",
    persona: "intern_light",
    body: { status: "completed" }
  });
  assert.equal(done.status, 200);
  assert.equal(done.json.status, "completed");
  assert.ok(done.json.dailyScore > 0);
});

test("4. Qapita Standard Metrics + Manager Data Dump + Shared Sheet CSV Formula Export", async () => {
  const dump = await apiFetch("/api/qapita/dump", {
    method: "POST",
    persona: "qapita_mgr",
    body: { candidateId: "cand-q-1", calls: 50, demos: 5, followups: 30 }
  });
  assert.equal(dump.status, 200);
  assert.equal(dump.json.results[0].dailyScore, 100);

  // Verify Rohit sees the dump audit log and 100% score
  const rohitBoot = await apiFetch("/api/bootstrap", { persona: "admin" });
  const arunima = rohitBoot.json.candidates.find(c => c.id === "cand-q-1");
  assert.equal(arunima.dailyScore, 100);
  assert.ok(rohitBoot.json.qapitaDumps.some(d => d.candidateId === "cand-q-1" && d.computedScore === 100));

  // Verify CSV export includes Standard Benchmark row & Excel/Sheets formula
  const csv = await apiFetch("/api/qapita/export.csv", { persona: "qapita_mgr" });
  assert.equal(csv.status, 200);
  assert.ok(csv.text.includes("STANDARD BENCHMARK"));
  assert.ok(csv.text.includes("=ROUND((MIN(1,C3/$C$2)"));
});

test("5. Two-Way HRMS Attendance Sync (IMS -> people.theantbox.com AND people.theantbox.com -> IMS)", async () => {
  // Direction 1: Intern clocks out inside IMS -> pushes IMS -> people.theantbox.com
  const imsOut = await apiFetch("/api/attendance/clock", {
    method: "POST",
    persona: "intern_light",
    body: { status: "out" }
  });
  assert.equal(imsOut.status, 200);
  assert.equal(imsOut.json.status, "out");
  assert.equal(imsOut.json.direction, "IMS → people.theantbox.com");

  // Direction 2: Intern clocks back in on people.theantbox.com -> webhook syncs HRMS -> IMS
  const hrmsIn = await apiFetch("/api/integrations/hrms/webhook", {
    method: "POST",
    body: { empId: "ABX-L110", status: "in", timestamp: "09:42" }
  });
  assert.equal(hrmsIn.status, 200);
  assert.equal(hrmsIn.json.status, "in");
  assert.equal(hrmsIn.json.direction, "people.theantbox.com → IMS");

  const boot = await apiFetch("/api/bootstrap", { persona: "intern_light" });
  const piyush = boot.json.candidates.find(c => c.id === "cand-l-10");
  assert.equal(piyush.status, "in");
  assert.equal(piyush.clockIn, "09:42");
});

test("6. Leave Privacy & Approval Rules (Off in Coming Week for Interns; Manager Leaves Hidden from Interns)", async () => {
  // Intern sees teamUpcomingLeaves but NEVER managerLeaves!
  const internBoot = await apiFetch("/api/bootstrap", { persona: "intern_light" });
  assert.ok(internBoot.json.teamUpcomingLeaves.length > 0, "Intern sees teammates off in coming week");
  assert.deepEqual(internBoot.json.managerLeaves, [], "Interns must NEVER see managers' leave");

  // Managers & Rohit DO see managerLeaves!
  const rohitBoot = await apiFetch("/api/bootstrap", { persona: "admin" });
  assert.ok(rohitBoot.json.managerLeaves.length >= 3, "Rohit sees manager leaves");
  const mgrBoot = await apiFetch("/api/bootstrap", { persona: "light_impl" });
  assert.ok(mgrBoot.json.managerLeaves.length > 0, "Managers see manager leaves");

  // Light Client Manager (Rasmus) sees lv2 read-only and CANNOT approve it (403)
  const lightMgrDeny = await apiFetch("/api/leaves/lv2/decision", {
    method: "PATCH",
    persona: "light_impl",
    body: { status: "Approved" }
  });
  assert.equal(lightMgrDeny.status, 403);

  // Light AntBox AM (Ishita Pattnaik) CAN approve Light leave
  const amApprove = await apiFetch("/api/leaves/lv2/decision", {
    method: "PATCH",
    persona: "am",
    body: { status: "Approved" }
  });
  assert.equal(amApprove.status, 200);
  assert.equal(amApprove.json.status, "Approved");

  // Qapita Manager approves Qapita leave directly
  const qapitaApprove = await apiFetch("/api/leaves/lv5/decision", {
    method: "PATCH",
    persona: "qapita_mgr",
    body: { status: "Approved" }
  });
  assert.equal(qapitaApprove.status, 200);
  assert.equal(qapitaApprove.json.status, "Approved");
});

test("7. Tickets: Intern -> Manager allowed, Intern -> Intern blocked (403), Manager <-> Manager allowed", async () => {
  // Intern CAN raise ticket to their manager (Rasmus)
  const okTk = await apiFetch("/api/tickets", {
    method: "POST",
    persona: "intern_light",
    body: { type: "Tool access", to: "Rasmus", subject: "Need Postman workspace invite" }
  });
  assert.equal(okTk.status, 200);
  assert.equal(okTk.json.to, "Rasmus");

  // Intern CANNOT raise ticket to another intern (Shinjini Majumdar) -> 403!
  const blockedPeer = await apiFetch("/api/tickets", {
    method: "POST",
    persona: "intern_light",
    body: { type: "General", to: "Shinjini Majumdar", subject: "Peer ping" }
  });
  assert.equal(blockedPeer.status, 403);

  // Managers CAN raise tickets to each other
  const mgrTk = await apiFetch("/api/tickets", {
    method: "POST",
    persona: "light_impl",
    body: { type: "General", to: "Ishita Pattnaik", subject: "Sprint alignment check" }
  });
  assert.equal(mgrTk.status, 200);
});

test("8. Remove/Replacement Authority: Client Mgr raises ticket to AM + CC Rohit; ONLY AM or Rohit can directly remove", async () => {
  // Client Manager (Rasmus) requests replacement for cand-l-15 (Shruthi Pasupathy) -> creates ticket to Ishita Pattnaik + CC Rohit; stays deployed!
  const reqRep = await apiFetch("/api/candidates/cand-l-15/remove-replace", {
    method: "POST",
    persona: "light_impl",
    body: { type: "Replacement", reason: "Skill mismatch on ERP pod" }
  });
  assert.equal(reqRep.status, 200);
  assert.equal(reqRep.json.assignedTo, "Ishita Pattnaik");
  assert.equal(reqRep.json.ccTo, "Rohit");
  assert.equal(reqRep.json.candidateStillDeployed, true);

  // Client Manager CANNOT directly execute removal -> 403!
  const mgrDirectFail = await apiFetch("/api/candidates/cand-l-15/execute-remove", {
    method: "POST",
    persona: "light_impl",
    body: { reason: "Trying direct removal" }
  });
  assert.equal(mgrDirectFail.status, 403);

  // AntBox AM (Ishita Pattnaik) handling Light CAN directly execute removal & replace with bench candidate Natasha!
  const amExec = await apiFetch("/api/candidates/cand-l-15/execute-remove", {
    method: "POST",
    persona: "am",
    body: { replacementCandidateId: "cand-natasha", reason: "Approved swap" }
  });
  assert.equal(amExec.status, 200);
  assert.equal(amExec.json.removedFrom, "Light");
  assert.equal(amExec.json.replacedBy, "Natasha");
  assert.ok(amExec.json.resolvedTickets.includes(reqRep.json.id));

  // Verify SQLite state: Shruthi moved to bench pool, Natasha now deployed in Light Implementation!
  const boot = await apiFetch("/api/bootstrap", { persona: "admin" });
  const shruthi = boot.json.candidates.find(c => c.id === "cand-l-15");
  const natasha = boot.json.candidates.find(c => c.id === "cand-natasha");
  assert.equal(shruthi.client, null);
  assert.equal(natasha.client, "Light");
  assert.equal(natasha.team, "Implementation");
});

test("9. AntBox People HRMS Connector: Config save, CSV bulk import, leave balances, and persistent outbox", async () => {
  // Rohit configures HRMS connector
  const saveCfg = await apiFetch("/api/integrations/hrms/config", {
    method: "PATCH",
    persona: "admin",
    body: { baseUrl: "https://people.theantbox.com", authMode: "api_key", autoSyncEnabled: true, pollIntervalSec: 45 }
  });
  assert.equal(saveCfg.status, 200);
  assert.equal(saveCfg.json.config.baseUrl, "https://people.theantbox.com");
  assert.equal(saveCfg.json.config.autoSyncEnabled, true);

  // Bulk CSV import exported from people.theantbox.com reconciles shift & Paid/Sick leave balances
  const bulk = await apiFetch("/api/integrations/hrms/import", {
    method: "POST",
    persona: "admin",
    body: {
      csv: "email,status,clock_in,shift,paid_leave_balance,sick_leave_balance\npiyush.pandey@theantbox.com,in,13:58,2:00 – 10:00 PM,9.5,3.5"
    }
  });
  assert.equal(bulk.status, 200);
  assert.equal(bulk.json.updated, 1);

  const boot = await apiFetch("/api/bootstrap", { persona: "admin" });
  const piyush = boot.json.candidates.find(c => c.id === "cand-l-10");
  assert.equal(piyush.clockIn, "13:58");
  assert.equal(piyush.paidLeaveBalance, 9.5);
  assert.equal(piyush.sickLeaveBalance, 3.5);
  assert.ok(boot.json.hrmsOutbox.length >= 1, "Outbound clock events must persist in hrms_outbox");
});

test("10. Work-Email Login, Signed Session Cookie, @light.inc & @theantbox.com Resolution, and 401 Protection", async () => {
  // Unauthenticated request to /api/bootstrap must return 401
  const unauthRes = await fetch(`${baseUrl}/api/bootstrap`);
  assert.equal(unauthRes.status, 401);

  // Unknown work email returns 401
  const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "nobody@gmail.com" })
  });
  assert.equal(badLogin.status, 401);

  // Login using Light client email (philips.p@light.inc) -> resolves Piyush Pandey's Candidate Dashboard!
  const lightLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "philips.p@light.inc" })
  });
  assert.equal(lightLogin.status, 200);
  const lightJson = await lightLogin.json();
  assert.equal(lightJson.user.name, "Piyush Pandey");
  assert.equal(lightJson.user.dashboard, "Candidate");
  assert.equal(lightJson.user.candidateId, "cand-l-10");
  const cookieHeader = lightLogin.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");

  // Using the signed cookie opens Piyush's scoped workspace
  const scopedBoot = await fetch(`${baseUrl}/api/bootstrap`, { headers: { Cookie: cookieHeader } });
  assert.equal(scopedBoot.status, 200);
  const scopedJson = await scopedBoot.json();
  assert.equal(scopedJson.persona.name, "Piyush Pandey");
  assert.equal(scopedJson.canSwitchPersona, false);

  // Login as Rohit (rohit@theantbox.com) -> opens AntBox Admin with canSwitchPersona = true
  const rohitLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "rohit@theantbox.com" })
  });
  assert.equal(rohitLogin.status, 200);
  const rohitCookie = rohitLogin.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const rohitBoot = await fetch(`${baseUrl}/api/bootstrap`, { headers: { Cookie: rohitCookie } });
  const rohitJson = await rohitBoot.json();
  assert.equal(rohitJson.persona.name, "Rohit");
  assert.equal(rohitJson.canSwitchPersona, true);

  // Login as newly added Light intern Sambit Kumar Das via sam.kd@light.inc
  const samLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "sam.kd@light.inc" })
  });
  assert.equal(samLogin.status, 200);
  const samJson = await samLogin.json();
  assert.equal(samJson.user.name, "Sambit Kumar Das");
  assert.equal(samJson.user.dashboard, "Candidate");

  // Separate AM accounts: Ishita Pattnaik (Light AM) vs Sukhman (Qapita AM)
  const ishitaBoot = await apiFetch("/api/bootstrap", { persona: "am" });
  assert.equal(ishitaBoot.json.persona.name, "Ishita Pattnaik");
  assert.equal(ishitaBoot.json.candidates.filter(c => c.client === "Light" && c.fullAccess).length, 34);
  assert.equal(ishitaBoot.json.candidates.filter(c => c.client === "Qapita" && c.fullAccess).length, 0);

  const sukhmanLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "sukhman@theantbox.com" })
  });
  assert.equal(sukhmanLogin.status, 200);
  const sukhmanCookie = sukhmanLogin.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const sukhmanBoot = await (await fetch(`${baseUrl}/api/bootstrap`, { headers: { Cookie: sukhmanCookie } })).json();
  assert.equal(sukhmanBoot.persona.name, "Sukhman");
  assert.equal(sukhmanBoot.candidates.filter(c => c.client === "Qapita" && c.fullAccess).length, 10);
  assert.equal(sukhmanBoot.candidates.filter(c => c.client === "Light" && c.fullAccess).length, 0);

  // Sukhman (Qapita AM) cannot directly remove a Light intern -> 403!
  const crossAmRemove = await apiFetch("/api/candidates/cand-l-1/execute-remove", {
    method: "POST",
    persona: "am_qapita",
    body: { reason: "Cross-client check" }
  });
  assert.equal(crossAmRemove.status, 403);
});
