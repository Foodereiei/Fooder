import {
  ADMIN_APPROVE_COPY,
  ADMIN_APPROVED_COPY,
  ADMIN_EMPTY_COPY,
  ADMIN_HIDE_COPY,
  ADMIN_PASSWORD_COPY,
  ADMIN_PENDING_COPY,
  ADMIN_PREVIEW_COPY,
  ADMIN_PRICE_COPY,
  ADMIN_REJECT_COPY,
  ADMIN_TITLE_COPY,
  ADMIN_UNLOCK_COPY,
  ADMIN_WRONG_PASSWORD_COPY,
  type AdminSubmission,
} from "@/lib/domain";
import {
  previewAdminBlocked,
  readAdminGate,
  readAdminQueue,
} from "@/lib/admin-approval";
import { decideSubmission, unlockAdmin } from "./actions";

export const dynamic = "force-dynamic";

function SubmissionCard({
  submission,
  actions,
}: {
  submission: AdminSubmission;
  actions: Array<"approve" | "reject" | "hide">;
}) {
  return (
    <article>
      <img src={submission.photoUrl} alt={submission.dishName} />
      <p>{submission.dishName}</p>
      <p>{submission.shopName}</p>
      {submission.price !== undefined ? (
        <p>
          {ADMIN_PRICE_COPY} {submission.price}
        </p>
      ) : null}
      <form action={decideSubmission}>
        <input type="hidden" name="id" value={submission.id} />
        {actions.includes("approve") ? (
          <button type="submit" name="approvalAction" value="approve">
            {ADMIN_APPROVE_COPY}
          </button>
        ) : null}
        {actions.includes("reject") ? (
          <button type="submit" name="approvalAction" value="reject">
            {ADMIN_REJECT_COPY}
          </button>
        ) : null}
        {actions.includes("hide") ? (
          <button type="submit" name="approvalAction" value="hide">
            {ADMIN_HIDE_COPY}
          </button>
        ) : null}
      </form>
    </article>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (previewAdminBlocked()) {
    return (
      <main>
        <h1>{ADMIN_TITLE_COPY}</h1>
        <p>{ADMIN_PREVIEW_COPY}</p>
      </main>
    );
  }

  const gate = await readAdminGate();
  const params = await searchParams;

  if (gate === "locked") {
    return (
      <main>
        <h1>{ADMIN_TITLE_COPY}</h1>
        <form action={unlockAdmin}>
          <label>
            {ADMIN_PASSWORD_COPY}
            <input name="password" type="password" required autoComplete="off" />
          </label>
          {params.error === "password" ? (
            <p className="error">{ADMIN_WRONG_PASSWORD_COPY}</p>
          ) : null}
          <button type="submit">{ADMIN_UNLOCK_COPY}</button>
        </form>
      </main>
    );
  }

  const queue = await readAdminQueue();

  return (
    <main>
      <h1>{ADMIN_TITLE_COPY}</h1>
      <h2>{ADMIN_PENDING_COPY}</h2>
      {queue.pending.length === 0 ? <p>{ADMIN_EMPTY_COPY}</p> : null}
      {queue.pending.map((submission) => (
        <SubmissionCard
          key={submission.id}
          submission={submission}
          actions={["approve", "reject"]}
        />
      ))}
      <h2>{ADMIN_APPROVED_COPY}</h2>
      {queue.approved.length === 0 ? <p>{ADMIN_EMPTY_COPY}</p> : null}
      {queue.approved.map((submission) => (
        <SubmissionCard
          key={submission.id}
          submission={submission}
          actions={["hide"]}
        />
      ))}
    </main>
  );
}
