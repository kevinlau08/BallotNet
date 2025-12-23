import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { BallotNet, BallotNet__factory } from "../types";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("BallotNet", function () {
  let deployer: HardhatEthersSigner;
  let voter: HardhatEthersSigner;
  let contract: BallotNet;
  let contractAddress: string;

  before(async function () {
    const signers: HardhatEthersSigner[] = await ethers.getSigners();
    deployer = signers[0];
    voter = signers[1];
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("BallotNet tests require the mock FHEVM");
      this.skip();
    }

    const factory = (await ethers.getContractFactory("BallotNet", deployer)) as BallotNet__factory;
    contract = (await factory.deploy()) as BallotNet;
    contractAddress = await contract.getAddress();
  });

  it("creates a poll, casts an encrypted vote, and publishes results", async function () {
    const latest = await ethers.provider.getBlock("latest");
    const endTime = (latest?.timestamp ?? 0) + 3600;

    const createTx = await contract.createPoll("Favorite language?", ["Solidity", "Rust"], endTime);
    await createTx.wait();
    const pollId = (await contract.pollCount()) - 1n;

    expect(pollId).to.equal(0n);

    const encryptedVote = await fhevm.createEncryptedInput(contractAddress, voter.address).add32(1).encrypt();
    const voteTx = await contract
      .connect(voter)
      .vote(Number(pollId), encryptedVote.handles[0], encryptedVote.inputProof);
    await voteTx.wait();

    expect(await contract.getHasVoted(Number(pollId), voter.address)).to.equal(true);

    await ethers.provider.send("evm_setNextBlockTimestamp", [endTime + 1]);
    await ethers.provider.send("evm_mine", []);

    const closeTx = await contract.closePoll(Number(pollId));
    await closeTx.wait();

    const encryptedCounts = await contract.getEncryptedCounts(Number(pollId));
    const firstCount = await fhevm.publicDecryptEuint(FhevmType.euint32, encryptedCounts[0]);
    const secondCount = await fhevm.publicDecryptEuint(FhevmType.euint32, encryptedCounts[1]);

    expect(firstCount).to.equal(0n);
    expect(secondCount).to.equal(1n);

    const publicResult = await fhevm.publicDecrypt(encryptedCounts);
    const clearCounts = encryptedCounts.map((handle: string) =>
      Number(publicResult.clearValues[ethers.hexlify(handle)] ?? publicResult.clearValues[handle]),
    );

    const publishTx = await contract.publishResults(Number(pollId), clearCounts, publicResult.decryptionProof);
    await publishTx.wait();

    const storedResults = await contract.getDecryptedResults(Number(pollId));
    expect(storedResults[0]).to.equal(BigInt(clearCounts[0]));
    expect(storedResults[1]).to.equal(BigInt(clearCounts[1]));
  });
});
