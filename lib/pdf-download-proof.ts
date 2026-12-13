import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { MAX_PDF_BYTES, PDF_PART_BYTES } from "./pdf-download-config";

type Proof = { offset: number; hash: string; tail: string; expiresAt: number };
const PROOF_TTL_MS = 15 * 60 * 1000;
const HEX_DIGEST = /^[0-9a-f]{64}$/;

export function pdfProofSecret(): string | null {
  const secret = process.env.DEVICE_ID_SECRET?.trim();
  return secret && secret.length >= 32 ? secret : null;
}

export function pdfGuestKey(secret: string, subject: string): string {
  return createHmac("sha256", secret).update("labdraft/pdf-guest/v1\n").update(subject).digest("hex");
}

function proofTag(secret: string, subject: string, payload: string): Buffer {
  return createHmac("sha256", secret).update("labdraft/pdf-proof/v1\n").update(subject).update("\n").update(payload).digest();
}

function readProof(token: string, secret: string, subject: string, now: number): Proof | null {
  if (token.length > 512) return null;
  const match = /^([\w-]+)\.([\w-]{43})$/.exec(token);
  if (!match) return null;
  const [, payload, encodedTag] = match;
  const tag = Buffer.from(encodedTag, "base64url");
  if (!timingSafeEqual(tag, proofTag(secret, subject, payload))) return null;
  const proof = JSON.parse(Buffer.from(payload, "base64url").toString()) as Proof;
  if (proof.expiresAt <= now || !HEX_DIGEST.test(proof.hash) ||
      proof.offset <= 0 || proof.offset % PDF_PART_BYTES !== 0 || proof.offset >= MAX_PDF_BYTES) return null;
  return proof;
}

/** A signed intermediate digest lets large PDFs be verified without storing their contents. */
export function hashPdfPart(
  bytes: Buffer, final: boolean, token: string | null, secret: string, subject: string, now = Date.now()
): { receipt: string } | { fingerprint: string } | null {
  const previous = token ? readProof(token, secret, subject, now) : null;
  if (token && !previous) return null;
  const offset = (previous?.offset ?? 0) + bytes.length;
  if (!bytes.length || bytes.length > PDF_PART_BYTES || offset > MAX_PDF_BYTES ||
      (!final && bytes.length !== PDF_PART_BYTES)) return null;
  if (!previous && bytes.subarray(0, 5).toString("ascii") !== "%PDF-") return null;
  const tail = Buffer.concat([Buffer.from(previous?.tail ?? "", "base64url"), bytes.subarray(-32)]).subarray(-32);
  if (final && !/%%EOF\s*$/.test(tail.toString("ascii"))) return null;

  const digest = createHash("sha256").update(previous ? "continued\n" : "first\n");
  if (previous) digest.update(Buffer.from(previous.hash, "hex"));
  const hash = digest.update(bytes).digest("hex");
  if (final) return { fingerprint: hash };
  if (offset >= MAX_PDF_BYTES) return null;
  const proof = { offset, hash, tail: tail.toString("base64url"), expiresAt: previous?.expiresAt ?? now + PROOF_TTL_MS };
  const payload = Buffer.from(JSON.stringify(proof)).toString("base64url");
  return { receipt: `${payload}.${proofTag(secret, subject, payload).toString("base64url")}` };
}
