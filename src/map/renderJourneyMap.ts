import type { JourneyMap } from "./types.js";

export function renderJourneyMap(map: JourneyMap): string {
  const lines: string[] = [];

  lines.push("# Journey Map");
  lines.push("");
  lines.push("## Summary");
  lines.push(`- Base URL: ${map.baseUrl}`);
  lines.push(`- Auth profiles: ${map.authProfiles.join(", ")}`);
  lines.push(`- Pages mapped: ${map.pages.length}`);
  lines.push(`- Transitions recorded: ${map.transitions.length}`);
  lines.push(`- Journeys proposed: ${map.journeys.length}`);
  lines.push(`- Generated at: ${map.visitedAt}`);
  lines.push("");

  lines.push("## Key Pages");
  for (const page of map.pages) {
    lines.push(`### ${page.title} \`${page.path}\` (${page.authProfile})`);
    if (page.headings.length > 0) {
      lines.push(`- Headings: ${page.headings.slice(0, 3).join(", ")}`);
    }
    if (page.notableElements.length > 0) {
      lines.push(`- Notable UI: ${page.notableElements.slice(0, 4).join(", ")}`);
    }
    if (page.forms.length > 0) {
      lines.push(
        `- Forms: ${page.forms
          .map((form) => `${(form.method ?? "get").toUpperCase()} ${form.action ?? "<same page>"}`)
          .join("; ")}`,
      );
    }
    if (page.errors.length > 0) {
      lines.push(`- Crawl issues: ${page.errors.join("; ")}`);
    }
  }
  lines.push("");

  lines.push("## Priority Journeys");
  for (const journey of map.journeys) {
    lines.push(`### ${journey.title}`);
    lines.push(`- Goal: ${journey.goal}`);
    lines.push(`- Auth profile: ${journey.authProfile}`);
    lines.push(`- Priority: ${journey.priority}`);
    for (const [index, step] of journey.steps.entries()) {
      const trigger = step.triggerText ? ` via ${step.triggerText}` : "";
      lines.push(`${index + 1}. ${step.title} \`${step.path}\`${trigger}`);
      for (const checkpoint of step.checkpoints.slice(0, 3)) {
        lines.push(`   - Checkpoint: ${checkpoint}`);
      }
    }
    if (journey.blockers.length > 0) {
      lines.push(`- Blockers: ${journey.blockers.join("; ")}`);
    }
  }
  lines.push("");

  const blocked = map.transitions.filter((transition) => transition.blocked);
  lines.push("## Blocked Or Risky Areas");
  if (blocked.length === 0) {
    lines.push("- None detected.");
  } else {
    for (const transition of blocked) {
      lines.push(
        `- ${transition.authProfile} ${transition.fromPath}: ${transition.triggerText} (${transition.notes.join("; ")})`,
      );
    }
  }
  lines.push("");

  lines.push("## Unmapped Pages");
  if (map.unmappedPages.length === 0) {
    lines.push("- None.");
  } else {
    for (const page of map.unmappedPages) {
      lines.push(`- ${page.authProfile} ${page.path}: ${page.title} (${page.reason})`);
    }
  }

  return lines.join("\n");
}
