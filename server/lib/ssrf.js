/**
 * server/lib/ssrf.js — SSRF-safe URL validation, DNS IP filtering, redirect & size guards
 */
import dns from 'node:dns/promises';
import net from 'node:net';

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

export function isBlockedIp(ip) {
  if (!ip) return true;
  const lower = ip.toLowerCase();
  if (net.isIPv4(lower)) return isBlockedIpv4(lower);
  if (net.isIPv6(lower)) {
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('::ffff:')) {
      return isBlockedIpv4(lower.slice(7));
    }
    const firstHextet = Number.parseInt(lower.split(':')[0] || '0', 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }
  return true;
}

export async function validatePublicUrl(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed');
  }
  const host = u.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Blocked hostname');
  }
  if (net.isIP(host)) {
    if (isBlockedIp(host)) throw new Error('Blocked IP address');
    return u;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) throw new Error('DNS resolution failed');
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('Blocked private or reserved IP');
    }
  }
  return u;
}

export async function safeFetch(rawUrl, { headers = {}, timeoutMs = 8000, maxBytes = 2 * 1024 * 1024, maxRedirects = 3 } = {}) {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const u = await validatePublicUrl(currentUrl);
    const res = await fetch(u.toString(), {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect without Location header');
      if (hop === maxRedirects) throw new Error('Too many redirects');
      currentUrl = new URL(loc, u).toString();
      continue;
    }

    const contentLen = Number(res.headers.get('content-length') || 0);
    if (contentLen > maxBytes) {
      throw new Error('Response exceeds 2 MB limit');
    }

    const reader = res.body?.getReader();
    if (!reader) {
      return { res, finalUrl: u.toString(), buffer: Buffer.alloc(0) };
    }
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('Response exceeds 2 MB limit');
      }
      chunks.push(Buffer.from(value));
    }
    return { res, finalUrl: u.toString(), buffer: Buffer.concat(chunks) };
  }
  throw new Error('Too many redirects');
}
