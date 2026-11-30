import assert from "node:assert/strict";
import { test } from "node:test";
import { backlog, toCsv, totals } from "./jira.mjs";

test("totals match the agreed figures", () => {
  assert.deepEqual(totals(), {
    "epics": 10,
    "issues": 56,
    "types": {
      "Task": 15,
      "Story": 23,
      "Sub-task": 5,
      "Bug": 13
    },
    "status": {
      "Done": 56
    },
    "spPerSprint": {
      "DRW Sprint 1": 26,
      "DRW Sprint 2": 28,
      "DRW Sprint 3": 28,
      "DRW Sprint 4": 21,
      "DRW Sprint 5": 32,
      "DRW Sprint 6": 22,
      "DRW Sprint 7": 32,
      "DRW Sprint 8": 24,
      "DRW Sprint 9": 21
    },
    "hours": 323,
    "estimate": 323,
    "cost": 161500
  });
});

test("every issue is consistent", () => {
  const epics = new Set(backlog.epics.map((e) => e.id));
  for (const i of backlog.issues) {
    assert.ok(epics.has(i.epic), i.id);
    assert.equal(i.cost, i.spentHours * backlog.rate);
    assert.ok(i.acceptance.length > 0);
    if (i.status === "Done") assert.ok(i.sprint && i.assignee, i.id);
  }
  assert.ok(toCsv().startsWith('"Issue ID"'));
});
