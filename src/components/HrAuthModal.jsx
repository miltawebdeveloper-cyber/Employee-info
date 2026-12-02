import React, { useState } from 'react';
import { Lock, X, AlertCircle, ShieldCheck } from 'lucide-react';

const PASSCODE_STORAGE_KEY = 'employee_info_hr_passcode_v1';

export function getHrPasscode() {
  return (
    localStorage.getItem(PASSCODE_STORAGE_KEY) ||
    import.meta.env.VITE_HR_PASSCODE ||
    'HR@2026'
  );
}

export function setHrPasscode(newCode) {
  const clean = (newCode || '').trim();
  if (clean) {
    localStorage.setItem(PASSCODE_STORAGE_KEY, clean);
  }
}

export default function HrAuthModal({ isOpen, onClose, onUnlock }) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (passcode === getHrPasscode()) {
      setPasscode('');
      setError('');
      onUnlock();
    } else {
      setError('Incorrect HR passcode. Please try again.');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="hr-auth-title">
      <div className="modal-card modal-card-sm">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon modal-icon-blue">
              <Lock size={19} />
            </div>
            <div>
              <h2 id="hr-auth-title">HR Portal Access</h2>
              <p>Enter the HR passcode to view and manage employee records</p>
            </div>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-field">
              <label htmlFor="hr-passcode-input">HR Passcode</label>
              <input
                id="hr-passcode-input"
                type="password"
                autoFocus
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter HR passcode"
              />
            </div>

            {error && (
              <div className="alert alert-error">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="hint-note">
              <ShieldCheck size={15} />
              <span>
                Employees do not need this passcode—they submit directly on the main form. Default passcode is{' '}
                <code>HR@2026</code> (configurable via <code>VITE_HR_PASSCODE</code> or inside HR Settings).
              </span>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Unlock HR Portal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
