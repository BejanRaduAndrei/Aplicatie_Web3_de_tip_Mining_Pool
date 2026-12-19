import React from "react";
import { AlertCircle, CheckCircle2, Loader2, Terminal } from "lucide-react";
import { useMiningPool } from "./hooks/useMiningPool";
import { Header } from "./components/Header";
import { PoolStats } from "./components/PoolStats";
import { StakePanel } from "./components/StakePanel";
import { WithdrawalBox } from "./components/WithdrawalBox";
import { PositionsList } from "./components/PositionsList";
import { EventFeed } from "./components/EventFeed";

export default function App() {
  const {
    account,
    chainId,
    isCorrectNetwork,
    contractsReady,
    addresses,
    ethBalance,
    mineBalance,
    poolSummary,
    minerSummary,
    liveEarnedWei,
    tiers,
    positions,
    overclockCosts,
    overclockBonuses,
    events,
    chainTimestamp,
    txPending,
    txStatus,
    errorMsg,
    successMsg,
    clearAlerts,
    connectWallet,
    switchToHardhatNetwork,
    estimateStakeGas,
    estimateContractActionGas,
    stakeETH,
    unstakePosition,
    withdrawPendingETH,
    claimMineRewards,
    upgradeOverclock,
    simulateTimeJump,
    refreshAll,
  } = useMiningPool();

  return (
    <div className="app-shell">
      <Header
        account={account}
        chainId={chainId}
        isCorrectNetwork={isCorrectNetwork}
        ethBalance={ethBalance}
        mineBalance={mineBalance}
        onConnect={connectWallet}
        onSwitchNetwork={switchToHardhatNetwork}
        onRefresh={refreshAll}
      />

      {!contractsReady && (
        <div className="banner banner-info">
          <Terminal size={18} />
          <div>
            <strong>Nodul local sau contractele nu au fost detectate încă pe 127.0.0.1:8545.</strong>{" "}
            Pornește în terminal <code>cd blockchain && npx hardhat node</code> și în alt terminal{" "}
            <code>npm run deploy:local</code>.
          </div>
        </div>
      )}

      {txPending && txStatus && (
        <div className="banner banner-pending">
          <Loader2 size={18} className="spin" />
          <span>{txStatus}</span>
        </div>
      )}

      {errorMsg && (
        <div className="banner banner-error" onClick={clearAlerts}>
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="banner banner-success" onClick={clearAlerts}>
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      <PoolStats
        poolSummary={poolSummary}
        minerSummary={minerSummary}
        onSimulateTime={simulateTimeJump}
      />

      <main className="dashboard-grid">
        <StakePanel
          account={account}
          tiers={tiers}
          overclockBps={minerSummary?.overclockBps || 0}
          txPending={txPending}
          onEstimateGas={estimateStakeGas}
          onStake={stakeETH}
        />

        <WithdrawalBox
          account={account}
          minerSummary={minerSummary}
          liveEarnedWei={liveEarnedWei}
          mineBalance={mineBalance}
          overclockCosts={overclockCosts}
          overclockBonuses={overclockBonuses}
          txPending={txPending}
          onEstimateActionGas={estimateContractActionGas}
          onWithdrawETH={withdrawPendingETH}
          onClaimRewards={claimMineRewards}
          onUpgradeOverclock={upgradeOverclock}
        />
      </main>

      <section className="bottom-grid">
        <PositionsList
          account={account}
          positions={positions}
          chainTimestamp={chainTimestamp}
          txPending={txPending}
          onUnstake={unstakePosition}
        />

        <EventFeed events={events} />
      </section>

      <footer className="app-footer">
        <span>
          MiningPool: <code>{addresses?.MiningPool}</code>
        </span>
        <span>
          MineToken (ERC-20): <code>{addresses?.MineToken}</code>
        </span>
      </footer>
    </div>
  );
}
