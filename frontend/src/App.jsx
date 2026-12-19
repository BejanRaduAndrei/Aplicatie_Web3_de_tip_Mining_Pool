import React from "react";
import { Loader2 } from "lucide-react";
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
    requestTestEthFaucet,
    simulateTimeJump,
    refreshAll,
  } = useMiningPool();

  return (
    <div className="console-frame">
      <div className="spec-ribbon">
        <span>
          SYS.ARCH // <strong>SOLIDITY 0.8.24 + ETHERS.JS V6</strong>
        </span>
        <span>
          COMPLEXITY // <strong>O(1) REWARD_PER_TOKEN_STORED</strong>
        </span>
        <span>
          SECURITY // <strong>WITHDRAWAL_PATTERN + REENTRANCY_GUARD</strong>
        </span>
      </div>

      <Header
        account={account}
        chainId={chainId}
        isCorrectNetwork={isCorrectNetwork}
        ethBalance={ethBalance}
        mineBalance={mineBalance}
        onConnect={connectWallet}
        onSwitchNetwork={switchToHardhatNetwork}
        onFaucet={requestTestEthFaucet}
        onRefresh={refreshAll}
      />

      {!contractsReady && (
        <div className="diag-strip diag-info">
          <div className="diag-strip-left">
            <span className="diag-tag">RPC_OFFLINE</span>
            <span>
              Nodul local <code>127.0.0.1:8545</code> sau contractele nu răspund. Rulează{" "}
              <code>cd blockchain && npx hardhat node</code> și <code>npm run deploy:local</code>.
            </span>
          </div>
        </div>
      )}

      {txPending && txStatus && (
        <div className="diag-strip diag-pending">
          <div className="diag-strip-left">
            <Loader2 size={15} className="spin" />
            <span className="diag-tag">TX_FLIGHT</span>
            <span>{txStatus}</span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="diag-strip diag-error" onClick={clearAlerts}>
          <div className="diag-strip-left">
            <span className="diag-tag">REVERT_TRAP</span>
            <span>{errorMsg}</span>
          </div>
          <span className="module-spec">[DISMISS ×]</span>
        </div>
      )}

      {successMsg && (
        <div className="diag-strip diag-ok" onClick={clearAlerts}>
          <div className="diag-strip-left">
            <span className="diag-tag">CONFIRMED</span>
            <span>{successMsg}</span>
          </div>
          <span className="module-spec">[DISMISS ×]</span>
        </div>
      )}

      <PoolStats
        poolSummary={poolSummary}
        minerSummary={minerSummary}
        onSimulateTime={simulateTimeJump}
      />

      <main className="control-deck">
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

      <section className="lower-deck">
        <PositionsList
          account={account}
          positions={positions}
          chainTimestamp={chainTimestamp}
          txPending={txPending}
          onUnstake={unstakePosition}
        />

        <EventFeed events={events} />
      </section>

      <footer className="chassis-footer">
        <span>MINING_POOL: {addresses?.MiningPool}</span>
        <span>MINE_ERC20: {addresses?.MineToken}</span>
        <span>ETH_USD_ORACLE: {addresses?.EthUsdOracle || "ON_CHAIN"}</span>
      </footer>
    </div>
  );
}
