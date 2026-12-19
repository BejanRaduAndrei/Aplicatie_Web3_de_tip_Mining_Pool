import React, { useState, useEffect } from "react";
import { ArrowUpRight } from "lucide-react";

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
    <div className="module-bay">
      <div className="module-header">
        <div className="module-title">
          <span className="module-code">MOD-01</span>
          <span>Alocare Hardware Rig (Stake ETH)</span>
        </div>
        <span className="module-spec">MIN_DEPOSIT: 0.001 ETH</span>
      </div>

      <form onSubmit={handleSubmit} className="module-body">
        <div>
          <div className="field-label-row">
            <span>INPUT_CAPITAL // ETHEREUM</span>
            <span>1.00 ETH = 100.00 MH/s BASE</span>
          </div>
          <div className="terminal-amount-box">
            <span className="terminal-unit-prefix">ETH</span>
            <input
              type="number"
              step="0.001"
              min="0"
              placeholder="0.500"
              value={ethAmount}
              onChange={(e) => setEthAmount(e.target.value)}
              className="terminal-eth-input"
            />
            <div className="keycap-strip">
              {["0.1", "0.5", "1.0", "5.0"].map((val) => (
                <button
                  key={val}
                  type="button"
                  className="keycap-btn"
                  onClick={() => setEthAmount(val)}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="field-label-row">
            <span>SELECT_CARTRIDGE // LOCK MULTIPLIER</span>
            <span>EARLY EJECT PENALTY: 10%</span>
          </div>
          <div className="cartridge-grid">
            {displayTiers.map((tier, idx) => {
              const days = Math.round(tier.lockDuration / 86400);
              const mult = (tier.multiplierBps / 10000).toFixed(2);
              const isSelected = selectedTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTier(tier.id)}
                  className={`cartridge ${isSelected ? "active" : ""}`}
                >
                  <div className="cartridge-head">
                    <span className="cartridge-mult">{mult}×</span>
                    <span className="cartridge-lock">
                      {days === 0 ? "UNLOCKED" : `${String(days).padStart(2, "0")}D LOCK`}
                    </span>
                  </div>
                  <div className="cartridge-name">{tier.name}</div>
                  <div className="cartridge-bars">
                    {[0, 1, 2, 3].map((b) => (
                      <span key={b} className={`c-bar ${b <= idx ? "lit" : ""}`} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="preflight-receipt">
          <div className="receipt-line">
            <span className="receipt-key">EXPECTED_HASHRATE_OUT</span>
            <span className="receipt-val phosphor">{expectedMhs} MH/s</span>
          </div>
          <div className="receipt-line">
            <span className="receipt-key">ESTIMATED_GAS (ethers.js)</span>
            <span className="receipt-val">
              {!account
                ? "WALLET_DISCONNECTED"
                : estimating
                  ? "CALCULATING..."
                  : gasInfo?.error
                    ? "REVERT_PREDICTED"
                    : gasInfo
                      ? `${Number(gasInfo.gasUnits).toLocaleString()} units (~${Number(gasInfo.costEth).toFixed(6)} ETH @ ${gasInfo.gweiPrice} Gwei)`
                      : "ENTER >= 0.001 ETH"}
            </span>
          </div>

          <div className="receipt-divider" />

          <div className="receipt-line">
            <span className="receipt-key">GAS_LIMIT_OVERRIDE (gasLimit)</span>
            <div className="gas-cap-controls">
              <input
                type="number"
                min="21000"
                step="1000"
                placeholder="AUTO +20%"
                value={customGasLimit}
                onChange={(e) => {
                  setManualGasMode(true);
                  setCustomGasLimit(e.target.value);
                }}
                className="gas-cap-input"
              />
              {manualGasMode && (
                <button
                  type="button"
                  className="hw-btn hw-btn-sm"
                  onClick={() => {
                    setManualGasMode(false);
                    setCustomGasLimit(gasInfo?.recommendedGasLimit || "");
                  }}
                >
                  AUTO
                </button>
              )}
            </div>
          </div>

          {gasInfo?.error && <div className="receipt-err">{gasInfo.error}</div>}
        </div>

        <button
          type="submit"
          className="hw-btn hw-btn-amber hw-btn-full"
          disabled={txPending || !account || numericEth <= 0}
        >
          {txPending
            ? "EXECUTING ON-CHAIN TRANSACTION..."
            : `IGNITE RIG // STAKE ${ethAmount || 0} ETH`}
          <ArrowUpRight size={16} />
        </button>
      </form>
    </div>
  );
}
