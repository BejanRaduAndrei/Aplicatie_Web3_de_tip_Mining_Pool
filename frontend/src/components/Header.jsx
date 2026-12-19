import React from "react";
import { ethers } from "ethers";
import { Cpu, Wallet, AlertTriangle, RefreshCw, Coins } from "lucide-react";

export function Header({
  account,
  chainId,
  isCorrectNetwork,
  ethBalance,
  mineBalance,
  onConnect,
  onSwitchNetwork,
  onRefresh,
}) {
  const shortAddr = account ? `${account.slice(0, 6)}...${account.slice(-4)}` : null;

  return (
    <header className="top-header">
      <div className="brand-block">
        <div className="brand-icon">
          <Cpu size={24} />
        </div>
        <div>
          <h1>EtherMine Pool</h1>
          <p className="brand-subtitle">
            O(1) ETH Staking • Lock Multipliers • Halving Epochs • Withdrawal Pattern
          </p>
        </div>
      </div>

      <div className="header-actions">
        {account && (
          <div className="balances-pill">
            <span>
              <strong>{Number(ethers.formatEther(ethBalance)).toFixed(4)}</strong> ETH
            </span>
            <span className="divider">|</span>
            <span className="mine-badge">
              <Coins size={14} />
              <strong>{Number(ethers.formatEther(mineBalance)).toFixed(2)}</strong> MINE
            </span>
          </div>
        )}

        {account && !isCorrectNetwork && (
          <button className="btn btn-warning" onClick={onSwitchNetwork}>
            <AlertTriangle size={16} />
            Comută pe Hardhat (31337)
          </button>
        )}

        {account && isCorrectNetwork && (
          <span className="network-chip">
            <span className="dot-live" />
            Chain #{chainId || 31337}
          </span>
        )}

        <button className="btn btn-icon" onClick={onRefresh} title="Reîncarcă starea on-chain">
          <RefreshCw size={16} />
        </button>

        <button className="btn btn-primary" onClick={onConnect}>
          <Wallet size={16} />
          {shortAddr ? shortAddr : "Conectează MetaMask"}
        </button>
      </div>
    </header>
  );
}
