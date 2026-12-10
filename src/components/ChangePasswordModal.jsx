import React, { useState } from 'react';
import { KeyRound, X, AlertCircle, ShieldCheck } from 'lucide-react';
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from '../services/hrPassword';

export default function ChangePasswordModal({ isOpen, sheetConnected, onClose, onChangePassword }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const close = () => {
    setCurrent('');
    setNext('');
    setConfirmation('');
    setError('');
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const problem = newPasswordProblem(next, confirmation);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onChangePassword(current, next);
      close();
    } catch (err) {
      setError(err.message || 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  };

  const field = (id, label, value, setValue, autoComplete, extra = {}) => (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (error) setError('');
        }}
        {...extra}
      />
    </div>
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon modal-icon-blue">
              <KeyRound size={19} />
            </div>
            <div>
              <h2 id="change-password-title">Change HR password</h2>
              <p>The password HR uses to sign in</p>
            </div>
          </div>
          <button type="button" className="icon-close" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {field('current-password', 'Current password', current, setCurrent, 'current-password', {
              autoFocus: true,
            })}
            {field('new-password', 'New password', next, setNext, 'new-password', {
              placeholder: `At least ${MIN_PASSWORD_LENGTH} characters`,
            })}
            {field('confirm-password', 'Confirm new password', confirmation, setConfirmation, 'new-password')}

            {error && (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="hint-note">
              <ShieldCheck size={15} />
              <span>
                {sheetConnected
                  ? 'The Apps Script keeps only a protected (hashed) copy. Changing it signs HR out on every other device.'
                  : 'This browser keeps only a protected (hashed) copy of the password.'}
              </span>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!current || !next || busy}>
              {busy ? 'Saving…' : 'Change password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
