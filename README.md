# BallotNet

BallotNet is a privacy-preserving voting dApp built on Zama FHEVM. It enables anyone to create a poll, allows anyone to
vote with fully homomorphic encryption, keeps tallies encrypted during the vote, and reveals results only after the poll
ends. The system supports publishing verified results on-chain after decryption.

## Problem
Most on-chain voting systems expose user choices and can leak partial results early, which biases outcomes and undermines
privacy. Traditional off-chain systems often require a trusted tallying authority, limiting transparency and auditability.

## Solution
BallotNet uses Zama FHEVM to encrypt every vote on-chain. Encrypted tallies update as votes arrive, while decryption is
blocked until the poll ends. After the end time, anyone can trigger finalization and make results public, with optional
on-chain publishing for verification.

## How It Works
1. A user creates a poll with a name, 2-4 options, and an end time.
2. Voters submit encrypted choices; plaintext votes never touch the chain.
3. The contract maintains encrypted tallies throughout the voting period.
4. After the end time, anyone can finalize to make results public and decryptable.
5. The decrypted results can be posted on-chain, enabling public verification.

## Advantages
- Privacy by default: votes remain encrypted at rest and in computation.
- No early disclosure: tallies cannot be decrypted until the poll ends.
- Verifiable outcome: results can be published on-chain for public audit.
- Open participation: any address can create and vote in polls.
- Trust minimization: no trusted tallying server is needed.

## Tech Stack
- Smart contracts: Solidity, Hardhat, Zama FHEVM libraries
- Frontend: React + Vite
- Web3: viem (reads) and ethers (writes)
- Wallets: RainbowKit + wagmi
- Relayer: Zama relayer SDK (see docs in `docs/`)

## Repository Layout
```
contracts/        Solidity contracts
deploy/           Deployment scripts
tasks/            Hardhat tasks
test/             Contract tests
deployments/      Deployment artifacts and ABI outputs
docs/             Zama-related docs and references
home/             Frontend (React + Vite)
```

## Setup and Usage
### Prerequisites
- Node.js 20+
- npm

### Install Dependencies
```bash
npm install
```

### Compile and Test
```bash
npm run compile
npm run test
```

### Run Local Node and Deploy Locally
Local deployment is required for development validation before testnet deployment.
```bash
npx hardhat node
npx hardhat deploy --network localhost
```

### Run Tasks
Custom Hardhat tasks live in `tasks/`. Run with:
```bash
npx hardhat --help
```

### Deploy to Sepolia
After tasks and tests pass, deploy to Sepolia using a private key.
```bash
npx hardhat deploy --network sepolia
```

### Verify (Optional)
```bash
npx hardhat verify --network sepolia <CONTRACT_ADDRESS>
```

## Environment Configuration (Contracts Only)
Hardhat reads values from `.env`:
- `PRIVATE_KEY` (required)
- `INFURA_API_KEY` (required)
- `ETHERSCAN_API_KEY` (optional)

Mnemonic-based deployment is not used.

## Frontend
The frontend is in `home/`.
```bash
cd home
npm install
npm run dev
```

Frontend rules:
- Reads use viem, writes use ethers.
- No Tailwind, no local storage usage, no localhost network.
- No frontend environment variables.
- No JSON files inside frontend code.
- ABI must be copied from `deployments/sepolia` after each deployment.

## ABI Sync
Contract ABIs are generated in `deployments/sepolia`. The frontend must use those ABIs to stay aligned with on-chain
interfaces.

## Security and Privacy Notes
- FHE keeps votes encrypted during storage and computation.
- Decryption is permitted only after the end time and explicit finalization.
- Result publication on-chain enables community verification.

## Limitations
- FHE operations are more computationally expensive than plaintext voting.
- Decryption relies on protocol availability after poll finalization.
- The project targets Sepolia for public testing and demonstration.

## Future Plans
- Multi-poll dashboards with better discovery and filtering.
- Batch finalization and result publishing.
- Additional result-verification tooling for third-party auditors.
- Multi-chain deployments after testnet stability.
- Advanced voting modes (ranked choice, weighted votes).

## License
BSD-3-Clause-Clear. See `LICENSE`.
