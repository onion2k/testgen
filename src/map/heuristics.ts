import type { CrawlForm, CrawlPageData } from "../crawl/discoverSiteGraph.js";
import { normalizePath } from "../shared/url.js";
import type { JourneyConfidence, JourneyTransitionType } from "./types.js";

export interface AnchorCandidate {
  text: string;
  href: string;
  inNav: boolean;
  looksLikeCta: boolean;
}

export interface ClassifiedForm {
  kind: "safe-get" | "risky";
  targetPath?: string;
  notes: string[];
}

const CTA_TERMS = ["start", "try", "book", "buy", "sign up", "signup", "get started", "contact", "request", "demo"];
const LOW_SIGNAL_TERMS = ["learn more", "read more", "details", "more"];

export function normalizeTriggerText(text: string, fallback: string): string {
  return text.trim() || fallback;
}

export function classifyAnchor(candidate: AnchorCandidate, baseUrl: string): {
  triggerType: JourneyTransitionType;
  triggerText: string;
  toPath: string;
  confidence: JourneyConfidence;
} {
  const normalizedText = normalizeTriggerText(candidate.text, "Open linked page");
  const lowerText = normalizedText.toLowerCase();
  const toPath = normalizePath(candidate.href, baseUrl);

  if (candidate.inNav) {
    return {
      triggerType: "nav",
      triggerText: normalizedText,
      toPath,
      confidence: "high",
    };
  }

  if (candidate.looksLikeCta || CTA_TERMS.some((term) => lowerText.includes(term))) {
    return {
      triggerType: "cta",
      triggerText: normalizedText,
      toPath,
      confidence: "high",
    };
  }

  return {
    triggerType: "cta",
    triggerText: normalizedText,
    toPath,
    confidence: LOW_SIGNAL_TERMS.some((term) => lowerText.includes(term)) ? "low" : "medium",
  };
}

export function classifyForm(form: CrawlForm, baseUrl: string): ClassifiedForm {
  const method = (form.method ?? "get").trim().toLowerCase();
  const action = form.action?.trim();
  const hasFields = form.fields.length > 0;
  const targetPath = action ? normalizePath(action, baseUrl) : undefined;

  if (method === "get" && targetPath) {
    return {
      kind: "safe-get",
      targetPath,
      notes: [
        "Safe GET-style navigation form.",
        hasFields ? `Contains ${form.fields.length} input field(s).` : "No input fields detected.",
      ],
    };
  }

  return {
    kind: "risky",
    notes: [
      method === "post" ? "POST form may mutate data." : "Form target could not be safely inferred.",
      hasFields ? `Contains ${form.fields.length} input field(s).` : "No input fields detected.",
    ],
  };
}

export function buildPageCheckpoints(page: CrawlPageData): string[] {
  const checkpoints = new Set<string>();

  for (const heading of page.headings.slice(0, 2)) {
    checkpoints.add(`Heading visible: ${heading}`);
  }
  for (const navItem of page.navItems.slice(0, 2)) {
    checkpoints.add(`Navigation option present: ${navItem}`);
  }
  for (const button of page.buttons.slice(0, 2)) {
    checkpoints.add(`Action available: ${button}`);
  }
  for (const form of page.forms.slice(0, 1)) {
    const fieldLabels = form.fields
      .map((field) => field.label ?? field.name ?? field.placeholder)
      .filter(Boolean)
      .slice(0, 3);
    if (fieldLabels.length > 0) {
      checkpoints.add(`Form fields available: ${fieldLabels.join(", ")}`);
    } else {
      checkpoints.add("Form present on page");
    }
  }

  return [...checkpoints];
}
