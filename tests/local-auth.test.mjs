import { test } from "node:test";
import assert from "node:assert/strict";
import { localStaffIdentity } from "../lib/local-auth.ts";

const config = {
  enabled: "true",
  email: "Owner@local.test",
  role: "Owner",
};

test("local authentication requires the explicit development opt-in", () => {
  assert.deepEqual(localStaffIdentity(config, true), {
    email: "owner@local.test",
    localRole: "Owner",
  });
  assert.equal(localStaffIdentity({ ...config, enabled: "false" }, true), null);
});

test("local development can select each staff role", () => {
  for (const role of ["Owner", "Manager", "Inventory", "Orders"]) {
    assert.deepEqual(localStaffIdentity({ ...config, role }, true), {
      email: "owner@local.test",
      localRole: role,
    });
  }
});

test("local authentication cannot activate in a production build", () => {
  for (const role of ["Owner", "Manager", "Inventory", "Orders"]) {
    assert.equal(
      localStaffIdentity({ ...config, role }, false),
      null,
      `${role} must not be available in production`,
    );
  }
});

test("local authentication rejects invalid emails and roles", () => {
  assert.equal(localStaffIdentity({ ...config, email: "not-an-email" }, true), null);
  assert.equal(localStaffIdentity({ ...config, role: "Admin" }, true), null);
});
