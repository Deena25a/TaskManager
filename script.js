// ========== STATE MANAGEMENT ==========
let currentUser = null;
let tasks = [];
let notifications = [];
let filterCategory = "all";
let currentView = "dashboard";
let currentCalendarYear = new Date().getFullYear();
let currentCalendarMonth = new Date().getMonth();
let statusChart = null;

// ========== HELPER FUNCTIONS ==========
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

function showToast(message, type = "info") {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = "toast";
    const icons = { info: 'ℹ️', success: '✅', danger: '⚠️', warning: '⚡' };
    toast.style.borderLeftColor = type === 'danger' ? '#ef4444' : type === 'success' ? '#10b981' : '#3b82f6';
    toast.innerHTML = `${icons[type] || 'ℹ️'} ${escapeHtml(message)}`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

// ========== DATA PERSISTENCE ==========
function persistData() {
    if (currentUser) {
        localStorage.setItem(`taskflow_${currentUser.email}`, JSON.stringify(tasks));
        localStorage.setItem(`taskflow_notif_${currentUser.email}`, JSON.stringify(notifications));
    }
}

function loadUserData() {
    if (currentUser) {
        const stored = localStorage.getItem(`taskflow_${currentUser.email}`);
        tasks = stored ? JSON.parse(stored) : [];
        const storedNotif = localStorage.getItem(`taskflow_notif_${currentUser.email}`);
        notifications = storedNotif ? JSON.parse(storedNotif) : [];
    } else {
        tasks = [];
        notifications = [];
    }
}

// ========== AUTHENTICATION ==========
function registerUser(name, email, password) {
    const users = JSON.parse(localStorage.getItem('taskflow_users') || '[]');
    if (users.find(u => u.email === email)) {
        showToast('Email already registered!', 'danger');
        return false;
    }
    users.push({ name, email, password });
    localStorage.setItem('taskflow_users', JSON.stringify(users));
    showToast('Registration successful! Please login.', 'success');
    return true;
}

function loginUser(email, password) {
    const users = JSON.parse(localStorage.getItem('taskflow_users') || '[]');
    const user = users.find(u => u.email === email && u.password === password);
    if (user) {
        currentUser = { name: user.name, email: user.email };
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        loadUserData();
        showToast(`Welcome back, ${user.name}!`, 'success');
        return true;
    }
    showToast('Invalid email or password!', 'danger');
    return false;
}

function checkAutoLogin() {
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        loadUserData();
        return true;
    }
    return false;
}

function logout() {
    currentUser = null;
    localStorage.removeItem('currentUser');
    tasks = [];
    notifications = [];
    document.getElementById('authContainer').style.display = 'flex';
    document.getElementById('appContainer').style.display = 'none';
    showToast('Logged out successfully', 'info');
}

// ========== CORE PROCESSING ==========
function calculateProgress() {
    if (!tasks.length) return 0;
    const completed = tasks.filter(t => t.status === 'completed').length;
    return Math.round((completed / tasks.length) * 100);
}

function calculateCompletionRate() {
    if (!tasks.length) return 0;
    const completed = tasks.filter(t => t.status === 'completed').length;
    return Math.round((completed / tasks.length) * 100);
}

function getUrgentDeadlines() {
    const today = new Date().toISOString().slice(0, 10);
    return tasks.filter(t => t.dueDate === today && t.status !== 'completed').length;
}

function computeStreak() {
    if (!tasks.length) return 0;
    const completedDates = tasks.filter(t => t.status === 'completed' && t.dueDate).map(t => t.dueDate);
    if (!completedDates.length) return 0;
    const uniqueDates = [...new Set(completedDates)].sort();
    let streak = 1, maxStreak = 1;
    for (let i = 1; i < uniqueDates.length; i++) {
        const prev = new Date(uniqueDates[i - 1]);
        const curr = new Date(uniqueDates[i]);
        const diff = (curr - prev) / (1000 * 3600 * 24);
        if (diff === 1) streak++;
        else streak = 1;
        maxStreak = Math.max(maxStreak, streak);
    }
    return maxStreak;
}

function updateSubtaskProgress(task) {
    if (!task.subtasks || !task.subtasks.length) return 0;
    const done = task.subtasks.filter(st => st.done).length;
    return Math.round((done / task.subtasks.length) * 100);
}

// ========== QUOTE API ==========
async function fetchQuote() {
    const quoteEl = document.getElementById('quoteText');
    if (!quoteEl) return;
    quoteEl.innerHTML = '<i class="fas fa-spinner fa-pulse"></i> Loading...';
    try {
        const response = await fetch('https://api.quotable.io/random');
        if (response.ok) {
            const data = await response.json();
            quoteEl.innerHTML = `“${escapeHtml(data.content)}”<br><small style="opacity:0.7;">— ${escapeHtml(data.author)}</small>`;
        } else {
            throw new Error();
        }
    } catch (error) {
        quoteEl.innerHTML = "The secret of getting ahead is getting started. — Mark Twain";
    }
}

// ========== NOTIFICATION ENGINE ==========
function checkDeadlineAlerts() {
    const today = new Date().toISOString().slice(0, 10);
    const urgentTasks = tasks.filter(t => t.dueDate === today && t.status !== 'completed');
    urgentTasks.forEach(task => {
        addNotification(`⏰ Task "${task.title}" is due today!`);
        showToast(`⏰ Task "${task.title}" is due today!`, "danger");
    });
}

function addNotification(message) {
    const newNotif = { id: Date.now(), message, read: false, timestamp: new Date() };
    notifications.unshift(newNotif);
    if (notifications.length > 20) notifications.pop();
    persistData();
    updateNotificationBadge();
}

function updateNotificationBadge() {
    const unread = notifications.filter(n => !n.read).length;
    const badge = document.getElementById('notifCount');
    if (badge) badge.innerText = unread;
}

function showNotifications() {
    const unread = notifications.filter(n => !n.read);
    if (unread.length === 0) {
        showToast('No new notifications', 'info');
    } else {
        notifications.forEach(n => n.read = true);
        updateNotificationBadge();
        persistData();
        alert('🔔 Notifications:\n' + unread.map(n => n.message).join('\n'));
    }
}

// ========== RENDER FUNCTIONS ==========
function renderDashboard() {
    const total = tasks.length;
    const urgent = getUrgentDeadlines();
    const streak = computeStreak();
    const completionRate = calculateCompletionRate();
    
    document.getElementById('totalTasks').innerText = total;
    document.getElementById('urgentDeadlines').innerText = urgent;
    document.getElementById('currentStreak').innerText = `${streak} day${streak !== 1 ? 's' : ''}`;
    document.getElementById('completionRate').innerText = `${completionRate}%`;
    
    const todo = tasks.filter(t => t.status === 'todo').length;
    const inProgress = tasks.filter(t => t.status === 'in-progress').length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    
    if (statusChart) statusChart.destroy();
    const ctx = document.getElementById('statusChart').getContext('2d');
    statusChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['To-Do', 'In Progress', 'Completed'],
            datasets: [{
                data: [todo, inProgress, completed],
                backgroundColor: ['#f59e0b', '#3b82f6', '#10b981'],
                borderWidth: 0
            }]
        },
        options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    });
    
    const recent = [...tasks].sort((a, b) => b.id - a.id).slice(0, 5);
    const recentDiv = document.getElementById('recentActivity');
    if (recent.length) {
        recentDiv.innerHTML = recent.map(t => `
            <div class="task-item">
                <div class="task-header">
                    <span class="task-title">${escapeHtml(t.title)}</span>
                    <span class="task-status status-${t.status}">${t.status.replace('-', ' ')}</span>
                </div>
                <small>Due: ${t.dueDate || 'No deadline'} | Category: ${t.category}</small>
            </div>
        `).join('');
    } else {
        recentDiv.innerHTML = '<div class="empty-state"><p>No recent tasks. Create your first task!</p></div>';
    }
}

function renderPlanner() {
    const container = document.getElementById('taskListContainer');
    let filtered = tasks;
    if (filterCategory !== "all" && filterCategory !== "dashboard" && filterCategory !== "calendar") {
        filtered = tasks.filter(t => t.category === filterCategory);
    }
    
    if (!filtered.length) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-clipboard-list"></i><p>No tasks found. Click "New Task" to get started!</p></div>`;
        return;
    }
    
    container.innerHTML = filtered.map(task => {
        const subtaskProgress = updateSubtaskProgress(task);
        return `
            <div class="task-item" data-task-id="${task.id}">
                <div class="task-header">
                    <span class="task-title">${escapeHtml(task.title)}</span>
                    <div>
                        <span class="category-badge category-${task.category}">${task.category}</span>
                        <span class="task-status status-${task.status}">${task.status.replace('-', ' ')}</span>
                    </div>
                </div>
                ${task.desc ? `<p style="color: var(--text-muted); font-size: 0.875rem; margin: 0.5rem 0;">${escapeHtml(task.desc)}</p>` : ''}
                <small><i class="far fa-calendar-alt"></i> Due: ${task.dueDate || 'No deadline'}</small>
                <div class="subtask-progress">
                    <div class="progress-bar-bg"><div class="progress-fill" style="width: ${subtaskProgress}%"></div></div>
                    <small>${task.subtasks?.length || 0} subtasks • ${subtaskProgress}% complete</small>
                </div>
                <div id="subtask-list-${task.id}">
                    ${task.subtasks?.map((st, idx) => `
                        <div class="subtask-item">
                            <input type="checkbox" ${st.done ? 'checked' : ''} data-task="${task.id}" data-subidx="${idx}" id="sub_${task.id}_${idx}">
                            <label for="sub_${task.id}_${idx}" style="${st.done ? 'text-decoration: line-through; opacity: 0.7;' : ''} flex:1;">${escapeHtml(st.text)}</label>
                        </div>
                    `).join('') || '<small style="color: var(--text-muted);">No subtasks</small>'}
                </div>
                <div style="margin-top: 0.75rem; display: flex; gap: 0.5rem;">
                    <button class="edit-task-btn" data-id="${task.id}" class="btn-secondary"><i class="fas fa-edit"></i> Edit</button>
                    <button class="delete-task-btn" data-id="${task.id}" class="btn-secondary" style="background: var(--danger); color: white;"><i class="fas fa-trash"></i> Delete</button>
                </div>
            </div>
        `;
    }).join('');
    
    document.querySelectorAll('.subtask-item input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', (e) => {
            const taskId = parseInt(cb.dataset.task);
            const subIdx = parseInt(cb.dataset.subidx);
            const task = tasks.find(t => t.id === taskId);
            if (task && task.subtasks && task.subtasks[subIdx]) {
                task.subtasks[subIdx].done = cb.checked;
                persistData();
                renderPlanner();
                renderDashboard();
                showToast(`Subtask updated`, "success");
            }
        });
    });
    
    document.querySelectorAll('.edit-task-btn').forEach(btn => {
        btn.addEventListener('click', () => openEditTask(parseInt(btn.dataset.id)));
    });
    
    document.querySelectorAll('.delete-task-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (confirm('Delete this task?')) {
                tasks = tasks.filter(t => t.id !== parseInt(btn.dataset.id));
                persistData();
                renderPlanner();
                renderDashboard();
                renderCalendarView();
                showToast("Task deleted", "success");
            }
        });
    });
}

function renderCalendarView() {
    const year = currentCalendarYear;
    const month = currentCalendarMonth;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    
    let calHtml = `
        <div class="calendar-header">
            <button class="calendar-nav-btn" id="prevMonth"><i class="fas fa-chevron-left"></i> Prev</button>
            <h3>${monthNames[month]} ${year}</h3>
            <button class="calendar-nav-btn" id="nextMonth">Next <i class="fas fa-chevron-right"></i></button>
        </div>
        <div class="calendar-grid">
    `;
    
    weekdays.forEach(day => { calHtml += `<div class="cal-weekday">${day}</div>`; });
    for (let i = 0; i < firstDay; i++) { calHtml += `<div class="cal-day"></div>`; }
    
    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const hasDeadline = tasks.some(t => t.dueDate === dateStr && t.status !== 'completed');
        const isToday = new Date().toISOString().slice(0, 10) === dateStr;
        const tasksOnDay = tasks.filter(t => t.dueDate === dateStr);
        
        calHtml += `
            <div class="cal-day ${hasDeadline ? 'has-deadline' : ''} ${isToday ? 'today' : ''}" data-date="${dateStr}">
                <div class="cal-day-number">${d}</div>
                ${tasksOnDay.length > 0 ? `<div class="cal-day-events">${tasksOnDay.length}</div>` : ''}
            </div>
        `;
    }
    calHtml += `</div>`;
    document.getElementById('dynamicCalendar').innerHTML = calHtml;
    
    document.querySelectorAll('.cal-day[data-date]').forEach(el => {
        el.addEventListener('click', () => filterByDate(el.dataset.date));
    });
    
    document.getElementById('prevMonth')?.addEventListener('click', () => {
        currentCalendarMonth--;
        if (currentCalendarMonth < 0) { currentCalendarMonth = 11; currentCalendarYear--; }
        renderCalendarView();
    });
    document.getElementById('nextMonth')?.addEventListener('click', () => {
        currentCalendarMonth++;
        if (currentCalendarMonth > 11) { currentCalendarMonth = 0; currentCalendarYear++; }
        renderCalendarView();
    });
}

function filterByDate(date) {
    filterCategory = "all";
    switchView('planner');
    const container = document.getElementById('taskListContainer');
    const filtered = tasks.filter(t => t.dueDate === date);
    if (filtered.length) {
        container.innerHTML = filtered.map(task => `
            <div class="task-item">
                <div class="task-header">
                    <span class="task-title">${escapeHtml(task.title)}</span>
                    <span class="category-badge category-${task.category}">${task.category}</span>
                </div>
                <small>Status: ${task.status}</small>
            </div>
        `).join('');
    } else {
        container.innerHTML = '<div class="empty-state"><p>No tasks scheduled on this day.</p></div>';
    }
    showToast(`Tasks for ${date}`, "info");
}

function renderAll() {
    if (!currentUser) return;
    renderDashboard();
    renderPlanner();
    renderCalendarView();
    document.getElementById('sidebarUserName').innerText = currentUser.name;
    document.getElementById('sidebarUserEmail').innerText = currentUser.email;
    document.getElementById('userName').innerText = currentUser.name.split(' ')[0];
}

function switchView(viewName) {
    currentView = viewName;
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active-view'));
    document.getElementById(`${viewName}View`).classList.add('active-view');
    document.getElementById('pageTitle').innerText = viewName.charAt(0).toUpperCase() + viewName.slice(1);
    document.querySelectorAll('.nav-item').forEach(nav => {
        nav.classList.remove('active');
        if (nav.dataset.view === viewName && !nav.dataset.category) nav.classList.add('active');
    });
    renderAll();
}

// ========== MODAL HANDLING ==========
let editingTaskId = null;

function openAddTask() {
    editingTaskId = null;
    document.getElementById('taskTitle').value = '';
    document.getElementById('taskDesc').value = '';
    document.getElementById('taskCategory').value = 'Work';
    document.getElementById('taskDueDate').value = '';
    document.getElementById('taskStatus').value = 'todo';
    document.getElementById('subtasksList').innerHTML = '';
    document.getElementById('taskModal').classList.remove('hidden');
}

function openEditTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    editingTaskId = id;
    document.getElementById('taskTitle').value = task.title;
    document.getElementById('taskDesc').value = task.desc || '';
    document.getElementById('taskCategory').value = task.category;
    document.getElementById('taskDueDate').value = task.dueDate || '';
    document.getElementById('taskStatus').value = task.status;
    const subContainer = document.getElementById('subtasksList');
    subContainer.innerHTML = '';
    task.subtasks?.forEach(st => addSubtaskUI(st.text, st.done));
    document.getElementById('taskModal').classList.remove('hidden');
}

function addSubtaskUI(text = '', done = false) {
    const div = document.createElement('div');
    div.className = 'subtask-item';
    div.innerHTML = `
        <input type="text" placeholder="Subtask" value="${escapeHtml(text)}" class="subtask-input" style="flex:1;">
        <input type="checkbox" ${done ? 'checked' : ''} class="subtask-check">
        <button type="button" class="remove-subtask" style="background: var(--danger); color: white; border: none; border-radius: 0.25rem; padding: 0.25rem 0.5rem;"><i class="fas fa-times"></i></button>
    `;
    document.getElementById('subtasksList').appendChild(div);
    div.querySelector('.remove-subtask').addEventListener('click', () => div.remove());
}

function collectSubtasks() {
    const subtasks = [];
    document.querySelectorAll('#subtasksList .subtask-item').forEach(item => {
        const textInput = item.querySelector('.subtask-input');
        const chk = item.querySelector('.subtask-check');
        if (textInput.value.trim()) {
            subtasks.push({ text: textInput.value.trim(), done: chk.checked });
        }
    });
    return subtasks;
}

function saveTask() {
    const title = document.getElementById('taskTitle').value.trim();
    if (!title) { showToast('Task title required!', 'danger'); return; }
    
    const category = document.getElementById('taskCategory').value;
    const dueDate = document.getElementById('taskDueDate').value;
    const status = document.getElementById('taskStatus').value;
    const desc = document.getElementById('taskDesc').value;
    const subtasks = collectSubtasks();
    
    if (editingTaskId) {
        const index = tasks.findIndex(t => t.id === editingTaskId);
        if (index !== -1) {
            tasks[index] = { ...tasks[index], title, desc, category, dueDate, status, subtasks };
            showToast(`Task updated`, "success");
        }
    } else {
        tasks.push({ id: Date.now(), title, desc, category, dueDate, status, subtasks, createdAt: new Date().toISOString() });
        showToast(`Task created`, "success");
    }
    persistData();
    document.getElementById('taskModal').classList.add('hidden');
    renderAll();
}

// ========== THEME ENGINE ==========
function applyTheme(theme) {
    document.body.classList.remove('dark', 'high-contrast');
    if (theme === 'dark') document.body.classList.add('dark');
    if (theme === 'high-contrast') document.body.classList.add('high-contrast');
    localStorage.setItem('app_theme', theme);
}

function initTheme() {
    const saved = localStorage.getItem('app_theme') || 'light';
    applyTheme(saved);
}

// ========== EVENT LISTENERS ==========
function setupAppListeners() {
    document.getElementById('menuToggleBtn').onclick = () => document.getElementById('sidebar').classList.toggle('mobile-open');
    document.getElementById('closeSidebarBtn').onclick = () => document.getElementById('sidebar').classList.remove('mobile-open');
    
    document.querySelectorAll('.nav-item').forEach(el => {
        el.onclick = () => {
            if (el.dataset.view === 'dashboard') { switchView('dashboard'); filterCategory = 'all'; }
            else if (el.dataset.view === 'planner') { switchView('planner'); filterCategory = el.dataset.category || 'all'; renderPlanner(); }
            else if (el.dataset.view === 'calendar') { switchView('calendar'); filterCategory = 'all'; }
            document.getElementById('sidebar').classList.remove('mobile-open');
        };
    });
    
    document.getElementById('globalQuickAdd').onclick = openAddTask;
    document.getElementById('addTaskPlannerBtn').onclick = openAddTask;
    document.getElementById('saveTaskBtn').onclick = saveTask;
    document.getElementById('closeModalBtn').onclick = () => document.getElementById('taskModal').classList.add('hidden');
    document.getElementById('addSubtaskBtn').onclick = () => addSubtaskUI();
    document.getElementById('logoutBtn').onclick = logout;
    document.getElementById('refreshQuoteBtn').onclick = fetchQuote;
    document.getElementById('notificationBell').onclick = showNotifications;
    
    document.querySelectorAll('.theme-btn').forEach(btn => {
        btn.onclick = () => applyTheme(btn.dataset.theme);
    });
}

// ========== AUTH INITIALIZATION ==========
function initAuth() {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const tabs = document.querySelectorAll('.auth-tab');
    
    tabs.forEach(tab => {
        tab.onclick = () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            document.querySelectorAll('.auth-form').forEach(form => form.classList.remove('active'));
            document.getElementById(`${tab.dataset.tab}Form`).classList.add('active');
        };
    });
    
    loginForm.onsubmit = (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        if (loginUser(email, password)) {
            document.getElementById('authContainer').style.display = 'none';
            document.getElementById('appContainer').style.display = 'flex';
            renderAll();
            setupAppListeners();
            checkDeadlineAlerts();
            setInterval(checkDeadlineAlerts, 60000);
            fetchQuote();
            setInterval(fetchQuote, 3600000);
        }
    };
    
    registerForm.onsubmit = (e) => {
        e.preventDefault();
        const name = document.getElementById('regName').value;
        const email = document.getElementById('regEmail').value;
        const password = document.getElementById('regPassword').value;
        const confirm = document.getElementById('regConfirmPassword').value;
        if (password !== confirm) { showToast('Passwords do not match!', 'danger'); return; }
        if (password.length < 6) { showToast('Password must be at least 6 characters!', 'danger'); return; }
        if (registerUser(name, email, password)) {
            tabs[0].click();
            document.getElementById('loginEmail').value = email;
        }
    };
    
    if (checkAutoLogin()) {
        document.getElementById('authContainer').style.display = 'none';
        document.getElementById('appContainer').style.display = 'flex';
        renderAll();
        setupAppListeners();
        checkDeadlineAlerts();
        setInterval(checkDeadlineAlerts, 60000);
        fetchQuote();
        setInterval(fetchQuote, 3600000);
    }
}

// ========== START APPLICATION ==========
initTheme();
initAuth();