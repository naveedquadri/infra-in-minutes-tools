import assert from "node:assert/strict";
import test from "node:test";

import {
  formatDuration,
  mtuInfo,
  nextPowerOfTwo,
  subnetInfo,
  tcpSizing,
  tcpThroughputMbps,
  transferTime,
} from "./calc.js";

test("4 MiB window at 100 ms RTT caps one flow near 336 Mbps", () => {
  assert.ok(Math.abs(tcpThroughputMbps(4, 100) - 335.5) < 0.1);
});

test("1 Gbps at 100 ms needs about 11.9 MiB in flight", () => {
  const r = tcpSizing({ windowMiB: 4, rttMs: 100, linkGbps: 1 });
  assert.ok(Math.abs(r.requiredWindowMiB - 11.92) < 0.01);
  assert.equal(r.suggestedBufferBytes, 16 * 1024 * 1024);
  assert.equal(r.fillsLink, false);
});

test("a large enough window fills the link", () => {
  const r = tcpSizing({ windowMiB: 16, rttMs: 100, linkGbps: 1 });
  assert.equal(r.fillsLink, true);
  assert.equal(r.linkUtilisationPct, 100);
});

test("nextPowerOfTwo rounds up", () => {
  assert.equal(nextPowerOfTwo(1), 1);
  assert.equal(nextPowerOfTwo(5), 8);
  assert.equal(nextPowerOfTwo(16), 16);
});

test("subnet /24", () => {
  const info = subnetInfo("192.168.20.1", 24);
  assert.equal(info.network, "192.168.20.0");
  assert.equal(info.broadcast, "192.168.20.255");
  assert.equal(info.netmask, "255.255.255.0");
  assert.equal(info.usableHosts, 254);
  assert.equal(info.firstUsable, "192.168.20.1");
  assert.equal(info.lastUsable, "192.168.20.254");
});

test("subnet /31 has two usable addresses (RFC 3021)", () => {
  const info = subnetInfo("10.0.0.0", 31);
  assert.equal(info.usableHosts, 2);
  assert.equal(info.firstUsable, "10.0.0.0");
  assert.equal(info.lastUsable, "10.0.0.1");
});

test("invalid subnet input returns null", () => {
  assert.equal(subnetInfo("999.1.1.1", 24), null);
  assert.equal(subnetInfo("10.0.0.1", 33), null);
});

test("IPsec NAT-T on a 1500 path MTU", () => {
  const info = mtuInfo(1500, 73);
  assert.equal(info.effectiveMtu, 1427);
  assert.equal(info.tcpMss, 1387);
});

test("SD-WAN overheads match vendor tunnel MTUs on a 1500 path", () => {
  // Cisco Catalyst SD-WAN defaults: IPsec tunnel MTU 1442, GRE 1468.
  assert.equal(mtuInfo(1500, 58).effectiveMtu, 1442);
  assert.equal(mtuInfo(1500, 58).tcpMss, 1402);
  assert.equal(mtuInfo(1500, 32).effectiveMtu, 1468);
  assert.equal(mtuInfo(1500, 32).tcpMss, 1428);
  // FortiGate SD-WAN (IPsec + NAT-T, AES256-SHA256): tunnel MTU 1422.
  assert.equal(mtuInfo(1500, 78).effectiveMtu, 1422);
  assert.equal(mtuInfo(1500, 78).tcpMss, 1382);
});

test("transfer time honours efficiency", () => {
  const r = transferTime({ sizeGB: 100, bandwidthMbps: 1000, efficiencyPct: 90 });
  assert.equal(r.effectiveMbps, 900);
  assert.ok(Math.abs(r.seconds - 888.9) < 0.1);
  assert.equal(formatDuration(r.seconds), "14m 49s");
});
