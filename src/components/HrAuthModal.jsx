import React, { useState } from 'react';
import { Lock, X, AlertCircle, ShieldCheck } from 'lucide-react';

const PASSCODE_STORAGE_KEY = 'employee_info_hr_passcode_v1';
const DEFAULT_LOCAL_PASSCODE = 'HR@2026';

/**
 * Passcode for the HR Portal when NO Google Sheet is connected (records live only in
 * this browser). With a sheet connected, the Apps Script checks the passcode instead
 * (its HR_PASSCODE script property), so it is never stored in the website.
 */
export function getLocalHrPasscode() {
  return localStorage.getItem(PASSCODE_STORAGE_KEY) || DEFAULT_LOCAL_PASSCODE;
}

export function setLocalHrPasscode(newCode) {
  const clean = (newCode || '').trim();
  if (clean) {
    localStorage.setItem(PASSCODE_STORAGE_KEY, clean);
  }
}

export default function HrAuthModal({ isOpen, sheetConnected, onClose, onUnlock }) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!passcode || checking) return;
    setChecking(true);
    setError('');
    try {
      await onUnlock(passcode);
      setPasscode('');
    } catch (err) {
      setError(err.message || 'Incorrect HR passcode. Please try again.');
    } finally {
      setChecking(false);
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
                autoComplete="current-password"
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
                Employees do not need this passcode—they submit directly on the main form.{' '}
                {sheetConnected ? (
                  <>
                    The passcode is checked by your Google Apps Script (<code>HR_PASSCODE</code> in
                    its Script properties).
                  </>
                ) : (
                  <>
                    No Google Sheet is connected, so this browser&apos;s passcode is used (default{' '}
                    <code>{DEFAULT_LOCAL_PASSCODE}</code>, changeable in Google Sheet settings).
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!passcode || checking}>
              {checking ? 'Checking…' : 'Unlock HR Portal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
