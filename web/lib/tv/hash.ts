// Ma bam ngan, on dinh cho URL (FNV-1a 53 bit -> base36). Dung chung server + trinh duyet, khong can crypto.
export function urlHash(url: string): string {
  let h1 = 0xdeadbeef ^ url.length;
  let h2 = 0x41c6ce57 ^ url.length;
  for (let i = 0; i < url.length; i += 1) {
    const c = url.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
