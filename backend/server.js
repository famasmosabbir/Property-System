
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const dns = require("dns");

// MongoDB DNS fix
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const cors = require("cors");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// ================= MIDDLEWARE =================

app.use(cors({
    origin: [
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "https://famasmosabbir.github.io"
    ]
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ================= ROUTES =================

const authRoutes = require("./routes/authRoutes");
const propertyRoutes = require("./routes/propertyRoutes");
const leaseRoutes = require("./routes/leaseRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const maintenanceRoutes = require("./routes/maintenanceRoutes");
const rentalApplicationRoutes = require("./routes/rentalApplicationRoutes");
const brokerRoutes = require("./routes/brokerRoutes");
const commentRoutes = require("./routes/commentRoutes");
const cartRoutes = require("./routes/cartRoutes");
const agreementRoutes = require("./routes/agreementRoutes");

// ================= ROUTE MIDDLEWARE =================

app.use("/api/auth", authRoutes);
app.use("/api/properties", propertyRoutes);
app.use("/api/leases", leaseRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api/rental-applications", rentalApplicationRoutes);
app.use("/api/brokers", brokerRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/agreements", agreementRoutes);

// ================= AUTH 404 CHECK =================

app.use("/api/auth", (req, res) => {
    res.status(404).json({
        message: "Auth route not found",
        requestedURL: req.originalUrl
    });
});

// ================= API 404 =================

app.use("/api", (req, res) => {
    res.status(404).json({
        message: "API endpoint not found",
        requestedURL: req.originalUrl
    });
});

// ================= HOME ROUTE =================

app.get("/", (req, res) => {
    res.send("Property Leasing & Maintenance Ecosystem API is running!");
});

// ================= SERVER START =================

async function startServer() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing from .env file");
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB connected successfully");

        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();
