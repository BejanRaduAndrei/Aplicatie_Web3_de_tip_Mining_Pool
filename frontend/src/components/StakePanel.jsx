import React, { useState, useEffect } from "react";
import { Fuel, Lock, Zap, ArrowRightCircle, Sliders } from "lucide-react";

const FALLBACK_TIERS = [
  { id: 0, name: "Flex Rig (Fara Lock)", lockDuration: 0, multiplierBps: 10000 },
  { id: 1, name: "Silver Rig (7 Zile)", lockDuration: 7 * 86400, multiplierBps: 12500 },
  { id: 2, name: "Gold Rig (30 Zile)", lockDuration: 30 * 86400, multiplierBps: 15000 },
  { id: 3, name: "Diamond ASIC (90 Zile)", lockDuration: 90 * 86400, multiplierBps: 20000 },
];

export function StakePanel({
  account,
  tiers,
  overclockBps = 0,
  txPending,
  onEstimateGas,
  onStake,
}) {
  const [ethAmount, setEthAmount] = useState("0.5");
  const [selectedTier, setSelectedTier] = useState(1);
  const [gasInfo, setGasInfo] = useState(null);
  const [customGasLimit, setCustomGasLimit] = useState("");
  const [manualGasMode, setManualGasMode] = useState(false);
  const [estimating, setEstimating] = useState(false);

  const displayTiers = tiers.length > 0 ? tiers : FALLBACK_TIERS;
  const activeTier = displayTiers[selectedTier] || displayTiers[0];

  const numericEth = Number(ethAmount) || 0;
  const tierMultiplier = activeTier.multiplierBps / 10000;
  const overclockMultiplier = 1 + overclockBps / 10000;
  const expectedMhs = (numericEth * 100 * tierMultiplier * overclockMultiplier).toFixed(2);

  useEffect(() => {
    let active = true;
    if (!account || numericEth < 0.001) {
      setGasInfo(null);
      return;
    }

    setEstimating(true);
    const debounce = setTimeout(async () => {
      const est = await onEstimateGas(ethAmount, selectedTier);
      if (active) {
        setGasInfo(est);
        if (est?.recommendedGasLimit && !manualGasMode) {
          setCustomGasLimit(est.recommendedGasLimit);
        }
        setEstimating(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(debounce);
    };
  }, [account, ethAmount, selectedTier, numericEth, manualGasMode, onEstimateGas]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (numericEth <= 0) return;
    const limitToUse = customGasLimit && Number(customGasLimit) > 0 ? customGasLimit : null;
    const ok = await onStake(ethAmount, selectedTier, limitToUse);
    if (ok && !manualGasMode) {
      setGasInfo(null);
    }
  };

  return (
    <div className="panel-card">
      <div className="panel-title-row">
        <h2>
          <Zap size={20} className="accent-cyan" />
          Pornește un Rig Nou (Stake ETH)
        </h2>
        <span className="pill-subtle">Min. 0.001 ETH</span>
      </div>

      <form onSubmit={handleSubmit} className="stake-form">
        <div className="field-group">
          <label>Cantitate ETH de alocat în Pool</label>
          <div className="input-with-presets">
            <input
              type="number"
              step="0.001"
              min="0"
              placeholder="0.50"
              value={ethAmount}
              onChange={(e) => setEthAmount(e.target.value)}
              className="eth-input"
            />
            <div className="preset-btns">
              {["0.1", "0.5", "1.0", "5.0"].map((val) => (
                <button
                  key={val}
                  type="button"
                  className="btn-chip"
                  onClick={() => setEthAmount(val)}
                >
                  {val} ETH
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="field-group">
          <label>Alege Tier-ul de Mining (Multiplicator Hashrate)</label>
          <div className="tiers-grid">
            {displayTiers.map((tier) => {
              const days = Math.round(tier.lockDuration / 86400);
              const mult = (tier.multiplierBps / 10000).toFixed(2);
              const isSelected = selectedTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTier(tier.id)}
                  className={`tier-option ${isSelected ? "selected" : ""}`}
                >
                  <div className="tier-top">
                    <span className="tier-mult">{mult}x</span>
                    <span className="tier-lock">
                      <Lock size={12} />
                      {days === 0 ? "Flexibil" : `${days} zile`}
                    </span>
                  </div>
                  <div className="tier-name">{tier.name}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="preview-box">
          <div className="preview-row">
            <span>Putere de minare generată:</span>
            <strong className="accent-emerald">{expectedMhs} MH/s</strong>
          </div>
          <div className="preview-row">
            <span>
              <Fuel size={14} className="inline-icon" /> Cost Estimat (<code>estimateGas</code>):
            </span>
            <span className="mono-text">
              {!account
                ? "Conectează portofelul"
                : estimating
                  ? "Se estimează..."
                  : gasInfo?.error
                    ? "Va da revert (vezi eroarea)"
                    : gasInfo
                      ? `${gasInfo.gasUnits} gas (~${Number(gasInfo.costEth).toFixed(6)} ETH @ ${gasInfo.gweiPrice} Gwei)`
                      : "Introdu >= 0.001 ETH"}
            </span>
          </div>

          <div className="preview-row gas-limit-row">
            <span>
              <Sliders size={14} className="inline-icon" /> Fixare Limită Gas (<code>gasLimit</code>):
            </span>
            <div className="gas-limit-controls">
              <input
                type="number"
                min="21000"
                step="1000"
                placeholder="Auto (+20%)"
                value={customGasLimit}
                onChange={(e) => {
                  setManualGasMode(true);
                  setCustomGasLimit(e.target.value);
                }}
                className="gas-limit-input"
              />
              {manualGasMode && (
                <button
                  type="button"
                  className="btn-chip"
                  onClick={() => {
                    setManualGasMode(false);
                    setCustomGasLimit(gasInfo?.recommendedGasLimit || "");
                  }}
                >
                  Auto (+20%)
                </button>
              )}
            </div>
          </div>

          {gasInfo?.error && <div className="inline-gas-error">{gasInfo.error}</div>}
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={txPending || !account || numericEth <= 0}
        >
          <ArrowRightCircle size={18} />
          {txPending
            ? "Se procesează tranzacția..."
            : ` Alocă ${ethAmount || 0} ETH în ${activeTier.name}`}
        </button>
      </form>
    </div>
  );
}
