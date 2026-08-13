/* ==========================================================================
   State Management & Initialization
   ========================================================================== */
let reminders = [];

// DOM Elements
const remindersContainer = document.getElementById('reminders-container');
const emptyState = document.getElementById('empty-state');
const reminderCountEl = document.getElementById('reminder-count');
const liveClockEl = document.getElementById('live-clock');
const liveDateEl = document.getElementById('live-date');
const toastContainer = document.getElementById('toast-container');

// Modal Elements
const addModal = document.getElementById('add-reminder-modal');
const openModalBtn = document.getElementById('open-modal-btn');
const closeModalX = document.getElementById('close-modal-x');
const closeModalBtn = document.getElementById('close-modal-btn');
const reminderForm = document.getElementById('reminder-form');
const reminderNameInput = document.getElementById('reminder-name');
const reminderDateInput = document.getElementById('reminder-date');

/* ==========================================================================
   Web Audio API Synthetic Alarm Sounds
   ========================================================================== */
function playAlarmSound() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        
        const playTone = (frequency, startTime, duration) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            
            osc.type = 'sine';
            osc.frequency.value = frequency;
            
            gain.gain.setValueAtTime(0, startTime);
            gain.gain.linearRampToValueAtTime(0.2, startTime + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration - 0.05);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.start(startTime);
            osc.stop(startTime + duration);
        };
        
        // Play a high-quality alarm pattern: bip-bip, bip-bip!
        const now = ctx.currentTime;
        playTone(987.77, now, 0.15); // B5 note
        playTone(987.77, now + 0.2, 0.15);
        
        playTone(987.77, now + 0.5, 0.15);
        playTone(987.77, now + 0.7, 0.15);
    } catch (e) {
        console.warn("Web Audio Context blocked or not supported yet:", e);
    }
}

/* ==========================================================================
   Live Date and Clock Updater
   ========================================================================== */
function updateClock() {
    const now = new Date();
    
    // Live Time
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    liveClockEl.textContent = `${hours}:${minutes}:${seconds}`;
    
    // Live Date (Spanish)
    const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
    const dateStr = now.toLocaleDateString('es-ES', options);
    // Capitalize first letter
    liveDateEl.textContent = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    
    // Periodic check for triggered alarms (every second)
    checkAlarms(now);
}

// Initial Call and Interval Setup
setInterval(updateClock, 1000);
updateClock();

/* ==========================================================================
   Core Reminder Logic
   ========================================================================== */

// Load from LocalStorage
function loadReminders() {
    const data = localStorage.getItem('tempus_reminders');
    if (data) {
        try {
            reminders = JSON.parse(data);
            // Convert string ISO dates back to Date objects or raw strings
            reminders.forEach(r => {
                r.date = new Date(r.dateTimeStr);
            });
        } catch (e) {
            console.error("Error parsing local storage reminders:", e);
            reminders = [];
        }
    }
    updateUI();
}

// Save to LocalStorage
function saveReminders() {
    // Only serialize raw properties, avoid active Date object structures
    const serialized = reminders.map(r => ({
        id: r.id,
        name: r.name,
        dateTimeStr: r.dateTimeStr,
        triggered: r.triggered
    }));
    localStorage.setItem('tempus_reminders', JSON.stringify(serialized));
}

// Check if any reminder time is reached
function checkAlarms(now) {
    let hasChanges = false;
    reminders.forEach(reminder => {
        const reminderTime = new Date(reminder.dateTimeStr);
        if (now >= reminderTime && !reminder.triggered) {
            reminder.triggered = true;
            hasChanges = true;
            
            // Visual Updates (adds triggered class dynamically)
            const card = document.querySelector(`[data-id="${reminder.id}"]`);
            if (card) {
                card.classList.add('triggered');
                const scheduleContainer = card.querySelector('.reminder-schedule');
                if (scheduleContainer) {
                    scheduleContainer.innerHTML = `
                        <svg class="schedule-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                            <line x1="12" y1="9" x2="12" y2="13"></line>
                            <line x1="12" y1="17" x2="12.01" y2="17"></line>
                        </svg>
                        ¡Venció el recordatorio!
                    `;
                }
            }
            
            // Trigger alerts
            playAlarmSound();
            showToastAlarm(reminder);
        }
    });
    
    if (hasChanges) {
        saveReminders();
    }
}

// Update the entire UI list
function updateUI() {
    // Clear list but preserve empty state template structure
    const cards = remindersContainer.querySelectorAll('.reminder-card');
    cards.forEach(c => c.remove());
    
    // Sort reminders: untriggered/earliest first, then triggered ones
    reminders.sort((a, b) => {
        if (a.triggered && !b.triggered) return 1;
        if (!a.triggered && b.triggered) return -1;
        return new Date(a.dateTimeStr) - new Date(b.dateTimeStr);
    });
    
    if (reminders.length === 0) {
        emptyState.style.display = 'flex';
        reminderCountEl.textContent = '0 agendados';
    } else {
        emptyState.style.display = 'none';
        reminderCountEl.textContent = `${reminders.filter(r => !r.triggered).length} agendados`;
        
        reminders.forEach(reminder => {
            const card = createReminderCard(reminder);
            remindersContainer.appendChild(card);
        });
    }
}

// Helper to construct a reminder DOM element
function createReminderCard(reminder) {
    const card = document.createElement('div');
    card.className = 'reminder-card';
    if (reminder.triggered) {
        card.classList.add('triggered');
    }
    card.setAttribute('data-id', reminder.id);
    
    // Formatted Schedule String
    const dateObj = new Date(reminder.dateTimeStr);
    const dateOptions = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    const formattedDate = dateObj.toLocaleString('es-ES', dateOptions);
    
    const isTriggeredText = reminder.triggered 
        ? `
            <svg class="schedule-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            ¡Venció el recordatorio!
          ` 
        : `
            <svg class="schedule-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
            ${formattedDate} hrs
          `;

    card.innerHTML = `
        <div class="reminder-info">
            <span class="reminder-title">${escapeHTML(reminder.name)}</span>
            <div class="reminder-schedule">
                ${isTriggeredText}
            </div>
        </div>
        <button class="delete-btn" aria-label="Eliminar recordatorio" title="Eliminar recordatorio">
            <svg class="delete-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                <line x1="10" y1="11" x2="10" y2="17"></line>
                <line x1="14" y1="11" x2="14" y2="17"></line>
            </svg>
        </button>
    `;
    
    // Add delete listener
    const deleteBtn = card.querySelector('.delete-btn');
    deleteBtn.addEventListener('click', () => {
        deleteReminder(reminder.id, card);
    });
    
    return card;
}

// Delete reminder with smooth animation
function deleteReminder(id, cardElement) {
    // Add slide-out fade animation
    cardElement.style.transform = 'translateX(40px)';
    cardElement.style.opacity = '0';
    
    setTimeout(() => {
        reminders = reminders.filter(r => r.id !== id);
        saveReminders();
        updateUI();
        showToast("Recordatorio eliminado", "El evento fue removido exitosamente.");
    }, 300);
}

// HTML Escaping to prevent XSS
function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

/* ==========================================================================
   Modal Operations
   ========================================================================== */
function openModal() {
    addModal.classList.add('active');
    reminderNameInput.focus();
    
    // Set default datetime value to local "now + 5 minutes"
    const now = new Date();
    now.setMinutes(now.getMinutes() + 5);
    // Format to yyyy-MM-ddThh:mm
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    reminderDateInput.value = `${year}-${month}-${day}T${hours}:${minutes}`;
}

function closeModal() {
    addModal.classList.remove('active');
    reminderForm.reset();
}

// Event Listeners for Modal
openModalBtn.addEventListener('click', openModal);
closeModalX.addEventListener('click', closeModal);
closeModalBtn.addEventListener('click', closeModal);
window.addEventListener('click', (e) => {
    if (e.target === addModal) {
        closeModal();
    }
});

// Handle form submit
reminderForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const name = reminderNameInput.value.trim();
    const dateVal = reminderDateInput.value;
    
    if (!name || !dateVal) return;
    
    const newReminder = {
        id: 'rem_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        name: name,
        dateTimeStr: dateVal,
        triggered: false
    };
    
    // Verify if date is in the past
    const isPast = new Date(dateVal) < new Date();
    if (isPast) {
        newReminder.triggered = true; // Mark as triggered immediately if past
    }
    
    reminders.push(newReminder);
    saveReminders();
    updateUI();
    closeModal();
    
    if (isPast) {
        showToast("Agendado en el pasado", "El recordatorio fue guardado como vencido.", true);
    } else {
        showToast("Recordatorio agendado", `"${name}" programado correctamente.`);
    }
});

/* ==========================================================================
   Toasts (Alert Alerts System)
   ========================================================================== */
function showToast(title, desc, isDanger = false) {
    const toast = document.createElement('div');
    toast.className = `toast ${isDanger ? 'toast-danger' : ''}`;
    
    toast.innerHTML = `
        <div class="toast-content">
            <div class="toast-title">${escapeHTML(title)}</div>
            <div class="toast-desc">${escapeHTML(desc)}</div>
        </div>
        <button class="toast-close" aria-label="Cerrar">&times;</button>
    `;
    
    toast.querySelector('.toast-close').addEventListener('click', () => {
        toast.remove();
    });
    
    toastContainer.appendChild(toast);
    
    // Auto-remove after 4 seconds
    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(40px)';
            setTimeout(() => toast.remove(), 300);
        }
    }, 4000);
}

function showToastAlarm(reminder) {
    const toast = document.createElement('div');
    toast.className = 'toast toast-alarm';
    
    toast.innerHTML = `
        <div class="toast-content">
            <div class="toast-title">🔔 ¡RECORDATORIO AHORA!</div>
            <div class="toast-desc">Es hora de: <strong>${escapeHTML(reminder.name)}</strong></div>
        </div>
        <button class="toast-close" aria-label="Cerrar">&times;</button>
    `;
    
    // Repeat sound when alarm toast is clicked or periodically?
    // Let's sound again once if they click it
    toast.addEventListener('click', (e) => {
        if (!e.target.classList.contains('toast-close')) {
            playAlarmSound();
        }
    });
    
    toast.querySelector('.toast-close').addEventListener('click', (e) => {
        e.stopPropagation();
        toast.remove();
    });
    
    toastContainer.appendChild(toast);
}

/* ==========================================================================
   Application Start & Service Worker Registration
   ========================================================================== */
window.addEventListener('DOMContentLoaded', () => {
    loadReminders();
    
    // Register PWA Service Worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('Service Worker registered successfully', reg))
            .catch(err => console.error('Service Worker registration failed', err));
    }
});
