import assert from "node:assert/strict";
import test from "node:test";
import { announceToMembers, type AnnouncementPublisher } from "../src/announcement_policy.js";

test("holds a high-risk payment announcement before fanout", async () => {
  let publishCalls = 0;
  const publisher: AnnouncementPublisher = {
    async publish() {
      publishCalls += 1;
    },
  };

  const result = await announceToMembers(
    {
      announcementId: "4dfbc669-bb5c-41d7-9cb4-fc982be26a70",
      accountId: "acct_fintech_demo",
      headline: "Scheduled payment update",
      message: "A scheduled payment is ready for member review.",
      payment: {
        eventId: "pay_evt_2048",
        kind: "payment_scheduled",
        occurredAt: "2026-09-07T08:00:00.000Z",
      },
      risk: { score: 82, reviewReason: "Unusual payment pattern" },
    },
    publisher,
    () => new Date("2026-09-07T08:01:00.000Z"),
  );

  assert.equal(result.status, "review_required");
  assert.equal(result.audit.action, "held_for_review");
  assert.equal(result.audit.paymentEventId, "pay_evt_2048");
  assert.equal(publishCalls, 0);
});
