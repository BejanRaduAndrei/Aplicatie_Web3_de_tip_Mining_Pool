const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("MiningPool, MineToken & EthUsdOracle (O(1) Staking, OOP Interfaces, Withdrawal Pattern)", function () {
  const INITIAL_RATE = ethers.parseEther("2"); // 2 MINE / sec
  const EPOCH_DURATION = 7 * 24 * 60 * 60; // 7 zile (604800 sec)
  const INITIAL_ETH_USD_8DEC = 3200_00000000n; // $3,200.00

  async function deployFixture() {
    const [owner, alice, bob, carol] = await ethers.getSigners();

    const MineToken = await ethers.getContractFactory("MineToken");
    const mineToken = await MineToken.deploy(owner.address);

    const EthUsdOracle = await ethers.getContractFactory("EthUsdOracle");
    const oracle = await EthUsdOracle.deploy(INITIAL_ETH_USD_8DEC, owner.address);

    const MiningPool = await ethers.getContractFactory("MiningPool");
    const miningPool = await MiningPool.deploy(
      await mineToken.getAddress(),
      await oracle.getAddress(),
      INITIAL_RATE,
      EPOCH_DURATION,
      owner.address
    );

    await mineToken.setMiningPool(await miningPool.getAddress());

    return { mineToken, oracle, miningPool, owner, alice, bob, carol };
  }

  describe("1. Deployment & Controlul Accesului", function () {
    it("configurează corect tokenul MINE, Oracle-ul ETH/USD, rata de emisie și cele 4 Lock Tiers", async function () {
      const { mineToken, oracle, miningPool } = await deployFixture();

      expect(await mineToken.symbol()).to.equal("MINE");
      expect(await mineToken.miningPool()).to.equal(await miningPool.getAddress());
      expect(await miningPool.priceOracle()).to.equal(await oracle.getAddress());
      expect(await miningPool.initialRewardRate()).to.equal(INITIAL_RATE);
      expect(await miningPool.getTiersCount()).to.equal(4n);

      const tiers = await miningPool.getAllTiers();
      expect(tiers[0].multiplierBps).to.equal(10000n); // 1.00x
      expect(tiers[1].multiplierBps).to.equal(12500n); // 1.25x
      expect(tiers[2].multiplierBps).to.equal(15000n); // 1.50x
      expect(tiers[3].multiplierBps).to.equal(20000n); // 2.00x
    });

    it("blochează mintarea neautorizată pe MineToken și transferul direct de ETH către MiningPool", async function () {
      const { mineToken, miningPool, alice } = await deployFixture();

      await expect(
        mineToken.connect(alice).mintReward(alice.address, ethers.parseEther("100"))
      ).to.be.revertedWithCustomError(mineToken, "UnauthorizedMinter");

      await expect(
        alice.sendTransaction({
          to: await miningPool.getAddress(),
          value: ethers.parseEther("1"),
        })
      ).to.be.revertedWithCustomError(miningPool, "DirectEthTransferNotAllowed");
    });

    it("respinge sumele sub MIN_STAKE (0.001 ETH) și tier-urile invalide (prin _validateTierOrRevert private)", async function () {
      const { miningPool, alice } = await deployFixture();

      await expect(
        miningPool.connect(alice).stake(0, { value: ethers.parseEther("0.0001") })
      ).to.be.revertedWithCustomError(miningPool, "StakeAmountTooLow");

      await expect(
        miningPool.connect(alice).stake(9, { value: ethers.parseEther("1") })
      ).to.be.revertedWithCustomError(miningPool, "InvalidTier");
    });
  });

  describe("2. Formula O(1) (rewardPerTokenStored) & Distribuție Multi-Miner", function () {
    it("nu acumulează rewardPerToken când pool-ul este gol și calculează exact pentru un miner", async function () {
      const { mineToken, miningPool, alice } = await deployFixture();

      await time.increase(500);
      expect(await miningPool.rewardPerToken()).to.equal(0n);

      const txStake = await miningPool.connect(alice).stake(0, { value: ethers.parseEther("2") });
      const stakeReceipt = await txStake.wait();
      const stakeBlock = await ethers.provider.getBlock(stakeReceipt.blockNumber);

      await time.increaseTo(stakeBlock.timestamp + 100);

      // 100 sec * 2 MINE/sec = 200 MINE
      expect(await miningPool.earned(alice.address)).to.equal(ethers.parseEther("200"));

      await time.setNextBlockTimestamp(stakeBlock.timestamp + 101);
      await expect(miningPool.connect(alice).claimRewards())
        .to.emit(miningPool, "RewardClaimed")
        .withArgs(alice.address, ethers.parseEther("202"));

      expect(await mineToken.balanceOf(alice.address)).to.equal(ethers.parseEther("202"));
    });

    it("distribuie proporțional în O(1) între mai mulți mineri intrați la momente diferite", async function () {
      const { miningPool, alice, bob } = await deployFixture();

      const txA = await miningPool.connect(alice).stake(0, { value: ethers.parseEther("1") });
      const t0 = (await ethers.provider.getBlock((await txA.wait()).blockNumber)).timestamp;

      await time.setNextBlockTimestamp(t0 + 100);
      await miningPool.connect(bob).stake(0, { value: ethers.parseEther("3") });

      await time.increaseTo(t0 + 300);

      expect(await miningPool.earned(alice.address)).to.be.closeTo(
        ethers.parseEther("300"),
        ethers.parseEther("0.0001")
      );
      expect(await miningPool.earned(bob.address)).to.be.closeTo(
        ethers.parseEther("300"),
        ethers.parseEther("0.0001")
      );
    });
  });

  describe("3. Lock Tiers cu Multiplicatori & Epoci de Halving în O(1)", function () {
    it("aplică multiplicatorul 2.00x pentru Diamond ASIC față de 1.00x Flex la aceeași sumă ETH", async function () {
      const { miningPool, alice, bob } = await deployFixture();

      const txA = await miningPool.connect(alice).stake(0, { value: ethers.parseEther("1") });
      const t0 = (await ethers.provider.getBlock((await txA.wait()).blockNumber)).timestamp;

      await time.setNextBlockTimestamp(t0 + 1);
      await miningPool.connect(bob).stake(3, { value: ethers.parseEther("1") });

      const summary = await miningPool.getPoolSummary();
      expect(summary.totalStakedETH).to.equal(ethers.parseEther("2"));
      expect(summary.totalEffectiveStake).to.equal(ethers.parseEther("3"));
      expect(summary.totalVirtualHashrateKhs).to.equal(300_000n); // 300 MH/s

      await time.increaseTo(t0 + 301);

      expect(await miningPool.earned(alice.address)).to.be.closeTo(
        ethers.parseEther("202"),
        ethers.parseEther("0.0001")
      );
      expect(await miningPool.earned(bob.address)).to.be.closeTo(
        ethers.parseEther("400"),
        ethers.parseEther("0.0001")
      );
    });

    it("integrează exact recompensele peste mai multe granițe de Halving într-un singur salt O(1)", async function () {
      const { miningPool, alice } = await deployFixture();

      const genesis = Number(await miningPool.genesisTime());
      const startStake = genesis + 10;
      await time.setNextBlockTimestamp(startStake);
      await miningPool.connect(alice).stake(0, { value: ethers.parseEther("1") });

      const targetTime = genesis + 2 * EPOCH_DURATION + 100;
      await time.increaseTo(targetTime);

      const expectedEpoch0 = BigInt(EPOCH_DURATION - 10) * ethers.parseEther("2");
      const expectedEpoch1 = BigInt(EPOCH_DURATION) * ethers.parseEther("1");
      const expectedEpoch2 = 100n * ethers.parseEther("0.5");
      const expectedTotal = expectedEpoch0 + expectedEpoch1 + expectedEpoch2;

      expect(await miningPool.currentEpoch()).to.equal(2n);
      expect(await miningPool.currentRewardRate()).to.equal(ethers.parseEther("0.5"));
      expect(await miningPool.earned(alice.address)).to.equal(expectedTotal);

      await expect(miningPool.connect(alice).claimRewards()).to.emit(
        miningPool,
        "EpochHalving"
      );
    });
  });

  describe("4. Withdrawal Pattern (Pull-over-Push) & Penalizare Early Unstake", function () {
    it("creditează pendingEthWithdrawals la unstake și transferă ETH doar la withdrawETH()", async function () {
      const { miningPool, alice } = await deployFixture();
      const stakeVal = ethers.parseEther("1.5");

      await miningPool.connect(alice).stake(0, { value: stakeVal });
      await time.increase(50);

      await expect(miningPool.connect(alice).unstake(0))
        .to.emit(miningPool, "Unstaked")
        .withArgs(alice.address, 0n, stakeVal, 0n, false);

      expect(await miningPool.pendingEthWithdrawals(alice.address)).to.equal(stakeVal);
      expect(await miningPool.totalStakedETH()).to.equal(0n);
      expect(await ethers.provider.getBalance(await miningPool.getAddress())).to.equal(stakeVal);

      await expect(miningPool.connect(alice).withdrawETH())
        .to.changeEtherBalances([miningPool, alice], [-stakeVal, stakeVal]);

      expect(await miningPool.pendingEthWithdrawals(alice.address)).to.equal(0n);
      await expect(miningPool.connect(alice).withdrawETH()).to.be.revertedWithCustomError(
        miningPool,
        "NothingToWithdraw"
      );
    });

    it("blochează unstake normal înainte de termen, dar permite earlyUnstake cu 10% penalizare", async function () {
      const { miningPool, owner, alice } = await deployFixture();
      const stakeVal = ethers.parseEther("2");

      await miningPool.connect(alice).stake(1, { value: stakeVal });
      await time.increase(24 * 3600);

      await expect(miningPool.connect(alice).unstake(0)).to.be.revertedWithCustomError(
        miningPool,
        "PositionStillLocked"
      );

      const expectedNet = ethers.parseEther("1.8");
      const expectedPenalty = ethers.parseEther("0.2");

      await expect(miningPool.connect(alice).earlyUnstake(0))
        .to.emit(miningPool, "Unstaked")
        .withArgs(alice.address, 0n, expectedNet, expectedPenalty, true);

      expect(await miningPool.pendingEthWithdrawals(alice.address)).to.equal(expectedNet);
      expect(await miningPool.penaltyReserveETH()).to.equal(expectedPenalty);

      await expect(miningPool.connect(owner).collectPenaltyReserve(owner.address))
        .to.changeEtherBalances([miningPool, owner], [-expectedPenalty, expectedPenalty]);

      await expect(miningPool.connect(alice).withdrawETH())
        .to.changeEtherBalances([miningPool, alice], [-expectedNet, expectedNet]);
    });
  });

  describe("5. Overclock Boost (ERC-20 Approve + Burn Cross-Contract în O(1))", function () {
    it("arde tokeni MINE pentru +5% hashrate și păstrează invariantul totalEffectiveStake == 0 la ieșire", async function () {
      const { mineToken, miningPool, alice } = await deployFixture();

      await miningPool.connect(alice).stake(0, { value: ethers.parseEther("2") });
      await time.increase(60);
      await miningPool.connect(alice).claimRewards();

      const costLvl1 = ethers.parseEther("50");
      await mineToken.connect(alice).approve(await miningPool.getAddress(), costLvl1);

      await expect(miningPool.connect(alice).upgradeOverclock())
        .to.emit(miningPool, "OverclockUpgraded")
        .withArgs(alice.address, 1, 500n, costLvl1);

      expect(await mineToken.totalBurnedForBoost()).to.equal(costLvl1);
      expect(await miningPool.userEffectiveStake(alice.address)).to.equal(ethers.parseEther("2.1"));

      await miningPool.connect(alice).unstake(0);
      expect(await miningPool.userEffectiveStake(alice.address)).to.equal(0n);
      expect(await miningPool.totalEffectiveStake()).to.equal(0n);
    });
  });

  describe("6. Interfața IPriceOracle (EthUsdOracle) & Funcții Pure din MiningPool", function () {
    it("evaluează corect TVL-ul în USD prin Oracle și reflectă actualizările de preț", async function () {
      const { oracle, miningPool, owner, alice } = await deployFixture();

      // 2.5 ETH * $3,200.00 = $8,000.00 (800,000 cenți USD)
      await miningPool.connect(alice).stake(0, { value: ethers.parseEther("2.5") });
      const [tvlBefore, priceBefore] = await miningPool.getPoolTvlUsd();
      expect(priceBefore).to.equal(3200_00n);
      expect(tvlBefore).to.equal(8000_00n);

      // Actualizare preț ETH în Oracle la $4,000.00 -> TVL = $10,000.00
      await expect(oracle.connect(owner).updateEthUsdPrice(4000_00000000n)).to.emit(
        oracle,
        "EthPriceUpdated"
      );

      const summary = await miningPool.getPoolSummary();
      expect(summary.ethPriceUsdCents).to.equal(4000_00n);
      expect(summary.tvlUsdCents).to.equal(10000_00n);

      await expect(oracle.connect(owner).updateEthUsdPrice(0)).to.be.revertedWithCustomError(
        oracle,
        "InvalidOraclePrice"
      );
    });

    it("execută corect funcțiile external pure și public pure de pe MiningPool", async function () {
      const { miningPool } = await deployFixture();

      // 2 ETH * 1.50x (Gold Rig) * +10% Overclock = 3.3 ETH efectivi = 330,000 KH/s
      const [effWei, khs] = await miningPool.previewEffectiveHashrate(
        ethers.parseEther("2"),
        15_000,
        1_000
      );
      expect(effWei).to.equal(ethers.parseEther("3.3"));
      expect(khs).to.equal(330_000n);

      const usdCents = await miningPool.convertEthToUsdCents(
        ethers.parseEther("1.5"),
        3000_00000000n
      );
      expect(usdCents).to.equal(4500_00n); // $4,500.00
    });
  });
});
