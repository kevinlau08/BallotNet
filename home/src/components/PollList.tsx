import type { PollView } from './BallotApp';
import { PollCard } from './PollCard';
import { useEthersSigner } from '../hooks/useEthersSigner';

type Props = {
  polls: PollView[];
  address?: string;
  signer: ReturnType<typeof useEthersSigner>;
  instance: any;
  zamaLoading: boolean;
  loading: boolean;
  onRefresh: () => Promise<void>;
};

export function PollList({ polls, address, signer, instance, zamaLoading, loading, onRefresh }: Props) {
  if (loading) {
    return <div className="muted">Loading polls from chain...</div>;
  }

  if (polls.length === 0) {
    return <div className="empty-state">No polls yet. Create one to get the first encrypted vote in.</div>;
  }

  return (
    <div className="poll-grid">
      {polls.map((poll) => (
        <PollCard
          key={poll.id}
          poll={poll}
          address={address}
          signer={signer}
          instance={instance}
          zamaLoading={zamaLoading}
          onRefresh={onRefresh}
        />
      ))}
    </div>
  );
}
