import React from 'react';

const { Button, Field, Icon, Input } = window.HoursDesignSystem_76f0a9;

export default function ConnectionScreen({ status, error, onConnect, onRetry }) {
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmation, setConfirmation] = React.useState('');
  const [validation, setValidation] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  if (status === 'loading') {
    return (
      <main className="connection-screen">
        <div className="connection-panel">
          <div className="connection-mark">Hours<span>.</span></div>
          <div className="connection-status">
            <Icon name="RefreshCw" size={18} />
            <span>Opening your work ledger</span>
          </div>
        </div>
      </main>
    );
  }

  if (status === 'auth' || status === 'setup') {
    const setup = status === 'setup';
    const submit = async (event) => {
      event.preventDefault();
      if (submitting) return;
      if (!username.trim()) {
        setValidation('Enter your username.');
        return;
      }
      if (password.length < 10) {
        setValidation('Use at least 10 characters for your password.');
        return;
      }
      if (setup && password !== confirmation) {
        setValidation('The passwords do not match.');
        return;
      }
      setValidation('');
      setSubmitting(true);
      await onConnect({ mode: setup ? 'setup' : 'login', username, password });
      setSubmitting(false);
    };
    return (
      <main className="connection-screen">
        <form className="connection-panel" onSubmit={submit}>
          <div className="connection-mark">Hours<span>.</span></div>
          <div>
            <h1>{setup ? 'Secure your ledger' : 'Open your ledger'}</h1>
            <p>
              {setup
                ? 'Create the account for this self-hosted instance. Your existing work stays in SQLite.'
                : 'Sign in to your self-hosted Hours account.'}
            </p>
          </div>
          <Field label="Username" htmlFor="account-username">
            <Input
              id="account-username"
              autoFocus
              autoCapitalize="none"
              autoComplete="username"
              spellCheck="false"
              disabled={submitting}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                if (validation) setValidation('');
              }}
            />
          </Field>
          <Field
            label={setup ? 'Create password' : 'Password'}
            hint={setup ? '10–128 characters' : undefined}
            error={validation || error}
            htmlFor="account-password"
          >
            <Input
              id="account-password"
              type="password"
              autoComplete={setup ? 'new-password' : 'current-password'}
              disabled={submitting}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (validation) setValidation('');
              }}
            />
          </Field>
          {setup ? (
            <Field label="Confirm password" htmlFor="account-password-confirmation">
              <Input
                id="account-password-confirmation"
                type="password"
                autoComplete="new-password"
                disabled={submitting}
                value={confirmation}
                onChange={(event) => {
                  setConfirmation(event.target.value);
                  if (validation) setValidation('');
                }}
              />
            </Field>
          ) : null}
          <Button type="submit" variant="primary" full disabled={submitting}>
            {submitting ? (setup ? 'Creating…' : 'Opening…') : setup ? 'Create account' : 'Open Hours'}
          </Button>
        </form>
      </main>
    );
  }

  return (
    <main className="connection-screen">
      <div className="connection-panel">
        <div className="connection-mark">Hours<span>.</span></div>
        <div>
          <h1>Server unavailable</h1>
          <p>{error || 'Hours could not reach its SQLite service. Check that the server is running.'}</p>
        </div>
        <Button icon="RefreshCw" onClick={onRetry}>Try again</Button>
      </div>
    </main>
  );
}
