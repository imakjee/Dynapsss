import React, { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';

let bootstrapRoot: Root | null = null;
let bundleLoaded = false;

function loadDynoPassBundle() {
  if (bundleLoaded) return;
  bundleLoaded = true;
  if (bootstrapRoot) {
    bootstrapRoot.unmount();
    bootstrapRoot = null;
  }
  const script = document.createElement('script');
  script.type = 'module';
  script.src = '/assets/aistudio/index-CwlNeZZD_2b223e94.js';
  document.body.appendChild(script);
}

function FirstRunAdminSetup({ onComplete }: { onComplete: () => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError('Admin username is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/Auth/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ username: trimmedUser, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Unable to complete initial setup.');
        return;
      }
      onComplete();
    } catch {
      setError('Connection error while saving administrator account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="brand-lockup">
          <img src="/assets/logo1-CVSUHJ7F.png" alt="Dyno Pass" />
          <div>
            <h1>Dyno Pass</h1>
          </div>
        </div>
        <h2>Initial Admin Setup</h2>
        <p className="lede">
          Claim the administrator account to initialize your Dyno Pass workspace.
        </p>
        {error ? (
          <p className="field-error" style={{ marginBottom: '12px' }}>
            {error}
          </p>
        ) : null}
        <form onSubmit={handleSubmit}>
          <div className="field" style={{ marginBottom: '12px' }}>
            <label className="field__label" htmlFor="setup-username">
              Admin Username
            </label>
            <input
              id="setup-username"
              className="field__input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter admin username"
              autoComplete="username"
            />
          </div>
          <div className="field" style={{ marginBottom: '12px' }}>
            <label className="field__label" htmlFor="setup-password">
              Password
            </label>
            <input
              id="setup-password"
              className="field__input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              autoComplete="new-password"
            />
          </div>
          <div className="field" style={{ marginBottom: '16px' }}>
            <label className="field__label" htmlFor="setup-confirm">
              Confirm Password
            </label>
            <input
              id="setup-confirm"
              className="field__input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              autoComplete="new-password"
            />
          </div>
          <button
            type="submit"
            className="btn btn--primary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Setting up...' : 'Create Admin Account & Launch'}
          </button>
        </form>
      </div>
    </div>
  );
}

function BootstrapGate() {
  const [status, setStatus] = useState<'checking' | 'setup' | 'ready'>('checking');

  useEffect(() => {
    let active = true;
    fetch('/api/Auth/bootstrap-status', { credentials: 'include' })
      .then((r) => r.json())
      .then((res) => {
        if (!active) return;
        if (res?.needsSetup) {
          setStatus('setup');
        } else {
          setStatus('ready');
          loadDynoPassBundle();
        }
      })
      .catch(() => {
        if (!active) return;
        setStatus('ready');
        loadDynoPassBundle();
      });
    return () => {
      active = false;
    };
  }, []);

  if (status === 'checking') {
    return (
      <div className="auth-screen">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div className="brand-lockup" style={{ justifyContent: 'center' }}>
            <img src="/assets/logo1-CVSUHJ7F.png" alt="Dyno Pass" />
            <div>
              <h1>Dyno Pass</h1>
            </div>
          </div>
          <p className="lede">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (status === 'setup') {
    return <FirstRunAdminSetup onComplete={() => loadDynoPassBundle()} />;
  }

  return null;
}

const container = document.getElementById('root');
if (container) {
  bootstrapRoot = createRoot(container);
  bootstrapRoot.render(<BootstrapGate />);
}
