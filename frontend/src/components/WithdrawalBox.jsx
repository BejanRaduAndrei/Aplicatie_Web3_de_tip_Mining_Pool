import React, { useState } from "react";
import { ethers } from "ethers";
import { ArrowDownToLine, Flame, Coins } from "lucide-react";

export function WithdrawalBox({
  account,
  minerSummary,
  liveEarnedWei,
  mineBalance,
  overclockCosts,
  overclockBonuses,
  txPending,
  onEstimateActionGas,
  onWithdrawETH,
  onClaimRewards,
  onUpgradeOverclock,
}) {
  const [gasTelemetry, setGasTelemetry] = useState("");

  const pendingEth = minerSummary?.pendingETH || 0n;
  const currentLvl = minerSummary?.overclockLevel || 0;
  const nextLvl = currentLvl < 3 ? currentLvl + 1 : null;
  const nextCost = nextLvl ? overclockCosts[nextLvl] || 0n : 0n;
  const nextBonusPct = nextLvl ? Number(overclockBonuses[nextLvl] || 0n) / 100 : 20;

  const formattedEarned = Number(ethers.formatEther(liveEarnedWei)).toFixed(4);
  const [earnedWhole, earnedDec] = formattedEarned.split(".");

  const previewGas = async (method, label) => {
    const est = await onEstimateActionGas(method);
    if (est) {
      setGasTelemetry(
        `EST_GAS [${label}]: ${Number(est.gasUnits).toLocaleString()} units (~${Number(est.costEth).toFixed(6)} ETH)`
      );
    } else {
      setGasTelemetry("");
    }
  };

  return (
    <div className="module-bay">
      <div className="module-header">
        <div className="module-title">
          <span className="module-code">MOD-02</span>
          <span>Seif Extracție & Overclock</span>
        </div>
        <span className="module-spec">PATTERN: PULL_OVER_PUSH</span>
      </div>

      <div className="module-body">
        {/* 1. Recompense ERC-20 MINE */}
        <div className="accumulator-display">
          <div className="acc-top">
            <span>UNCLAIMED YIELD // ERC-20 MINE</span>
            <span style={{ color: liveEarnedWei > 0n ? "var(--phosphor)" : "var(--ink-dim)" }}>
              {liveEarnedWei > 0n ? "● ACCUMULATING O(1)" : "○ IDLE"}
            </span>
          </div>
          <div className="acc-digits">
            <span>{earnedWhole}</span>
            <span className="decimals">.{earnedDec}</span>
            <span className="unit">MINE</span>
          </div>
          <button
            className="hw-btn hw-btn-amber hw-btn-full"
            disabled={txPending || !account || liveEarnedWei === 0n}
            onMouseEnter={() => previewGas("claimRewards", "claimRewards()")}
            onClick={onClaimRewards}
          >
            <Coins size={15} />
            EXTRACT YIELD // claimRewards()
          </button>
        </div>

        {/* 2. Withdrawal Pattern ETH Buffer */}
        <div className="pipeline-box">
          <div className="pipeline-schematic">
            <span>1. ACTIVE_RIG</span>
            <span>──unstake()──►</span>
            <span className={`pipeline-step ${pendingEth > 0n ? "lit" : ""}`}>
              2. ESCROW_BUFFER
            </span>
            <span>──withdrawETH()──►</span>
            <span>3. WALLET</span>
          </div>

          <div className="escrow-readout">
            <span className="module-spec">PENDING_ETH_WITHDRAWAL:</span>
            <span className={`escrow-amount ${pendingEth > 0n ? "ready" : ""}`}>
              {Number(ethers.formatEther(pendingEth)).toFixed(4)}{" "}
              <small style={{ fontSize: "0.8rem", color: "var(--ink-mid)" }}>ETH</small>
            </span>
          </div>

          <button
            className="hw-btn hw-btn-phosphor hw-btn-full"
            disabled={txPending || !account || pendingEth === 0n}
            onMouseEnter={() => previewGas("withdrawETH", "withdrawETH()")}
            onClick={onWithdrawETH}
          >
            <ArrowDownToLine size={15} />
            PULL ETH TO WALLET // withdrawETH()
          </button>
        </div>

        {/* 3. Overclock Token-Burn Module */}
        <div className="overclock-bay">
          <div className="oc-top">
            <span className="oc-title">
              <Flame
                size={13}
                style={{ verticalAlign: "text-bottom", marginRight: 6, color: "var(--amber-hot)" }}
              />
              CORE OVERCLOCK // LVL {currentLvl}/3 (+{(minerSummary?.overclockBps || 0) / 100}%)
            </span>
            <span className="module-spec">ERC-20 APPROVE + BURN</span>
          </div>

          <div className="oc-stages">
            {[
              { lvl: 1, label: "LVL 1 // +5%" },
              { lvl: 2, label: "LVL 2 // +10%" },
              { lvl: 3, label: "LVL 3 // +20%" },
            ].map((st) => (
              <div key={st.lvl} className={`oc-stage ${currentLvl >= st.lvl ? "active" : ""}`}>
                {st.label}
              </div>
            ))}
          </div>

          <div className="oc-footer">
            <span>
              {nextLvl
                ? `Cost upgrade: ${Number(ethers.formatEther(nextCost)).toFixed(0)} MINE (ars permanent)`
                : "Tensiune maximă activă pe toate rig-urile contului."}
            </span>
            {nextLvl && (
              <button
                className="hw-btn hw-btn-sm"
                disabled={txPending || !account || mineBalance < nextCost}
                onClick={onUpgradeOverclock}
                title={
                  mineBalance < nextCost
                    ? `Necesită ${ethers.formatEther(nextCost)} MINE în portofel`
                    : "Aprobă și arde MINE pentru Overclock"
                }
              >
                BURN {Number(ethers.formatEther(nextCost)).toFixed(0)} MINE → +{nextBonusPct}%
              </button>
            )}
          </div>
        </div>

        {gasTelemetry && (
          <div className="module-spec" style={{ color: "var(--amber-hot)" }}>
            {gasTelemetry}
          </div>
        )}
      </div>
    </div>
  );
}
