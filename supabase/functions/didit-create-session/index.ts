// 4Rent: start a Didit verification for the signed-in user.
// Called from the site (lib/identity.ts) before a user's first rental.
// Returns { verified: true } if already approved, otherwise { url } to send the user to.
//
// Secrets (set in Supabase > Edge Functions > Secrets, never in code):
//   DIDIT_API_KEY, DIDIT_WORKFLOW_ID, SITE_URL (e.g. https://www.4rentnow.co.il)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY exist automatically.

import { createClient } from "jsr:@supabase/supabase-js@2";

// Sites that may call this and get users back after Didit: SITE_URL, the Netlify site and its
// branch / preview copies (<name>--4rent-4dn5.netlify.app), and local development.
const SITE = Deno.env.get("SITE_URL")!;
const allowed = (o: string | null): o is string =>
  !!o && (o === SITE || /^https:\/\/([a-z0-9-]+--)?4rent-4dn5\.netlify\.app$/.test(o) || o === "http://localhost:3000");

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const site = allowed(origin) ? origin : SITE;
  const cors = {
    "Access-Control-Allow-Origin": site,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // Who is calling?
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "not_signed_in" }, 401);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: current } = await admin
    .from("identity_verifications")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (current?.status === "approved") return json({ verified: true });
  if (current?.status === "in_review") return json({ verified: false, status: "in_review" });

  // Where to come back to after Didit (only paths on our own site).
  let next = "/";
  try {
    const body = await req.json();
    if (typeof body?.next === "string" && body.next.startsWith("/") && !body.next.startsWith("//")) {
      next = body.next;
    }
  } catch { /* no body */ }

  const callback = `${site}/verify/done?next=${encodeURIComponent(next)}`;

  const res = await fetch("https://verification.didit.me/v3/session/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": Deno.env.get("DIDIT_API_KEY")!,
    },
    body: JSON.stringify({
      workflow_id: Deno.env.get("DIDIT_WORKFLOW_ID"),
      vendor_data: user.id,      // comes back in the webhook
      callback,
      language: "he",            // Hebrew, right-to-left
    }),
  });

  if (!res.ok) {
    console.error("didit create session failed", res.status);
    return json({ error: "verification_unavailable" }, 502);
  }

  const session = await res.json();

  await admin.from("identity_verifications").upsert({
    user_id: user.id,
    status: "pending",
    didit_session_id: session.session_id,
    updated_at: new Date().toISOString(),
  });

  return json({ verified: false, url: session.url });
});
