/* =========================================================
   CORESYNC - PC BUILDER
========================================================= */

const API = {
    components: "../backend/components.php",
    builds: "../backend/builds.php",
    auth: "../backend/auth.php"
};

const PRICE_VARIATION = 0.05;

const CATEGORY_ORDER = [
    "cpu",
    "motherboard",
    "ram",
    "gpu",
    "storage",
    "power supply",
    "psu",
    "case",
    "cooling"
];

let availableComponents = [];
let selectedComponents = {};
let confirmAction = null;
let savedBuilds = [];

// NEW: Tracking variables for Editing/Updating
let editingBuildId = null;
let currentViewedBuildId = null;

let csrfToken = "";
let isAuthenticated = false;
let isRedirecting = false;

/* =========================================================
   INITIALIZATION
========================================================= */

document.addEventListener("DOMContentLoaded", async () => {

    const confirmButton = document.getElementById("confirm-btn");

    if (confirmButton) {
        confirmButton.addEventListener("click", () => {
            if (typeof confirmAction === "function") {
                confirmAction();
            }
        });
    }

    // Close profile dropdown when clicking outside
    document.addEventListener("click", (event) => {

        const container = document.getElementById(
            "profile-menu-container"
        );

        if (container && !container.contains(event.target)) {

            const dropdown = document.getElementById(
                "profile-dropdown"
            );

            const trigger = document.getElementById(
                "profile-trigger"
            );

            dropdown?.classList.remove("active");
            trigger?.setAttribute("aria-expanded", "false");
        }
    });

    // Authenticate before loading protected data
    const authenticated = await loadUserProfile();

    if (!authenticated) return;

    await Promise.all([
        loadComponents(),
        loadSavedBuilds()
    ]);
});


/* =========================================================
   HELPERS
========================================================= */

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, character => {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}


function normalizeCategory(category) {

    return String(category ?? "")
        .trim()
        .toLowerCase();
}


function isPowerSupply(category) {

    const normalized = normalizeCategory(category);

    return normalized === "power supply" ||
        normalized === "psu" ||
        normalized.includes("power supply");
}


function setText(elementId, value) {

    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = value;
    }
}


function formatCurrency(amount) {

    return new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2
    }).format(Number(amount) || 0);
}


function getPriceRange(basePrice) {

    const price = Number(basePrice) || 0;

    return {
        minimum: price * (1 - PRICE_VARIATION),
        maximum: price * (1 + PRICE_VARIATION)
    };
}


function formatPriceRange(basePrice) {

    const range = getPriceRange(basePrice);

    return `${formatCurrency(range.minimum)} - ${formatCurrency(range.maximum)}`;
}


function showToast(message, type = "success") {

    const container = document.getElementById("toast-container");

    if (!container) {
        alert(message);
        return;
    }

    const toast = document.createElement("div");

    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => toast.remove(), 3500);
}


/* =========================================================
   SESSION HANDLING
========================================================= */

function handleSessionExpired() {

    if (isRedirecting) return;

    isAuthenticated = false;
    csrfToken = "";

    isRedirecting = true;

    showToast(
        "Your session has expired. Please log in again.",
        "error"
    );

    setTimeout(() => {
        window.location.href = "index.html";
    }, 1200);
}


/* =========================================================
   FETCH JSON
========================================================= */

async function fetchJSON(url, options = {}) {

    const method = (options.method || "GET").toUpperCase();

    const headers = {
        ...(options.headers || {})
    };

    // Automatically attach CSRF token to protected requests
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {

        if (!csrfToken) {
            throw new Error(
                "Security token missing. Please log in again."
            );
        }

        headers["X-CSRF-Token"] = csrfToken;
    }

    let response;

    try {

        response = await fetch(url, {
            ...options,
            method,
            credentials: "include",
            headers
        });

    } catch (error) {

        console.error("Network error:", error);

        throw new Error(
            "Unable to connect to the server. Please try again."
        );
    }

    let result;

    try {

        result = await response.json();

    } catch (error) {

        throw new Error(
            "The server returned an invalid response."
        );
    }

    if (!response.ok || result.status === "error") {

        const error = new Error(
            result.message || "Something went wrong."
        );

        error.status = response.status;

        if (response.status === 401) {
            handleSessionExpired();
        }

        throw error;
    }

    return result;
}


/* =========================================================
   CATEGORY ICONS
========================================================= */

function getCategoryIcon(category) {

    const normalized = normalizeCategory(category);

    const icons = {

        cpu: `
            <rect x="6" y="6" width="12" height="12" rx="2"/>
            <rect x="9" y="9" width="6" height="6" rx="1"/>
            <path d="M9 1v3M15 1v3M9 20v3M15 20v3"/>
            <path d="M1 9h3M1 15h3M20 9h3M20 15h3"/>
        `,

        motherboard: `
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <rect x="6" y="6" width="7" height="7" rx="1"/>
            <rect x="15" y="6" width="3" height="3"/>
            <path d="M6 16h12M15 12v4M6 16v2"/>
        `,

        ram: `
            <rect x="2" y="7" width="20" height="10" rx="1.5"/>
            <path d="M5 7V5M9 7V5M13 7V5M17 7V5"/>
            <path d="M5 17v2M9 17v2M13 17v2M17 17v2"/>
            <path d="M6 10h3v4H6zM12 10h3v4h-3zM18 10h1v4h-1z"/>
        `,

        gpu: `
            <rect x="2" y="5" width="20" height="14" rx="2"/>
            <circle cx="9" cy="12" r="3.5"/>
            <circle cx="9" cy="12" r="1"/>
            <path d="M15 9h4M15 12h4M15 15h4M5 19v2M19 19v2"/>
        `,

        storage: `
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <circle cx="11" cy="11" r="5"/>
            <circle cx="11" cy="11" r="1"/>
            <path d="m15 15 4 4"/>
        `,

        psu: `
            <rect x="2" y="4" width="20" height="16" rx="2"/>
            <circle cx="8" cy="12" r="4"/>
            <path d="M8 9v3l2 2M15 9h4M15 12h4M15 15h4"/>
        `,

        case: `
            <path d="M7 2h10l3 2v16l-3 2H7l-3-2V4z"/>
            <path d="M12 3v18M7 6h2M7 9h2"/>
        `,

        cooling: `
            <circle cx="12" cy="12" r="9"/>
            <circle cx="12" cy="12" r="2"/>
            <path d="M12 10c-2-5 1-6 2-5M14 12c5-2 6 1 5 2M12 14c2 5-1 6-2 5M10 12c-5 2-6-1-5-2"/>
        `,

        default: `
            <rect x="4" y="4" width="16" height="16" rx="2"/>
            <path d="M8 8h8v8H8z"/>
        `
    };

    let key = normalized;

    if (key.includes("motherboard")) {
        key = "motherboard";
    }
    else if (key.includes("power supply") || key === "psu") {
        key = "psu";
    }
    else if (
        key.includes("storage") ||
        key.includes("ssd") ||
        key.includes("hdd")
    ) {
        key = "storage";
    }
    else if (
        key.includes("cooling") ||
        key.includes("fan")
    ) {
        key = "cooling";
    }
    else if (
        key.includes("ram") ||
        key.includes("memory")
    ) {
        key = "ram";
    }
    else if (
        key.includes("gpu") ||
        key.includes("graphics")
    ) {
        key = "gpu";
    }
    else if (
        key.includes("cpu") ||
        key.includes("processor")
    ) {
        key = "cpu";
    }
    else if (key.includes("case")) {
        key = "case";
    }

    return `
        <svg
            viewBox="0 0 24 24"
            width="32"
            height="32"
            fill="none"
            stroke="currentColor"
            stroke-width="1.35"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            ${icons[key] || icons.default}
        </svg>
    `;
}


/* =========================================================
   VIEW SWITCHING
========================================================= */

function switchView(view) {

    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    const builderView = document.getElementById("view-builder");
    const buildsView = document.getElementById("view-my-builds");

    const builderTab = document.getElementById("tab-builder");
    const buildsTab = document.getElementById("tab-my-builds");

    if (!builderView || !buildsView) return;

    if (view === "my-builds") {

        builderView.style.display = "none";
        buildsView.style.display = "block";

        builderTab?.classList.remove("active");
        buildsTab?.classList.add("active");

        loadSavedBuilds();

    } else {

        builderView.style.display = "grid";
        buildsView.style.display = "none";

        builderTab?.classList.add("active");
        buildsTab?.classList.remove("active");
    }
}


/* =========================================================
   USER PROFILE
========================================================= */

async function loadUserProfile() {

    try {

        const result = await fetchJSON(
            `${API.auth}?action=check`,
            {
                method: "GET"
            }
        );

        if (!result.user || !result.csrf_token) {
            throw new Error(
                "Invalid authentication response."
            );
        }

        const user = result.user;

        // Store authentication information
        csrfToken = result.csrf_token;
        isAuthenticated = true;

        const fullName = user.name || "User";
        const email = user.email || "";

        const initial = fullName.charAt(0).toUpperCase();

        setText("user-name", fullName);
        setText("dropdown-name", fullName);
        setText("user-email", email);
        setText("user-avatar", initial);
        setText("dropdown-avatar", initial);

        return true;

    } catch (error) {

        console.error("Profile loading error:", error);

        isAuthenticated = false;
        csrfToken = "";

        if (error.status === 401) {
            // fetchJSON already handles the redirect
            return false;
        }

        showToast(
            error.message || "Unable to verify your account.",
            "error"
        );

        return false;
    }
}


function toggleProfileMenu() {

    const dropdown = document.getElementById("profile-dropdown");
    const trigger = document.getElementById("profile-trigger");

    if (!dropdown) return;

    dropdown.classList.toggle("active");

    if (trigger) {

        trigger.setAttribute(
            "aria-expanded",
            dropdown.classList.contains("active")
        );
    }
}


/* =========================================================
   COMPONENTS
========================================================= */

async function loadComponents() {

    const componentList = document.getElementById(
        "component-list"
    );

    if (!componentList) return;

    componentList.innerHTML = `
        <div class="component-loading">
            Loading available components...
        </div>
    `;

    try {

        const result = await fetchJSON(API.components);

        availableComponents = Array.isArray(result.data)
            ? result.data
            : Array.isArray(result.components)
                ? result.components
                : [];

        if (availableComponents.length === 0) {

            componentList.innerHTML = `
                <div class="component-empty">
                    No components are available yet.
                </div>
            `;

            updateBuildSummary();
            return;
        }

        availableComponents.sort((a, b) => {

            const cat = normalizeCategory(a.category)
                .localeCompare(normalizeCategory(b.category));

            return cat !== 0
                ? cat
                : String(a.model_name).localeCompare(
                    String(b.model_name)
                );
        });

        renderComponentRows();
        updateBuildSummary();

    } catch (error) {

        console.error("Component loading error:", error);

        componentList.innerHTML = `
            <div class="component-empty">
                Unable to load components.<br>
                <small>${escapeHTML(error.message)}</small>
                <br><br>
                <button
                    type="button"
                    class="btn-secondary"
                    id="retry-components-btn"
                >
                    Try Again
                </button>
            </div>
        `;

        document
            .getElementById("retry-components-btn")
            ?.addEventListener("click", loadComponents);
    }
}


function renderComponentRows() {

    const componentList = document.getElementById(
        "component-list"
    );

    if (!componentList) return;

    const categories = [
        ...new Set(
            availableComponents
                .map(c => c.category)
                .filter(Boolean)
        )
    ];

    categories.sort((a, b) => {

        const ia = CATEGORY_ORDER.indexOf(
            normalizeCategory(a)
        );

        const ib = CATEGORY_ORDER.indexOf(
            normalizeCategory(b)
        );

        const oa = ia === -1 ? 999 : ia;
        const ob = ib === -1 ? 999 : ib;

        return oa - ob || String(a).localeCompare(String(b));
    });

    componentList.innerHTML = categories.map(category => {

        const normalized = normalizeCategory(category);

        const selected = selectedComponents[normalized];

        const components = availableComponents.filter(
            c => normalizeCategory(c.category) === normalized
        );

        const options = components.map(c => `
            <option
                value="${escapeHTML(c.id)}"
                ${selected && Number(selected.id) === Number(c.id)
                    ? "selected"
                    : ""}
            >
                ${escapeHTML(c.model_name)}
            </option>
        `).join("");

        const description = selected
            ? `${selected.model_name}${selected.specs
                ? " - " + selected.specs
                : ""}`
            : "Select a component to view its details";

        return `
            <div class="component-row ${selected ? "selected" : ""}">

                <div class="component-icon">
                    ${getCategoryIcon(category)}
                </div>

                <div class="component-info">

                    <h4>${escapeHTML(category)}</h4>

                    <select
                        class="component-select"
                        data-category="${escapeHTML(normalized)}"
                    >
                        <option value="">
                            Select ${escapeHTML(category)}
                        </option>

                        ${options}
                    </select>

                </div>

                <div
                    class="component-details"
                    id="details-${escapeHTML(normalized)}"
                    title="${escapeHTML(description)}"
                >
                    ${escapeHTML(description)}
                </div>

                <div
                    class="component-price"
                    id="price-${escapeHTML(normalized)}"
                >
                    ${selected
                        ? formatPriceRange(selected.price)
                        : "—"}
                </div>

                <div
                    class="component-status"
                    id="status-${escapeHTML(normalized)}"
                >
                    ${selected ? "✓" : ""}
                </div>

            </div>
        `;

    }).join("");

    // Attach event listeners safely
    componentList
        .querySelectorAll(".component-select")
        .forEach(select => {

            select.addEventListener("change", () => {

                const category = select.dataset.category;

                updateBuild(category, select);
            });
        });

    Object.keys(selectedComponents).forEach(category => {
        updateComponentDetails(category);
    });
}


function updateBuild(category, selectElement) {

    const normalized = normalizeCategory(category);

    const componentId = Number(selectElement.value);

    if (!componentId) {

        delete selectedComponents[normalized];

    } else {

        const component = availableComponents.find(
            c => Number(c.id) === componentId
        );

        if (!component) return;

        selectedComponents[normalized] = component;
    }

    updateComponentDetails(normalized);
    updateBuildSummary();
}


function updateComponentDetails(category) {

    const normalized = normalizeCategory(category);

    const component = selectedComponents[normalized];

    const details = document.getElementById(
        `details-${normalized}`
    );

    const price = document.getElementById(
        `price-${normalized}`
    );

    const status = document.getElementById(
        `status-${normalized}`
    );

    const row = details?.closest(".component-row");

    if (details) {

        const description = component
            ? `${component.model_name}${component.specs
                ? " - " + component.specs
                : ""}`
            : "Select a component to view its details";

        details.textContent = description;
        details.title = description;
    }

    if (price) {

        price.textContent = component
            ? formatPriceRange(component.price)
            : "—";
    }

    if (status) {
        status.textContent = component ? "✓" : "";
    }

    if (row) {
        row.classList.toggle("selected", Boolean(component));
    }
}


/* =========================================================
   CALCULATIONS
========================================================= */

function getSelectedParts() {

    return Object.values(selectedComponents);
}


function calculateTotalWattage() {

    return getSelectedParts().reduce((total, component) => {

        if (isPowerSupply(component.category)) {
            return total;
        }

        return total + (Number(component.wattage) || 0);

    }, 0);
}


function getPSUCapacity() {

    const psu = getSelectedParts().find(
        c => isPowerSupply(c.category)
    );

    if (!psu) return 0;

    return Number(psu.psu_wattage) ||
        Number(psu.wattage) ||
        0;
}


function calculateTotalPrice() {

    return getSelectedParts().reduce(
        (total, component) => {
            return total + (Number(component.price) || 0);
        },
        0
    );
}


/* =========================================================
   COMPATIBILITY
========================================================= */

function checkCompatibility() {

    const parts = getSelectedParts();

    const issues = [];

    const cpu = parts.find(
        c => normalizeCategory(c.category) === "cpu"
    );

    const mb = parts.find(
        c => normalizeCategory(c.category) === "motherboard"
    );

    const ram = parts.find(
        c => normalizeCategory(c.category) === "ram"
    );

    // CPU and motherboard socket compatibility
    if (cpu && mb) {

        const cpuSocket = String(cpu.socket_type || "")
            .trim()
            .toLowerCase();

        const mbSocket = String(mb.socket_type || "")
            .trim()
            .toLowerCase();

        if (
            cpuSocket &&
            mbSocket &&
            cpuSocket !== mbSocket
        ) {

            issues.push(
                `CPU socket (${cpu.socket_type}) does not match motherboard socket (${mb.socket_type}).`
            );
        }
    }

    // RAM and motherboard compatibility
    if (ram && mb) {

        const ramType = String(ram.ram_type || "")
            .trim()
            .toLowerCase();

        const mbRamType = String(mb.ram_type || "")
            .trim()
            .toLowerCase();

        if (
            ramType &&
            mbRamType &&
            ramType !== mbRamType
        ) {

            issues.push(
                `RAM type (${ram.ram_type}) does not match motherboard RAM type (${mb.ram_type}).`
            );
        }
    }

    // PSU capacity check
    const totalWattage = calculateTotalWattage();

    const psuCapacity = getPSUCapacity();

    if (totalWattage > 0 && psuCapacity > 0) {

        const recommended = Math.ceil(totalWattage * 1.25);

        if (psuCapacity < recommended) {

            issues.push(
                `Your PSU capacity (${psuCapacity}W) is below the recommended ${recommended}W for this build.`
            );
        }
    }

    return issues;
}


/* =========================================================
   BUILD SUMMARY
========================================================= */

function updateBuildSummary() {

    const totalWattage = calculateTotalWattage();

    const psuCapacity = getPSUCapacity();

    const totalPrice = calculateTotalPrice();

    const priceRange = getPriceRange(totalPrice);

    setText(
        "total-wattage",
        `${totalWattage}W`
    );

    setText(
        "psu-wattage",
        `/ ${psuCapacity}W`
    );

    setText(
        "total-price",
        totalPrice > 0
            ? `${formatCurrency(priceRange.minimum)} - ${formatCurrency(priceRange.maximum)}`
            : formatCurrency(0)
    );

    const circle = document.getElementById(
        "wattage-circle"
    );

    if (circle) {

        const percentage = psuCapacity > 0
            ? Math.min(
                (totalWattage / psuCapacity) * 100,
                100
            )
            : 0;

        circle.setAttribute(
            "stroke-dasharray",
            `${percentage}, 100`
        );

        circle.style.stroke =
            (psuCapacity > 0 && totalWattage > psuCapacity)
                ? "#ef4444"
                : "#6366f1";
    }

    updateCompatibilityStatus();
}


function updateCompatibilityStatus() {

    const statusContainer = document.getElementById(
        "compat-status"
    );

    if (!statusContainer) return;

    const parts = getSelectedParts();

    const issues = checkCompatibility();

    if (parts.length === 0) {

        statusContainer.innerHTML = `
            <span style="color:#94a3b8;">
                Select components to start your build.
            </span>
        `;

        return;
    }

    if (issues.length > 0) {

        statusContainer.innerHTML = `
            <div style="color:#ef4444;">

                <strong>Compatibility Issues</strong>

                <ul style="margin:8px 0 0 20px; font-size:12px;">
                    ${issues.map(issue => `
                        <li>${escapeHTML(issue)}</li>
                    `).join("")}
                </ul>

            </div>
        `;

        return;
    }

    statusContainer.innerHTML = `
        <span style="color:#10b981;">
            ✓ Selected parts passed basic compatibility checks.
        </span>
    `;
}


/* =========================================================
   CLEAR BUILD
========================================================= */

function clearBuild() {

    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    // Reset Edit State
    editingBuildId = null;
    document.getElementById("save-build-btn-text").textContent = "Save Build";
    document.getElementById("save-modal-title").textContent = "Name Your Build";
    document.getElementById("confirm-save-build-btn").textContent = "Save Build";
    document.getElementById("build-name-input").value = "";

    if (getSelectedParts().length === 0) {

        showToast(
            "Your build is already empty.",
            "info"
        );

        return;
    }

    Object.keys(selectedComponents).forEach(category => {
        delete selectedComponents[category];
    });

    renderComponentRows();

    updateBuildSummary();

    showToast(
        "Your build has been cleared.",
        "success"
    );
}


/* =========================================================
   SAVE / UPDATE BUILD
========================================================= */

function saveBuild() {

    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    const parts = getSelectedParts();

    if (parts.length === 0) {

        showToast(
            "Please select components before saving.",
            "error"
        );

        return;
    }

    if (checkCompatibility().length > 0) {

        showToast(
            "Please fix the compatibility issues before saving.",
            "error"
        );

        return;
    }

    const modal = document.getElementById(
        "save-build-modal"
    );

    const input = document.getElementById(
        "build-name-input"
    );

    // If creating a new build, clear the input. 
    // If updating, keep the existing name already populated by startEditingBuild()
    if (input && editingBuildId === null) {
        input.value = "";
    }

    if (modal) {

        modal.classList.add("active");

        setTimeout(() => {
            input?.focus();
        }, 100);
    }
}


function closeSaveBuildModal() {

    document
        .getElementById("save-build-modal")
        ?.classList.remove("active");
}


async function submitBuild(event) {

    event.preventDefault();

    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    const parts = getSelectedParts();

    const input = document.getElementById(
        "build-name-input"
    );

    const submitButton = document.getElementById(
        "confirm-save-build-btn"
    );

    const saveButton = document.getElementById(
        "save-build-btn"
    );

    const buildName = input?.value.trim();

    if (!buildName) {

        showToast(
            "Please enter a build name.",
            "error"
        );

        input?.focus();

        return;
    }

    if (buildName.length > 100) {

        showToast(
            "Build name must not exceed 100 characters.",
            "error"
        );

        input?.focus();

        return;
    }

    if (parts.length === 0) {

        closeSaveBuildModal();

        showToast(
            "Please select components before saving.",
            "error"
        );

        return;
    }

    if (checkCompatibility().length > 0) {

        closeSaveBuildModal();

        showToast(
            "Please fix the compatibility issues before saving.",
            "error"
        );

        return;
    }

    if (submitButton?.disabled) return;

    const isUpdate = editingBuildId !== null;

    if (submitButton) {

        submitButton.disabled = true;
        submitButton.textContent = isUpdate ? "Updating..." : "Saving...";
    }

    if (saveButton) {
        saveButton.disabled = true;
    }

    try {

        const payload = {
            id: editingBuildId, // Sends null if creating, or ID if updating
            build_name: buildName,

            total_wattage: calculateTotalWattage(),

            total_price: calculateTotalPrice(),

            components: parts.map(component => ({
                component_id: Number(component.id),
                quantity: 1
            }))
        };

        const endpoint = isUpdate 
            ? `${API.builds}?action=update` 
            : `${API.builds}?action=create`;

        const method = isUpdate ? "PUT" : "POST";

        const result = await fetchJSON(
            endpoint,
            {
                method: method,

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(payload)
            }
        );

        closeSaveBuildModal();

        showToast(
            result.message || (isUpdate ? "Your PC build has been updated!" : "Your PC build has been saved!"),
            "success"
        );

        // Reset editing state
        if (isUpdate) {
            editingBuildId = null;
            document.getElementById("save-build-btn-text").textContent = "Save Build";
            document.getElementById("save-modal-title").textContent = "Name Your Build";
            document.getElementById("confirm-save-build-btn").textContent = "Save Build";
            document.getElementById("build-name-input").value = "";
            switchView('my-builds'); // Optional: redirect to My Builds after update
        }

        await loadSavedBuilds();

    } catch (error) {

        console.error("Save/Update build error:", error);

        showToast(
            error.message || "Unable to save your build.",
            "error"
        );

    } finally {

        if (submitButton) {

            submitButton.disabled = false;
            submitButton.textContent = isUpdate ? "Update Build" : "Save Build";
        }

        if (saveButton) {
            saveButton.disabled = false;
        }
    }
}


/* =========================================================
   MY BUILDS
========================================================= */
async function loadSavedBuilds() {

    const grid = document.getElementById("saved-builds-grid");

    if (!grid) return;
    if (!isAuthenticated) return;

    grid.innerHTML = `
        <div class="component-loading">
            Loading your saved builds...
        </div>
    `;

    try {
        const result = await fetchJSON(`${API.builds}?action=list`);
        savedBuilds = Array.isArray(result.data) ? result.data : [];

        if (savedBuilds.length === 0) {
            grid.innerHTML = `
                <div class="component-empty">
                    You haven't saved any builds yet.
                </div>
            `;
            return;
        }
        
        grid.innerHTML = savedBuilds.map(build => {
            const buildId = Number(build.id);
            return `
                <div class="saved-build-card">
                    <div class="card-top">
                        <h4 class="build-title">${escapeHTML(build.build_name)}</h4>
                        <div class="card-badge">Saved</div>
                    </div>

                    <div class="saved-build-meta">
                        <div class="meta-row">
                            <span class="meta-label">Wattage</span>
                            <span class="meta-value">${Number(build.total_wattage) || 0}W</span>
                        </div>
                        <div class="meta-row">
                            <span class="meta-label">Price</span>
                            <span class="meta-value price-tag">${formatPriceRange(build.total_price)}</span>
                        </div>
                        <div class="meta-row">
                            <span class="meta-label">Parts</span>
                            <span class="meta-value">${Number(build.component_count) || 0}</span>
                        </div>
                    </div>

                    <div class="saved-build-actions">
                        <button
                            type="button"
                            class="action-btn view-build-btn"
                            data-build-id="${buildId}"
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                            View
                        </button>
                        <button
                            type="button"
                            class="action-btn rename-build-btn"
                            data-build-id="${buildId}"
                            data-build-name="${escapeHTML(build.build_name)}"
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                            Rename
                        </button>
                        <button
                            type="button"
                            class="action-btn delete-build-btn"
                            data-build-id="${buildId}"
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                            Delete
                        </button>
                    </div>
                </div>
            `;
        }).join("");

        // Attach View Details Listeners
        grid.querySelectorAll(".view-build-btn").forEach(button => {
            button.addEventListener("click", () => {
                loadBuildDetails(Number(button.dataset.buildId));
            });
        });

        // Attach Delete Listeners
        grid.querySelectorAll(".delete-build-btn").forEach(button => {
            button.addEventListener("click", () => {
                deleteBuild(Number(button.dataset.buildId));
            });
        });

        // Attach Rename Listeners
        grid.querySelectorAll(".rename-build-btn").forEach(button => {
            button.addEventListener("click", () => {
                openRenameModal(
                    Number(button.dataset.buildId),
                    button.dataset.buildName
                );
            });
        });

    } catch (error) {
        console.error("Load builds error:", error);
        grid.innerHTML = `
            <div class="component-empty">
                Unable to load saved builds.
                <br>
                <small>${escapeHTML(error.message)}</small>
            </div>
        `;
    }
}

/* =========================================================
   LOAD BUILD DETAILS
========================================================= */

async function loadBuildDetails(buildId) {

    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    if (!Number.isInteger(Number(buildId)) || Number(buildId) <= 0) {
        showToast("Invalid build ID.", "error");
        return;
    }

    const modal = document.getElementById(
        "build-details-modal"
    );

    const componentContainer = document.getElementById(
        "build-details-components"
    );

    if (!modal || !componentContainer) {

        showToast(
            "Build details modal was not found.",
            "error"
        );

        return;
    }

    // Save currently viewed ID for the Edit button
    currentViewedBuildId = buildId;

    // Show modal immediately
    modal.classList.add("active");

    componentContainer.innerHTML = `
        <div class="component-loading">
            Loading build details...
        </div>
    `;

    setText("details-build-name", "Loading...");
    setText("details-total-wattage", "—");
    setText("details-total-price", "—");

    try {

        const result = await fetchJSON(
            `${API.builds}?action=details&id=${encodeURIComponent(buildId)}`
        );

        const build = result.data?.build;

        const components = result.data?.components || [];

        if (!build) {
            throw new Error("Build information not found.");
        }

        // Build information
        setText(
            "details-build-name",
            build.build_name
        );

        setText(
            "details-total-wattage",
            `${Number(build.total_wattage) || 0}W`
        );

        setText(
            "details-total-price",
            formatPriceRange(build.total_price)
        );

        // Empty components check
        if (!Array.isArray(components) || components.length === 0) {

            componentContainer.innerHTML = `
                <div class="component-empty">
                    No components found in this build.
                </div>
            `;

            return;
        }

        // Render selected components
        componentContainer.innerHTML = components.map(component => {

            const quantity = Number(component.quantity) || 1;

            const basePrice = Number(component.price) || 0;

            const totalComponentPrice = basePrice * quantity;

            const componentPriceRange = getPriceRange(
                totalComponentPrice
            );

            const specs = component.specs
                ? `
                    <p class="details-component-specs">
                        ${escapeHTML(component.specs)}
                    </p>
                `
                : "";

            return `
                <div class="details-component-item">

                    <div class="details-component-icon">
                        ${getCategoryIcon(component.category)}
                    </div>

                    <div class="details-component-info">

                        <span class="details-component-category">
                            ${escapeHTML(component.category)}
                        </span>

                        <h5>
                            ${escapeHTML(component.model_name)}
                        </h5>

                        ${specs}

                        <span class="details-component-quantity">
                            Quantity: ${quantity}
                        </span>

                    </div>

                    <div class="details-component-price">

                        ${formatCurrency(componentPriceRange.minimum)}

                        <span>
                            to ${formatCurrency(componentPriceRange.maximum)}
                        </span>

                    </div>

                </div>
            `;

        }).join("");

    } catch (error) {

        console.error("Build details error:", error);

        componentContainer.innerHTML = `
            <div class="component-empty">
                Unable to load build details.
                <br>
                <small>${escapeHTML(error.message)}</small>
            </div>
        `;

        showToast(
            "Unable to load build details.",
            "error"
        );
    }
}


/* =========================================================
   CLOSE BUILD DETAILS MODAL
========================================================= */

function closeBuildDetailsModal() {

    document
        .getElementById("build-details-modal")
        ?.classList.remove("active");
        
    currentViewedBuildId = null; // Reset viewed ID
}

/* =========================================================
   EDIT / UPDATE BUILD LOGIC
========================================================= */

// Triggered by the "Edit Configuration" button inside the Details Modal
function editCurrentBuild() {
    if (!currentViewedBuildId) return;
    startEditingBuild(currentViewedBuildId);
}

// Core function to fetch build and load it into the builder UI
async function startEditingBuild(buildId) {
    if (!isAuthenticated) return;

    try {
        // Fetch fresh data for this build to ensure we have the exact components
        const result = await fetchJSON(
            `${API.builds}?action=details&id=${encodeURIComponent(buildId)}`
        );

        const build = result.data?.build;
        const components = result.data?.components || [];

        if (!build) throw new Error("Build not found.");

        // Set editing state
        editingBuildId = buildId;

        // Clear current builder state
        selectedComponents = {};

        // Map fetched components back into the builder's selectedComponents object
        components.forEach(comp => {
            const normalized = normalizeCategory(comp.category);
            
            // Find the component in availableComponents to ensure full data is present
            const fullComponent = availableComponents.find(
                c => Number(c.id) === Number(comp.component_id || comp.id)
            );

            if (fullComponent) {
                selectedComponents[normalized] = fullComponent;
            } else {
                // Fallback in case the component was removed from the database but exists in the build
                selectedComponents[normalized] = comp;
            }
        });

        // Update UI
        renderComponentRows();
        updateBuildSummary();

        // Change UI texts to "Update" mode
        document.getElementById("save-build-btn-text").textContent = "Update Build";
        document.getElementById("save-modal-title").textContent = "Update Build Name";
        document.getElementById("confirm-save-build-btn").textContent = "Update Build";
        document.getElementById("build-name-input").value = build.build_name;

        // Close modals and switch to builder view
        closeBuildDetailsModal();
        switchView('builder');
        
        showToast("Editing build. Make your changes and click 'Update Build'.", "info");

    } catch (error) {
        console.error("Start edit error:", error);
        showToast(error.message || "Failed to load build for editing.", "error");
    }
}


/* =========================================================
   DELETE BUILD
========================================================= */

function deleteBuild(id) {

    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    const buildId = Number(id);

    if (!Number.isInteger(buildId) || buildId <= 0) {

        showToast(
            "Invalid build ID.",
            "error"
        );

        return;
    }

    setText(
        "confirm-title",
        "Delete Build"
    );

    setText(
        "confirm-message",
        "Are you sure you want to delete this build? This action cannot be undone."
    );

    const confirmButton = document.getElementById(
        "confirm-btn"
    );

    if (confirmButton) {
        confirmButton.textContent = "Yes, Delete";
    }

    confirmAction = async () => {

        if (confirmButton) {
            confirmButton.disabled = true;
            confirmButton.textContent = "Deleting...";
        }

        try {

            await fetchJSON(
                `${API.builds}?action=delete&id=${encodeURIComponent(buildId)}`,
                {
                    method: "DELETE"
                }
            );

            showToast(
                "Build deleted successfully.",
                "success"
            );

            await loadSavedBuilds();

        } catch (error) {

            console.error("Delete build error:", error);

            showToast(
                error.message || "Unable to delete build.",
                "error"
            );

        } finally {

            if (confirmButton) {
                confirmButton.disabled = false;
            }

            closeConfirmModal();
        }
    };

    document
        .getElementById("confirm-modal")
        ?.classList.add("active");
}


/* =========================================================
   LOGOUT
========================================================= */

function confirmLogout() {

    setText(
        "confirm-title",
        "Confirm Logout"
    );

    setText(
        "confirm-message",
        "Are you sure you want to log out of your account?"
    );

    const confirmButton = document.getElementById(
        "confirm-btn"
    );

    if (confirmButton) {
        confirmButton.textContent = "Yes, Logout";
    }

    confirmAction = logoutUser;

    document
        .getElementById("confirm-modal")
        ?.classList.add("active");
}


function closeConfirmModal() {

    document
        .getElementById("confirm-modal")
        ?.classList.remove("active");

    confirmAction = null;
}


async function logoutUser() {

    const confirmButton = document.getElementById(
        "confirm-btn"
    );

    if (confirmButton) {
        confirmButton.disabled = true;
        confirmButton.textContent = "Logging out...";
    }

    try {

        await fetchJSON(
            `${API.auth}?action=logout`,
            {
                method: "POST"
            }
        );

        // Clear local authentication information
        csrfToken = "";
        isAuthenticated = false;

        window.location.href = "index.html";

    } catch (error) {

        console.error("Logout error:", error);

        showToast(
            error.message || "Unable to log out. Please try again.",
            "error"
        );

    } finally {

        if (confirmButton) {
            confirmButton.disabled = false;
        }

        closeConfirmModal();
    }
}

/* =========================================================
   RENAME BUILD
========================================================= */

function openRenameModal(buildId, currentName) {
    if (!isAuthenticated) {
        showToast("Please log in first.", "error");
        return;
    }

    const modal = document.getElementById("rename-build-modal");
    const idInput = document.getElementById("rename-build-id");
    const nameInput = document.getElementById("rename-build-input");

    if (!modal || !idInput || !nameInput) {
        showToast("Rename modal not found in HTML.", "error");
        return;
    }

    idInput.value = buildId;
    nameInput.value = currentName;
    
    modal.classList.add("active");
    
    setTimeout(() => {
        nameInput.focus();
        nameInput.select();
    }, 100);
}

function closeRenameModal() {
    document.getElementById("rename-build-modal")?.classList.remove("active");
}

async function submitRename(event) {
    event.preventDefault();

    if (!isAuthenticated) return;

    const idInput = document.getElementById("rename-build-id");
    const nameInput = document.getElementById("rename-build-input");
    const submitButton = document.getElementById("confirm-rename-btn");

    const buildId = Number(idInput?.value);
    const newName = nameInput?.value.trim();

    if (!newName) {
        showToast("Please enter a build name.", "error");
        nameInput?.focus();
        return;
    }

    if (newName.length > 100) {
        showToast("Build name must not exceed 100 characters.", "error");
        nameInput?.focus();
        return;
    }

    if (submitButton?.disabled) return;

    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Updating...";
    }

    try {
        const result = await fetchJSON(`${API.builds}?action=update`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                id: buildId,
                build_name: newName
            })
        });

        closeRenameModal();
        showToast(result.message || "Build renamed successfully!", "success");

        // Reload the grid to reflect the new name
        await loadSavedBuilds();

    } catch (error) {
        console.error("Rename build error:", error);
        showToast(error.message || "Unable to rename build.", "error");
    } finally {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = "Update Name";
        }
    }
}