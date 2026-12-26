# What to test

Add a line here when you add a feature. Keep it to what should happen, the agent works out the clicks.

## Pages

Paths for `./browser.sh open`:

- **Admin:** `nurseo_admin`, `nurseo_admin/patient/create`, `nurseo_admin/patient/view`, `nurseo_admin/patient/edit/1`, `nurseo_admin/meds`, `nurseo_admin/meds/view`, `nurseo_admin/meds/edit/17`, `nurseo_admin/courses`, `nurseo_admin/courses/create`, `nurseo_admin/locations`, `nurseo_admin/locations/create`, `nurseo_admin/admins`, `nurseo_admin/studentTracker`, `nurseo_admin/liveMonitor`, `nurseo_admin/preview/4`, `nurseo_admin/login`
- **EMR (students):** `nurseo_emr?location=14`
- **Medication cart:** `nurseo_med?location=14`
- **Case study:** `casestudy`

## Test data

- Template patients: John Smith (id 1, barcode 1001, has some of everything), Mary Jones (id 2, 1002, hidden birth year), Omar Diaz (id 3, 1003, hidden birth month and year, in NURS 202).
- Students Stu One and Stu Two each have a chart (patients 4 and 5).
- NURS 101 is taught at location 14 (Sim Building, Station 1). NURS 202 has no location, so its patients can't be opened by students there.

## Admin: patients

- **Create a patient through all 11 steps**, adding at least one item in each. Nothing is saved and no "patient added" appears until step 2 is done. At the end everything you typed is saved, once.
- **Edit John Smith.** Change something in several steps, go home, open him again from the list with the links (not `open`). Your changes show, and nothing else changed.
- **Date of birth** stays the same for John, Mary and Omar when you click through steps 1 and 2, and when you jump straight to step 2 with the round icons.
- **Steps:** Next, Previous and the round icons go where you expect, and don't lose what you added.
- **Orders:** add, edit, reorder and delete medication orders and custom orders. Add administration times to a medication order.
- **Charting:** enter values at two times, save, switch tabs, come back, reopen the patient. Values stay under the right time.
- **Save fails** (`break updatePatient`, or `break addPatient` while creating): the app says so and doesn't claim success.
- **List:** search, then delete a patient.

## Admin: everything else

- **Medications:** create one with a location, create one that needs a narcotic count, edit names and locations, delete an unused one, try to delete one that is in use. What the message says matches what happened.
- **Courses and locations:** create, rename, delete. Add a course to a location and remove it. Deleting one that is in use is refused with a clear message.
- **Student tracker:** both student charts are listed. Open a chart: it shows that student's data. Reset one.
- **Live monitor:** choose students, open the monitor, wait 6 seconds for activity, choose one student, mark activity as reviewed.
- **Menus:** every link in the top menu and on the home page leads to the right page.

## Students

- **EMR:** sign in with any made-up badge number, then patient barcode 1001. The banner and dashboard match John's data. Go through every item of the side menu. Submit vitals, add a note, change the chief complaint, and give a medication (barcode 5001). A dose is always recorded at the patient's fixed sim time, 08:05 for John. All of it shows up afterwards, and the template patient in Admin is unchanged.
- **Come back:** sign in again with the same badge and patient. The earlier work is still there.
- **Wrong input:** a patient barcode as the badge, an unknown patient barcode, and an empty badge each give a clear message.
- **Anonymous sign in** works and starts from a clean patient.
- **Medication cart:** pick John Smith. His medication orders show, with their drawer.

## Not a bug

The broken logo in the EMR, and its 404: `logo.png` is not in git, so it is missing in a fresh checkout.

## Can't be tested here

Signing in with Google and who may see what: the test copy runs with sign in turned off.
