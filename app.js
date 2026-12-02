// app.js
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./ProjectSourceCode/src/db');
const validateRegistration = require('./ProjectSourceCode/validateRegistration');
const { rankResidents } = require('./ProjectSourceCode/scoreboard');

const app = express();

// Middleware to parse JSON and URL-encoded form data
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('views'));
app.use('/MilestoneSubmissions', express.static('MilestoneSubmissions'));

// GET / - Basic landing or health check route
app.get('/', (req, res) => {
  res.status(200).send('Server is running');
});

// POST /register - User registration route
app.post('/register', async (req, res) => {
  const { username, password } = req.body;

  // 1. Input Validation
  const validation = validateRegistration({ username, password });
  if (!validation.valid) {
    return res.status(400).json({ error: validation.message });
  }

  try {
    // 2. Hash Password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 3. Database Insertion (using pg-promise)
    const query = 'INSERT INTO users (username, password) VALUES ($1, $2);';
    await db.none(query, [username, hashedPassword]);

    // 4. Success Response
    return res.status(200).json({ message: 'User registered successfully' });
  } catch (err) {
    console.error('Database Error:', err);
    return res.status(400).json({ error: 'Failed to register user. Username may already exist.' });
  }
});

// GET /tasks - Retrieve all chores
app.get('/tasks', async (req, res) => {
  try {
    const tasks = await db.any(`
      SELECT
        id,
        name,
        assignee,
        due_date AS "dueDate",
        points,
        status
      FROM tasks
      ORDER BY id DESC;
    `);

    res.status(200).json(tasks);
  } catch (err) {
    console.error('Error retrieving tasks:', err);
    res.status(500).json({ error: 'Failed to retrieve tasks' });
  }
});

// POST /tasks - Create a new chore
app.post('/tasks', async (req, res) => {
  const { name, assignee, dueDate, points } = req.body;

  if (!name || !assignee || !dueDate || points === undefined) {
    return res.status(400).json({ error: 'Please provide all required task fields' });
  }

  try {
    const task = await db.one(`
      INSERT INTO tasks (name, assignee, due_date, points)
      VALUES ($1, $2, $3, $4)
      RETURNING
        id,
        name,
        assignee,
        due_date AS "dueDate",
        points,
        status;
    `, [name, assignee, dueDate, points]);

    res.status(201).json(task);
  } catch (err) {
    console.error('Error creating task:', err);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// PATCH /tasks/:id - Update a chore's status
app.patch('/tasks/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['todo', 'completed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid task status' });
  }

  try {
    const task = await db.oneOrNone(`
      UPDATE tasks
      SET status = $1
      WHERE id = $2
      RETURNING
        id,
        name,
        assignee,
        due_date AS "dueDate",
        points,
        status;
    `, [status, id]);

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    res.status(200).json(task);
  } catch (err) {
    console.error('Error updating task:', err);
    res.status(500).json({ error: 'Failed to update task' });
  }
});
// DELETE /tasks/:id - Delete a chore
app.delete('/tasks/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await db.result(
      'DELETE FROM tasks WHERE id = $1',
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }

    res.status(200).json({ message: 'Task deleted successfully' });

  } catch (err) {
    console.error('Error deleting task:', err);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// GET /api/scoreboard - Total points from completed chores, highest first
app.get('/api/scoreboard', async (req, res) => {
  try {
    const rows = await db.any(`
      SELECT
        assignee AS name,
        COALESCE(SUM(points) FILTER (WHERE status = 'completed'), 0)::int AS points
      FROM tasks
      GROUP BY assignee;
    `);
    res.status(200).json(rankResidents(rows));
  } catch (err) {
    console.error('Error retrieving scoreboard:', err);
    res.status(500).json({ error: 'Failed to retrieve scoreboard' });
  }
});

app.get('/points/:username', async (req, res) => {
    try {
        const username = req.params.username;

        const result = await db.one(`
            SELECT COALESCE(SUM(points), 0) AS total_points
            FROM tasks
            WHERE assignee = $1
            AND status = 'completed'
        `, [username]);

        res.json(result);

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Could not retrieve points' });
    }
});

// Export app for Mocha/Chai-HTTP testing (do NOT call app.listen here)
module.exports = app;