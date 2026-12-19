import React from "react";
import { ethers } from "ethers";
import { Activity, Layers, Flame, Timer, FastForward } from "lucide-react";

function formatHashrate(khsBig) {
  const khs = Number(khsBig || 0n);
  if (khs >= 1_000_000) return `${(khs / 1_000_000).toFixed(2)} GH/s`;
  if (khs >= 1_000) return `${(khs / 1_000).toFixed(2)} MH/s`;
  return `${khs.toFixed(0)} KH/s`;
}

function formatCountdown(seconds) {
  if (!seconds || seconds <= 0) return "Plafon Halving atins";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${d}z ${h}h ${m}m`;
}

function formatUsdFromCents(cents) {
  const dollars = (Number(cents || 0) / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `$${dollars}`;
}

export function PoolStats({ poolSummary, minerSummary, onSimulateTime }) {
  const tvl = poolSummary ? Number(ethers.formatEther(poolSummary.totalStakedETH)).toFixed(4) : "0.0000";
  const rate = poolSummary ? Number(ethers.formatEther(poolSummary.currentRewardRate)).toFixed(4) : "2.0000";
  const epoch = poolSummary ? poolSummary.currentEpoch : 0;
  const activeRigs = poolSummary ? poolSummary.activePositionsCount : 0;

  const tvlUsd = formatUsdFromCents(poolSummary?.tvlUsdCents);
  const ethOraclePrice = formatUsdFromCents(poolSummary?.ethPriceUsdCents);

  const poolHashrate = formatHashrate(poolSummary?.totalVirtualHashrateKhs);
  const minerHashrate = formatHashrate(minerSummary?.virtualHashrateKhs);

  const sharePercent =
    poolSummary &&
    minerSummary &&
    poolSummary.totalEffectiveStake > 0n &&
    minerSummary.effectiveStake > 0n
      ? (
          (Number(minerSummary.effectiveStake) / Number(poolSummary.totalEffectiveStake)) *
          100
        ).toFixed(2)
      : "0.00";

  return (
    <section className="stats-section">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-header">
            <span>Total ETH la Staking (TVL)</span>
            <Layers size={18} className="accent-cyan" />
          </div>
          <div className="stat-value">{tvl} ETH</div>
          <div className="stat-sub">
            Oracle: <strong>{tvlUsd}</strong> ({ethOraclePrice}/ETH) • {activeRigs} rig-uri
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span>Hashrate Virtual Pool</span>
            <Activity size={18} className="accent-emerald" />
          </div>
          <div className="stat-value">{poolHashrate}</div>
          <div className="stat-sub">
            Cota ta: <strong>{minerHashrate}</strong> ({sharePercent}%)
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span>Rată Emisie Curentă</span>
            <Flame size={18} className="accent-amber" />
          </div>
          <div className="stat-value">{rate} MINE/s</div>
          <div className="stat-sub">Acumulare O(1) prin rewardPerTokenStored</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span>Epoca de Halving #{epoch}</span>
            <Timer size={18} className="accent-purple" />
          </div>
          <div className="stat-value">{formatCountdown(poolSummary?.timeUntilNextHalving)}</div>
          <div className="stat-sub">Până la următoarea înjumătățire a emisiei</div>
        </div>
      </div>

      <div className="dev-sim-bar">
        <span className="dev-sim-title">
          <FastForward size={15} />
          Simulator Timp Hardhat (Demo Live Lock & Halving):
        </span>
        <div className="dev-sim-buttons">
          <button className="btn btn-ghost-sm" onClick={() => onSimulateTime(3600, "1 oră")}>
            +1 Oră
          </button>
          <button className="btn btn-ghost-sm" onClick={() => onSimulateTime(24 * 3600, "1 zi")}>
            +1 Zi
          </button>
          <button
            className="btn btn-ghost-sm"
            onClick={() => onSimulateTime(7 * 24 * 3600, "7 zile (1 Epocă Halving)")}
          >
            +7 Zile (Deblocare Silver & Halving)
          </button>
          <button className="btn btn-ghost-sm" onClick={() => onSimulateTime(30 * 24 * 3600, "30 zile")}>
            +30 Zile (Deblocare Gold)
          </button>
        </div>
      </div>
    </section>
  );
}
