import { describe, expect, it } from "vitest";
import { externalTicketSchema } from "../ports/ticket-provider.js";
import { FakeTicketProvider } from "./fake-ticket-provider.js";

describe("FakeTicketProvider", () => {
  it("creates tickets that match the port schema", async () => {
    const provider = new FakeTicketProvider();
    const result = await provider.createTicket({ title: "Login", body: "…", labels: ["v1"] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(externalTicketSchema.parse(result.value)).toEqual(result.value);
    expect(result.value).toMatchObject({ externalId: "1", state: "open", labels: ["v1"] });
  });

  it("rejects invalid input with a typed error", async () => {
    const result = await new FakeTicketProvider().createTicket({ title: " ", body: "" });
    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ kind: "invalid_request" }),
    });
  });

  it("adds labels idempotently and removes them", async () => {
    const provider = new FakeTicketProvider();
    await provider.createTicket({ title: "A", body: "" });
    await provider.addLabels("1", ["ready", "ready"]);
    const added = await provider.addLabels("1", ["ready", "needs-human"]);
    expect(added.ok && added.value.labels).toEqual(["ready", "needs-human"]);
    const removed = await provider.removeLabel("1", "ready");
    expect(removed.ok && removed.value.labels).toEqual(["needs-human"]);
  });

  it("changes state and reads back the ticket", async () => {
    const provider = new FakeTicketProvider();
    await provider.createTicket({ title: "A", body: "" });
    await provider.setTicketState("1", "closed");
    const fetched = await provider.getTicket("1");
    expect(fetched.ok && fetched.value.state).toBe("closed");
  });

  it("returns not_found for unknown tickets", async () => {
    const provider = new FakeTicketProvider();
    for (const result of [
      await provider.getTicket("42"),
      await provider.setTicketState("42", "closed"),
      await provider.addLabels("42", ["x"]),
      await provider.removeLabel("42", "x"),
    ]) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe("not_found");
    }
  });
});
