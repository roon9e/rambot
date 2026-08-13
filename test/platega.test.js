import test from "node:test";
import assert from "node:assert/strict";
import { PlategaService } from "../src/payment/platega.js";

test("PlategaService description sanitizer respects byte limits", () => {
  const service = new PlategaService({ plategaApiVersion: "v2" });
  const desc = "Интернет-сервис - Пополнение баланса на 50 ₽ и ещё чуть-чуть";
  const sanitized = service._sanitizeDescription(desc, 64);
  assert.ok(Buffer.byteLength(sanitized, 'utf8') <= 64);
  assert.notEqual(sanitized, desc);
});