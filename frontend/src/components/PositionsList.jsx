import React from "react";
import { ethers } from "ethers";
import { Lock, Unlock, AlertOctagon } from "lucide-react";

const TIER_CODES = [
  "FLEX_BLADE [1.00×]",
  "SILVER_RACK [1.25×]",
  "GOLD_CLUSTER [1.50×]",
  "DIAMOND_ASIC [2.00×]",
];

function formatRemaining(unlockTime, nowSec) {
  const diff = unlockTime - nowSec;
  if (diff <= 0) return "UNLOCKED // 0% FEE";
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  return `LOCKED ${String(d).padStart(2, "0")}d:${String(h).padStart(2, "0")}h:${String(m).padStart(2, "0")}m`;
}

export function PositionsList({
  account,
  positions,
  chainTimestamp,
  txPending,
  onUnstake,
}) {
  const activePositions = positions.filter((p) => p.active);
  const closedPositions = positions.filter((p) => !p.active);

  return (
    <div className="module-bay">
      <div className="module-header">
        <div className="module-title">
          <span className="module-code">MOD-03</span>
          <span>Rack Rig-uri Active ({activePositions.length})</span>
        </div>
        <span className="module-spec">ARCHIVED: {closedPositions.length}</span>
      </div>

      <div className="module-body">
        {!account ? (
          <div className="empty-bay">
            [NO_OPERATOR_SESSION] Conectează portofelul MetaMask pentru telemetria rig-urilor proprii.
          </div>
        ) : activePositions.length === 0 ? (
          <div className="empty-bay">
            [RACK_EMPTY] Niciun rig pornit pe acest cont. Alocă ETH în MOD-01 pentru a începe
            extracția de tokeni MINE.
          </div>
        ) : (
          <div className="blades-list">
            {activePositions.map((pos) => {
              const isLocked = chainTimestamp < pos.unlockTime;
              const mhs = ((Number(ethers.formatEther(pos.baseEffectiveStake)) || 0) * 100).toFixed(2);
              return (
                <div key={pos.id} className="blade-row">
                  <div className="blade-info">
                    <span className="blade-id">BLADE #{String(pos.id).padStart(2, "0")}</span>
                    <div>
                      <div className="blade-spec-main">
                        {Number(ethers.formatEther(pos.ethAmount)).toFixed(4)} ETH //{" "}
                        <span style={{ color: "var(--amber-hot)" }}>
                          {TIER_CODES[pos.tierId] || `TIER_${pos.tierId}`}
                        </span>
                      </div>
                      <div className="blade-spec-sub">
                        BASE_OUT: <strong>{mhs} MH/s</strong> •{" "}
                        <span className={isLocked ? "status-locked" : "status-unlocked"}>
                          {isLocked ? (
                            <Lock size={11} style={{ verticalAlign: "baseline" }} />
                          ) : (
                            <Unlock size={11} style={{ verticalAlign: "baseline" }} />
                          )}{" "}
                          {formatRemaining(pos.unlockTime, chainTimestamp)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="blade-controls">
                    {!isLocked ? (
                      <button
                        className="hw-btn hw-btn-phosphor hw-btn-sm"
                        disabled={txPending}
                        onClick={() => onUnstake(pos.id, false)}
                      >
                        <Unlock size={12} />
                        UNSTAKE → ESCROW
                      </button>
                    ) : (
                      <>
                        <button
                          className="hw-btn hw-btn-sm"
                          disabled={txPending}
                          onClick={() => onUnstake(pos.id, false)}
                          title="Demonstrează capturarea erorii custom PositionStillLocked"
                        >
                          UNSTAKE
                        </button>
                        <button
                          className="hw-btn hw-btn-danger hw-btn-sm"
                          disabled={txPending}
                          onClick={() => onUnstake(pos.id, true)}
                          title="Ejectare anticipată cu penalizare 10% către rezerva protocolului"
                        >
                          <AlertOctagon size={12} />
                          EJECT (-10%)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
