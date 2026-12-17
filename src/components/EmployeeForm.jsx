import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CopyCheck,
  Printer,
  Save,
  Send,
  RotateCcw,
  AlertCircle,
  History,
  Check,
} from 'lucide-react';
import {
  DECLARATION_TEXT,
  FORM_SECTIONS,
  createEmptyEmployee,
} from '../data/employeeSchema';
import { validateFields } from '../data/validation';
import { clearDraft, formatDraftTime, loadDraft, saveDraft } from '../services/formDraft';

export default function EmployeeForm({
  mode = 'employee', // 'employee' | 'hr'
  initialRecord = null,
  saving = false,
  onCancel,
  onSave,
}) {
  const isEmployeeMode = mode === 'employee';
  const isEdit = Boolean(initialRecord);
  // HR form: the title block stays pinned under the top bar while scrolling
  const pinHeader = !isEmployeeMode;
  const pageRef = useRef(null);
  const headerRef = useRef(null);

  // The sidebar and section jumps are offset by the pinned header's height
  useEffect(() => {
    const page = pageRef.current;
    const header = headerRef.current;
    if (!pinHeader || !page || !header) return undefined;
    const update = () => page.style.setProperty('--form-header-height', `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, [pinHeader]);

  const visibleSections = useMemo(
    () =>
      isEmployeeMode
        ? FORM_SECTIONS.filter((sec) => !sec.hrOnly)
        : FORM_SECTIONS,
    [isEmployeeMode]
  );

  // Every field on this form with its section, so errors can be scrolled to and flagged
  const visibleFields = useMemo(
    () =>
      visibleSections.flatMap((sec) =>
        (sec.fields || sec.groups.flatMap((g) => g.fields)).map((field) => ({
          field,
          sectionId: sec.id,
        }))
      ),
    [visibleSections]
  );

  // New forms (the employee form, HR's Add Employee) keep a draft in this browser, so nothing
  // typed is lost when someone leaves the tab, closes it or comes back later. Edits of a saved
  // record don't: the record itself is in the sheet.
  const draftKind = isEdit ? null : isEmployeeMode ? 'employee' : 'hr-new';
  const [restoredDraft, setRestoredDraft] = useState(() => (draftKind ? loadDraft(draftKind) : null));
  const [draftSavedAt, setDraftSavedAt] = useState(() => restoredDraft?.savedAt || null);

  const [formData, setFormData] = useState(() => ({
    ...createEmptyEmployee(),
    ...(initialRecord || {}),
    ...(restoredDraft?.data || {}),
  }));
  const [activeSection, setActiveSection] = useState(visibleSections[0].id);
  const navRefs = useRef({});
  // All errors appear after the first submit attempt, then update as fields are filled in
  const [showErrors, setShowErrors] = useState(false);
  // Before that, a badly formatted value is flagged as soon as its field is left
  const [touched, setTouched] = useState({});

  // Scroll-spy: highlight whichever section is currently in view as the user scrolls
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.id.replace(/^section-/, '');
          setActiveSection(id);
        }
      },
      { rootMargin: '-18% 0px -62% 0px', threshold: 0.05 }
    );

    visibleSections.forEach((sec) => {
      const el = document.getElementById(`section-${sec.id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [visibleSections]);

  // Keep active horizontal pill visible on mobile/tablet when scrolling
  useEffect(() => {
    if (window.innerWidth > 900) return;
    const btn = navRefs.current[activeSection];
    if (btn && btn.parentElement) {
      const nav = btn.parentElement;
      const targetLeft = btn.offsetLeft - nav.clientWidth / 2 + btn.clientWidth / 2;
      nav.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [activeSection]);

  const sectionHasData = (sec) => {
    const fields = sec.fields ? sec.fields : sec.groups.flatMap((g) => g.fields);
    return fields.some((f) => String(formData[f.key] || '').trim() !== '');
  };

  const fieldList = useMemo(() => visibleFields.map((f) => f.field), [visibleFields]);
  const fieldErrors = useMemo(() => {
    const all = validateFields(formData, fieldList);
    if (showErrors) return all;
    return Object.fromEntries(
      Object.entries(all).filter(
        ([key]) => touched[key] && String(formData[key] ?? '').trim() !== ''
      )
    );
  }, [showErrors, touched, formData, fieldList]);
  const errorCount = Object.keys(fieldErrors).length;
  const error =
    showErrors && errorCount
      ? `Please complete or correct the ${errorCount} highlighted field${errorCount === 1 ? '' : 's'}.`
      : '';
  const sectionHasError = (sectionId) =>
    visibleFields.some((f) => f.sectionId === sectionId && fieldErrors[f.field.key]);

  const sectionProgress = useMemo(() => {
    let completed = 0;
    for (const sec of visibleSections) {
      const fields = sec.fields
        ? sec.fields
        : sec.groups.flatMap((g) => g.fields);
      const hasValue = fields.some((f) => String(formData[f.key] || '').trim() !== '');
      if (hasValue) completed++;
    }
    return {
      completed,
      total: visibleSections.length,
      percent: Math.round((completed / visibleSections.length) * 100),
    };
  }, [formData, visibleSections]);

  const handleChange = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  // ---- Draft autosave ----
  const latestDataRef = useRef(formData);
  const unsavedRef = useRef(false); // typed since the last draft save
  const submittedRef = useRef(false); // saved for real: no more drafts from this form
  const mountedRef = useRef(true);

  const saveDraftNow = useCallback(() => {
    if (!draftKind || submittedRef.current || !unsavedRef.current) return;
    unsavedRef.current = false;
    const savedAt = saveDraft(draftKind, latestDataRef.current);
    if (mountedRef.current) setDraftSavedAt(savedAt);
  }, [draftKind]);

  // Saves a moment after typing stops
  const firstRenderRef = useRef(true);
  useEffect(() => {
    latestDataRef.current = formData;
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return undefined;
    }
    if (!draftKind) return undefined;
    unsavedRef.current = true;
    const timer = setTimeout(saveDraftNow, 700);
    return () => clearTimeout(timer);
  }, [formData, draftKind, saveDraftNow]);

  // ...and straight away when the tab is hidden (switching tabs or apps, locking the phone),
  // the page is closed, or the form is left for another screen of the app
  useEffect(() => {
    if (!draftKind) return undefined;
    mountedRef.current = true;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') saveDraftNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', saveDraftNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', saveDraftNow);
      mountedRef.current = false;
      saveDraftNow();
    };
  }, [draftKind, saveDraftNow]);

  // Empties the form and deletes its draft
  const resetForm = () => {
    if (draftKind) clearDraft(draftKind);
    unsavedRef.current = false;
    setDraftSavedAt(null);
    setRestoredDraft(null);
    setFormData(createEmptyEmployee());
    setShowErrors(false);
    setTouched({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDiscardDraft = () => {
    if (window.confirm('Discard the saved draft and start with an empty form?')) resetForm();
  };

  const copyPresentToPermanent = () => {
    setFormData((prev) => ({ ...prev, permAddr: prev.presAddr }));
  };

  const handleReset = () => {
    if (window.confirm('Clear all entered fields on this form?')) resetForm();
  };

  const handleSubmit = async (andPrint = false) => {
    const errors = validateFields(formData, fieldList);
    const firstInvalid = visibleFields.find(({ field }) => errors[field.key]);
    if (firstInvalid) {
      setShowErrors(true);
      setActiveSection(firstInvalid.sectionId);
      const el = document.getElementById(`field-${firstInvalid.field.key}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
      return;
    }

    const cleaned = {};
    for (const [k, v] of Object.entries(formData)) {
      cleaned[k] = typeof v === 'string' ? v.trim() : v;
    }
    // PAN and IFSC are shown in capitals while typing; save them that way too
    for (const field of fieldList) {
      if (field.uppercase && typeof cleaned[field.key] === 'string') {
        cleaned[field.key] = cleaned[field.key].toUpperCase();
      }
    }

    // onSave reports whether the record was saved; only then is the draft no longer needed
    const saved = await onSave(cleaned, andPrint);
    if (saved && draftKind) {
      submittedRef.current = true;
      clearDraft(draftKind);
    }
  };

  const scrollToSection = (sectionId) => {
    setActiveSection(sectionId);
    const el = document.getElementById(`section-${sectionId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderField = (field) => {
    const val = formData[field.key] ?? '';
    const isTextarea = field.type === 'textarea';
    const fieldError = fieldErrors[field.key];
    const errorId = `field-${field.key}-error`;
    // Shared by input, select and textarea
    const a11y = {
      id: `field-${field.key}`,
      required: field.required,
      'aria-invalid': fieldError ? true : undefined,
      'aria-describedby': fieldError ? errorId : undefined,
      onBlur: () => setTouched((prev) => (prev[field.key] ? prev : { ...prev, [field.key]: true })),
    };

    return (
      <div
        key={field.key}
        className={`form-field ${isTextarea ? 'form-field-full' : ''} ${fieldError ? 'has-error' : ''}`}
      >
        <label htmlFor={`field-${field.key}`}>
          {field.label}
          {field.required && <span className="req-star"> *</span>}
        </label>

        {field.type === 'select' ? (
          <select
            {...a11y}
            value={val}
            onChange={(e) => handleChange(field.key, e.target.value)}
          >
            <option value="">Select…</option>
            {field.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : isTextarea ? (
          <textarea
            {...a11y}
            rows={3}
            value={val}
            placeholder={field.placeholder || ''}
            onChange={(e) => handleChange(field.key, e.target.value)}
          />
        ) : (
          <input
            {...a11y}
            type={field.type || 'text'}
            className={field.uppercase ? 'input-uppercase' : undefined}
            inputMode={field.inputMode}
            min={field.min}
            value={val}
            placeholder={field.placeholder || ''}
            onChange={(e) => handleChange(field.key, e.target.value)}
          />
        )}

        {fieldError && (
          <span id={errorId} className="field-error">
            {fieldError}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className={`form-page ${pinHeader ? 'has-pinned-header' : ''}`} ref={pageRef}>
      <div className={`form-page-header ${pinHeader ? 'is-pinned' : ''}`} ref={headerRef}>
        <div>
          {!isEmployeeMode && onCancel && (
            <button type="button" className="back-link" onClick={onCancel}>
              <ArrowLeft size={16} />
              Back to HR Directory
            </button>
          )}
          <h2 className="form-page-title">
            {isEmployeeMode
              ? 'Employee Information Form'
              : isEdit
                ? `Edit Employee: ${initialRecord.name}`
                : 'Add Employee Record (HR)'}
          </h2>
          <p className="form-page-sub">
            {isEmployeeMode
              ? 'Please fill in your personal, educational, and employment details accurately. Fields marked * are mandatory.'
              : 'HR view includes internal "For HR Use Only" fields. All fields map directly to your Google Sheet & Excel columns.'}
          </p>
        </div>

        <div className="progress-chip">
          <div className="progress-chip-text">
            <span>Sections started</span>
            <strong>
              {sectionProgress.completed} / {sectionProgress.total}
            </strong>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${sectionProgress.percent}%` }}
            />
          </div>
          {draftKind && draftSavedAt && (
            <div className="draft-status" role="status">
              <Check size={13} />
              Draft saved on this device · {formatDraftTime(draftSavedAt)}
            </div>
          )}
        </div>
      </div>

      <div className="form-layout">
        <aside className="form-sidebar">
          <div className="sidebar-card">
            <div className="sidebar-title">Sections</div>
            <nav className="section-nav">
              {visibleSections.map((sec, idx) => {
                const hasError = sectionHasError(sec.id);
                const filled = !hasError && sectionHasData(sec);
                return (
                  <button
                    key={sec.id}
                    ref={(el) => {
                      navRefs.current[sec.id] = el;
                    }}
                    type="button"
                    className={`section-nav-item ${activeSection === sec.id ? 'active' : ''} ${
                      hasError ? 'has-error' : ''
                    } ${filled ? 'is-filled' : ''}`}
                    onClick={() => scrollToSection(sec.id)}
                  >
                    <span className="nav-step">{filled ? '✓' : idx + 1}</span>
                    <span className="nav-label">{sec.title}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        <form
          className="form-main"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(false);
          }}
        >
          {restoredDraft && (
            <div className="alert alert-info draft-restored">
              <History size={16} />
              <span>
                We restored the details you entered earlier ({formatDraftTime(restoredDraft.savedAt)}). Carry on
                where you left off.
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleDiscardDraft}>
                Start over
              </button>
            </div>
          )}

          {error && (
            <div className="alert alert-error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {visibleSections.map((section) => (
            <section
              key={section.id}
              id={`section-${section.id}`}
              className="card form-section-card"
            >
              <div className="section-header">
                <div>
                  <h3>{section.title}</h3>
                  <p>{section.subtitle}</p>
                </div>

                {section.id === 'address' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={copyPresentToPermanent}
                  >
                    <CopyCheck size={14} />
                    Same as Present Address
                  </button>
                )}
              </div>

              {section.id === 'declaration' && (
                <div className="declaration-box">{DECLARATION_TEXT}</div>
              )}

              {section.fields && (
                <div className="fields-grid">{section.fields.map(renderField)}</div>
              )}

              {/* HR view: blank spaces matching the printed form, signed by hand on paper */}
              {section.id === 'declaration' && !isEmployeeMode && (
                <div className="sign-row" title="Signed by hand on the printed form">
                  <div className="form-field">
                    <span className="sign-label">Date &amp; Place</span>
                    <div className="sign-box" />
                  </div>
                  <div className="form-field">
                    <span className="sign-label">Employee Signature</span>
                    <div className="sign-box" />
                    {formData.name?.trim() && (
                      <div className="sign-name">{formData.name.trim()}</div>
                    )}
                  </div>
                </div>
              )}

              {section.groups && (
                <div className="groups-stack">
                  {section.groups.map((group) => (
                    <div key={group.label} className="sub-group">
                      <div className="sub-group-title">{group.label}</div>
                      <div className="fields-grid">{group.fields.map(renderField)}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}

          <div className="sticky-form-bar">
            <div className="sticky-hint">
              {error ? (
                <span className="text-danger">{error}</span>
              ) : (
                <span>Fields marked with * are required</span>
              )}
            </div>
            <div className="sticky-actions">
              {isEmployeeMode ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleReset}
                  disabled={saving}
                >
                  <RotateCcw size={15} />
                  Clear Form
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onCancel}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}

              {!isEmployeeMode && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleSubmit(true)}
                  disabled={saving}
                >
                  <Printer size={16} />
                  {saving ? 'Saving…' : 'Save & Print'}
                </button>
              )}

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {isEmployeeMode ? <Send size={16} /> : <Save size={16} />}
                {saving
                  ? 'Submitting…'
                  : isEmployeeMode
                    ? 'Submit Information'
                    : isEdit
                      ? 'Update Employee'
                      : 'Save Employee'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
