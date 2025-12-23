import { useMemo, useState } from 'react';

export type PollCreationPayload = {
  title: string;
  options: string[];
  endTime: number;
};

type Props = {
  onCreate: (payload: PollCreationPayload) => Promise<void>;
  disabled?: boolean;
};

export function PollCreator({ onCreate, disabled }: Props) {
  const initialEndTime = useMemo(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 30);
    return now.toISOString().slice(0, 16);
  }, []);

  const [title, setTitle] = useState('');
  const [optionInputs, setOptionInputs] = useState<string[]>(['Option 1', 'Option 2']);
  const [endAt, setEndAt] = useState(initialEndTime);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const addOption = () => {
    if (optionInputs.length >= 4) return;
    setOptionInputs((prev) => [...prev, `Option ${prev.length + 1}`]);
  };

  const updateOption = (index: number, value: string) => {
    setOptionInputs((prev) => prev.map((opt, i) => (i === index ? value : opt)));
  };

  const removeOption = (index: number) => {
    if (optionInputs.length <= 2) return;
    setOptionInputs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedOptions = optionInputs.map((opt) => opt.trim()).filter(Boolean);
    if (!title.trim()) {
      setFormError('Add a title for your poll.');
      return;
    }
    if (trimmedOptions.length < 2 || trimmedOptions.length > 4) {
      setFormError('You need between 2 and 4 options.');
      return;
    }

    const endTimestamp = Math.floor(new Date(endAt).getTime() / 1000);
    if (Number.isNaN(endTimestamp) || endTimestamp <= Math.floor(Date.now() / 1000)) {
      setFormError('Pick an end time in the future.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onCreate({
        title: title.trim(),
        options: trimmedOptions,
        endTime: endTimestamp,
      });
      setTitle('');
      setOptionInputs(['Option 1', 'Option 2']);
      const reset = new Date();
      reset.setMinutes(reset.getMinutes() + 30);
      setEndAt(reset.toISOString().slice(0, 16));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create poll';
      setFormError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="creator-form" onSubmit={handleSubmit}>
      <label className="form-field">
        <span className="label">Title</span>
        <input
          type="text"
          placeholder="What should we decide?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={disabled || isSubmitting}
        />
      </label>

      <label className="form-field">
        <span className="label">Ends at</span>
        <input
          type="datetime-local"
          value={endAt}
          onChange={(e) => setEndAt(e.target.value)}
          disabled={disabled || isSubmitting}
        />
      </label>

      <div className="form-field">
        <div className="label-row">
          <span className="label">Options</span>
          <span className="helper">2-4 items</span>
        </div>
        <div className="options-grid">
          {optionInputs.map((option, index) => (
            <div key={index} className="option-row">
              <input
                type="text"
                value={option}
                onChange={(e) => updateOption(index, e.target.value)}
                disabled={disabled || isSubmitting}
              />
              {optionInputs.length > 2 && (
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => removeOption(index)}
                  disabled={disabled || isSubmitting}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
        {optionInputs.length < 4 && (
          <button
            type="button"
            className="ghost-button"
            onClick={addOption}
            disabled={disabled || isSubmitting}
          >
            + Add option
          </button>
        )}
      </div>

      {formError && <div className="alert error">{formError}</div>}

      <button type="submit" className="primary-button" disabled={disabled || isSubmitting}>
        {disabled ? 'Connect wallet' : isSubmitting ? 'Creating...' : 'Create poll'}
      </button>
    </form>
  );
}
