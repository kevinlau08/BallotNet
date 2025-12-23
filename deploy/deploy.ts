import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedBallotNet = await deploy("BallotNet", {
    from: deployer,
    log: true,
  });

  console.log(`BallotNet contract: `, deployedBallotNet.address);
};
export default func;
func.id = "deploy_ballotnet"; // id required to prevent reexecution
func.tags = ["BallotNet"];
