const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network = await hre.ethers.provider.getNetwork();

  console.log("====================================================");
  console.log("Deploying Mining Pool Web3 Contracts...");
  console.log("Deployer:", deployer.address);
  console.log("Network :", network.name, `(chainId: ${network.chainId})`);
  console.log("====================================================");

  // 1. Deploy MineToken (ERC-20, implementează IMineToken)
  const MineToken = await hre.ethers.getContractFactory("MineToken");
  const mineToken = await MineToken.deploy(deployer.address);
  await mineToken.waitForDeployment();
  const mineTokenAddress = await mineToken.getAddress();
  console.log("MineToken (MINE) deployed to:", mineTokenAddress);

  // 2. Deploy EthUsdOracle (implementează IPriceOracle, preț inițial $3,200.00 cu 8 zecimale)
  const initialEthUsdPrice = 3200_00000000n;
  const EthUsdOracle = await hre.ethers.getContractFactory("EthUsdOracle");
  const ethUsdOracle = await EthUsdOracle.deploy(initialEthUsdPrice, deployer.address);
  await ethUsdOracle.waitForDeployment();
  const oracleAddress = await ethUsdOracle.getAddress();
  console.log("EthUsdOracle deployed to    :", oracleAddress);

  // 3. Deploy MiningPool (2 MINE / sec initial rate, Halving la fiecare 7 zile)
  const initialRewardRate = hre.ethers.parseEther("2");
  const epochDuration = Number(process.env.EPOCH_DURATION || 7 * 24 * 60 * 60);

  const MiningPool = await hre.ethers.getContractFactory("MiningPool");
  const miningPool = await MiningPool.deploy(
    mineTokenAddress,
    oracleAddress,
    initialRewardRate,
    epochDuration,
    deployer.address
  );
  await miningPool.waitForDeployment();
  const miningPoolAddress = await miningPool.getAddress();
  console.log("MiningPool deployed to      :", miningPoolAddress);

  // 4. Autorizează MiningPool ca minter pe MineToken
  const tx = await mineToken.setMiningPool(miningPoolAddress);
  await tx.wait();
  console.log("MiningPool authorized as official minter on MineToken.");

  // 5. Exportă adresele și ABI-urile către Frontend
  exportFrontendArtifacts({
    chainId: Number(network.chainId),
    mineTokenAddress,
    oracleAddress,
    miningPoolAddress,
  });
}

function exportFrontendArtifacts({ chainId, mineTokenAddress, oracleAddress, miningPoolAddress }) {
  const contractsDir = path.join(__dirname, "..", "..", "frontend", "src", "contracts");
  fs.mkdirSync(contractsDir, { recursive: true });

  const addressesPath = path.join(contractsDir, "contractAddresses.json");
  let existing = {};
  if (fs.existsSync(addressesPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(addressesPath, "utf8"));
    } catch (_) {
      existing = {};
    }
  }

  existing[String(chainId)] = {
    MineToken: mineTokenAddress,
    EthUsdOracle: oracleAddress,
    MiningPool: miningPoolAddress,
    updatedAt: new Date().toISOString(),
  };
  existing.defaultChainId = chainId;

  fs.writeFileSync(addressesPath, JSON.stringify(existing, null, 2));

  const mineTokenArtifact = hre.artifacts.readArtifactSync("MineToken");
  const oracleArtifact = hre.artifacts.readArtifactSync("EthUsdOracle");
  const miningPoolArtifact = hre.artifacts.readArtifactSync("MiningPool");

  fs.writeFileSync(
    path.join(contractsDir, "MineTokenABI.json"),
    JSON.stringify(mineTokenArtifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(contractsDir, "EthUsdOracleABI.json"),
    JSON.stringify(oracleArtifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(contractsDir, "MiningPoolABI.json"),
    JSON.stringify(miningPoolArtifact.abi, null, 2)
  );

  console.log("Frontend ABIs & addresses exported to:", contractsDir);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
