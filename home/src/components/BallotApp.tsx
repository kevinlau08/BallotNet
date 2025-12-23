import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount, usePublicClient, useReadContract } from 'wagmi';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { Header } from './Header';
import { PollCreator } from './PollCreator';
import type { PollCreationPayload } from './PollCreator';
import { PollList } from './PollList';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { useEthersSigner } from '../hooks/useEthersSigner';

export type PollView = {
  id: number;
  title: string;
  options: string[];
  endTime: number;
  isClosed: boolean;
  resultsPublished: boolean;
  creator: string;
  onChainResults?: number[];
};

export function BallotApp() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const signer = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [pollCount, setPollCount] = useState(0);
  const [polls, setPolls] = useState<PollView[]>([]);
  const [loadingPolls, setLoadingPolls] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: pollCountData, refetch: refetchPollCount } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'pollCount',
    query: {
      refetchInterval: 8000,
    },
  });

  useEffect(() => {
    if (pollCountData !== undefined) {
      setPollCount(Number(pollCountData));
    }
  }, [pollCountData]);

  const loadPolls = useCallback(
    async (overrideCount?: number) => {
      if (!publicClient) {
        return;
      }
      const count = overrideCount ?? pollCount;
      setLoadingPolls(true);
      setError(null);
      try {
        const results: PollView[] = [];
        for (let i = 0; i < count; i++) {
          const pollId = BigInt(i);
          const [title, options, endTime, isClosed, resultsPublished, creator] = (await publicClient.readContract({
            address: CONTRACT_ADDRESS,
            abi: CONTRACT_ABI,
            functionName: 'getPoll',
            args: [pollId],
          })) as [string, string[], bigint, boolean, boolean, string];

          let onChainResults: number[] | undefined;
          if (resultsPublished) {
            const published = (await publicClient.readContract({
              address: CONTRACT_ADDRESS,
              abi: CONTRACT_ABI,
              functionName: 'getDecryptedResults',
              args: [pollId],
            })) as readonly number[];
            onChainResults = Array.from(published);
          }

          results.push({
            id: i,
            title,
            options,
            endTime: Number(endTime),
            isClosed,
            resultsPublished,
            creator,
            onChainResults,
          });
        }
        setPolls(results.reverse());
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load polls';
        setError(message);
      } finally {
        setLoadingPolls(false);
      }
    },
    [pollCount, publicClient],
  );

  useEffect(() => {
    loadPolls();
  }, [loadPolls]);

  const refreshPolls = useCallback(async () => {
    const updated = await refetchPollCount();
    const nextCount = updated.data !== undefined ? Number(updated.data) : pollCount;
    await loadPolls(nextCount);
    setPollCount(nextCount);
  }, [loadPolls, pollCount, refetchPollCount]);

  const handleCreatePoll = useCallback(
    async (payload: PollCreationPayload) => {
      if (!signer) {
        throw new Error('Connect wallet to create a poll');
      }
      const resolvedSigner = await signer;
      const { Contract } = await import('ethers');
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, resolvedSigner);
      const tx = await contract.createPoll(payload.title, payload.options, payload.endTime);
      await tx.wait();
      await refreshPolls();
    },
    [refreshPolls, signer],
  );

  const heading = useMemo(
    () => ({
      title: 'BallotNet',
      subtitle: 'Confidential polls with Zama FHE — encrypted votes, verifiable results.',
    }),
    [],
  );

  return (
    <div className="ballot-layout">
      <Header heading={heading.title} subheading={heading.subtitle} />

      <section className="grid-two-columns">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Create poll</p>
              <h3 className="panel-title">Launch a confidential vote</h3>
              <p className="panel-subtitle">
                Set a title, add 2-4 options, and choose when voting ends. Votes stay encrypted until the timer expires.
              </p>
            </div>
          </div>
          <PollCreator onCreate={handleCreatePoll} disabled={!isConnected} />
        </div>

        <div className="panel status-panel">
          <div className="status-grid">
            <div>
              <p className="eyebrow">Active polls</p>
              <h2 className="status-number">{polls.filter((p) => !p.isClosed).length}</h2>
              <p className="muted">Open ballots accepting votes</p>
            </div>
            <div>
              <p className="eyebrow">Published results</p>
              <h2 className="status-number">{polls.filter((p) => p.resultsPublished).length}</h2>
              <p className="muted">Finalized on-chain outcomes</p>
            </div>
            <div>
              <p className="eyebrow">You are</p>
              <h2 className="status-number">{address ? `${address.slice(0, 6)}...${address.slice(-4)}` : 'Guest'}</h2>
              <p className="muted">Connect to vote, close, or publish</p>
            </div>
          </div>
          {zamaError && <div className="alert error">Encryption SDK error: {zamaError}</div>}
          {zamaLoading && <div className="alert info">Preparing Zama relayer...</div>}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Polls</p>
            <h3 className="panel-title">Encrypted ballots</h3>
          </div>
          <button className="ghost-button" onClick={refreshPolls}>
            Refresh
          </button>
        </div>
        {error && <div className="alert error">{error}</div>}
        <PollList
          polls={polls}
          address={address}
          signer={signer}
          instance={instance}
          zamaLoading={zamaLoading}
          loading={loadingPolls}
          onRefresh={refreshPolls}
        />
      </section>
    </div>
  );
}
