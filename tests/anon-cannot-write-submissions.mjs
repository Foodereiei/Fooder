import { loadLocalEnv, requireEnv } from "./load-local-env.mjs";

loadLocalEnv();

const API = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const ANON = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const SERVICE = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

async function rest(path, { key, method = "GET", body, prefer } = {}) {
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text, json: text ? tryJson(text) : null };
}

function tryJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const shops = await rest("/rest/v1/shops", {
  key: SERVICE,
  method: "POST",
  prefer: "return=representation",
  body: {
    name: "ร้านทดสอบสิทธิ์",
    kind: "cart",
    source: "contributor",
    searchable: false,
  },
});
assert(shops.status === 201, `service shop insert failed: ${shops.status} ${shops.text}`);
const shopId = shops.json[0].id;

const pending = await rest("/rest/v1/submissions", {
  key: SERVICE,
  method: "POST",
  prefer: "return=representation",
  body: {
    shop_id: shopId,
    dish_name: "ชาเย็นทดสอบ",
    photo_path: "seam/anon-write.jpg",
    status: "pending",
  },
});
assert(
  pending.status === 201,
  `service submission insert failed: ${pending.status} ${pending.text}`,
);
const submissionId = pending.json[0].id;

async function readStatus() {
  const row = await rest(
    `/rest/v1/submissions?id=eq.${submissionId}&select=id,status`,
    { key: SERVICE },
  );
  assert(row.status === 200, `service status read failed: ${row.status}`);
  return row.json[0].status;
}

try {
  assert((await readStatus()) === "pending", "fixture Submission is not pending");

  const anonSeesPending = await rest(
    `/rest/v1/submissions?id=eq.${submissionId}&select=id,status`,
    { key: ANON },
  );
  assert(
    Array.isArray(anonSeesPending.json) && anonSeesPending.json.length === 0,
    `anon must not read pending Submissions, got ${anonSeesPending.text}`,
  );

  for (const status of ["approved", "rejected", "hidden"]) {
    const patch = await rest(`/rest/v1/submissions?id=eq.${submissionId}`, {
      key: ANON,
      method: "PATCH",
      prefer: "return=representation",
      body: { status },
    });
    const after = await readStatus();
    assert(
      after === "pending",
      `anon PATCH to ${status} changed status to ${after}; HTTP ${patch.status} body ${patch.text}`,
    );
    console.log(
      `anon PATCH ${status}: HTTP ${patch.status} body ${patch.text || "(empty)"} status remains ${after}`,
    );
  }
} finally {
  await rest(`/rest/v1/submissions?id=eq.${submissionId}`, {
    key: SERVICE,
    method: "DELETE",
  });
  await rest(`/rest/v1/shops?id=eq.${shopId}`, {
    key: SERVICE,
    method: "DELETE",
  });
}

console.log("anon cannot approve, reject, or hide: pass");
