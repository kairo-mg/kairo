import { expect, it } from "vitest";
import { memberInvitationSchema, memberInvitationReviewSchema } from "./member-invitations";
it("invitation : exige un courriel valide et un choix de validation", () => {
  expect(
    memberInvitationSchema.safeParse({ email: "fictif@test.local", requiresApproval: "oui" })
      .success,
  ).toBe(true);
  expect(memberInvitationSchema.safeParse({ email: "faux", requiresApproval: "oui" }).success).toBe(
    false,
  );
  expect(
    memberInvitationSchema.safeParse({ email: "fictif@test.local", requiresApproval: "peut-être" })
      .success,
  ).toBe(false);
  expect(
    memberInvitationReviewSchema.safeParse({ invitationId: "trafiqué", approve: "oui" }).success,
  ).toBe(false);
});
