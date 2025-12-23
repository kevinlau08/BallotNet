import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:poll-address", "Prints the BallotNet address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const { deployments } = hre;

  const ballotNet = await deployments.get("BallotNet");

  console.log("BallotNet address is " + ballotNet.address);
});

task("task:create-poll", "Create a new encrypted poll")
  .addParam("title", "Poll title")
  .addParam("options", "Comma separated list of options (2-4)")
  .addParam("endtime", "Unix timestamp when the poll ends")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const ballotNetDeployment = await deployments.get("BallotNet");
    const contract = await ethers.getContractAt("BallotNet", ballotNetDeployment.address);
    const signer = (await ethers.getSigners())[0];

    const optionList = (taskArguments.options as string).split(",").map((opt) => opt.trim()).filter(Boolean);
    if (optionList.length < 2 || optionList.length > 4) {
      throw new Error("Options must contain between 2 and 4 entries");
    }

    const endTime = parseInt(taskArguments.endtime as string, 10);
    const tx = await contract.connect(signer).createPoll(taskArguments.title as string, optionList, endTime);
    const receipt = await tx.wait();
    console.log(`Created poll with tx ${tx.hash}`);
    const pollId = await contract.pollCount();
    console.log(`Poll ID: ${pollId - 1n}`);
    if (receipt?.logs) {
      console.log("PollCreated events:", receipt.logs.length);
    }
  });

task("task:vote", "Submit an encrypted vote")
  .addParam("poll", "Poll id to vote on")
  .addParam("choice", "Zero-based choice index")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const pollId = parseInt(taskArguments.poll as string, 10);
    const choice = parseInt(taskArguments.choice as string, 10);
    if (Number.isNaN(choice)) {
      throw new Error("Choice must be a number");
    }

    const ballotNetDeployment = await deployments.get("BallotNet");
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt("BallotNet", ballotNetDeployment.address);

    const encryptedInput = await fhevm
      .createEncryptedInput(ballotNetDeployment.address, signer.address)
      .add32(choice)
      .encrypt();

    const tx = await contract
      .connect(signer)
      .vote(pollId, encryptedInput.handles[0], encryptedInput.inputProof);
    await tx.wait();
    console.log(`Vote submitted in tx ${tx.hash}`);
  });

task("task:close-poll", "Close a poll and make counts publicly decryptable")
  .addParam("poll", "Poll id to close")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const pollId = parseInt(taskArguments.poll as string, 10);

    const ballotNetDeployment = await deployments.get("BallotNet");
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt("BallotNet", ballotNetDeployment.address);

    const tx = await contract.connect(signer).closePoll(pollId);
    await tx.wait();
    console.log(`Poll ${pollId} closed in tx ${tx.hash}`);
  });

task("task:decrypt-counts", "Publicly decrypt poll counts after closure")
  .addParam("poll", "Poll id to decrypt")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();
    const pollId = parseInt(taskArguments.poll as string, 10);

    const ballotNetDeployment = await deployments.get("BallotNet");
    const contract = await hre.ethers.getContractAt("BallotNet", ballotNetDeployment.address);
    const handles = await contract.getEncryptedCounts(pollId);

    for (let i = 0; i < handles.length; i++) {
      const handle = handles[i];
      const count = await fhevm.publicDecryptEuint(FhevmType.euint32, handle);
      console.log(`Option ${i} count: ${count}`);
    }
  });

task("task:publish-results", "Submit decrypted results on-chain with proof")
  .addParam("poll", "Poll id to finalize")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments, ethers, fhevm } = hre;
    await fhevm.initializeCLIApi();
    const pollId = parseInt(taskArguments.poll as string, 10);

    const ballotNetDeployment = await deployments.get("BallotNet");
    const contract = await ethers.getContractAt("BallotNet", ballotNetDeployment.address);
    const signer = (await ethers.getSigners())[0];

    const handles = await contract.getEncryptedCounts(pollId);
    const publicDecryption = await fhevm.publicDecrypt(handles);

    const clearCounts: number[] = [];
    for (const handle of handles as string[]) {
      const value = publicDecryption.clearValues[handle];
      clearCounts.push(Number(value));
    }

    const tx = await contract
      .connect(signer)
      .publishResults(pollId, clearCounts, publicDecryption.decryptionProof);
    await tx.wait();

    console.log(`Published results for poll ${pollId} in tx ${tx.hash}`);
    console.log("Counts:", clearCounts);
  });
