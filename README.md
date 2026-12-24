<a id="readme-top"></a>

<div align="center">
  <img src="NurseO.png" alt="NurseO EMR" width="260">
  <h3>A simple, simulated EMR for nursing education</h3>
</div>

NurseO is a practice electronic medical record (EMR). Instructors build a fictional patient once, and students open that patient's chart, review orders, give medications, and record vitals and assessments, without the complexity of a real hospital system.

> [!WARNING]
> NurseO is a teaching tool. Do not use it for real patient care, and never enter real patient information.

![NurseO student dashboard][product-screenshot]

## Contents

- [What NurseO does](#what-nurseo-does)
- [How the pieces fit together](#how-the-pieces-fit-together)
- [Quick look (no Google account needed)](#quick-look-no-google-account-needed)
- [Full installation](#full-installation)
- [Create your first simulation](#create-your-first-simulation)
- [Getting the most out of NurseO](#getting-the-most-out-of-nurseo)
- [Looking after your installation](#looking-after-your-installation)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License, contact, and thanks](#license-contact-and-thanks)

## What NurseO does

NurseO is one website with several areas:

| Area | Who uses it | What it is for | Address |
| --- | --- | --- | --- |
| **Admin** | Instructors and staff | Build patients, medications, courses, and locations; follow student work | `/nurseo/nurseo_admin` |
| **EMR** | Students | Open a patient's chart and document care | `/nurseo/nurseo_emr` |
| **Med Admin** | Students | A simulated medication cart: find which drawer and slot a medication is in | `/nurseo/nurseo_med` |
| **Case Study** | Students | The EMR with Google sign-in, for work outside the lab | `/nurseo/casestudy` |
| **Grad** | Graduate students | The EMR plus writing medication, lab, and imaging orders | `/nurseo/grad` |

Case Study and Grad need [extra setup](#case-study-and-grad).

**Students can:**

- View the diagnosis, history, allergies, flags, immunizations, and orders
- Give medications by scanning or typing a barcode, and see them on the medication administration record (MAR)
- Record vitals, head-to-toe assessments, and intake/output
- View lab and imaging documents
- Switch to a red-green color vision or monochrome theme

**Instructors can:**

- Reuse one patient template for a whole class
- Limit patients to certain courses and lab stations
- See the charts of students who used Case Study or Grad, and reset them (**Student Tracker**)
- Watch the activity of students signed in with Google as it happens (**Live Monitor**)

**Before you choose NurseO:** it is free and open source, so you can change it to fit your program. There is no official support channel, so someone at your school needs to be comfortable maintaining it.

## How the pieces fit together

Four terms explain most of NurseO:

- **Location**: a physical spot, such as a bed or station in your lab. Each has an ID number.
- **Course**: a class, such as "NSG 101". You assign courses to locations.
- **Template patient**: the original patient you build. It belongs to one course and has a barcode for its armband.
- **Student copy**: the student's own version of the template. Their charting never changes the original.

A patient can be opened at a location only if the patient's course is assigned to that location. If a student sees "Patient Not Found", check this first.

### Is student work saved?

It depends on how the student signs in:

| Sign-in | What happens |
| --- | --- |
| **Anonymous** | Nothing is saved. Good for quick practice. |
| **Badge number** | Work is saved to the badge. Using the same badge reopens the same chart; a new badge gets a fresh copy. |
| **Google (Case Study or Grad)** | Work is saved to the student's Google account. Signing in again reopens the same chart. |

Badge numbers have no password, so anyone who enters a student's badge number can open that student's chart.

## Quick look (no Google account needed)

Use this to try NurseO on your own computer. You need:

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows or Mac) or Docker Engine with Compose (Linux), running. Docker runs NurseO and its database without separate installs.
- [Git](https://git-scm.com/downloads), to download NurseO.
- An internet connection. The first start takes several minutes.

> [!CAUTION]
> This mode turns off the admin login: anyone who can reach the site is an admin. Use it only on your own computer, never on a shared server.

1. Open a terminal (PowerShell on Windows, Terminal on Mac or Linux) and download NurseO:

   ```sh
   git clone https://github.com/NurseO-EMR/NurseO.git
   cd NurseO
   ```

2. Copy the settings file and the logo. The logo appears in the chart, and you can replace `logo.png` with your school's:

   ```sh
   cp .env.example .env
   cp NurseO.png logo.png
   ```

3. Open `.env` in a text editor and fill in these three lines. For the first, use any long random text (40 or more letters and numbers):

   ```env
   NEXTAUTH_SECRET="replace-with-long-random-text"
   Google_CLIENT_ID="not-set"
   Google_CLIENT_SECRET="not-set"
   ```

4. In the same folder, create a file named `docker-compose.override.yml` containing:

   ```yaml
   services:
     nurseo:
       environment:
         - TEST_ENV=true
   ```

5. Start NurseO:

   ```sh
   docker compose up -d --build
   ```

6. Open <http://localhost:3000/nurseo/nurseo_admin>. You should see the admin home page.

The full address matters: `http://localhost:3000` alone shows a "not found" page.

Next, [create your first simulation](#create-your-first-simulation).

## Full installation

Use this for a real class. Follow steps 1 and 2 of the [quick look](#quick-look-no-google-account-needed), then continue here. If you did the whole quick look, delete `docker-compose.override.yml` to turn the admin login back on.

For a shared server, involve your IT team. You will need a web address with HTTPS, backups, and a firewall.

### 1. Set up Google sign-in

Admins sign in with Google, so NurseO needs its own Google credentials.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Set up the OAuth consent screen when asked.
3. Create a credential of type **OAuth client ID**, with application type **Web application**.
4. Under **Authorized redirect URIs**, add this address exactly:

   ```text
   http://localhost:3000/nurseo/api/auth/callback/google
   ```

   On a server, replace `http://localhost:3000` with your own address, such as `https://nurseo.example.edu`.
5. Copy the client ID and client secret for the next step.

### 2. Fill in the settings

Open `.env` and set:

| Setting | What to enter |
| --- | --- |
| `NEXTAUTH_SECRET` | Long random text. `openssl rand -base64 32` makes one on Mac or Linux. **NurseO will not work if this is empty.** |
| `Google_CLIENT_ID`, `Google_CLIENT_SECRET` | The values from step 1 |
| `DATABASE_ROOT_PASSWORD` | A strong password of letters and numbers |
| `DATABASE_URL` | Replace `notSecureChangeMe` with the same password |
| `NEXT_PUBLIC_domain` | The address people will use, such as `https://nurseo.example.edu`. Keep `http://localhost:3000` if you only use this computer. |
| `NEXTAUTH_URL` | The same address followed by `/nurseo/api/auth` |

Leave `NEXT_PUBLIC_basePath` as `nurseo`; some pages depend on it.

Choose the database password before the first start. Changing it in `.env` later does not change it in the database.

### 3. Start NurseO

```sh
docker compose up -d --build
```

Run this same command whenever you change `.env`.

### 4. Make yourself an admin

New accounts have no admin access, so the first admin is added by hand:

1. Open `http://localhost:3000/nurseo/nurseo_admin` (or your own address) and sign in with Google. You will see "You are not authorized". That is expected, and it creates your account.
2. Run this command, using your database password and Google email:

   ```sh
   docker compose exec db mariadb -uroot -pYOUR_PASSWORD NurseO -e "UPDATE User SET role='sim' WHERE email='you@example.edu';"
   ```

   There is no space between `-p` and the password.
3. Open the admin address again.

Repeat this for each additional admin. The **Admins** page lists accounts but cannot change them.

## Create your first simulation

A new installation includes about 80 medications and ready-made vitals, assessment, and intake/output forms. It has no patients, courses, or locations. This walkthrough takes you from empty to a working chart.

1. **Create a location.** On the admin home page, choose **Create a new location**. Example: building `Simulation Center`, station `Station 1`.
2. **Create a course.** Choose **Create a new course**. Example: `NSG 101`.
3. **Connect them.** Choose **View/delete locations**, then **Edit Courses** beside your location, and add the course. Note the location's **Id**; it is `1` on a new installation.
4. **Give a medication a place.** Choose **Add location to medication**, pick `ibuprofen`, and enter your station, drawer `A1`, slot `1`, concentration `200 mg`, type `tablet`, and barcode `5001`.
5. **Create a patient.** Choose **Create Patient** and work through the steps. Only the first two are required. This fictional patient works well:

   | Field | Example |
   | --- | --- |
   | Name | `Jordan Sample` |
   | Date of birth | `1985-04-14` |
   | Height / weight | `5' 9"` / `165 lb` |
   | Barcode | `1001` |
   | Age | `41 years old` |
   | SimTime (the time of day in the scenario) | `10:00` |
   | Course | `NSG 101` |
   | Allergy | `Penicillin`, reaction `Rash` |
   | Medication order | `ibuprofen`, prescribed dose `200 mg`, route `PO`, and any **Order Type** (required, although the form says optional) |

   For allergies, orders, and other lists, add the item to the list before pressing **Next**. NurseO saves each time you press **Next**.
6. **Open the chart as a student.** Go to <http://localhost:3000/nurseo/nurseo_emr?location=1>. The number at the end is the location's Id. Sign in anonymously, then enter patient number `1001`.
7. **Give the medication.** Choose **Administer Medications**, enter `5001`, and record a dose. It then appears on the MAR.
8. **Try the medication cart.** Go to <http://localhost:3000/nurseo/nurseo_med?location=1>, select the patient, and locate the ibuprofen.

## Getting the most out of NurseO

- **Set up each lab computer once.** Open the EMR with `?location=` and that station's Id. The browser remembers it, so bookmark the plain address afterward.
- **Print barcodes.** Put the patient's barcode on an armband and medication barcodes on simulated packages. Most USB scanners act like a keyboard, so they work without setup. Typing the number also works.
- **Do not reuse a patient's barcode as a student badge number.** NurseO rejects it at sign-in.
- **Add lab and imaging results as PDFs.** Upload the PDF to Google Drive, share it so students can view it, and paste its link into **Labs URL** or **Imaging URL**. The link should end in `/view` or `/preview`.
- **Hide the birth year.** The **Date Format** option can show `01/24/xxxx`, so the scenario does not go out of date.
- **Test as a student.** Before class, open each patient anonymously at the station where it will be used.

### Case Study and Grad

These two areas have extra requirements:

- They always use the location with Id `14`. That location must exist and have your courses assigned to it.
- Students need Google sign-in, so complete the [full installation](#full-installation).
- Diagnosis search in Grad uses ICD-10 codes, which are not included. Load them into the `ICD_10` table (columns `code` and `description`) from the [CDC's ICD-10-CM files](https://www.cdc.gov/nchs/icd/icd-10-cm/files.html).

## Looking after your installation

> [!CAUTION]
> Never run `docker compose down -v` on a real installation: the `-v` **permanently deletes the database**. Plain `docker compose down` keeps it.
>
> **Upgrading from a version before 3.9.0?** Back up the database *before* updating. Version 3.9.0 stores data in a new place, so NurseO starts with an empty database until you [restore your backup](#restore-a-backup).

| Task | Command |
| --- | --- |
| Stop NurseO | `docker compose stop` |
| Start it again | `docker compose start` |
| See error messages | `docker compose logs nurseo` |
| Check what is running | `docker compose ps` |

**Back up the database:**

```sh
docker compose exec db sh -c 'mariadb-dump -uroot -p$MARIADB_ROOT_PASSWORD NurseO > /tmp/backup.sql'
docker compose cp db:/tmp/backup.sql ./backup.sql
```

Keep `backup.sql` somewhere safe. It can contain student names, emails, and sign-in data.

<a id="restore-a-backup"></a>
**Restore a backup.** This replaces what is in the current database:

```sh
docker compose cp ./backup.sql db:/tmp/backup.sql
docker compose exec db sh -c 'mariadb -uroot -p$MARIADB_ROOT_PASSWORD NurseO < /tmp/backup.sql'
```

**Update NurseO:** back up first, then run `git pull` and `docker compose up -d --build`. Database changes are not applied automatically, so check what changed before updating a live class.

**On a shared server:**

- The setup includes phpMyAdmin, a database management page, on port `9090`. Block that port from students and the internet.
- Student pages can be used without a password. Keep NurseO on your school's network where possible.
- Use HTTPS. Google sign-in needs it on any address other than `localhost`.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| "Not found" at `localhost:3000` | Use the full address, such as `/nurseo/nurseo_admin`. |
| Pages show a server error | Run `docker compose logs nurseo`. "Invalid environment variables" names the setting missing from `.env`. |
| Google says `redirect_uri_mismatch` | The redirect URI in Google must match your address exactly, including `http` or `https`. |
| "You are not authorized" | [Make the account an admin](#4-make-yourself-an-admin). |
| Works on the server, but not on other computers | `NEXT_PUBLIC_domain` is probably still `localhost`. Set it and `NEXTAUTH_URL` to the real address, then run `docker compose up -d --build`. |
| "Patient Not Found" | Check the patient's barcode, the location Id in the address, and that the patient's course is assigned to that location. |
| Medication not found when scanning | The medication needs a barcode at this location. See step 4 of the walkthrough. |
| The logo is missing, or `logo.png` is a folder | Docker creates a folder if the file was missing at first start. Run `docker compose stop nurseo`, delete the folder, copy your logo to `logo.png`, then run `docker compose up -d --force-recreate nurseo`. |
| Port already in use | Another program is using port `3000` or `9090`. Close it, or change the first number under `ports` in `docker-compose.yml`. If you change `3000`, update the addresses in `.env` too. |

Still stuck? [Open an issue](https://github.com/NurseO-EMR/NurseO/issues) with what you did, what you saw, and the output of `docker compose logs nurseo`. Remove any passwords or student information first.

## Contributing

Bug reports, ideas, and documentation fixes are welcome, including from people who do not write code. [Open an issue](https://github.com/NurseO-EMR/NurseO/issues) to start.

To contribute code:

1. Fork the project and create a branch (`git checkout -b feature/my-change`).
2. Commit your changes and push the branch.
3. Open a pull request.

NurseO is built with [Next.js](https://nextjs.org), [tRPC](https://trpc.io), [Prisma](https://www.prisma.io), [Tailwind CSS](https://tailwindcss.com), and [MariaDB](https://mariadb.org). The application code is in the [`NurseO`](NurseO) folder. If you change `schema.prisma`, update `NurseO/prisma/generated.sql` too, because new installations are created from it.

## License, contact, and thanks

NurseO is free to use and modify under the [MIT License](LICENSE).

Created by Mohammed Alkhafaji. For questions, please use [GitHub issues](https://github.com/NurseO-EMR/NurseO/issues).

NurseO would not have been possible without the support of many faculty and staff in the Department of Nursing at Miami University.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

[product-screenshot]: docs/images/homescreen.png
