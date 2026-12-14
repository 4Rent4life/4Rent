// 4Rent: receives Didit results and updates the user's verification.
// Deploy WITHOUT JWT check (Didit can't send a Supabase token):
//   supabase functions deploy didit-webhook --no-verify-jwt
//
// Secret: DIDIT_WEBHOOK_SECRET (from Didit console > API & Webhooks > destination)
//
// Rules:
// - Each user verifies once. After 'approved' nothing changes it (not even document expiry).
// - Approved + ID number not used by another user -> status 'approved'.
// - Approved but the same ID number belongs to another user -> status 'in_review' and a row in
//   identity_review_queue, for manual approval (approve_duplicate_identity in SQL).
//   Test users in verification_test_users skip this and are approved directly.
// - Full ID number is stored only in identity_documents / identity_review_queue (server-only).

import { createClient } from "jsr:@supabase/supabase-js@2";

const SECRET = Deno.env.get("DIDIT_WEBHOOK_SECRET")!;
const enc = new TextEncoder();

async function hmacHex(data: string | Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  const sig = await crypto.subtle.sign("HMAC", key, bytes as BufferSource);
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Recursively sort object keys (Didit's X-Signature-V2 canonical form).
const sortKeys = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === "object"
    ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as any)[k])]))
    : v;

const mapStatus: Record<string, string> = {
  "Approved": "approved",
  "Declined": "declined",
  "In Review": "in_review",
  "Resubmitted": "pending",
  "In Progress": "pending",
  "Not Started": "pending",
  "Abandoned": "unverified",
  "Expired": "unverified",
  // "Kyc Expired" is ignored on purpose: each user verifies only once.
};

function normalizeDoc(n: string): string {
  return n.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  const raw = new Uint8Array(await req.arrayBuffer());
  const text = new TextDecoder().decode(raw);

  let event: any;
  try { event = JSON.parse(text); } catch { return new Response("bad json", { status: 400 }); }

  // 1) Freshness: X-Timestamp header if sent, otherwise the body's "timestamp" (Didit's own sample uses the body)
  const ts = Number(req.headers.get("X-Timestamp") ?? event?.timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) {
    return new Response("stale", { status: 401 });
  }

  // 2) Signature (V2 canonical, or raw-body X-Signature), incl. -Previous after a key rotation
  const canonical = JSON.stringify(sortKeys(event));
  const expectV2 = await hmacHex(canonical);
  const expectRaw = await hmacHex(raw);
  const sigs = (name: string) =>
    [req.headers.get(name), req.headers.get(`${name}-Previous`)].filter(Boolean) as string[];
  const ok = sigs("X-Signature-V2").some((s) => safeEqual(s, expectV2)) ||
             sigs("X-Signature").some((s) => safeEqual(s, expectRaw));
  if (!ok) return new Response("bad signature", { status: 401 });

  // Don't log the body: it contains personal data.
  const userId: string | undefined = event.vendor_data;
  const ourStatus = mapStatus[event.status as string];
  if (!userId || !ourStatus || !/^[0-9a-f-]{36}$/i.test(userId)) return new Response("ignored", { status: 200 });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: current } = await admin
    .from("identity_verifications")
    .select("status, last_event_at, didit_session_id")
    .eq("user_id", userId)
    .maybeSingle();

  // Events can arrive out of order: ignore anything older than what we already have.
  const eventAt = event.created_at
    ? new Date(typeof event.created_at === "number" ? event.created_at * 1000 : event.created_at)
    : new Date(ts * 1000);
  if (current?.last_event_at && new Date(current.last_event_at) > eventAt) {
    return new Response("old event", { status: 200 });
  }
  // Verification is one-time: once approved, nothing changes it.
  if (current?.status === "approved") {
    return new Response("already approved", { status: 200 });
  }

  const update: Record<string, unknown> = {
    user_id: userId,
    status: ourStatus,
    didit_session_id: event.session_id ?? current?.didit_session_id ?? null,
    last_event_at: eventAt.toISOString(),
    updated_at: new Date().toISOString(),
  };

  if (ourStatus === "approved") {
    const ids: any[] = event.decision?.id_verifications ?? [];
    const doc = ids.find((d) => d?.status === "Approved") ?? ids[0];
    const number: string | undefined = doc?.document_number;

    if (!number) {
      // Approved but no document number: send to manual review instead of approving.
      update.status = "in_review";
    } else {
      const { data: tester } = await admin
        .from("verification_test_users").select("user_id").eq("user_id", userId).maybeSingle();

      const issuing = (doc.issuing_state ?? "XX").toString().toUpperCase();
      const { error } = await admin.from("identity_documents").upsert({
        user_id: userId,
        document_key: `${issuing}:${normalizeDoc(number)}`,
        document_number: number,
        document_type: doc.document_type ?? null,
        issuing_state: doc.issuing_state ?? null,
        date_of_birth: doc.date_of_birth ?? null,
        allow_duplicate: !!tester,
      });

      if (error) {
        if (error.code === "23505") {
          // Same ID number already belongs to another user: hold for manual approval.
          const key = `${issuing}:${normalizeDoc(number)}`;
          const { data: owner } = await admin
            .from("identity_documents").select("user_id")
            .eq("document_key", key).eq("allow_duplicate", false).maybeSingle();
          const { error: qErr } = await admin.from("identity_review_queue").upsert({
            user_id: userId,
            document_key: key,
            document_number: number,
            document_type: doc.document_type ?? null,
            issuing_state: doc.issuing_state ?? null,
            date_of_birth: doc.date_of_birth ?? null,
            first_name: doc.first_name ?? null,
            last_name: doc.last_name ?? null,
            existing_user_id: owner?.user_id ?? null,
            didit_session_id: event.session_id ?? null,
            created_at: new Date().toISOString(),
          });
          if (qErr) {
            console.error("identity_review_queue write failed", qErr.code);
            return new Response("retry", { status: 500 });
          }
          update.status = "in_review";
        } else {
          console.error("identity_documents write failed", error.code);
          return new Response("retry", { status: 500 }); // Didit retries up to 2 times
        }
      } else {
        update.verified_at = new Date().toISOString();
        update.first_name = doc.first_name ?? null;
        update.last_name = doc.last_name ?? null;
      }
    }
  }

  const { error: upErr } = await admin.from("identity_verifications").upsert(update);
  if (upErr) {
    console.error("identity_verifications write failed", upErr.code);
    return new Response("retry", { status: 500 });
  }
  return new Response("ok", { status: 200 });
});
