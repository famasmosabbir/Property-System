
console.log("JAVASCRIPT FILE LOADED");

const API_URL = "http://https://property-system-t0ul.onrender.com/api/auth";

// ================= LOGIN =================

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const message = document.getElementById("message");

        message.textContent = "Logging in...";
        message.style.color = "blue";

        try {
            const response = await fetch(`${API_URL}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                message.textContent = data.message || "Login failed!";
                message.style.color = "red";
                return;
            }

            if (!data.token || !data.user || !data.user.role) {
                message.textContent = "Invalid login response!";
                message.style.color = "red";
                return;
            }

            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(data.user));

            message.textContent = "Login successful!";
            message.style.color = "green";

            const dashboards = {
                admin: "admin.html",
                landlord: "dashboard.html",
                tenant: "tenant-dashboard.html",
                broker: "broker-dashboard.html"
            };

            const destination = dashboards[data.user.role];

            if (destination) {
                window.location.replace(destination);
            } else {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                message.textContent = "Invalid user role!";
                message.style.color = "red";
            }

        } catch (error) {
            console.error("Login error:", error);
            message.textContent = "Server connection failed!";
            message.style.color = "red";
        }
    });
}

// ================= REGISTER =================

const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name = document.getElementById("regName").value.trim();
        const email = document.getElementById("regEmail").value.trim();
        const password = document.getElementById("regPassword").value;
        const role = document.getElementById("regRole").value;

        const message = document.getElementById("registerMessage");

        message.textContent = "Creating account...";
        message.style.color = "blue";

        if (!["tenant", "landlord", "broker"].includes(role)) {
            message.textContent = "Please select a valid account type.";
            message.style.color = "red";
            return;
        }

        try {
            const response = await fetch(`${API_URL}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name,
                    email,
                    password,
                    role
                })
            });

            const data = await response.json();

            if (!response.ok) {
                message.textContent = data.message || "Registration failed!";
                message.style.color = "red";
                return;
            }

            message.textContent = "Registration successful! Please login.";
            message.style.color = "green";

            registerForm.reset();

            setTimeout(() => {
                document.getElementById("registerSection").hidden = true;
                document.getElementById("loginSection").hidden = false;
            }, 1500);

        } catch (error) {
            console.error("Registration error:", error);
            message.textContent = "Server connection failed!";
            message.style.color = "red";
        }
    });
}

// ================= SWITCH LOGIN / REGISTER =================

const showRegister = document.getElementById("showRegister");
const showLogin = document.getElementById("showLogin");

if (showRegister) {
    showRegister.addEventListener("click", function (event) {
        event.preventDefault();

        document.getElementById("loginSection").hidden = true;
        document.getElementById("registerSection").hidden = false;
    });
}

if (showLogin) {
    showLogin.addEventListener("click", function (event) {
        event.preventDefault();

        document.getElementById("registerSection").hidden = true;
        document.getElementById("loginSection").hidden = false;
    });
}
