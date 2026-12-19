const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const contractsDir = path.join(__dirname, "..", "..", "frontend", "src", "contracts");
  const addresses = JSON.parse(fs.readFileSync(path.join(contractsDir, "contractAddresses.json"), "utf8"))["31337"];
  const poolAbi = JSON.parse(fs.readFileSync(path.join(contractsDir, "MiningPoolABI.json"), "utf8"));

  // Conturile #1 și #2 standard din Hardhat Node (lăsăm Contul #0 curat pentru MetaMask-ul utilizatorului)
  const miner1 = new ethers.Wallet(
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    provider
  );
  const miner2 = new ethers.Wallet(
    "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
    provider
  );

  const pool1 = new ethers.Contract(addresses.MiningPool, poolAbi, miner1);
  const pool2 = new ethers.Contract(addresses.MiningPool, poolAbi, miner2);

  console.log("Seeding demo positions...");
  await (await pool1.stake(1, { value: ethers.parseEther("1.5") })).wait(); // Silver Rig (1.25x)
  await (await pool2.stake(2, { value: ethers.parseEther("2.0") })).wait(); // Gold Rig (1.50x)

  // Avansăm 120 secunde și facem un claim demo pe miner1 ca să apară și RewardClaimed în Event Feed
  await provider.send("evm_increaseTime", [120]);
  await provider.send("evm_mine", []);
  await (await pool1.claimRewards()).wait();

  const summary = await pool1.getPoolSummary();
  console.log(
    "Demo ready! TVL:",
    ethers.formatEther(summary.totalStakedETH),
    "ETH | Hashrate:",
    summary.totalVirtualHashrateKhs.toString(),
    "KH/s"
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
