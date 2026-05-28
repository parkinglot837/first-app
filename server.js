const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3005;
const HOST = '0.0.0.0';

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Ensure data directory and file exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const defaultTasks = [
  {
    id: "1",
    title: "Prepare sermon slide slides & outline",
    category: "church",
    status: "up-next",
    dueDate: "2026-05-31",
    priority: "high",
    description: "Prepare the visual slides and script outline for the Sunday morning youth service.",
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString()
  },
  {
    id: "2",
    title: "Finish quarterly financial audit report",
    category: "work",
    status: "completed",
    dueDate: "2026-05-26",
    priority: "high",
    description: "Reconcile corporate travel accounts and deliver the final report to the VP of Finance.",
    createdAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    completedAt: new Date(Date.now() - 3600000 * 2).toISOString()
  },
  {
    id: "3",
    title: "Organize weekend board game night",
    category: "friends",
    status: "up-next",
    dueDate: "2026-05-30",
    priority: "medium",
    description: "Message the group chat to confirm who is bringing snacks and set up the table for Settlers of Catan.",
    createdAt: new Date().toISOString()
  },
  {
    id: "4",
    title: "Cancel outdated gym subscription",
    category: "personal",
    status: "cancelled",
    dueDate: null,
    priority: "low",
    description: "Subscription was auto-renewing, decided to switch to home workouts and jogging in the park.",
    createdAt: new Date(Date.now() - 3600000 * 120).toISOString(),
    cancelledAt: new Date(Date.now() - 3600000 * 96).toISOString()
  },
  {
    id: "5",
    title: "Buy fresh groceries & meal prep",
    category: "personal",
    status: "up-next",
    dueDate: "",
    priority: "medium",
    description: "Pick up organic spinach, chicken breast, brown rice, and fresh fruits for the week ahead.",
    createdAt: new Date().toISOString()
  }
];

if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(defaultTasks, null, 2), 'utf8');
}

// Helper to read tasks
function readTasks() {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading tasks file, resetting to defaults:', error);
    return defaultTasks;
  }
}

// Helper to write tasks
function writeTasks(tasks) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('Error writing tasks file:', error);
    return false;
  }
}

// REST API Endpoints

// 1. Get all tasks
app.get('/api/tasks', (req, res) => {
  const tasks = readTasks();
  res.json(tasks);
});

// 2. Create a task
app.post('/api/tasks', (req, res) => {
  const { title, category, dueDate, priority, description } = req.body;
  
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Task title is required' });
  }
  
  const validCategories = ['personal', 'work', 'church', 'friends'];
  if (!category || !validCategories.includes(category)) {
    return res.status(400).json({ error: `Invalid category. Must be one of: ${validCategories.join(', ')}` });
  }

  const tasks = readTasks();
  const newTask = {
    id: Date.now().toString(),
    title: title.trim(),
    category,
    status: 'up-next',
    dueDate: dueDate ? dueDate : null, // Null indicates open-ended
    priority: priority || 'medium',
    description: description ? description.trim() : '',
    createdAt: new Date().toISOString()
  };

  tasks.push(newTask);
  if (writeTasks(tasks)) {
    res.status(201).json(newTask);
  } else {
    res.status(500).json({ error: 'Failed to write task' });
  }
});

// 3. Update a task (CRUD update)
app.put('/api/tasks/:id', (req, res) => {
  const { id } = req.params;
  const { title, category, dueDate, priority, description, status } = req.body;
  
  const tasks = readTasks();
  const taskIndex = tasks.findIndex(t => t.id === id);
  
  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const originalTask = tasks[taskIndex];
  
  // Update fields if provided
  if (title !== undefined) originalTask.title = title.trim();
  if (category !== undefined) {
    const validCategories = ['personal', 'work', 'church', 'friends'];
    if (validCategories.includes(category)) {
      originalTask.category = category;
    }
  }
  
  if (dueDate !== undefined) {
    originalTask.dueDate = dueDate ? dueDate : null;
  }
  
  if (priority !== undefined) {
    originalTask.priority = priority;
  }
  
  if (description !== undefined) {
    originalTask.description = description.trim();
  }
  
  if (status !== undefined) {
    const validStatuses = ['up-next', 'completed', 'cancelled'];
    if (validStatuses.includes(status)) {
      // Manage completion and cancellation timestamps for stats
      if (status === 'completed' && originalTask.status !== 'completed') {
        originalTask.completedAt = new Date().toISOString();
        delete originalTask.cancelledAt;
      } else if (status === 'cancelled' && originalTask.status !== 'cancelled') {
        originalTask.cancelledAt = new Date().toISOString();
        delete originalTask.completedAt;
      } else if (status === 'up-next') {
        delete originalTask.completedAt;
        delete originalTask.cancelledAt;
      }
      originalTask.status = status;
    }
  }

  tasks[taskIndex] = originalTask;
  
  if (writeTasks(tasks)) {
    res.json(originalTask);
  } else {
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// 4. Delete a task (CRUD delete)
app.delete('/api/tasks/:id', (req, res) => {
  const { id } = req.params;
  
  const tasks = readTasks();
  const filteredTasks = tasks.filter(t => t.id !== id);
  
  if (tasks.length === filteredTasks.length) {
    return res.status(404).json({ error: 'Task not found' });
  }
  
  if (writeTasks(filteredTasks)) {
    res.json({ message: 'Task deleted successfully', id });
  } else {
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// Fallback to serving index.html for client-side routing/single page transitions
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start listening
app.listen(PORT, HOST, () => {
  console.log(`Server running successfully on http://${HOST}:${PORT}`);
});
