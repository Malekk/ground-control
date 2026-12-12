import type { Project } from "../domain/project.js";
import type { Run } from "../domain/run.js";

const epoch = new Date("2026-01-01T00:00:00Z");

export const PROJECT_ID = "7f0f9c4e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";

export const buildRun = (overrides: Partial<Run> = {}): Run => ({
  id: "11111111-1111-4111-8111-111111111111",
  projectId: PROJECT_ID,
  ticketId: null,
  agent: "claude-code",
  model: null,
  attempt: 1,
  status: "running",
  externalId: null,
  inputTokens: 0,
  outputTokens: 0,
  costMicroUsd: 0,
  pullRequestUrl: null,
  startedAt: epoch,
  finishedAt: null,
  createdAt: epoch,
  updatedAt: epoch,
  ...overrides,
});

export const buildProject = (overrides: Partial<Project> = {}): Project => ({
  id: PROJECT_ID,
  ownerId: "22222222-2222-4222-8222-222222222222",
  name: "Projet",
  status: "active",
  repositoryFullName: "acme/app",
  defaultBranch: "main",
  llmProvider: "anthropic",
  llmModel: "claude-opus-5-5",
  createdAt: epoch,
  updatedAt: epoch,
  ...overrides,
});
