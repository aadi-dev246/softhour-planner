import assert from "node:assert/strict";
import test from "node:test";
import { validatePasswordForm } from "./accountSecurityHelpers.js";

test("validatePasswordForm enforces policy and confirmation matching", () => {
  assert.match(
    validatePasswordForm({
      currentPassword: "",
      newPassword: "NewPassword123",
      confirmPassword: "NewPassword123",
    }),
    /Current password/i
  );
  assert.match(
    validatePasswordForm({
      currentPassword: "Password123",
      newPassword: "short1",
      confirmPassword: "short1",
    }),
    /at least 8/i
  );
  assert.match(
    validatePasswordForm({
      currentPassword: "Password123",
      newPassword: "onlyletters",
      confirmPassword: "onlyletters",
    }),
    /letter and one number/i
  );
  assert.match(
    validatePasswordForm({
      currentPassword: "Password123",
      newPassword: "NewPassword123",
      confirmPassword: "Mismatch123",
    }),
    /do not match/i
  );
  assert.equal(
    validatePasswordForm({
      currentPassword: "Password123",
      newPassword: "NewPassword123",
      confirmPassword: "NewPassword123",
    }),
    ""
  );
});
