import React from 'react';
import { CheckCircle2, Printer, FilePlus2 } from 'lucide-react';

export default function EmployeeSuccess({
  record,
  savedToSheet,
  onPrint,
  onNewSubmission,
}) {
  return (
    <div className="success-wrap">
      <div className="card success-card">
        <div className="success-badge">
          <CheckCircle2 size={34} />
        </div>
        <h2>Thank you, {record?.name}!</h2>
        <p className="success-subtitle">
          {savedToSheet
            ? 'Your employee information has been securely recorded in the company Google Sheet.'
            : 'Your employee information has been saved on this device. (HR can sync it to Google Sheets once connected.)'}
        </p>

        <div className="success-summary">
          <div>
            <span>Email</span>
            <strong>{record?.email || '—'}</strong>
          </div>
          <div>
            <span>Phone</span>
            <strong>{record?.ph1 || '—'}</strong>
          </div>
          <div>
            <span>Declaration</span>
            <strong>{record?.consent || 'Pending'}</strong>
          </div>
        </div>

        <div className="success-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onPrint(record)}
          >
            <Printer size={16} />
            Print / Save PDF Copy
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onNewSubmission}
          >
            <FilePlus2 size={16} />
            Submit Another Response
          </button>
        </div>
      </div>
    </div>
  );
}
