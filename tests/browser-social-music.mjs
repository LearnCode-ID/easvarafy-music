import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

// Controlled auth/media fixtures only. No live Supabase writes or real audio.
const base = process.env.UI_TEST_BASE_URL || "http://localhost:3000";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const owner = "11111111-1111-4111-8111-111111111111";
const track = (id, title, artist, duration) => ({
  videoId: id,
  title,
  artist,
  duration,
  artists: [],
  provider: "youtube",
  type: "SONG",
  thumbnail: `https://playlist-art.test/${id}.svg`,
});
const songs = [
  track("playlist-b", "Zebra", "Beta", 180),
  track("playlist-a", "Alpha", "Zeta", 120),
  track("playlist-c", "Cloud", "Alpha", 240),
];
const errors = [];
await mkdir(".cache", { recursive: true });
try {
  for (const [width, theme] of [
    [320, "light"],
    [390, "dark"],
    [1280, "light"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    const user = {
      id: owner,
      email: "fixture@example.invalid",
      role: "authenticated",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-11-01T00:00:00Z",
    };
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `${Buffer.from(
      JSON.stringify({ alg: "HS256", typ: "JWT" })
    ).toString("base64url")}.${Buffer.from(
      JSON.stringify({
        sub: owner,
        aud: "authenticated",
        role: "authenticated",
        exp,
      })
    ).toString("base64url")}.fixture`;
    await context.addInitScript(
      ({ user, token, exp, theme, songs }) => {
        localStorage.setItem(
          `sonora_play_history_v1:${user.id}`,
          JSON.stringify(
            songs.map((track, i) => ({
              track,
              playCount: i + 1,
              lastPlayedAt: Date.now() - i * 1000,
            }))
          )
        );
        if (!sessionStorage.getItem("fixture-guest"))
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
        const monthParts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
          month: "2-digit",
        }).formatToParts(new Date());
        const monthKey = `${monthParts.find((p) => p.type === "year").value}-${
          monthParts.find((p) => p.type === "month").value
        }`;
        localStorage.setItem(
          `easvarafy:wrapped:welcome:v1:${user.id}:${monthKey}`,
          "seen"
        );
        localStorage.setItem(
          "sonora_settings_v1",
          JSON.stringify({ theme, pureBlack: false, dynamicColor: true })
        );
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: async (data) => {
            window.__shared = data;
          },
        });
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
        Object.defineProperty(navigator, "hardwareConcurrency", {
          configurable: true,
          value: 8,
        });
        Object.defineProperty(navigator, "deviceMemory", {
          configurable: true,
          value: 8,
        });
        window.androidBridge = { postMessage() {} };
        window.Capacitor = {
          PluginHeaders: [
            {
              name: "App",
              methods: [
                { name: "addListener", rtype: "callback" },
                { name: "removeListener", rtype: "promise" },
                { name: "getLaunchUrl", rtype: "promise" },
                { name: "getInfo", rtype: "promise" },
              ],
            },
          ],
          nativeCallback: () => "fixture-listener",
          nativePromise: async (_plugin, method) =>
            method === "getInfo" ? { version: "1.1.0", build: "34" } : {},
        };
        window.YT = { Player };
      },
      { user, token, exp, theme, songs }
    );
    const page = await context.newPage();
    page.on("pageerror", (error) => {
      errors.push(error.message);
      console.error("BROWSER", error.message);
    });
    let playlist = {
      id: "owned-list",
      user_id: owner,
      name: "Playlist bersama uji",
      description: "",
      tags: [],
      is_public: false,
      version: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      tracks: [songs[0], songs[0], songs[1]],
    };
    const roomId = "22222222-2222-4222-8222-222222222222";
    const code = "a".repeat(64);
    let room = null;
    let issuedCodes = 0;
    let supportsShort = true;
    const shortCode = () => `ABCDEF123456789${issuedCodes}`;
    let archives = [];
    let saves = 0;
    let rejectSave = false;
    const archiveEvents = songs.map((track, i) => ({
      id: `archive-${i}:listen`,
      track,
      kind: "listen",
      seconds: 90,
      at: Date.parse("2026-10-15T00:00:00Z") + i * 60000,
      origin: "explicit",
    }));
    await page.route("**/fixture.supabase.co/**", async (route) => {
      const url = route.request().url();
      const reply = (json) => route.fulfill({ json });
      if (url.includes("/auth/v1/user")) return reply(user);
      if (url.includes("/profiles"))
        return reply([
          {
            id: owner,
            name: "Pendengar Uji",
            role: "user",
            is_banned: false,
            is_public: false,
          },
        ]);
      if (url.includes("/user_playlists")) return reply([playlist]);
      if (url.includes("get_profile_page"))
        return reply({
          status: "ok",
          id: owner,
          name: "Pendengar Uji",
          avatar_url: null,
          streak: { current: 2, longest: 2, active_today: true, days: [] },
        });
      if (url.includes("get_recommendation_taste"))
        return reply({ enabled: true, epoch: 0, events: [] });
      if (url.includes("save_user_playlist")) {
        saves++;
        if (rejectSave)
          return route.fulfill({
            status: 409,
            json: { message: "Konflik fixture: belum tersimpan." },
          });
        const { p_playlist } = route.request().postDataJSON();
        playlist = {
          ...playlist,
          tracks: p_playlist.tracks,
          version: playlist.version + 1,
        };
        return reply(playlist);
      }
      if (url.includes("party_invitation")) {
        const { p_action: a, p_data: d } = route.request().postDataJSON();
        if (!supportsShort)
          return route.fulfill({
            status: 404,
            json: { code: "PGRST202", message: "function does not exist" },
          });
        if (a === "issue") {
          issuedCodes++;
          return reply({ code: shortCode() });
        }
        return reply(
          d.code === shortCode()
            ? { id: roomId }
            : { error: "Kode tidak valid atau kedaluwarsa." }
        );
      }
      if (url.includes("social_music")) {
        const { p_action: a, p_data: d } = route.request().postDataJSON();
        if (a === "collab_list") return reply([]);
        if (a === "collab_get") return reply({ playlist, members: [] });
        if (a === "collab_invite") return reply({ code });
        if (a === "collab_revoke") return reply({ revoked: true });
        if (a === "party_list")
          return reply(
            room ? [{ id: roomId, title: room.title, host_id: owner }] : []
          );
        if (a === "party_create") {
          room = {
            id: roomId,
            title: d.title,
            host_id: owner,
            queue: [...songs],
            track_index: 0,
            position_seconds: 0,
            playing: false,
            revision: 1,
            updated_at: new Date().toISOString(),
            expires_at: "2099-01-01T00:00:00Z",
            ended: false,
            members: [{ id: owner, name: "Pendengar Uji" }],
          };
          return reply({ id: roomId, code });
        }
        if (a === "party_get")
          return reply({ ...room, server_now: new Date().toISOString() });
        if (a === "party_control") {
          room = {
            ...room,
            revision: room.revision + 1,
            track_index: d.index,
            playing: d.playing,
            position_seconds: d.position,
            updated_at: new Date().toISOString(),
          };
          return reply({ saved: true });
        }
        if (a === "party_invite") return reply({ code });
        if (a === "party_join") return reply({ id: roomId });
        if (a === "party_append") {
          room.queue.push(...d.tracks);
          room.revision++;
          return reply({ saved: true });
        }
        if (a === "party_leave") {
          room.ended = true;
          return reply({ left: true });
        }
        if (a === "archive_list") return reply(archives);
        if (a === "archive_save") {
          archives = [
            { month: "2026-10", created_at: new Date().toISOString() },
          ];
          return reply({ saved: true });
        }
        if (a === "archive_get")
          return reply({
            month: d.month,
            events: archiveEvents,
            created_at: new Date().toISOString(),
          });
        if (a === "archive_delete") {
          archives = [];
          return reply({ deleted: true });
        }
      }
      return reply([]);
    });
    await page.route("https://playlist-art.test/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><path fill="#896264" d="M0 0h300v300H0z"/></svg>',
      })
    );
    await page.route("**/api/music/**", (route) =>
      route.fulfill({
        json: { shelves: [], tracks: songs, results: songs, candidates: [] },
      })
    );
    await page.goto(base + "/playlist/owned-list");
    const options = page.getByRole("button", {
      name: "Opsi playlist",
      exact: true,
    });
    await options.click();
    await page
      .getByRole("button", { name: "Rapikan playlist", exact: true })
      .click();
    const cleanup = page.getByRole("dialog", {
      name: "Rapikan playlist",
      exact: true,
    });
    await cleanup.waitFor();
    assert.equal(
      await page.getByRole("dialog").count(),
      1,
      "one bottom sheet only"
    );
    assert.equal(saves, 0);
    assert.equal(await cleanup.getByRole("checkbox").count(), 1);
    assert.equal(await cleanup.getByRole("checkbox").isChecked(), true);
    await cleanup
      .getByRole("button", { name: "Tinjau 1 entri yang dipilih" })
      .click();
    assert.equal(saves, 0);
    rejectSave = true;
    await cleanup
      .getByRole("button", { name: "Konfirmasi hapus 1 entri" })
      .click();
    await cleanup.getByRole("alert").waitFor();
    assert.equal(playlist.tracks.length, 3);
    rejectSave = false;
    await cleanup
      .getByRole("button", { name: "Konfirmasi hapus 1 entri" })
      .click();
    await cleanup.waitFor({ state: "detached" });
    assert.equal(playlist.tracks.length, 2);
    await options.click();
    await page
      .getByRole("button", { name: "Kolaborasi playlist", exact: true })
      .click();
    const collab = page.getByRole("dialog", {
      name: "Playlist kolaboratif",
      exact: true,
    });
    await collab.waitFor();
    await collab
      .getByRole("button", { name: "Buat / perbarui tautan undangan" })
      .click();
    await collab
      .getByLabel("Tautan kolaborasi")
      .waitFor({ timeout: 5000 })
      .catch(async (e) => {
        console.error(await collab.innerText());
        throw e;
      });
    assert.ok(
      (await collab.getByLabel("Tautan kolaborasi").inputValue()).includes(code)
    );
    await collab
      .getByRole("button", { name: "Bagikan undangan", exact: true })
      .click();
    assert.deepEqual(Object.keys(await page.evaluate(() => window.__shared)), [
      "url",
    ]);
    await page.keyboard.press("Escape");
    await page.goto(base + "/");
    await page.locator(".home-shortcuts").waitFor();
    // Saved shortcuts may load before the catalogue-backed Wrapped skeleton settles.
    await page.locator(".home-story-cards>a").nth(2).waitFor();
    assert.equal(await page.locator(".home-story-cards>a").count(), 3);
    assert.equal(await page.locator(".home-recent-list>div").count(), 3);
    assert.equal(
      await page.locator(".home-recent-list strong").first().innerText(),
      "Cloud"
    );
    assert.equal(await page.locator(".home-recent-cards>button").count(), 3);
    assert.equal(
      await page.locator(".home-ref-tagline").innerText(),
      "Musik pilihan, untuk setiap sisi harimu."
    );
    await page.screenshot({
      path: `.cache/redesign-home-${width}.png`,
      fullPage: false,
    });
    await page
      .getByRole("button", { name: "Buka lagu yang disukai", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Disukai", exact: true })
      .waitFor({ timeout: 8000 })
      .catch(async (e) => {
        console.error(page.url(), await page.locator("main").innerText());
        await page.screenshot({ path: ".cache/liked-debug.png" });
        throw e;
      });
    await page.goto(base + "/profile");
    await page.getByTestId("profile-hub").waitFor();
    await page.getByText("hari berturut-turut", { exact: true }).waitFor();
    await page.screenshot({
      path: `.cache/redesign-profile-${width}.png`,
      fullPage: false,
    });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      ),
      "profile no overflow"
    );
    if (width < 1024) {
      const nav = page.getByRole("navigation", { name: "Mobile navigation" });
      assert.equal(
        await nav.getByRole("button", { name: "Explore", exact: true }).count(),
        0
      );
      assert.equal(
        await nav.getByRole("button", { name: "Profil", exact: true }).count(),
        1
      );
    }
    await page.getByRole("link", { name: /Dengar Bersama/ }).click();
    await page
      .getByRole("button", { name: "Buat Dengar Bersama", exact: true })
      .click();
    await page
      .getByRole("button", {
        name: "Buat ruang dari antrean saya",
        exact: true,
      })
      .click();
    await page
      .getByRole("heading", { name: "Dengar Bersama", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "Ikuti pemutaran ruang", exact: true })
      .click();
    assert.notEqual(
      await page.evaluate(() => window.__fixturePlayer?.state),
      1,
      "paused room must not autoplay"
    );
    await page
      .getByRole("button", {
        name: "Berhenti mengikuti pemutaran",
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: "Putar", exact: true }).click();
    await page.waitForFunction(
      () => window.__fixturePlayer?.id === "playlist-b"
    );
    await page
      .getByRole("button", { name: "Undang teman", exact: true })
      .click();
    const invitation = page.getByRole("dialog", {
      name: "Undang teman",
      exact: true,
    });
    await invitation.locator("img.party-qr").waitFor();
    await invitation
      .getByText("ABCD EF12 3456 7891", { exact: true })
      .waitFor();
    let qrBuffer = Buffer.from(
      (await invitation.locator("img.party-qr").getAttribute("src")).split(
        ","
      )[1],
      "base64"
    );
    await invitation
      .getByRole("button", { name: "Bagikan tautan", exact: true })
      .click();
    assert.deepEqual(await page.evaluate(() => window.__shared), {
      url: "https://easvarafy-music.vercel.app/party?invite=ABCDEF1234567891",
    });
    await page.screenshot({
      path: `.cache/redesign-invite-${width}.png`,
      fullPage: false,
    });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Opsi ruang", exact: true }).click();
    await page
      .getByRole("button", { name: "Perbarui undangan", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByText("ABCD EF12 3456 7892", { exact: true })
      .waitFor();
    assert.equal(
      issuedCodes,
      2,
      "rotate must request a fresh code rather than use stale state"
    );
    await page.getByRole("dialog").locator("img.party-qr").waitFor();
    qrBuffer = Buffer.from(
      (
        await page
          .getByRole("dialog")
          .locator("img.party-qr")
          .getAttribute("src")
      ).split(",")[1],
      "base64"
    );
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: `.cache/redesign-party-${width}.png`,
      fullPage: false,
    });
    await page
      .getByRole("button", {
        name: "Berhenti mengikuti pemutaran",
        exact: true,
      })
      .click();
    await page.goto(base + "/party");
    await page
      .getByRole("button", { name: "Gabung dengan kode / QR", exact: true })
      .click();
    await page.getByRole("button", { name: "Pindai QR", exact: true }).click();
    const scanner = page.locator(".party-scanner");
    // Late camera permission resolution after close must stop all media tracks.
    await page.evaluate(() => {
      window.__stopped = 0;
      navigator.mediaDevices.getUserMedia = () =>
        new Promise(
          (resolve) =>
            (window.__resolveCamera = () =>
              resolve({
                getTracks: () => [
                  {
                    stop() {
                      window.__stopped++;
                    },
                  },
                ],
              }))
        );
    });
    await scanner
      .getByRole("button", { name: "Pindai dengan kamera", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Tutup pemindai", exact: true })
      .click();
    await page.evaluate(() => window.__resolveCamera());
    await page.waitForFunction(() => window.__stopped === 1);
    await page.getByRole("button", { name: "Pindai QR", exact: true }).click();
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Denied", "NotAllowedError");
      };
    });
    await scanner
      .getByRole("button", { name: "Pindai dengan kamera", exact: true })
      .click();
    await scanner.getByText(/Izin kamera ditolak/).waitFor();
    await scanner
      .locator("input[type=file]")
      .setInputFiles({
        name: "invite.png",
        mimeType: "image/png",
        buffer: qrBuffer,
      });
    await page
      .getByRole("button", { name: "Konfirmasi bergabung", exact: true })
      .waitFor();
    assert.ok(
      new URL(page.url()).pathname === "/party",
      "decoding alone does not accept invite"
    );
    await page
      .getByRole("button", { name: "Konfirmasi bergabung", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Dengar Bersama", exact: true })
      .waitFor();
    // No migration: original capability QR/link remains a functioning fallback.
    supportsShort = false;
    await page
      .getByRole("button", { name: "Undang teman", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByText(/Kode ringkas belum tersedia/)
      .waitFor();
    assert.equal(
      await page.getByLabel("Tautan Listening Party").inputValue(),
      `https://easvarafy-music.vercel.app/party?code=${code}`
    );
    await page.getByRole("dialog").locator("img.party-qr").waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Bagikan tautan", exact: true })
      .click();
    assert.deepEqual(await page.evaluate(() => window.__shared), {
      url: `https://easvarafy-music.vercel.app/party?code=${code}`,
    });
    await page.keyboard.press("Escape");
    // Guest receives no host controls; joining still requires playback consent.
    room.host_id = "33333333-3333-4333-8333-333333333333";
    room.members.push({ id: room.host_id, name: "Host Uji" });
    await page.goto(base + `/party?code=${code}`);
    await page
      .getByRole("button", { name: "Terima undangan ruang", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Ikuti pemutaran ruang", exact: true })
      .waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Putar", exact: true }).count(),
      0
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Acak", exact: true })
        .isDisabled(),
      true
    );
    await page
      .getByRole("button", { name: "Ikuti pemutaran ruang", exact: true })
      .click();
    await page.getByRole("button", { name: "Tambah", exact: true }).click();
    await page.getByLabel("Cari lagu untuk ditambahkan").fill("Alpha");
    await page
      .getByRole("button", { name: "Tambahkan Alpha", exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".social-track-list [aria-current]")
          .length === 1
    );
    assert.equal(room.queue.length, 4, "guest queue addition persists");
    await page.keyboard.press("Escape");
    room.host_id = owner;
    await page.goto(base + `/party?id=${roomId}`);
    await page.getByRole("button", { name: "Opsi ruang", exact: true }).click();
    await page
      .getByRole("button", { name: "Akhiri ruang", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Konfirmasi keluar", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Buat Dengar Bersama", exact: true })
      .waitFor();
    await page.goto(base + "/wrapped?archive=1");
    await page
      .getByRole("button", { name: "Simpan bulan lalu", exact: true })
      .click();
    await page.getByRole("link", { name: /Oktober 2026/ }).click();
    await page.getByText("Snapshot tersimpan · Oktober 2026").waitFor();
    await page
      .getByRole("button", { name: "Lihat ceritamu", exact: true })
      .click();
    await page.getByTestId("wrapped-experience").waitFor();
    await page.goto(base + "/wrapped?archive=1");
    await page
      .getByRole("button", { name: "Hapus arsip 2026-10", exact: true })
      .click();
    assert.equal(archives.length, 1);
    await page
      .getByRole("button", { name: "Konfirmasi hapus arsip", exact: true })
      .click();
    await page.getByText(/Belum ada arsip tersimpan/).waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      ),
      "no horizontal overflow"
    );
    await context.close();
    console.log(
      `PASS social music ${width}px ${theme}: preview/confirm/error cleanup, collaboration URL-only invite, Home/Profile hub, four tabs, local QR camera lifecycle/image/confirm/rotation/fallback, party host/guest playback/leave, saved archive story/delete`
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
