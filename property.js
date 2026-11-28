
const propertyForm = document.getElementById("propertyForm");

const API = "http://https://property-system-t0ul.onrender.com/api";
const SERVER_URL = "http://https://property-system-t0ul.onrender.com";

let properties = [];
let editingPropertyId = null;

const imageInput = document.getElementById("propertyImages");
const imagePreview = document.getElementById("imagePreview");


// ================= AUTH CHECK =================

function getToken() {
    return localStorage.getItem("token");
}


// ================= IMAGE PREVIEW =================

if (imageInput) {
    imageInput.addEventListener("change", function () {

        imagePreview.innerHTML = "";

        const files = Array.from(imageInput.files);

        if (files.length > 5) {
            alert("You can select maximum 5 images.");
            imageInput.value = "";
            return;
        }

        for (const file of files) {

            if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
                alert("Only JPG, PNG and WEBP images are allowed.");
                imageInput.value = "";
                imagePreview.innerHTML = "";
                return;
            }

            if (file.size > 5 * 1024 * 1024) {
                alert("Each image must be smaller than 5 MB.");
                imageInput.value = "";
                imagePreview.innerHTML = "";
                return;
            }

            const img = document.createElement("img");

            img.src = URL.createObjectURL(file);
            img.style.width = "120px";
            img.style.height = "100px";
            img.style.objectFit = "cover";
            img.style.margin = "8px";
            img.style.borderRadius = "8px";

            imagePreview.appendChild(img);
        }
    });
}


// ================= LOAD MY PROPERTIES =================

async function loadProperties() {

    const token = getToken();

    if (!token) {
        alert("Please login first!");
        window.location.href = "index.html";
        return;
    }

    try {

        const response = await fetch(`${API}/properties/my-properties`, {
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Failed to load properties");
            return;
        }

        properties = data.properties || [];

        displayProperties();

    } catch (error) {
        console.error("Load properties error:", error);
        alert("Backend connection failed!");
    }
}


// ================= DISPLAY PROPERTIES =================

function displayProperties() {

    const tbody = document.getElementById("propertyTableBody");

    if (!tbody) return;

    tbody.innerHTML = "";

    properties.forEach((property) => {

        const row = tbody.insertRow();

        row.insertCell(0).textContent = property.title;
        row.insertCell(1).textContent = property.address;
        row.insertCell(2).textContent = property.propertyType;
        row.insertCell(3).textContent = "৳" + property.rent;
        row.insertCell(4).textContent = property.status;

        const actionCell = row.insertCell(5);

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.type = "button";

        editButton.onclick = function () {
            editProperty(property._id);
        };

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.type = "button";

        deleteButton.onclick = function () {
            deleteProperty(property._id);
        };

        actionCell.append(
            editButton,
            document.createTextNode(" "),
            deleteButton
        );

    });
}


// ================= ADD / UPDATE PROPERTY =================

async function addProperty(event) {

    event.preventDefault();

    const token = getToken();

    if (!token) {
        alert("Please login first!");
        window.location.href = "index.html";
        return;
    }

    const title = document.getElementById("propertyName").value.trim();
    const description = document.getElementById("description").value.trim();
    const address = document.getElementById("location").value.trim();
    const propertyType = document.getElementById("propertyType").value;

    const rent = Number(document.getElementById("rent").value);
    const bedrooms = Number(document.getElementById("bedrooms").value || 0);
    const bathrooms = Number(document.getElementById("bathrooms").value || 0);

    if (
        !title ||
        !description ||
        !address ||
        !propertyType ||
        !Number.isFinite(rent) ||
        rent < 0 ||
        !Number.isFinite(bedrooms) ||
        bedrooms < 0 ||
        !Number.isFinite(bathrooms) ||
        bathrooms < 0
    ) {
        alert("Please fill all required fields correctly.");
        return;
    }

    const formData = new FormData();

    formData.append("title", title);
    formData.append("description", description);
    formData.append("address", address);
    formData.append("propertyType", propertyType);
    formData.append("rent", rent);
    formData.append("bedrooms", bedrooms);
    formData.append("bathrooms", bathrooms);

    const selectedImages = imageInput
        ? Array.from(imageInput.files)
        : [];

    if (selectedImages.length > 5) {
        alert("You can upload maximum 5 images.");
        return;
    }

    selectedImages.forEach((file) => {
        formData.append("images", file);
    });

    const isEditing = Boolean(editingPropertyId);

    const url = isEditing
        ? `${API}/properties/${editingPropertyId}`
        : `${API}/properties`;

    try {

        const response = await fetch(url, {
            method: isEditing ? "PUT" : "POST",

            headers: {
                "Authorization": `Bearer ${token}`
            },

            body: formData
        });

        // Read original server response
        const responseText = await response.text();

        console.log("SERVER STATUS:", response.status);
        console.log("SERVER RESPONSE:", responseText);

        let data = {};

        try {
            data = JSON.parse(responseText);
        } catch (error) {
            console.error("Invalid server response:", responseText);
        }

        if (!response.ok) {

            alert(
                data.message ||
                responseText ||
                `Property failed. Status: ${response.status}`
            );

            return;
        }

        alert(
            isEditing
                ? "Property updated! Waiting for Admin approval."
                : "Property added! Waiting for Admin approval."
        );

        clearPropertyForm();

        await loadProperties();

    } catch (error) {

        console.error("Property submission error:", error);
        alert("Backend connection failed!");

    }
}


// ================= EDIT PROPERTY =================

function editProperty(id) {

    const property = properties.find(item => item._id === id);

    if (!property) return;

    if (property.status === "Rented") {
        alert("Rented property cannot be edited.");
        return;
    }

    editingPropertyId = id;

    document.getElementById("propertyName").value = property.title;
    document.getElementById("description").value = property.description;
    document.getElementById("location").value = property.address;
    document.getElementById("propertyType").value = property.propertyType;
    document.getElementById("rent").value = property.rent;
    document.getElementById("bedrooms").value = property.bedrooms || 0;
    document.getElementById("bathrooms").value = property.bathrooms || 0;

    imagePreview.innerHTML = "";

    if (property.images && property.images.length > 0) {

        property.images.forEach((image) => {

            const img = document.createElement("img");

            img.src = SERVER_URL + image;
            img.style.width = "120px";
            img.style.height = "100px";
            img.style.objectFit = "cover";
            img.style.margin = "8px";
            img.style.borderRadius = "8px";

            imagePreview.appendChild(img);

        });

    }

    document.getElementById("formTitle").textContent = "Update Property";
    document.getElementById("propertySubmit").textContent = "Update Property";
    document.getElementById("cancelEdit").hidden = false;

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


// ================= DELETE PROPERTY =================

async function deleteProperty(id) {

    if (!confirm("Are you sure you want to delete this property?")) {
        return;
    }

    const token = getToken();

    try {

        const response = await fetch(`${API}/properties/${id}`, {
            method: "DELETE",

            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.message || "Delete failed!");
            return;
        }

        alert("Property deleted successfully!");

        await loadProperties();

    } catch (error) {

        console.error("Delete property error:", error);
        alert("Backend connection failed!");

    }
}


// ================= CLEAR FORM =================

function clearPropertyForm() {

    propertyForm.reset();

    editingPropertyId = null;

    if (imagePreview) {
        imagePreview.innerHTML = "";
    }

    document.getElementById("formTitle").textContent = "Add Property";
    document.getElementById("propertySubmit").textContent = "Add Property";
    document.getElementById("cancelEdit").hidden = true;
}


// ================= CANCEL EDIT =================

const cancelEditButton = document.getElementById("cancelEdit");

if (cancelEditButton) {
    cancelEditButton.addEventListener("click", clearPropertyForm);
}


// ================= FORM SUBMIT =================

if (propertyForm) {
    propertyForm.addEventListener("submit", addProperty);
}


// ================= INITIAL LOAD =================

loadProperties();
