# Employee Information Portal (React + Google Sheets)

A clean, professional React JS portal designed primarily for **employees to submit their onboarding information** directly into your Google Sheet, with a password-protected **HR Portal** (sign in / sign out for HR only) for managing records, filling internal HR fields, printing, and importing/exporting Excel or CSV files.

## Roles & Access Flow
- **HR Portal (Main Page)**:
  - The site's address opens on the **HR sign-in** page. Only HR signs in; employees never need a password.
  - View/search all submitted employees from Google Sheets, edit records (including *For HR Use Only*), print full HR forms, import/export `.xlsx` & `.csv`, and copy the employee-only form link.
  - **Sign out** (top right) ends the session and returns to the sign-in page. HR changes the password in **Google Sheet settings → Change Password**.
  - How the password is stored: see [HR password & sign-in security](#hr-password--sign-in-security).
- **Employee Self-Service** (share the `?view=form` link, e.g. `https://your-site.com/?view=form`):
  - Opens directly onto the **Employee Information Form** (with section progress tracking and *"Same as Present Address"* shortcut), with no HR Portal button. Copy this link from the HR Portal's **Share Form** button.
  - An employee who opens the main address instead can use the **Employee Form** button on the sign-in page.
  - Hides the *"For HR Use Only"* section and **never** fetches or displays other employees' records.
  - Submits directly to Google Sheets (`POST`) and displays a confirmation screen with a Print / Save PDF Copy option.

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
3. Open **Project Settings (gear) → Script properties** and add a property named `HR_PASSWORD` with HR's password (at least 10 characters). At HR's first sign-in the script replaces it with a hash and deletes the plain text.
4. Click **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*).
5. Copy the `/exec` Web App URL and either:
   - Set `VITE_GOOGLE_SCRIPT_URL=https://script.google.com/macros/s/.../exec` in `.env` (recommended so employees connect automatically), **or**
   - Sign in to the HR Portal → click **Google Sheet settings** and paste the URL.

### Updating the Apps Script
Paste the new `Code.gs`, save, then use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL. Don't create a second deployment: the old one would keep running the old code at the old URL.

### Who can do what
The Web App URL is part of the public website, so the script enforces access itself:
- **Anyone** can add a new employee submission. That is what the employee form does.
- **Only a signed-in HR session** can list, edit, delete or import employees, set up the sheet headers, or change the password. Opening the URL in a browser returns no employee data.
- Employee data loaded from the sheet is kept in memory while HR is signed in, not saved in the browser.
- Refreshing the page keeps HR on the same screen (the list, or the employee being edited). The sign-in belongs to that browser tab only.

## HR password & sign-in security
There is no database. The password is protected like this:

**With Google Sheets connected (recommended)**
- The Apps Script stores only a **salted, iterated SHA-256 hash** of the password in its Script properties (`HR_PASSWORD_HASH`): the salt and password are repeated to 8 MB and hashed (OpenPGP's "iterated and salted" method, RFC 4880). Apps Script's built-in hashing does this in a few tens of milliseconds, so sign-in stays fast, while every guess costs an attacker the same 8 MB of work. Only people who can edit the Apps Script can see Script properties, and even they see only the hash. The plain `HR_PASSWORD` you type during setup is deleted at the first sign-in.
- A hash saved by the previous version of the script (PBKDF2) still works. It is checked once, which takes a few seconds, and then replaced by the faster hash without signing anyone out.
- Signing in returns a random **session token**. The website keeps only that token (in the tab's `sessionStorage`), never the password, and the password is sent only when signing in or changing it.
- A session ends when HR clicks **Sign out**, closes the tab, after **6 hours without activity**, **12 hours** after signing in, or when the password is changed or reset. Changing the password signs HR out on every other device.
- After **5 wrong passwords**, sign-in is paused for 15 minutes. While it is paused, even the correct password is refused, so guessing gets nowhere.
- **Forgot the password?** The sheet owner adds `HR_PASSWORD` again in Script properties with a new password. That signs everyone out at once, and the new password works from the next sign-in, when it is hashed and the plain text deleted.
- Upgrading from the earlier `HR_PASSCODE` setup: paste the new `Code.gs` and deploy a new version. The existing passcode keeps working and is converted to a hash at the first sign-in.

**Without a Google Sheet (records kept only in this browser)**
- There is no default password. The first time the HR Portal is opened in a browser, HR creates one.
- The browser keeps only a salted PBKDF2-SHA-256 hash (310,000 rounds). The records themselves are still stored unencrypted in that browser, so use this mode only on a computer HR alone uses.

Use a password of at least 10 characters that isn't used anywhere else (a short phrase works well).

**Sign-in speed:** signing in is one request to the Apps Script. It checks the password and returns the employee records together, reading the sheet in a single call. Most of the remaining time is Google's own handling of the request, typically 0.5–2 seconds, and a little longer for the first request after the script has been idle.
