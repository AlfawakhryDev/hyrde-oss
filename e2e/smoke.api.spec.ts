import { test, expect } from "@playwright/test";

// Fast checks over HTTP, no browser. They run after every deployment, so a
// release that breaks one of these is caught in minutes, not by a user.
const isProduction = process.env.E2E_ENV === "production";

test("health: serving and the database is reachable", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, db: "up" });
});

test("key pages answer 200", async ({ request }) => {
  for (const path of ["/", "/login", "/signup"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
  }
});

test("retired marketplace pages redirect permanently", async ({ request }) => {
  for (const [path, to] of [["/hire/react-developer", "/"], ["/pricing", "/#pricing"], ["/join", "/engineers/apply"]]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect([301, 308], path).toContain(res.status());
    const loc = new URL(res.headers()["location"], "https://hyrde.net");
    expect(loc.pathname + loc.hash, path).toBe(to);
  }
});

test("the sitemap lists the home page", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("<loc>https://hyrde.net</loc>");
});

test("an admin page shows a signed-out visitor nothing", async ({ request }) => {
  const res = await request.get("/admin/clients", { maxRedirects: 0 });
  const body = await res.text();
  // A streaming redirect (200 carrying NEXT_REDIRECT) or a real 3xx are both
  // fine. What must never reach a stranger is the page itself.
  expect(body).not.toContain("Default prices");
  expect([200, 302, 303, 307, 308]).toContain(res.status());
  if (res.status() === 200) expect(body).toContain("NEXT_REDIRECT");
});

test("the Sentry test route is closed in production", async ({ request }) => {
  test.skip(!isProduction, "only meaningful against production");
  expect((await request.get("/api/debug/sentry")).status()).toBe(404);
});
