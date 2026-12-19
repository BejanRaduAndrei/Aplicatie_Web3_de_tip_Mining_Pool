import { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import contractAddresses from "../contracts/contractAddresses.json";
import MineTokenABI from "../contracts/MineTokenABI.json";
import MiningPoolABI from "../contracts/MiningPoolABI.json";
import { parseWeb3Error } from "../utils/ethErrors";

const LOCAL_RPC_URL = "http://127.0.0.1:8545";
const HARDHAT_CHAIN_ID = 31337;

// Provider persistent cu staticNetwork (fără latența de 20s din cache-ul BlockTracker al MetaMask!)
const hardhatStaticNet = ethers.Network.from(HARDHAT_CHAIN_ID);
const fastLocalProvider = new ethers.JsonRpcProvider(LOCAL_RPC_URL, hardhatStaticNet, {
  staticNetwork: hardhatStaticNet,
  pollingInterval: 1000,
});

const poolInterface = new ethers.Interface(MiningPoolABI);
const tokenInterface = new ethers.Interface(MineTokenABI);

export function useMiningPool() {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [ethBalance, setEthBalance] = useState(0n);
  const [mineBalance, setMineBalance] = useState(0n);
  const [mineAllowance, setMineAllowance] = useState(0n);

  const [poolSummary, setPoolSummary] = useState(null);
  const [minerSummary, setMinerSummary] = useState(null);
  const [tiers, setTiers] = useState([]);
  const [positions, setPositions] = useState([]);
  const [overclockCosts, setOverclockCosts] = useState([0n, 0n, 0n, 0n]);
  const [overclockBonuses, setOverclockBonuses] = useState([0n, 500n, 1000n, 2000n]);
  const [events, setEvents] = useState([]);
  const [chainTimestamp, setChainTimestamp] = useState(Math.floor(Date.now() / 1000));

  // Recompense interpolate live la secundă între blocurile Ethereum
  const [liveEarnedWei, setLiveEarnedWei] = useState(0n);
  const lastSyncRef = useRef({ earnedWei: 0n, syncedAtMs: Date.now() });

  const [txPending, setTxPending] = useState(false);
  const [txStatus, setTxStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [contractsReady, setContractsReady] = useState(false);

  const activeChainKey = String(chainId || contractAddresses.defaultChainId || HARDHAT_CHAIN_ID);
  const addresses =
    contractAddresses[activeChainKey] || contractAddresses[String(HARDHAT_CHAIN_ID)] || null;

  /**
   * Returnează provider-ul de citire: pe Hardhat 31337 citește direct din RPC-ul local
   * (actualizare în <30ms, ocolind cache-ul de ~20 secunde din MetaMask BlockTracker).
   */
  const getReadProvider = useCallback(async () => {
    if (!chainId || chainId === HARDHAT_CHAIN_ID) {
      return fastLocalProvider;
    }
    if (window.ethereum && contractAddresses[String(chainId)]) {
      return new ethers.BrowserProvider(window.ethereum);
    }
    return fastLocalProvider;
  }, [chainId]);

  /**
   * Încarcă evenimentele recente + starea completă a pool-ului și a minerului conectat.
   */
  const refreshAll = useCallback(async () => {
    if (!addresses?.MiningPool || !addresses?.MineToken) return;
    try {
      const provider = await getReadProvider();
      const code = await provider.getCode(addresses.MiningPool);
      if (!code || code === "0x") {
        setContractsReady(false);
        return;
      }
      setContractsReady(true);

      const pool = new ethers.Contract(addresses.MiningPool, MiningPoolABI, provider);
      const token = new ethers.Contract(addresses.MineToken, MineTokenABI, provider);

      let [latestBlock, summary, allTiers, c1, c2, c3] = await Promise.all([
        provider.getBlock("latest"),
        pool.getPoolSummary(),
        pool.getAllTiers(),
        pool.overclockCostMine(1),
        pool.overclockCostMine(2),
        pool.overclockCostMine(3),
      ]);

      // Auto-heal pentru MetaMask BlockTracker cache după repornirea nodului local Hardhat (evită "Received invalid block tag N")
      if (latestBlock && latestBlock.number < 64) {
        try {
          await fastLocalProvider.send("hardhat_mine", ["0x40"]);
          latestBlock = await provider.getBlock("latest");
        } catch (_) {
          // ignoră dacă nu este Hardhat Network
        }
      }

      if (latestBlock) {
        setChainTimestamp(Number(latestBlock.timestamp));
      }

      setPoolSummary({
        totalStakedETH: summary.totalStakedETH,
        totalEffectiveStake: summary.totalEffectiveStake,
        totalVirtualHashrateKhs: summary.totalVirtualHashrateKhs,
        currentEpoch: Number(summary.currentEpoch),
        currentRewardRate: summary.currentRewardRate,
        timeUntilNextHalving: Number(summary.timeUntilNextHalving),
        rewardPerTokenCurrent: summary.rewardPerTokenCurrent,
        activePositionsCount: Number(summary.activePositionsCount),
        penaltyReserveETH: summary.penaltyReserveETH,
        ethPriceUsdCents: Number(summary.ethPriceUsdCents || 0n),
        tvlUsdCents: Number(summary.tvlUsdCents || 0n),
      });

      setTiers(
        allTiers.map((t, idx) => ({
          id: idx,
          name: t.name,
          lockDuration: Number(t.lockDuration),
          multiplierBps: Number(t.multiplierBps),
          enabled: t.enabled,
        }))
      );
      setOverclockCosts([0n, c1, c2, c3]);
      setOverclockBonuses([0n, 500n, 1000n, 2000n]);

      if (account) {
        const [ethBal, mBal, allowance, mSummary, rawPositions] = await Promise.all([
          provider.getBalance(account),
          token.balanceOf(account),
          token.allowance(account, addresses.MiningPool),
          pool.getMinerSummary(account),
          pool.getUserPositions(account),
        ]);

        setEthBalance(ethBal);
        setMineBalance(mBal);
        setMineAllowance(allowance);

        setMinerSummary({
          stakedETH: mSummary.stakedETH,
          effectiveStake: mSummary.effectiveStake,
          virtualHashrateKhs: mSummary.virtualHashrateKhs,
          earnedRewards: mSummary.earnedRewards,
          pendingETH: mSummary.pendingETH,
          overclockLevel: Number(mSummary.overclockLevel),
          overclockBps: Number(mSummary.overclockBps),
          positionCount: Number(mSummary.positionCount),
        });

        lastSyncRef.current = {
          earnedWei: mSummary.earnedRewards,
          syncedAtMs: Date.now(),
        };
        setLiveEarnedWei(mSummary.earnedRewards);

        setPositions(
          rawPositions.map((p) => ({
            id: Number(p.id),
            ethAmount: p.ethAmount,
            baseEffectiveStake: p.baseEffectiveStake,
            startTime: Number(p.startTime),
            unlockTime: Number(p.unlockTime),
            tierId: Number(p.tierId),
            active: p.active,
          }))
        );
      }

      // Încarcă ultimele evenimente din blockchain (istoric recent)
      const fromBlock = latestBlock ? Math.max(0, latestBlock.number - 1000) : 0;
      const [stakedLogs, unstakedLogs, withdrawnLogs, claimedLogs, overclockLogs, halvingLogs] =
        await Promise.all([
          pool.queryFilter(pool.filters.Staked(), fromBlock),
          pool.queryFilter(pool.filters.Unstaked(), fromBlock),
          pool.queryFilter(pool.filters.EthWithdrawn(), fromBlock),
          pool.queryFilter(pool.filters.RewardClaimed(), fromBlock),
          pool.queryFilter(pool.filters.OverclockUpgraded(), fromBlock),
          pool.queryFilter(pool.filters.EpochHalving(), fromBlock),
        ]);

      const formatted = [
        ...stakedLogs.map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          type: "Staked",
          blockNumber: l.blockNumber,
          txHash: l.transactionHash,
          miner: l.args.miner,
          detail: `+${Number(ethers.formatEther(l.args.ethAmount)).toFixed(4)} ETH (Rig #${l.args.positionId}, Tier ${l.args.tierId})`,
        })),
        ...unstakedLogs.map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          type: l.args.earlyExit ? "EarlyUnstake" : "Unstaked",
          blockNumber: l.blockNumber,
          txHash: l.transactionHash,
          miner: l.args.miner,
          detail: `${Number(ethers.formatEther(l.args.ethCredited)).toFixed(4)} ETH → Balanță Retragere (Rig #${l.args.positionId})`,
        })),
        ...withdrawnLogs.map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          type: "EthWithdrawn",
          blockNumber: l.blockNumber,
          txHash: l.transactionHash,
          miner: l.args.miner,
          detail: `${Number(ethers.formatEther(l.args.amount)).toFixed(4)} ETH retrași în portofel (Pull)`,
        })),
        ...claimedLogs.map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          type: "RewardClaimed",
          blockNumber: l.blockNumber,
          txHash: l.transactionHash,
          miner: l.args.miner,
          detail: `${Number(ethers.formatEther(l.args.amount)).toFixed(2)} MINE revendicați`,
        })),
        ...overclockLogs.map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          type: "Overclock",
          blockNumber: l.blockNumber,
          txHash: l.transactionHash,
          miner: l.args.miner,
          detail: `Nivel ${l.args.newLevel} (+${Number(l.args.bonusBps) / 100}% Hashrate, ars ${Number(ethers.formatEther(l.args.burnedMine)).toFixed(0)} MINE)`,
        })),
        ...halvingLogs.map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          type: "Halving",
          blockNumber: l.blockNumber,
          txHash: l.transactionHash,
          miner: "Protocol",
          detail: `Epoca #${l.args.newEpoch} — Rată nouă: ${ethers.formatEther(l.args.newRewardRate)} MINE/s`,
        })),
      ]
        .sort((a, b) => b.blockNumber - a.blockNumber)
        .slice(0, 25);

      setEvents(formatted);
    } catch (err) {
      console.warn("Refresh state warning:", err);
    }
  }, [account, addresses, getReadProvider]);

  /**
   * Conectează portofelul MetaMask.
   */
  const connectWallet = useCallback(async () => {
    setErrorMsg("");
    if (!window.ethereum) {
      setErrorMsg(
        "Extensia MetaMask nu a fost detectată în browser! Instalează MetaMask pentru a semna tranzacții."
      );
      return;
    }
    try {
      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await browserProvider.send("eth_requestAccounts", []);
      const network = await browserProvider.getNetwork();
      setAccount(accounts[0] || null);
      setChainId(Number(network.chainId));
    } catch (err) {
      setErrorMsg(parseWeb3Error(err, [poolInterface, tokenInterface]));
    }
  }, []);

  /**
   * Comută / adaugă automat rețeaua Hardhat Localhost (Chain ID 31337) în MetaMask.
   */
  const switchToHardhatNetwork = useCallback(async () => {
    if (!window.ethereum) return;
    setErrorMsg("");
    const hexChainId = "0x7a69"; // 31337
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId }],
      });
    } catch (switchErr) {
      if (switchErr.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: hexChainId,
                chainName: "Hardhat Localhost 31337",
                rpcUrls: [LOCAL_RPC_URL],
                nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
              },
            ],
          });
        } catch (addErr) {
          setErrorMsg(parseWeb3Error(addErr));
        }
      } else {
        setErrorMsg(parseWeb3Error(switchErr));
      }
    }
  }, []);

  /**
   * Estimează gas-ul (unități + cost în ETH) pentru funcția stake(tierId).
   */
  const estimateStakeGas = useCallback(
    async (ethAmountStr, tierId) => {
      if (!account || !addresses?.MiningPool) return null;
      const num = Number(ethAmountStr);
      if (!ethAmountStr || Number.isNaN(num) || num < 0.001) return null;

      try {
        const provider = await getReadProvider();
        const pool = new ethers.Contract(addresses.MiningPool, MiningPoolABI, provider);
        const value = ethers.parseEther(ethAmountStr);

        const [gasUnits, feeData] = await Promise.all([
          pool.stake.estimateGas(tierId, { value, from: account }),
          provider.getFeeData(),
        ]);

        const pricePerGas = feeData.maxFeePerGas || feeData.gasPrice || ethers.parseUnits("2", "gwei");
        const estimatedCostWei = gasUnits * pricePerGas;

        return {
          gasUnits: gasUnits.toString(),
          recommendedGasLimit: ((gasUnits * 120n) / 100n).toString(),
          costEth: ethers.formatEther(estimatedCostWei),
          gweiPrice: Number(ethers.formatUnits(pricePerGas, "gwei")).toFixed(2),
        };
      } catch (err) {
        return {
          error: parseWeb3Error(err, [poolInterface, tokenInterface]),
        };
      }
    },
    [account, addresses, getReadProvider]
  );

  /**
   * Estimează gas-ul pentru o metodă arbitrară de pe MiningPool (claimRewards, withdrawETH, unstake etc.).
   */
  const estimateContractActionGas = useCallback(
    async (methodName, args = []) => {
      if (!account || !addresses?.MiningPool) return null;
      try {
        const provider = await getReadProvider();
        const pool = new ethers.Contract(addresses.MiningPool, MiningPoolABI, provider);

        const [gasUnits, feeData] = await Promise.all([
          pool[methodName].estimateGas(...args, { from: account }),
          provider.getFeeData(),
        ]);
        const pricePerGas = feeData.maxFeePerGas || feeData.gasPrice || ethers.parseUnits("2", "gwei");
        return {
          gasUnits: gasUnits.toString(),
          costEth: ethers.formatEther(gasUnits * pricePerGas),
        };
      } catch (_) {
        return null;
      }
    },
    [account, addresses, getReadProvider]
  );

  /**
   * Helper unificat pentru execuția tranzacțiilor cu estimare de gas + tratarea erorilor.
   */
  const executeTx = useCallback(
    async (label, txBuilder) => {
      if (!window.ethereum || !account) {
        setErrorMsg("Conectează mai întâi portofelul MetaMask.");
        return false;
      }
      setErrorMsg("");
      setSuccessMsg("");
      setTxPending(true);
      setTxStatus(`${label} — Estimare gas & confirmare în MetaMask...`);

      try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const net = await provider.getNetwork();
        if (Number(net.chainId) !== HARDHAT_CHAIN_ID && !contractAddresses[String(Number(net.chainId))]) {
          throw new Error(
            `Rețea greșită în MetaMask (chainId ${net.chainId}). Comută pe Hardhat Localhost (31337).`
          );
        }

        const signer = await provider.getSigner();
        const readProv = await getReadProvider();
        const pool = new ethers.Contract(addresses.MiningPool, MiningPoolABI, signer);
        const token = new ethers.Contract(addresses.MineToken, MineTokenABI, signer);
        const readPool = new ethers.Contract(addresses.MiningPool, MiningPoolABI, readProv);
        const readToken = new ethers.Contract(addresses.MineToken, MineTokenABI, readProv);

        const tx = await txBuilder({ pool, token, readPool, readToken, signer, provider });
        setTxStatus(`${label} — Tranzacție trimisă (${tx.hash.slice(0, 10)}...), se așteaptă minarea...`);

        const receipt = await tx.wait();
        setSuccessMsg(
          `${label} finalizată în blocul #${receipt.blockNumber} (Gas folosit: ${receipt.gasUsed.toString()} unități).`
        );
        await refreshAll();
        return true;
      } catch (err) {
        const msg = String(err?.message || err?.info?.error?.message || "");
        const blockTagMatch = msg.match(/Received invalid block tag (\d+)\. Latest block number is (\d+)/i);
        if (blockTagMatch) {
          try {
            const needed = Math.max(5, Number(blockTagMatch[1]) - Number(blockTagMatch[2]) + 5);
            const rpc = new ethers.JsonRpcProvider(LOCAL_RPC_URL);
            await rpc.send("hardhat_mine", ["0x" + needed.toString(16)]);
            setErrorMsg(
              `Am sincronizat automat înălțimea blocului Hardhat cu cache-ul MetaMask (bloc #${Number(blockTagMatch[1]) + 5}). Apasă încă o dată pentru confirmare!`
            );
            return false;
          } catch (_) {
            // fallback
          }
        }
        const nonceMatch = msg.match(/Expected nonce to be (\d+) but got (\d+)/i);
        if (nonceMatch && account) {
          try {
            const targetNonce = Number(nonceMatch[2]);
            const rpc = new ethers.JsonRpcProvider(LOCAL_RPC_URL);
            await rpc.send("hardhat_setNonce", [account, "0x" + targetNonce.toString(16)]);
            setErrorMsg(
              `Am sincronizat automat Nonce-ul contului pe nodul Hardhat la #${targetNonce}! Apasă încă o dată pe buton și tranzacția va trece direct.`
            );
            return false;
          } catch (_) {
            // fallback la mesajul standard
          }
        }
        setErrorMsg(parseWeb3Error(err, [poolInterface, tokenInterface]));
        return false;
      } finally {
        setTxPending(false);
        setTxStatus("");
      }
    },
    [account, addresses, refreshAll]
  );

  // Acțiuni expuse către UI
  const stakeETH = useCallback(
    async (ethAmountStr, tierId, customGasLimit = null) => {
      const value = ethers.parseEther(ethAmountStr);
      return executeTx("Depunere ETH în Mining Pool", async ({ pool, readPool }) => {
        let gasLimit;
        if (customGasLimit && /^\d+$/.test(String(customGasLimit)) && BigInt(customGasLimit) > 0n) {
          gasLimit = BigInt(customGasLimit);
        } else {
          const gasEstimate = await readPool.stake.estimateGas(tierId, { value, from: account });
          gasLimit = (gasEstimate * 120n) / 100n;
        }
        return pool.stake(tierId, { value, gasLimit });
      });
    },
    [account, executeTx]
  );

  const unstakePosition = useCallback(
    async (positionId, early = false) => {
      const fn = early ? "earlyUnstake" : "unstake";
      const label = early ? `Deblocare anticipată Rig #${positionId}` : `Deblocare Rig #${positionId}`;
      return executeTx(label, async ({ pool, readPool }) => {
        const gasEstimate = await readPool[fn].estimateGas(positionId, { from: account });
        return pool[fn](positionId, { gasLimit: (gasEstimate * 120n) / 100n });
      });
    },
    [account, executeTx]
  );

  const withdrawPendingETH = useCallback(async () => {
    return executeTx("Retragere ETH (Withdrawal Pattern)", async ({ pool, readPool }) => {
      const gasEstimate = await readPool.withdrawETH.estimateGas({ from: account });
      return pool.withdrawETH({ gasLimit: (gasEstimate * 120n) / 100n });
    });
  }, [account, executeTx]);

  const claimMineRewards = useCallback(async () => {
    return executeTx("Revendicare Recompense MINE", async ({ pool, readPool }) => {
      const gasEstimate = await readPool.claimRewards.estimateGas({ from: account });
      return pool.claimRewards({ gasLimit: (gasEstimate * 120n) / 100n });
    });
  }, [account, executeTx]);

  const upgradeOverclock = useCallback(async () => {
    if (!minerSummary) return false;
    const nextLvl = minerSummary.overclockLevel + 1;
    const cost = overclockCosts[nextLvl] || 0n;

    if (mineAllowance < cost) {
      const approved = await executeTx(
        `Aprobare ${ethers.formatEther(cost)} MINE pentru Overclock`,
        async ({ token, readToken }) => {
          const gasEst = await readToken.approve.estimateGas(addresses.MiningPool, cost, {
            from: account,
          });
          return token.approve(addresses.MiningPool, cost, { gasLimit: (gasEst * 120n) / 100n });
        }
      );
      if (!approved) return false;
    }

    return executeTx(`Upgrade Overclock la Nivel ${nextLvl}`, async ({ pool, readPool }) => {
      const gasEst = await readPool.upgradeOverclock.estimateGas({ from: account });
      return pool.upgradeOverclock({ gasLimit: (gasEst * 120n) / 100n });
    });
  }, [account, minerSummary, overclockCosts, mineAllowance, addresses, executeTx]);

  /**
   * Faucet local (exclusiv pentru Hardhat / Anvil Chain ID 31337):
   * alimentează instant contul MetaMask conectat cu 100 ETH de test din contul #0 Hardhat.
   */
  const requestTestEthFaucet = useCallback(async () => {
    if (!account) {
      setErrorMsg("Conectează mai întâi portofelul MetaMask.");
      return;
    }
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const rpc = new ethers.JsonRpcProvider(LOCAL_RPC_URL);
      const faucetWallet = new ethers.Wallet(
        "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
        rpc
      );
      const tx = await faucetWallet.sendTransaction({
        to: account,
        value: ethers.parseEther("100"),
      });
      await tx.wait();
      setSuccessMsg("Faucet Local: +100 ETH de test au fost trimiși în contul tău MetaMask!");
      await refreshAll();
    } catch (err) {
      setErrorMsg("Faucet-ul local este disponibil doar când nodul Hardhat rulează pe 127.0.0.1:8545.");
    }
  }, [account, refreshAll]);

  /**
   * Utilitar de prezentare (exclusiv pe nodul local Hardhat 31337):
   * avansează timpul EVM pentru demonstrarea live a deblocării Rig-urilor și a epocilor de Halving.
   */
  const simulateTimeJump = useCallback(
    async (secondsToAdvance, label) => {
      setErrorMsg("");
      setSuccessMsg("");
      try {
        await fastLocalProvider.send("evm_increaseTime", [secondsToAdvance]);
        await fastLocalProvider.send("evm_mine", []);
        await refreshAll();
        setSuccessMsg(`EVM CLOCK OVERRIDE: timpul blockchain a avansat instant cu ${label}!`);
      } catch (err) {
        setErrorMsg("Simulatorul de timp este disponibil doar când rulează `npx hardhat node` pe portul 8545.");
      }
    },
    [refreshAll]
  );

  // Detectare inițială portofel + ascultători accountsChanged / chainChanged
  useEffect(() => {
    if (!window.ethereum) {
      refreshAll();
      return;
    }

    const init = async () => {
      try {
        const browserProvider = new ethers.BrowserProvider(window.ethereum);
        const [accounts, net] = await Promise.all([
          browserProvider.send("eth_accounts", []),
          browserProvider.getNetwork(),
        ]);
        if (accounts.length > 0) setAccount(accounts[0]);
        setChainId(Number(net.chainId));
      } catch (_) {
        // fallback silențios pe read-only
      }
    };
    init();

    const handleAccounts = (accs) => setAccount(accs[0] || null);
    const handleChain = (hexId) => setChainId(parseInt(hexId, 16));

    window.ethereum.on("accountsChanged", handleAccounts);
    window.ethereum.on("chainChanged", handleChain);
    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccounts);
      window.ethereum.removeListener("chainChanged", handleChain);
    };
  }, [refreshAll]);

  // Reîncărcare la schimbare cont / rețea
  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Subscriere LIVE la evenimentele din Smart Contract (contract.on)
  useEffect(() => {
    if (!addresses?.MiningPool || !contractsReady) return;
    let poolContract = null;
    let cancelled = false;

    const subscribeEvents = async () => {
      try {
        const provider = await getReadProvider();
        if (cancelled) return;
        poolContract = new ethers.Contract(addresses.MiningPool, MiningPoolABI, provider);

        const onAnyPoolEvent = () => {
          refreshAll();
        };

        poolContract.on("Staked", onAnyPoolEvent);
        poolContract.on("Unstaked", onAnyPoolEvent);
        poolContract.on("EthWithdrawn", onAnyPoolEvent);
        poolContract.on("RewardClaimed", onAnyPoolEvent);
        poolContract.on("OverclockUpgraded", onAnyPoolEvent);
        poolContract.on("EpochHalving", onAnyPoolEvent);
      } catch (_) {
        // ignoră erorile temporare de conexiune RPC
      }
    };

    subscribeEvents();
    const pollId = setInterval(refreshAll, 10000);

    return () => {
      cancelled = true;
      clearInterval(pollId);
      if (poolContract) {
        poolContract.removeAllListeners();
      }
    };
  }, [addresses, contractsReady, getReadProvider, refreshAll]);

  // Ticker local 1s pentru afișarea fluidă în timp real a tokenilor MINE minați
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        !poolSummary ||
        !minerSummary ||
        poolSummary.totalEffectiveStake === 0n ||
        minerSummary.effectiveStake === 0n
      ) {
        return;
      }
      const elapsedMs = BigInt(Math.max(0, Date.now() - lastSyncRef.current.syncedAtMs));
      const deltaWei =
        (poolSummary.currentRewardRate * minerSummary.effectiveStake * elapsedMs) /
        (poolSummary.totalEffectiveStake * 1000n);
      setLiveEarnedWei(lastSyncRef.current.earnedWei + deltaWei);
    }, 500);

    return () => clearInterval(timer);
  }, [poolSummary, minerSummary]);

  return {
    account,
    chainId,
    isCorrectNetwork: !chainId || chainId === HARDHAT_CHAIN_ID || Boolean(contractAddresses[String(chainId)]),
    contractsReady,
    addresses,
    ethBalance,
    mineBalance,
    mineAllowance,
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
    clearAlerts: () => {
      setErrorMsg("");
      setSuccessMsg("");
    },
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
  };
}
