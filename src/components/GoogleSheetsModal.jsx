import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  RefreshCw,
  FileSpreadsheet,
  UploadCloud,
  Sparkles,
  AlertCircle,
  Link2,
  KeyRound,
  ExternalLink,
} from 'lucide-react';
import appsScriptCode from '../../google-apps-script/Code.gs?raw';

import { getLocalHrPasscode, setLocalHrPasscode } from './HrAuthModal';

const GOOGLE_SHEET_URL = import.meta.env.VITE_GOOGLE_SHEET_URL || '';

export default function GoogleSheetsModal({
  isOpen,
  scriptUrl,
  localCount,
  hasHrPasscode,
  onClose,
  onSaveConfig,
  onTestAndSync,
  onInitHeaders,
  onPushLocalToSheet,
}) {
  const [urlInput, setUrlInput] = useState(scriptUrl);
  const [hrCodeInput, setHrCodeInput] = useState(() => getLocalHrPasscode());
  // HR passcode from the Apps Script, asked for here until the app has a verified one
  const [sheetPasscode, setSheetPasscode] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  if (!isOpen) return null;

  const employeeFormUrl = `${window.location.origin}${window.location.pathname}?view=form`;

  const handleCopyEmployeeLink = async () => {
    try {
      await navigator.clipboard.writeText(employeeFormUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setStatusMsg({ type: 'success', text: `Employee Form URL: ${employeeFormUrl}` });
    }
  };

  const handleSavePasscode = () => {
    if (!hrCodeInput.trim()) {
      setStatusMsg({ type: 'error', text: 'HR passcode cannot be empty.' });
      return;
    }
    setLocalHrPasscode(hrCodeInput);
    setStatusMsg({ type: 'success', text: 'HR passcode updated for this browser.' });
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowCode(true);
    }
  };

  const runAction = async (fn, successText) => {
    const cleanUrl = urlInput.trim();
    if (!cleanUrl) {
      setStatusMsg({ type: 'error', text: 'Please paste your Google Apps Script Web App URL first.' });
      return;
    }
    if (!hasHrPasscode && !sheetPasscode) {
      setStatusMsg({
        type: 'error',
        text: 'Enter the HR passcode you set as HR_PASSCODE in the Apps Script Script properties.',
      });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      onSaveConfig(cleanUrl);
      const res = await fn(cleanUrl, hasHrPasscode ? undefined : sheetPasscode);
      setStatusMsg({ type: 'success', text: successText(res) });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    setUrlInput('');
    onSaveConfig('');
    setStatusMsg({ type: 'success', text: 'Disconnected Google Sheet. App will use local browser storage.' });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gs-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2 id="gs-modal-title">Google Sheets Connection</h2>
              <p>Sync employee rows directly with your Google Sheet columns</p>
            </div>
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="setup-steps">
            <div className="setup-steps-header">
              <span>Quick 5-Step Setup (No backend server required)</span>
              <div className="setup-code-btns">
                {GOOGLE_SHEET_URL && (
                  <a
                    href={GOOGLE_SHEET_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} />
                    Open Sheet
                  </a>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCode((s) => !s)}>
                  {showCode ? 'Hide Script' : 'View Code.gs'}
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyScript}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied!' : 'Copy Apps Script'}
                </button>
              </div>
            </div>
            <ol>
              <li>Open your Google Sheet, click <strong>Extensions → Apps Script</strong>.</li>
              <li>Click <strong>Copy Apps Script</strong> above and paste it into <code>Code.gs</code> (replacing existing code), then save.</li>
              <li>
                Open <strong>Project Settings (gear) → Script properties</strong> and add <code>HR_PASSCODE</code> with
                your HR passcode. Only the Apps Script knows it; it is never stored in this website.
              </li>
              <li>
                Click <strong>Deploy → New deployment → Web app</strong>. Set <em>Execute as: Me</em> and{' '}
                <em>Who has access: Anyone</em>. To update an existing script, use{' '}
                <strong>Manage deployments → Edit → New version</strong> instead so the URL stays the same.
              </li>
              <li>Authorize the script and paste the generated <code>/exec</code> Web App URL below.</li>
            </ol>

            {showCode && (
              <pre className="code-preview">
                <code>{appsScriptCode}</code>
              </pre>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="gs-url-input">Google Apps Script Web App URL</label>
            <input
              id="gs-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
            />
          </div>

          {!hasHrPasscode && (
            <div className="form-field">
              <label htmlFor="gs-passcode-input">HR passcode (HR_PASSCODE from Apps Script)</label>
              <input
                id="gs-passcode-input"
                type="password"
                autoComplete="current-password"
                value={sheetPasscode}
                onChange={(e) => setSheetPasscode(e.target.value)}
                placeholder="Needed to read and manage the sheet"
              />
            </div>
          )}

          <div className="hint-note">
            <FileSpreadsheet size={15} />
            <span>
              The sheet keeps <strong>68 columns</strong>: your 58 Excel columns (Name to Declaration &amp;
              Consent), then 10 Bank &amp; HR columns (Account Holder, Bank, Account No, IFSC, Employee ID, Job
              Title, Department, Start Date, Status, Reporting To). A 58-column sheet gets the extra headers added
              on the first save.
            </span>
          </div>

          {statusMsg && (
            <div className={`alert ${statusMsg.type === 'error' ? 'alert-error' : 'alert-success'}`}>
              <AlertCircle size={16} />
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="modal-actions-grid">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() =>
                runAction(
                  onInitHeaders,
                  (res) => `Headers verified in "${res.sheetName}" (${res.columns} columns).`
                )
              }
            >
              <Sparkles size={15} />
              Initialize Sheet Headers
            </button>

            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                runAction(
                  onTestAndSync,
                  (res) => `Synced ${res.records.length} employee(s) from "${res.sheetName}".`
                )
              }
            >
              <RefreshCw size={15} className={busy ? 'spin' : ''} />
              Save URL &amp; Sync Sheet
            </button>

            {localCount > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() =>
                  runAction(
                    onPushLocalToSheet,
                    (res) => `Uploaded ${res.inserted} local record(s) to Google Sheet.`
                  )
                }
              >
                <UploadCloud size={15} />
                Push {localCount} Local Record{localCount === 1 ? '' : 's'} to Sheet
              </button>
            )}
          </div>

          <div className="hr-extra-settings">
            <div className="hr-setting-row">
              <div>
                <strong>Shareable Employee-Only Form Link</strong>
                <span>Opens directly into the employee form without the HR Portal button.</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyEmployeeLink}>
                {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                {copiedLink ? 'Link Copied!' : 'Copy ?view=form Link'}
              </button>
            </div>

            {scriptUrl ? (
              <div className="hr-setting-row">
                <div>
                  <strong>HR Portal Passcode</strong>
                  <span>
                    Change it in Apps Script → Project Settings → Script properties → <code>HR_PASSCODE</code>.
                    HR then unlocks with the new passcode.
                  </span>
                </div>
              </div>
            ) : (
              <div className="hr-setting-row">
                <div className="hr-passcode-field">
                  <label htmlFor="hr-passcode-setting">HR Portal Passcode (this browser only)</label>
                  <input
                    id="hr-passcode-setting"
                    type="password"
                    value={hrCodeInput}
                    onChange={(e) => setHrCodeInput(e.target.value)}
                  />
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleSavePasscode}>
                  <KeyRound size={14} />
                  Update Passcode
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          {scriptUrl ? (
            <button type="button" className="btn btn-danger-ghost" onClick={handleDisconnect} disabled={busy}>
              Disconnect Sheet
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
