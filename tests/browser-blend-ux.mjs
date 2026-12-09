import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.UI_TEST_BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const userId = "11111111-1111-4111-8111-111111111111";
const id = "44444444-4444-4444-8444-444444444444";
const code = "a".repeat(32);
try {
  for (const width of [360, 390, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      reducedMotion: "reduce",
      colorScheme: "dark",
    });
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const user = {
      id: userId,
      email: "fixture@example.invalid",
      role: "authenticated",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-11-01T00:00:00Z",
    };
    const token = `header.${Buffer.from(
      JSON.stringify({
        sub: userId,
        aud: "authenticated",
        role: "authenticated",
        exp,
      })
    ).toString("base64url")}.fixture`;
    await context.addInitScript(
      ({ user, token, exp }) => {
        localStorage.setItem(
          "sb-fixture-auth-token",
          JSON.stringify({
            access_token: token,
            refresh_token: "fixture",
            expires_at: exp,
            expires_in: 3600,
            token_type: "bearer",
            user,
          })
        );
        localStorage.setItem(
          "sonora_settings_v1",
          JSON.stringify({
            theme: "dark",
            pureBlack: false,
            dynamicColor: false,
          })
        );
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: async (payload) => {
            window.__shares = [
              ...(window.__shares || []),
              {
                url: payload.url,
                files: payload.files?.map((file) => ({
                  name: file.name,
                  type: file.type,
                  size: file.size,
                })),
              },
            ];
          },
        });
        Object.defineProperty(navigator, "canShare", {
          configurable: true,
          value: () => true,
        });
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            readText: async () => {
              if (window.__denyClipboard) throw new Error("denied");
              return window.__clipboardText || "";
            },
            writeText: async (text) => {
              window.__copied = text;
            },
          },
        });
      },
      { user, token, exp }
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let creates = 0;
    let joins = 0;
    let expired = true;
    let failCreate = true;
    let failRead = false;
    const blend = {
      id,
      creator_id: userId,
      partner_id: null,
      invite_code: code,
      invite_expires_at: "2099-12-31T00:00:00Z",
      status: "active",
      tracks: [
        {
          videoId: "blend-fixture",
          title: "Lagu Blend",
          artist: "Artis",
          artists: [],
          duration: 180,
          type: "SONG",
          provider: "youtube",
          thumbnail: "",
          tasteOwnerIds: [],
        },
      ],
      last_refreshed_at: "2026-11-27T00:00:00Z",
      match_percent: 0,
      shared_artists: [],
      version: 1,
      created_at: "2026-11-27T00:00:00Z",
      updated_at: "2026-11-27T00:00:00Z",
    };
    await page.route("**/fixture.supabase.co/**", async (route) => {
      const url = route.request().url();
      if (url.includes("/auth/v1/user")) return route.fulfill({ json: user });
      if (url.includes("/rest/v1/profiles"))
        return route.fulfill({
          json: [{ ...user, name: "Test", role: "admin", is_banned: false }],
        });
      if (url.includes("/rpc/join_blend")) {
        joins++;
        await new Promise((r) => setTimeout(r, 600));
        return expired
          ? route.fulfill({
              status: 400,
              json: {
                message:
                  "Undangan tidak valid, sudah dipakai, atau kedaluwarsa",
              },
            })
          : route.fulfill({ json: id });
      }
      if (url.includes("/rpc/get_notification_inbox"))
        return route.fulfill({
          json: [1, 2].map((i) => ({
            id: `notification-${i}`,
            title: "Pengumuman",
            body: "Informasi",
            category: "music",
            image_url: null,
            action_url: null,
            created_at: "2026-11-01T00:00:00Z",
            read_at: null,
          })),
        });
      if (url.includes("/rpc/create_blend_invite")) {
        creates++;
        await new Promise((r) => setTimeout(r, 600));
        return failCreate
          ? route.fulfill({
              status: 500,
              json: { message: "Undangan belum tersimpan." },
            })
          : route.fulfill({ json: id });
      }
      if (url.includes("/rest/v1/blend_playlists")) {
        if (url.includes("id=eq."))
          return failRead
            ? route.fulfill({
                status: 500,
                json: { message: "Read unavailable" },
              })
            : route.fulfill({ json: blend });
        return route.fulfill({ json: [blend] });
      }
      return route.fulfill({ json: [] });
    });
    await page.route("**/api/music/**", (route) =>
      route.fulfill({
        json: {
          shelves: [],
          tracks: [],
          results: [],
          quickPickCandidates: [],
          trendingTracks: [],
        },
      })
    );
    await page.route("**/api/app/version", (route) =>
      route.fulfill({
        json: { latestVersion: "1.1.0", latestBuild: 34, forceUpdate: false },
      })
    );
    // Nav restructure: the mobile top bar is gone, so the leaderboard action
    // lives in Home's section heading — assert it there. (Settings left Home
    // entirely; mobile reaches it through the profile hub — see login-security.)
    if (width < 1024) {
      await page.goto(base, { waitUntil: "networkidle" });
      for (const label of ["Top Pendengar Bulan Ini"]) {
        const b = page.getByRole("button", { name: label, exact: true });
        assert.ok(await b.getAttribute("title"));
        const r = await b.boundingBox();
        assert.ok(r.width >= 44 && r.height >= 44, `${label} 44px target`);
      }
    }
    await page.goto(`${base}/library?tab=blend`, { waitUntil: "networkidle" });
    const hub = page.locator(".blend-hub");
    await hub.getByRole("heading", { name: "Blend bersama teman" }).waitFor();
    const create = hub.getByRole("button", {
      name: "Buat Undangan Blend",
      exact: true,
    });
    const join = hub.getByRole("button", {
      name: "Terima undangan",
      exact: true,
    });
    const input = hub.getByRole("textbox", {
      name: "Kode atau URL undangan Blend",
    });
    assert.equal(
      await input.getAttribute("placeholder"),
      "Tempel kode undangan"
    );
    assert.equal(await create.getAttribute("aria-disabled"), "true");
    assert.equal(await join.getAttribute("aria-disabled"), "true");
    await create.evaluate((e) => e.click());
    await join.evaluate((e) => e.click());
    assert.equal(creates, 0);
    assert.equal(joins, 0);
    await hub.getByRole("button", { name: /Selengkapnya/ }).click();
    const consentDialog = page.getByRole("dialog", {
      name: "Persetujuan Blend",
      exact: true,
    });
    await consentDialog.waitFor();
    assert.equal(
      await consentDialog.getAttribute("data-presentation"),
      "bottom-sheet"
    );
    assert.ok((await consentDialog.innerText()).includes("termasuk privat"));
    await page.keyboard.press("Escape");
    assert.ok(
      await hub
        .getByRole("button", { name: /Selengkapnya/ })
        .evaluate((e) => e === document.activeElement),
      "focus restored after sheet"
    );
    await hub.locator(".blend-consent-row").click();
    assert.equal(await hub.getByRole("checkbox").isChecked(), true);
    await hub.getByRole("checkbox").focus();
    await page.keyboard.press("Space");
    assert.equal(await hub.getByRole("checkbox").isChecked(), false);
    await page.keyboard.press("Space");
    await create.click();
    await hub
      .getByRole("button", { name: "Membuat undangan…", exact: true })
      .waitFor();
    await hub
      .getByRole("alert")
      .filter({ hasText: "Undangan belum tersimpan" })
      .waitFor();
    assert.equal(creates, 1);
    // Clipboard success, empty and denied paths never submit or auto-join.
    const paste = hub.getByRole("button", {
      name: "Tempel kode dari clipboard",
    });
    await page.evaluate((code) => (window.__clipboardText = code), code);
    await paste.click();
    assert.equal(await input.inputValue(), code);
    assert.equal(joins, 0);
    await page.evaluate(() => (window.__denyClipboard = true));
    await paste.click();
    await hub
      .getByRole("status")
      .filter({ hasText: /Clipboard tidak dapat/ })
      .waitFor();
    assert.equal(await input.inputValue(), code);
    await input.fill("salah");
    await join.click();
    await hub
      .getByRole("alert")
      .filter({ hasText: "Kode tidak valid." })
      .waitFor();
    assert.equal(joins, 0);
    assert.equal(await input.getAttribute("aria-invalid"), "true");
    await input.fill(code);
    // Layout and contrast are tested against actual computed dark-theme colors.
    const geometry = await hub.evaluate((h) => {
      const input = h.querySelector(".blend-code-field input");
      const join = h.querySelector(".blend-join-flow button[type=submit]");
      const a = input.getBoundingClientRect(),
        b = join.getBoundingClientRect();
      const canvas = document.createElement("canvas").getContext("2d");
      canvas.font = getComputedStyle(input).font;
      const style = getComputedStyle(input);
      const fits =
        canvas.measureText(input.placeholder).width <=
        a.width -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight);
      const lum = (c) => {
        const v = c
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((x) => {
            x /= 255;
            return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
      };
      const tests = [
        [".blend-helper", "--m3-surface"],
        [".blend-invite-disclosure", "--m3-surface"],
        [".blend-action-primary", "--m3-primary"],
      ];
      const contrast = tests.map(([sel, bg]) => {
        const e = h.querySelector(sel),
          cs = getComputedStyle(e);
        const probe = document.createElement("span");
        probe.style.color = `var(${bg})`;
        e.append(probe);
        const l1 = lum(cs.color),
          l2 = lum(getComputedStyle(probe).color);
        probe.remove();
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      });
      return {
        fits,
        below: b.top >= a.bottom,
        full: Math.abs(a.width - b.width) <= 2.1,
        contrast,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    assert.equal(geometry.fits, true, "placeholder fits without clipping");
    assert.equal(geometry.below, true);
    assert.equal(geometry.full, true);
    assert.equal(geometry.overflow, false);
    assert.ok(
      geometry.contrast.every((x) => x >= 4.5),
      JSON.stringify(geometry.contrast)
    );
    for (const button of await hub.getByRole("button").all()) {
      const r = await button.boundingBox();
      assert.ok(r.width >= 44 && r.height >= 44, "44px button targets");
    }
    // Desktop keeps its sidebar entries visible here; the mobile equivalents
    // were asserted on Home before the blend hub loaded.
    for (const label of width < 1024
      ? []
      : ["Top Pendengar", "Pengaturan"]) {
      const b = page.getByRole("button", { name: label, exact: true });
      assert.ok(await b.getAttribute("title"));
      const r = await b.boundingBox();
      assert.ok(r.width >= 44 && r.height >= 44);
    }
    const bell = width < 1024
      ? page.locator('[data-testid^="notification-bell-dock"]').first()
      : page.getByTestId("notification-bell-sidebar");
    await page.waitForFunction(() =>
      [...document.querySelectorAll("[data-testid^=notification-bell]")].some(
        (e) => e.getAttribute("aria-label")?.includes("2 notifikasi baru")
      )
    );
    assert.ok(
      (await bell.getAttribute("aria-label")).includes("2 notifikasi baru")
    );
    await input.focus();
    await page.keyboard.press("Tab");
    assert.ok(await paste.evaluate((e) => e === document.activeElement));
    await page.keyboard.press("Tab");
    assert.ok(await join.evaluate((e) => e === document.activeElement));
    assert.ok(
      await join.evaluate(
        (e) => parseFloat(getComputedStyle(e).outlineWidth) >= 2
      ),
      "visible keyboard focus"
    );
    await page.screenshot({
      path: `.cache/blend-ux-${width}.png`,
      fullPage: true,
    });
    await join.click();
    await page
      .getByRole("button", { name: "Menerima undangan…", exact: true })
      .waitFor();
    await page
      .getByRole("alert")
      .filter({ hasText: /Minta undangan baru/ })
      .waitFor();
    const initialJoins = joins;
    assert.ok(initialJoins >= 1); // React StrictMode may replay the existing idempotent join effect in dev.
    expired = false;
    await page.getByRole("button", { name: "Coba lagi", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("id") === id);
    assert.equal(joins, initialJoins + 1);
    // Use the real player state + fixed navigation, with no live music persistence.
    await page
      .getByRole("button", { name: "Play", exact: true })
      .first()
      .click({ timeout: 6000 })
      .catch(async (e) => {
        console.error(
          page.url(),
          await page.locator("body").innerText(),
          errors
        );
        throw e;
      });
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByTestId("library-tab-blend").click();
    await page.locator(".blend-hub").waitFor();
    const last = page
      .locator(".blend-list-card")
      .last()
      .getByRole("button")
      .first();
    await last.scrollIntoViewIfNeeded();
    assert.ok(
      await last.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        );
      }),
      "last card remains reachable above player/nav"
    );
    await page.screenshot({
      path: `.cache/blend-player-clearance-${width}.png`,
    });
    assert.deepEqual(errors, []);
    console.log(
      `PASS Blend UX ${width}px dark: consent sheet/focus/targets, full-width code/paste, disabled helpers/loading/errors/expiry, header labels, contrast and player clearance`
    );
    await context.close();
  }
} finally {
  await browser.close();
}
