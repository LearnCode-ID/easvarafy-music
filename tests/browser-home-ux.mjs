import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

// UI-only authenticated fixtures. No live database writes or external playback.
const base = process.env.UI_TEST_BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const owner = "11111111-1111-4111-8111-111111111111";
const songs = Array.from({ length: 12 }, (_, i) => ({
  videoId: `home-ux-${i}`,
  title: `Lagu dengan judul sangat panjang untuk menguji ellipsis ${i}`,
  artist: `Artis Indonesia ${i}`,
  artists: [],
  duration: 180,
  type: "SONG",
  provider: "youtube",
  thumbnail: "",
}));
await mkdir(".cache", { recursive: true });
try {
  for (const width of [360, 390, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 860 },
      colorScheme: "dark",
      reducedMotion: width === 360 ? "reduce" : "no-preference",
    });
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const user = {
      id: owner,
      email: "fixture@example.invalid",
      role: "authenticated",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-11-01T00:00:00Z",
    };
    const token = `header.${Buffer.from(
      JSON.stringify({
        sub: owner,
        role: "authenticated",
        aud: "authenticated",
        exp,
      })
    ).toString("base64url")}.fixture`;
    await context.addInitScript(
      ({ user, token, exp, songs }) => {
        localStorage.setItem(
          "sb-fixture-auth-token",
          JSON.stringify({
            access_token: token,
            refresh_token: "fixture",
            token_type: "bearer",
            expires_at: exp,
            expires_in: 3600,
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
        class Player {
          constructor(el, options) {
            this.options = options;
            this.state = 2;
            this.position = 0;
            window.__fixturePlayer = this;
            queueMicrotask(() => options.events.onReady({ target: this }));
          }
          loadVideoById(id) {
            this.id = id;
            this.position = 0;
          }
          playVideo() {
            this.state = 1;
            this.options.events.onStateChange({ data: 1, target: this });
          }
          pauseVideo() {
            this.state = 2;
            this.options.events.onStateChange({ data: 2, target: this });
          }
          getCurrentTime() {
            return this.position;
          }
          getDuration() {
            return 180;
          }
          getPlayerState() {
            return this.state;
          }
          seekTo(t) {
            this.position = t;
          }
          setVolume() {}
          setPlaybackRate() {}
          unMute() {}
          mute() {}
          destroy() {}
        }

        window.YT = { Player };
        const month = new Date()
          .toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" })
          .slice(0, 7);
        localStorage.setItem(
          `easvarafy:wrapped:welcome:v1:${user.id}:${month}`,
          "seen"
        );
        localStorage.setItem(
          `sonora_play_history_v1:${user.id}`,
          JSON.stringify(
            songs.slice(0, 3).map((track, i) => ({
              track,
              playCount: 3 - i,
              lastPlayedAt: Date.now() - i * 1000,
            }))
          )
        );
      },
      { user, token, exp, songs }
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    let empty = false,
      failed = false;
    await page.route("**/fixture.supabase.co/**", async (route) => {
      const url = route.request().url();
      const reply = (json) => route.fulfill({ json });
      if (url.includes("/auth/v1/user")) return reply(user);
      if (url.includes("/rest/v1/profiles"))
        return reply([
          { ...user, name: "Pendengar", role: "admin", is_banned: false },
        ]);
      if (url.includes("/user_playlists"))
        return reply(
          empty
            ? []
            : Array.from({ length: 7 }, (_, i) => ({
                id: `home-list-${i}`,
                user_id: owner,
                name: `Playlist dengan judul panjang sekali untuk pengujian ${i}`,
                description: "",
                tags: [],
                tracks: songs.slice(0, 5),
                version: 1,
                created_at: "2026-11-01T00:00:00Z",
                updated_at: "2026-11-01T00:00:00Z",
              }))
        );
      if (url.includes("/user_liked_tracks"))
        return reply(
          empty
            ? []
            : songs
                .slice(0, 5)
                .map((track) => ({ track, liked_at: "2026-11-01T00:00:00Z" }))
        );
      if (url.includes("/get_recommendation_taste"))
        return reply({ enabled: true, epoch: 0, events: [] });
      return reply([]);
    });
    await page.route("**/api/music/**", async (route) => {
      const url = new URL(route.request().url());
      if (["/api/music/home", "/api/music/up-next"].includes(url.pathname))
        await gate;
      if (failed && url.pathname === "/api/music/home")
        return route.fulfill({ status: 503, json: { error: "unavailable" } });
      return route.fulfill({
        json: {
          shelves: [],
          trendingTracks: [],
          quickPickCandidates: [],
          tracks: [],
          results: [],
          candidates: empty
            ? []
            : songs.map((track, order) => ({
                track,
                order,
                source: "catalog",
              })),
        },
      });
    });
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("status", { name: "Memuat pintasan musik", exact: true })
      .waitFor();
    await page
      .getByRole("status", { name: "Memuat kartu Wrapped", exact: true })
      .waitFor();
    assert.equal(
      await page.locator(".home-shortcuts-skeleton button").count(),
      0
    );
    release();
    await page.locator(".home-story-cards>a").first().waitFor();
    await page.waitForFunction(
      () => document.querySelectorAll(".home-shortcuts>button").length === 8
    );
    assert.equal(
      await page.locator(".home-avatar").count(),
      0,
      "no duplicate profile shortcut"
    );
    const chips = page.locator(".home-ref-chips");
    if (width < 1024) {
      await page.waitForFunction(
        () =>
          document.querySelector(".home-ref-chips").parentElement.dataset
            .scrollEnd === "true"
      );
      assert.equal(
        await chips.locator("..").getAttribute("data-scroll-start"),
        "false"
      );
      await chips.evaluate((e) => (e.scrollLeft = e.scrollWidth));
      await page.waitForFunction(
        () =>
          document.querySelector(".home-ref-chips").parentElement.dataset
            .scrollStart === "true"
      );
      assert.equal(
        await chips
          .locator("..")
          .evaluate((e) => getComputedStyle(e, "::before").pointerEvents),
        "none"
      );
    }
    for (const item of await chips.getByRole("link").all()) {
      const r = await item.boundingBox();
      assert.ok(r.height >= 44 && r.width >= 44);
      assert.equal(
        await item.evaluate((e) => e.scrollWidth > e.clientWidth),
        false
      );
    }
    const mood = page.locator(".home-mood-chips");
    await mood.getByRole("button", { name: "Olahraga", exact: true }).click();
    await page.waitForFunction(() => {
      const rail = document.querySelector(".home-mood-chips");
      const b = rail.querySelector("[aria-pressed=true]");
      const r = rail.getBoundingClientRect(),
        a = b.getBoundingClientRect();
      return (
        Math.abs(a.x + a.width / 2 - r.x - r.width / 2) < 3 ||
        rail.scrollWidth <= rail.clientWidth
      );
    });
    await mood.getByRole("button", { name: "Semua", exact: true }).click();
    const tiles = page.locator(".home-shortcuts");
    assert.equal(await tiles.locator("small").first().innerText(), "5 lagu");
    if (width < 640)
      assert.equal(
        await tiles.evaluate(
          (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length
        ),
        2
      );
    for (const item of await tiles.getByRole("button").all()) {
      const r = await item.boundingBox();
      assert.ok(r.height >= 48);
    }
    assert.ok(
      await tiles
        .locator("strong")
        .nth(1)
        .evaluate(
          (e) =>
            getComputedStyle(e).textOverflow === "ellipsis" &&
            getComputedStyle(e).whiteSpace === "nowrap" &&
            e.scrollWidth > e.clientWidth
        )
    );
    assert.ok(
      await tiles
        .locator("small")
        .first()
        .evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 12)
    );
    const firstTile = tiles.getByRole("button").first();
    await firstTile.hover();
    await page.mouse.down();
    assert.ok(await firstTile.evaluate((e) => e.matches(":active")));
    await page.mouse.move(0, 0);
    await page.mouse.up();
    const carousel = page.locator(".home-story-cards");
    await carousel.scrollIntoViewIfNeeded();
    const geometry = await carousel.evaluate((e) => {
      const r = e.getBoundingClientRect(),
        a = e.children[0].getBoundingClientRect(),
        b = e.children[1].getBoundingClientRect();
      return {
        width: a.width,
        peek: r.right - b.left - 4,
        snap: getComputedStyle(e).scrollSnapType,
      };
    });
    if (width < 640) {
      assert.ok(
        geometry.width / width >= 0.79 && geometry.width / width <= 0.86,
        JSON.stringify(geometry)
      );
      assert.ok(
        geometry.peek >= 24 && geometry.peek <= 32,
        JSON.stringify(geometry)
      );
    }
    assert.equal(geometry.snap, "x mandatory");
    const dots = page.getByRole("group", {
      name: "Pilih kartu Wrapped",
      exact: true,
    });
    assert.equal(await dots.getByRole("button").count(), 3);
    await dots.getByRole("button", { name: /Lihat kartu 3/ }).click();
    await dots
      .getByRole("button", { name: /Lihat kartu 3/, current: true })
      .waitFor();
    await carousel.evaluate((e) => (e.scrollLeft = 0));
    await dots
      .getByRole("button", { name: /Lihat kartu 1/, current: true })
      .waitFor();
    const heights = await carousel.locator("a>p").evaluateAll((items) =>
      items.map((e) => ({
        height: e.getBoundingClientRect().height,
        size: parseFloat(getComputedStyle(e).fontSize),
        clamp: getComputedStyle(e).webkitLineClamp,
      }))
    );
    assert.equal(new Set(heights.map((x) => x.height)).size, 1);
    assert.ok(heights.every((x) => x.size >= 13 && x.clamp === "2"));
    const cta = page.locator(".home-story-cta");
    assert.ok(
      await cta.evaluate(
        (e) =>
          parseFloat(getComputedStyle(e).fontSize) >= 13 &&
          getComputedStyle(e).borderTopStyle === "solid"
      )
    );
    const contrast = await page.locator(".home-ref-tagline").evaluate((e) => {
      const cs = getComputedStyle(e),
        probe = document.createElement("span");
      probe.style.color = "var(--m3-bg)";
      e.append(probe);
      const lum = (c) => {
        const a = c
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((x) => {
            x /= 255;
            return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
        return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      };
      const a = lum(cs.color),
        b = lum(getComputedStyle(probe).color);
      probe.remove();
      return {
        ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
        font: parseFloat(cs.fontSize),
      };
    });
    assert.ok(contrast.ratio >= 4.5 && contrast.font >= 13);
    await carousel.locator("a").first().focus();
    await page.keyboard.press("Tab");
    assert.ok(
      await carousel
        .locator("a")
        .nth(1)
        .evaluate(
          (e) =>
            document.activeElement === e &&
            parseFloat(getComputedStyle(e).outlineWidth) >= 2
        )
    );
    await dots.getByRole("button").first().click();
    await page.screenshot({ path: `.cache/home-ux-wrapped-${width}.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `.cache/home-ux-top-${width}.png` });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      ),
      "no horizontal page overflow"
    );
    await page.locator(".home-recent-list > div > button").first().click();
    const mini = page
      .getByRole("button", {
        name: `Open Now Playing for ${songs[0].title}`,
        exact: true,
      })
      .filter({ visible: true });
    await mini.waitFor();
    const partyLink = page.locator(".home-party-link");
    await partyLink.evaluate((e) =>
      e.scrollIntoView({ block: "center", behavior: "instant" })
    );
    assert.ok(
      await partyLink.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        );
      }),
      "Home actions stay reachable with mini player and dock present"
    );
    await page.screenshot({ path: `.cache/home-ux-player-${width}.png` });
    // Local favorites navigation still reaches the existing Library tab.
    await firstTile.click();
    await page.waitForURL(
      (u) => u.pathname === "/library" && u.searchParams.get("tab") === "liked"
    );
    // Empty library and failed catalogue remain honest, actionable UI states.
    empty = true;
    failed = true;
    await page.evaluate(
      (owner) => localStorage.removeItem(`sonora_play_history_v1:${owner}`),
      owner
    );
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.getByText(/Belum ada pintasan musik/).waitFor();
    await page
      .locator(".home-overview-error")
      .getByRole("button", { name: "Coba lagi", exact: true })
      .waitFor();
    assert.equal(
      await page.locator(".home-story-cards>a").count(),
      3,
      "Wrapped routes remain available on catalogue failure"
    );
    failed = false;
    await page
      .locator(".home-overview-error")
      .getByRole("button", { name: "Coba lagi", exact: true })
      .click();
    await page.locator(".home-overview-error").waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    console.log(
      `PASS Home UX ${width}px dark: skeleton/empty/error/retry, chip fades/centering, grid ellipsis/targets, Wrapped peek/snap/dots/focus and unchanged favorites route`
    );
    await context.close();
  }
} finally {
  await browser.close();
}
