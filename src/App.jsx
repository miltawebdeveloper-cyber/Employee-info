import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  UserPlus,
  FileSpreadsheet,
  Upload,
  Download,
  RefreshCw,
  CheckCircle2,
  HardDrive,
  ChevronDown,
  X,
  ShieldCheck,
  Lock,
  ClipboardList,
  Link2,
  Check,
} from 'lucide-react';
import EmployeeDirectory from './components/EmployeeDirectory';
import EmployeeForm from './components/EmployeeForm';
import EmployeeSuccess from './components/EmployeeSuccess';
import GoogleSheetsModal from './components/GoogleSheetsModal';
import HrAuthModal from './components/HrAuthModal';
import PrintView from './components/PrintView';
import { exportToCsv, exportToExcel, parseSpreadsheetFile } from './services/excelService';
import {
  createSheetEmployee,
  deleteSheetEmployee,
  fetchSheetEmployees,
  getSavedIncludeExtended,
  getSavedScriptUrl,
  importBatchToSheet,
  initSheetHeaders,
  loadLocalRecords,
  saveIncludeExtended,
  saveLocalRecords,
  saveScriptUrl,
  updateSheetEmployee,
} from './services/googleSheets';

export default function App() {
  const isStrictEmployeeLink =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'form';

  const [portalMode, setPortalMode] = useState('employee'); // 'employee' | 'hr'
  const [hrUnlocked, setHrUnlocked] = useState(false);
  const [hrAuthOpen, setHrAuthOpen] = useState(false);

  // Employee self-service state
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [submittedToSheet, setSubmittedToSheet] = useState(false);
  const [employeeFormKey, setEmployeeFormKey] = useState(0);

  // HR portal state (only populated/displayed in HR mode)
  const [records, setRecords] = useState(() => loadLocalRecords());
  const [hrView, setHrView] = useState('list'); // 'list' | 'form'
  const [editingRecord, setEditingRecord] = useState(null);

  const [scriptUrl, setScriptUrl] = useState(() => getSavedScriptUrl());
  const [includeExtended, setIncludeExtended] = useState(() => getSavedIncludeExtended());
  const [printRecord, setPrintRecord] = useState(null);
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copiedEmpLink, setCopiedEmpLink] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef(null);
  const exportMenuRef = useRef(null);

  const showToast = useCallback((text, type = 'success') => {
    setToast({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const syncFromSheet = useCallback(
    async (url = scriptUrl, ext = includeExtended, silent = false) => {
      if (!url) return null;
      setSyncing(true);
      try {
        const res = await fetchSheetEmployees(url, ext);
        setRecords(res.records);
        saveLocalRecords(res.records);
        if (!silent) {
          showToast(`Synced ${res.records.length} record(s) from Google Sheets.`);
        }
        return res;
      } catch (err) {
        if (!silent) {
          showToast(err.message || 'Failed to sync with Google Sheets.', 'error');
        }
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [scriptUrl, includeExtended, showToast]
  );

  const handleOpenHrPortal = () => {
    if (hrUnlocked) {
      setPortalMode('hr');
      if (scriptUrl) {
        syncFromSheet(scriptUrl, includeExtended, true).catch(() => {});
      }
    } else {
      setHrAuthOpen(true);
    }
  };

  const handleHrUnlocked = () => {
    setHrAuthOpen(false);
    setHrUnlocked(true);
    setPortalMode('hr');
    setHrView('list');
    if (scriptUrl) {
      syncFromSheet(scriptUrl, includeExtended, true).catch(() => {
        showToast('Could not reach Google Sheets; showing cached records.', 'error');
      });
    }
  };

  const handleLockHrPortal = () => {
    setHrUnlocked(false);
    setPortalMode('employee');
    setHrView('list');
    setEditingRecord(null);
  };

  const handleCopyEmployeeLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?view=form`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedEmpLink(true);
      showToast('Employee form link copied to clipboard.');
      setTimeout(() => setCopiedEmpLink(false), 2000);
    } catch {
      showToast(`Employee link: ${url}`);
    }
  };

  const handleSaveConfig = (newUrl, newExtended) => {
    setScriptUrl(newUrl);
    setIncludeExtended(newExtended);
    saveScriptUrl(newUrl);
    saveIncludeExtended(newExtended);
  };

  const handleTestAndSync = async (url, ext) => {
    return syncFromSheet(url, ext, true);
  };

  const handleInitHeaders = async (url, ext) => {
    return initSheetHeaders(url, ext);
  };

  const handlePushLocalToSheet = async (url, ext) => {
    const localOnly = records.filter((r) => !r._sheetRow);
    const toPush = localOnly.length ? localOnly : records;
    const res = await importBatchToSheet(url, toPush, ext);
    await syncFromSheet(url, ext, true);
    return res;
  };

  const handlePrint = (record) => {
    setPrintRecord(record);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  // Employee self-service submission (never reads/exposes other employee rows)
  const handleEmployeeSubmit = async (cleanedData, andPrint) => {
    setSaving(true);
    try {
      const newRecord = {
        ...cleanedData,
        _id: `emp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      };

      let savedOnline = false;
      if (scriptUrl) {
        const res = await createSheetEmployee(scriptUrl, newRecord, includeExtended);
        newRecord._sheetRow = res.sheetRow;
        newRecord._id = `gs_row_${res.sheetRow}`;
        savedOnline = true;
      } else {
        setRecords((prev) => {
          const next = [...prev, newRecord];
          saveLocalRecords(next);
          return next;
        });
      }

      setSubmittedRecord(newRecord);
      setSubmittedToSheet(savedOnline);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(
        savedOnline
          ? 'Your details have been submitted to Google Sheets.'
          : 'Your details have been saved locally.'
      );

      if (andPrint) {
        handlePrint(newRecord);
      }
    } catch (err) {
      showToast(err.message || 'Submission failed. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // HR create / update
  const handleHrSaveRecord = async (cleanedData, andPrint) => {
    setSaving(true);
    try {
      const isEditing = Boolean(editingRecord);
      let savedRecord = {
        ...cleanedData,
        _id: isEditing
          ? editingRecord._id
          : `emp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        _sheetRow: isEditing ? editingRecord._sheetRow : undefined,
      };

      if (scriptUrl) {
        if (isEditing && savedRecord._sheetRow) {
          await updateSheetEmployee(scriptUrl, savedRecord, includeExtended);
        } else {
          const res = await createSheetEmployee(scriptUrl, savedRecord, includeExtended);
          savedRecord._sheetRow = res.sheetRow;
          savedRecord._id = `gs_row_${res.sheetRow}`;
        }
        await syncFromSheet(scriptUrl, includeExtended, true);
        showToast(
          isEditing
            ? 'Employee updated in Google Sheet.'
            : 'Employee saved to Google Sheet.'
        );
      } else {
        setRecords((prev) => {
          const idx = prev.findIndex((r) => r._id === savedRecord._id);
          const next =
            idx > -1
              ? prev.map((r, i) => (i === idx ? savedRecord : r))
              : [...prev, savedRecord];
          saveLocalRecords(next);
          return next;
        });
        showToast(isEditing ? 'Employee updated locally.' : 'Employee saved locally.');
      }

      setHrView('list');
      setEditingRecord(null);

      if (andPrint) {
        handlePrint(savedRecord);
      }
    } catch (err) {
      showToast(err.message || 'Could not save employee record.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (record) => {
    const label = record.name || 'this employee';
    if (!window.confirm(`Delete ${label}? This action cannot be undone.`)) return;

    setSyncing(true);
    try {
      if (scriptUrl && record._sheetRow) {
        await deleteSheetEmployee(scriptUrl, record._sheetRow);
        await syncFromSheet(scriptUrl, includeExtended, true);
        showToast(`${label} deleted from Google Sheet.`);
      } else {
        setRecords((prev) => {
          const next = prev.filter((r) => r._id !== record._id);
          saveLocalRecords(next);
          return next;
        });
        showToast(`${label} deleted.`);
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete employee.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSyncing(true);
    try {
      const imported = await parseSpreadsheetFile(file);
      if (!imported.length) {
        showToast('No employee rows with a Name were found in that file.', 'error');
        return;
      }

      if (scriptUrl) {
        await importBatchToSheet(scriptUrl, imported, includeExtended);
        await syncFromSheet(scriptUrl, includeExtended, true);
        showToast(`Imported ${imported.length} employee(s) into Google Sheets.`);
      } else {
        setRecords((prev) => {
          const next = [...prev, ...imported];
          saveLocalRecords(next);
          return next;
        });
        showToast(`Imported ${imported.length} employee(s) locally.`);
      }
    } catch (err) {
      showToast(err.message || 'Could not read that spreadsheet file.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const localUnsyncedCount = scriptUrl ? records.filter((r) => !r._sheetRow).length : records.length;

  return (
    <>
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <div
              className="brand"
              onClick={() => {
                if (portalMode === 'hr') setHrView('list');
              }}
              role="button"
              tabIndex={0}
            >
              <div className="brand-mark">EI</div>
              <div>
                <h1>
                  Employee Information
                  {portalMode === 'hr' && <span className="hr-mode-tag">HR Portal</span>}
                </h1>
                {portalMode === 'hr' ? (
                  <button
                    type="button"
                    className={`connection-pill ${scriptUrl ? 'connected' : 'local'}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSheetModalOpen(true);
                    }}
                  >
                    {scriptUrl ? <CheckCircle2 size={13} /> : <HardDrive size={13} />}
                    <span>
                      {scriptUrl
                        ? 'Google Sheets Connected'
                        : 'Local Browser Storage (Configure Sheets)'}
                    </span>
                  </button>
                ) : (
                  <div className="employee-sub-status">
                    {scriptUrl ? (
                      <span className="status-dot-text">
                        <CheckCircle2 size={12} /> Connected to Company Sheet
                      </span>
                    ) : (
                      <span>Employee Onboarding Submission</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {portalMode === 'employee' ? (
              <div className="topbar-actions">
                {!isStrictEmployeeLink && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleOpenHrPortal}
                  >
                    <ShieldCheck size={15} />
                    <span>HR Portal</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="topbar-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setPortalMode('employee');
                    setSubmittedRecord(null);
                  }}
                  title="Switch to Employee Self-Service Form"
                >
                  <ClipboardList size={15} />
                  <span className="hide-sm">Employee Form</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleCopyEmployeeLink}
                  title="Copy shareable Employee-only form URL"
                >
                  {copiedEmpLink ? <Check size={15} /> : <Link2 size={15} />}
                  <span className="hide-sm">{copiedEmpLink ? 'Copied' : 'Share Form'}</span>
                </button>

                {scriptUrl && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={syncing}
                    onClick={() => syncFromSheet(scriptUrl, includeExtended, false)}
                    title="Refresh from Google Sheet"
                  >
                    <RefreshCw size={15} className={syncing ? 'spin' : ''} />
                    <span className="hide-sm">Sync</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSheetModalOpen(true)}
                >
                  <FileSpreadsheet size={15} />
                  <span className="hide-sm">Google Sheet</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={syncing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={15} />
                  <span className="hide-sm">Import</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden-input"
                  onChange={handleImportFile}
                />

                {records.length > 0 && (
                  <div className="dropdown" ref={exportMenuRef}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setExportMenuOpen((o) => !o)}
                    >
                      <Download size={15} />
                      <span className="hide-sm">Export</span>
                      <ChevronDown size={14} />
                    </button>
                    {exportMenuOpen && (
                      <div className="dropdown-menu">
                        <button
                          type="button"
                          onClick={() => {
                            exportToExcel(records, includeExtended);
                            setExportMenuOpen(false);
                          }}
                        >
                          Export Excel (.xlsx)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            exportToCsv(records, includeExtended);
                            setExportMenuOpen(false);
                          }}
                        >
                          Export CSV (.csv)
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {hrView === 'list' && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setEditingRecord(null);
                      setHrView('form');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <UserPlus size={16} />
                    <span>Add Employee</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleLockHrPortal}
                  title="Lock HR Portal"
                >
                  <Lock size={15} />
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="main-content">
          {portalMode === 'employee' ? (
            submittedRecord ? (
              <EmployeeSuccess
                record={submittedRecord}
                savedToSheet={submittedToSheet}
                onPrint={handlePrint}
                onNewSubmission={() => {
                  setSubmittedRecord(null);
                  setEmployeeFormKey((k) => k + 1);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : (
              <EmployeeForm
                key={employeeFormKey}
                mode="employee"
                includeExtended={includeExtended}
                saving={saving}
                onSave={handleEmployeeSubmit}
              />
            )
          ) : hrView === 'list' ? (
            <EmployeeDirectory
              records={records}
              isConnected={Boolean(scriptUrl)}
              includeExtended={includeExtended}
              syncing={syncing}
              onAdd={() => {
                setEditingRecord(null);
                setHrView('form');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onEdit={(rec) => {
                setEditingRecord(rec);
                setHrView('form');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onDelete={handleDeleteRecord}
              onPrint={handlePrint}
              onImportClick={() => fileInputRef.current?.click()}
              onOpenSheetSetup={() => setSheetModalOpen(true)}
            />
          ) : (
            <EmployeeForm
              mode="hr"
              initialRecord={editingRecord}
              includeExtended={includeExtended}
              saving={saving}
              onCancel={() => {
                setHrView('list');
                setEditingRecord(null);
              }}
              onSave={handleHrSaveRecord}
            />
          )}
        </main>
      </div>

      <HrAuthModal
        isOpen={hrAuthOpen}
        onClose={() => setHrAuthOpen(false)}
        onUnlock={handleHrUnlocked}
      />

      <GoogleSheetsModal
        isOpen={sheetModalOpen}
        scriptUrl={scriptUrl}
        includeExtended={includeExtended}
        localCount={localUnsyncedCount}
        onClose={() => setSheetModalOpen(false)}
        onSaveConfig={handleSaveConfig}
        onTestAndSync={handleTestAndSync}
        onInitHeaders={handleInitHeaders}
        onPushLocalToSheet={handlePushLocalToSheet}
      />

      <PrintView record={printRecord} />

      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
