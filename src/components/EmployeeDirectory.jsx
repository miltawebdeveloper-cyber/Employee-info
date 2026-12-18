import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Printer,
  FileDown,
  Loader2,
  Pencil,
  Trash2,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Users,
  ShieldCheck,
  Building2,
  AlertTriangle,
} from 'lucide-react';
import { recordIssues, storedFields } from '../data/validation';

// Values that belong to one employee only; normalised so spacing / case differences still match
const UNIQUE_KEYS = [
  { key: 'pan', label: 'PAN', normalize: (v) => v.replace(/\s/g, '').toUpperCase() },
  { key: 'aadhaar', label: 'Aadhaar', normalize: (v) => v.replace(/\D/g, '') },
  { key: 'email', label: 'email', normalize: (v) => v.trim().toLowerCase() },
];

/** Per record id: missing / invalid field labels, and other records sharing its PAN, Aadhaar or email. */
function buildRecordFlags(records, fields) {
  const groups = new Map(); // e.g. "pan:ABCDE1234F" -> [records]
  const keyOf = (rec, u) => {
    const value = u.normalize(String(rec[u.key] ?? ''));
    return value ? `${u.key}:${value}` : null;
  };
  for (const rec of records) {
    for (const u of UNIQUE_KEYS) {
      const id = keyOf(rec, u);
      if (id) groups.set(id, [...(groups.get(id) || []), rec]);
    }
  }

  const flags = new Map();
  for (const rec of records) {
    const duplicates = [];
    for (const u of UNIQUE_KEYS) {
      const id = keyOf(rec, u);
      const others = id ? groups.get(id).filter((r) => r !== rec) : [];
      if (others.length) {
        duplicates.push(`Same ${u.label} as ${others.map((r) => r.name || '(Unnamed)').join(', ')}`);
      }
    }
    const { missing, invalid } = recordIssues(rec, fields);
    flags.set(rec._id, {
      missing,
      invalid,
      duplicates,
      incomplete: missing.length > 0 || invalid.length > 0,
    });
  }
  return flags;
}

export default function EmployeeDirectory({
  records,
  isConnected,
  syncing,
  onAdd,
  onEdit,
  onDelete,
  onPrint,
  onDownload,
  downloadingId,
  onImportClick,
  onDownloadTemplate,
  onOpenSheetSetup,
}) {
  const [query, setQuery] = useState('');
  const [flagFilter, setFlagFilter] = useState(null); // null | 'incomplete' | 'duplicate'

  const checkedFields = useMemo(() => storedFields(), []);
  const flags = useMemo(() => buildRecordFlags(records, checkedFields), [records, checkedFields]);
  const isIncomplete = (r) => flags.get(r._id)?.incomplete;
  const isDuplicate = (r) => flags.get(r._id)?.duplicates.length > 0;
  const incompleteCount = records.filter(isIncomplete).length;
  const duplicateCount = records.filter(isDuplicate).length;
  // A filter whose records have all been fixed switches itself off
  const activeFilter =
    (flagFilter === 'incomplete' && incompleteCount) || (flagFilter === 'duplicate' && duplicateCount)
      ? flagFilter
      : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...records]
      .filter((r) => {
        if (activeFilter === 'incomplete' && !flags.get(r._id)?.incomplete) return false;
        if (activeFilter === 'duplicate' && !flags.get(r._id)?.duplicates.length) return false;
        if (!q) return true;
        return [
          r.name,
          r.email,
          r.ph1,
          r.ph2,
          r.pan,
          r.aadhaar,
          r.hrId,
          r.hrDept,
          r.hrTitle,
          r.c1Des,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [records, query, activeFilter, flags]);

  const stats = useMemo(() => {
    const total = records.length;
    const consented = records.filter((r) => r.consent === 'Yes').length;
    const withDept = records.filter((r) => r.hrDept || r.c1Co).length;
    return { total, consented, withDept };
  }, [records]);

  return (
    <div className="directory-container">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon stat-icon-blue">
            <Users size={18} />
          </div>
          <div>
            <div className="stat-label">Total Employees</div>
            <div className="stat-value">{stats.total}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-icon-green">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="stat-label">Declaration Agreed</div>
            <div className="stat-value">
              {stats.consented}
              <span className="stat-sub"> / {stats.total}</span>
            </div>
          </div>
        </div>

        <div className="stat-card hide-sm">
          <div className="stat-icon stat-icon-slate">
            <FileSpreadsheet size={18} />
          </div>
          <div>
            <div className="stat-label">Sheet Column Schema</div>
            <div className="stat-value-sm">
              68 Columns (58 Excel + Bank &amp; HR)
            </div>
          </div>
        </div>
      </div>

      <div className="card directory-card">
        <div className="directory-toolbar">
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, PAN, ID..."
              aria-label="Search employees"
            />
            {query && (
              <button
                type="button"
                className="clear-search"
                onClick={() => setQuery('')}
                title="Clear search"
              >
                ×
              </button>
            )}
          </div>
          {(incompleteCount > 0 || duplicateCount > 0) && (
            <div className="flag-filters" role="group" aria-label="Show only">
              {incompleteCount > 0 && (
                <button
                  type="button"
                  className={`flag-chip ${activeFilter === 'incomplete' ? 'active' : ''}`}
                  aria-pressed={activeFilter === 'incomplete'}
                  onClick={() => setFlagFilter((f) => (f === 'incomplete' ? null : 'incomplete'))}
                  title="Show only records with missing or invalid mandatory details"
                >
                  <AlertTriangle size={13} />
                  Incomplete ({incompleteCount})
                </button>
              )}
              {duplicateCount > 0 && (
                <button
                  type="button"
                  className={`flag-chip ${activeFilter === 'duplicate' ? 'active' : ''}`}
                  aria-pressed={activeFilter === 'duplicate'}
                  onClick={() => setFlagFilter((f) => (f === 'duplicate' ? null : 'duplicate'))}
                  title="Show only records that share a PAN, Aadhaar or email with another record"
                >
                  <Users size={13} />
                  Possible duplicates ({duplicateCount})
                </button>
              )}
            </div>
          )}
          <div className="toolbar-meta">
            Showing {filtered.length} of {records.length} record{records.length === 1 ? '' : 's'}
          </div>
        </div>

        {records.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Building2 size={32} />
            </div>
            <h3>No employee records yet</h3>
            <p>
              Add an employee using the form, import your existing Excel/CSV file, or connect your
              Google Sheet to load existing rows.
            </p>
            <div className="empty-actions">
              <button type="button" className="btn btn-primary" onClick={onAdd}>
                <UserPlus size={16} />
                Add First Employee
              </button>
              <button type="button" className="btn btn-secondary" onClick={onImportClick}>
                <Download size={16} />
                Import Excel / CSV
              </button>
              <button type="button" className="btn btn-secondary" onClick={onDownloadTemplate}>
                <FileDown size={16} />
                Download Template
              </button>
              {!isConnected && (
                <button type="button" className="btn btn-secondary" onClick={onOpenSheetSetup}>
                  <FileSpreadsheet size={16} />
                  Connect Google Sheet
                </button>
              )}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state compact">
            <p>
              {query ? <>No employees match &ldquo;{query}&rdquo;.</> : 'No employees match this filter.'}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="emp-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Contact</th>
                  <th>Identity / Statutory</th>
                  <th>Designation / Dept</th>
                  <th>Consent</th>
                  <th className="th-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((rec) => {
                  const primaryRole = rec.hrTitle || rec.c1Des || rec.hrDept || rec.c1Co || '—';
                  const secondaryRole = [
                    rec.hrTitle || rec.c1Des ? (rec.hrDept || rec.c1Co) : '',
                    rec.hrStatus,
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  const idLines = [
                    rec.pan ? `PAN: ${rec.pan}` : '',
                    rec.aadhaar ? `Aadhaar: ${rec.aadhaar}` : '',
                  ].filter(Boolean);
                  const flag = flags.get(rec._id);
                  const issueText = [
                    flag?.missing.length ? `Missing: ${flag.missing.join(', ')}` : '',
                    flag?.invalid.length ? `Invalid: ${flag.invalid.join(', ')}` : '',
                  ]
                    .filter(Boolean)
                    .join('\n');

                  return (
                    <tr
                      key={rec._id}
                      className="emp-row-clickable"
                      onClick={(e) => {
                        if (e.target.closest('button, a')) return;
                        onEdit(rec);
                      }}
                    >
                      <td className="td-employee">
                        <div className="emp-name-cell">
                          <div className="avatar">
                            {(rec.name || '?').trim().charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="emp-name">{rec.name || '(Unnamed)'}</div>
                            <div className="emp-sub">
                              {rec.hrId ? `ID: ${rec.hrId}` : rec.dob ? `DOB: ${rec.dob}` : 'Record'}
                            </div>
                            {(flag?.incomplete || flag?.duplicates.length > 0) && (
                              <div className="emp-flags">
                                {flag.incomplete && (
                                  <span className="pill pill-amber" title={issueText}>
                                    <AlertTriangle size={12} />
                                    <span className="flag-text">Incomplete</span>
                                  </span>
                                )}
                                {flag.duplicates.length > 0 && (
                                  <span className="pill pill-amber" title={flag.duplicates.join('\n')}>
                                    <Users size={12} />
                                    <span className="flag-text">Possible duplicate</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td data-label="Contact">
                        <div className="cell-value">
                          <div className="cell-main">
                            {rec.email ? (
                              <a className="contact-link" href={`mailto:${rec.email}`} title={rec.email}>
                                {rec.email}
                              </a>
                            ) : (
                              '—'
                            )}
                          </div>
                          <div className="cell-sub">
                            {rec.ph1 || rec.ph2 ? (
                              <a className="contact-link" href={`tel:${rec.ph1 || rec.ph2}`}>
                                {rec.ph1 || rec.ph2}
                              </a>
                            ) : (
                              'No phone'
                            )}
                          </div>
                        </div>
                      </td>
                      <td data-label="IDs">
                        <div className="cell-value">
                          {idLines.length > 0 ? (
                            idLines.map((line) => (
                              <div key={line} className="cell-main cell-nowrap">
                                {line}
                              </div>
                            ))
                          ) : (
                            <div className="cell-main">—</div>
                          )}
                          <div className="cell-sub">
                            {rec.pf ? `PF/UAN: ${rec.pf}` : rec.esic ? `ESIC: ${rec.esic}` : ''}
                          </div>
                        </div>
                      </td>
                      <td data-label="Role">
                        <div className="cell-value">
                          <div className="cell-main">{primaryRole}</div>
                          {secondaryRole && <div className="cell-sub">{secondaryRole}</div>}
                        </div>
                      </td>
                      <td data-label="Consent">
                        <div className="cell-value">
                          {rec.consent === 'Yes' ? (
                            <span className="pill pill-green">
                              <CheckCircle2 size={13} />
                              Agreed
                            </span>
                          ) : rec.consent === 'No' ? (
                            <span className="pill pill-red">
                              <AlertCircle size={13} />
                              Declined
                            </span>
                          ) : (
                            <span className="pill pill-neutral">Pending</span>
                          )}
                        </div>
                      </td>
                      <td className="td-actions">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => onPrint(rec)}
                            title="Print employee form"
                            aria-label="Print employee form"
                          >
                            <Printer size={15} />
                            <span className="action-btn-label">Print</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            disabled={Boolean(downloadingId)}
                            onClick={() => onDownload(rec)}
                            title="Download as PDF"
                            aria-label="Download as PDF"
                          >
                            {downloadingId === rec._id ? (
                              <Loader2 size={15} className="spin" />
                            ) : (
                              <FileDown size={15} />
                            )}
                            <span className="action-btn-label">PDF</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => onEdit(rec)}
                            title="Edit employee"
                            aria-label="Edit employee"
                          >
                            <Pencil size={15} />
                            <span className="action-btn-label">Edit</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            disabled={syncing}
                            onClick={() => onDelete(rec)}
                            title="Delete employee"
                            aria-label="Delete employee"
                          >
                            <Trash2 size={15} />
                            <span className="action-btn-label">Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
