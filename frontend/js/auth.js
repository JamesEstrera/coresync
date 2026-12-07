
 // =========================================================
 // CORESYNC - AUTHENTICATION
 // File: frontend/js/auth.js
 //
 // Features:
 // - Login and registration
 // - Password visibility toggle
 // - Password strength indicator
 // - Loading states
 // - Toast notifications
 // - Form validation
 // - Safe error handling
 // =========================================================

let authCsrfToken = '';

// =========================================================
// SWITCH LOGIN / REGISTER TABS
// =========================================================

function switchTab(tab) {

    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const tabs = document.querySelectorAll('.auth-tab');
    const title = document.getElementById('auth-title');
    const subtitle = document.getElementById('auth-subtitle');

    const loginError = document.getElementById('login-error');
    const signupError = document.getElementById('signup-error');

    if (loginError) loginError.style.display = 'none';
    if (signupError) signupError.style.display = 'none';

    if (!loginForm || !signupForm || tabs.length < 2) {
        return;
    }

    if (tab === 'login') {

        tabs[0].classList.add('active');
        tabs[1].classList.remove('active');

        loginForm.classList.add('active');
        signupForm.classList.remove('active');

        if (title) title.textContent = 'Welcome Back';

        if (subtitle) {
            subtitle.textContent = 'Enter your credentials to access CoreSync.';
        }

    } else {

        tabs[1].classList.add('active');
        tabs[0].classList.remove('active');

        signupForm.classList.add('active');
        loginForm.classList.remove('active');

        if (title) title.textContent = 'Create an Account';

        if (subtitle) {
            subtitle.textContent = 'Sign up to start planning your PC build.';
        }
    }
}

// =========================================================
// PASSWORD VISIBILITY
// =========================================================

function togglePassword(inputId, icon) {

    const input = document.getElementById(inputId);

    if (!input || !icon) return;

    const eyeOpen = `
        <svg width="18" height="18" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
            <circle cx="12" cy="12" r="3"></circle>
        </svg>
    `;

    const eyeClosed = `
        <svg width="18" height="18" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
            <line x1="1" y1="1" x2="23" y2="23"></line>
        </svg>
    `;

    if (input.type === 'password') {

        input.type = 'text';
        icon.innerHTML = eyeOpen;

    } else {

        input.type = 'password';
        icon.innerHTML = eyeClosed;
    }
}

// =========================================================
// PASSWORD STRENGTH METER
// =========================================================

function checkPasswordStrength(password) {

    const bars = document.querySelectorAll('.pw-bar');

    let strength = 0;

    // Match the backend's minimum password length.
    if (password.length >= 8) strength++;

    if (password.length >= 10) strength++;

    if (/[A-Z]/.test(password)) strength++;

    if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) {
        strength++;
    }

    bars.forEach(bar => {
        bar.className = 'pw-bar';
    });

    if (password.length === 0) return;

    const activeBars = Math.min(strength, bars.length);

    for (let i = 0; i < activeBars; i++) {

        if (strength <= 2) {

            bars[i].classList.add('active-weak');

        } else if (strength === 3) {

            bars[i].classList.add('active-medium');

        } else {

            bars[i].classList.add('active-strong');
        }
    }
}

// =========================================================
// TOAST NOTIFICATIONS
// =========================================================

function showToast(message, type = 'success') {

    const container = document.getElementById('toast-container');

    if (!container) {
        console.log(message);
        return;
    }

    const toast = document.createElement('div');

    toast.className = `toast ${type}`;

    const iconContainer = document.createElement('div');
    iconContainer.className = 'toast-icon';

    const iconSvg = type === 'success'
        ? `
            <svg width="20" height="20" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
        `
        : `
            <svg width="20" height="20" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2"
                stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
        `;

    // SVG is static application markup.
    iconContainer.innerHTML = iconSvg;

    const messageElement = document.createElement('div');

    // Never insert server-provided messages as HTML.
    messageElement.textContent = String(message);

    toast.appendChild(iconContainer);
    toast.appendChild(messageElement);

    container.appendChild(toast);

    setTimeout(() => {

        toast.style.animation = 'slideIn 0.3s reverse forwards';

        setTimeout(() => toast.remove(), 300);

    }, 3000);
}

// =========================================================
// LOADING STATE
// =========================================================

function setLoading(btnId, isLoading) {

    const btn = document.getElementById(btnId);

    if (!btn) return;

    const spinner = btn.querySelector('.spinner');

    btn.disabled = isLoading;

    if (spinner) {
        spinner.style.display = isLoading ? 'inline-block' : 'none';
    }
}

// =========================================================
// API RESPONSE HANDLER
// =========================================================

async function readApiResponse(response) {

    let data;

    try {

        data = await response.json();

    } catch (error) {

        throw new Error('The server returned an invalid response.');
    }

    if (!response.ok && data.status !== 'error') {
        throw new Error('The server could not process your request.');
    }

    return data;
}

// =========================================================
// LOGIN
// =========================================================

async function handleLogin(e) {

    e.preventDefault();

    const email = document.getElementById('login-email').value.trim();

    const password = document.getElementById('login-password').value;

    const errorBox = document.getElementById('login-error');

    if (errorBox) {
        errorBox.style.display = 'none';
    }

    if (!email || !password) {

        const message = 'Please enter your email and password.';

        if (errorBox) {
            errorBox.textContent = message;
            errorBox.style.display = 'block';
        }

        showToast(message, 'error');

        return;
    }

    setLoading('login-btn', true);

    try {

        const response = await fetch('../backend/auth.php?action=login', {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            credentials: 'include',

            body: JSON.stringify({
                email,
                password
            })
        });

        const data = await readApiResponse(response);

        if (data.status !== 'success' || !data.user) {

            throw new Error(data.message || 'Login failed.');
        }

        // Keep the token available during this page session.
        // Protected pages should obtain their own token through auth.php?action=check.
        authCsrfToken = data.csrf_token || '';

        showToast('Login successful! Welcome back.', 'success');

        const userRole = data.user.role;

        if (userRole !== 'admin' && userRole !== 'user') {

            throw new Error('Your account role is invalid.');
        }

        // Redirect after a short notification delay.
        setTimeout(() => {

            if (userRole === 'admin') {

                window.location.href = 'admin.html';

            } else {

                window.location.href = 'dashboard.html';
            }

        }, 800);

    } catch (error) {

        console.error('Login error:', error);

        const message = error.message || 'Server connection failed.';

        if (errorBox) {
            errorBox.textContent = message;
            errorBox.style.display = 'block';
        }

        showToast(message, 'error');

        setLoading('login-btn', false);
    }
}

// =========================================================
// REGISTER
// =========================================================

async function handleRegister(e) {

    e.preventDefault();

    const full_name = document.getElementById('signup-name').value.trim();

    const email = document.getElementById('signup-email').value.trim();

    const password = document.getElementById('signup-password').value;

    const errorBox = document.getElementById('signup-error');

    if (errorBox) {
        errorBox.style.display = 'none';
    }

    // Basic frontend validation.
    if (!full_name || !email || !password) {

        const message = 'Please complete all required fields.';

        if (errorBox) {
            errorBox.textContent = message;
            errorBox.style.display = 'block';
        }

        showToast(message, 'error');

        return;
    }

    if (password.length < 8) {

        const message = 'Password must contain at least 8 characters.';

        if (errorBox) {
            errorBox.textContent = message;
            errorBox.style.display = 'block';
        }

        showToast(message, 'error');

        return;
    }

    setLoading('signup-btn', true);

    try {

        const response = await fetch('../backend/auth.php?action=register', {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            credentials: 'include',

            body: JSON.stringify({
                full_name,
                email,
                password
            })
        });

        const data = await readApiResponse(response);

        if (data.status !== 'success') {

            throw new Error(data.message || 'Registration failed.');
        }

        showToast('Account created successfully!', 'success');

        setTimeout(() => {

            switchTab('login');

            document.getElementById('login-email').value = email;

            document.getElementById('signup-form').reset();

            const strengthContainer = document.getElementById('pw-strength');

            if (strengthContainer) {

                strengthContainer.querySelectorAll('.pw-bar').forEach(bar => {
                    bar.className = 'pw-bar';
                });
            }

            setLoading('signup-btn', false);

        }, 1000);

    } catch (error) {

        console.error('Registration error:', error);

        const message = error.message || 'Server connection failed.';

        if (errorBox) {
            errorBox.textContent = message;
            errorBox.style.display = 'block';
        }

        showToast(message, 'error');

        setLoading('signup-btn', false);
    }
}
