export type JourneyTransitionType = "nav" | "cta" | "form" | "auth" | "blocked";

export type JourneyConfidence = "high" | "medium" | "low";

export interface JourneyPage {
  path: string;
  title: string;
  authProfile: string;
  headings: string[];
  notableElements: string[];
  forms: Array<{
    action?: string;
    method?: string;
    fieldLabels: string[];
  }>;
  authActive: boolean;
  errors: string[];
}

export interface JourneyTransition {
  id: string;
  authProfile: string;
  fromPath: string;
  toPath?: string;
  triggerType: JourneyTransitionType;
  triggerText: string;
  confidence: JourneyConfidence;
  observation: "observed" | "inferred";
  notes: string[];
  blocked: boolean;
}

export interface JourneyStep {
  path: string;
  title: string;
  triggerText?: string;
  triggerType?: JourneyTransitionType;
  checkpoints: string[];
}

export interface Journey {
  id: string;
  title: string;
  goal: string;
  authProfile: string;
  priority: "high" | "medium" | "low";
  steps: JourneyStep[];
  checkpoints: string[];
  blockers: string[];
}

export interface JourneyMap {
  baseUrl: string;
  visitedAt: string;
  authProfiles: string[];
  pages: JourneyPage[];
  transitions: JourneyTransition[];
  journeys: Journey[];
  unmappedPages: Array<{
    authProfile: string;
    path: string;
    title: string;
    reason: string;
  }>;
}
