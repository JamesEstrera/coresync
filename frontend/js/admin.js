
// =========================================================
// CORESYNC - ADMIN DASHBOARD
// File: frontend/js/admin.js
//
// Features:
// - Session and admin authentication
// - Component management (CRUD)
// - CSRF protection
// - Search and category filtering
// - Price estimation (fixed ±5%)
// - Toast notifications
// - Confirmation modal
// =========================================================

let allParts = [];
let confirmCallback = null;
let csrfToken = '';

// =========================================================
// INITIALIZATION
// =========================================================

document.addEventListener('DOMContentLoaded', () => {

    const confirmBtn = document.getElementById('confirm-btn');

    if (confirmBtn) {
        confirmBtn.addEventListener('click', () => {
            if (confirmCallback) {
                const callback = confirmCallback;
                closeConfirmModal();
                callback();
            }
        });
    }

    checkSessionAndLoad();

    // Close profile dropdown when clicking outside.
    window.addEventListener('click', function (e) {

        const container = document.getElementById('profile-menu-container');
        const dropdown = document.getElementById('profile-dropdown');

        if (
            container &&
            dropdown &&
            !container.contains(e.target)
        ) {
            dropdown.classList.remove('active');
        }
    });
});

// =========================================================
// SECURITY HELPERS
// =========================================================

// Escape database values before inserting them into HTML.
function escapeHTML(value) {

    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[character]);
}

// Common fetch configuration for authenticated modifications.
function getSecureHeaders() {

    return {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken
    };
}

// =========================================================
// TOAST NOTIFICATIONS
// =========================================================

function showToast(message, type = 'success') {

    const container = document.getElementById('toast-container');

    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const iconContainer = document.createElement('div');
    iconContainer.className = 'toast-icon';

    const iconSvg = type === 'success'
        ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
           </svg>`
        : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
           </svg>`;

    iconContainer.innerHTML = iconSvg;

    const messageElement = document.createElement('div');
    messageElement.textContent = message;

    toast.appendChild(iconContainer);
    toast.appendChild(messageElement);

    container.appendChild(toast);

    setTimeout(() => {

        toast.style.animation = 'slideIn 0.3s reverse forwards';

        setTimeout(() => toast.remove(), 300);

    }, 3000);
}

// =========================================================
// CUSTOM CONFIRMATION MODAL
// =========================================================

function showConfirm(title, message, callback) {

    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    document.getElementById('confirm-modal').classList.add('active');

    confirmCallback = callback;
}

function closeConfirmModal() {

    document.getElementById('confirm-modal').classList.remove('active');

    confirmCallback = null;
}

// =========================================================
// SESSION AND ADMIN AUTHENTICATION
// =========================================================

async function checkSessionAndLoad() {

    try {

        const response = await fetch('../backend/auth.php?action=check', {
            method: 'GET',
            credentials: 'include'
        });

        const sessionData = await response.json();

        if (
            !response.ok ||
            sessionData.status !== 'success' ||
            !sessionData.user
        ) {
            window.location.href = 'index.html';
            return;
        }

        const user = sessionData.user;

        // Only administrators can access this dashboard.
        if (user.role !== 'admin') {
            window.location.href = 'index.html';
            return;
        }

        // Store the CSRF token returned by auth.php.
        csrfToken = sessionData.csrf_token || '';

        if (!csrfToken) {
            showToast('Security token unavailable. Please log in again.', 'error');
            window.location.href = 'index.html';
            return;
        }

        const adminName = user.name || user.full_name || 'Administrator';
        const initial = adminName.charAt(0).toUpperCase();

        // Update navbar.
        document.getElementById('admin-name').textContent = adminName;
        document.getElementById('admin-avatar').textContent = initial;

        // Update profile dropdown.
        document.getElementById('dropdown-name').textContent = adminName;
        document.getElementById('admin-email').textContent = user.email || 'N/A';
        document.getElementById('dropdown-avatar').textContent = initial;

        // Load components after authentication.
        fetchParts();

    } catch (error) {

        console.error('Session check failed:', error);

        window.location.href = 'index.html';
    }
}

// =========================================================
// FETCH COMPONENTS
// =========================================================

async function fetchParts() {

    try {

        const response = await fetch('../backend/components.php', {
            method: 'GET',
            credentials: 'include'
        });

        const data = await response.json();

        if (!response.ok || data.status !== 'success') {
            showToast(data.message || 'Failed to load components.', 'error');
            return;
        }

        allParts = Array.isArray(data.data) ? data.data : [];

        renderTable(allParts);
        updateStats(allParts);

    } catch (error) {

        console.error('Error fetching components:', error);

        showToast('Server connection failed.', 'error');
    }
}

// =========================================================
// DASHBOARD STATISTICS
// =========================================================

function updateStats(parts) {

    document.getElementById('stat-total').textContent = parts.length;

    const categories = [
        ...new Set(parts.map(part => part.category))
    ];

    document.getElementById('stat-categories').textContent = categories.length;
}

// =========================================================
// COMPONENT CATEGORY BADGES
// =========================================================

function getBadgeClass(category) {

    switch (category) {

        case 'CPU':
            return 'badge-cpu';

        case 'GPU':
            return 'badge-gpu';

        case 'Motherboard':
            return 'badge-mobo';

        case 'Power Supply':
            return 'badge-psu';

        case 'RAM':
            return 'badge-ram';

        default:
            return 'badge-default';
    }
}

// =========================================================
// RENDER COMPONENT TABLE
// =========================================================

function renderTable(parts) {

    const tbody = document.getElementById('table-body');

    if (!tbody) return;

    tbody.innerHTML = '';

    if (parts.length === 0) {

        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align:center; color:var(--text-muted); padding:30px;">
                    No components found.
                </td>
            </tr>
        `;

        return;
    }

    parts.forEach(part => {

        // Calculate the estimated price range.
        // Base price remains unchanged in the database.
        let priceRangeDisplay = '-';

        const basePrice = Number(part.price);

        if (Number.isFinite(basePrice) && basePrice > 0) {

            const minPrice = (basePrice * 0.95).toLocaleString('en-PH', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

            const maxPrice = (basePrice * 1.05).toLocaleString('en-PH', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

            priceRangeDisplay = `₱${minPrice} - ₱${maxPrice}`;
        }

        const tr = document.createElement('tr');

        // IDs are generated by the database.
        const partId = Number(part.id);

        tr.innerHTML = `
            <td>
                <span class="badge ${getBadgeClass(part.category)}">
                    ${escapeHTML(part.category)}
                </span>
            </td>

            <td style="font-weight:500; color:white;">
                ${escapeHTML(part.model_name)}
            </td>

            <td>${escapeHTML(part.specs || '-')}</td>

            <td>${escapeHTML(part.socket_type || '-')}</td>

            <td>${escapeHTML(part.wattage ?? 0)}W</td>

            <td>${priceRangeDisplay}</td>

            <td style="text-align:right;">
                <button
                    class="action-btn"
                    type="button"
                    data-action="edit"
                    title="Edit"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                </button>

                <button
                    class="action-btn delete"
                    type="button"
                    data-action="delete"
                    title="Delete"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
            </td>
        `;

        // Avoid inline onclick attributes.
        const editButton = tr.querySelector('[data-action="edit"]');
        const deleteButton = tr.querySelector('[data-action="delete"]');

        editButton.addEventListener('click', () => editPart(partId));
        deleteButton.addEventListener('click', () => deletePart(partId));

        tbody.appendChild(tr);
    });
}

// =========================================================
// SEARCH AND CATEGORY FILTERING
// =========================================================

function filterTable(searchTerm) {

    const term = searchTerm.toLowerCase();

    const filtered = allParts.filter(part =>

        String(part.model_name || '').toLowerCase().includes(term) ||
        String(part.category || '').toLowerCase().includes(term)

    );

    renderTable(filtered);
}

function filterCategory(category) {

    if (category === 'All') {

        renderTable(allParts);

    } else {

        const filtered = allParts.filter(part =>
            part.category === category
        );

        renderTable(filtered);
    }
}

// =========================================================
// ADD COMPONENT MODAL
// =========================================================

function openModal() {

    document.getElementById('part-form').reset();

    document.getElementById('part-id').value = '';

    document.getElementById('modal-title').textContent = 'Add New Component';

    document.getElementById('part-modal').classList.add('active');
}

function closeModal() {

    document.getElementById('part-modal').classList.remove('active');
}

// =========================================================
// EDIT COMPONENT
// =========================================================

function editPart(id) {

    const part = allParts.find(item => Number(item.id) === Number(id));

    if (!part) {
        showToast('Component not found.', 'error');
        return;
    }

    document.getElementById('part-id').value = part.id;
    document.getElementById('part-category').value = part.category;
    document.getElementById('part-model').value = part.model_name;
    document.getElementById('part-specs').value = part.specs || '';
    document.getElementById('part-socket').value = part.socket_type || '';
    document.getElementById('part-ram').value = part.ram_type || '';
    document.getElementById('part-wattage').value = part.wattage ?? 0;
    document.getElementById('part-price').value = part.price;
    document.getElementById('part-desc').value = part.description || '';

    document.getElementById('modal-title').textContent = 'Edit Component';

    document.getElementById('part-modal').classList.add('active');
}

// =========================================================
// CREATE AND UPDATE COMPONENT
// =========================================================

async function savePart(e) {

    e.preventDefault();

    if (!csrfToken) {
        showToast('Security token missing. Please log in again.', 'error');
        return;
    }

    const id = document.getElementById('part-id').value;

    const isEdit = id !== '';

    const payload = {

        id: id,

        category: document.getElementById('part-category').value,

        model_name: document.getElementById('part-model').value,

        specs: document.getElementById('part-specs').value,

        socket_type: document.getElementById('part-socket').value,

        ram_type: document.getElementById('part-ram').value,

        wattage: document.getElementById('part-wattage').value,

        // Send one numeric base price.
        price: document.getElementById('part-price').value,

        description: document.getElementById('part-desc').value
    };

    // Basic frontend validation.
    const price = Number(payload.price);
    const wattage = Number(payload.wattage);

    if (!payload.category || !payload.model_name.trim()) {
        showToast('Please complete the required fields.', 'error');
        return;
    }

    if (!Number.isFinite(price) || price <= 0) {
        showToast('Please enter a valid base price.', 'error');
        return;
    }

    if (!Number.isInteger(wattage) || wattage < 0) {
        showToast('Please enter a valid wattage.', 'error');
        return;
    }

    const url = isEdit
        ? '../backend/components.php?action=update'
        : '../backend/components.php?action=create';

    const method = isEdit ? 'PUT' : 'POST';

    try {

        const response = await fetch(url, {

            method: method,

            headers: getSecureHeaders(),

            credentials: 'include',

            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok || data.status !== 'success') {

            showToast(data.message || 'Failed to save component.', 'error');

            return;
        }

        closeModal();

        await fetchParts();

        showToast(
            isEdit
                ? 'Component updated successfully!'
                : 'Component added successfully!',
            'success'
        );

    } catch (error) {

        console.error('Save component error:', error);

        showToast('Server connection failed.', 'error');
    }
}

// =========================================================
// DELETE COMPONENT
// =========================================================

function deletePart(id) {

    showConfirm(

        'Delete Component',

        'Are you sure you want to delete this component?',

        async () => {

            if (!csrfToken) {
                showToast('Security token missing. Please log in again.', 'error');
                return;
            }

            try {

                const response = await fetch(
                    `../backend/components.php?action=delete&id=${encodeURIComponent(id)}`,
                    {
                        method: 'DELETE',

                        headers: {
                            'X-CSRF-Token': csrfToken
                        },

                        credentials: 'include'
                    }
                );

                const data = await response.json();

                if (!response.ok || data.status !== 'success') {

                    showToast(data.message || 'Failed to delete component.', 'error');

                    return;
                }

                await fetchParts();

                showToast('Component deleted successfully.', 'success');

            } catch (error) {

                console.error('Delete component error:', error);

                showToast('Server connection failed.', 'error');
            }
        }
    );
}

// =========================================================
// LOGOUT
// =========================================================

function confirmLogout() {

    showConfirm(

        'Log Out',

        'Are you sure you want to log out of CoreSync Admin?',

        async () => {

            try {

                const response = await fetch(
                    '../backend/auth.php?action=logout',
                    {
                        method: 'POST',

                        headers: {
                            'X-CSRF-Token': csrfToken
                        },

                        credentials: 'include'
                    }
                );

                const data = await response.json();

                if (!response.ok || data.status !== 'success') {

                    showToast(data.message || 'Unable to log out.', 'error');

                    return;
                }

                csrfToken = '';

                window.location.href = 'index.html';

            } catch (error) {

                console.error('Logout error:', error);

                showToast('Unable to contact the server. Please try again.', 'error');
            }
        }
    );
}

// =========================================================
// PROFILE DROPDOWN
// =========================================================

function toggleProfileMenu() {

    const dropdown = document.getElementById('profile-dropdown');

    if (dropdown) {
        dropdown.classList.toggle('active');
    }
}
