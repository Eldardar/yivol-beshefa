import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/lib/db";
import { SITE_PATHS, hostSplit, isSharedPath, isSitePath, siteOrigin, sitePath } from "@/lib/hosts";
import { isSameSite } from "@/lib/http";
import { inquiryErrors, inquiryFromForm, inquirySchema } from "@/lib/site-inquiries";
import { INQUIRIES_PER_HOUR, SiteInquiryService } from "@/lib/services/site-inquiries";
import { siteContent } from "@/content/site";

const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe("hostname split", () => {
  it("is off until both origins are set, and site links then use the internal prefix", () => {
    delete process.env.APP_ORIGIN; delete process.env.PUBLIC_ORIGIN; process.env.SITE_ORIGIN = "https://example.org";
    expect(hostSplit()).toBeUndefined();
    expect(sitePath("/farmers")).toBe("/site/farmers");
    expect(sitePath("/")).toBe("/site");
    process.env.APP_ORIGIN = "https://app.example.org";
    expect(hostSplit()).toEqual({ app: "https://app.example.org", site: "https://example.org" });
    expect(sitePath("/farmers")).toBe("/farmers");
  });

  it("still honours the old PUBLIC_ORIGIN name for the platform", () => {
    delete process.env.APP_ORIGIN; process.env.PUBLIC_ORIGIN = "https://legacy.example"; process.env.SITE_ORIGIN = "https://example.org";
    expect(hostSplit()?.app).toBe("https://legacy.example");
  });

  it("matches site paths exactly or by segment, never by prefix", () => {
    expect(isSitePath("/")).toBe(true);
    expect(isSitePath("/communities/north")).toBe(true);
    expect(isSitePath("/farmersmarket")).toBe(false);
    expect(isSitePath("/login")).toBe(false);
    expect(isSharedPath("/api/public/inquiries")).toBe(true);
    expect(isSharedPath("/api/login")).toBe(false);
  });

  it("lets the public site post to its form endpoint, but no other origin", () => {
    process.env.APP_ORIGIN = "https://app.example.org"; process.env.SITE_ORIGIN = "https://example.org";
    const post = (origin: string) => new Request("http://internal:3000/api/public/inquiries", { method: "POST", headers: { origin } });
    expect(isSameSite(post("https://example.org"))).toBe(false);
    expect(isSameSite(post("https://example.org"), [siteOrigin()])).toBe(true);
    expect(isSameSite(post("https://app.example.org"), [siteOrigin()])).toBe(true);
    expect(isSameSite(post("https://evil.example"), [siteOrigin()])).toBe(false);
  });

  it("no public-site path collides with a platform route", () => {
    const platform = fs.readdirSync(path.join(process.cwd(), "src/app"), { withFileTypes: true }).filter(e => e.isDirectory() && e.name !== "site").map(e => `/${e.name}`);
    for (const sitePathname of SITE_PATHS.filter(p => p !== "/")) expect(platform).not.toContain(sitePathname);
  });
});

describe("website inquiries", () => {
  const form = (entries: Array<[string, string]>) => { const data = new FormData(); for (const [k, v] of entries) data.append(k, v); return data; };
  const join = (extra: Array<[string, string]> = []) => form([["kind", "join"], ["name", "נועה"], ["email", "noa@example.com"], ["phone", "050-1234567"], ["consent", "on"], ...extra]);

  it("accepts a complete join application and keeps multi-value farmer needs as a list", () => {
    expect(inquirySchema.safeParse(inquiryFromForm(join([["duration", "1-3m"]]))).success).toBe(true);
    const farmer = inquirySchema.parse(inquiryFromForm(form([["kind", "farmer"], ["name", "משק"], ["email", "a@b.co"], ["phone", "0501234567"], ["consent", "on"], ["needs", "teams"], ["needs", "tech"]])));
    expect(farmer.kind === "farmer" && farmer.needs).toEqual(["teams", "tech"]);
  });

  it("reports per-field errors as content keys", () => {
    const empty = inquirySchema.safeParse(inquiryFromForm(form([["kind", "contact"]])));
    if (!empty.success) expect(inquiryErrors(empty.error)).toEqual({ name: "name", email: "email", topic: "topic", message: "message", consent: "consent" });
    const result = inquirySchema.safeParse(inquiryFromForm(form([["kind", "contact"], ["name", "x"], ["email", "nope"], ["topic", "spam"], ["message", ""]])));
    expect(result.success).toBe(false);
    if (!result.success) expect(inquiryErrors(result.error)).toMatchObject({ name: "name", email: "email", topic: "topic", message: "message", consent: "consent" });
    const keys = Object.keys(siteContent("he").forms.errors);
    if (!result.success) for (const key of Object.values(inquiryErrors(result.error))) expect(keys).toContain(key);
  });

  it("stores submissions and refuses a client over the hourly limit", () => {
    const db = createTestDb();
    const service = new SiteInquiryService(db);
    const inquiry = inquirySchema.parse(inquiryFromForm(join([["community", "any"]])));
    for (let i = 0; i < INQUIRIES_PER_HOUR; i++) expect(service.create(inquiry, "client-a")).toBe(true);
    expect(service.create(inquiry, "client-a")).toBe(false);
    expect(service.create(inquiry, "client-b")).toBe(true);
    // Another visitor behind the same shared address (e.g. a Cloudflare edge) is not blocked.
    expect(service.create({ ...inquiry, email: "someone-else@example.com" }, "client-a")).toBe(true);
    const latest = service.list().find(row => row.email === "noa@example.com");
    expect(latest).toMatchObject({ kind: "join", name: "נועה" });
    expect(JSON.parse(latest!.details)).toEqual({ community: "any" });
    expect(service.openCount()).toBe(INQUIRIES_PER_HOUR + 2);
    service.setHandled(latest!.id, true);
    expect(service.openCount()).toBe(INQUIRIES_PER_HOUR + 1);
  });
});
