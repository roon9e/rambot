import test from "node:test";
import assert from "node:assert/strict";
import { LavaService } from "../src/payment/lava.js";

test("LavaService generates correct HMAC and verifies signatures", () => {
  const service = new LavaService({ lavaSecretKey: "out-secret", lavaWebhookSecret: "web-secret" });
  
  const bodyBytes = Buffer.from('{"order_id":"x","status":"success"}');
  const expectedSig = service._hmacHex(bodyBytes, "web-secret");

  assert.equal(service.verifyWebhookSignature(bodyBytes, expectedSig), true);
  assert.equal(service.verifyWebhookSignature(bodyBytes, "bad_sig"), false);
});