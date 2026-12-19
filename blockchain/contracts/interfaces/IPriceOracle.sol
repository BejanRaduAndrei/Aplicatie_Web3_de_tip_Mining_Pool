// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IPriceOracle
 * @notice Interfață OOP pentru un Oracle de preț ETH/USD (compatibil cu modelul 8 zecimale Chainlink).
 */
interface IPriceOracle {
    function decimals() external pure returns (uint8);

    function getLatestEthUsdPrice() external view returns (uint256 price, uint256 updatedAt);
}
