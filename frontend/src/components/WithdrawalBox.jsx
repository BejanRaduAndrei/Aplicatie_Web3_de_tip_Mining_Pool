import React, { useState } from "react";
import { ethers } from "ethers";
import { ShieldCheck, Coins, ArrowDownToLine, Flame, Fuel } from "lucide-react";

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
  const [gasHint, setGasHint] = useState("");

  const pendingEth = minerSummary?.pendingETH || 0n;
  const currentLvl = minerSummary?.overclockLevel || 0;
  const nextLvl = currentLvl < 3 ? currentLvl + 1 : null;
  const nextCost = nextLvl ? overclockCosts[nextLvl] || 0n : 0n;
  const nextBonusPct = nextLvl ? Number(overclockBonuses[nextLvl] || 0n) / 100 : 20;

  const previewGas = async (method, label) => {
    const est = await onEstimateActionGas(method);
    if (est) {
      setGasHint(`${label}: ~${est.gasUnits} unități gas (~${Number(est.costEth).toFixed(6)} ETH)`);
    } else {
      setGasHint("");
    }
  };

  return (
    <div className="panel-card">
      <div className="panel-title-row">
        <h2>
          <ShieldCheck size={20} className="accent-emerald" />
          Withdrawal Pattern & Recompense ERC-20
        </h2>
        <span className="pill-subtle">Pull-over-Push</span>
      </div>

      <div className="withdrawal-grid">
        {/* Card 1: Recompense MINE live */}
        <div className="sub-card reward-highlight">
          <div className="sub-label">Recompense Minate (O(1) Live)</div>
          <div className="big-mono accent-amber">
            {Number(ethers.formatEther(liveEarnedWei)).toFixed(4)} <small>MINE</small>
          </div>
          <p className="sub-desc">
            Tokeni ERC-20 acumulați fără bucle peste participanți. La apăsarea butonului se execută{" "}
            <code>claimRewards()</code>.
          </p>
          <button
            className="btn btn-amber btn-block"
            disabled={txPending || !account || liveEarnedWei === 0n}
            onMouseEnter={() => previewGas("claimRewards", "Claim MINE")}
            onClick={onClaimRewards}
          >
            <Coins size={16} />
            Revendică MINE în Portofel
          </button>
        </div>

        {/* Card 2: Withdrawal Pattern ETH */}
        <div className="sub-card">
          <div className="sub-label">Balanță ETH Pregătită (Withdrawal Pattern)</div>
          <div className="big-mono accent-cyan">
            {Number(ethers.formatEther(pendingEth)).toFixed(4)} <small>ETH</small>
          </div>
          <p className="sub-desc">
            La <code>unstake()</code>, ETH-ul este creditat în <code>pendingEthWithdrawals</code>.
            Trage-l în siguranță prin <code>withdrawETH()</code>.
          </p>
          <button
            className="btn btn-cyan btn-block"
            disabled={txPending || !account || pendingEth === 0n}
            onMouseEnter={() => previewGas("withdrawETH", "Withdraw ETH")}
            onClick={onWithdrawETH}
          >
            <ArrowDownToLine size={16} />
            Retrage ETH Disponibil (Pull)
          </button>
        </div>
      </div>

      {/* Card 3: Overclock Boost (ERC-20 Approve + Burn) */}
      <div className="overclock-strip">
        <div>
          <div className="overclock-title">
            <Flame size={16} className="accent-purple" />
            Overclock Cont Miner: <strong>Nivel {currentLvl}/3</strong> (+
            {(minerSummary?.overclockBps || 0) / 100}% Hashrate Global)
          </div>
          <div className="overclock-desc">
            {nextLvl
              ? `Arde ${Number(ethers.formatEther(nextCost)).toFixed(0)} MINE (Approve + Burn) pentru upgrade permanent la +${nextBonusPct}% pe toate rig-urile tale.`
              : "Nivelul maxim de Overclock (+20% Hashrate) este activ pe contul tău!"}
          </div>
        </div>
        {nextLvl && (
          <button
            className="btn btn-purple"
            disabled={txPending || !account || mineBalance < nextCost}
            onClick={onUpgradeOverclock}
            title={
              mineBalance < nextCost
                ? `Ai nevoie de ${ethers.formatEther(nextCost)} MINE în portofel`
                : "Executare approve + burnForBoost"
            }
          >
            Upgrade (+{nextBonusPct}%) • {Number(ethers.formatEther(nextCost)).toFixed(0)} MINE
          </button>
        )}
      </div>

      {gasHint && (
        <div className="gas-hint-footer">
          <Fuel size={13} /> {gasHint}
        </div>
      )}
    </div>
  );
}
