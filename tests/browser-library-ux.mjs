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
  videoId: `library-ux-${i}`,
  title: i === 0 ? "Cahaya Senja" : `Melodi Indonesia ${i}`,
  artist: `Artis Indonesia ${i}`,
  artists: [],
  duration: 180,
  type: "SONG",
  provider: "youtube",
  thumbnail: `${base}/__library-fixture-art/${i}.svg`,
}));
await mkdir(".cache", { recursive: true });
try {
  for (const [width, theme] of [
    [320, "dark"],
    [360, "dark"],
    [390, "dark"],
    [1280, "light"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 860 },
      colorScheme: theme,
      reducedMotion: width === 360 ? "reduce" : "no-preference",
      // The offline service worker would fetch artwork outside Playwright's
      // route interception; block it so fixture art routes stay deterministic.
      serviceWorkers: "block",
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
      ({ user, token, exp, songs, theme }) => {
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
            theme,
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
      { user, token, exp, songs, theme }
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    let failedSave = false,
      saveCalls = 0,
      deleteCalls = 0;
    const rows = [
      {
        id: "test-playlist",
        user_id: owner,
        name: "Dian_playlist",
        description: "Playlist fixture",
        tracks: songs.slice(0, 5),
        tags: [],
        is_public: false,
        version: 1,
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-11-01T00:00:00Z",
      },
    ];
    await page.route("**/__library-fixture-art/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><path fill="${
          ["#5449a0", "#9d5566", "#326964", "#ab7455"][
            Number(new URL(route.request().url()).pathname.match(/\d+/)[0]) % 4
          ]
        }" d="M0 0h400v400H0z"/><circle fill="#d9ddbf" cx="200" cy="150" r="65"/><path fill="#263d44" d="M80 400v-90a120 120 0 01240 0v90"/></svg>`,
      })
    );
    await page.route("**/fixture.supabase.co/**", async (route) => {
      const url = route.request().url(),
        method = route.request().method();
      const reply = (json) => route.fulfill({ json });
      if (url.includes("/auth/v1/user")) return reply(user);
      if (url.includes("/rest/v1/profiles"))
        return reply([
          { ...user, name: "Pendengar", role: "admin", is_banned: false },
        ]);
      if (url.includes("/rpc/save_user_playlist")) {
        saveCalls++;
        if (failedSave)
          return route.fulfill({
            status: 503,
            json: { message: "Fixture save unavailable" },
          });
        const pl = route.request().postDataJSON().p_playlist;
        const row = {
          id: pl.id,
          user_id: owner,
          name: pl.name,
          description: pl.description,
          tracks: pl.tracks,
          tags: pl.tags || [],
          version: 1,
          is_public: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        rows.unshift(row);
        return reply(row);
      }
      if (url.includes("/user_playlists")) {
        if (method === "DELETE") {
          deleteCalls++;
          return route.fulfill({ status: 204, body: "" });
        }
        return reply(rows);
      }
      if (url.includes("/user_liked_tracks"))
        return reply(
          songs
            .slice(0, 2)
            .map((track) => ({ track, liked_at: "2026-11-01T00:00:00Z" }))
        );
      if (url.includes("/get_recommendation_taste"))
        return reply({ enabled: true, epoch: 0, events: [] });
      return reply([]);
    });
    await page.route("**/api/music/**", (route) =>
      new URL(route.request().url()).pathname.endsWith("/detail")
        ? route.fulfill({
            json: {
              title: "Playlist impor fixture",
              tracks: songs.slice(0, 3),
            },
          })
        : route.fulfill({
            json: {
              shelves: [],
              tracks: [],
              results: [],
              candidates: [],
              lines: [],
            },
          })
    );
    await page.goto(`${base}/library`, { waitUntil: "domcontentloaded" });
    const library = page.getByTestId("library-view");
    await library
      .getByRole("heading", { name: "Pustaka", exact: true })
      .waitFor();
    await library.getByText("Dian_playlist", { exact: true }).waitFor();
    const categories = library.getByRole("tablist", {
      name: "Kategori pustaka",
    });
    assert.equal(await categories.getByRole("tab").count(), 6);
    await categories
      .getByRole("tab", { name: "Semua", exact: true, selected: true })
      .waitFor();
    assert.equal(
      await library
        .locator(".library-item-art [data-testid=playlist-cover-mosaic]")
        .getAttribute("data-count"),
      "4"
    );
    for (const label of [
      "Disukai",
      "Diunduh",
      "Tersimpan di cache",
      "Di ponsel",
      "Top 50 kamu",
      "Diunggah",
    ])
      await library.getByRole("button", { name: label, exact: true }).waitFor();
    assert.equal(
      await library.locator(".library-create-fab").evaluate((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        );
      }),
      true,
      "FAB clear of dock"
    );
    await library
      .getByRole("button", { name: "Tampilan daftar", exact: true })
      .click();
    assert.equal(await library.locator(".library-items-list").count(), 1);
    await library
      .getByRole("button", { name: "Tampilan grid", exact: true })
      .click();
    await library
      .getByRole("button", { name: "Cari di pustaka", exact: true })
      .click();
    await library
      .getByRole("textbox", { name: "Cari di pustaka", exact: true })
      .fill("tidak-ada");
    await library
      .getByRole("heading", { name: "Tidak ada hasil", exact: true })
      .waitFor();
    await library
      .getByRole("img", { name: "Logo Easvarafy", exact: true })
      .waitFor();
    await library
      .getByRole("button", { name: "Tutup pencarian", exact: true })
      .click();
    await page.waitForFunction(() => {
      const images = Array.from(
        document.querySelectorAll(".library-item-art img")
      );
      return (
        images.length === 4 &&
        images.every(
          (img) =>
            img.complete &&
            img.naturalWidth > 0 &&
            getComputedStyle(img).opacity === "1"
        )
      );
    });
    await page.screenshot({ path: `.cache/library-ux-overview-${width}.png` });
    // Keyboard tabs, actual song filters, search and playback keep using existing data.
    await categories.getByRole("tab", { name: "Semua", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await categories
      .getByRole("tab", { name: "Playlist", exact: true, selected: true })
      .waitFor();
    await categories.getByRole("tab", { name: "Lagu", exact: true }).click();
    await library.locator(".library-track-row").nth(1).waitFor();
    assert.equal(await library.locator(".library-track-row").count(), 2);
    await library
      .getByRole("group", { name: "Sumber lagu" })
      .getByRole("button", { name: "Pustaka", exact: true })
      .click();
    assert.equal(await library.locator(".library-track-row").count(), 5);
    await library
      .getByRole("group", { name: "Sumber lagu" })
      .getByRole("button", { name: "Disukai", exact: true })
      .click();
    await library
      .getByLabel("Urutkan pustaka", { exact: true })
      .selectOption("title");
    assert.match(
      await library.locator(".library-track-row strong").first().innerText(),
      /Cahaya/
    );
    await library
      .getByRole("button", { name: "Balik urutan", exact: true })
      .click();
    assert.match(
      await library.locator(".library-track-row strong").first().innerText(),
      /Melodi/
    );
    await page.screenshot({ path: `.cache/library-ux-songs-${width}.png` });
    for (const [tab, title] of [
      ["Artis", "Belum ada artis"],
      ["Album", "Belum ada album"],
      ["Podcast", "Belum ada podcast"],
    ]) {
      await categories.getByRole("tab", { name: tab, exact: true }).click();
      await library
        .getByRole("heading", { name: title, exact: true })
        .waitFor();
      const logo = library.getByRole("img", {
        name: "Logo Easvarafy",
        exact: true,
      });
      assert.equal(await logo.getAttribute("src"), "/favicon.svg");
      await page.waitForFunction(() => {
        const img = document.querySelector(".library-brand-empty img");
        return img?.complete && img.naturalWidth > 0;
      });
    }
    await page.screenshot({ path: `.cache/library-ux-empty-${width}.png` });
    await categories.getByRole("tab", { name: "Semua", exact: true }).click();
    await library.getByRole("button", { name: "Disukai", exact: true }).click();
    await library
      .getByRole("heading", { name: "Disukai", exact: true })
      .waitFor();
    assert.equal(await library.locator(".library-collection-hero").count(), 1);
    await library.locator(".library-hero-art img").waitFor();
    await page.waitForFunction(() => {
      const img = document.querySelector(".library-hero-art img");
      return (
        img?.complete &&
        img.naturalWidth > 0 &&
        getComputedStyle(img).opacity === "1"
      );
    });
    await page.screenshot({ path: `.cache/library-ux-liked-${width}.png` });
    await library.getByRole("button", { name: "Putar", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Open Now Playing for Cahaya Senja",
        exact: true,
      })
      .filter({ visible: true })
      .waitFor();
    await library
      .getByRole("button", { name: "Kembali ke pustaka", exact: true })
      .click();
    await library
      .getByRole("button", { name: "Top 50 kamu", exact: true })
      .click();
    await library
      .getByRole("heading", { name: "Top 50 kamu", exact: true })
      .waitFor();
    assert.ok((await library.locator(".library-track-rank").count()) >= 3);
    await page.screenshot({ path: `.cache/library-ux-top-${width}.png` });
    await library
      .getByRole("button", { name: "Kembali ke pustaka", exact: true })
      .click();
    await library
      .getByRole("button", { name: "Diunggah", exact: true })
      .click();
    await library.getByText(/Unggah file audio belum tersedia/).waitFor();
    await library
      .getByRole("button", { name: "Kembali ke pustaka", exact: true })
      .click();
    await library
      .getByRole("button", { name: "Tersimpan di cache", exact: true })
      .click();
    await library
      .getByRole("heading", {
        name: "Cache bukan koleksi offline",
        exact: true,
      })
      .waitFor();
    await library
      .getByRole("button", { name: "Lihat unduhan", exact: true })
      .click();
    await library.getByTestId("offline-downloads-section").waitFor();
    await library
      .getByRole("button", { name: "Kembali ke pustaka", exact: true })
      .click();
    // Open create/import sheet above an active mini player. Failed persistence must not close it.
    await library
      .getByRole("button", { name: "Buat atau impor playlist", exact: true })
      .click();
    const sheet = page.getByRole("dialog", {
      name: "Tambahkan ke pustaka",
      exact: true,
    });
    await sheet.waitFor();
    await sheet
      .getByRole("textbox", { name: "Buat playlist", exact: true })
      .fill("Playlist baru fixture");
    failedSave = true;
    await sheet
      .getByRole("button", { name: "Buat playlist", exact: true })
      .click();
    await sheet
      .getByRole("button", {
        name: "Buat playlist",
        exact: true,
        disabled: false,
      })
      .waitFor();
    assert.equal(saveCalls, 1);
    assert.ok(await sheet.isVisible());
    assert.equal(
      await library.getByText("Playlist baru fixture", { exact: true }).count(),
      0
    );
    failedSave = false;
    await sheet
      .getByRole("button", { name: "Buat playlist", exact: true })
      .click();
    await sheet.waitFor({ state: "hidden" });
    await library.getByText("Playlist baru fixture", { exact: true }).waitFor();
    assert.equal(saveCalls, 2);
    const openMenu = library.getByRole("button", {
      name: "Menu playlist Dian_playlist",
      exact: true,
    });
    await openMenu.click();
    const menu = page.getByRole("dialog", {
      name: "Dian_playlist",
      exact: true,
    });
    await menu
      .getByRole("button", { name: "Hapus playlist", exact: true })
      .click();
    await menu.getByText(/Tindakan ini tidak dapat dibatalkan/).waitFor();
    assert.equal(deleteCalls, 0, "deletion requires explicit confirmation");
    await menu.getByRole("button", { name: "Batal", exact: true }).click();
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    await library
      .getByRole("button", { name: "Buat atau impor playlist", exact: true })
      .click();
    await sheet
      .getByRole("textbox", { name: "Impor playlist", exact: true })
      .fill("https://music.youtube.com/playlist?list=fixture-owned");
    await sheet
      .getByRole("button", { name: "Impor playlist", exact: true })
      .click();
    await sheet.waitFor({ state: "hidden" });
    await library
      .getByText("Playlist impor fixture", { exact: true })
      .waitFor();
    assert.equal(saveCalls, 3, "import still uses the authenticated save RPC");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    );
    for (const e of await library.locator("button:visible").all()) {
      const rect = await e.boundingBox();
      assert.ok(
        rect.width >= 43.5 && rect.height >= 43.5,
        `44px target ${await e.innerText()} at ${width}: ${JSON.stringify(
          rect
        )}`
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      `PASS Library UX ${width}px ${theme}: reference categories/collections, real grid/mosaic/list/search/sort, Easvarafy empty branding, liked/top hero/playback, offline honesty, create failure/success and delete confirmation`
    );
    await context.close();
  }
} finally {
  await browser.close();
}
