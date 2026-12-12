import { describe, expect, it } from "vitest";
import { providerError } from "../domain/provider-error";
import type { CreateTicketInput } from "../ports/ticket-provider";
import { err } from "../result";
import { FakeTicketProvider } from "../testing/fake-ticket-provider";
import { createTicketsFromPlan, renderTicketBody } from "./create-tickets";
import { plannedTicket } from "./fixtures.test-helpers";
import { type ApprovedPlan, approvePlan } from "./review-plan";
import { validatePlan } from "./validate-plan";

const approved = (): ApprovedPlan => {
  const result = validatePlan({
    tickets: [
      plannedTicket("T2", ["T1"], { files: ["src/a.ts"], risk: "medium" }),
      plannedTicket("T1"),
    ],
  });
  if (!result.ok) throw new Error("invalid fixture");
  return approvePlan(result.value, "user-1", new Date());
};

describe("createTicketsFromPlan", () => {
  it("creates tickets in execution order with dependency references", async () => {
    const provider = new FakeTicketProvider();
    const result = await createTicketsFromPlan(approved(), provider, ["v1", "ground-control"]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((created) => created.key)).toEqual(["T1", "T2"]);
    const second = provider.all[1];
    expect(second?.labels).toEqual(["ground-control", "v1", "risk:medium"]);
    expect(second?.body).toContain("Dépend de #1.");
    expect(second?.body).toContain("- [ ] T2 est livré");
    expect(second?.body).toContain("- `src/a.ts`");
  });

  it("stops at the first provider error and reports what was created", async () => {
    const provider = new FakeTicketProvider();
    let calls = 0;
    const failing = Object.assign(Object.create(provider) as FakeTicketProvider, {
      createTicket: async (input: CreateTicketInput) => {
        calls += 1;
        return calls === 2
          ? err(providerError("rate_limited", "trop d'appels"))
          : provider.createTicket(input);
      },
    });
    const result = await createTicketsFromPlan(approved(), failing);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.key).toBe("T2");
    expect(result.error.created.map((created) => created.key)).toEqual(["T1"]);
  });
});

describe("renderTicketBody", () => {
  it("omits empty sections", () => {
    const body = renderTicketBody(plannedTicket("T1"), []);
    expect(body).not.toContain("Fichiers concernés");
    expect(body).not.toContain("Dépend de");
  });
});
