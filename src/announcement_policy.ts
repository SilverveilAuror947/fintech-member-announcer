import { z } from "zod";

export const announcementRequestSchema = z.object({
  announcementId: z.string().uuid(),
  accountId: z.string().min(1).max(100),
  headline: z.string().min(1).max(120),
  message: z.string().min(1).max(1000),
  payment: z.object({
    eventId: z.string().min(1).max(100),
    kind: z.enum(["payment_scheduled", "payment_completed", "payment_reversed"]),
    occurredAt: z.string().datetime(),
  }),
  risk: z.object({
    score: z.number().int().min(0).max(100),
    reviewReason: z.string().min(1).max(240).optional(),
  }),
});

export type AnnouncementRequest = z.infer<typeof announcementRequestSchema>;

export type AnnouncementDecision =
  | { status: "review_required"; announcementId: string; audit: AuditRecord }
  | { status: "published"; announcementId: string; audit: AuditRecord };

export type AuditRecord = {
  action: "held_for_review" | "broadcast_requested";
  announcementId: string;
  paymentEventId: string;
  accountId: string;
  riskScore: number;
  recordedAt: string;
};

export interface AnnouncementPublisher {
  publish(
    input: { channel: string; event: string; data: unknown; account_id: string },
    idempotencyKey: string,
  ): Promise<unknown>;
}

export async function announceToMembers(
  request: AnnouncementRequest,
  publisher: AnnouncementPublisher,
  now: () => Date = () => new Date(),
): Promise<AnnouncementDecision> {
  const commonAudit = {
    announcementId: request.announcementId,
    paymentEventId: request.payment.eventId,
    accountId: request.accountId,
    riskScore: request.risk.score,
    recordedAt: now().toISOString(),
  };

  if (request.risk.score >= 70) {
    return {
      status: "review_required",
      announcementId: request.announcementId,
      audit: { ...commonAudit, action: "held_for_review" },
    };
  }

  await publisher.publish(
    {
      channel: "fintech-members",
      event: "member.announcement",
      account_id: request.accountId,
      data: {
        announcementId: request.announcementId,
        headline: request.headline,
        message: request.message,
        paymentEvent: request.payment,
        publishedAt: now().toISOString(),
      },
    },
    `announcement-${request.announcementId}`,
  );

  return {
    status: "published",
    announcementId: request.announcementId,
    audit: { ...commonAudit, action: "broadcast_requested" },
  };
}
