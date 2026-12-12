import { describe, expect, it } from "vitest";
import type { SpecContent } from "../domain/spec.js";
import { FakeSpecRepository } from "./fake-spec-repository.js";

const projectId = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";
const content = { title: "T" } as SpecContent;
const draft = (version: number) => ({ projectId, version, title: "T", content });

describe("FakeSpecRepository", () => {
  it("returns null when the project has no spec", async () => {
    const repo = new FakeSpecRepository();
    expect(await repo.findLatest(projectId)).toEqual({ ok: true, value: null });
    expect(await repo.findApproved(projectId)).toEqual({ ok: true, value: null });
  });

  it("inserts drafts, finds the latest and refuses a duplicate version", async () => {
    const repo = new FakeSpecRepository();
    await repo.insertDraft(draft(1));
    await repo.insertDraft(draft(2));
    const latest = await repo.findLatest(projectId);
    expect(latest.ok && latest.value?.version).toBe(2);
    const duplicate = await repo.insertDraft(draft(2));
    expect(duplicate.ok === false && duplicate.error.code).toBe("conflict");
    const missing = await repo.findByVersion(projectId, 9);
    expect(missing.ok === false && missing.error.code).toBe("not_found");
  });

  it("approves a version and archives the previous one", async () => {
    const repo = new FakeSpecRepository();
    const v1 = await repo.insertDraft(draft(1));
    const v2 = await repo.insertDraft(draft(2));
    if (!v1.ok || !v2.ok) throw new Error("insert failed");
    await repo.saveApproval({ approveId: v1.value.id, archiveId: null });
    await repo.saveApproval({ approveId: v2.value.id, archiveId: v1.value.id });
    expect(repo.all.map((s) => s.status)).toEqual(["archived", "approved"]);
    const approved = await repo.findApproved(projectId);
    expect(approved.ok && approved.value?.version).toBe(2);
  });

  it("returns not_found when approving an unknown version", async () => {
    const result = await new FakeSpecRepository().saveApproval({ approveId: "x", archiveId: null });
    expect(result.ok === false && result.error.code).toBe("not_found");
  });
});
