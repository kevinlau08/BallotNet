import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'BallotNet',
  projectId: '4f16f3c5b95d46d4836fcf888e5ab123',
  chains: [sepolia],
  ssr: false,
});
