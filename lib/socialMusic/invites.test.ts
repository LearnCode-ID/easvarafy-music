import { test } from "node:test";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import decode from "jsqr";
import { parsePartyInvite, formatPartyCode } from "./invites";
const origin = "https://easvarafy-music.vercel.app";
const code = "ab".repeat(32);
const short = "ABCDEF1234567890";
test("party accepts only canonical HTTPS invites and strictly sized capabilities", () => {
  assert.deepEqual(parsePartyInvite(`${origin}/party?code=${code}`, origin), {
    kind: "link",
    code,
  });
  assert.deepEqual(parsePartyInvite(code.toUpperCase(), origin), {
    kind: "link",
    code,
  });
  assert.deepEqual(parsePartyInvite("abcd-ef12 3456 7890", origin), {
    kind: "short",
    code: short,
  });
  assert.deepEqual(
    parsePartyInvite(`${origin}/party/?invite=${short.toLowerCase()}`, origin),
    { kind: "short", code: short }
  );
  assert.equal(formatPartyCode(short), "ABCD EF12 3456 7890");
  for (const raw of [
    "",
    "javascript:alert(1)",
    `${origin}/profile?code=${code}`,
    `${origin}.evil.test/party?code=${code}`,
    `http://easvarafy-music.vercel.app/party?code=${code}`,
    `https://user@easvarafy-music.vercel.app/party?code=${code}`,
    `${origin}:444/party?code=${code}`,
    `${origin}/party?invite=1234`,
    code + "a",
    "g".repeat(16),
  ])
    assert.equal(parsePartyInvite(raw, origin), null, raw);
});
test("generated on-device QR roundtrips through the actual scanner decoder", () => {
  for (const url of [
    `${origin}/party?code=${code}`,
    `${origin}/party?invite=${short}`,
  ]) {
    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    const margin = 4,
      scale = 6,
      size = (qr.modules.size + margin * 2) * scale;
    const data = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const qx = Math.floor(x / scale) - margin,
          qy = Math.floor(y / scale) - margin;
        const dark =
          qx >= 0 &&
          qy >= 0 &&
          qx < qr.modules.size &&
          qy < qr.modules.size &&
          qr.modules.get(qy, qx);
        const i = (y * size + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = dark ? 8 : 255;
        data[i + 3] = 255;
      }
    assert.equal(decode(data, size, size)?.data, url);
  }
});
