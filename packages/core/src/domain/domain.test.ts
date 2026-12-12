import { describe, expect, it } from "vitest";
import { usdToMicroUsd } from "./common.js";
import { EVENT_TYPES, newEventSchema } from "./event.js";
import {
  DEFAULT_ALLOWED_COMMANDS,
  DEFAULT_FORBIDDEN_PATHS,
  defaultProjectPolicy,
  projectPolicySchema,
} from "./policy.js";
import { SecretValue } from "./secret-value.js";
import { specContentSchema } from "./spec.js";

const projectId = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";

describe("projectPolicySchema", () => {
  it("applies safe defaults: auto-merge disabled, budget of 20 USD", () => {
    expect(defaultProjectPolicy()).toEqual({
      autoMerge: { enabled: false, levels: ["low"] },
      forbiddenPaths: [...DEFAULT_FORBIDDEN_PATHS],
      allowedCommands: [...DEFAULT_ALLOWED_COMMANDS],
      monthlyBudgetUsd: 20,
      maxAttempts: 2,
      autoStart: false,
    });
  });

  it("never allows auto-merging high risk", () => {
    const result = projectPolicySchema.safeParse({
      autoMerge: { enabled: true, levels: ["high"] },
    });
    expect(result.success).toBe(false);
  });
});

describe("specContentSchema", () => {
  const valid = {
    title: "Todo",
    summary: "Une liste de tâches pour les indépendants.",
    goals: ["Créer une tâche en moins de 5 secondes"],
    features: [{ id: "F1", title: "Créer", description: "Créer une tâche", priority: "must" }],
    constraints: [],
    stack: [{ name: "Next.js", reason: "imposé" }],
    outOfScope: [],
    openQuestions: [],
  };

  it("accepts a complete spec", () => {
    expect(specContentSchema.safeParse(valid).success).toBe(true);
  });

  it("requires goals and features, with unique feature ids", () => {
    expect(specContentSchema.safeParse({ ...valid, goals: [] }).success).toBe(false);
    expect(specContentSchema.safeParse({ ...valid, features: [] }).success).toBe(false);
    const duplicated = { ...valid, features: [valid.features[0], valid.features[0]] };
    expect(specContentSchema.safeParse(duplicated).success).toBe(false);
  });
});

describe("newEventSchema", () => {
  it("validates the payload according to the event type", () => {
    const base = { projectId, runId: null, actorType: "system", actorId: null };
    const merge = {
      ...base,
      type: "merge.decided",
      payload: { pullRequestNumber: 3, decision: "wait", risk: "high", reason: "chemin interdit" },
    };
    expect(newEventSchema.safeParse(merge).success).toBe(true);
    expect(newEventSchema.safeParse({ ...merge, payload: { reason: "x" } }).success).toBe(false);
    expect(newEventSchema.safeParse({ ...base, type: "unknown.type", payload: {} }).success).toBe(
      false,
    );
  });

  it("exposes the closed list of event types", () => {
    expect(EVENT_TYPES).toContain("llm.call");
    expect(EVENT_TYPES).toHaveLength(21);
  });
});

describe("SecretValue", () => {
  it("never leaks its value when serialized", () => {
    const secret = new SecretValue("ghp_supersecret1234");
    expect(String(secret)).toBe("[secret]");
    expect(JSON.stringify({ token: secret })).toBe('{"token":"[secret]"}');
    expect(secret.reveal()).toBe("ghp_supersecret1234");
    expect(secret.lastFour()).toBe("1234");
  });
});

describe("usdToMicroUsd", () => {
  it("converts to integer micro-dollars", () => {
    expect(usdToMicroUsd(20)).toBe(20_000_000);
    expect(usdToMicroUsd(0.0000015)).toBe(2);
  });
});
