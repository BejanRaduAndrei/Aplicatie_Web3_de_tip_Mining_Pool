# Aplicație Web3 de tip Mining Pool (ETH Staking & Recompense ERC-20)

Aplicație descentralizată (**dApp**) de tip **Mining Pool / ETH Staking** (Tema 23 — *Staking cu recompense*, extinsă cu mecanisme de complexitate ridicată), în care utilizatorii depun **ETH** în „rig-uri” cu perioade opționale de blocare (**Lock Tiers**) pentru a genera hashrate virtual și a câștiga recompense în tokenul propriu **ERC-20 `MINE`**.

---

## 1. Acoperirea Cerințelor Oficiale ale Proiectului

### Partea 1 — Smart Contracte (Solidity `0.8.24`)
- **Cerințe obligatorii:**
  - *Tipuri de date specifice Solidity:* 8 `mapping(address => ...)`, `address`, `struct` (`LockTier`, `Position`, `PoolSummary`, `MinerSummary`), tablouri fixe și dinamice.
  - *Events:* `Staked`, `Unstaked`, `EthWithdrawn`, `RewardClaimed`, `OverclockUpgraded`, `EpochHalving`, `PenaltyReserveCollected`, `PriceOracleUpdated`, `EthPriceUpdated`, `TokensBurnedForOverclock`.
  - *Modifiers:* `updateReward(address)` (sincronizare `O(1)`), `onlyMiningPool()`, plus `onlyOwner`, `nonReentrant`, `whenNotPaused`.
  - *Toate tipurile de funcții:* `external payable` (`stake`, `receive`), `external` (`unstake`, `withdrawETH`, `claimRewards`), `external view` (`getPoolSummary`), `external pure` (`previewEffectiveHashrate`), `public view` (`rewardPerToken`, `earned`, `getPoolTvlUsd`), `public pure` (`convertEthToUsdCents`), `internal` (`_closePositionState`, `_syncEffectiveStake`) și `private view` (`_validateTierOrRevert`).
  - *Transfer de ETH:* primire ETH la `stake(tierId)` și transfer securizat la `withdrawETH()` și `collectPenaltyReserve()`.
  - *Interacțiune între smart contracte:* `MiningPool` comunică decuplat cu `MineToken` (mint & burn ERC-20) și cu `EthUsdOracle` (evaluarea TVL în USD).
  - *Deploy:* script complet Hardhat (`scripts/deploy.js`) pentru rețea locală (`31337`) sau testnet.
- **Cerințe opționale & Bonus Complexitate:**
  - *Librării (Library Pattern):* `library MiningMath` (`using MiningMath for uint256;`) pentru aritmetica `O(1)`, Halving și penalizări.
  - *Teste automate:* 12 teste unitare și de integrare Mocha/Chai (`npx hardhat test`).
  - *OOP avansat & Design Patterns:* interfețe (`IMineToken`, `IPriceOracle`), moștenire multiplă (`ERC20`, `ERC20Burnable`, `Ownable`, `ReentrancyGuard`, `Pausable`), **Withdrawal Pattern (Pull-over-Push)** și **Checks-Effects-Interactions**.
  - *Standarde ERC:* Token complet **ERC-20** (`MineToken` — `MINE`) cu plafon de `21.000.000 MINE`.
  - *Oracles:* contract `EthUsdOracle` (8 zecimale, stil Chainlink) interogat on-chain de `MiningPool` pentru calculul TVL în USD.
  - *Complexitate `O(1)` + Lock Multipliers + Epoci de Halving + Overclock Burn:* acumulator Synthetix `rewardPerTokenStored` fără bucle peste participanți.

### Partea 2 — Aplicație Web3 (`React + Vite + ethers.js v6`)
- **Cerințe obligatorii:**
  - Conectare cu `ethers.BrowserProvider(window.ethereum)` (MetaMask) și fallback `JsonRpcProvider`, afișând adresa contului, rețeaua și balanțele `ETH` + `MINE`.
  - Inițierea tranzacțiilor (`stake`, `unstake`, `earlyUnstake`, `withdrawETH`, `claimRewards`, `approve`, `upgradeOverclock`) prin `ethers.Contract`.
- **Cerințe opționale:**
  - *Tratare events (Observer Pattern):* subscriere în timp real cu `contract.on(...)` și istoric `queryFilter` în panoul live de evenimente.
  - *Analiza gas-cost:* estimare live a costului (`estimateGas` + `provider.getFeeData()`) în unități de gas, Gwei și ETH + câmp editabil în UI pentru **fixarea limitei de gas (`gasLimit`)**.
  - *Controlul stării tranzacțiilor & tratare excepții:* urmărirea stărilor `pending` / `mining` / `confirmed` și decodarea tuturor *Custom Solidity Errors* prin `interface.parseError` în mesaje clare în limba română.

---

## 2. Formula Matematică `O(1)` Implementată

La fiecare modificare de stare (`stake`, `unstake`, `earlyUnstake`, `claimRewards`, `upgradeOverclock`), modifier-ul `updateReward(msg.sender)` actualizează acumulatorul global fără nicio buclă peste utilizatori:

$$
R_{\text{perToken}}(t) = R_{\text{stored}} + \frac{\Delta E(t_{\text{last}}, t) \cdot 10^{18}}{S_{\text{totalEfectiv}}}
$$

$$
\text{Earned}(u) = \text{rewards}[u] + \frac{s_{\text{efectiv}}[u] \cdot \left(R_{\text{perToken}}(t) - R_{\text{paid}}[u]\right)}{10^{18}}
$$

unde $\Delta E(t_{\text{last}}, t)$ integrează exact tokenii emiși pe intervalul $[t_{\text{last}}, t]$ peste eventualele granițe de **Halving** (cel mult `MAX_HALVINGS = 8` pași constanți).

---

## 3. Structura Proiectului

```text
Aplicatie_Web3_de_tip_Mining_Pool/
├── blockchain/
│   ├── contracts/
│   │   ├── interfaces/
│   │   │   ├── IMineToken.sol     # Interfață OOP pentru tokenul ERC-20 MINE
│   │   │   └── IPriceOracle.sol   # Interfață OOP pentru Oracle-ul ETH/USD
│   │   ├── libraries/
│   │   │   └── MiningMath.sol     # Librărie matematică pură O(1), Halving & multiplicatori
│   │   ├── EthUsdOracle.sol       # Smart contract Oracle on-chain ETH/USD (8 zecimale)
│   │   ├── MineToken.sol          # Token ERC-20 propriu (MINE), plafon 21M, mint & burn
│   │   └── MiningPool.sol         # Smart contract Staking / Mining Pool cu Withdrawal Pattern
│   ├── scripts/
│   │   └── deploy.js              # Deploy + autorizare + export automat ABI/adrese în frontend
│   ├── test/
│   │   └── MiningPool.test.js     # 12 teste Mocha / Chai
│   └── hardhat.config.js
└── frontend/
    └── src/
        ├── contracts/             # ABI-uri și adresele contractelor exportate la deploy
        ├── hooks/
        │   └── useMiningPool.js   # Integrare ethers.js v6, gas estimation & gasLimit, evenimente
        ├── utils/
        │   └── ethErrors.js       # Decodor Custom Solidity Errors & erori MetaMask
        └── components/            # Header, PoolStats, StakePanel, WithdrawalBox, PositionsList, EventFeed
```

---

## 4. Instalare și Rulare Pas cu Pas

### Pasul 1 — Compilare și rulare teste Smart Contracts
```bash
cd blockchain
npm install
npx hardhat compile
npx hardhat test
```

### Pasul 2 — Pornire nod Ethereum local (Hardhat Network, Chain ID `31337`)
```bash
cd blockchain
npx hardhat node
```

### Pasul 3 — Deploy contracte pe nodul local
Într-un terminal nou:
```bash
cd blockchain
npm run deploy:local
```

### Pasul 4 — Pornire Frontend Web3 (`React + Vite + ethers.js`)
Într-un terminal nou:
```bash
cd frontend
npm install
npm run dev
```
Deschide `http://localhost:5173` în browser și conectează MetaMask pe rețeaua **Hardhat Localhost (Chain ID 31337, RPC `http://127.0.0.1:8545`)**!
