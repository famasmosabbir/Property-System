
const API_URL = "http://https://property-system-t0ul.onrender.com/api/payments";

const paymentForm = document.getElementById("paymentForm");
const paymentTableBody = document.getElementById("paymentTableBody");

// Get login token
function getToken() {
    return localStorage.getItem("token");
}

// API request helper
async function apiRequest(url, options = {}) {
    const token = getToken();

    if (!token) {
        throw new Error("Login session not found. Please login again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// Prepare landlord payment management page
function setupPaymentPage() {
    // Landlord cannot manually create tenant payments
    const formContainer = document.querySelector(".form-container");

    if (formContainer) {
        formContainer.style.display = "none";
    }

    // Update table headings
    const headerRow = document.querySelector("table thead tr");

    if (headerRow) {
        headerRow.innerHTML = `
            <th>Tenant</th>
            <th>Property</th>
            <th>Amount</th>
            <th>Billing Month</th>
            <th>Due Date</th>
            <th>Payment Date</th>
            <th>Status</th>
            <th>Actions</th>
        `;
    }
}

// Load payments from MongoDB
async function loadPayments() {
    try {
        paymentTableBody.innerHTML = `
            <tr>
                <td colspan="8">Loading payment records...</td>
            </tr>
        `;

        const data = await apiRequest(`${API_URL}/my-payments`);

        displayPayments(data.payments || []);

    } catch (error) {
        paymentTableBody.innerHTML = `
            <tr>
                <td colspan="8">${error.message}</td>
            </tr>
        `;

        console.error("Payment loading error:", error);
    }
}

// Display payment records
function displayPayments(payments) {
    paymentTableBody.innerHTML = "";

    if (!payments.length) {
        paymentTableBody.innerHTML = `
            <tr>
                <td colspan="8">No payment records found.</td>
            </tr>
        `;
        return;
    }

    payments.forEach(payment => {
        const row = document.createElement("tr");

        const tenantName = payment.tenant?.name || "Unknown Tenant";

        const property = payment.lease?.property;

        const propertyName =
            property && typeof property === "object"
                ? property.propertyName || property.name || property.title || "Property"
                : property
                    ? "Property ID: " + property
                    : "Unknown Property";

        const amount = Number(payment.amount || 0);

        const billingMonth = payment.billingMonth || "N/A";

        const dueDate = payment.dueDate
            ? new Date(payment.dueDate).toLocaleDateString()
            : "N/A";

        const paymentDate = payment.paymentDate
            ? new Date(payment.paymentDate).toLocaleDateString()
            : "N/A";

        row.insertCell(0).textContent = tenantName;
        row.insertCell(1).textContent = propertyName;

        row.insertCell(2).textContent =
            "৳" + amount.toLocaleString("en-BD");

        row.insertCell(3).textContent = billingMonth;
        row.insertCell(4).textContent = dueDate;
        row.insertCell(5).textContent = paymentDate;
        row.insertCell(6).textContent = payment.status;

        const actionCell = row.insertCell(7);

        if (payment.status === "Pending") {
            const completeButton = document.createElement("button");

            completeButton.type = "button";
            completeButton.textContent = "Completed";

            completeButton.onclick = function() {
                updatePaymentStatus(payment._id, "Completed");
            };

            const failedButton = document.createElement("button");

            failedButton.type = "button";
            failedButton.textContent = "Failed";

            failedButton.style.marginLeft = "5px";

            failedButton.onclick = function() {
                updatePaymentStatus(payment._id, "Failed");
            };

            actionCell.append(completeButton, failedButton);

        } else {
            actionCell.textContent = "No action";
        }

        paymentTableBody.appendChild(row);
    });
}

// Update payment status
async function updatePaymentStatus(paymentId, status) {
    const confirmation = confirm(
        `Are you sure you want to mark this payment as ${status}?`
    );

    if (!confirmation) {
        return;
    }

    try {
        const data = await apiRequest(
            `${API_URL}/${paymentId}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({ status })
            }
        );

        alert(data.message || "Payment status updated successfully.");

        await loadPayments();

    } catch (error) {
        alert(error.message);
        console.error("Payment update error:", error);
    }
}

// Refresh payment records
function refreshPayments() {
    loadPayments();
}

// Start page
setupPaymentPage();
loadPayments();
