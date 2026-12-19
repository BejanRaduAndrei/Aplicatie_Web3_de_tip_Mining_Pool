import { ethers } from "ethers";

const CUSTOM_ERROR_MESSAGES = {
  StakeAmountTooLow: (args) =>
    `Suma depusă este prea mică (${ethers.formatEther(args[0])} ETH). Minimul acceptat este ${ethers.formatEther(args[1])} ETH.`,
  InvalidTier: (args) => `Tier-ul de mining selectat (#${args[0]}) nu este valid sau este dezactivat.`,
  PositionNotFound: (args) => `Poziția de mining #${args[0]} nu a fost găsită.`,
  PositionAlreadyClosed: (args) => `Poziția #${args[0]} a fost deja închisă.`,
  PositionStillLocked: (args) => {
    const remainingSec = Number(args[1] - args[2]);
    const hours = Math.ceil(remainingSec / 3600);
    return `Poziția #${args[0]} este încă în perioada de lock (~${hours} ore rămase). Folosește „Early Unstake (-10%)” sau avansează timpul.`;
  },
  PositionAlreadyUnlocked: (args) =>
    `Poziția #${args[0]} a ajuns deja la maturitate! Folosește butonul normal „Unstake (0% penalizare)”.`,
  NothingToWithdraw: () =>
    "Nu ai ETH în așteptare în balanța Withdrawal Pattern (fă mai întâi Unstake unei poziții).",
  NoRewardsToClaim: () => "Nu ai încă recompense MINE acumulate pentru revendicare.",
  MaxOverclockReached: () => "Ai atins deja nivelul maxim de Overclock (Nivel 3: +20% Hashrate)!",
  UnauthorizedMinter: () => "Apel neautorizat: doar contractul MiningPool poate emite/arde tokeni.",
  MaxSupplyExceeded: () => "Plafonul maxim de 21.000.000 MINE a fost atins.",
  DirectEthTransferNotAllowed: () =>
    "Transferul direct de ETH este respins. Folosește funcția stake(tierId) din interfață.",
  ERC20InsufficientAllowance: () =>
    "Allowance insuficient pentru tokenii MINE. Aprobă mai întâi suma necesară (Approve).",
  ERC20InsufficientBalance: (args) =>
    `Balanță MINE insuficientă (${Number(ethers.formatEther(args[1])).toFixed(2)} MINE disponibili, necesari ${Number(ethers.formatEther(args[2])).toFixed(2)} MINE).`,
  EnforcedPause: () => "Contractul MiningPool este momentan pus pe pauză de administrator.",
};

/**
 * Extrage datele hex ale erorii de revert din structurile imbricate returnate de MetaMask / ethers v6.
 */
function extractErrorData(err) {
  if (!err) return null;
  if (typeof err.data === "string" && err.data.startsWith("0x")) return err.data;
  if (typeof err?.info?.error?.data === "string" && err.info.error.data.startsWith("0x")) {
    return err.info.error.data;
  }
  if (typeof err?.error?.data === "string" && err.error.data.startsWith("0x")) {
    return err.error.data;
  }
  return null;
}

/**
 * Decodează orice eroare din ethers.js v6 / MetaMask / Custom Solidity Errors într-un mesaj clar în română.
 */
export function parseWeb3Error(err, interfaces = []) {
  if (!err) return "A apărut o eroare necunoscută.";

  // 1. Anulare din MetaMask de către utilizator
  if (
    err.code === "ACTION_REJECTED" ||
    err.code === 4001 ||
    err?.info?.error?.code === 4001 ||
    String(err.message || "").toLowerCase().includes("user rejected")
  ) {
    return "Tranzacția a fost anulată din portofelul MetaMask.";
  }

  // 2. Fonduri ETH insuficiente pentru valoare + gas
  if (
    err.code === "INSUFFICIENT_FUNDS" ||
    String(err.message || "").toLowerCase().includes("insufficient funds")
  ) {
    return "Fonduri ETH insuficiente în portofel pentru suma tranzacției și taxa de gas.";
  }

  // 2.5. Desincronizare Nonce în MetaMask după repornirea unui nod local (Anvil / Hardhat 31337)
  if (String(err.message || "").toLowerCase().includes("nonce too high")) {
    return "Nonce desincronizat în MetaMask (ai mai folosit acest cont pe o sesiune locală anterioară). Rezolvare în 5 secunde: MetaMask → Settings → Advanced → Clear activity tab data.";
  }

  // 3. Încearcă decodarea Custom Errors din ABI-urile MiningPool și MineToken
  const rawData = extractErrorData(err);
  if (rawData) {
    for (const iface of interfaces) {
      if (!iface) continue;
      try {
        const parsed = iface.parseError(rawData);
        if (parsed && CUSTOM_ERROR_MESSAGES[parsed.name]) {
          return CUSTOM_ERROR_MESSAGES[parsed.name](parsed.args);
        }
        if (parsed) {
          return `Revert din smart contract: ${parsed.name}(${parsed.args.join(", ")})`;
        }
      } catch (_) {
        // continuă cu următoarea interfață
      }
    }
  }

  // 4. Mesaj explicit reason / shortMessage din ethers v6
  if (err.reason) {
    return `Tranzacție respinsă: ${err.reason}`;
  }
  if (err.shortMessage) {
    return err.shortMessage;
  }

  return err.message || "Eroare la comunicarea cu nodul Ethereum.";
}
