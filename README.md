# La Casa De Los Trucos — Payroll

Weekly pay calculator (hours, overtime, bonus, Social Security, Medicare, 15-T withholding), pay stubs, employee records, accounting and year-to-date reports. Works on a computer, installs on a phone like an app, and runs on the **rabbit r1**. Cloud sync (Firebase) keeps every device the same.

Setup and update steps: **"Salary Calculator – Cloud Sync Setup Guide"** (Parts 1–11).

## Sections
- **Payroll** — pick an employee, enter the week's hours, Calculate. The pay details and the pay stub appear right away.
- **Pay stubs** — every saved pay entry has a pay stub with year-to-date totals. Pick a week (or all weeks) and an employee, then **Print**, save a **PDF**, or **Email** one or many at once. The list shows which stubs were already emailed.
- **Employees** — pick an employee: pay history (tap a week to open its stub), then **Edit employee** (fold-out, renaming moves their pay history too), **Add new employee** (fold-out) and **Show / hide employees**.
- **Reports** — accounting totals and year-to-date totals with a chart.
- **Settings** — cloud sync, email, program logins, backups, Excel export, install the app.

## Email pay stubs from Gmail
Stubs are sent from **your own Gmail** with the PDF attached, through Google's official Gmail API. The program only gets permission to *send* email; it can't read your mailbox. Nothing is uploaded anywhere else. Setup: guide Part 11, then put the Client ID in `firebase-config.js` (`window.GMAIL_CLIENT_ID`). Without it, Print and PDF still work.

## Install on a phone
Open the site in Chrome (Android) or Safari (iPhone) and use **Add to Home Screen**. The app gets the witch logo as its icon and opens full screen. It also opens offline (the data is on the device and syncs when back online).

## Files
```
index.html                 layout (pages, menus, windows)
css/app.css                design
js/shell.js                pages, menus, results panel, install, offline
js/paystubs.js             pay stubs: screen, print, PDF, Gmail, Pay stubs page
js/employees.js            Employees page: edit (with safe rename) and add new
script.js                  calculations, employees, reports, backup (unchanged logic)
extras.js / extras.css     r1 layout, voice input, encrypted backups, first-time setup
cloud-sync.js / .css       Firebase cloud sync
firebase-config.js         your Firebase settings + Gmail Client ID (fill in once; keep yours)
firestore.rules            security rules to paste into Firebase (keep your edited copy)
manifest.webmanifest, sw.js, icons/   phone app, icons and offline support
lib/                       jsPDF 2.5.1 (MIT), SheetJS 0.18.5 (Apache-2.0), Chart.js 4.4.1 (MIT), Firebase JS SDK 10.14.1 (Apache-2.0)
fonts/                     Marcellus and Source Sans 3 (SIL Open Font License)
```
`styles.css` from older versions is no longer used and can be deleted.

## Privacy notes
- Employee SSNs and passwords are never in the code. Pay stubs show only the last 4 digits of the SSN.
- Cloud data is readable only by the e-mails listed in `firestore.rules`. Program-login passwords sync too, so don't reuse your cloud or email password as a program password.
- **Never upload backup `.json` files to GitHub.**
- The old email method (public Uploadcare links) was removed. Stubs are now attached to the email directly.
