import {
  ADMIN_APPROVE_COPY,
  ADMIN_APPROVED_COPY,
  ADMIN_COORDS_COPY,
  ADMIN_CORRECT_HOURS_COPY,
  ADMIN_CORRECT_LANDMARK_COPY,
  ADMIN_CORRECT_ORDER_LINK_COPY,
  ADMIN_CORRECT_PIN_COPY,
  ADMIN_EMPTY_COPY,
  ADMIN_FOOD_COURT_COPY,
  ADMIN_FOOD_COURT_COORDS_COPY,
  ADMIN_HIDDEN_COPY,
  ADMIN_HIDE_COPY,
  ADMIN_HOURS_COPY,
  ADMIN_KIND_COPY,
  ADMIN_LANDMARK_COPY,
  ADMIN_MAP_OR_COORDS_COPY,
  ADMIN_MAPS_COPY,
  ADMIN_ORDER_LINK_COPY,
  ADMIN_OUTSIDE_COPY,
  ADMIN_PASSWORD_COPY,
  ADMIN_PENDING_COPY,
  ADMIN_PREVIEW_COPY,
  ADMIN_PRICE_COPY,
  ADMIN_REJECT_COPY,
  ADMIN_REJECTED_COPY,
  ADMIN_RESTORE_COPY,
  ADMIN_TITLE_COPY,
  ADMIN_UNLOCK_COPY,
  ADMIN_WRONG_PASSWORD_COPY,
  approvalActionsFor,
  shopKindCopy,
  type AdminSubmission,
  type ApprovalAction,
} from "@/lib/domain";
import {
  previewAdminBlocked,
  readAdminGate,
  readAdminQueue,
} from "@/lib/admin-approval";
import { correctPlace, decideSubmission, unlockAdmin } from "./actions";

export const dynamic = "force-dynamic";

const ACTION_COPY: Record<ApprovalAction, string> = {
  approve: ADMIN_APPROVE_COPY,
  reject: ADMIN_REJECT_COPY,
  hide: ADMIN_HIDE_COPY,
  restore: ADMIN_RESTORE_COPY,
};

function coordsText(latitude: number, longitude: number): string {
  return `${latitude}, ${longitude}`;
}

function PlaceFields({ submission }: { submission: AdminSubmission }) {
  const { place } = submission;
  const stall = Boolean(place.foodCourtId);
  return (
    <>
      <p>
        {ADMIN_KIND_COPY} {shopKindCopy(place.kind)}
      </p>
      {place.orderLink ? (
        <p>
          {ADMIN_ORDER_LINK_COPY} {place.orderLink}
        </p>
      ) : null}
      {place.latitude !== undefined && place.longitude !== undefined ? (
        <p>
          {ADMIN_COORDS_COPY} {coordsText(place.latitude, place.longitude)}
        </p>
      ) : null}
      {place.mapsUrl ? (
        <p>
          <a href={place.mapsUrl}>{ADMIN_MAPS_COPY}</a>
        </p>
      ) : null}
      {place.outsideEatingArea ? <p>{ADMIN_OUTSIDE_COPY}</p> : null}
      {stall && place.foodCourtName ? (
        <p>
          {ADMIN_FOOD_COURT_COPY} {place.foodCourtName}
        </p>
      ) : null}
      {stall &&
      place.foodCourtLatitude !== undefined &&
      place.foodCourtLongitude !== undefined ? (
        <p>
          {ADMIN_FOOD_COURT_COORDS_COPY}{" "}
          {coordsText(place.foodCourtLatitude, place.foodCourtLongitude)}
        </p>
      ) : null}
      {place.landmark ? (
        <p>
          {ADMIN_LANDMARK_COPY} {place.landmark}
        </p>
      ) : null}
      {place.openingHours ? (
        <p>
          {ADMIN_HOURS_COPY} {place.openingHours}
        </p>
      ) : null}
    </>
  );
}

function PlaceCorrectionForms({ submission }: { submission: AdminSubmission }) {
  const { place } = submission;
  const stall = Boolean(place.foodCourtId);
  const canCorrectPin =
    place.kind !== "delivery_only" &&
    place.latitude !== undefined &&
    place.longitude !== undefined;
  const canCorrectHours = place.kind === "storefront";
  const canCorrectLandmark = place.kind === "cart" || stall;
  const canCorrectOrderLink = place.kind === "delivery_only";

  return (
    <>
      {canCorrectPin ? (
        <form action={correctPlace}>
          {stall && place.foodCourtId ? (
            <>
              <input type="hidden" name="placeCorrection" value="food-court-pin" />
              <input type="hidden" name="foodCourtId" value={place.foodCourtId} />
            </>
          ) : (
            <>
              <input type="hidden" name="placeCorrection" value="shop-pin" />
              <input type="hidden" name="shopId" value={place.shopId} />
            </>
          )}
          <label>
            {ADMIN_MAP_OR_COORDS_COPY}
            <input name="mapOrCoords" required autoComplete="off" />
          </label>
          <button type="submit">{ADMIN_CORRECT_PIN_COPY}</button>
        </form>
      ) : null}
      {canCorrectHours ? (
        <form action={correctPlace}>
          <input type="hidden" name="placeCorrection" value="hours" />
          <input type="hidden" name="shopId" value={place.shopId} />
          <label>
            {ADMIN_HOURS_COPY}
            <input
              name="openingHours"
              required
              autoComplete="off"
              defaultValue={place.openingHours ?? ""}
            />
          </label>
          <button type="submit">{ADMIN_CORRECT_HOURS_COPY}</button>
        </form>
      ) : null}
      {canCorrectLandmark ? (
        <form action={correctPlace}>
          <input type="hidden" name="placeCorrection" value="landmark" />
          <input type="hidden" name="shopId" value={place.shopId} />
          <label>
            {ADMIN_LANDMARK_COPY}
            <input
              name="landmark"
              required
              autoComplete="off"
              defaultValue={place.landmark ?? ""}
            />
          </label>
          <button type="submit">{ADMIN_CORRECT_LANDMARK_COPY}</button>
        </form>
      ) : null}
      {canCorrectOrderLink ? (
        <form action={correctPlace}>
          <input type="hidden" name="placeCorrection" value="order-link" />
          <input type="hidden" name="shopId" value={place.shopId} />
          <label>
            {ADMIN_ORDER_LINK_COPY}
            <input
              name="orderLink"
              type="url"
              required
              autoComplete="off"
              defaultValue={place.orderLink ?? ""}
            />
          </label>
          <button type="submit">{ADMIN_CORRECT_ORDER_LINK_COPY}</button>
        </form>
      ) : null}
    </>
  );
}

function SubmissionCard({ submission }: { submission: AdminSubmission }) {
  const actions = approvalActionsFor(submission.status);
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
      <PlaceFields submission={submission} />
      <form action={decideSubmission}>
        <input type="hidden" name="id" value={submission.id} />
        {actions.map((action) => (
          <button
            key={action}
            type="submit"
            name="approvalAction"
            value={action}
          >
            {ACTION_COPY[action]}
          </button>
        ))}
      </form>
      <PlaceCorrectionForms submission={submission} />
    </article>
  );
}

function QueueSection({
  title,
  submissions,
}: {
  title: string;
  submissions: AdminSubmission[];
}) {
  return (
    <>
      <h2>{title}</h2>
      {submissions.length === 0 ? <p>{ADMIN_EMPTY_COPY}</p> : null}
      {submissions.map((submission) => (
        <SubmissionCard key={submission.id} submission={submission} />
      ))}
    </>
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
      <QueueSection title={ADMIN_PENDING_COPY} submissions={queue.pending} />
      <QueueSection title={ADMIN_APPROVED_COPY} submissions={queue.approved} />
      <QueueSection title={ADMIN_REJECTED_COPY} submissions={queue.rejected} />
      <QueueSection title={ADMIN_HIDDEN_COPY} submissions={queue.hidden} />
    </main>
  );
}
