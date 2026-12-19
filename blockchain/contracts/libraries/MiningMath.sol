// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MiningMath
 * @notice Librărie matematică pură pentru calculul în timp constant O(1) al recompenselor
 *         dintr-un Mining / Staking Pool, incluzând multiplicatori pe Lock Tiers,
 *         Overclock Boost, epoci de Halving și penalizări de retragere anticipată.
 */
library MiningMath {
    uint256 internal constant PRECISION = 1e18;
    uint256 internal constant BPS_DENOMINATOR = 10_000;
    uint256 internal constant MAX_HALVINGS = 8;
    // 1 ETH efectiv = 100 MH/s = 100_000 KH/s (pentru reprezentarea Hashrate-ului virtual în UI)
    uint256 internal constant KHS_PER_EFFECTIVE_ETH = 100_000;

    /**
     * @notice Calculează miza efectivă (weighted stake) pe baza sumei ETH și a multiplicatorului tier-ului.
     */
    function calculateEffectiveStake(
        uint256 ethAmount,
        uint256 multiplierBps
    ) internal pure returns (uint256) {
        return (ethAmount * multiplierBps) / BPS_DENOMINATOR;
    }

    /**
     * @notice Aplică bonusul de Overclock (în basis points) peste miza efectivă de bază a minerului.
     */
    function applyOverclockBoost(
        uint256 baseEffectiveStake,
        uint256 overclockBps
    ) internal pure returns (uint256) {
        if (baseEffectiveStake == 0) return 0;
        return (baseEffectiveStake * (BPS_DENOMINATOR + overclockBps)) / BPS_DENOMINATOR;
    }

    /**
     * @notice Convertește miza efectivă (în wei) în hashrate virtual (în KH/s).
     */
    function toVirtualHashrateKhs(uint256 effectiveStakeWei) internal pure returns (uint256) {
        return (effectiveStakeWei * KHS_PER_EFFECTIVE_ETH) / PRECISION;
    }

    /**
     * @notice Calculează penalizarea pentru deblocarea anticipată a unei poziții (Early Unstake).
     */
    function calculateEarlyExitPenalty(
        uint256 ethAmount,
        uint256 penaltyBps
    ) internal pure returns (uint256 penalty, uint256 netAmount) {
        penalty = (ethAmount * penaltyBps) / BPS_DENOMINATOR;
        netAmount = ethAmount - penalty;
    }

    /**
     * @notice Determină epoca curentă de Halving (plafonată la MAX_HALVINGS).
     */
    function currentEpoch(
        uint256 timestamp,
        uint256 genesisTime,
        uint256 epochDuration
    ) internal pure returns (uint256) {
        if (timestamp <= genesisTime || epochDuration == 0) {
            return 0;
        }
        uint256 rawEpoch = (timestamp - genesisTime) / epochDuration;
        return rawEpoch > MAX_HALVINGS ? MAX_HALVINGS : rawEpoch;
    }

    /**
     * @notice Returnează rata de emisie (tokeni/secundă) aferentă unei epoci de Halving.
     */
    function epochRewardRate(
        uint256 initialRate,
        uint256 epoch
    ) internal pure returns (uint256) {
        uint256 cappedEpoch = epoch > MAX_HALVINGS ? MAX_HALVINGS : epoch;
        return initialRate >> cappedEpoch;
    }

    /**
     * @notice Integrează exact în O(1) totalul de tokeni emiși între [fromTime, toTime],
     *         ținând cont de eventualele granițe de Halving traversate (maxim MAX_HALVINGS = 8 pași,
     *         complet independent de numărul de participanți din pool).
     */
    function calculateEmittedRewards(
        uint256 fromTime,
        uint256 toTime,
        uint256 genesisTime,
        uint256 epochDuration,
        uint256 initialRate
    ) internal pure returns (uint256 totalEmitted) {
        if (toTime <= fromTime || epochDuration == 0 || initialRate == 0) {
            return 0;
        }

        uint256 cursor = fromTime < genesisTime ? genesisTime : fromTime;
        if (toTime <= cursor) {
            return 0;
        }

        while (cursor < toTime) {
            uint256 rawEpoch = (cursor - genesisTime) / epochDuration;
            if (rawEpoch >= MAX_HALVINGS) {
                uint256 floorRate = initialRate >> MAX_HALVINGS;
                totalEmitted += (toTime - cursor) * floorRate;
                break;
            }

            uint256 epochEnd = genesisTime + (rawEpoch + 1) * epochDuration;
            uint256 segmentEnd = toTime < epochEnd ? toTime : epochEnd;
            uint256 rate = initialRate >> rawEpoch;

            totalEmitted += (segmentEnd - cursor) * rate;
            cursor = segmentEnd;
        }
    }

    /**
     * @notice Formula clasică Synthetix O(1) pentru actualizarea acumulatorului global rewardPerToken.
     */
    function calculateRewardPerToken(
        uint256 rewardPerTokenStored,
        uint256 emittedRewards,
        uint256 totalEffectiveStake
    ) internal pure returns (uint256) {
        if (totalEffectiveStake == 0 || emittedRewards == 0) {
            return rewardPerTokenStored;
        }
        return rewardPerTokenStored + (emittedRewards * PRECISION) / totalEffectiveStake;
    }

    /**
     * @notice Calculează în O(1) recompensele totale cuvenite unui participant.
     */
    function calculateEarned(
        uint256 userEffectiveStake,
        uint256 currentRewardPerToken,
        uint256 userRewardPerTokenPaid,
        uint256 accruedRewards
    ) internal pure returns (uint256) {
        return
            accruedRewards +
            (userEffectiveStake * (currentRewardPerToken - userRewardPerTokenPaid)) /
            PRECISION;
    }
}
