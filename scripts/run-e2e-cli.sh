#!/usr/bin/env bash
set -euo pipefail

mkdir -p .playwright-cli

trap 'playwright-cli close >/dev/null 2>&1 || true' EXIT

playwright-cli open --browser=chromium http://localhost:3000/
playwright-cli resize 1440 900

playwright-cli run-code 'async (page) => {
  const base = "http://localhost:3000";
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

  // 1. Health API & CORS rejection
  const healthRes = await page.request.get(base + "/api/health");
  if (healthRes.status() !== 200) throw new Error("Health API failed: " + healthRes.status());
  const healthJson = await healthRes.json();
  if (!healthJson.ok || healthJson.brand !== "Fixia GMS") throw new Error("Unexpected health payload");

  const corsRes = await page.request.get(base + "/api/clubs/public?slug=ironforge", {
    headers: { Origin: "https://untrusted-origin.example" }
  });
  if (corsRes.status() !== 403) throw new Error("Expected 403 CORS block, got " + corsRes.status());

  // 2. Homepage 5-sec headline + Signup DPDP gate
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1", { timeout: 15000 });
  const headline = await page.locator("h1").first().innerText();
  if (!headline.includes("Your gym. Your members.")) throw new Error("Missing homepage headline");

  await page.goto(base + "/signup", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-testid=\"dpdp-consent-checkbox\"]", { timeout: 15000 });

  // 3. Role route guarding (unauthenticated -> /login)
  for (const guarded of ["/owner/dashboard", "/trainer/sessions", "/member/pass", "/super-admin/overview"]) {
    await page.goto(base + guarded, { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 10000 });
  }

  // 4. Onboarding claim code & Owner claim code issuance + Payments queue
  await page.goto(base + "/onboarding?preview=onboarding", { waitUntil: "domcontentloaded" });
  const joinBtn = page.getByRole("button", { name: /join existing gym/i }).first();
  await joinBtn.waitFor({ state: "visible", timeout: 15000 });
  await joinBtn.click();
  await page.waitForSelector("[data-testid=\"member-claim-code-input\"]", { timeout: 15000 });

  await page.goto(base + "/owner/members?preview=owner", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main", { timeout: 15000 });
  const memberLink = page.locator("a[href*=\"/owner/members/\"]").first();
  if (await memberLink.count()) {
    await memberLink.click();
  } else {
    await page.goto(base + "/owner/members/mem_rohan?preview=owner", { waitUntil: "domcontentloaded" });
  }
  await page.waitForSelector("[data-testid=\"issue-member-claim-code-btn\"]", { timeout: 15000 });
  await page.locator("[data-testid=\"issue-member-claim-code-btn\"]").click();
  await page.waitForSelector("[data-testid=\"issued-claim-code-value\"]", { timeout: 10000 });
  const claimCode = (await page.locator("[data-testid=\"issued-claim-code-value\"]").innerText()).trim();
  if (!/^\d{6}$/.test(claimCode)) throw new Error("Expected 6-digit claim code, got: " + claimCode);

  await page.goto(base + "/owner/payments?preview=owner", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main", { timeout: 15000 });

  // 5. Member Pass, Muscle Explorer, DPDP Profile
  await page.goto(base + "/member/muscles?preview=member", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main", { timeout: 15000 });
  await page.goto(base + "/member/profile?preview=member", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-testid=\"dpdp-privacy-panel\"]", { timeout: 15000 });

  // 6. Mobile 390px responsive checks & screenshots
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1", { timeout: 15000 });
  const homeOverflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (homeOverflowPx > 2) throw new Error("Homepage mobile horizontal overflow: " + homeOverflowPx + "px");
  await page.screenshot({ path: ".playwright-cli/s9-v2-mobile-home.png" });

  await page.goto(base + "/owner/dashboard?preview=owner", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main", { timeout: 15000 });
  await page.waitForTimeout(400);
  const ownerOverflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: ".playwright-cli/s9-v2-mobile-owner.png" });

  await page.goto(base + "/member/pass?preview=member", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("main", { timeout: 15000 });
  await page.waitForTimeout(400);
  const memberOverflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: ".playwright-cli/s9-v2-mobile-member.png" });

  if (errors.length > 0) throw new Error("Page errors detected: " + errors.join("; "));

  return {
    ok: true,
    claimCode,
    homeOverflowPx,
    ownerOverflowPx,
    memberOverflowPx,
    pageErrors: errors.length
  };
}'
