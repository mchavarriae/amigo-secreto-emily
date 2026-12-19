const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function secureRandomIndex(max, cryptoApi = globalThis.crypto) {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError("max must be a positive integer");
  const ceiling = Math.floor(0x100000000 / max) * max;
  const values = new Uint32Array(1);
  do cryptoApi.getRandomValues(values); while (values[0] >= ceiling);
  return values[0] % max;
}

// Sattolo's algorithm creates one cycle, so nobody draws themselves.
export function createAssignments(names, randomIndex = secureRandomIndex) {
  if (!Array.isArray(names) || names.length < 2) throw new Error("At least two participants are required");
  const recipients = [...names];
  for (let i = recipients.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i);
    [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
  }
  return names.map((name, index) => ({ name, assignedTo: recipients[index] }));
}

export async function encryptInvitation(payload, cryptoApi = globalThis.crypto) {
  const key = await cryptoApi.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const rawKey = new Uint8Array(await cryptoApi.subtle.exportKey("raw", key));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(payload));
  const ciphertext = new Uint8Array(await cryptoApi.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const combined = new Uint8Array(iv.length + ciphertext.length);
  combined.set(iv);
  combined.set(ciphertext, iv.length);
  return { cipher: toBase64Url(combined), key: toBase64Url(rawKey) };
}

export async function decryptInvitation(cipher, encodedKey, cryptoApi = globalThis.crypto) {
  const combined = fromBase64Url(cipher);
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const key = await cryptoApi.subtle.importKey("raw", fromBase64Url(encodedKey), { name: "AES-GCM" }, false, ["decrypt"]);
  const plaintext = await cryptoApi.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(decoder.decode(plaintext));
}

export function buildInviteUrl(baseUrl, encrypted) {
  const url = new URL(baseUrl);
  url.search = "";
  url.hash = `invite=${encrypted.cipher}&key=${encrypted.key}`;
  return url.toString();
}

export function parseInviteHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const cipher = params.get("invite");
  const key = params.get("key");
  return cipher && key ? { cipher, key } : null;
}
