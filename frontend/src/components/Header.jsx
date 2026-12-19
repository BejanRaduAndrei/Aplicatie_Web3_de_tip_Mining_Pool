import React from "react";
import { ethers } from "ethers";
import { Wallet, AlertTriangle, RefreshCw, Droplets } from "lucide-react";

export function Header({
  account,
  chainId,
  isCorrectNetwork,
  ethBalance,
  mineBalance,
  onConnect,
  onSwitchNetwork,
  onFaucet,
  onRefresh,
}) {
  const shortAddr = account ? `${account.slice(0, 6)}..${account.slice(-4)}` : null;

  return (
    <header className="masthead">
      <div className="masthead-left">
        <div className="unit-stamp">
          <span>UNIT</span>
          <strong>#23</strong>
          <small>REV.A</small>
        </div>

        <div className="title-cluster">
          <h1>
            ETHERMINE
            <span className="title-tag">O(1) ACCUMULATOR</span>
          </h1>
          <p className="title-sub">
            ETH STAKING RIGS // LOCK MULTIPLIERS // HALVING EPOCHS // PULL-EXTRACTION
          </p>
        </div>
      </div>

      <div className="masthead-right">
        {account && (
          <div className="lcd-readout">
            <div className="lcd-cell">
              <span className="lcd-label">ETH_BALANCE</span>
              <span className="lcd-val">
                {Number(ethers.formatEther(ethBalance)).toFixed(4)} ETH
              </span>
            </div>
            <div className="lcd-sep" />
            <div className="lcd-cell">
              <span className="lcd-label">MINE_TOKEN</span>
              <span className="lcd-val amber">
                {Number(ethers.formatEther(mineBalance)).toFixed(2)} MINE
              </span>
            </div>
          </div>
        )}

        {account && !isCorrectNetwork && (
          <button className="hw-btn hw-btn-danger" onClick={onSwitchNetwork}>
            <AlertTriangle size={14} />
            SWITCH TO CHAIN 31337
          </button>
        )}

        {account && isCorrectNetwork && (
          <>
            <button
              className="hw-btn hw-btn-phosphor"
              onClick={onFaucet}
              title="Alimentează contul conectat cu 100 ETH locali de test"
            >
              <Droplets size={14} />
              +100 ETH FAUCET
            </button>
            <div className="chain-led-box">
              <span className="led-dot" />
              NET:{chainId || 31337}
            </div>
          </>
        )}

        <button className="hw-btn" onClick={onRefresh} title="Sincronizare stare on-chain">
          <RefreshCw size={14} />
        </button>

        <button className="hw-btn hw-btn-amber" onClick={onConnect}>
          <Wallet size={14} />
          {shortAddr ? `[${shortAddr}]` : "CONNECT WALLET"}
        </button>
      </div>
    </header>
  );
}
