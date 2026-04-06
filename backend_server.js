// This script is the final backend server, the central hub of the application.
// It connects to the PostgreSQL database and exposes an authenticated API for the frontend.

const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

// --- 1. SERVER AND DATABASE CONFIGURATION ---

const app = express();
const port = 3000;

// Middleware setup
app.use(cors()); // Enable Cross-Origin Resource Sharing
app.use(express.json()); // Allow the server to parse JSON in request bodies

// IMPORTANT: Update these values with your actual PostgreSQL credentials.
const pool = new Pool({
    user: 'postgres',       // e.g., 'postgres'
    host: 'localhost',
    database: 'smartcare',            // your database name
    password: 'postgre@123',
    port: 5432,
});

// --- 2. AUTHENTICATION MIDDLEWARE ---

const DUMMY_TOKEN = 'GEU_DBMS_PROJECT_SECRET_TOKEN'; 

const authenticate = (req, res, next) => {
    // Check for Authorization header (e.g., "Bearer GEU_DBMS_PROJECT_SECRET_TOKEN")
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (token === DUMMY_TOKEN) {
        // Token matches, allow access
        next(); 
    } else {
        // No token or token is wrong
        res.status(401).json({ error: 'Authentication Required: Invalid or missing token.' });
    }
};

// --- APPLY MIDDLEWARE TO SECURE ALL API ROUTES ---
// ⭐️ THIS MUST COME BEFORE ANY ROUTE DEFINITIONS! ⭐️
app.use('/api', authenticate); 


// --- 3. API ENDPOINTS (ALL ROUTES ARE NOW SECURE) ---

// --- PATIENTS CRUD ---

// GET all patients
app.get('/api/patients', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM patients ORDER BY id ASC');
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching patients:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST a new patient (CREATE)
app.post('/api/patients', async (req, res) => {
    const { name, age } = req.body;
    if (!name || !age) {
        return res.status(400).json({ error: 'Name and age are required.' });
    }
    try {
        const result = await pool.query(
            "INSERT INTO patients (name, age) VALUES ($1, $2) RETURNING *",
            [name, age]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error('Error adding patient:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH update a patient by ID (UPDATE)
app.patch('/api/patients/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, age } = req.body; 
        
        let queryParts = [];
        let queryValues = [];
        let paramIndex = 1;

        if (name !== undefined) {
            queryParts.push(`name = $${paramIndex++}`);
            queryValues.push(name);
        }
        if (age !== undefined) {
            queryParts.push(`age = $${paramIndex++}`);
            queryValues.push(age);
        }

        if (queryParts.length === 0) {
            return res.status(400).json({ error: 'No fields provided for update.' });
        }
        
        queryValues.push(id); 

        const updateQuery = `
            UPDATE patients 
            SET ${queryParts.join(', ')} 
            WHERE id = $${paramIndex} 
            RETURNING *`;

        const result = await pool.query(updateQuery, queryValues);
        
        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Patient not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        console.error('Error updating patient:', err.message);
        res.status(500).send('Server error');
    }
});


// DELETE a patient by ID (DELETE)
app.delete('/api/patients/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const deleteOp = await pool.query("DELETE FROM patients WHERE id = $1 RETURNING *", [id]);
        
        if (deleteOp.rowCount === 0) {
            return res.status(404).json({ error: "Patient not found" });
        }
        res.json({ message: "Patient deleted successfully" });
    } catch (err) {
        console.error('Error deleting patient:', err.message);
        res.status(500).send('Server error');
    }
});


// --- APPOINTMENTS ---

// GET all appointments with patient and doctor names (READ)
app.get('/api/appointments', async (req, res) => {
    try {
        const appointmentsQuery = `
            SELECT 
                a.id,
                a.appointment_date,
                a.appointment_time,
                p.name AS patient_name,
                d.name AS doctor_name,
                d.specialization
            FROM appointments a
            JOIN patients p ON a.patient_id = p.id
            JOIN doctors d ON a.doctor_id = d.id
            ORDER BY a.appointment_date, a.appointment_time ASC;
        `;
        const result = await pool.query(appointmentsQuery);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching appointments:', err.message);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST a new appointment with ACID Transactional Guarantee (CREATE)
app.post('/api/appointments', async (req, res) => {
    const client = await pool.connect(); 
    try {
        const { patient_id, doctor_id, appointment_date, appointment_time } = req.body;
        
        await client.query('BEGIN');
        
        const queryText = 'INSERT INTO appointments(patient_id, doctor_id, appointment_date, appointment_time) VALUES($1, $2, $3, $4) RETURNING *';
        const newAppointment = await client.query(queryText, [patient_id, doctor_id, appointment_date, appointment_time]);
        
        await client.query('COMMIT');
        
        res.status(201).json(newAppointment.rows[0]);

    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Error booking appointment (Transaction rolled back):', err.message);
        
        if (err.code === '23503') { 
            return res.status(404).json({ error: 'Patient or Doctor ID not found. Transaction failed.' });
        }
        res.status(500).send('Server error during transaction');
    } finally {
        client.release();
    }
});


// --- AI INTEGRATION (MEDICAL RECORDS) ---

// POST a new medical record (vitals + AI prediction result)
app.post('/api/records', async (req, res) => {
    const { patient_id, age, trtbps, chol, fbs, risk_level, confidence } = req.body;
    
    if (!patient_id || !risk_level || confidence === undefined) {
        return res.status(400).json({ error: 'Missing required record fields.' });
    }
    
    try {
        const queryText = `
            INSERT INTO medical_records (patient_id, age, trtbps, chol, fbs, risk_level, confidence) 
            VALUES ($1, $2, $3, $4, $5, $6, $7) 
            RETURNING *`;
            
        const result = await pool.query(queryText, [patient_id, age, trtbps, chol, fbs, risk_level, confidence]);
        
        // Update the main patients table's risk_level for dashboard quick display
        await pool.query("UPDATE patients SET risk_level = $1 WHERE id = $2", [risk_level, patient_id]);
        
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23503') { 
            return res.status(404).json({ error: 'Patient ID not found.' });
        }
        console.error('Error adding medical record:', err.message);
        res.status(500).send('Server error');
    }
}); 

// GET /api/analytics endpoint (DASHBOARD READ)
app.get('/api/analytics', async (req, res) => {
    try {
        const analyticsQuery = `
            SELECT
                (SELECT COUNT(*) FROM patients) as total_patients,
                (SELECT COUNT(*) FROM medical_records WHERE risk_level = 'High Risk') as high_risk_count,
                (SELECT COUNT(*) FROM appointments WHERE appointment_date = CURRENT_DATE) as appointments_today,
                
                (SELECT json_agg(p_info)
                 FROM (
                    SELECT 
                        p.name,
                        p.age,
                        mr.trtbps,
                        mr.chol
                    FROM patients p
                    JOIN medical_records mr ON p.id = mr.patient_id
                    WHERE mr.risk_level = 'High Risk'
                   ) p_info
                 ) as high_risk_patients;
        `;
        const result = await pool.query(analyticsQuery);
        res.json(result.rows[0]);
    } catch (err) {
        console.error('Error fetching analytics:', err.message);
        res.status(500).send('Server error');
    }
});


// --- 4. START THE SERVER ---
app.listen(port, () => {
    console.log(`SmartCare backend server running on http://localhost:${port}`);
});