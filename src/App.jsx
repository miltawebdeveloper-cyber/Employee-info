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
  LogOut,
  ClipboardList,
  Link2,
  Check,
  Menu,
  FileDown,
} from 'lucide-react';
import EmployeeDirectory from './components/EmployeeDirectory';
import EmployeeForm from './components/EmployeeForm';
import EmployeeSuccess from './components/EmployeeSuccess';
import GoogleSheetsModal from './components/GoogleSheetsModal';
import HrLogin from './components/HrLogin';
import ChangePasswordModal from './components/ChangePasswordModal';
import PrintView from './components/PrintView';
import {
  downloadImportTemplate,
  exportToCsv,
  exportToExcel,
  parseSpreadsheetFile,
} from './services/excelService';
import { downloadEmployeePdf } from './services/pdfService';
import { storedFields, validateFields } from './data/validation';
import { hasLocalPassword, setLocalPassword, verifyLocalPassword } from './services/hrPassword';
import { clearDraft } from './services/formDraft';
import {
  changeSheetPassword,
  createSheetEmployee,
  deleteSheetEmployee,
  fetchSheetEmployees,
  getSavedScriptUrl,
  importBatchToSheet,
  initSheetHeaders,
  isSessionError,
  loadLocalRecords,
  saveLocalRecords,
  saveScriptUrl,
  signInToSheet,
  signOutOfSheet,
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
 * HR sign-in for this browser tab, so a page refresh keeps HR where they were.
 * Held in sessionStorage: it belongs to this tab only and is gone when the tab closes.
 * With a Google Sheet it holds the Apps Script's session token, never the password.
 * It ends when HR signs out, or after 6 hours without any activity (as in the Apps Script).
 */
const HR_SESSION_KEY = 'employee_info_hr_session_v2';
const HR_SESSION_MS = 6 * 60 * 60 * 1000;

function loadHrSession() {
  sessionStorage.removeItem('employee_info_hr_session_v1'); // held the plain passcode in earlier versions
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

  // The HR Portal is the main page; the employee form is the ?view=form link (or HR's
  // "Employee Form" button). Until HR signs in, the HR Portal shows its sign-in page.
  const [portalMode, setPortalMode] = useState(
    isStrictEmployeeLink || savedSession?.portalMode === 'employee' ? 'employee' : 'hr'
  ); // 'employee' | 'hr'
  const [hrUnlocked, setHrUnlocked] = useState(Boolean(savedSession));

  // Employee self-service state
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [submittedToSheet, setSubmittedToSheet] = useState(false);
  const [employeeFormKey, setEmployeeFormKey] = useState(0);

  // HR portal state (only populated/displayed in HR mode).
  // Rows from Google Sheets are kept in memory only; localStorage holds just the records
  // that exist solely in this browser (no sheet connected, or not yet pushed to it).
  const [records, setRecords] = useState(() => loadBrowserOnlyRecords());
  // Session token from the Apps Script while HR is signed in to the Google Sheet (see loadHrSession)
  const [hrToken, setHrToken] = useState(savedSession?.token || '');
  // Without a Google Sheet, whether this browser has an HR password yet (if not, HR creates one)
  const [localPasswordSet, setLocalPasswordSet] = useState(() => hasLocalPassword());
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
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  // Phones: the HR actions sit in one "More" menu so the top bar stays a single row
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [copiedEmpLink, setCopiedEmpLink] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef(null);
  const exportMenuRef = useRef(null);
  const importMenuRef = useRef(null);
  const moreMenuRef = useRef(null);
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
      if (importMenuRef.current && !importMenuRef.current.contains(e.target)) {
        setImportMenuOpen(false);
      }
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target) &&
        !e.target.closest?.('.hr-drawer-toggle')
      ) {
        setMoreMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setImportMenuOpen(false);
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!moreMenuOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [moreMenuOpen]);

  // Signing out means HR is done on this device: an unsaved Add Employee draft goes too. Done once
  // the sign-out has closed the form (a closing form saves its last changes to the draft first).
  const dropHrDraftRef = useRef(false);
  useEffect(() => {
    if (!hrUnlocked && dropHrDraftRef.current) {
      dropHrDraftRef.current = false;
      clearDraft('hr-new');
    }
  }, [hrUnlocked]);

  // Back to the sign-in page, dropping employee data loaded from the sheet (this browser's own records stay)
  const endHrSession = useCallback(() => {
    clearHrSession();
    setHrUnlocked(false);
    setHrToken('');
    setRecords(loadBrowserOnlyRecords());
    setPortalMode('hr');
    setHrView('list');
    setEditingRecord(null);
    setSheetModalOpen(false);
    setChangePasswordOpen(false);
  }, []);

  // When the Apps Script no longer accepts HR's sign-in (it expired, HR signed out elsewhere, or the
  // password was changed or reset), HR is signed out here too and told why
  const sheetErrorMessage = useCallback(
    (err, fallback) => {
      if (isSessionError(err)) {
        endHrSession();
        return err.message || 'Your HR sign-in has expired. Please sign in again.';
      }
      return err?.message || fallback;
    },
    [endHrSession]
  );

  const syncFromSheet = useCallback(
    async (url = scriptUrl, ext = includeExtended, silent = false, token = hrToken) => {
      if (!url) return null;
      setSyncing(true);
      try {
        const res = await fetchSheetEmployees(url, ext, token);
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
    [scriptUrl, includeExtended, hrToken, showToast, sheetErrorMessage]
  );

  // After a refresh: reload the records and reopen the employee HR was editing.
  // If the Apps Script no longer accepts the sign-in, HR is back on the sign-in page.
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
    syncFromSheet(scriptUrl, includeExtended, true, savedSession.token || '')
      .then((res) => reopenEditing(res.records))
      .catch((err) => showToast(err.message || 'Could not reach Google Sheets.', 'error'));
    // Runs once, on the first render after a refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the tab's HR session in step with where HR is (each change also extends the 6 hours)
  useEffect(() => {
    if (!hrUnlocked) return;
    saveHrSession({
      token: scriptUrl ? hrToken : '',
      portalMode,
      view: hrView,
      editingId: editingRecord?._id || null,
    });
  }, [hrUnlocked, hrToken, portalMode, hrView, editingRecord, scriptUrl]);

  // Shows the HR Portal: its sign-in page until HR signs in, then the employee records
  const handleOpenHrPortal = () => {
    setPortalMode('hr');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (hrUnlocked && scriptUrl) {
      syncFromSheet(scriptUrl, includeExtended, true).catch(() => {});
    }
  };

  const handleOpenEmployeeForm = () => {
    setPortalMode('employee');
    setSubmittedRecord(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const enterHrPortal = () => {
    setHrUnlocked(true);
    setPortalMode('hr');
    setHrView('list');
  };

  // Signs in to the Apps Script: one request returns the session token and the employee list
  const signInAndLoad = async (url, password) => {
    const res = await signInToSheet(url, password, includeExtended);
    setRecords(res.records);
    persistBrowserOnlyRecords(res.records);
    setHrToken(res.token);
    return res;
  };

  // Throws with a message for the sign-in page when the password is wrong
  const handleSignIn = async (password) => {
    if (scriptUrl) {
      await signInAndLoad(scriptUrl, password);
    } else if (!(await verifyLocalPassword(password))) {
      throw new Error('Incorrect HR password. Please try again.');
    }
    enterHrPortal();
  };

  // No Google Sheet and no HR password in this browser yet: HR creates one
  const handleCreateLocalPassword = async (password) => {
    await setLocalPassword(password);
    setLocalPasswordSet(true);
    enterHrPortal();
  };

  const handleSignOut = () => {
    if (scriptUrl && hrToken) {
      // Ends the session in the Apps Script too; HR is signed out here even if this fails
      signOutOfSheet(scriptUrl, hrToken).catch(() => {});
    }
    endHrSession();
    dropHrDraftRef.current = true;
    showToast('You have signed out.');
  };

  const handleChangePassword = async (currentPassword, newPassword) => {
    if (scriptUrl) {
      try {
        setHrToken(await changeSheetPassword(scriptUrl, hrToken, currentPassword, newPassword));
      } catch (err) {
        throw new Error(sheetErrorMessage(err, 'Could not change the password.'));
      }
      showToast('HR password changed. HR has been signed out on every other device.');
    } else {
      if (!(await verifyLocalPassword(currentPassword))) {
        throw new Error('The current password is not correct.');
      }
      await setLocalPassword(newPassword);
      showToast('HR password changed.');
    }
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

  const handleExportExcel = () => {
    exportToExcel(records, includeExtended).catch((err) =>
      showToast(err.message || 'Could not create the Excel file.', 'error')
    );
  };

  const handleExportCsv = () => exportToCsv(records, includeExtended);

  // Runs a "More" menu action and closes the menu
  const fromMoreMenu = (action) => () => {
    setMoreMenuOpen(false);
    action();
  };

  const handleSaveConfig = (newUrl) => {
    setScriptUrl(newUrl);
    saveScriptUrl(newUrl);
  };

  // Google Sheet settings actions. `password` is given when the settings window asked for it
  // (HR isn't signed in to that Apps Script yet): HR signs in to it first.
  const sheetTokenFor = async (url, password) =>
    password ? (await signInAndLoad(url, password)).token : hrToken;

  // Signing in already loads the records, so it doubles as the sync
  const handleTestAndSync = async (url, password) =>
    password ? signInAndLoad(url, password) : syncFromSheet(url, includeExtended, true);

  const handleInitHeaders = async (url, password) => {
    const token = await sheetTokenFor(url, password);
    try {
      return await initSheetHeaders(url, includeExtended, token);
    } catch (err) {
      throw new Error(sheetErrorMessage(err, 'Could not set up the sheet headers.'));
    }
  };

  const handlePushLocalToSheet = async (url, password) => {
    const localOnly = records.filter((r) => !r._sheetRow);
    const toPush = localOnly.length ? localOnly : records;
    const token = await sheetTokenFor(url, password);
    try {
      const res = await importBatchToSheet(url, toPush, includeExtended, token);
      await syncFromSheet(url, includeExtended, true, token);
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

  // Employee self-service submission (never reads/exposes other employee rows).
  // Returns whether it was saved, so the form knows its draft can go.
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
      return true;
    } catch (err) {
      showToast(err.message || 'Submission failed. Please try again.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // HR create / update. Returns whether it was saved (see handleEmployeeSubmit).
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
          await updateSheetEmployee(scriptUrl, savedRecord, includeExtended, hrToken);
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
      return true;
    } catch (err) {
      showToast(sheetErrorMessage(err, 'Could not save employee record.'), 'error');
      return false;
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
        await deleteSheetEmployee(scriptUrl, record._sheetRow, hrToken);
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
        await importBatchToSheet(scriptUrl, imported, includeExtended, hrToken);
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
  // HR tools and records appear only once HR has signed in
  const hrActive = portalMode === 'hr' && hrUnlocked;

  return (
    <>
      <div className="app-shell">
        <header className="topbar" ref={topbarRef}>
          <div className="topbar-inner">
            <div
              className="brand"
              onClick={() => {
                if (hrActive) setHrView('list');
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
                {hrActive ? (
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
                ) : portalMode === 'hr' ? (
                  <div className="employee-sub-status">
                    <span>Sign in to manage employee records</span>
                  </div>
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
                    <span>{hrUnlocked ? 'HR Portal' : 'HR Sign in'}</span>
                  </button>
                )}
              </div>
            ) : !hrUnlocked ? (
              <div className="topbar-actions">
                <button type="button" className="btn btn-secondary" onClick={handleOpenEmployeeForm}>
                  <ClipboardList size={15} />
                  <span>Employee Form</span>
                </button>
              </div>
            ) : (
              <div className="topbar-actions">
                <button
                  type="button"
                  className="btn btn-secondary topbar-secondary"
                  onClick={handleOpenEmployeeForm}
                  title="Open Employee Form"
                  aria-label="Employee Form"
                >
                  <ClipboardList size={15} />
                  <span className="btn-label-lg">Form</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary topbar-secondary"
                  onClick={handleCopyEmployeeLink}
                  title={copiedEmpLink ? 'Link copied' : 'Copy shareable employee form link'}
                  aria-label={copiedEmpLink ? 'Link copied' : 'Share Form'}
                >
                  {copiedEmpLink ? <Check size={15} /> : <Link2 size={15} />}
                  <span className="btn-label-lg">{copiedEmpLink ? 'Copied' : 'Share'}</span>
                </button>

                {scriptUrl && (
                  <button
                    type="button"
                    className="btn btn-secondary topbar-secondary"
                    disabled={syncing}
                    onClick={() => syncFromSheet(scriptUrl, includeExtended, false)}
                    title="Sync from Google Sheet"
                    aria-label="Sync from Google Sheet"
                  >
                    <RefreshCw size={15} className={syncing ? 'spin' : ''} />
                    <span className="btn-label-lg">Sync</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary topbar-secondary"
                  onClick={() => setSheetModalOpen(true)}
                  title="Google Sheet settings"
                  aria-label="Google Sheet settings"
                >
                  <FileSpreadsheet size={15} />
                  <span className="btn-label-lg">Sheet</span>
                </button>

                <div className="dropdown topbar-secondary" ref={importMenuRef}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={syncing}
                    onClick={() => setImportMenuOpen((o) => !o)}
                    title="Import Excel / CSV, or download the blank template"
                    aria-label="Import"
                  >
                    <Download size={15} />
                    <span className="btn-label-lg">Import</span>
                    <ChevronDown size={14} />
                  </button>
                  {importMenuOpen && (
                    <div className="dropdown-menu">
                      <button
                        type="button"
                        onClick={() => {
                          setImportMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                      >
                        Upload Excel / CSV file
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImportMenuOpen(false);
                          downloadImportTemplate();
                        }}
                      >
                        Download blank template
                      </button>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden-input"
                  onChange={handleImportFile}
                />

                {records.length > 0 && (
                  <div className="dropdown topbar-secondary" ref={exportMenuRef}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setExportMenuOpen((o) => !o)}
                      title="Export Excel or CSV"
                      aria-label="Export"
                    >
                      <Upload size={15} />
                      <span className="btn-label-lg">Export</span>
                      <ChevronDown size={14} />
                    </button>
                    {exportMenuOpen && (
                      <div className="dropdown-menu">
                        <button
                          type="button"
                          onClick={() => {
                            handleExportExcel();
                            setExportMenuOpen(false);
                          }}
                        >
                          Export Excel (.xlsx)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleExportCsv();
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
                    <span className="hide-xs">Add Employee</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary topbar-secondary"
                  onClick={handleSignOut}
                  title="Sign out of the HR Portal"
                >
                  <LogOut size={15} />
                  <span>Sign out</span>
                </button>

                {/* Phones & small tablets: opens the HR navigation sidebar drawer */}
                <div className="topbar-more">
                  <button
                    type="button"
                    className="btn btn-secondary hr-drawer-toggle"
                    onClick={() => setMoreMenuOpen((o) => !o)}
                    title="Open navigation menu"
                    aria-label="Open navigation menu"
                    aria-controls="hr-mobile-drawer"
                    aria-expanded={moreMenuOpen}
                  >
                    <Menu size={18} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {hrActive && moreMenuOpen && (
          <div className="hr-drawer-backdrop" aria-hidden={!moreMenuOpen}>
            <aside
              id="hr-mobile-drawer"
              ref={moreMenuRef}
              className="hr-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="HR Portal navigation"
            >
              <div className="hr-drawer-header">
                <div className="hr-drawer-brand">
                  <div className="brand-mark">EI</div>
                  <div>
                    <div className="hr-drawer-title">HR Portal</div>
                    <div className={`hr-drawer-status ${scriptUrl ? 'connected' : 'local'}`}>
                      {scriptUrl ? <CheckCircle2 size={12} /> : <HardDrive size={12} />}
                      <span>{scriptUrl ? 'Google Sheets Connected' : 'Local Storage'}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-close"
                  onClick={() => setMoreMenuOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <X size={18} />
                </button>
              </div>

              <nav className="hr-drawer-body">
                <div className="hr-drawer-group">
                  <div className="hr-drawer-group-label">Navigation</div>
                  <button
                    type="button"
                    className={hrView === 'list' ? 'active' : undefined}
                    onClick={fromMoreMenu(() => {
                      setHrView('list');
                      setEditingRecord(null);
                    })}
                  >
                    <ShieldCheck size={16} />
                    <span>Employee Directory</span>
                  </button>
                  <button
                    type="button"
                    className={hrView === 'form' && !editingRecord ? 'active' : undefined}
                    onClick={fromMoreMenu(() => {
                      setEditingRecord(null);
                      setHrView('form');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    })}
                  >
                    <UserPlus size={16} />
                    <span>Add Employee</span>
                  </button>
                  <button type="button" onClick={fromMoreMenu(handleOpenEmployeeForm)}>
                    <ClipboardList size={16} />
                    <span>Employee Form</span>
                  </button>
                  <button type="button" onClick={fromMoreMenu(handleCopyEmployeeLink)}>
                    {copiedEmpLink ? <Check size={16} /> : <Link2 size={16} />}
                    <span>{copiedEmpLink ? 'Form Link Copied' : 'Copy Form Link'}</span>
                  </button>
                </div>

                <div className="hr-drawer-group">
                  <div className="hr-drawer-group-label">Google Sheets &amp; Data</div>
                  {scriptUrl && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={fromMoreMenu(() => syncFromSheet(scriptUrl, includeExtended, false))}
                    >
                      <RefreshCw size={16} className={syncing ? 'spin' : undefined} />
                      <span>{syncing ? 'Syncing Sheet…' : 'Sync Google Sheet'}</span>
                    </button>
                  )}
                  <button type="button" onClick={fromMoreMenu(() => setSheetModalOpen(true))}>
                    <FileSpreadsheet size={16} />
                    <span>Google Sheet Settings</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={fromMoreMenu(() => fileInputRef.current?.click())}
                  >
                    <Download size={16} />
                    <span>Import Excel / CSV</span>
                  </button>
                  <button type="button" onClick={fromMoreMenu(downloadImportTemplate)}>
                    <FileDown size={16} />
                    <span>Download Import Template</span>
                  </button>
                  {records.length > 0 && (
                    <>
                      <button type="button" onClick={fromMoreMenu(handleExportExcel)}>
                        <Upload size={16} />
                        <span>Export Excel (.xlsx)</span>
                      </button>
                      <button type="button" onClick={fromMoreMenu(handleExportCsv)}>
                        <Upload size={16} />
                        <span>Export CSV (.csv)</span>
                      </button>
                    </>
                  )}
                </div>
              </nav>

              <div className="hr-drawer-footer">
                <button
                  type="button"
                  className="btn btn-secondary hr-drawer-signout"
                  onClick={fromMoreMenu(handleSignOut)}
                >
                  <LogOut size={16} />
                  <span>Sign out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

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
          ) : !hrUnlocked ? (
            <HrLogin
              mode={!scriptUrl && !localPasswordSet ? 'create' : 'signin'}
              onSignIn={handleSignIn}
              onCreatePassword={handleCreateLocalPassword}
            />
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
              onDownloadTemplate={downloadImportTemplate}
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

      <GoogleSheetsModal
        isOpen={sheetModalOpen}
        scriptUrl={scriptUrl}
        localCount={localUnsyncedCount}
        hasSheetSession={Boolean(hrToken)}
        onClose={() => setSheetModalOpen(false)}
        onChangePassword={() => {
          setSheetModalOpen(false);
          setChangePasswordOpen(true);
        }}
        onSaveConfig={handleSaveConfig}
        onTestAndSync={handleTestAndSync}
        onInitHeaders={handleInitHeaders}
        onPushLocalToSheet={handlePushLocalToSheet}
      />

      <ChangePasswordModal
        isOpen={changePasswordOpen}
        sheetConnected={Boolean(scriptUrl)}
        onClose={() => setChangePasswordOpen(false)}
        onChangePassword={handleChangePassword}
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
