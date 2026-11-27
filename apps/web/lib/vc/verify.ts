/**
 * Pure W3C Data Integrity eddsa-jcs-2022 credential verifier (BUILD_PLAN 20.2, T-033).
 * Uses @noble/ed25519, RFC 8785 JCS (canonicalize), bs58, and SubtleCrypto SHA-256.
 * Runs identically in browser and Node 22 vitest with zero DOM APIs.
 */

import * as ed from "@noble/ed25519";
import bs58 from "bs58";
import canonicalize from "canonicalize";
import type { ProofOfSkillCredential } from "@parampara/contracts";

const ED25519_MULTICODEC_PREFIX = [0xed, 0x01] as const;

export function decodeMultikeyPublicKey(publicKeyMultibase: string): Uint8Array {
  if (!publicKeyMultibase.startsWith("z")) {
    throw new Error("publicKeyMultibase must use base58btc ('z') prefix");
  }
  const raw = bs58.decode(publicKeyMultibase.slice(1));
  if (
    raw.length !== 34 ||
    raw[0] !== ED25519_MULTICODEC_PREFIX[0] ||
    raw[1] !== ED25519_MULTICODEC_PREFIX[1]
  ) {
    throw new Error("Invalid Ed25519 Multikey prefix or length");
  }
  return raw.slice(2);
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const buf = new Uint8Array(bytes).buffer;
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return new Uint8Array(digest);
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function validateProofHeader(vc: Record<string, unknown>, proof: Record<string, unknown>): boolean {
  if (
    proof.type !== "DataIntegrityProof" ||
    proof.cryptosuite !== "eddsa-jcs-2022" ||
    proof.proofPurpose !== "assertionMethod"
  ) {
    return false;
  }
  const vm = proof.verificationMethod;
  const issuer = vc.issuer as { id?: unknown } | string | undefined;
  const issuerId = typeof issuer === "object" && issuer !== null ? issuer.id : issuer;
  if (typeof vm !== "string") return false;
  if (typeof issuerId === "string" && !vm.startsWith(`${issuerId}#`)) return false;
  return typeof proof.proofValue === "string" && proof.proofValue.startsWith("z");
}

export async function verifyCredential(
  signedVc: Record<string, unknown>,
  publicKeyMultibase: string,
): Promise<boolean> {
  const proof = signedVc.proof;
  if (!proof || typeof proof !== "object" || Array.isArray(proof)) return false;
  const proofObj = proof as Record<string, unknown>;
  if (!validateProofHeader(signedVc, proofObj)) return false;

  const unsignedDoc: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(signedVc)) {
    if (k !== "proof") unsignedDoc[k] = v;
  }
  const proofConfig: Record<string, unknown> = { "@context": unsignedDoc["@context"] };
  for (const [k, v] of Object.entries(proofObj)) {
    if (k !== "proofValue") proofConfig[k] = v;
  }
  const canonDoc = canonicalize(unsignedDoc);
  const canonCfg = canonicalize(proofConfig);
  if (!canonDoc || !canonCfg) return false;

  try {
    const enc = new TextEncoder();
    const hashData = concatBytes(await sha256(enc.encode(canonCfg)), await sha256(enc.encode(canonDoc)));
    const sig = bs58.decode(String(proofObj.proofValue).slice(1));
    const pubKey = decodeMultikeyPublicKey(publicKeyMultibase);
    return await ed.verifyAsync(sig, hashData, pubKey);
  } catch {
    return false;
  }
}

export function tamperCleanRuns(vc: ProofOfSkillCredential): ProofOfSkillCredential {
  return {
    ...vc,
    credentialSubject: {
      ...vc.credentialSubject,
      performance: {
        ...vc.credentialSubject.performance,
        clean_runs: vc.credentialSubject.performance.clean_runs + 1,
      },
    },
  };
}
