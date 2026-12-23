import {
  ENCAPSULATION_OVERHEAD,
  MiB,
  formatDuration,
  mtuInfo,
  subnetInfo,
  tcpSizing,
  transferTime,
} from "./calc.js?v=2";

const $ = (id) => document.getElementById(id);
const num = (id) => Number($(id).value);
const fmt = (n, digits = 1) =>
  Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: digits }) : "—";

function renderTcp() {
  const r = tcpSizing({
    windowMiB: num("tcp-window"),
    rttMs: num("tcp-rtt"),
    linkGbps: num("tcp-link"),
  });
  $("tcp-result").innerHTML = Number.isFinite(r.maxMbps)
    ? `<div class="big">${fmt(r.maxMbps)} Mbps</div>
       <div>maximum throughput for one TCP flow at this window and RTT</div>
       <table>
         <tr><td>Bandwidth-delay product</td><td>${fmt(r.requiredWindowMiB, 2)} MiB in flight</td></tr>
         <tr><td>Window needed to fill the link</td><td>${fmt(r.requiredWindowMiB, 2)} MiB</td></tr>
         <tr><td>Suggested buffer max (sysctl)</td><td>${r.suggestedBufferBytes.toLocaleString("en-US")} bytes (${fmt(r.suggestedBufferBytes / MiB, 2)} MiB)</td></tr>
         <tr><td>Link utilisation with current window</td><td>${fmt(r.linkUtilisationPct)}%</td></tr>
       </table>
       <p class="${r.fillsLink ? "verdict-ok" : "verdict-warn"}">${
         r.fillsLink
           ? "This window can fill the link at this RTT."
           : "This window is too small to fill the link at this RTT — raise tcp_wmem/tcp_rmem max, or use parallel flows."
       }</p>`
    : `<p class="error">Enter a window, RTT and link speed above zero.</p>`;
}

function renderSubnet() {
  const info = subnetInfo($("subnet-ip").value, Math.trunc(num("subnet-prefix")));
  $("subnet-result").innerHTML = info
    ? `<table>
         <tr><td>Network</td><td>${info.network}</td></tr>
         <tr><td>Broadcast</td><td>${info.broadcast}</td></tr>
         <tr><td>Netmask</td><td>${info.netmask}</td></tr>
         <tr><td>Wildcard mask</td><td>${info.wildcard}</td></tr>
         <tr><td>Usable range</td><td>${info.firstUsable} – ${info.lastUsable}</td></tr>
         <tr><td>Usable hosts</td><td>${info.usableHosts.toLocaleString("en-US")} of ${info.totalAddresses.toLocaleString("en-US")} addresses</td></tr>
       </table>`
    : `<p class="error">Enter a valid IPv4 address and a prefix between 0 and 32.</p>`;
}

function renderMtu() {
  const encap = ENCAPSULATION_OVERHEAD[$("mtu-encap").value];
  const info = mtuInfo(num("mtu-path"), encap.bytes);
  $("mtu-result").innerHTML = info && info.effectiveMtu > 0
    ? `<div class="big">${info.effectiveMtu} bytes</div>
       <div>effective MTU after ${encap.bytes} bytes of overhead (${fmt(info.overheadPct)}% of the path MTU)</div>
       <table>
         <tr><td>TCP MSS (IPv4, no options)</td><td>${info.tcpMss} bytes</td></tr>
       </table>
       <p>Clamp MSS to ${info.tcpMss} on the tunnel interface to avoid fragmentation and PMTUD black holes.</p>`
    : `<p class="error">Path MTU must be larger than the encapsulation overhead.</p>`;
}

function renderTransfer() {
  const r = transferTime({
    sizeGB: num("transfer-size"),
    bandwidthMbps: num("transfer-bandwidth"),
    efficiencyPct: num("transfer-efficiency"),
  });
  $("transfer-result").innerHTML = r
    ? `<div class="big">${formatDuration(r.seconds)}</div>
       <div>at an effective ${fmt(r.effectiveMbps)} Mbps</div>`
    : `<p class="error">Enter a size, bandwidth and efficiency above zero.</p>`;
}

const encapSelect = $("mtu-encap");
for (const [key, value] of Object.entries(ENCAPSULATION_OVERHEAD)) {
  const option = document.createElement("option");
  option.value = key;
  option.textContent = `${value.label} — ${value.bytes} B`;
  encapSelect.append(option);
}
encapSelect.value = "ipsecNatT";

for (const [ids, render] of [
  [["tcp-window", "tcp-rtt", "tcp-link"], renderTcp],
  [["subnet-ip", "subnet-prefix"], renderSubnet],
  [["mtu-path", "mtu-encap"], renderMtu],
  [["transfer-size", "transfer-bandwidth", "transfer-efficiency"], renderTransfer],
]) {
  for (const id of ids) $(id).addEventListener("input", render);
  render();
}
