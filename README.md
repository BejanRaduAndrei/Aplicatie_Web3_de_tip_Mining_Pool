# Web3 Mining Pool (ETH Staking & ERC-20 Rewards)

Aplicație descentralizată (dApp) care simulează un mining pool bazat pe staking de ETH. Utilizatorii își conectează portofelul MetaMask, depun ETH în pool și generează automat recompense într-un token propriu (ERC-20), proporțional cu suma depusă și durata blocării. Oricând doresc, aceștia pot revendica recompensele acumulate sau își pot retrage ETH-ul.

Calculul recompenselor este realizat în complexitate **O(1)** (fără bucle peste toți participanții), folosind mecanismul de acumulare a recompensei per unitate depusă (`rewardPerTokenStored`).

---

## Arhitectura Proiectului

### Partea 1: Smart Contracts (Solidity)
* **`MineToken.sol`** – Token ERC-20 folosit pentru distribuirea recompenselor, cu acces restricționat de `mint` doar pentru contractul de pool.
* **`MiningPool.sol`** – Contractul principal care gestionează depozitele în ETH, calculul O(1) al recompenselor, revendicarea tokenilor și retragerea sigură a fondurilor (**Withdrawal Pattern**).
* **`IMineToken.sol`** – Interfață pentru ilustrarea interacțiunii între smart-contracte.
* **`RewardMath.sol`** – Librărie dedicată pentru calculele matematice ale recompenselor.

**Elemente tehnice acoperite:**
* Tipuri Solidity (`mapping`, `address`), `events`, `modifiers` (`onlyOwner`, `nonReentrant`, `updateReward`).
* Funcții de toate tipurile (`external`, `public`, `view`, `pure`, `internal`).
* Transfer de ETH (`stake` / `withdraw`) și protecție prin *Withdrawal Pattern*.
* Standard **ERC-20**, librărie proprie, interfețe OOP și suite de **teste automate**.
* Deploy pe rețea locală / testnet Ethereum.

### Partea 2: Aplicația Web3 (Frontend)
* Conectare la **MetaMask** prin `ethers.js` și afișarea informațiilor despre cont (adresă, balanță ETH, balanță `MineToken`, sumă depusă, recompense acumulate).
* Inițierea tranzacțiilor (`stake`, `claim`, `withdraw`).
* **Observer Pattern:** ascultarea evenimentelor din smart contract (`Staked`, `RewardClaimed`, `Withdrawn`) pentru actualizarea live a interfeței.
* **Analiză gas-cost:** estimarea costului de gas înainte de trimiterea tranzacției și setarea unei limite (`gasLimit`).
* **Controlul stării tranzacțiilor:** afișarea statusului (*Pending / Confirmed / Error*) și tratarea excepțiilor (ex. tranzacție respinsă de utilizator, fonduri insuficiente).
