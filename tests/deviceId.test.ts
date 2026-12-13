import { beforeEach, describe, expect, it } from "vitest";

/**
 * Device-cookie signing.
 *
 * The signature has one narrow job: stop a client from *choosing* its own
 * device id. Without it, an abuser sends a fresh random `__ld_did` on every
 * request and gets unlimited quota with no effort — easier than clearing
 * cookies. These tests pin that property and the fail-closed behaviour around
 * it.
 *
 * Imported dynamically inside each test because the module reads
 * DEVICE_ID_SECRET at call time and the suite varies it.
 */

const VALID_SECRET = "a".repeat(48);

async function loadModule() {
  // Fresh import so no state is carried between cases.
  return import("@/lib/auth/device-id");
}

describe("device id — signing and verification", () => {
  beforeEach(() => {
    process.env.DEVICE_ID_SECRET = VALID_SECRET;
  });

  it("round-trips a freshly minted id", async () => {
    const { createDeviceId, readDeviceId } = await loadModule();
    const cookie = (await createDeviceId());
    expect(cookie).toBeTruthy();
    expect(await readDeviceId(cookie)).toBeTruthy();
  });

  it("issues a different id each time", async () => {
    const { createDeviceId } = await loadModule();
    expect(await createDeviceId()).not.toBe(await createDeviceId());
  });

  it("rejects a client-chosen id with no signature", async () => {
    const { readDeviceId } = await loadModule();
    // The attack this exists to stop.
    expect(await readDeviceId("attacker-chosen-value")).toBeNull();
  });

  it("rejects a tampered payload", async () => {
    const { createDeviceId, readDeviceId } = await loadModule();
    const cookie = (await createDeviceId())!;
    const [, signature] = cookie.split(".");
    expect(await readDeviceId(`tampered.${signature}`)).toBeNull();
  });

  it("rejects a tampered signature", async () => {
    const { createDeviceId, readDeviceId } = await loadModule();
    const cookie = (await createDeviceId())!;
    const [id] = cookie.split(".");
    expect(await readDeviceId(`${id}.badsignature`)).toBeNull();
  });

  it("rejects malformed and empty values", async () => {
    const { readDeviceId } = await loadModule();
    for (const value of ["", ".", "abc.", ".abc", "nodot", null, undefined]) {
      expect(await readDeviceId(value as string)).toBeNull();
    }
  });
});

describe("device id — secret handling", () => {
  it("is disabled when the secret is unset", async () => {
    delete process.env.DEVICE_ID_SECRET;
    const { createDeviceId, isDeviceTrackingConfigured } = await loadModule();
    expect(isDeviceTrackingConfigured()).toBe(false);
    // Disabled rather than falling back to an unsigned cookie: an unsigned
    // identifier looks like a control while being client-chosen.
    expect(await createDeviceId()).toBeNull();
  });

  it("treats a short secret as unset", async () => {
    process.env.DEVICE_ID_SECRET = "tooshort";
    const { isDeviceTrackingConfigured, createDeviceId } = await loadModule();
    expect(isDeviceTrackingConfigured()).toBe(false);
    expect(await createDeviceId()).toBeNull();
  });

  it("does not honour a cookie signed with a different secret", async () => {
    process.env.DEVICE_ID_SECRET = VALID_SECRET;
    const first = await loadModule();
    const cookie = (await first.createDeviceId())!;

    // Rotating the secret must invalidate previously issued cookies.
    process.env.DEVICE_ID_SECRET = "b".repeat(48);
    expect(await first.readDeviceId(cookie)).toBeNull();
  });
});

describe("device cookie attributes", () => {
  beforeEach(() => {
    process.env.DEVICE_ID_SECRET = VALID_SECRET;
  });

  it("is httpOnly and lax, and secure in production", async () => {
    const { deviceCookieOptions } = await loadModule();

    const prod = deviceCookieOptions(true);
    // httpOnly: nothing in the browser reads this, so XSS cannot harvest it.
    expect(prod.httpOnly).toBe(true);
    // lax, not strict: the cookie must survive arrival via an external link.
    expect(prod.sameSite).toBe("lax");
    expect(prod.secure).toBe(true);

    // Not secure in dev, or localhost over http would never receive it.
    expect(deviceCookieOptions(false).secure).toBe(false);
  });
});
