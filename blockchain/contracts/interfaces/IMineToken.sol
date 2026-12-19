// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title IMineToken
 * @notice Interfață OOP pentru interacțiunea decuplată dintre MiningPool și tokenul ERC-20 MINE.
 */
interface IMineToken is IERC20 {
    function MAX_SUPPLY() external view returns (uint256);

    function mintReward(address to, uint256 amount) external;

    function burnForBoost(address miner, uint256 amount) external;
}
