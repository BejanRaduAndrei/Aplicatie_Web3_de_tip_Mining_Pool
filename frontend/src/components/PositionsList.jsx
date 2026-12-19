import React from "react";
import { ethers } from "ethers";
import { Server, Lock, Unlock, AlertOctagon } from "lucide-react";

const TIER_NAMES = [
  "Flex Rig (1.00x)",
  "Silver Rig (1.25x)",
  "Gold Rig (1.50x)",
  "Diamond ASIC (2.00x)",
];

function formatRemaining(unlockTime, nowSec) {
  const diff = unlockTime - nowSec;
  if (diff <= 0) return "Deblocat (0% penalizare)";
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  return `Blocat încă ${d}z ${h}h ${m}m`;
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
    <div className="panel-card">
      <div className="panel-title-row">
        <h2>
          <Server size={20} className="accent-purple" />
          Rig-urile Tale de Mining ({activePositions.length} active)
        </h2>
        {closedPositions.length > 0 && (
          <span className="pill-subtle">{closedPositions.length} închise anterior</span>
        )}
      </div>

      {!account ? (
        <div className="empty-state">
          Conectează portofelul MetaMask pentru a vedea și administra rig-urile tale de staking.
        </div>
      ) : activePositions.length === 0 ? (
        <div className="empty-state">
          Nu ai niciun rig activ momentan. Alocă ETH în panoul din stânga pentru a începe minarea de
          tokeni <strong>MINE</strong>!
        </div>
      ) : (
        <div className="positions-list">
          {activePositions.map((pos) => {
            const isLocked = chainTimestamp < pos.unlockTime;
            const mhs = ((Number(ethers.formatEther(pos.baseEffectiveStake)) || 0) * 100).toFixed(2);
            return (
              <div key={pos.id} className="position-item">
                <div className="pos-main">
                  <div className="pos-badge">Rig #{pos.id}</div>
                  <div>
                    <div className="pos-title">
                      {Number(ethers.formatEther(pos.ethAmount)).toFixed(4)} ETH •{" "}
                      <span className="accent-cyan">
                        {TIER_NAMES[pos.tierId] || `Tier ${pos.tierId}`}
                      </span>
                    </div>
                    <div className="pos-meta">
                      Putere bază: <strong>{mhs} MH/s</strong> •{" "}
                      <span className={isLocked ? "text-amber" : "text-emerald"}>
                        {isLocked ? <Lock size={12} /> : <Unlock size={12} />}{" "}
                        {formatRemaining(pos.unlockTime, chainTimestamp)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pos-actions">
                  {!isLocked ? (
                    <button
                      className="btn btn-emerald-sm"
                      disabled={txPending}
                      onClick={() => onUnstake(pos.id, false)}
                    >
                      <Unlock size={14} />
                      Unstake (100% ETH)
                    </button>
                  ) : (
                    <>
                      <button
                        className="btn btn-ghost-sm"
                        disabled={txPending}
                        onClick={() => onUnstake(pos.id, false)}
                        title="Testează tratarea erorii PositionStillLocked din smart contract"
                      >
                        Unstake Normal
                      </button>
                      <button
                        className="btn btn-danger-sm"
                        disabled={txPending}
                        onClick={() => onUnstake(pos.id, true)}
                        title="Deblocare anticipată cu penalizare 10% către rezerva pool-ului"
                      >
                        <AlertOctagon size={14} />
                        Early Unstake (-10%)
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
  );
}
