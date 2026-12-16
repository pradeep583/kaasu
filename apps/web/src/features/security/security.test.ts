import { describe, expect, it, afterEach } from "vitest";
import { formatINR, maskText, setAmountsHidden } from "@fin/shared";
import { checkPin, createLock, shouldAutoLock, validPin, askBiometric, biometricAvailable, enrolBiometric } from "./lock";

describe("app lock", () => {
  it("accepts only 4 to 8 digits", () => {
    expect(["1234", "12345678"].map(validPin)).toEqual([true, true]);
    expect(["123", "123456789", "12a4", ""].map(validPin)).toEqual([false, false, false, false]);
  });
  it("never stores the PIN itself and only matches the right one", async () => {
    const c = await createLock("4821", 5);
    expect(JSON.stringify(c)).not.toContain("4821");
    expect(await checkPin("4821", c)).toBe(true);
    expect(await checkPin("4822", c)).toBe(false);
  });
  it("salts each lock differently", async () => {
    expect((await createLock("4821", 5)).hash).not.toBe((await createLock("4821", 5)).hash);
  });
  it("locks after the idle time, not before", () => {
    expect(shouldAutoLock(0, 5 * 60_000 - 1, 5)).toBe(false);
    expect(shouldAutoLock(0, 5 * 60_000, 5)).toBe(true);
  });
});

describe("privacy mode", () => {
  afterEach(() => setAmountsHidden(false));
  it("hides formatted amounts and amounts inside sentences", () => {
    setAmountsHidden(true);
    expect(formatINR(-123456)).toBe("₹••••");
    expect(maskText("You spent ₹2,409.50 against ₹1,200, 21 days left.")).toBe("You spent ₹•••• against ₹••••, 21 days left.");
  });
  it("leaves everything alone when off", () => {
    expect(maskText("₹5")).toBe("₹5");
    expect(formatINR(500)).toBe("₹5");
  });
});

describe("fingerprint unlock in the phone app", () => {
  const withPhone = (verify: () => Promise<void>) => {
    (globalThis as Record<string, unknown>).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { NativeBiometric: { isAvailable: async () => ({ isAvailable: true }), verifyIdentity: verify } },
    };
  };
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).Capacitor;
  });

  it("unlocks only when Android verifies the person", async () => {
    withPhone(async () => {});
    expect(await biometricAvailable()).toBe(true);
    expect(await enrolBiometric("u1", "a@b.c")).toBe("android");
    expect(await askBiometric("android")).toBe(true);
  });

  it("stays locked, and sets nothing up, when they cancel or fail", async () => {
    withPhone(async () => { throw new Error("cancelled"); });
    expect(await askBiometric("android")).toBe(false);
    await expect(enrolBiometric("u1", "a@b.c")).rejects.toThrow();
  });
});
