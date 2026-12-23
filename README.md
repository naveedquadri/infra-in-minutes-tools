# Infra in Minutes Tools

Free calculators for network and infrastructure engineers — no sign-up, no
tracking, everything runs in your browser.

**Live demo:** enable GitHub Pages for this repository (Settings → Pages →
deploy from `main`, root folder) and the site is served at
`https://<username>.github.io/infra-in-minutes-tools/`.

## Calculators

### 1. TCP throughput & buffer sizing

One TCP flow can never beat `window ÷ RTT`:

```
max throughput (bit/s) = window (bytes) × 8 ÷ RTT (seconds)
bandwidth-delay product (bytes) = link rate (bit/s) × RTT (seconds) ÷ 8
```

Example: a 4 MiB window (`tcp_wmem` max = 4,194,304) at 100 ms RTT caps a
single flow at **≈336 Mbps**, even on a 1 Gbps link. Filling that link needs
≈11.9 MiB in flight, so the suggested buffer max is 16 MiB
(16,777,216 bytes). The calculator also reports link utilisation and whether
the current window can fill the link at all.

### 2. Subnet calculator

Network, broadcast, netmask, wildcard mask, usable range and host count for
any IPv4 CIDR, including `/31` point-to-point links (RFC 3021) and `/32`
host routes.

### 3. MTU & VPN overhead

Effective MTU and TCP MSS after encapsulation (PPPoE, GRE, VXLAN, WireGuard,
IPsec ESP + NAT-T, and SD-WAN overlays). Overheads are typical planning
estimates — exact values vary with cipher, options and padding. Examples on
a 1500-byte path: IPsec NAT-T gives a 1427-byte effective MTU and a
1387-byte MSS to clamp to; Cisco Catalyst SD-WAN defaults to a 1442-byte
tunnel MTU for IPsec (1402 MSS) and 1468 for GRE (1428 MSS); FortiGate
SD-WAN over IPsec + NAT-T (AES256-SHA256) typically lands at 1422
(1382 MSS).

### 4. Transfer time

How long a data copy takes at a given bandwidth and real-world efficiency —
because a "1 Gbps link" rarely moves data at 1 Gbps.

## Run locally

No build step and no dependencies. Serve the folder with any static server
(ES modules need `http://`, not `file://`):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Tests

The maths lives in `calc.js` as pure functions, covered by unit tests:

```bash
node --test
```

## Roadmap

- [ ] IPv6 subnet calculator
- [ ] RAID / usable capacity calculator
- [ ] UPS runtime estimator
- [ ] Bandwidth cost comparison (egress pricing)
- [ ] Hindi UI toggle

## License

MIT — see [LICENSE](LICENSE).
