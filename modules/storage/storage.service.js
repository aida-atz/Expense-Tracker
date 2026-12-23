import { randomUUID } from "node:crypto";

import {
  link,
  lstat,
  mkdir,
  open,
  readFile as read,
  unlink,
} from "node:fs/promises";

import path from "node:path";
const root = process.env.STORAGE_PATH;

if (!root || !path.isAbsolute(root)) {
  throw new Error("STORAGE_PATH must be an absolute path");
}
async function resolveKey(key, create = false) {
  if (typeof key !== "string") {
    throw new TypeError("Invalid file key");
  }

  const parts = key.split("/");

  const isValid = parts.every((part) =>
    /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part),
  );

  if (!isValid) {
    throw new Error("Invalid file key");
  }

  const name = parts.pop();

  let dir = root;

  for (const part of parts) {
    dir = path.join(dir, part);

    if (create) {
      try {
        await mkdir(dir, {
          mode: 0o700,
        });
      } catch (error) {
        if (error.code !== "EEXIST") {
          throw error;
        }
      }
    }

    const stats = await lstat(dir);

    if (!stats.isDirectory()) {
      throw new Error("Unsafe directory");
    }
  }

  return path.join(dir, name);
}
async function existingFile(key) {
  const file = await resolveKey(key);

  const stats = await lstat(file);

  if (!stats.isFile()) {
    throw new Error("Unsafe file");
  }

  return file;
}
export async function saveFile(key, data) {
  if (!Buffer.isBuffer(data)) {
    throw new TypeError("Expected a Buffer");
  }

  const file = await resolveKey(key, true);

  const temp = path.join(path.dirname(file), "." + randomUUID() + ".tmp");

  const handle = await open(temp, "wx", 0o600);

  try {
    try {
      await handle.writeFile(data);

      await handle.sync();
    } finally {
      await handle.close();
    }

    await link(temp, file);

    return key;
  } finally {
    await unlink(temp).catch((error) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
    });
  }
}
export async function readFile(key) {
  const file = await existingFile(key);

  return read(file);
}
export async function fileExists(key) {
  try {
    await existingFile(key);

    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}
export async function deleteFile(key) {
  try {
    const file = await existingFile(key);

    await unlink(file);

    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}
export async function openReportPdf(key) {
  const handle = await open(await existingFile(key), "r");

  try {
    const stat = await handle.stat();

    const header = Buffer.alloc(5);

    await handle.read(header, 0, 5, 0);

    if (!stat.isFile() || header.toString() !== "%PDF-") {
      throw new Error("Invalid PDF");
    }

    return {
      size: stat.size,

      stream: handle.createReadStream({
        start: 0,
        autoClose: true,
      }),
    };
  } catch (error) {
    await handle.close();

    throw error;
  }
}
