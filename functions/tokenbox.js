// A locked box for a shopper's store tokens.
//
// The tokens are kept in Firestore, in a document no phone can read. They
// are also encrypted with a key that lives only in Secret Manager, so a copy
// of the database (a backup, an export) holds nothing anyone can use.
//
// AES-256-GCM: the box cannot be opened, or changed without it showing,
// without the key. The family's id is bound in, so a box copied from one
// family's record into another's does not open.

import crypto from "node:crypto";

// 32 random bytes, written in base64 (`openssl rand -base64 32`).
function key(secret) {
  const k = Buffer.from(String(secret || "").trim(), "base64");
  if (k.length !== 32) throw new Error("The token key must be 32 bytes in base64.");
  return k;
}

export function seal(value, secret, bound = "") {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(secret), iv, { authTagLength: 16 });
  c.setAAD(Buffer.from(String(bound)));
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

// Throws when the box was made with another key, for another family, or has
// been altered.
export function open(box, secret, bound = "") {
  const [v, iv, tag, body] = String(box || "").split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("Not a token box.");
  // The full 16-byte seal, never a shortened one, which would be easier to forge.
  const d = crypto.createDecipheriv("aes-256-gcm", key(secret), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  d.setAAD(Buffer.from(String(bound)));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8"));
}
