const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";

const BOOTSTRAPPED_ADMIN_UID = "admin_owner_001";
const BOOTSTRAPPED_ADMIN_EMAIL = "mr.roshanupadhyay@gmail.com";
const DELEGATED_ADMIN_UID = "admin_staff_002";
const DELEGATED_ADMIN_EMAIL = "ops@netbill.in";
const ALICE_UID = "customer_alice_101";
const ALICE_EMAIL = "alice@gmail.com";
const BOB_UID = "customer_bob_202";
const BOB_EMAIL = "bob@gmail.com";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function pastDate(msAgo = 5000) {
  return new Date(Date.now() - msAgo);
}

function adminContext() {
  return testEnv.authenticatedContext(BOOTSTRAPPED_ADMIN_UID, {
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    email_verified: true,
  });
}

function delegatedAdminContext() {
  return testEnv.authenticatedContext(DELEGATED_ADMIN_UID, {
    email: DELEGATED_ADMIN_EMAIL,
    email_verified: true,
  });
}

function customerContext(uid, email, verified = true) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: verified,
  });
}

function validIspSettingsPayload(uid = BOOTSTRAPPED_ADMIN_UID, ts = pastDate()) {
  return {
    companyName: "NetBill Fiber Networks",
    tagline: "Ultra-Low Latency FTTH Broadband",
    billingEmail: "billing@netbill.in",
    supportPhone: "+91 98765 43210",
    address: "42 Fiber Park, Sector 18, Gurugram",
    taxId: "27AABCN1234F1Z5",
    currencySymbol: "₹",
    defaultTaxRate: 18,
    paymentInstructions: "UPI: netbill@upi | HDFC A/C: 50200012345678",
    updatedBy: uid,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validPlanPayload(uid = BOOTSTRAPPED_ADMIN_UID, published = true, ts = pastDate()) {
  return {
    name: "Fiber Turbo 300",
    speedMbps: 300,
    uploadMbps: 300,
    dataCapLabel: "Unlimited",
    monthlyPrice: 999,
    description: "Symmetric 300 Mbps fiber with dual-band router support.",
    published,
    createdBy: uid,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validSubscriberPayload(
  email = ALICE_EMAIL,
  uid = BOOTSTRAPPED_ADMIN_UID,
  ts = pastDate()
) {
  return {
    accountNumber: "NET-1001",
    fullName: "Alice Sharma",
    email,
    phone: "+91 98111 22334",
    connectionAddress: "Flat 402, Green Heights, Noida",
    planName: "Fiber Turbo 300",
    speedMbps: 300,
    dataCapLabel: "Unlimited",
    monthlyRate: 999,
    status: "ACTIVE",
    createdBy: uid,
    createdAt: ts,
    updatedAt: ts,
  };
}

function validInvoicePayload(
  customerEmail = ALICE_EMAIL,
  status = "UNPAID",
  uid = BOOTSTRAPPED_ADMIN_UID,
  ts = pastDate()
) {
  return {
    invoiceNumber: "INV-2026-1001",
    subscriberId: "sub_alice",
    accountNumber: "NET-1001",
    customerName: "Alice Sharma",
    customerEmail,
    customerPhone: "+91 98111 22334",
    connectionAddress: "Flat 402, Green Heights, Noida",
    planName: "Fiber Turbo 300",
    speedMbps: 300,
    billingPeriodStart: "2026-12-01",
    billingPeriodEnd: "2026-12-31",
    dueDate: "2027-01-05",
    basePlanAmount: 999,
    routerRentalAmount: 100,
    addonAmount: 0,
    addonLabel: "",
    discountAmount: 0,
    taxRatePercent: 18,
    taxAmount: 197.82,
    totalAmount: 1296.82,
    currencySymbol: "₹",
    status,
    paymentMethod: "",
    paymentReference: "",
    notes: "Thank you for choosing NetBill Fiber.",
    createdBy: uid,
    createdAt: ts,
    updatedAt: ts,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated users are denied across all collections", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(db.collection("users").doc(ALICE_UID).get());
  await assertFails(db.collection("admins").doc(BOOTSTRAPPED_ADMIN_UID).get());
  await assertFails(db.collection("ispSettings").doc("default").get());
  await assertFails(db.collection("plans").where("published", "==", true).get());
  await assertFails(db.collection("subscribers").where("email", "==", ALICE_EMAIL).get());
  await assertFails(db.collection("invoices").where("customerEmail", "==", ALICE_EMAIL).get());
  await assertFails(
    db.collection("invoices").doc("inv_unauth").set(validInvoicePayload())
  );
});

test("Email spoofing attack (unverified admin/customer email) is rejected", async () => {
  const spoofAdminDb = testEnv
    .authenticatedContext("spoof_uid", {
      email: BOOTSTRAPPED_ADMIN_EMAIL,
      email_verified: false,
    })
    .firestore();

  await assertFails(
    spoofAdminDb.collection("plans").doc("plan_spoof").set(validPlanPayload("spoof_uid"))
  );
  await assertFails(
    spoofAdminDb.collection("invoices").doc("inv_spoof").set(validInvoicePayload(ALICE_EMAIL, "UNPAID", "spoof_uid"))
  );

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("invoices").doc("inv_1").set(validInvoicePayload(ALICE_EMAIL));
  });

  const unverifiedCustomerDb = customerContext(ALICE_UID, ALICE_EMAIL, false).firestore();
  await assertFails(unverifiedCustomerDb.collection("invoices").doc("inv_1").get());
  await assertFails(
    unverifiedCustomerDb.collection("invoices").where("customerEmail", "==", ALICE_EMAIL).get()
  );
});

test("User profiles enforce owner isolation and reject ghost RBAC fields", async () => {
  const aliceDb = customerContext(ALICE_UID, ALICE_EMAIL).firestore();
  const bobDb = customerContext(BOB_UID, BOB_EMAIL).firestore();
  const ts = pastDate();

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Alice Sharma",
      email: ALICE_EMAIL,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Shadow update / self-assigned role attempt fails
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      role: "admin",
      updatedAt: pastDate(1000),
    })
  );

  // Cross-user read denied
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());

  // Customer cannot self-register as admin
  await assertFails(
    aliceDb.collection("admins").doc(ALICE_UID).set({
      email: ALICE_EMAIL,
      name: "Alice",
      addedBy: ALICE_UID,
      createdAt: ts,
    })
  );
});

test("Bootstrapped admin manages ISP settings, plans, subscribers, invoices, and delegated admins", async () => {
  const adminDb = adminContext().firestore();
  const ts = pastDate(10000);

  await assertSucceeds(
    adminDb.collection("ispSettings").doc("default").set(validIspSettingsPayload(BOOTSTRAPPED_ADMIN_UID, ts))
  );
  await assertSucceeds(
    adminDb.collection("ispSettings").doc("default").update({
      companyName: "NetBill Pro Fiber",
      updatedBy: BOOTSTRAPPED_ADMIN_UID,
      updatedAt: pastDate(1000),
    })
  );

  await assertSucceeds(
    adminDb.collection("plans").doc("plan_300").set(validPlanPayload(BOOTSTRAPPED_ADMIN_UID, true, ts))
  );
  await assertSucceeds(
    adminDb.collection("plans").doc("plan_hidden").set(validPlanPayload(BOOTSTRAPPED_ADMIN_UID, false, ts))
  );

  await assertSucceeds(
    adminDb.collection("subscribers").doc("sub_alice").set(validSubscriberPayload(ALICE_EMAIL, BOOTSTRAPPED_ADMIN_UID, ts))
  );
  await assertSucceeds(
    adminDb.collection("invoices").doc("inv_1001").set(validInvoicePayload(ALICE_EMAIL, "UNPAID", BOOTSTRAPPED_ADMIN_UID, ts))
  );

  // Admin can list all collections
  await assertSucceeds(adminDb.collection("plans").get());
  await assertSucceeds(adminDb.collection("subscribers").get());
  await assertSucceeds(adminDb.collection("invoices").get());

  // Admin can delegate a second admin
  await assertSucceeds(
    adminDb.collection("admins").doc(DELEGATED_ADMIN_UID).set({
      email: DELEGATED_ADMIN_EMAIL,
      name: "Operations Staff",
      addedBy: BOOTSTRAPPED_ADMIN_UID,
      createdAt: ts,
    })
  );

  // Delegated admin can read and confirm paid invoices
  const staffDb = delegatedAdminContext().firestore();
  await assertSucceeds(staffDb.collection("invoices").get());
  await assertSucceeds(
    staffDb.collection("invoices").doc("inv_1001").update({
      status: "PAID",
      paymentMethod: "UPI",
      paymentReference: "UTR99887766",
      paidAt: pastDate(1000),
      updatedAt: pastDate(1000),
    })
  );
});

test("Customer portal: filtered queries succeed; unfiltered & cross-customer reads fail", async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const ts = pastDate(10000);
    await db.collection("ispSettings").doc("default").set(validIspSettingsPayload(BOOTSTRAPPED_ADMIN_UID, ts));
    await db.collection("plans").doc("plan_pub").set(validPlanPayload(BOOTSTRAPPED_ADMIN_UID, true, ts));
    await db.collection("plans").doc("plan_priv").set(validPlanPayload(BOOTSTRAPPED_ADMIN_UID, false, ts));
    await db.collection("subscribers").doc("sub_alice").set(validSubscriberPayload(ALICE_EMAIL, BOOTSTRAPPED_ADMIN_UID, ts));
    await db.collection("subscribers").doc("sub_bob").set(validSubscriberPayload(BOB_EMAIL, BOOTSTRAPPED_ADMIN_UID, ts));
    await db.collection("invoices").doc("inv_alice").set(validInvoicePayload(ALICE_EMAIL, "UNPAID", BOOTSTRAPPED_ADMIN_UID, ts));
    await db.collection("invoices").doc("inv_bob").set(validInvoicePayload(BOB_EMAIL, "UNPAID", BOOTSTRAPPED_ADMIN_UID, ts));
  });

  const aliceDb = customerContext(ALICE_UID, ALICE_EMAIL).firestore();

  // Allowed reads
  await assertSucceeds(aliceDb.collection("ispSettings").doc("default").get());
  await assertSucceeds(aliceDb.collection("plans").where("published", "==", true).get());
  await assertSucceeds(aliceDb.collection("subscribers").where("email", "==", ALICE_EMAIL).get());
  await assertSucceeds(aliceDb.collection("invoices").where("customerEmail", "==", ALICE_EMAIL).get());
  await assertSucceeds(aliceDb.collection("invoices").doc("inv_alice").get());

  // Denied unfiltered / cross-user / unpublished reads
  await assertFails(aliceDb.collection("plans").get());
  await assertFails(aliceDb.collection("plans").doc("plan_priv").get());
  await assertFails(aliceDb.collection("subscribers").get());
  await assertFails(aliceDb.collection("subscribers").doc("sub_bob").get());
  await assertFails(aliceDb.collection("invoices").get());
  await assertFails(aliceDb.collection("invoices").doc("inv_bob").get());
  await assertFails(aliceDb.collection("invoices").where("customerEmail", "==", BOB_EMAIL).get());
});

test("Customer payment reference workflow & terminal PAID lock", async () => {
  const ts = pastDate(10000);
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.collection("invoices").doc("inv_unpaid").set(validInvoicePayload(ALICE_EMAIL, "UNPAID", BOOTSTRAPPED_ADMIN_UID, ts));
    await db.collection("invoices").doc("inv_paid").set({
      ...validInvoicePayload(ALICE_EMAIL, "PAID", BOOTSTRAPPED_ADMIN_UID, ts),
      paymentMethod: "UPI",
      paymentReference: "UTR11122233",
      paidAt: ts,
    });
  });

  const aliceDb = customerContext(ALICE_UID, ALICE_EMAIL).firestore();

  // Customer CANNOT directly mark invoice PAID
  await assertFails(
    aliceDb.collection("invoices").doc("inv_unpaid").update({
      status: "PAID",
      paymentMethod: "UPI",
      paymentReference: "UTR12345678",
      updatedAt: pastDate(1000),
    })
  );

  // Customer CANNOT tamper with totalAmount while submitting payment
  await assertFails(
    aliceDb.collection("invoices").doc("inv_unpaid").update({
      status: "PAYMENT_SUBMITTED",
      paymentMethod: "UPI",
      paymentReference: "UTR12345678",
      totalAmount: 1,
      updatedAt: pastDate(1000),
    })
  );

  // Valid customer payment submission SUCCEEDS
  await assertSucceeds(
    aliceDb.collection("invoices").doc("inv_unpaid").update({
      status: "PAYMENT_SUBMITTED",
      paymentMethod: "UPI",
      paymentReference: "UTR987654321",
      updatedAt: pastDate(1000),
    })
  );

  // Terminal state lock: Customer CANNOT modify an already PAID invoice
  await assertFails(
    aliceDb.collection("invoices").doc("inv_paid").update({
      status: "PAYMENT_SUBMITTED",
      paymentMethod: "Cash",
      paymentReference: "CASH999",
      updatedAt: pastDate(1000),
    })
  );
});

test("Validation rejects future timestamps, extra @DocumentId 'id', and ghost fields", async () => {
  const adminDb = adminContext().firestore();
  const ts = pastDate(5000);

  // Reject extra `id` field (conflicts with @DocumentId)
  await assertFails(
    adminDb.collection("invoices").doc("inv_bad_id").set({
      id: "inv_bad_id",
      ...validInvoicePayload(ALICE_EMAIL, "UNPAID", BOOTSTRAPPED_ADMIN_UID, ts),
    })
  );

  // Reject tampered future timestamp
  await assertFails(
    adminDb.collection("invoices").doc("inv_future").set(
      validInvoicePayload(ALICE_EMAIL, "UNPAID", BOOTSTRAPPED_ADMIN_UID, new Date(Date.now() + 60000))
    )
  );

  // Reject ghost field
  await assertFails(
    adminDb.collection("plans").doc("plan_ghost").set({
      ...validPlanPayload(BOOTSTRAPPED_ADMIN_UID, true, ts),
      ghostFlag: true,
    })
  );
});
