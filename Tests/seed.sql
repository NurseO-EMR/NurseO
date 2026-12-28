-- Test data for the throwaway database, never a real one. Medications and report fields come from NurseO/prisma.
INSERT INTO Course (id, name) VALUES (1, 'NURS 101'), (2, 'NURS 202');
-- 14 is the location the case study page uses
INSERT INTO Location (id, building, station) VALUES (14, 'Sim Building', 'Station 1'), (15, 'Annex', 'Station 2');
INSERT INTO Course_Location_Information (course_id, location_id) VALUES (1, 14);
INSERT INTO User (id, name, email, role) VALUES
    ('admin1', 'Ada Admin', 'ada@example.test', 'sim'),
    ('student1', 'Stu One', 'one@example.test', NULL),
    ('student2', 'Stu Two', 'two@example.test', NULL);

-- John has a bit of everything, Mary and Omar are for the hidden date formats
INSERT INTO Patient (id, name, dob, age, gender, height, weight, course_id, template, patient_bar_code, time_hour, time_minute, code, diagnosis, chief_complaint) VALUES
    (1, 'John Smith', '1985-04-14', '39', 'male', '5 11', '180 lbs', 1, 1, '1001', 8, 5, 'DNR', 'Pneumonia', 'Short of breath'),
    (2, 'Mary Jones', '06/20/xxxx', '34', 'female', '5 5', '140 lbs', 1, 1, '1002', 9, 0, 'Full Code', '', ''),
    (3, 'Omar Diaz', 'xx/24/xxxx', '61', 'male', '5 9', '170 lbs', 2, 1, '1003', 14, 30, 'Full Code', '', '');
INSERT INTO Patient (id, name, dob, age, gender, height, weight, course_id, template, patient_bar_code, time_hour, time_minute, student_id, studentUID, startDateTime) VALUES
    (4, 'John Smith', '1985-04-14', '39', 'male', '5 11', '180 lbs', 1, 0, '1001', 8, 5, 'casestudy', 'student1', NOW()),
    (5, 'Mary Jones', '06/20/xxxx', '34', 'female', '5 5', '140 lbs', 1, 0, '1002', 9, 0, 'casestudy', 'student2', NOW());
INSERT INTO Allergy (name, reaction, patient_id) VALUES ('Penicillin', 'Rash', 1), ('Penicillin', 'Rash', 4);
INSERT INTO Flag (name, reason, patient_id) VALUES ('Fall risk', 'Dizzy', 1);
INSERT INTO Social_History (history, patient_id) VALUES ('Smoker', 1);
INSERT INTO Medical_History (date, title, notes, patient_id) VALUES ('2019-02-03', 'Asthma', 'Mild', 1);
INSERT INTO Med_Order (patient_id, med_id, concentration, route, frequency, routine, notes, order_kind, order_type, order_index) VALUES
    (1, 17, '5 mg', 'PO', 'once', 'NOW', '', 'med', 'Admission', 0), (1, 18, '9 mg', 'PO', 'once', 'NOW', '', 'med', 'Standing', 1);
INSERT INTO Custom_Order (patient_id, order_kind, order_type, time, order_text, order_index) VALUES
    (1, 'lab', 'Admission', '08:00', '<p>CBC</p>', 0), (1, 'custom', 'Provider', '09:00', '<p>Walk twice a day</p>', 1), (1, 'custom', 'Provider', '10:00', '<p>Low salt diet</p>', 2);
INSERT INTO Student_Report (patient_id, set_name, field_name, time, value, date, report_type) VALUES
    (1, 'Initial Vitals', 'Temp', '08:00', '36.6', '', 'studentVitalsReport'), (4, 'Initial Vitals', 'Temp', '08:00', '38.1', '', 'studentVitalsReport');
INSERT INTO Medication_Location_Information (med_id, location_id, drawer, slot, barcode, dose, type) VALUES
    (17, 14, 'A1', '1', '5001', '5 mg', 'tablet'), (18, 14, 'A2', '3', '5002', '9 mg', 'tablet'), (20, 14, 'A3', '2', '5003', '5 mg', 'tablet');
INSERT INTO Log (userUID, activity, timestamp) VALUES ('student1', 'Added order aspirin', UTC_TIMESTAMP()), ('student2', 'Added order CBC', UTC_TIMESTAMP());
