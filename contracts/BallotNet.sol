// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract BallotNet is ZamaEthereumConfig {
    struct Poll {
        string title;
        string[] options;
        uint256 endTime;
        bool isClosed;
        bool resultsPublished;
        euint32[] encryptedCounts;
        uint32[] decryptedCounts;
        address creator;
    }

    uint256 public pollCount;
    mapping(uint256 => Poll) private polls;
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    event PollCreated(uint256 indexed pollId, address indexed creator, string title, uint256 endTime);
    event VoteCast(uint256 indexed pollId, address indexed voter);
    event PollClosed(uint256 indexed pollId);
    event ResultsPublished(uint256 indexed pollId, uint32[] clearCounts);

    modifier pollExists(uint256 pollId) {
        require(pollId < pollCount, "Unknown poll");
        _;
    }

    function createPoll(string memory title, string[] memory options, uint256 endTime) external returns (uint256) {
        require(bytes(title).length > 0, "Title required");
        require(options.length >= 2 && options.length <= 4, "Options must be 2-4");
        require(endTime > block.timestamp, "End time must be in the future");

        Poll storage poll = polls[pollCount];
        poll.title = title;
        poll.creator = msg.sender;
        poll.endTime = endTime;
        poll.options = options;
        poll.encryptedCounts = new euint32[](options.length);
        poll.decryptedCounts = new uint32[](options.length);

        for (uint256 i = 0; i < options.length; i++) {
            poll.encryptedCounts[i] = FHE.asEuint32(0);
        }

        emit PollCreated(pollCount, msg.sender, title, endTime);
        pollCount += 1;
        return pollCount - 1;
    }

    function vote(uint256 pollId, externalEuint32 encryptedChoice, bytes calldata inputProof) external pollExists(pollId) {
        Poll storage poll = polls[pollId];
        require(block.timestamp < poll.endTime, "Voting has ended");
        require(!poll.isClosed, "Poll already closed");
        require(!hasVoted[pollId][msg.sender], "Already voted");

        euint32 choice = FHE.fromExternal(encryptedChoice, inputProof);

        for (uint256 i = 0; i < poll.options.length; i++) {
            ebool isMatch = FHE.eq(choice, FHE.asEuint32(uint32(i)));
            euint32 increment = FHE.select(isMatch, FHE.asEuint32(1), FHE.asEuint32(0));
            poll.encryptedCounts[i] = FHE.add(poll.encryptedCounts[i], increment);
            FHE.allowThis(poll.encryptedCounts[i]);
        }

        hasVoted[pollId][msg.sender] = true;
        emit VoteCast(pollId, msg.sender);
    }

    function closePoll(uint256 pollId) external pollExists(pollId) {
        Poll storage poll = polls[pollId];
        require(block.timestamp >= poll.endTime, "Poll still active");
        require(!poll.isClosed, "Poll already closed");

        for (uint256 i = 0; i < poll.encryptedCounts.length; i++) {
            poll.encryptedCounts[i] = FHE.makePubliclyDecryptable(poll.encryptedCounts[i]);
        }
        poll.isClosed = true;

        emit PollClosed(pollId);
    }

    function publishResults(
        uint256 pollId,
        uint32[] calldata clearCounts,
        bytes calldata decryptionProof
    ) external pollExists(pollId) {
        Poll storage poll = polls[pollId];
        require(poll.isClosed, "Poll not closed");
        require(!poll.resultsPublished, "Results already published");
        require(clearCounts.length == poll.options.length, "Result length mismatch");

        bytes32[] memory handles = new bytes32[](clearCounts.length);
        for (uint256 i = 0; i < clearCounts.length; i++) {
            handles[i] = euint32.unwrap(poll.encryptedCounts[i]);
        }

        bytes memory abiEncodedCounts = _encodeUint32Array(clearCounts);
        FHE.checkSignatures(handles, abiEncodedCounts, decryptionProof);

        poll.resultsPublished = true;
        for (uint256 i = 0; i < clearCounts.length; i++) {
            poll.decryptedCounts[i] = clearCounts[i];
        }

        emit ResultsPublished(pollId, clearCounts);
    }

    function getPoll(uint256 pollId)
        external
        view
        pollExists(pollId)
        returns (string memory, string[] memory, uint256, bool, bool, address)
    {
        Poll storage poll = polls[pollId];
        return (poll.title, poll.options, poll.endTime, poll.isClosed, poll.resultsPublished, poll.creator);
    }

    function getEncryptedCounts(uint256 pollId) external view pollExists(pollId) returns (bytes32[] memory) {
        Poll storage poll = polls[pollId];
        bytes32[] memory handles = new bytes32[](poll.encryptedCounts.length);
        for (uint256 i = 0; i < poll.encryptedCounts.length; i++) {
            handles[i] = euint32.unwrap(poll.encryptedCounts[i]);
        }
        return handles;
    }

    function getDecryptedResults(uint256 pollId) external view pollExists(pollId) returns (uint32[] memory) {
        Poll storage poll = polls[pollId];
        require(poll.resultsPublished, "Results not published");
        return poll.decryptedCounts;
    }

    function getHasVoted(uint256 pollId, address voter) external view pollExists(pollId) returns (bool) {
        return hasVoted[pollId][voter];
    }

    function _encodeUint32Array(uint32[] memory values) private pure returns (bytes memory encoded) {
        encoded = new bytes(values.length * 32);
        for (uint256 i = 0; i < values.length; i++) {
            bytes32 padded = bytes32(uint256(values[i]));
            assembly {
                mstore(add(encoded, add(32, mul(i, 32))), padded)
            }
        }
    }
}
