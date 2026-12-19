// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IPriceOracle.sol";

/**
 * @title EthUsdOracle
 * @notice Smart contract Oracle on-chain pentru cotația ETH/USD (8 zecimale, stil Chainlink),
 *         folosit de MiningPool pentru evaluarea în USD a Total Value Locked (TVL).
 */
contract EthUsdOracle is Ownable, IPriceOracle {
    uint8 public constant ORACLE_DECIMALS = 8;

    uint256 private _ethUsdPrice; // ex: 3200_00000000 = $3,200.00
    uint256 private _lastUpdatedAt;

    error InvalidOraclePrice();

    event EthPriceUpdated(uint256 oldPrice, uint256 newPrice, uint256 timestamp);

    constructor(uint256 initialPrice8Dec, address initialOwner) Ownable(initialOwner) {
        if (initialPrice8Dec == 0) revert InvalidOraclePrice();
        _ethUsdPrice = initialPrice8Dec;
        _lastUpdatedAt = block.timestamp;
        emit EthPriceUpdated(0, initialPrice8Dec, block.timestamp);
    }

    function decimals() external pure override returns (uint8) {
        return ORACLE_DECIMALS;
    }

    function getLatestEthUsdPrice()
        external
        view
        override
        returns (uint256 price, uint256 updatedAt)
    {
        return (_ethUsdPrice, _lastUpdatedAt);
    }

    function updateEthUsdPrice(uint256 newPrice8Dec) external onlyOwner {
        if (newPrice8Dec == 0) revert InvalidOraclePrice();
        uint256 oldPrice = _ethUsdPrice;
        _ethUsdPrice = newPrice8Dec;
        _lastUpdatedAt = block.timestamp;
        emit EthPriceUpdated(oldPrice, newPrice8Dec, block.timestamp);
    }
}
