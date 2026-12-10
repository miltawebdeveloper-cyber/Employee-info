import React, { useLayoutEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { DECLARATION_TEXT, FORM_SECTIONS } from '../data/employeeSchema';
import miltaLogo from '../assets/milta-logo.jpg';

/**
 * Printable copy of an employee record that mirrors the HR editing form:
 * same section cards, field grid, labels, boxes, sub-groups and declaration box.
 * Interactive controls (sidebar, buttons, progress) are left out.
 * It is laid out into A4 pages (.pf-page) that both Print and Download PDF use.
 */

const COMPANY_NAME = 'Milta Accounting Services Pvt. Ltd';

function formatDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

// Read-only stand-in for <input>, <select> and <textarea>, styled like them
function PrintInput({ field, value }) {
  const isSelect = field.type === 'select';
  const isDate = field.type === 'date';
  const isTextarea = field.type === 'textarea';

  let text = value;
  let placeholder = field.placeholder || '';
  if (isSelect) placeholder = 'Select…';
  if (isDate) {
    text = value ? formatDate(value) : '';
    placeholder = 'dd-mm-yyyy';
  }

  return (
    <div className={`pf-input ${isTextarea ? 'pf-input-textarea' : ''}`}>
      <span className={text ? 'pf-value' : 'pf-placeholder'}>{text || placeholder}</span>
      {isSelect && <ChevronDown size={15} strokeWidth={2.25} className="pf-input-icon" />}
      {isDate && <Calendar size={14} className="pf-input-icon pf-input-icon-muted" />}
    </div>
  );
}

// Blank Date & Place / Employee Signature boxes, same as the HR form, filled in by hand on paper
function SignatureRow({ employeeName }) {
  return (
    <div className="sign-row">
      <div className="form-field">
        <span className="sign-label">Date &amp; Place</span>
        <div className="sign-box" />
      </div>
      <div className="form-field">
        <span className="sign-label">Employee Signature</span>
        <div className="sign-box" />
        {employeeName && <div className="sign-name">{employeeName}</div>}
      </div>
    </div>
  );
}

function PrintField({ field, value }) {
  return (
    <div className={`form-field ${field.type === 'textarea' ? 'form-field-full' : ''}`}>
      <label>
        {field.label}
        {field.required && <span className="req-star"> *</span>}
      </label>
      <PrintInput field={field} value={value} />
    </div>
  );
}

// Employment history as a compact table: one row per employer, one column per field
const EMPLOYMENT_COLUMNS = [
  { label: 'Company', width: '22%' },
  { label: 'Designation', width: '15%' },
  { label: 'From', width: '12%' },
  { label: 'To', width: '12%' },
  { label: 'Annual Salary', width: '12%' },
  { label: 'Reason for Resigning' },
];

// 480000 -> 4,80,000 (Indian digit grouping); anything that isn't a plain number is shown as typed
function formatAmount(value) {
  const plain = value.replace(/,/g, '').trim();
  if (!/^\d+(\.\d+)?$/.test(plain)) return value;
  return Number(plain).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

const EDUCATION_ROWS = [
  { label: '10th Standard', school: 's10', pct: 'p10', year: 'y10' },
  { label: '12th Standard / Diploma', school: 's12', pct: 'p12', year: 'y12' },
  { label: 'Undergraduate (UG)', degree: 'ugDeg', school: 'ugCol', major: 'ugMajor', pct: 'ugPct', year: 'ugYear' },
  { label: 'Postgraduate (PG)', degree: 'pgDeg', school: 'pgCol', major: 'pgMajor', pct: 'pgPct', year: 'pgYear' },
];

function EducationTable({ valueOf }) {
  return (
    <div className="pf-table-wrap">
      <table className="pf-table pf-education-table">
        <colgroup>
          <col style={{ width: '21%' }} />
          <col style={{ width: '27%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '16%' }} />
          <col style={{ width: '14%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>Qualification</th>
            <th>Degree / School</th>
            <th>Major / Specialization</th>
            <th>Percentage / CGPA</th>
            <th>Year of Passing</th>
          </tr>
        </thead>
        <tbody>
          {EDUCATION_ROWS.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td>
                {row.degree
                  ? [valueOf(row.degree), valueOf(row.school)].filter(Boolean).join(' - ')
                  : valueOf(row.school)}
              </td>
              <td>{row.major ? valueOf(row.major) : '-'}</td>
              <td>{valueOf(row.pct)}</td>
              <td>{valueOf(row.year)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmploymentTable({ groups, valueOf }) {
  const cellText = (field) => {
    const value = valueOf(field.key);
    if (field.type === 'date') return formatDate(value);
    if (field.label === 'Annual Salary') return formatAmount(value);
    return value;
  };

  return (
    <div className="pf-table-wrap">
      <table className="pf-table">
        <colgroup>
          <col className="pf-col-num" />
          {EMPLOYMENT_COLUMNS.map((col) => (
            <col key={col.label} style={col.width ? { width: col.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="pf-cell-num">#</th>
            {EMPLOYMENT_COLUMNS.map((col) => (
              <th key={col.label}>{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((group, index) => (
            <tr key={group.label}>
              <td className="pf-cell-num">{index + 1}</td>
              {group.fields.map((field) => (
                <td key={field.key}>{cellText(field)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Page 1 letterhead: logo, company and form title, with a passport photo box
function Letterhead() {
  return (
    <div className="pf-header">
      <div className="pf-header-main">
        <div className="pf-brand">
          <img src={miltaLogo} alt={COMPANY_NAME} className="pf-logo" />
          <div className="pf-brand-text">
            <div className="pf-company">{COMPANY_NAME}</div>
            <h2 className="pf-title">Employee Information Form</h2>
            <div className="pf-tagline">
              Confidential · Fields marked <span className="req-star">*</span> are mandatory
            </div>
          </div>
        </div>
      </div>

      <div className="pf-photo-box">
        <span>
          Affix recent
          <br />
          passport size
          <br />
          photograph
        </span>
        <span className="pf-photo-size">35 × 45 mm</span>
      </div>
    </div>
  );
}

/**
 * One section card. `groups` is the [start, end) range of sub-groups to show, so a long
 * section (Education, Employment) can continue on the next page between its sub-groups.
 */
function SectionCard({ section, groups, continued, valueOf, employeeName }) {
  const isDeclaration = section.id === 'declaration';
  const shownGroups = section.groups && (groups ? section.groups.slice(...groups) : section.groups);

  return (
    <section className={`card form-section-card pf-card ${section.hrOnly ? 'pf-card-hr' : ''}`}>
      <div className="section-header">
        <div>
          <h3>
            {section.title}
            {continued && <span className="pf-continued">(continued)</span>}
          </h3>
          <p>{section.subtitle}</p>
        </div>
      </div>

      {isDeclaration && <div className="declaration-box">{DECLARATION_TEXT}</div>}

      {section.fields && (
        <div className="fields-grid">
          {section.fields.map((field) => (
            <PrintField key={field.key} field={field} value={valueOf(field.key)} />
          ))}
        </div>
      )}

      {isDeclaration && <SignatureRow employeeName={employeeName} />}

      {section.id === 'education' ? (
        <EducationTable valueOf={valueOf} />
      ) : section.id === 'employment' ? (
        <EmploymentTable groups={section.groups} valueOf={valueOf} />
      ) : shownGroups && (
        <div className="groups-stack">
          {shownGroups.map((group) => (
            <div key={group.label} className="sub-group">
              <div className="sub-group-title">{group.label}</div>
              <div className="fields-grid">
                {group.fields.map((field) => (
                  <PrintField key={field.key} field={field} value={valueOf(field.key)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * A4 page geometry in the form's own pixels: the 940px-wide form is scaled to the
 * 194mm printable width, so the 281mm printable height holds about 1361px.
 * A little is held back so rounding in the browser's print layout never overflows a page.
 */
export const PRINT_PAGE = {
  widthPx: 940,
  widthMm: 194,
  marginMm: 8,
  contentHeightPx: 1340,
};

/**
 * Splits the measured, single-column form into pages. Sections are kept whole; a section
 * with sub-groups that doesn't fit is split between sub-groups to fill the page.
 */
function paginate(root) {
  const px = (el, prop) => parseFloat(getComputedStyle(el)[prop]) || 0;
  const header = root.querySelector('.pf-header');
  const main = root.querySelector('.form-main');
  const gap = px(main, 'rowGap');
  const limit = PRINT_PAGE.contentHeightPx;

  const pages = [];
  let items = [];
  let used = header.offsetHeight + px(header, 'marginBottom');

  const fits = (h) => used + (items.length ? gap : 0) + h <= limit;
  const place = (item, h) => {
    used += (items.length ? gap : 0) + h;
    items.push(item);
  };
  const newPage = () => {
    pages.push(items);
    items = [];
    used = 0;
  };

  [...main.children].forEach((card, index) => {
    const section = FORM_SECTIONS[index];
    const height = card.offsetHeight + px(card, 'marginTop') + px(card, 'marginBottom');
    const stack = card.querySelector('.groups-stack');

    if (!stack || fits(height)) {
      if (!fits(height) && items.length) newPage();
      place({ section }, height);
      return;
    }

    const chrome = height - stack.offsetHeight;
    const groupGap = px(stack, 'rowGap');
    const groupHeights = [...stack.children].map((g) => g.offsetHeight);
    const pieceHeight = (from, to) =>
      chrome +
      groupHeights.slice(from, to).reduce((sum, h) => sum + h, 0) +
      groupGap * (to - from - 1);

    let start = 0;
    while (start < groupHeights.length) {
      let end = start;
      while (end < groupHeights.length && fits(pieceHeight(start, end + 1))) end++;
      if (end === start) {
        if (items.length) {
          newPage();
          continue;
        }
        end = start + 1; // taller than an empty page: place it anyway
      }
      place({ section, groups: [start, end], continued: start > 0 }, pieceHeight(start, end));
      start = end;
      if (start < groupHeights.length) newPage();
    }
  });

  pages.push(items);
  return pages;
}

export default function PrintView({ record, id = 'print-view' }) {
  const rootRef = useRef(null);
  const [layout, setLayout] = useState(null);
  const pages = record && layout?.record === record ? layout.pages : null;

  // First render lays the form out as one column to measure it, then it is split into pages
  useLayoutEffect(() => {
    if (record && !pages && rootRef.current) {
      setLayout({ record, pages: paginate(rootRef.current) });
    }
  }, [record, pages]);

  if (!record) return null;

  const valueOf = (key) => (record[key] == null ? '' : String(record[key]).trim());
  const employeeName = valueOf('name');
  const cardProps = { valueOf, employeeName };

  return (
    <div
      id={id}
      ref={rootRef}
      className="print-doc"
      aria-hidden="true"
      data-paginated={pages ? 'true' : undefined}
    >
      {pages ? (
        pages.map((pageItems, pageIndex) => (
          <div key={pageIndex} className="pf-page">
            {pageIndex === 0 && <Letterhead />}
            <div className="form-main">
              {pageItems.map((item) => (
                <SectionCard
                  key={`${item.section.id}-${item.groups?.[0] ?? 0}`}
                  {...item}
                  {...cardProps}
                />
              ))}
            </div>
          </div>
        ))
      ) : (
        <div className="pf-page">
          <Letterhead />
          <div className="form-main">
            {FORM_SECTIONS.map((section) => (
              <SectionCard key={section.id} section={section} {...cardProps} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
