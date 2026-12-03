# Employee Information Portal (React + Google Sheets)

A clean, professional React JS portal designed primarily for **employees to submit their onboarding information** directly into your Google Sheet, with a passcode-protected **HR Portal** for managing records, filling internal HR fields, printing, and importing/exporting Excel or CSV files.

## Roles & Access Flow
- **Employee Self-Service (Default View)**:
  - Opens directly onto the **Employee Information Form** (with section progress tracking and *"Same as Present Address"* shortcut).
  - Hides the *"For HR Use Only"* section and **never** fetches or displays other employees' records.
  - Submits directly to Google Sheets (`POST`) and displays a confirmation screen with a Print / Save PDF Copy option.
  - Share `?view=form` (e.g. `https://your-site.com/?view=form`) to hide even the *HR Portal* button for a strict employee-only link.
- **HR Portal** (click **HR Portal** in the top-right):
  - Protected by an HR passcode. With Google Sheets connected, the passcode is the `HR_PASSCODE` script property of your Apps Script and is checked there, so it is never part of the website. Without a sheet (records kept only in this browser), a per-browser passcode is used (default `HR@2026`, changeable in the Google Sheet settings window).
  - View/search all submitted employees from Google Sheets, edit records (including *For HR Use Only*), print full HR forms, import/export `.xlsx` & `.csv`, and copy the employee-only form link.

## Column Mapping
The Google Sheet and Excel/CSV exports use **68 columns**, mapped by position:
- **Columns 1–58: the Excel columns**, from `Name` through `Do you agree to the above declaration & consent?` (preserving duplicate header names like `Year of Passing`, `Designation`, `From`, `To`, `Annual Salary`, `Reason for Resigning`).
- **Columns 59–68: Bank & HR Use Only**: `Account Holder Name`, `Bank Name and Branch`, `Account Number`, `IFSC Code`, `Employee ID`, `Job Title`, `Department`, `Employment Start Date`, `Employment Status`, `Reporting To`.

A sheet that only has the 58 Excel columns gets the 10 extra headers added to its right on the first save; existing rows and columns are not moved. Excel/CSV files with 58 or 68 columns can both be imported.

## Local Development
```bash
npm install
npm run dev
```

## Connecting Google Sheets
1. Open your Google Sheet and go to **Extensions → Apps Script**.
2. Copy the code from `google-apps-script/Code.gs` into `Code.gs` and save.
3. Open **Project Settings (gear) → Script properties** and add a property named `HR_PASSCODE` with your HR passcode. HR types this to open the HR Portal.
4. Click **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*).
5. Copy the `/exec` Web App URL and either:
   - Set `VITE_GOOGLE_SCRIPT_URL=https://script.google.com/macros/s/.../exec` in `.env` (recommended so employees connect automatically), **or**
   - Unlock **HR Portal** → click **Google Sheet** and paste the URL.

### Updating the Apps Script
Paste the new `Code.gs`, save, then use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL. Don't create a second deployment: the old one would keep running the old code at the old URL.

### Who can do what
The Web App URL is part of the public website, so the script enforces access itself:
- **Anyone** can add a new employee submission. That is what the employee form does.
- **Only with the HR passcode** can anyone list, edit, delete or import employees, or set up the sheet headers. Opening the URL in a browser returns no employee data.
- Employee data loaded from the sheet is kept in memory while the HR Portal is unlocked, not saved in the browser.
- Refreshing the page keeps HR on the same screen (the list, or the employee being edited). The HR session belongs to that browser tab only and ends when HR presses **Lock**, closes the tab, or after 8 hours without activity.
