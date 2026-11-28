
const tenantForm = document.getElementById("tenantForm");

const API = "http://https://property-system-t0ul.onrender.com/api";
const SERVER_URL = "http://https://property-system-t0ul.onrender.com";


// ================= TENANT MANAGEMENT =================

function getTenants() {
    return JSON.parse(localStorage.getItem("tenants")) || [];
}


function addTenant() {
    const name = document.getElementById("tenantName").value.trim();
    const email = document.getElementById("tenantEmail").value.trim();
    const phone = document.getElementById("tenantPhone").value.trim();
    const property = document.getElementById("tenantProperty").value.trim();
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;
    const indexValue = document.getElementById("editTenantIndex").value;

    if (!name || !email || !phone || !property || !startDate || !endDate) {
        alert("Please fill all fields.");
        return;
    }

    if (endDate < startDate) {
        alert("Lease end date must be after the start date.");
        return;
    }

    const tenants = getTenants();

    const tenant = {
        name,
        email,
        phone,
        property,
        startDate,
        endDate
    };

    if (indexValue !== "") {
        tenants[Number(indexValue)] = tenant;
    } else {
        tenants.push(tenant);
    }

    localStorage.setItem("tenants", JSON.stringify(tenants));

    clearTenantForm();
    displayTenants();

    alert(indexValue !== "" ? "Tenant updated successfully!" : "Tenant added successfully!");
}


// ================= DISPLAY TENANTS =================

function displayTenants() {
    const tbody = document.getElementById("tenantTableBody");

    if (!tbody) return;

    tbody.innerHTML = "";

    const tenants = getTenants();

    tenants.forEach(function(tenant, index) {
        const row = tbody.insertRow();

        row.insertCell(0).textContent = tenant.name;
        row.insertCell(1).textContent = tenant.email;
        row.insertCell(2).textContent = tenant.phone;
        row.insertCell(3).textContent = tenant.property;
        row.insertCell(4).textContent = tenant.startDate;
        row.insertCell(5).textContent = tenant.endDate;

        const actionCell = row.insertCell(6);

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.type = "button";

        editButton.onclick = function() {
            editTenant(index);
        };

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.type = "button";

        deleteButton.onclick = function() {
            deleteTenant(index);
        };

        actionCell.append(
            editButton,
            document.createTextNode(" "),
            deleteButton
        );
    });
}


// ================= EDIT TENANT =================

function editTenant(index) {
    const tenants = getTenants();
    const tenant = tenants[index];

    if (!tenant) return;

    document.getElementById("tenantName").value = tenant.name;
    document.getElementById("tenantEmail").value = tenant.email;
    document.getElementById("tenantPhone").value = tenant.phone;
    document.getElementById("tenantProperty").value = tenant.property;
    document.getElementById("startDate").value = tenant.startDate;
    document.getElementById("endDate").value = tenant.endDate;

    document.getElementById("editTenantIndex").value = index;

    document.getElementById("formTitle").textContent = "Update Tenant";
    document.getElementById("tenantSubmit").textContent = "Update Tenant";
    document.getElementById("cancelEdit").hidden = false;

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


// ================= DELETE TENANT =================

function deleteTenant(index) {
    if (!confirm("Are you sure you want to delete this tenant?")) {
        return;
    }

    const tenants = getTenants();

    tenants.splice(index, 1);

    localStorage.setItem("tenants", JSON.stringify(tenants));

    clearTenantForm();
    displayTenants();

    alert("Tenant deleted successfully!");
}


// ================= CLEAR FORM =================

function clearTenantForm() {
    tenantForm.reset();

    document.getElementById("editTenantIndex").value = "";

    document.getElementById("formTitle").textContent = "Add New Tenant";
    document.getElementById("tenantSubmit").textContent = "Add Tenant";

    document.getElementById("cancelEdit").hidden = true;
}


// ================= AVAILABLE PROPERTIES =================

async function loadAvailableProperties() {
    const container = document.getElementById("availableProperties");

    if (!container) {
        console.log("Available Properties section not found in HTML.");
        return;
    }

    container.innerHTML = "<p>Loading available properties...</p>";

    try {
        const response = await fetch(`${API}/properties`);

        if (!response.ok) {
            throw new Error("Could not load properties.");
        }

        const properties = await response.json();

        container.innerHTML = "";

        if (!Array.isArray(properties) || properties.length === 0) {
            container.innerHTML = "<p>No approved properties available right now.</p>";
            return;
        }

        properties.forEach(function(property) {
            const card = document.createElement("div");

            card.style.cssText = `
                background: white;
                border-radius: 12px;
                padding: 15px;
                box-shadow: 0 3px 12px rgba(0,0,0,0.10);
                overflow: hidden;
            `;

            // Property Image
            const image = document.createElement("img");

            const firstImage = property.images && property.images.length > 0
                ? property.images[0]
                : "";

            image.src = firstImage
                ? (firstImage.startsWith("http")
                    ? firstImage
                    : SERVER_URL + firstImage)
                : "";

            image.alt = property.title || "Property image";

            image.style.cssText = `
                width: 100%;
                height: 180px;
                object-fit: cover;
                border-radius: 8px;
                background: #eeeeee;
            `;

            if (!firstImage) {
                image.alt = "No property image available";
            }

            image.onerror = function() {
                image.style.display = "none";
            };

            // Property Information
            const title = document.createElement("h3");
            title.textContent = property.title || "Untitled Property";

            const address = document.createElement("p");
            address.textContent = "Address: " + (property.address || "Not provided");

            const type = document.createElement("p");
            type.textContent = "Type: " + (property.propertyType || "N/A");

            const rent = document.createElement("h3");
            rent.textContent = "Rent: ৳" + Number(property.rent || 0).toLocaleString();

            const description = document.createElement("p");
            description.textContent = property.description || "No description available.";

            const rooms = document.createElement("p");
            rooms.textContent =
                "Bedrooms: " + (property.bedrooms ?? 0) +
                " | Bathrooms: " + (property.bathrooms ?? 0);

            card.append(
                image,
                title,
                address,
                type,
                rent,
                rooms,
                description
            );

            container.appendChild(card);
        });

    } catch (error) {
        console.error("Property loading error:", error);

        container.innerHTML =
            "<p>Unable to load properties. Please check the backend server.</p>";
    }
}


// ================= FORM SUBMIT =================

if (tenantForm) {
    tenantForm.addEventListener("submit", function(event) {
        event.preventDefault();
        addTenant();
    });
}


// ================= INITIAL LOAD =================

displayTenants();
loadAvailableProperties();
