// Password hashing, authenticator codes, backup codes, password rules and the trusted client IP. Run: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { passwordProblems } from "@/lib/password-policy";
import { hashPassword, verifyPassword } from "./passwords";
import { clientIp } from "./session";
import { newBackupCodes, newTotpSecret, otpauthUri, totpAt, consumeBackupCode, verifyTotp } from "./totp";

describe("passwords", () => {
  it("hash with a random salt and verify only the right password", async () => {
    const a = await hashPassword("Correct horse 42"), b = await hashPassword("Correct horse 42");
    assert.notEqual(a, b);
    assert.match(a, /^scrypt\$/);
    assert.equal(await verifyPassword("Correct horse 42", a), true);
    assert.equal(await verifyPassword("correct horse 42", a), false);
    assert.equal(await verifyPassword("anything", null), false);
  });
  it("rules: length, letters and numbers, not the email name, not common", () => {
    assert.ok(passwordProblems("short1").includes("At least 10 characters"));
    assert.ok(passwordProblems("onlyletterspassword").includes("Letters and numbers"));
    assert.ok(passwordProblems("jeyadev2006abc", "jeyadev2006@gmail.com").includes("Must not contain your email name"));
    assert.deepEqual(passwordProblems("Blue-River-77-Lamp", "x@y.in"), []);
  });
});

describe("two-step verification", () => {
  it("matches the RFC 6238 test vector", () => {
    // Secret "12345678901234567890" in base32; at T=59 s the 8-digit code is 94287082 → 6 digits 287082.
    assert.equal(totpAt("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1), "287082");
  });
  it("accepts the current code and one step of clock drift only", () => {
    const s = newTotpSecret(), now = 1_800_000_000_000, t = Math.floor(now / 30000);
    assert.equal(verifyTotp(s, totpAt(s, t), now), true);
    assert.equal(verifyTotp(s, totpAt(s, t - 1), now), true);
    assert.equal(verifyTotp(s, totpAt(s, t + 3), now), false);
    assert.equal(verifyTotp(s, "abc123", now), false);
    assert.match(otpauthUri(s, "a@b.in"), /^otpauth:\/\/totp\/SRIIF%20Portal%3Aa%40b\.in\?secret=/);
  });
  it("backup codes work once each", () => {
    const { codes, hashes } = newBackupCodes();
    assert.equal(codes.length, 8);
    const left = consumeBackupCode(hashes, codes[0].toLowerCase());
    assert.equal(left?.length, 7);
    assert.equal(consumeBackupCode(left!, codes[0]), null);
  });
});

describe("rate limit client IP", () => {
  it("ignores a spoofed X-Forwarded-For prefix and uses the entry added by the server", () => {
    const h = new Headers({ "x-forwarded-for": "6.6.6.6, 127.0.0.1" });
    assert.equal(clientIp(h), "127.0.0.1");
    process.env.TRUST_PROXY_HOPS = "1";
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 10.0.0.2" })), "203.0.113.9");
    delete process.env.TRUST_PROXY_HOPS;
  });
});
