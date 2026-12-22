import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  saveFile,
  readFile,
  deleteFile,
  fileExists,
} from "../modules/storage/storage.service.js";

const key = "checks/" + randomUUID() + ".txt";

const data = Buffer.from("Storage test");

assert.equal(await fileExists(key), false);

await saveFile(key, data);

try {
  assert.equal(await fileExists(key), true);

  assert.deepEqual(await readFile(key), data);

  await assert.rejects(saveFile(key, Buffer.from("replacement")), {
    code: "EEXIST",
  });

  assert.deepEqual(await readFile(key), data);

  for (const invalid of ["../outside", "/absolute", "a/../b", "a\\b", "a//b"]) {
    await assert.rejects(readFile(invalid), /Invalid file key/);
  }
} finally {
  await deleteFile(key);
}

assert.equal(await fileExists(key), false);

assert.equal(await deleteFile(key), false);

console.log("Storage verified");
