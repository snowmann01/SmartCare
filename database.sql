-- This script sets up the final database schema for the SmartCare project.
-- It includes tables for patients, doctors, appointments, and medical records
-- to support the AI prediction feature.

-- Table 1: Patients
CREATE TABLE patients (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    age INT NOT NULL,
    last_visit_date DATE,
    -- risk_level updated by the AI service
    risk_level VARCHAR(50) DEFAULT 'Stable', 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Table 2: Doctors
CREATE TABLE doctors (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    specialization VARCHAR(255)
);

-- Table 3: Appointments
CREATE TABLE appointments (
    id SERIAL PRIMARY KEY,
    patient_id INT NOT NULL,
    doctor_id INT NOT NULL,
    appointment_date DATE NOT NULL,
    appointment_time TIME NOT NULL,
    status VARCHAR(50) DEFAULT 'Scheduled',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraints for relational integrity
    CONSTRAINT fk_patient
        FOREIGN KEY(patient_id) 
        REFERENCES patients(id)
        ON DELETE CASCADE,
    
    CONSTRAINT fk_doctor
        FOREIGN KEY(doctor_id) 
        REFERENCES doctors(id)
        ON DELETE SET NULL
);

-- Table 4: Medical Records (for AI Data Storage - NEW)
CREATE TABLE medical_records (
    id SERIAL PRIMARY KEY,
    patient_id INT NOT NULL,
    -- Vitals matching the AI model input
    age INT,
    trtbps INT,
    chol INT,
    fbs INT, 
    -- AI Prediction Result
    risk_level VARCHAR(50) DEFAULT 'Pending',
    confidence DECIMAL(5, 4),
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_medical_patient
        FOREIGN KEY(patient_id) 
        REFERENCES patients(id)
        ON DELETE CASCADE
);


-- --- DELETE EXISTING SAMPLE DATA (Run these first if the tables already have data) ---
DELETE FROM medical_records;
DELETE FROM appointments;
DELETE FROM patients;
-- If you restart the database from scratch, this block is optional.

-- --- 1. INSERT PATIENTS (8 Records) ---

-- Note: risk_level will be updated automatically by the /api/records endpoint if used.
-- We set it manually here for demonstration purposes.

INSERT INTO patients (id, name, age, risk_level) VALUES
(101, 'Aditya Sharma', 55, 'High Risk'),       -- High Risk for Demo
(102, 'Riya Verma', 28, 'Stable'),             -- Stable
(103, 'Sanjay Singh', 61, 'High Risk'),        -- High Risk for Demo
(104, 'Priya Kapoor', 45, 'Stable'),
(105, 'Karan Mittal', 33, 'Stable'),
(106, 'Dr. Lavanya Rana', 21, 'Stable'),       -- Using a team member name!
(107, 'Vanshika Aggarwal', 20, 'Low Risk'),     -- Low Risk for Demo
(108, 'Sarthak Jakhmola', 22, 'Stable');

-- Reset the sequence counter to ensure future manual patient additions start after 108
SELECT setval('patients_id_seq', 108, true);


-- --- 2. INSERT MEDICAL RECORDS (Required for High-Risk Dashboard) ---

-- Patient 101: Aditya Sharma (High Risk)
INSERT INTO medical_records (patient_id, age, trtbps, chol, fbs, risk_level, confidence) VALUES
(101, 55, 140, 235, 0, 'High Risk', 0.9250);

-- Patient 103: Sanjay Singh (High Risk)
INSERT INTO medical_records (patient_id, age, trtbps, chol, fbs, risk_level, confidence) VALUES
(103, 61, 160, 280, 1, 'High Risk', 0.8875);

-- Patient 107: Vanshika Aggarwal (Low Risk)
INSERT INTO medical_records (patient_id, age, trtbps, chol, fbs, risk_level, confidence) VALUES
(107, 20, 110, 180, 0, 'Low Risk', 0.9999);

-- Patient 102: Riya Verma (Stable/History)
INSERT INTO medical_records (patient_id, age, trtbps, chol, fbs, risk_level, confidence) VALUES
(102, 28, 118, 190, 0, 'Low Risk', 0.8500);


-- --- 3. INSERT APPOINTMENTS (Required for Appointments Tab and Dashboard Count) ---

-- Get today's date for 'Appointments Today' count
SELECT CURRENT_DATE INTO temp_date; 
-- Doctor IDs: 1 = Dr. Sharma (Cardiology), 2 = Dr. Gupta (General Medicine)

INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, status) VALUES
-- Appointment 1: Today, Dr. Sharma (Counts for 'Appointments Today' stat)
(101, 1, CURRENT_DATE, '10:00:00', 'Scheduled'), 
-- Appointment 2: Today, Dr. Gupta (Counts for 'Appointments Today' stat)
(104, 2, CURRENT_DATE, '11:30:00', 'Scheduled'), 
-- Appointment 3: Future appointment
(105, 1, CURRENT_DATE + interval '3 days', '14:00:00', 'Scheduled'), 
-- Appointment 4: Past appointment (Completed)
(102, 2, CURRENT_DATE - interval '5 days', '09:00:00', 'Completed');

-- --- SAMPLE DOCTOR DATA (Keep this in your file if it's not already there) ---
INSERT INTO doctors (id, name, specialization) VALUES
(1, 'Dr. Sharma', 'Cardiology'),
(2, 'Dr. Gupta', 'General Medicine')
ON CONFLICT (id) DO NOTHING; -- Prevents re-insertion if doctors table is already populated