import React from "react";
import { ethers } from "ethers";
import { FastForward } from "lucide-react";

function formatHashrateParts(khsBig) {
  const khs = Number(khsBig || 0n);
  if (khs >= 1_000_000) return { val: (khs / 1_000_000).toFixed(2), unit: "GH/s" };
  if (khs >= 1_000) return { val: (khs / 1_000).toFixed(2), unit: "MH/s" };
  return { val: khs.toFixed(0), unit: "KH/s" };
}

function formatCountdown(seconds) {
  if (!seconds || seconds <= 0) return "FLOOR_RATE";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${String(d).padStart(2, "0")}d:${String(h).padStart(2, "0")}h:${String(m).padStart(2, "0")}m`;
}

function formatUsdFromCents(cents) {
  const dollars = (Number(cents || 0) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `$${dollars}`;
}

function LedGauge({ activeCount, total = 20, tone = "amber" }) {
  return (
    <div className="led-bar-track">
      {Array.from({ length: total }).map((_, idx) => (
        <span
          key={idx}
          className={`led-seg ${idx < activeCount ? (tone === "phosphor" ? "on-phosphor" : "on-amber") : ""}`}
        />
      ))}
    </div>
  );
}

export function PoolStats({ poolSummary, minerSummary, onSimulateTime }) {
  const tvl = poolSummary ? Number(ethers.formatEther(poolSummary.totalStakedETH)).toFixed(4) : "0.0000";
  const rate = poolSummary ? Number(ethers.formatEther(poolSummary.currentRewardRate)).toFixed(3) : "2.000";
  const epoch = poolSummary ? poolSummary.currentEpoch : 0;
  const activeRigs = poolSummary ? poolSummary.activePositionsCount : 0;

  const tvlUsd = formatUsdFromCents(poolSummary?.tvlUsdCents);
  const ethOraclePrice = formatUsdFromCents(poolSummary?.ethPriceUsdCents);

  const poolHr = formatHashrateParts(poolSummary?.totalVirtualHashrateKhs);
  const minerHr = formatHashrateParts(minerSummary?.virtualHashrateKhs);

  const shareNum =
    poolSummary &&
    minerSummary &&
    poolSummary.totalEffectiveStake > 0n &&
    minerSummary.effectiveStake > 0n
      ? (Number(minerSummary.effectiveStake) / Number(poolSummary.totalEffectiveStake)) * 100
      : 0;

  const shareLeds = Math.min(20, Math.round((shareNum / 100) * 20));

  // Progresul prin epoca de 7 zile (604800 secunde)
  const epochDuration = 7 * 86400;
  const rem = poolSummary?.timeUntilNextHalving ?? epochDuration;
  const elapsedPct = Math.max(0, Math.min(1, (epochDuration - rem) / epochDuration));
  const epochLeds = Math.max(1, Math.min(20, Math.round(elapsedPct * 20)));

  return (
    <section className="telemetry-rack">
      <div className="telemetry-cells">
        {/* Cell 01 */}
        <div className="t-cell">
          <div className="t-index">
            <span>01 // POOL_LIQUIDITY (TVL)</span>
            <span className="live-pill">ORACLE_SYNC</span>
          </div>
          <div className="t-primary">
            {tvl} <small>ETH</small>
          </div>
          <div className="t-foot">
            <span>
              VALUATION: <strong style={{ color: "var(--ink-bone)" }}>{tvlUsd}</strong> ({ethOraclePrice}/ETH)
            </span>
            <span>ACTIVE BLADES IN RACK: {activeRigs}</span>
          </div>
        </div>

        {/* Cell 02 */}
        <div className="t-cell">
          <div className="t-index">
            <span>02 // VIRTUAL_HASHRATE</span>
            <span>DOMINANCE: {shareNum.toFixed(2)}%</span>
          </div>
          <div className="t-primary">
            {poolHr.val} <small>{poolHr.unit}</small>
          </div>
          <div className="t-foot">
            <LedGauge activeCount={shareLeds} tone="phosphor" />
            <span>
              YOUR OUTPUT:{" "}
              <strong style={{ color: "var(--phosphor)" }}>
                {minerHr.val} {minerHr.unit}
              </strong>
            </span>
          </div>
        </div>

        {/* Cell 03 */}
        <div className="t-cell">
          <div className="t-index">
            <span>03 // EMISSION_RATE</span>
            <span>CAP: 21.0M</span>
          </div>
          <div className="t-primary">
            {rate} <small>MINE/s</small>
          </div>
          <div className="t-foot">
            <span>FORMULA: Synthetix O(1) Integral</span>
            <span>ZERO PARTICIPANT LOOPS</span>
          </div>
        </div>

        {/* Cell 04 */}
        <div className="t-cell">
          <div className="t-index">
            <span>04 // HALVING_EPOCH #{String(epoch).padStart(2, "0")}</span>
            <span>NEXT: ÷2 RATE</span>
          </div>
          <div className="t-primary">{formatCountdown(poolSummary?.timeUntilNextHalving)}</div>
          <div className="t-foot">
            <LedGauge activeCount={epochLeds} tone="amber" />
            <span>EPOCH CYCLE PROGRESS ({Math.round(elapsedPct * 100)}%)</span>
          </div>
        </div>
      </div>

      <div className="clock-bench">
        <span className="clock-bench-label">
          <FastForward size={13} color="var(--amber-hot)" />
          TEST_BENCH // EVM CLOCK OVERRIDE (HARDHAT 31337):
        </span>
        <div className="clock-switches">
          <button className="hw-btn hw-btn-sm" onClick={() => onSimulateTime(3600, "1 oră")}>
            [+01H]
          </button>
          <button className="hw-btn hw-btn-sm" onClick={() => onSimulateTime(24 * 3600, "24 ore")}>
            [+24H]
          </button>
          <button
            className="hw-btn hw-btn-sm"
            onClick={() => onSimulateTime(7 * 24 * 3600, "7 zile (Halving + Unlock Silver)")}
          >
            [+07D // HALVING & SILVER]
          </button>
          <button
            className="hw-btn hw-btn-sm"
            onClick={() => onSimulateTime(30 * 24 * 3600, "30 zile (Unlock Gold)")}
          >
            [+30D // GOLD]
          </button>
        </div>
      </div>
    </section>
  );
}
