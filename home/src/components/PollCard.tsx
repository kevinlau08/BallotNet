import { useMemo, useState } from 'react';
import { useReadContract } from 'wagmi';
import { ethers } from 'ethers';
import type { PollView } from './BallotApp';
import { CONTRACT_ABI, CONTRACT_ADDRESS } from '../config/contracts';
import { useEthersSigner } from '../hooks/useEthersSigner';

type Props = {
  poll: PollView;
  address?: string;
  signer: ReturnType<typeof useEthersSigner>;
  instance: any;
  zamaLoading: boolean;
  onRefresh: () => Promise<void>;
};

type DecryptedState = {
  counts: number[];
  proof: string;
};

export function PollCard({ poll, address, signer, instance, zamaLoading, onRefresh }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [voting, setVoting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [decrypting, setDecrypting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decrypted, setDecrypted] = useState<DecryptedState | null>(null);

  const { data: hasVotedData, refetch: refetchHasVoted } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getHasVoted',
    args: address ? [BigInt(poll.id), address as `0x${string}`] : undefined,
    query: {
      enabled: !!address,
    },
  });

  const { data: encryptedHandles, refetch: refetchHandles } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getEncryptedCounts',
    args: [BigInt(poll.id)],
    query: {
      enabled: poll.isClosed,
    },
  });

  const hasVoted = Boolean(hasVotedData);

  const timeStatus = useMemo(() => {
    const now = Math.floor(Date.now() / 1000);
    if (poll.isClosed) {
      return 'Closed';
    }
    if (poll.endTime <= now) {
      return 'Ready to close';
    }
    const diff = poll.endTime - now;
    const hours = Math.floor(diff / 3600);
    const minutes = Math.floor((diff % 3600) / 60);
    return `${hours > 0 ? `${hours}h ` : ''}${minutes}m left`;
  }, [poll.endTime, poll.isClosed]);

  const onVote = async () => {
    if (selected === null) {
      setError('Select an option before voting.');
      return;
    }
    if (!instance) {
      setError('Encryption service not ready yet.');
      return;
    }
    if (!signer) {
      setError('Connect wallet to vote.');
      return;
    }
    try {
      setError(null);
      setVoting(true);
      const resolvedSigner = await signer;
      const encryptedInput = await instance.createEncryptedInput(CONTRACT_ADDRESS, resolvedSigner.address).add32(selected).encrypt();
      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, resolvedSigner);
      const tx = await contract.vote(poll.id, encryptedInput.handles[0], encryptedInput.inputProof);
      await tx.wait();
      setDecrypted(null);
      await refetchHasVoted();
      await onRefresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to submit vote';
      setError(message);
    } finally {
      setVoting(false);
    }
  };

  const onClose = async () => {
    if (!signer) {
      setError('Connect wallet to close this poll.');
      return;
    }
    try {
      setError(null);
      setClosing(true);
      const resolvedSigner = await signer;
      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, resolvedSigner);
      const tx = await contract.closePoll(poll.id);
      await tx.wait();
      await refetchHandles();
      await onRefresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to close poll';
      setError(message);
    } finally {
      setClosing(false);
    }
  };

  const onDecrypt = async () => {
    if (!poll.isClosed) {
      setError('Close the poll before decrypting.');
      return;
    }
    if (!instance) {
      setError('Encryption service not ready yet.');
      return;
    }
    if (!encryptedHandles) {
      setError('No ciphertext handles available yet.');
      return;
    }
    try {
      setError(null);
      setDecrypting(true);
      const handles = (encryptedHandles as readonly string[]).map((h) => ethers.hexlify(h));
      const result = await instance.publicDecrypt(handles);
      const counts = handles.map((handle) => {
        const value = result.clearValues[handle] ?? result.clearValues[handle.toLowerCase()];
        return Number(value ?? 0);
      });
      setDecrypted({ counts, proof: result.decryptionProof });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to decrypt results';
      setError(message);
    } finally {
      setDecrypting(false);
    }
  };

  const onPublish = async () => {
    if (!decrypted) {
      setError('Decrypt results first.');
      return;
    }
    if (!signer) {
      setError('Connect wallet to publish results.');
      return;
    }
    try {
      setError(null);
      setPublishing(true);
      const resolvedSigner = await signer;
      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, resolvedSigner);
      const tx = await contract.publishResults(poll.id, decrypted.counts, decrypted.proof);
      await tx.wait();
      setDecrypted(null);
      await onRefresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to publish results';
      setError(message);
    } finally {
      setPublishing(false);
    }
  };

  const resultsToDisplay = poll.resultsPublished ? poll.onChainResults : decrypted?.counts;

  return (
    <div className="poll-card">
      <div className="poll-card-header">
        <div>
          <p className="eyebrow">Poll #{poll.id}</p>
          <h4 className="poll-title">{poll.title}</h4>
          <p className="muted">Owner: {poll.creator.slice(0, 6)}...{poll.creator.slice(-4)}</p>
        </div>
        <div className="status-chip">{poll.resultsPublished ? 'Results on-chain' : timeStatus}</div>
      </div>

      <div className="options-list">
        {poll.options.map((option, index) => (
          <label key={index} className={`option-tile ${selected === index ? 'selected' : ''}`}>
            <input
              type="radio"
              name={`poll-${poll.id}`}
              checked={selected === index}
              onChange={() => setSelected(index)}
              disabled={poll.isClosed || hasVoted || voting}
            />
            <span>{option}</span>
          </label>
        ))}
      </div>

      <div className="actions-row">
        <button
          className="primary-button"
          onClick={onVote}
          disabled={poll.isClosed || voting || hasVoted || zamaLoading}
        >
          {voting ? 'Submitting...' : hasVoted ? 'Already voted' : 'Submit encrypted vote'}
        </button>

        <button
          className="ghost-button"
          onClick={onClose}
          disabled={closing || poll.isClosed || poll.endTime > Math.floor(Date.now() / 1000)}
        >
          {closing ? 'Closing...' : 'Close poll'}
        </button>

        <button
          className="ghost-button"
          onClick={onDecrypt}
          disabled={decrypting || !poll.isClosed || poll.resultsPublished}
        >
          {decrypting ? 'Decrypting...' : 'Decrypt counts'}
        </button>

        <button
          className="secondary-button"
          onClick={onPublish}
          disabled={publishing || !decrypted || poll.resultsPublished}
        >
          {publishing ? 'Publishing...' : 'Publish results'}
        </button>
      </div>

      {resultsToDisplay && (
        <div className="results-grid">
          {resultsToDisplay.map((count, idx) => (
            <div key={idx} className="result-pill">
              <span>{poll.options[idx]}</span>
              <strong>{count}</strong>
            </div>
          ))}
        </div>
      )}

      <div className="meta-row">
        <span className="muted">Status: {poll.resultsPublished ? 'Finalized' : poll.isClosed ? 'Closed' : 'Open'}</span>
        <span className="muted">You {hasVoted ? 'voted' : "haven't voted"}</span>
      </div>

      {error && <div className="alert error">{error}</div>}
    </div>
  );
}
