// -----------------------------------------
// STATE MANAGEMENT & CONSTANTS
// -----------------------------------------
let allTasks = [];
let activePage = 'workspace';

// -----------------------------------------
// INITIALIZATION & EVENT LISTENERS
// -----------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  // Load tasks from API
  fetchTasks();
  
  // Set default due dates to tomorrow
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];
  
  const dueDateInput = document.getElementById('task-due');
  if (dueDateInput) {
    dueDateInput.value = tomorrowStr;
    dueDateInput.min = new Date().toISOString().split('T')[0];
  }

  // Set up live clock
  initLiveClock();
  
  // Clean close on ESC key for modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeEditModal();
    }
  });
});

// Live clock in top right
function initLiveClock() {
  const clockEl = document.getElementById('live-clock');
  const updateClock = () => {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  };
  updateClock();
  setInterval(updateClock, 1000);
}

// Switch between Workspace and History pages
function switchPage(pageId) {
  activePage = pageId;
  
  // Update nav buttons active state
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById(`nav-${pageId}`).classList.add('active');
  
  // Update visible pages
  document.querySelectorAll('.app-page').forEach(page => page.classList.remove('active'));
  document.getElementById(`page-${pageId}`).classList.add('active');
  
  // Re-fetch/render context based on page
  if (pageId === 'workspace') {
    renderActiveTasks();
  } else {
    renderHistoryTasks();
    renderMetrics();
  }
}

// -----------------------------------------
// API INTERACTIONS (CRUD OPERATIONS)
// -----------------------------------------

// Read (GET all tasks)
async function fetchTasks() {
  try {
    const response = await fetch('/api/tasks');
    if (!response.ok) throw new Error('Network response was not ok');
    allTasks = await response.json();
    
    // Render current view
    if (activePage === 'workspace') {
      renderActiveTasks();
    } else {
      renderHistoryTasks();
      renderMetrics();
    }
    updateActiveCount();
  } catch (error) {
    console.error('Failed to load tasks:', error);
    showToast('Failed to connect to task database. Working in offline mode.', 'error');
  }
}

// Create (POST task)
async function handleAddTask(event) {
  event.preventDefault();
  
  const titleInput = document.getElementById('task-title');
  const descInput = document.getElementById('task-desc');
  const categoryRadio = document.querySelector('input[name="category"]:checked');
  const openEndedCheckbox = document.getElementById('task-openended');
  const dueDateInput = document.getElementById('task-due');
  const priorityRadio = document.querySelector('input[name="priority"]:checked');

  const newTaskData = {
    title: titleInput.value.trim(),
    description: descInput.value.trim(),
    category: categoryRadio.value,
    dueDate: openEndedCheckbox.checked ? null : dueDateInput.value,
    priority: priorityRadio.value
  };

  try {
    const response = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTaskData)
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to create task');
    }

    const createdTask = await response.json();
    
    // Insert locally and sort
    allTasks.push(createdTask);
    renderActiveTasks();
    updateActiveCount();
    
    // Reset form beautifully
    titleInput.value = '';
    descInput.value = '';
    openEndedCheckbox.checked = false;
    toggleDueDate(openEndedCheckbox);
    
    // Reset date to tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dueDateInput.value = tomorrow.toISOString().split('T')[0];
    
    // Set priority and category back to default
    document.getElementById('prio-medium').checked = true;
    document.getElementById('cat-personal').checked = true;

    showToast(`Task "${createdTask.title}" added to Workspace!`, 'success');
  } catch (error) {
    console.error('Error adding task:', error);
    showToast(error.message, 'error');
  }
}

// Update Status (Complete / Cancel / Restore - CRUD Updates)
async function updateTaskStatus(id, newStatus) {
  try {
    const response = await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });

    if (!response.ok) throw new Error('Failed to update task state');
    
    const updatedTask = await response.json();
    
    // Update local state
    const index = allTasks.findIndex(t => t.id === id);
    if (index !== -1) {
      allTasks[index] = updatedTask;
    }
    
    // Re-render
    if (activePage === 'workspace') {
      renderActiveTasks();
    } else {
      renderHistoryTasks();
      renderMetrics();
    }
    updateActiveCount();

    // Custom alerts per state
    if (newStatus === 'completed') {
      showToast('Task completed! Outstanding achievement! 🎉', 'success');
    } else if (newStatus === 'cancelled') {
      showToast('Task marked as cancelled.', 'info');
    } else if (newStatus === 'up-next') {
      showToast('Task restored to Active Workspace.', 'info');
    }
  } catch (error) {
    console.error('Status update error:', error);
    showToast('Failed to update task status.', 'error');
  }
}

// Update Details (Edit Form - CRUD Update)
async function handleUpdateTask(event) {
  event.preventDefault();

  const id = document.getElementById('edit-task-id').value;
  const title = document.getElementById('edit-task-title').value.trim();
  const description = document.getElementById('edit-task-desc').value.trim();
  const category = document.querySelector('input[name="edit-category"]:checked').value;
  const openEnded = document.getElementById('edit-task-openended').checked;
  const dueDate = openEnded ? null : document.getElementById('edit-task-due').value;
  const priority = document.querySelector('input[name="edit-priority"]:checked').value;
  const status = document.getElementById('edit-task-status').value;

  try {
    const response = await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description, category, dueDate, priority, status })
    });

    if (!response.ok) throw new Error('Failed to save task modifications');

    const updatedTask = await response.json();
    
    // Update local state
    const index = allTasks.findIndex(t => t.id === id);
    if (index !== -1) {
      allTasks[index] = updatedTask;
    }

    closeEditModal();
    
    // Refresh display
    if (activePage === 'workspace') {
      renderActiveTasks();
    } else {
      renderHistoryTasks();
      renderMetrics();
    }
    updateActiveCount();

    showToast('Task details successfully updated.', 'success');
  } catch (error) {
    console.error('Update error:', error);
    showToast(error.message, 'error');
  }
}

// Delete (DELETE task - CRUD Delete)
async function deleteTask(id, confirmFirst = false) {
  // Confirm if requested (used in permanent delete scenarios)
  if (confirmFirst) {
    const task = allTasks.find(t => t.id === id);
    if (!confirm(`Are you absolutely sure you want to permanently delete "${task?.title}"? This action is irreversible.`)) {
      return;
    }
  }

  try {
    const response = await fetch(`/api/tasks/${id}`, {
      method: 'DELETE'
    });

    if (!response.ok) throw new Error('Failed to delete task');

    // Remove locally
    allTasks = allTasks.filter(t => t.id !== id);
    
    // Refresh display
    if (activePage === 'workspace') {
      renderActiveTasks();
    } else {
      renderHistoryTasks();
      renderMetrics();
    }
    updateActiveCount();

    showToast('Task permanently deleted from records.', 'info');
  } catch (error) {
    console.error('Delete error:', error);
    showToast('Failed to delete task from server.', 'error');
  }
}

// -----------------------------------------
// FRONTEND RENDERING ENGINE
// -----------------------------------------

// Helper to count active (up-next) tasks in header/badges
function updateActiveCount() {
  const activeCount = allTasks.filter(t => t.status === 'up-next').length;
  const badge = document.getElementById('active-count');
  if (badge) badge.textContent = activeCount;
}

// Page 1: Render active task grid
function renderActiveTasks() {
  const container = document.getElementById('active-tasks-list');
  const searchVal = document.getElementById('workspace-search').value.toLowerCase().trim();
  
  if (!container) return;

  // Filter tasks to only 'up-next' (active) and filter by search
  let activeTasks = allTasks.filter(t => t.status === 'up-next');
  
  if (searchVal) {
    activeTasks = activeTasks.filter(t => 
      t.title.toLowerCase().includes(searchVal) || 
      t.description.toLowerCase().includes(searchVal)
    );
  }

  // Sort active tasks: High priority first, then by due date
  activeTasks.sort((a, b) => {
    const priorityWeight = { high: 3, medium: 2, low: 1 };
    const pDiff = priorityWeight[b.priority] - priorityWeight[a.priority];
    if (pDiff !== 0) return pDiff;
    
    // Sort by due date (items with due dates first, then open-ended)
    if (!a.dueDate && b.dueDate) return 1;
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && !b.dueDate) return 0;
    return new Date(a.dueDate) - new Date(b.dueDate);
  });

  if (activeTasks.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" x2="12" y1="8" y2="12"/>
          <line x1="12" x2="12.01" y1="16" y2="16"/>
        </svg>
        <h3>No active tasks found</h3>
        <p>${searchVal ? 'Try adjusting your search criteria.' : 'Create a task on the left panel to begin your sprint!'}</p>
      </div>
    `;
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];

  container.innerHTML = activeTasks.map(task => {
    // Check if task is overdue
    let isOverdue = false;
    if (task.dueDate && task.dueDate < todayStr) {
      isOverdue = true;
    }

    const formattedDate = task.dueDate 
      ? formatDateString(task.dueDate)
      : 'Open-ended';

    const overdueClass = isOverdue ? 'overdue' : 'completeby';
    const overdueIcon = isOverdue 
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="10"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`;

    return `
      <div class="card glass task-card ${task.category}" id="task-card-${task.id}">
        <div class="task-card-header">
          <span class="task-tag ${task.category}">${task.category}</span>
          <span class="prio-badge ${task.priority}">${task.priority} Priority</span>
        </div>
        
        <h3 class="task-title">${escapeHTML(task.title)}</h3>
        <p class="task-desc">${escapeHTML(task.description || 'No description provided.')}</p>
        
        <div class="task-meta">
          <div class="due-indicator ${task.dueDate ? overdueClass : 'openended'}">
            ${overdueIcon}
            <span>${formattedDate}${isOverdue ? ' (Overdue)' : ''}</span>
          </div>
          
          <div class="task-actions">
            <button class="action-btn complete" onclick="updateTaskStatus('${task.id}', 'completed')" title="Mark as Completed">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </button>
            <button class="action-btn cancel" onclick="updateTaskStatus('${task.id}', 'cancelled')" title="Cancel Task">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/>
              </svg>
            </button>
            <button class="action-btn edit" onclick="openEditModal('${task.id}')" title="Edit Details">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
              </svg>
            </button>
            <button class="action-btn delete" onclick="deleteTask('${task.id}')" title="Remove Task">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Page 2: Render History and Archive
function renderHistoryTasks() {
  const tbody = document.getElementById('history-tasks-tbody');
  const searchVal = document.getElementById('history-search').value.toLowerCase().trim();
  const sortVal = document.getElementById('history-sort').value;
  const filterStatus = document.getElementById('history-filter-status').value;
  const filterCategory = document.getElementById('history-filter-category').value;
  
  if (!tbody) return;

  // Clone local state to filter and sort safely
  let historyTasks = [...allTasks];

  // 1. Apply Status Filter
  if (filterStatus !== 'all') {
    historyTasks = historyTasks.filter(t => t.status === filterStatus);
  }

  // 2. Apply Category Filter
  if (filterCategory !== 'all') {
    historyTasks = historyTasks.filter(t => t.category === filterCategory);
  }

  // 3. Apply Search Filter
  if (searchVal) {
    historyTasks = historyTasks.filter(t => 
      t.title.toLowerCase().includes(searchVal) || 
      t.description.toLowerCase().includes(searchVal)
    );
  }

  // 4. Apply Advanced Sorting Options
  if (sortVal === 'date-newest') {
    historyTasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  } else if (sortVal === 'date-oldest') {
    historyTasks.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  } else if (sortVal === 'category') {
    historyTasks.sort((a, b) => a.category.localeCompare(b.category));
  } else if (sortVal === 'priority') {
    const priorityWeight = { high: 3, medium: 2, low: 1 };
    historyTasks.sort((a, b) => priorityWeight[b.priority] - priorityWeight[a.priority]);
  } else if (sortVal === 'status') {
    // Sort completed first, then cancelled, then up-next
    const statusWeight = { completed: 3, cancelled: 2, 'up-next': 1 };
    historyTasks.sort((a, b) => statusWeight[b.status] - statusWeight[a.status]);
  } else if (sortVal === 'month') {
    // Group/Sort by month. Look at due date first, then creation date if due date is null.
    historyTasks.sort((a, b) => {
      const getCompareDateStr = (task) => {
        if (task.completedAt) return task.completedAt;
        if (task.dueDate) return task.dueDate;
        return task.createdAt;
      };
      return new Date(getCompareDateStr(b)) - new Date(getCompareDateStr(a));
    });
  }

  if (historyTasks.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 3rem; color: var(--text-muted);">
          No historical records match your search or filter configuration.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = historyTasks.map(task => {
    // Render proper status pills
    let statusPill = '';
    if (task.status === 'completed') {
      statusPill = `<span class="status-pill completed"><span class="dot"></span>Completed</span>`;
    } else if (task.status === 'cancelled') {
      statusPill = `<span class="status-pill cancelled"><span class="dot"></span>Cancelled</span>`;
    } else {
      statusPill = `<span class="status-pill up-next"><span class="dot"></span>Active</span>`;
    }

    // Dynamic date output
    let dateContext = '';
    if (task.status === 'completed' && task.completedAt) {
      dateContext = `<div style="font-weight: 500; color: var(--priority-low)">Done: ${formatDateString(task.completedAt.split('T')[0])}</div>`;
    } else if (task.status === 'cancelled' && task.cancelledAt) {
      dateContext = `<div style="color: var(--text-muted)">Ended: ${formatDateString(task.cancelledAt.split('T')[0])}</div>`;
    } else if (task.dueDate) {
      dateContext = `<div style="font-weight: 500;">Due: ${formatDateString(task.dueDate)}</div>`;
    } else {
      dateContext = `<div style="color: var(--text-muted)">Open-ended</div>`;
    }

    // Restore or Delete secondary buttons
    let restoreBtn = '';
    if (task.status !== 'up-next') {
      restoreBtn = `
        <button class="action-btn complete" onclick="updateTaskStatus('${task.id}', 'up-next')" title="Restore Task to Workspace">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
            <path d="M3 3v5h5"/>
          </svg>
        </button>
      `;
    } else {
      // If active, let them complete or cancel it from here too
      restoreBtn = `
        <button class="action-btn complete" onclick="updateTaskStatus('${task.id}', 'completed')" title="Complete Task">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </button>
        <button class="action-btn cancel" onclick="updateTaskStatus('${task.id}', 'cancelled')" title="Cancel Task">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/>
          </svg>
        </button>
      `;
    }

    return `
      <tr>
        <td>
          <div class="history-title-cell">
            <span class="history-title">${escapeHTML(task.title)}</span>
            <span class="history-desc">${escapeHTML(task.description || 'No description provided.')}</span>
          </div>
        </td>
        <td>
          <span class="task-tag ${task.category}">${task.category}</span>
        </td>
        <td>
          <span class="prio-badge ${task.priority}">${task.priority}</span>
        </td>
        <td>
          ${dateContext}
          <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.15rem;">
            Created: ${formatDateString(task.createdAt.split('T')[0])}
          </div>
        </td>
        <td>
          ${statusPill}
        </td>
        <td class="actions-col">
          <div class="actions-col-content">
            ${restoreBtn}
            <button class="action-btn edit" onclick="openEditModal('${task.id}')" title="Edit Details">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
              </svg>
            </button>
            <button class="action-btn delete" onclick="deleteTask('${task.id}', true)" title="Permanently Delete">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// Render Metrics Dashboard on Page 2
function renderMetrics() {
  const completed = allTasks.filter(t => t.status === 'completed').length;
  const cancelled = allTasks.filter(t => t.status === 'cancelled').length;
  const active = allTasks.filter(t => t.status === 'up-next').length;
  const total = allTasks.length;

  // Calculate rate: completed vs resolved (completed + cancelled)
  const resolved = completed + cancelled;
  const rateVal = total > 0 ? Math.round((completed / total) * 100) : 0;

  document.getElementById('stat-completed').textContent = completed;
  document.getElementById('stat-cancelled').textContent = cancelled;
  document.getElementById('stat-active').textContent = active;
  document.getElementById('stat-rate').textContent = `${rateVal}%`;
}

// -----------------------------------------
// EDIT MODAL ACTIONS
// -----------------------------------------
function openEditModal(id) {
  const task = allTasks.find(t => t.id === id);
  if (!task) return;

  document.getElementById('edit-task-id').value = task.id;
  document.getElementById('edit-task-title').value = task.title;
  document.getElementById('edit-task-desc').value = task.description || '';
  
  // Set Category radio
  document.getElementById(`edit-cat-${task.category}`).checked = true;
  
  // Set open ended and due date
  const openEndedCheckbox = document.getElementById('edit-task-openended');
  const dueDateInput = document.getElementById('edit-task-due');
  
  if (task.dueDate) {
    openEndedCheckbox.checked = false;
    dueDateInput.value = task.dueDate;
  } else {
    openEndedCheckbox.checked = true;
    
    // Default tomorrow for hidden selector
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dueDateInput.value = tomorrow.toISOString().split('T')[0];
  }
  toggleEditDueDate(openEndedCheckbox);

  // Set Priority radio
  document.getElementById(`edit-prio-${task.priority}`).checked = true;

  // Set status dropdown
  document.getElementById('edit-task-status').value = task.status;

  // Open modal screen
  document.getElementById('edit-modal').classList.add('active');
}

function closeEditModal() {
  document.getElementById('edit-modal').classList.remove('active');
}

// -----------------------------------------
// FORM UTILITY FUNCTIONS
// -----------------------------------------
function toggleDueDate(checkbox) {
  const container = document.getElementById('due-date-container');
  const input = document.getElementById('task-due');
  if (checkbox.checked) {
    container.style.opacity = '0.4';
    container.style.pointerEvents = 'none';
    input.required = false;
  } else {
    container.style.opacity = '1';
    container.style.pointerEvents = 'auto';
    input.required = true;
  }
}

function toggleEditDueDate(checkbox) {
  const container = document.getElementById('edit-due-date-container');
  const input = document.getElementById('edit-task-due');
  if (checkbox.checked) {
    container.style.opacity = '0.4';
    container.style.pointerEvents = 'none';
    input.required = false;
  } else {
    container.style.opacity = '1';
    container.style.pointerEvents = 'auto';
    input.required = true;
  }
}

// Human readable date converter (e.g. "2026-05-30" -> "May 30, 2026")
function formatDateString(dateStr) {
  if (!dateStr) return 'Open-ended';
  const date = new Date(dateStr + 'T00:00:00'); // Force local timezone parsing
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

// Simple HTML escaping to avoid XSS injections
function escapeHTML(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// -----------------------------------------
// NOTIFICATION TOAST GENERATOR
// -----------------------------------------
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  // Custom SVG icon by category
  let iconSvg = '';
  if (type === 'success') {
    iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
  } else if (type === 'error') {
    iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>`;
  } else {
    iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="16" y2="12"/><line x1="12" x2="12.01" y1="8" y2="8"/></svg>`;
  }

  toast.innerHTML = `
    <div class="toast-icon">${iconSvg}</div>
    <div class="toast-message">${escapeHTML(message)}</div>
  `;

  container.appendChild(toast);

  // Auto-remove toast after 4 seconds
  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => {
      if (toast.parentNode === container) {
        container.removeChild(toast);
      }
    }, 400); // Wait for transition fade
  }, 4000);
}
