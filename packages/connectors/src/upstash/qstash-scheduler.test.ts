import { describe, expect, it } from "vitest";
import { type QStashPublisher, QStashScheduler } from "./qstash-scheduler.js";

const recorder = (reply: unknown) => {
  const requests: unknown[] = [];
  const publisher: QStashPublisher = {
    publishJSON: async (request) => {
      requests.push(request);
      return reply;
    },
  };
  return { publisher, requests };
};

describe("QStashScheduler", () => {
  it("publishes to the public app URL with delay and deduplication", async () => {
    const { publisher, requests } = recorder({ messageId: "msg_1" });
    const scheduler = new QStashScheduler(publisher, "https://gc.example.app");
    const result = await scheduler.schedule({
      path: "/api/qstash/deploy-poll",
      body: { deploymentId: "dpl_1" },
      delaySeconds: 60,
      deduplicationId: "deploy-poll:dpl_1:1",
    });
    expect(result).toEqual({ ok: true, value: { messageId: "msg_1" } });
    expect(requests).toEqual([
      {
        url: "https://gc.example.app/api/qstash/deploy-poll",
        body: { deploymentId: "dpl_1" },
        delay: 60,
        deduplicationId: "deploy-poll:dpl_1:1",
      },
    ]);
  });

  it("omits the delay when it is zero", async () => {
    const { publisher, requests } = recorder({ messageId: "m" });
    await new QStashScheduler(publisher, "https://gc.example.app").schedule({
      path: "/api/x",
      body: {},
    });
    expect(requests[0]).toEqual({ url: "https://gc.example.app/api/x", body: {} });
  });

  it("refuses paths outside /api and reports failures", async () => {
    const { publisher, requests } = recorder({ messageId: "m" });
    const scheduler = new QStashScheduler(publisher, "https://gc.example.app");
    const outside = await scheduler.schedule({ path: "https://evil.example/api", body: {} });
    expect(outside.ok === false && outside.error.code).toBe("invalid_request");
    expect(requests).toHaveLength(0);
    const odd = await new QStashScheduler(recorder([]).publisher, "https://a.b").schedule({
      path: "/api/x",
      body: {},
    });
    expect(odd.ok === false && odd.error.code).toBe("invalid_response");
    const down = new QStashScheduler(
      { publishJSON: () => Promise.reject(new Error("x")) },
      "https://a.b",
    );
    const failed = await down.schedule({ path: "/api/x", body: {} });
    expect(failed.ok === false && failed.error.code).toBe("unavailable");
  });
});
