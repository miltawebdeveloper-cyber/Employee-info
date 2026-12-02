import React from 'react';
import { DECLARATION_TEXT, FORM_SECTIONS } from '../data/employeeSchema';

export default function PrintView({ record }) {
  if (!record) return null;

  const printableSections = FORM_SECTIONS.filter(
    (s) => s.id !== 'declaration' && s.id !== 'hr'
  );
  const hrSection = FORM_SECTIONS.find((s) => s.id === 'hr');

  const getSectionRows = (section) => {
    const fields = section.fields
      ? section.fields
      : section.groups.flatMap((g) => g.fields);
    return fields.map((f) => [f.label, record[f.key] || '']);
  };

  return (
    <div id="print-view" aria-hidden="true">
      <h1>Employee Information Form</h1>

      {printableSections.map((section) => (
        <div key={section.id} className="print-section">
          <h2>{section.title}</h2>
          <table>
            <tbody>
              {getSectionRows(section).map(([label, val], idx) => (
                <tr key={idx}>
                  <td>{label}</td>
                  <td>{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <div className="print-section">
        <h2>Declaration &amp; Consent</h2>
        <p>{DECLARATION_TEXT}</p>
        <table>
          <tbody>
            <tr>
              <td>Agreed to declaration &amp; consent</td>
              <td>{record.consent || ''}</td>
            </tr>
          </tbody>
        </table>
        <table className="sig-table">
          <tbody>
            <tr>
              <td>Employee Signature</td>
              <td></td>
            </tr>
            <tr>
              <td>Date</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>

      {hrSection && (
        <div className="print-section">
          <h2>For HR Use Only</h2>
          <table className="sig-table">
            <tbody>
              {hrSection.fields.map((f) => (
                <tr key={f.key}>
                  <td>{f.label}</td>
                  <td>{record[f.key] || ''}</td>
                </tr>
              ))}
              <tr>
                <td>Form Received By</td>
                <td></td>
              </tr>
              <tr>
                <td>Date Received</td>
                <td></td>
              </tr>
              <tr>
                <td>Documents Verified (Yes / No)</td>
                <td></td>
              </tr>
              <tr>
                <td>HR Signature</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
