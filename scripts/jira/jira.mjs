// Turns backlog.json into a Jira CSV import file. Usage: node scripts/jira/jira.mjs > jira.csv
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const backlog = JSON.parse(readFileSync(new URL("./backlog.json", import.meta.url), "utf8"));

export function totals(data = backlog) {
  const out = { epics: data.epics.length, issues: data.issues.length, types: {}, status: {}, spPerSprint: {}, hours: 0, estimate: 0, cost: 0 };
  for (const i of data.issues) {
    out.types[i.type] = (out.types[i.type] ?? 0) + 1;
    out.status[i.status] = (out.status[i.status] ?? 0) + 1;
    if (i.sprint) out.spPerSprint[i.sprint] = (out.spPerSprint[i.sprint] ?? 0) + i.storyPoints;
    out.hours += i.spentHours;
    out.estimate += i.estimateHours;
    out.cost += i.cost;
  }
  return out;
}

const quote = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;

// Jira sprint ids on thapar-team-j6gshgim, board 3. The CSV importer needs ids, not names.
const SPRINT_IDS = Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`DRW Sprint ${n + 1}`, n + 1]));

export function toCsv(data = backlog) {
  const header = ["Issue ID", "Parent ID", "Issue Type", "Summary", "Description", "Status", "Resolution", "Component", "Assignee", "Story Points", `Cost (${data.currency})`, "Original Estimate", "Time Spent", "Sprint", "Created", "Resolved"];
  // Unscheduled follow-ups were written down on the day this record was prepared.
  const startOf = (i) => i.created ?? data.sprints.find((s) => s.name === i.sprint)?.start ?? i.date ?? "2026-11-30";
  const rows = data.epics.map((e) => {
    const children = data.issues.filter((i) => i.epic === e.id);
    const done = children.every((i) => i.status === "Done");
    const created = children.map(startOf).sort()[0];
    const resolved = children.map((i) => i.date).sort().at(-1);
    return [e.id, "", "Epic", e.summary, `Epic for ${e.summary.toLowerCase()}.`, done ? "Done" : "To Do", done ? "Done" : "", e.component, e.assignee, "", "", "", "", "", `${created} 09:00`, done ? `${resolved} 18:00` : ""];
  });
  for (const i of data.issues) {
    const done = i.status === "Done";
    const description = `Acceptance criteria:\n${i.acceptance.map((a) => `- ${a}`).join("\n")}${i.commits ? `\n\nSource commits (${i.commitDate} in Git): ${i.commits}` : ""}`;
    rows.push([i.id, i.parent ?? i.epic, i.type, i.summary, description, i.status, done ? "Done" : "", i.component, i.assignee, i.storyPoints, i.cost, i.estimateHours * 3600, i.spentHours * 3600, SPRINT_IDS[i.sprint] ?? "", `${startOf(i)} 09:00`, done ? `${i.date} 18:00` : ""]);
  }
  return [header, ...rows].map((r) => r.map(quote).join(",")).join("\n") + "\n";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.stdout.write(toCsv());
