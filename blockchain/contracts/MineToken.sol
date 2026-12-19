// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IMineToken.sol";

/**
 * @title MineToken (MINE)
 * @notice Token ERC-20 propriu al aplicației Mining Pool, implementând interfața IMineToken,
 *         cu ofertă maximă plafonată la 21.000.000 MINE.
 *         Emisia este permisă exclusiv contractului MiningPool autorizat,
 *         iar utilizatorii pot arde (burn) tokeni pentru a-și activa Overclock Boost.
 */
contract MineToken is ERC20, ERC20Burnable, Ownable, IMineToken {
    uint256 public constant override MAX_SUPPLY = 21_000_000 * 1e18;

    address public miningPool;
    uint256 public totalBurnedForBoost;

    error UnauthorizedMinter(address caller);
    error InvalidMiningPoolAddress();
    error MaxSupplyExceeded(uint256 requested, uint256 available);

    event MiningPoolUpdated(address indexed previousPool, address indexed newPool);
    event TokensBurnedForOverclock(address indexed miner, uint256 amount);

    modifier onlyMiningPool() {
        if (msg.sender != miningPool) {
            revert UnauthorizedMinter(msg.sender);
        }
        _;
    }

    constructor(address initialOwner) ERC20("EtherMine Pool Token", "MINE") Ownable(initialOwner) {}

    /**
     * @notice Configurează adresa contractului MiningPool autorizat să emită recompense.
     */
    function setMiningPool(address _miningPool) external onlyOwner {
        if (_miningPool == address(0)) {
            revert InvalidMiningPoolAddress();
        }
        address previous = miningPool;
        miningPool = _miningPool;
        emit MiningPoolUpdated(previous, _miningPool);
    }

    /**
     * @notice Emite recompense ERC-20 către miner la apelul claimRewards() din MiningPool.
     */
    function mintReward(address to, uint256 amount) external override onlyMiningPool {
        uint256 currentSupply = totalSupply();
        if (currentSupply + amount > MAX_SUPPLY) {
            revert MaxSupplyExceeded(amount, MAX_SUPPLY - currentSupply);
        }
        _mint(to, amount);
    }

    /**
     * @notice Arde tokeni MINE din balanța minerului (pe baza allowance-ului aprobat)
     *         pentru upgrade-ul nivelului de Overclock în MiningPool.
     */
    function burnForBoost(address miner, uint256 amount) external override onlyMiningPool {
        _spendAllowance(miner, msg.sender, amount);
        _burn(miner, amount);
        totalBurnedForBoost += amount;
        emit TokensBurnedForOverclock(miner, amount);
    }
}
