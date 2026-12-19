const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  const base = path.join(__dirname, "..");
  const contractsDir = path.join(base, "..", "frontend", "src", "contracts");

  const deployer = new ethers.Wallet(
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    provider
  );
  const miner1 = new ethers.Wallet(
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    provider
  );
  const miner2 = new ethers.Wallet(
    "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
    provider
  );

  const loadArt = (name) =>
    JSON.parse(fs.readFileSync(path.join(base, "artifacts", "contracts", `${name}.sol`, `${name}.json`), "utf8"));

  const mtArt = loadArt("MineToken");
  const orArt = loadArt("EthUsdOracle");
  const mpArt = loadArt("MiningPool");

  const MineTokenFactory = new ethers.ContractFactory(mtArt.abi, mtArt.bytecode, deployer);
  const mineToken = await MineTokenFactory.deploy(deployer.address);
  await mineToken.waitForDeployment();
  const mineTokenAddr = await mineToken.getAddress();

  const OracleFactory = new ethers.ContractFactory(orArt.abi, orArt.bytecode, deployer);
  const oracle = await OracleFactory.deploy(3200_00000000n, deployer.address);
  await oracle.waitForDeployment();
  const oracleAddr = await oracle.getAddress();

  const PoolFactory = new ethers.ContractFactory(mpArt.abi, mpArt.bytecode, deployer);
  const pool = await PoolFactory.deploy(
    mineTokenAddr,
    oracleAddr,
    ethers.parseEther("2"),
    7 * 24 * 3600,
    deployer.address
  );
  await pool.waitForDeployment();
  const poolAddr = await pool.getAddress();

  await (await mineToken.setMiningPool(poolAddr)).wait();

  // Export addresses & ABIs
  const addrJson = {
    "31337": {
      MineToken: mineTokenAddr,
      EthUsdOracle: oracleAddr,
      MiningPool: poolAddr,
      updatedAt: new Date().toISOString(),
    },
    defaultChainId: 31337,
  };
  fs.writeFileSync(path.join(contractsDir, "contractAddresses.json"), JSON.stringify(addrJson, null, 2));

  // Seed demo rigs on miner1 & miner2
  await (await pool.connect(miner1).stake(1, { value: ethers.parseEther("1.5") })).wait();
  await (await pool.connect(miner2).stake(2, { value: ethers.parseEther("2.0") })).wait();
  await provider.send("evm_increaseTime", [180]);
  await provider.send("evm_mine", []);
  await (await pool.connect(miner1).claimRewards()).wait();

  console.log("Deployed & seeded:", { mineTokenAddr, oracleAddr, poolAddr });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
