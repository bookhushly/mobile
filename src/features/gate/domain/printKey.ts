import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

/** Lowercase hex SHA-256 of a printed-ticket key; the roster stores only this, never the key. */
export function hashPrintKey(key: string): string {
  return bytesToHex(sha256(utf8ToBytes(key)));
}
