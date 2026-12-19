import assert from "node:assert/strict";
import test from "node:test";
import { createAssignments, decryptInvitation, encryptInvitation, parseInviteHash } from "./core.mjs";

test("the draw assigns every participant once and never to themselves", () => {
  const names = ["Ana", "Bea", "Carla", "Diana", "Eva"];
  const assignments = createAssignments(names, () => 0);
  assert.equal(assignments.length, names.length);
  assert.deepEqual(new Set(assignments.map((item) => item.assignedTo)), new Set(names));
  assignments.forEach((item) => assert.notEqual(item.name, item.assignedTo));
});

test("two participants swap assignments", () => {
  assert.deepEqual(createAssignments(["Ana", "Bea"], () => 0), [
    { name: "Ana", assignedTo: "Bea" },
    { name: "Bea", assignedTo: "Ana" },
  ]);
});

test("encrypted invitations can be opened and reject a wrong key", async () => {
  const payload = { v: 1, name: "Ana", assignedTo: "Bea" };
  const encrypted = await encryptInvitation(payload);
  assert.deepEqual(await decryptInvitation(encrypted.cipher, encrypted.key), payload);
  const other = await encryptInvitation(payload);
  await assert.rejects(() => decryptInvitation(encrypted.cipher, other.key));
});

test("invitation fragments are parsed", () => {
  assert.deepEqual(parseInviteHash("#invite=abc&key=xyz"), { cipher: "abc", key: "xyz" });
  assert.equal(parseInviteHash("#anything=else"), null);
});
