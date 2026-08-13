import test from "node:test";
import assert from "node:assert/strict";
import { messages, normalizeLanguage, translate, translateError } from "../src/i18n.js";

test("Language normalizer defaults correctly", () => {
  assert.equal(normalizeLanguage("en-US"), "en");
  assert.equal(normalizeLanguage("ru-RU"), "ru");
  assert.equal(normalizeLanguage("fr", "ru"), "ru");
});

test("Translation substitution handles placeholders", () => {
  assert.equal(translate("en", "invited", { count: 5 }), "Invited: <b>5</b>");
});

test("Error translations match patterns", () => {
  assert.equal(translateError("en", new Error("already claimed")), "Already claimed.");
});