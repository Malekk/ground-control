import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "./database.js";

const sql = connect();
afterAll(() => sql.end());

class Rollback extends Error {}

/** Exécute `fn` en superutilisateur dans une transaction toujours annulée. */
async function inRolledBackTransaction<T>(fn: (tx: postgres.TransactionSql) => Promise<T>) {
  let result: T | undefined;
  try {
    await sql.begin(async (tx) => {
      result = await fn(tx);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  return result as T;
}

let projectId: string;
let specId: string;

beforeAll(async () => {
  const userId = randomUUID();
  projectId = randomUUID();
  specId = randomUUID();
  await sql.begin(async (tx) => {
    await tx`insert into auth.users (id, email) values (${userId}, 'schema@example.com')`;
    await tx`insert into public.users (id) values (${userId}) on conflict (id) do nothing`;
    await tx`insert into public.projects (id, owner_id, name) values (${projectId}, ${userId}, 'Schema')`;
    await tx`insert into public.specs (id, project_id, title) values (${specId}, ${projectId}, 'Spec v1')`;
  });
});

describe("V1 schema defaults", () => {
  it("gives a new project its default branch, status and AI model", async () => {
    const [row] = await sql`
      select default_branch, status, llm_provider, llm_model from public.projects where id = ${projectId}
    `;
    expect(row).toEqual({
      default_branch: "main",
      status: "active",
      llm_provider: "anthropic",
      llm_model: "claude-opus-5-5",
    });
  });

  it("gives a new ticket a medium risk and empty lists", async () => {
    const [row] = await inRolledBackTransaction(
      (tx) => tx`
        insert into public.tickets (project_id, title) values (${projectId}, 'T')
        returning risk, acceptance_criteria, depends_on, files, position, plan_key
      `,
    );
    expect(row).toEqual({
      risk: "medium",
      acceptance_criteria: [],
      depends_on: [],
      files: [],
      position: 0,
      plan_key: null,
    });
  });

  it("starts a run at attempt 1 with no usage and an integer cost", async () => {
    const [row] = await inRolledBackTransaction(
      (tx) => tx`
        insert into public.runs (project_id, agent, cost_micro_usd)
        values (${projectId}, 'developer', 1234567)
        returning attempt, input_tokens, output_tokens, cost_micro_usd, model, pull_request_url
      `,
    );
    expect(row).toMatchObject({ attempt: 1, input_tokens: 0, output_tokens: 0, model: null });
    expect(String(row?.cost_micro_usd)).toBe("1234567");
  });

  it("attributes events to the system by default", async () => {
    const [row] = await inRolledBackTransaction(
      (tx) => tx`
        insert into public.events (project_id, type) values (${projectId}, 'test')
        returning actor_type, actor_id
      `,
    );
    expect(row).toEqual({ actor_type: "system", actor_id: null });
  });
});

describe("V1 schema constraints", () => {
  it("keeps spec versions unique per project", async () => {
    await expect(
      inRolledBackTransaction(
        (tx) =>
          tx`insert into public.specs (project_id, title, version) values (${projectId}, 'Dup', 1)`,
      ),
    ).rejects.toMatchObject({ code: "23505", constraint_name: "specs_project_version_key" });
  });

  it("accepts the next spec version", async () => {
    const rows = await inRolledBackTransaction(
      (tx) =>
        tx`insert into public.specs (project_id, title, version) values (${projectId}, 'v2', 2) returning id`,
    );
    expect(rows).toHaveLength(1);
  });

  it("keeps plan keys unique within a spec", async () => {
    await expect(
      inRolledBackTransaction(async (tx) => {
        await tx`insert into public.tickets (project_id, spec_id, title, plan_key) values (${projectId}, ${specId}, 'A', 'T1')`;
        await tx`insert into public.tickets (project_id, spec_id, title, plan_key) values (${projectId}, ${specId}, 'B', 'T1')`;
      }),
    ).rejects.toMatchObject({ code: "23505", constraint_name: "tickets_spec_plan_key_key" });
  });

  it.each([
    ["projects.status", "update public.projects set status = 'archived' where id = $1"],
    ["projects.llm_provider", "update public.projects set llm_provider = 'mistral' where id = $1"],
    [
      "tickets.risk",
      "insert into public.tickets (project_id, title, risk) values ($1, 'T', 'critical')",
    ],
    [
      "events.actor_type",
      "insert into public.events (project_id, type, actor_type) values ($1, 't', 'robot')",
    ],
  ])("rejects a value outside the %s enum", async (_column, statement) => {
    await expect(
      inRolledBackTransaction((tx) => tx.unsafe(statement, [projectId])),
    ).rejects.toMatchObject({ code: "22P02" });
  });

  it.each([
    ["a zero attempt", "attempt", 0],
    ["negative input tokens", "input_tokens", -1],
    ["negative output tokens", "output_tokens", -1],
    ["a negative cost", "cost_micro_usd", -1],
  ])("rejects a run with %s", async (_label, column, value) => {
    await expect(
      inRolledBackTransaction(
        (tx) =>
          tx`insert into public.runs ${tx({ project_id: projectId, agent: "developer", [column]: value })}`,
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
