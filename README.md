# Employee Information Portal (React + Google Sheets)

A clean, professional React JS portal designed primarily for **employees to submit their onboarding information** directly into your Google Sheet, with a passcode-protected **HR Portal** for managing records, filling internal HR fields, printing, and importing/exporting Excel or CSV files.

## Roles & Access Flow
- **Employee Self-Service (Default View)**:
  - Opens directly onto the **Employee Information Form** (with section progress tracking and *"Same as Present Address"* shortcut).
  - Hides the *"For HR Use Only"* section and **never** fetches or displays other employees' records.
  - Submits directly to Google Sheets (`POST`) and displays a confirmation screen with a Print / Save PDF Copy option.
  - Share `?view=form` (e.g. `https://your-site.com/?view=form`) to hide even the *HR Portal* button for a strict employee-only link.
- **HR Portal** (click **HR Portal** in the top-right):
  - Protected by an HR passcode (defaults to `HR@2026`, configurable via `VITE_HR_PASSCODE` in `.env` or inside HR Settings).
  - View/search all submitted employees from Google Sheets, edit records (including *For HR Use Only*), print full HR forms, import/export `.xlsx` & `.csv`, and copy the employee-only form link.

## Column Mapping
- **58 Exact Excel Columns**: Positional mapping from `Name` through `Do you agree to the above declaration & consent?` (preserving duplicate header names like `Year of Passing`, `Designation`, `From`, `To`, `Annual Salary`, `Reason for Resigning`).
- **68 Extended Columns (Optional)**: Appends the 10 Bank & HR Use Only fields (`Account Holder Name`, `Bank Name and Branch`, `Account Number`, `IFSC Code`, `Employee ID`, `Job Title`, `Department`, `Employment Start Date`, `Employment Status`, `Reporting To`).

## Local Development
```bash
npm install
npm run dev
```

## Connecting Google Sheets
1. Open your Google Sheet and go to **Extensions → Apps Script**.
2. Copy the code from `google-apps-script/Code.gs` into `Code.gs` and save.
3. Click **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*).
4. Copy the `/exec` Web App URL and either:
   - Set `VITE_GOOGLE_SCRIPT_URL=https://script.google.com/macros/s/.../exec` in `.env` (recommended so employees connect automatically), **or**
   - Unlock **HR Portal** → click **Google Sheet** and paste the URL.
