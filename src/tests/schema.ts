import { z } from "zod";

export const locatorTypeSchema = z.enum(["role", "label", "placeholder", "text", "testId", "css"]);

export const targetRefSchema = z.object({
  pageId: z.string().min(1),
  pageName: z.string().min(1),
  pagePath: z.string().min(1).optional(),
  locatorId: z.string().min(1),
  locatorName: z.string().min(1),
  locatorType: locatorTypeSchema,
  locatorValue: z.string().min(1),
  exact: z.boolean().optional(),
});

const baseActionSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1).optional(),
});

export const actionSchema = z.discriminatedUnion("type", [
  baseActionSchema.extend({
    type: z.literal("goto"),
    path: z.string().min(1),
  }),
  baseActionSchema.extend({
    type: z.literal("click"),
    target: targetRefSchema,
  }),
  baseActionSchema.extend({
    type: z.literal("fill"),
    target: targetRefSchema,
    value: z.string(),
  }),
  baseActionSchema.extend({
    type: z.literal("press"),
    target: targetRefSchema,
    key: z.string().min(1),
  }),
  baseActionSchema.extend({
    type: z.literal("check"),
    target: targetRefSchema,
  }),
  baseActionSchema.extend({
    type: z.literal("selectOption"),
    target: targetRefSchema,
    value: z.union([z.string(), z.array(z.string()).min(1)]),
  }),
]);

export const assertionSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1),
    type: z.literal("assertVisible"),
    target: targetRefSchema,
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("assertText"),
    target: targetRefSchema,
    value: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("assertUrl"),
    value: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("assertValue"),
    target: targetRefSchema,
    value: z.string(),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("assertCount"),
    target: targetRefSchema,
    value: z.number().int().min(0),
  }),
]);

export const repairHistorySchema = z.object({
  repairedAt: z.string(),
  reason: z.string(),
  sourceRunId: z.string().optional(),
});

export const testSpecSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  startPath: z.string().min(1),
  requiresAuth: z.boolean(),
  authProfile: z.string().min(1).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  tags: z.array(z.string()).default([]),
  actions: z.array(actionSchema).min(1),
  assertions: z.array(assertionSchema).default([]),
  metadata: z.object({
    promptHash: z.string().min(1),
    generationTimestamp: z.string(),
    sourceRunId: z.string().min(1),
    repairHistory: z.array(repairHistorySchema).default([]),
  }),
});

export const testSpecListSchema = z.array(testSpecSchema);

export type TargetRef = z.infer<typeof targetRefSchema>;
export type TestAction = z.infer<typeof actionSchema>;
export type TestAssertion = z.infer<typeof assertionSchema>;
export type TestSpec = z.infer<typeof testSpecSchema>;

export function getEffectiveAuthProfile(spec: Pick<TestSpec, "requiresAuth" | "authProfile">): string {
  if (!spec.requiresAuth) {
    return "public";
  }

  return spec.authProfile?.trim() || "default";
}

export function normalizeTestSpecAuth(spec: TestSpec): TestSpec {
  const authProfile = getEffectiveAuthProfile(spec);
  return {
    ...spec,
    requiresAuth: authProfile !== "public",
    authProfile: authProfile === "public" ? undefined : authProfile,
  };
}
