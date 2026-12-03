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
import HrAuthModal, { getLocalHrPasscode } from './components/HrAuthModal';
import PrintView from './components/PrintView';
import { exportToCsv, exportToExcel, parseSpreadsheetFile } from './services/excelService';
import { downloadEmployeePdf } from './services/pdfService';
import { storedFields, validateFields } from './data/validation';
import {
  createSheetEmployee,
  deleteSheetEmployee,
  fetchSheetEmployees,
  getSavedScriptUrl,
  importBatchToSheet,
  initSheetHeaders,
  loadLocalRecords,
  saveLocalRecords,
  saveScriptUrl,
  updateSheetEmployee,
} from './services/googleSheets';

/**
 * Employee rows that came from Google Sheets (they have a _sheetRow) are never kept in
 * localStorage, so the sheet's personal data doesn't linger in the browser. Loading also
 * clears copies cached by earlier versions of the app.
 */
function loadBrowserOnlyRecords() {
  const all = loadLocalRecords();
  const browserOnly = all.filter((r) => !r._sheetRow);
  if (browserOnly.length !== all.length) saveLocalRecords(browserOnly);
  return browserOnly;
}

function persistBrowserOnlyRecords(list) {
  saveLocalRecords(list.filter((r) => !r._sheetRow));
}

/**
 * HR session for this browser tab, so a page refresh keeps HR where they were.
 * Held in sessionStorage: it belongs to this tab only and is gone when the tab closes.
 * It also ends when HR presses Lock, or after 8 hours without any activity.
 */
const HR_SESSION_KEY = 'employee_info_hr_session_v1';
const HR_SESSION_MS = 8 * 60 * 60 * 1000;

function loadHrSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(HR_SESSION_KEY) || 'null');
    if (session && session.expiresAt > Date.now()) return session;
  } catch {
    // unreadable: treat as no session
  }
  sessionStorage.removeItem(HR_SESSION_KEY);
  return null;
}

function saveHrSession(session) {
  sessionStorage.setItem(HR_SESSION_KEY, JSON.stringify({ ...session, expiresAt: Date.now() + HR_SESSION_MS }));
}

function clearHrSession() {
  sessionStorage.removeItem(HR_SESSION_KEY);
}

export default function App() {
  const isStrictEmployeeLink =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'form';

  // HR session saved before a page refresh (never restored on the employee-only link)
  const [savedSession] = useState(() => (isStrictEmployeeLink ? null : loadHrSession()));

  const [portalMode, setPortalMode] = useState(savedSession?.portalMode === 'hr' ? 'hr' : 'employee'); // 'employee' | 'hr'
  const [hrUnlocked, setHrUnlocked] = useState(Boolean(savedSession));
  const [hrAuthOpen, setHrAuthOpen] = useState(false);

  // Employee self-service state
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [submittedToSheet, setSubmittedToSheet] = useState(false);
  const [employeeFormKey, setEmployeeFormKey] = useState(0);

  // HR portal state (only populated/displayed in HR mode).
  // Rows from Google Sheets are kept in memory only; localStorage holds just the records
  // that exist solely in this browser (no sheet connected, or not yet pushed to it).
  const [records, setRecords] = useState(() => loadBrowserOnlyRecords());
  // HR passcode verified by the Apps Script, kept for this tab's HR session (see loadHrSession)
  const [hrPasscode, setHrPasscode] = useState(savedSession?.passcode || '');
  // An open "Add Employee" form comes back straight away; an edit form reopens once its record loads
  const [hrView, setHrView] = useState(
    savedSession?.view === 'form' && !savedSession.editingId ? 'form' : 'list'
  ); // 'list' | 'form'
  const [editingRecord, setEditingRecord] = useState(null);

  const [scriptUrl, setScriptUrl] = useState(() => getSavedScriptUrl());
  // The sheet always keeps all 68 columns (58 Excel columns + Bank & HR), so nothing typed is dropped
  const includeExtended = true;
  const [printRecord, setPrintRecord] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copiedEmpLink, setCopiedEmpLink] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef(null);
  const exportMenuRef = useRef(null);
  const topbarRef = useRef(null);

  // Share the top bar's height (it can wrap on narrow screens) so pinned content sits right below it
  useEffect(() => {
    const topbar = topbarRef.current;
    if (!topbar) return undefined;
    const update = () =>
      document.documentElement.style.setProperty('--topbar-height', `${topbar.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(topbar);
    return () => observer.disconnect();
  }, []);

  const showToast = useCallback((text, type = 'success') => {
    setToast({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    // Warnings carry more to read, so they stay up longer
    const timer = setTimeout(() => setToast(null), toast.type === 'warning' ? 9000 : 4000);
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

  // A rejected passcode (e.g. HR_PASSCODE was changed) is forgotten so HR re-enters it
  const sheetErrorMessage = useCallback((err, fallback) => {
    if (err?.code === 'UNAUTHORIZED') {
      setHrPasscode('');
      return 'The HR passcode was rejected (it may have been changed). Lock the HR Portal and unlock it again.';
    }
    return err?.message || fallback;
  }, []);

  const syncFromSheet = useCallback(
    async (url = scriptUrl, ext = includeExtended, silent = false, passcode = hrPasscode) => {
      if (!url) return null;
      setSyncing(true);
      try {
        const res = await fetchSheetEmployees(url, ext, passcode);
        setRecords(res.records);
        persistBrowserOnlyRecords(res.records);
        if (!silent) {
          showToast(`Synced ${res.records.length} record(s) from Google Sheets.`);
        }
        return res;
      } catch (err) {
        const message = sheetErrorMessage(err, 'Failed to sync with Google Sheets.');
        if (!silent) {
          showToast(message, 'error');
        }
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [scriptUrl, includeExtended, hrPasscode, showToast, sheetErrorMessage]
  );

  // After a refresh: reload the records and reopen the employee HR was editing.
  // If the passcode no longer works (changed in the Apps Script), HR must unlock again.
  const sessionRestored = useRef(false);
  useEffect(() => {
    if (!savedSession || sessionRestored.current) return;
    sessionRestored.current = true;

    const reopenEditing = (list) => {
      if (savedSession.view !== 'form' || !savedSession.editingId) return;
      const record = list.find((r) => r._id === savedSession.editingId);
      if (record) {
        setEditingRecord(record);
        setHrView('form');
      }
    };

    if (!scriptUrl) {
      reopenEditing(records);
      return;
    }
    syncFromSheet(scriptUrl, includeExtended, true, savedSession.passcode)
      .then((res) => reopenEditing(res.records))
      .catch((err) => {
        if (err.code === 'UNAUTHORIZED' || err.code === 'PASSCODE_NOT_SET') {
          clearHrSession();
          setHrUnlocked(false);
          setHrPasscode('');
          setPortalMode('employee');
          showToast('Your HR session has ended. Please unlock the HR Portal again.', 'error');
        } else {
          showToast(err.message || 'Could not reach Google Sheets.', 'error');
        }
      });
    // Runs once, on the first render after a refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the tab's HR session in step with where HR is (each change also extends the 8 hours)
  useEffect(() => {
    if (!hrUnlocked) return;
    saveHrSession({
      passcode: scriptUrl ? hrPasscode : '',
      portalMode,
      view: hrView,
      editingId: editingRecord?._id || null,
    });
  }, [hrUnlocked, hrPasscode, portalMode, hrView, editingRecord, scriptUrl]);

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

  // Throws with a message for the login box when the passcode is wrong
  const handleHrUnlock = async (passcode) => {
    if (scriptUrl) {
      // The Apps Script checks the passcode; loading the records is the check
      await syncFromSheet(scriptUrl, includeExtended, true, passcode);
      setHrPasscode(passcode);
    } else if (passcode !== getLocalHrPasscode()) {
      throw new Error('Incorrect HR passcode. Please try again.');
    }
    setHrAuthOpen(false);
    setHrUnlocked(true);
    setPortalMode('hr');
    setHrView('list');
  };

  const handleLockHrPortal = () => {
    clearHrSession();
    setHrUnlocked(false);
    setHrPasscode('');
    // Drop employee data loaded from the sheet; keep only this browser's own records
    setRecords(loadBrowserOnlyRecords());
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

  const handleSaveConfig = (newUrl) => {
    setScriptUrl(newUrl);
    saveScriptUrl(newUrl);
  };

  // Google Sheet settings actions. `passcode` is given when the settings window asked for it
  // (no verified passcode yet); once the Apps Script accepts it, it is kept for the session.
  const handleTestAndSync = async (url, passcode = hrPasscode) => {
    const res = await syncFromSheet(url, includeExtended, true, passcode);
    setHrPasscode(passcode);
    return res;
  };

  const handleInitHeaders = async (url, passcode = hrPasscode) => {
    try {
      const res = await initSheetHeaders(url, includeExtended, passcode);
      setHrPasscode(passcode);
      return res;
    } catch (err) {
      throw new Error(sheetErrorMessage(err, 'Could not set up the sheet headers.'));
    }
  };

  const handlePushLocalToSheet = async (url, passcode = hrPasscode) => {
    const localOnly = records.filter((r) => !r._sheetRow);
    const toPush = localOnly.length ? localOnly : records;
    try {
      const res = await importBatchToSheet(url, toPush, includeExtended, passcode);
      setHrPasscode(passcode);
      await syncFromSheet(url, includeExtended, true, passcode);
      return res;
    } catch (err) {
      throw new Error(sheetErrorMessage(err, 'Could not upload local records.'));
    }
  };

  const handlePrint = (record) => {
    setPrintRecord(record);
    setTimeout(async () => {
      // Make sure the logo has loaded before the print dialog takes its snapshot
      const images = document.querySelectorAll('#print-view img');
      await Promise.all([...images].map((img) => img.decode().catch(() => {})));

      // Browsers suggest the page title as the PDF file name
      const previousTitle = document.title;
      document.title = record?.name
        ? `Employee Information Form - ${record.name}`
        : 'Employee Information Form';
      window.addEventListener(
        'afterprint',
        () => {
          document.title = previousTitle;
        },
        { once: true }
      );
      window.print();
    }, 120);
  };

  const handleDownloadPdf = async (record) => {
    setDownloadingId(record._id);
    try {
      await downloadEmployeePdf(record);
    } catch (err) {
      showToast(err.message || 'Could not create the PDF.', 'error');
    } finally {
      setDownloadingId(null);
    }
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
          persistBrowserOnlyRecords(next);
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
          await updateSheetEmployee(scriptUrl, savedRecord, includeExtended, hrPasscode);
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
          persistBrowserOnlyRecords(next);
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
      showToast(sheetErrorMessage(err, 'Could not save employee record.'), 'error');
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
        await deleteSheetEmployee(scriptUrl, record._sheetRow, hrPasscode);
        await syncFromSheet(scriptUrl, includeExtended, true);
        showToast(`${label} deleted from Google Sheet.`);
      } else {
        setRecords((prev) => {
          const next = prev.filter((r) => r._id !== record._id);
          persistBrowserOnlyRecords(next);
          return next;
        });
        showToast(`${label} deleted.`);
      }
    } catch (err) {
      showToast(sheetErrorMessage(err, 'Failed to delete employee.'), 'error');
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

      // Imports aren't blocked by missing details, but HR is told how many need completing
      const checkedFields = storedFields();
      const incomplete = imported.filter(
        (r) => Object.keys(validateFields(r, checkedFields)).length > 0
      ).length;
      const incompleteNote = incomplete
        ? ` ${incomplete} ${incomplete === 1 ? 'has' : 'have'} missing or invalid details. Use the "Incomplete" filter to find and edit them.`
        : '';

      if (scriptUrl) {
        await importBatchToSheet(scriptUrl, imported, includeExtended, hrPasscode);
        await syncFromSheet(scriptUrl, includeExtended, true);
        showToast(`Imported ${imported.length} employee(s) into Google Sheets.${incompleteNote}`, incomplete ? 'warning' : 'success');
      } else {
        setRecords((prev) => {
          const next = [...prev, ...imported];
          persistBrowserOnlyRecords(next);
          return next;
        });
        showToast(`Imported ${imported.length} employee(s) locally.${incompleteNote}`, incomplete ? 'warning' : 'success');
      }
    } catch (err) {
      showToast(sheetErrorMessage(err, 'Could not read that spreadsheet file.'), 'error');
    } finally {
      setSyncing(false);
    }
  };

  const localUnsyncedCount = scriptUrl ? records.filter((r) => !r._sheetRow).length : records.length;

  return (
    <>
      <div className="app-shell">
        <header className="topbar" ref={topbarRef}>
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
                  title="Employee Form"
                  aria-label="Employee Form"
                >
                  <ClipboardList size={15} />
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleCopyEmployeeLink}
                  title={copiedEmpLink ? 'Link copied' : 'Share Form (copy employee form link)'}
                  aria-label={copiedEmpLink ? 'Link copied' : 'Share Form'}
                >
                  {copiedEmpLink ? <Check size={15} /> : <Link2 size={15} />}
                </button>

                {scriptUrl && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={syncing}
                    onClick={() => syncFromSheet(scriptUrl, includeExtended, false)}
                    title="Sync from Google Sheet"
                    aria-label="Sync from Google Sheet"
                  >
                    <RefreshCw size={15} className={syncing ? 'spin' : ''} />
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSheetModalOpen(true)}
                  title="Google Sheet settings"
                  aria-label="Google Sheet settings"
                >
                  <FileSpreadsheet size={15} />
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={syncing}
                  onClick={() => fileInputRef.current?.click()}
                  title="Import Excel / CSV"
                  aria-label="Import Excel / CSV"
                >
                  <Upload size={15} />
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
                      title="Export"
                      aria-label="Export"
                    >
                      <Download size={15} />
                      <ChevronDown size={14} />
                    </button>
                    {exportMenuOpen && (
                      <div className="dropdown-menu">
                        <button
                          type="button"
                          onClick={() => {
                            exportToExcel(records, includeExtended).catch((err) =>
                              showToast(err.message || 'Could not create the Excel file.', 'error')
                            );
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
                    title="Add Employee"
                    aria-label="Add Employee"
                  >
                    <UserPlus size={16} />
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleLockHrPortal}
                  title="Lock HR Portal"
                  aria-label="Lock HR Portal"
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
                saving={saving}
                onSave={handleEmployeeSubmit}
              />
            )
          ) : hrView === 'list' ? (
            <EmployeeDirectory
              records={records}
              isConnected={Boolean(scriptUrl)}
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
              onDownload={handleDownloadPdf}
              downloadingId={downloadingId}
              onImportClick={() => fileInputRef.current?.click()}
              onOpenSheetSetup={() => setSheetModalOpen(true)}
            />
          ) : (
            <EmployeeForm
              mode="hr"
              initialRecord={editingRecord}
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
        sheetConnected={Boolean(scriptUrl)}
        onUnlock={handleHrUnlock}
      />

      <GoogleSheetsModal
        isOpen={sheetModalOpen}
        scriptUrl={scriptUrl}
        localCount={localUnsyncedCount}
        hasHrPasscode={Boolean(hrPasscode)}
        onClose={() => setSheetModalOpen(false)}
        onSaveConfig={handleSaveConfig}
        onTestAndSync={handleTestAndSync}
        onInitHeaders={handleInitHeaders}
        onPushLocalToSheet={handlePushLocalToSheet}
      />

      <PrintView record={printRecord} />

      {toast && (
        <div className={`toast toast-${toast.type}`} role={toast.type === 'success' ? 'status' : 'alert'}>
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
