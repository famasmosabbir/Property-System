
const API_BASE_URL = "http://https://property-system-t0ul.onrender.com/api";

// ================= GET LOCAL STORAGE DATA =================

function getStoredData(key) {
    try {
        const data = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(data) ? data : [];
    } catch (error) {
        return [];
    }
}

// ================= GET TOKEN =================

function getToken() {
    return localStorage.getItem("token");
}

// ================= API REQUEST =================

async function fetchAPI(endpoint) {
    const token = getToken();

    if (!token) {
        throw new Error("Login token not found. Please login again.");
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "GET",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to load data");
    }

    return data;
}

// ================= REFRESH DASHBOARD =================

async function refreshDashboard() {
    const elements = {
        total: document.getElementById("totalProperties"),
        available: document.getElementById("availableProperties"),
        occupied: document.getElementById("occupiedProperties"),
        maintenance: document.getElementById("pendingMaintenance"),
        income: document.getElementById("monthlyRentalIncome"),
        tenants: document.getElementById("activeTenants")
    };

    Object.values(elements).forEach(function(element) {
        if (element) element.textContent = "...";
    });

    try {
        // Fetch landlord properties
        const propertyData = await fetchAPI("/properties/my-properties");

        const properties = Array.isArray(propertyData.properties)
            ? propertyData.properties
            : [];

        // Fetch landlord leases
        const leaseData = await fetchAPI("/leases/my-leases");

        const leases = Array.isArray(leaseData.leases)
            ? leaseData.leases
            : [];

        // Total properties
        const total = properties.length;

        // Available properties
        const available = properties.filter(function(property) {
            return String(property.status || "").toLowerCase() === "available";
        }).length;

        // Active leases
        const activeLeases = leases.filter(function(lease) {
            return String(lease.status || "").toLowerCase() === "active";
        });

        // Unique occupied properties
        const occupiedPropertyIds = new Set();

        activeLeases.forEach(function(lease) {
            const propertyId = lease.property?._id || lease.property;

            if (propertyId) {
                occupiedPropertyIds.add(String(propertyId));
            }
        });

        const occupied = occupiedPropertyIds.size;

        // Monthly rental income from Active leases
        const monthlyIncome = activeLeases.reduce(function(total, lease) {
            return total + (Number(lease.monthlyRent) || 0);
        }, 0);

        // Unique active tenants
        const activeTenantIds = new Set();

        activeLeases.forEach(function(lease) {
            const tenantId = lease.tenant?._id || lease.tenant;

            if (tenantId) {
                activeTenantIds.add(String(tenantId));
            }
        });

        const activeTenantCount = activeTenantIds.size;

        // Update dashboard cards
        if (elements.total) elements.total.textContent = total;

        if (elements.available) {
            elements.available.textContent = available;
        }

        if (elements.occupied) {
            elements.occupied.textContent = occupied;
        }

        if (elements.income) {
            elements.income.textContent = "৳" +
                monthlyIncome.toLocaleString("en-BD");
        }

        if (elements.tenants) {
            elements.tenants.textContent = activeTenantCount;
        }

        console.log("Properties:", properties);
        console.log("Leases:", leases);
        console.log("Monthly Rental Income:", monthlyIncome);
        console.log("Active Tenants:", activeTenantCount);

    } catch (error) {
        console.error("Dashboard API Error:", error);

        if (elements.total) elements.total.textContent = "Error";
        if (elements.available) elements.available.textContent = "Error";
        if (elements.occupied) elements.occupied.textContent = "Error";
        if (elements.income) elements.income.textContent = "Error";
        if (elements.tenants) elements.tenants.textContent = "Error";
    }

    // ================= EXISTING MAINTENANCE SYSTEM =================

    const requests = getStoredData("maintenanceRequests");

    const pending = requests.filter(function(request) {
        return String(request.status || "").toLowerCase() === "pending";
    }).length;

    if (elements.maintenance) {
        elements.maintenance.textContent = pending;
    }

    displayRecentMaintenance(requests);
}

// ================= DISPLAY RECENT MAINTENANCE =================

function displayRecentMaintenance(requests) {
    const container = document.getElementById("recentMaintenance");

    if (!container) return;

    container.innerHTML = "";

    if (!requests || requests.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No maintenance requests yet.";
        container.appendChild(message);
        return;
    }

    const recentRequests = requests.slice(-5).reverse();

    recentRequests.forEach(function(request) {
        const item = document.createElement("div");
        item.className = "recent-maintenance-item";

        const title = document.createElement("h3");
        title.textContent = request.problem || "Maintenance Request";

        const property = document.createElement("p");
        property.textContent = "Property: " +
            (request.property || "N/A");

        const status = document.createElement("span");
        status.className = "maintenance-status";
        status.textContent = request.status || "Pending";

        item.appendChild(title);
        item.appendChild(property);
        item.appendChild(status);

        container.appendChild(item);
    });
}

// ================= LOAD DASHBOARD =================

document.addEventListener("DOMContentLoaded", function() {
    let user = null;

    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
        user = null;
    }

    if (!getToken() || !user || user.role !== "landlord") {
        alert("Please login with your landlord account.");
        window.location.replace("index.html");
        return;
    }

    refreshDashboard();
});
