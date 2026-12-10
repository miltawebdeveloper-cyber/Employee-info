import React, { useState } from 'react';
import { Lock, AlertCircle, ShieldCheck, KeyRound } from 'lucide-react';
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from '../services/hrPassword';

/**
 * HR sign-in: the site's main page until HR signs in.
 * mode 'create' appears once, when no Google Sheet is connected and this browser has no HR password yet.
 */
export default function HrLogin({ mode = 'signin', sheetConnected, onSignIn, onCreatePassword }) {
  const creating = mode === 'create';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password || busy) return;
    if (creating) {
      const problem = newPasswordProblem(password, confirmation);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      await (creating ? onCreatePassword(password) : onSignIn(password));
    } catch (err) {
      setError(err.message || 'Sign-in failed. Please try again.');
      setBusy(false);
    }
  };

  const clearError = () => {
    if (error) setError('');
  };

  return (
    <section className="hr-login" aria-labelledby="hr-login-title">
      <div className="card hr-login-card">
        <div className="hr-login-header">
          <div className="modal-icon modal-icon-blue">
            {creating ? <KeyRound size={19} /> : <Lock size={19} />}
          </div>
          <div>
            <h2 id="hr-login-title">{creating ? 'Create the HR password' : 'HR sign in'}</h2>
            <p>
              {creating
                ? 'Set the password HR will use to sign in on this browser'
                : 'Sign in to view and manage employee records'}
            </p>
          </div>
        </div>

        <form className="hr-login-body" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="hr-password-input">{creating ? 'New password' : 'HR password'}</label>
            <input
              id="hr-password-input"
              type="password"
              autoFocus
              autoComplete={creating ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearError();
              }}
              placeholder={creating ? `At least ${MIN_PASSWORD_LENGTH} characters` : 'Enter HR password'}
            />
          </div>

          {creating && (
            <div className="form-field">
              <label htmlFor="hr-password-confirm">Confirm password</label>
              <input
                id="hr-password-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(e) => {
                  setConfirmation(e.target.value);
                  clearError();
                }}
                placeholder="Type the password again"
              />
            </div>
          )}

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn btn-primary hr-login-submit" disabled={!password || busy}>
            {busy ? (creating ? 'Saving…' : 'Signing in…') : creating ? 'Create password & sign in' : 'Sign in'}
          </button>

          <div className="hint-note">
            <ShieldCheck size={15} />
            <span>
              Only HR signs in. Employees fill in their details on the employee form (the{' '}
              <strong>Employee Form</strong> button above, or the shared employee link).{' '}
              {sheetConnected ? (
                <>
                  Your Google Apps Script checks the password and keeps only a protected (hashed) copy of
                  it. Forgot it? The Google Sheet owner can set a new one in Apps Script → Project Settings
                  → Script properties → <code>HR_PASSWORD</code>.
                </>
              ) : (
                <>
                  No Google Sheet is connected, so this password protects the HR Portal in this browser only.
                  The browser keeps only a protected (hashed) copy of it.
                </>
              )}
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
