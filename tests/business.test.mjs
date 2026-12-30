import test from "node:test";
import assert from "node:assert/strict";

const business = await import("../lib/business.ts");

test("confirmed business defaults show seven days and leave unconfirmed email blank", () => {
  assert.equal(business.defaultBusinessInformation.displayName, "Pookal");
  assert.equal(business.defaultBusinessInformation.primaryPhone, "919712564759");
  assert.deepEqual(business.defaultBusinessInformation.additionalPhones, [
    "919042885007",
    "918148330515",
    "919344896687",
  ]);
  assert.equal(business.defaultBusinessInformation.email, "");
  assert.deepEqual(business.defaultBusinessInformation.workingDays, [1, 2, 3, 4, 5, 6, 0]);
  assert.equal(business.defaultBusinessInformation.openingTime, '08:00');
  assert.equal(business.defaultBusinessInformation.closingTime, '20:00');
  assert.equal(
    business.defaultBusinessInformation.mapsUrl,
    "https://maps.app.goo.gl/5kGPu7Hay1L14JEP6",
  );
});

test("phone links use direct tel and WhatsApp URLs without a message", () => {
  assert.equal(business.telephoneHref("97125 64759"), "tel:+919712564759");
  assert.equal(business.telephoneHref("+91 90428 85007"), "tel:+919042885007");
  assert.equal(
    business.whatsappHref("+91 97125 64759"),
    "https://wa.me/919712564759",
  );
  assert.equal(business.whatsappHref("+91 97125 64759").includes("?"), false);
  assert.equal(business.formatTelephone("919712564759"), "+91 97125 64759");
});

test("business settings validate contact details, optional information, and independent display hours", () => {
  const defaults = business.businessInformationSchema.parse({});
  assert.equal(defaults.openingTime, "08:00");
  assert.equal(defaults.closingTime, "20:00");
  assert.equal(defaults.whatsappVisible, true);
  assert.equal(
    business.businessInformationSchema.safeParse({ ...defaults, primaryPhone: "1234" }).success,
    false,
  );
  assert.equal(
    business.businessInformationSchema.safeParse({ ...defaults, email: "not-an-email" }).success,
    false,
  );
  assert.equal(
    business.businessInformationSchema.safeParse({ ...defaults, mapsUrl: "https://maps.example.test/shop" }).success,
    false,
  );
  assert.equal(
    business.businessInformationSchema.safeParse({ ...defaults, openingTime: "20:00", closingTime: "20:00" }).success,
    false,
  );
});
