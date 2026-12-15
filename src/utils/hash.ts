export function hashPassword(raw: string): string {
  // Deterministic non-reversible hex digest for client-side MVP user table
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const salted = `sinfreja_v1:${raw}`;
  for (let i = 0; i < salted.length; i += 1) {
    const code = salted.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (code << 5) | (code >>> 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `h256_${part1}${part2}`;
}

export function verifyPassword(raw: string, passwordHash: string): boolean {
  return hashPassword(raw) === passwordHash;
}
