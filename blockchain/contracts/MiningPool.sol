// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./interfaces/IMineToken.sol";
import "./interfaces/IPriceOracle.sol";
import "./libraries/MiningMath.sol";

/**
 * @title MiningPool
 * @notice Smart contract de tip Mining Pool / ETH Staking cu recompense în tokenul ERC-20 MINE.
 *
 * Caracteristici tehnice principale:
 *  1. Complexitate O(1) fără bucle peste participanți (acumulator Synthetix `rewardPerTokenStored`).
 *  2. 4 Lock Tiers ("Mining Rigs") cu multiplicatori de hashrate (1.00x, 1.25x, 1.50x, 2.00x).
 *  3. Epoci automate de Halving (înjumătățirea ratei de emisie la fiecare `epochDuration`), integrate în O(1).
 *  4. Overclock Boost: ardere de tokeni MINE (`approve` + `burnForBoost`) prin interfața `IMineToken`.
 *  5. Integrare Oracle (`IPriceOracle`): evaluarea on-chain în USD a TVL-ului din pool.
 *  6. Withdrawal Pattern (Pull-over-Push): deblocarea ETH creditează `pendingEthWithdrawals[miner]`,
 *     iar retragerea efectivă se face separat prin `withdrawETH()` respectând Checks-Effects-Interactions.
 *  7. Acoperă explicit toate tipurile de funcții Solidity: `external`, `public`, `internal`, `private`,
 *     `pure`, `view`, `payable` și `receive()`.
 */
contract MiningPool is Ownable, ReentrancyGuard, Pausable {
    using MiningMath for uint256;

    struct LockTier {
        string name;
        uint256 lockDuration;
        uint256 multiplierBps; // 10_000 = 1.00x
        bool enabled;
    }

    struct Position {
        uint256 id;
        uint256 ethAmount;
        uint256 baseEffectiveStake;
        uint256 startTime;
        uint256 unlockTime;
        uint8 tierId;
        bool active;
    }

    struct PoolSummary {
        uint256 totalStakedETH;
        uint256 totalEffectiveStake;
        uint256 totalVirtualHashrateKhs;
        uint256 currentEpoch;
        uint256 currentRewardRate;
        uint256 timeUntilNextHalving;
        uint256 rewardPerTokenCurrent;
        uint256 activePositionsCount;
        uint256 penaltyReserveETH;
        uint256 ethPriceUsdCents;
        uint256 tvlUsdCents;
    }

    struct MinerSummary {
        uint256 stakedETH;
        uint256 effectiveStake;
        uint256 virtualHashrateKhs;
        uint256 earnedRewards;
        uint256 pendingETH;
        uint8 overclockLevel;
        uint256 overclockBps;
        uint256 positionCount;
    }

    uint256 public constant MIN_STAKE = 0.001 ether;
    uint256 public constant EARLY_EXIT_PENALTY_BPS = 1_000; // 10% penalizare la early unstake
    uint8 public constant MAX_OVERCLOCK_LEVEL = 3;

    // Interacțiune decuplată prin interfețe OOP
    IMineToken public immutable mineToken;
    IPriceOracle public priceOracle;

    uint256 public immutable genesisTime;
    uint256 public immutable epochDuration;
    uint256 public immutable initialRewardRate;

    // Starea globală O(1) a recompenselor
    uint256 public rewardPerTokenStored;
    uint256 public lastUpdateTime;
    uint256 public lastRecordedEpoch;

    // Statistici globale ale pool-ului
    uint256 public totalStakedETH;
    uint256 public totalEffectiveStake;
    uint256 public activePositionsCount;

    // Withdrawal Pattern & rezervă penalizări
    uint256 public totalPendingWithdrawals;
    uint256 public penaltyReserveETH;
    mapping(address => uint256) public pendingEthWithdrawals;

    // Starea O(1) per participant
    mapping(address => uint256) public userStakedETH;
    mapping(address => uint256) public userBaseEffectiveStake;
    mapping(address => uint256) public userEffectiveStake;
    mapping(address => uint256) public userRewardPerTokenPaid;
    mapping(address => uint256) public rewards;
    mapping(address => uint8) public overclockLevel;

    // Configurații Tiers & Overclock
    LockTier[] public lockTiers;
    uint256[4] public overclockBonusBps = [0, 500, 1_000, 2_000]; // 0%, +5%, +10%, +20%
    uint256[4] public overclockCostMine = [0, 50 ether, 150 ether, 300 ether];

    mapping(address => Position[]) private _userPositions;

    // Custom Errors
    error InvalidMineToken();
    error InvalidPoolConfig();
    error StakeAmountTooLow(uint256 sent, uint256 minimum);
    error InvalidTier(uint8 tierId);
    error PositionNotFound(uint256 positionId);
    error PositionAlreadyClosed(uint256 positionId);
    error PositionStillLocked(uint256 positionId, uint256 unlockTime, uint256 currentTime);
    error PositionAlreadyUnlocked(uint256 positionId);
    error NothingToWithdraw();
    error NoRewardsToClaim();
    error MaxOverclockReached();
    error NoPenaltyReserve();
    error EthTransferFailed();
    error DirectEthTransferNotAllowed();

    // Evenimente
    event Staked(
        address indexed miner,
        uint256 indexed positionId,
        uint8 tierId,
        uint256 ethAmount,
        uint256 effectiveStake,
        uint256 unlockTime
    );
    event Unstaked(
        address indexed miner,
        uint256 indexed positionId,
        uint256 ethCredited,
        uint256 penaltyETH,
        bool earlyExit
    );
    event EthWithdrawn(address indexed miner, uint256 amount);
    event RewardClaimed(address indexed miner, uint256 amount);
    event OverclockUpgraded(
        address indexed miner,
        uint8 newLevel,
        uint256 bonusBps,
        uint256 burnedMine
    );
    event EpochHalving(uint256 indexed newEpoch, uint256 newRewardRate, uint256 timestamp);
    event PenaltyReserveCollected(address indexed recipient, uint256 amount);
    event PriceOracleUpdated(address indexed previousOracle, address indexed newOracle);

    /**
     * @dev Modifierul O(1) care sincronizează `rewardPerTokenStored` și recompensele contului
     *      înainte de orice modificare de miză sau claim.
     */
    modifier updateReward(address account) {
        rewardPerTokenStored = rewardPerToken();
        lastUpdateTime = block.timestamp;

        uint256 epochNow = currentEpoch();
        if (epochNow > lastRecordedEpoch) {
            lastRecordedEpoch = epochNow;
            emit EpochHalving(epochNow, currentRewardRate(), block.timestamp);
        }

        if (account != address(0)) {
            rewards[account] = earned(account);
            userRewardPerTokenPaid[account] = rewardPerTokenStored;
        }
        _;
    }

    constructor(
        address _mineToken,
        address _priceOracle,
        uint256 _initialRewardRate,
        uint256 _epochDuration,
        address _initialOwner
    ) Ownable(_initialOwner) {
        if (_mineToken == address(0)) revert InvalidMineToken();
        if (_initialRewardRate == 0 || _epochDuration == 0) revert InvalidPoolConfig();

        mineToken = IMineToken(_mineToken);
        if (_priceOracle != address(0)) {
            priceOracle = IPriceOracle(_priceOracle);
        }
        initialRewardRate = _initialRewardRate;
        epochDuration = _epochDuration;
        genesisTime = block.timestamp;
        lastUpdateTime = block.timestamp;

        // Inițializarea celor 4 Lock Tiers (Mining Rigs)
        lockTiers.push(LockTier("Flex Rig (Fara Lock)", 0, 10_000, true));          // 1.00x
        lockTiers.push(LockTier("Silver Rig (7 Zile)", 7 days, 12_500, true));      // 1.25x
        lockTiers.push(LockTier("Gold Rig (30 Zile)", 30 days, 15_000, true));      // 1.50x
        lockTiers.push(LockTier("Diamond ASIC (90 Zile)", 90 days, 20_000, true));  // 2.00x
    }

    /*//////////////////////////////////////////////////////////////
                    FUNCȚII PURE & VIEW (O(1) + ORACLE)
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice Funcție `external pure`: simulează hashrate-ul virtual fără citirea stării blockchain.
     */
    function previewEffectiveHashrate(
        uint256 ethAmountWei,
        uint256 tierMultiplierBps,
        uint256 overclockBps
    ) external pure returns (uint256 effectiveStakeWei, uint256 virtualHashrateKhs) {
        uint256 baseEff = ethAmountWei.calculateEffectiveStake(tierMultiplierBps);
        effectiveStakeWei = baseEff.applyOverclockBoost(overclockBps);
        virtualHashrateKhs = effectiveStakeWei.toVirtualHashrateKhs();
    }

    /**
     * @notice Funcție `public pure`: convertește o sumă în wei și un preț Oracle (8 zecimale) în USD cenți.
     */
    function convertEthToUsdCents(
        uint256 ethWei,
        uint256 oraclePrice8Dec
    ) public pure returns (uint256) {
        // oraclePrice8Dec are 8 zecimale -> / 1e6 păstrează 2 zecimale (cenți USD)
        return (ethWei * oraclePrice8Dec) / (1e18 * 1e6);
    }

    /**
     * @notice Interoghează contractul extern Oracle (`IPriceOracle`) pentru TVL-ul în USD.
     */
    function getPoolTvlUsd()
        public
        view
        returns (uint256 tvlUsdCents, uint256 ethPriceUsdCents)
    {
        if (address(priceOracle) == address(0)) {
            return (0, 0);
        }
        (uint256 rawPrice, ) = priceOracle.getLatestEthUsdPrice();
        ethPriceUsdCents = rawPrice / 1e6;
        tvlUsdCents = convertEthToUsdCents(totalStakedETH, rawPrice);
    }

    function currentEpoch() public view returns (uint256) {
        return MiningMath.currentEpoch(block.timestamp, genesisTime, epochDuration);
    }

    function currentRewardRate() public view returns (uint256) {
        return MiningMath.epochRewardRate(initialRewardRate, currentEpoch());
    }

    function timeUntilNextHalving() public view returns (uint256) {
        uint256 epochNow = currentEpoch();
        if (epochNow >= MiningMath.MAX_HALVINGS) {
            return 0;
        }
        uint256 nextBoundary = genesisTime + (epochNow + 1) * epochDuration;
        return nextBoundary > block.timestamp ? nextBoundary - block.timestamp : 0;
    }

    /**
     * @notice Returnează valoarea la zi a acumulatorului global `rewardPerToken` în O(1).
     */
    function rewardPerToken() public view returns (uint256) {
        if (totalEffectiveStake == 0) {
            return rewardPerTokenStored;
        }
        uint256 emitted = MiningMath.calculateEmittedRewards(
            lastUpdateTime,
            block.timestamp,
            genesisTime,
            epochDuration,
            initialRewardRate
        );
        return rewardPerTokenStored.calculateRewardPerToken(emitted, totalEffectiveStake);
    }

    /**
     * @notice Returnează în O(1) totalul de tokeni MINE câștigați și încă nerevendicați de `account`.
     */
    function earned(address account) public view returns (uint256) {
        return
            userEffectiveStake[account].calculateEarned(
                rewardPerToken(),
                userRewardPerTokenPaid[account],
                rewards[account]
            );
    }

    /*//////////////////////////////////////////////////////////////
                    ACȚIUNI UTILIZATOR (STAKING & POOL)
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice Depune ETH (`external payable`) în Mining Pool alegând un Lock Tier.
     */
    function stake(uint8 tierId) external payable nonReentrant whenNotPaused updateReward(msg.sender) {
        if (msg.value < MIN_STAKE) {
            revert StakeAmountTooLow(msg.value, MIN_STAKE);
        }
        _validateTierOrRevert(tierId);

        LockTier memory tier = lockTiers[tierId];
        uint256 baseEffective = msg.value.calculateEffectiveStake(tier.multiplierBps);
        uint256 unlockTime = block.timestamp + tier.lockDuration;
        uint256 positionId = _userPositions[msg.sender].length;

        _userPositions[msg.sender].push(
            Position({
                id: positionId,
                ethAmount: msg.value,
                baseEffectiveStake: baseEffective,
                startTime: block.timestamp,
                unlockTime: unlockTime,
                tierId: tierId,
                active: true
            })
        );

        userStakedETH[msg.sender] += msg.value;
        totalStakedETH += msg.value;
        activePositionsCount += 1;

        userBaseEffectiveStake[msg.sender] += baseEffective;
        _syncEffectiveStake(msg.sender);

        emit Staked(
            msg.sender,
            positionId,
            tierId,
            msg.value,
            userEffectiveStake[msg.sender],
            unlockTime
        );
    }

    /**
     * @notice Oprește o poziție ajunsă la maturitate și creditează ETH-ul în `pendingEthWithdrawals`
     *         conform Withdrawal Pattern (Pull-over-Push).
     */
    function unstake(uint256 positionId) external nonReentrant updateReward(msg.sender) {
        Position storage pos = _getActivePosition(msg.sender, positionId);
        if (block.timestamp < pos.unlockTime) {
            revert PositionStillLocked(positionId, pos.unlockTime, block.timestamp);
        }

        uint256 ethAmount = pos.ethAmount;
        _closePositionState(msg.sender, pos);

        pendingEthWithdrawals[msg.sender] += ethAmount;
        totalPendingWithdrawals += ethAmount;

        emit Unstaked(msg.sender, positionId, ethAmount, 0, false);
    }

    /**
     * @notice Permite închiderea anticipată a unei poziții încă blocate, cu o penalizare de 10%
     *         direcționată către rezerva pool-ului, restul fiind creditat în `pendingEthWithdrawals`.
     */
    function earlyUnstake(uint256 positionId) external nonReentrant updateReward(msg.sender) {
        Position storage pos = _getActivePosition(msg.sender, positionId);
        if (block.timestamp >= pos.unlockTime) {
            revert PositionAlreadyUnlocked(positionId);
        }

        uint256 ethAmount = pos.ethAmount;
        _closePositionState(msg.sender, pos);

        (uint256 penalty, uint256 netAmount) = ethAmount.calculateEarlyExitPenalty(
            EARLY_EXIT_PENALTY_BPS
        );

        penaltyReserveETH += penalty;
        pendingEthWithdrawals[msg.sender] += netAmount;
        totalPendingWithdrawals += netAmount;

        emit Unstaked(msg.sender, positionId, netAmount, penalty, true);
    }

    /**
     * @notice Withdrawal Pattern (Pull): retrage efectiv în portofel ETH-ul disponibil din `pendingEthWithdrawals`.
     */
    function withdrawETH() external nonReentrant {
        uint256 amount = pendingEthWithdrawals[msg.sender];
        if (amount == 0) {
            revert NothingToWithdraw();
        }

        // Checks-Effects-Interactions
        pendingEthWithdrawals[msg.sender] = 0;
        totalPendingWithdrawals -= amount;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) {
            revert EthTransferFailed();
        }

        emit EthWithdrawn(msg.sender, amount);
    }

    /**
     * @notice Revendică (Pull) recompensele acumulate în tokenul ERC-20 MINE prin interfața `IMineToken`.
     */
    function claimRewards() external nonReentrant updateReward(msg.sender) {
        uint256 reward = rewards[msg.sender];
        if (reward == 0) {
            revert NoRewardsToClaim();
        }

        // Checks-Effects-Interactions
        rewards[msg.sender] = 0;
        mineToken.mintReward(msg.sender, reward);

        emit RewardClaimed(msg.sender, reward);
    }

    /**
     * @notice Arde tokeni MINE (necesită `mineToken.approve`) pentru a crește permanent
     *         multiplicatorul de Overclock al contului (+5%, +10%, +20%), tot în O(1).
     */
    function upgradeOverclock() external nonReentrant whenNotPaused updateReward(msg.sender) {
        uint8 currentLevel = overclockLevel[msg.sender];
        if (currentLevel >= MAX_OVERCLOCK_LEVEL) {
            revert MaxOverclockReached();
        }

        uint8 nextLevel = currentLevel + 1;
        uint256 cost = overclockCostMine[nextLevel];

        overclockLevel[msg.sender] = nextLevel;
        _syncEffectiveStake(msg.sender);

        mineToken.burnForBoost(msg.sender, cost);

        emit OverclockUpgraded(msg.sender, nextLevel, overclockBonusBps[nextLevel], cost);
    }

    /*//////////////////////////////////////////////////////////////
                            ADMINISTRARE
    //////////////////////////////////////////////////////////////*/

    function setPriceOracle(address _newOracle) external onlyOwner {
        address old = address(priceOracle);
        priceOracle = IPriceOracle(_newOracle);
        emit PriceOracleUpdated(old, _newOracle);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Retrage exclusiv penalizările colectate în `penaltyReserveETH`.
     */
    function collectPenaltyReserve(address recipient) external onlyOwner nonReentrant {
        uint256 amount = penaltyReserveETH;
        if (amount == 0) {
            revert NoPenaltyReserve();
        }
        address target = recipient == address(0) ? owner() : recipient;
        penaltyReserveETH = 0;

        (bool success, ) = payable(target).call{value: amount}("");
        if (!success) {
            revert EthTransferFailed();
        }

        emit PenaltyReserveCollected(target, amount);
    }

    /*//////////////////////////////////////////////////////////////
                    FUNCȚII VIEW PENTRU FRONTEND
    //////////////////////////////////////////////////////////////*/

    function getTiersCount() external view returns (uint256) {
        return lockTiers.length;
    }

    function getAllTiers() external view returns (LockTier[] memory) {
        return lockTiers;
    }

    function getUserPositions(address miner) external view returns (Position[] memory) {
        return _userPositions[miner];
    }

    function getPoolSummary() external view returns (PoolSummary memory) {
        (uint256 tvlUsdCents, uint256 ethPriceUsdCents) = getPoolTvlUsd();
        return
            PoolSummary({
                totalStakedETH: totalStakedETH,
                totalEffectiveStake: totalEffectiveStake,
                totalVirtualHashrateKhs: totalEffectiveStake.toVirtualHashrateKhs(),
                currentEpoch: currentEpoch(),
                currentRewardRate: currentRewardRate(),
                timeUntilNextHalving: timeUntilNextHalving(),
                rewardPerTokenCurrent: rewardPerToken(),
                activePositionsCount: activePositionsCount,
                penaltyReserveETH: penaltyReserveETH,
                ethPriceUsdCents: ethPriceUsdCents,
                tvlUsdCents: tvlUsdCents
            });
    }

    function getMinerSummary(address miner) external view returns (MinerSummary memory) {
        uint8 level = overclockLevel[miner];
        uint256 eff = userEffectiveStake[miner];
        return
            MinerSummary({
                stakedETH: userStakedETH[miner],
                effectiveStake: eff,
                virtualHashrateKhs: eff.toVirtualHashrateKhs(),
                earnedRewards: earned(miner),
                pendingETH: pendingEthWithdrawals[miner],
                overclockLevel: level,
                overclockBps: overclockBonusBps[level],
                positionCount: _userPositions[miner].length
            });
    }

    /*//////////////////////////////////////////////////////////////
                FUNCȚII INTERNAL & PRIVATE HELPER
    //////////////////////////////////////////////////////////////*/

    function _getActivePosition(
        address miner,
        uint256 positionId
    ) internal view returns (Position storage pos) {
        if (positionId >= _userPositions[miner].length) {
            revert PositionNotFound(positionId);
        }
        pos = _userPositions[miner][positionId];
        if (!pos.active) {
            revert PositionAlreadyClosed(positionId);
        }
    }

    function _closePositionState(address miner, Position storage pos) internal {
        pos.active = false;
        userStakedETH[miner] -= pos.ethAmount;
        totalStakedETH -= pos.ethAmount;
        activePositionsCount -= 1;

        userBaseEffectiveStake[miner] -= pos.baseEffectiveStake;
        _syncEffectiveStake(miner);
    }

    function _syncEffectiveStake(address miner) internal {
        uint256 oldEffective = userEffectiveStake[miner];
        uint256 bonusBps = overclockBonusBps[overclockLevel[miner]];
        uint256 newEffective = userBaseEffectiveStake[miner].applyOverclockBoost(bonusBps);

        totalEffectiveStake = totalEffectiveStake - oldEffective + newEffective;
        userEffectiveStake[miner] = newEffective;
    }

    /**
     * @dev Funcție `private view` pentru validarea internă a tier-ului selectat.
     */
    function _validateTierOrRevert(uint8 tierId) private view {
        if (tierId >= lockTiers.length || !lockTiers[tierId].enabled) {
            revert InvalidTier(tierId);
        }
    }

    receive() external payable {
        revert DirectEthTransferNotAllowed();
    }
}
