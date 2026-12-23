// Pure calculation helpers for Infra in Minutes Tools.
// No DOM access here, so every function can be unit-tested with `node --test`.

export const MiB = 1024 * 1024;

/**
 * Maximum throughput of a single TCP flow, capped by window and RTT.
 * throughput (bit/s) = window (bytes) * 8 / RTT (seconds)
 */
export function tcpThroughputMbps(windowMiB, rttMs) {
  if (!(windowMiB > 0) || !(rttMs > 0)) return NaN;
  return (windowMiB * MiB * 8) / (rttMs / 1000) / 1e6;
}

/**
 * Bandwidth-delay product: bytes in flight needed to fill the link.
 * BDP (bytes) = link rate (bit/s) * RTT (seconds) / 8
 */
export function bandwidthDelayProductBytes(linkGbps, rttMs) {
  if (!(linkGbps > 0) || !(rttMs > 0)) return NaN;
  return (linkGbps * 1e9 * (rttMs / 1000)) / 8;
}

/** Smallest power-of-two byte value that is >= n (handy for sysctl buffers). */
export function nextPowerOfTwo(n) {
  if (!(n > 0)) return NaN;
  return 2 ** Math.ceil(Math.log2(n));
}

export function tcpSizing({ windowMiB, rttMs, linkGbps }) {
  const maxMbps = tcpThroughputMbps(windowMiB, rttMs);
  const bdpBytes = bandwidthDelayProductBytes(linkGbps, rttMs);
  const requiredWindowMiB = bdpBytes / MiB;
  return {
    maxMbps,
    bdpBytes,
    requiredWindowMiB,
    // Suggested tcp_wmem/tcp_rmem max: BDP rounded up to a power of two.
    suggestedBufferBytes: nextPowerOfTwo(bdpBytes),
    fillsLink: windowMiB >= requiredWindowMiB,
    linkUtilisationPct: Math.min(100, (maxMbps / (linkGbps * 1000)) * 100),
  };
}

/** Parse "a.b.c.d" into a 32-bit unsigned integer, or null if invalid. */
export function ipv4ToInt(ip) {
  const parts = String(ip).trim().split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value >>> 0;
}

export function intToIpv4(value) {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff).join(".");
}

export function subnetInfo(ip, prefix) {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return null;
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ipInt & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  // /31 links (RFC 3021) and /32 host routes have no network/broadcast pair.
  const usable = prefix >= 31 ? total : total - 2;
  const firstUsable = prefix >= 31 ? network : network + 1;
  const lastUsable = prefix >= 31 ? broadcast : broadcast - 1;
  return {
    network: intToIpv4(network),
    broadcast: intToIpv4(broadcast),
    netmask: intToIpv4(mask),
    wildcard: intToIpv4(~mask >>> 0),
    totalAddresses: total,
    usableHosts: usable,
    firstUsable: intToIpv4(firstUsable),
    lastUsable: intToIpv4(lastUsable),
  };
}

// Typical encapsulation overheads in bytes. These are planning estimates:
// exact values vary with cipher, options and padding, so the UI labels them.
export const ENCAPSULATION_OVERHEAD = {
  none: { label: "None (plain Ethernet/IP)", bytes: 0 },
  pppoe: { label: "PPPoE", bytes: 8 },
  gre: { label: "GRE tunnel", bytes: 24 },
  vxlan: { label: "VXLAN", bytes: 50 },
  wireguard: { label: "WireGuard (IPv4 outer)", bytes: 60 },
  ipsecNatT: { label: "IPsec ESP tunnel + NAT-T (typical)", bytes: 73 },
  // SD-WAN overlays: Cisco Catalyst SD-WAN defaults to a 1442-byte tunnel
  // MTU for IPsec and 1468 for GRE on a 1500-byte path (58 / 32 bytes of
  // overhead). FortiGate SD-WAN rides IPsec; with NAT-T and AES256-SHA256
  // the tunnel MTU is typically 1422 (78 bytes of overhead).
  sdwanIpsec: { label: "SD-WAN IPsec (Cisco Catalyst SD-WAN default)", bytes: 58 },
  sdwanGre: { label: "SD-WAN GRE (Cisco Catalyst SD-WAN default)", bytes: 32 },
  sdwanFortinetNatT: { label: "SD-WAN IPsec + NAT-T (FortiGate, AES256-SHA256 typical)", bytes: 78 },
};

export function mtuInfo(pathMtu, overheadBytes) {
  if (!(pathMtu > 0) || !(overheadBytes >= 0)) return null;
  const effectiveMtu = pathMtu - overheadBytes;
  return {
    effectiveMtu,
    // TCP MSS = MTU - 20 (IPv4 header) - 20 (TCP header), before options.
    tcpMss: effectiveMtu - 40,
    overheadPct: (overheadBytes / pathMtu) * 100,
  };
}

export function transferTime({ sizeGB, bandwidthMbps, efficiencyPct = 100 }) {
  if (!(sizeGB > 0) || !(bandwidthMbps > 0) || !(efficiencyPct > 0)) return null;
  const effectiveMbps = bandwidthMbps * (efficiencyPct / 100);
  const seconds = (sizeGB * 1e9 * 8) / (effectiveMbps * 1e6);
  return { effectiveMbps, seconds };
}

export function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return "—";
  const s = Math.round(totalSeconds);
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}
