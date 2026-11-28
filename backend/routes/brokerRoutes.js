
const express = require("express");
const router = express.Router();

const Broker = require("../models/Broker");
const RentalApplication = require("../models/RentalApplication");
const Lease = require("../models/Lease");
const Commission = require("../models/Commission");

const { protect, authorize } = require("../middleware/authMiddleware");

// ================= BROKER REGISTRATION =================

router.post("/register", protect, authorize("broker"), async (req, res) => {
    try {
        const { phone } = req.body;

        if (!phone || !phone.trim()) {
            return res.status(400).json({ message: "Phone number is required" });
        }

        const existingBroker = await Broker.findOne({ user: req.user._id });

        if (existingBroker) {
            return res.status(409).json({ message: "Broker profile already exists" });
        }

        const broker = await Broker.create({
            user: req.user._id,
            phone: phone.trim(),
            commissionRate: 5,
            status: "Pending"
        });

        res.status(201).json({
            message: "Broker registration successful! Waiting for Admin approval.",
            broker
        });

    } catch (error) {
        console.error("Broker Registration Error:", error);
        res.status(500).json({
            message: "Failed to register broker",
            error: error.message
        });
    }
});


// ================= BROKER PROFILE =================

router.get("/profile", protect, authorize("broker"), async (req, res) => {
    try {
        const broker = await Broker.findOne({ user: req.user._id })
            .populate("user", "name email");

        if (!broker) {
            return res.status(404).json({ message: "Broker profile not found" });
        }

        res.json(broker);

    } catch (error) {
        res.status(500).json({ message: "Failed to load broker profile" });
    }
});


// ================= BROKER DASHBOARD =================

router.get("/dashboard", protect, authorize("broker"), async (req, res) => {
    try {
        const broker = await Broker.findOne({ user: req.user._id })
            .populate("user", "name email");

        if (!broker) {
            return res.status(404).json({ message: "Broker profile not found" });
        }

        const brokerId = broker._id;

        const [
            totalRequests,
            successfulDeals,
            applicationProperties,
            leaseProperties,
            commissions
        ] = await Promise.all([

            RentalApplication.countDocuments({ broker: brokerId }),

            Lease.countDocuments({
                broker: brokerId,
                status: { $in: ["Active", "Completed"] }
            }),

            RentalApplication.distinct("property", { broker: brokerId }),

            Lease.distinct("property", { broker: brokerId }),

            Commission.find({ broker: brokerId })
                .populate("property", "title address")
                .populate("tenant", "name email")
                .populate("lease", "monthlyRent startDate")
                .sort({ commissionDate: -1 })
        ]);

        const propertyIds = new Set([
            ...applicationProperties.map(id => id.toString()),
            ...leaseProperties.map(id => id.toString())
        ]);

        res.json({
            broker,
            statistics: {
                totalRequests,
                successfulDeals,
                totalProperties: propertyIds.size,
                totalCommission: broker.totalCommission,
                commissionRate: broker.commissionRate
            },
            commissionHistory: commissions
        });

    } catch (error) {
        console.error("Broker Dashboard Error:", error);
        res.status(500).json({
            message: "Failed to load broker dashboard",
            error: error.message
        });
    }
});


// ================= TENANT & LANDLORD: APPROVED BROKERS =================

router.get("/approved", protect, authorize("tenant", "landlord"), async (req, res) => {
    try {
        const brokers = await Broker.find({ status: "Approved" })
            .populate("user", "name email")
            .select("user phone commissionRate status")
            .sort({ createdAt: -1 });

        res.json({
            count: brokers.length,
            brokers
        });

    } catch (error) {
        console.error("Approved Brokers Error:", error);
        res.status(500).json({ message: "Failed to load approved brokers" });
    }
});


// ================= ADMIN: VIEW ALL BROKERS =================

router.get("/", protect, authorize("admin"), async (req, res) => {
    try {
        const brokers = await Broker.find()
            .populate("user", "name email")
            .sort({ createdAt: -1 });

        res.json({
            count: brokers.length,
            brokers
        });

    } catch (error) {
        console.error("Load Brokers Error:", error);
        res.status(500).json({ message: "Failed to load brokers" });
    }
});


// ================= ADMIN: BROKER STATISTICS =================

router.get("/admin/dashboard", protect, authorize("admin"), async (req, res) => {
    try {
        const brokers = await Broker.find()
            .populate("user", "name email")
            .sort({ createdAt: 1 });

        const brokerReports = await Promise.all(
            brokers.map(async (broker) => {
                const [
                    totalRequests,
                    successfulDeals,
                    applicationProperties,
                    leaseProperties,
                    commissions
                ] = await Promise.all([

                    RentalApplication.countDocuments({ broker: broker._id }),

                    Lease.countDocuments({
                        broker: broker._id,
                        status: { $in: ["Active", "Completed"] }
                    }),

                    RentalApplication.distinct("property", { broker: broker._id }),

                    Lease.distinct("property", { broker: broker._id }),

                    Commission.find({ broker: broker._id })
                        .sort({ commissionDate: -1 })
                ]);

                const propertyIds = new Set([
                    ...applicationProperties.map(id => id.toString()),
                    ...leaseProperties.map(id => id.toString())
                ]);

                return {
                    broker,
                    statistics: {
                        totalRequests,
                        successfulDeals,
                        totalProperties: propertyIds.size,
                        totalCommission: broker.totalCommission,
                        commissionRate: broker.commissionRate
                    },
                    commissionHistory: commissions
                };
            })
        );

        res.json({
            count: brokerReports.length,
            brokers: brokerReports
        });

    } catch (error) {
        console.error("Admin Broker Dashboard Error:", error);
        res.status(500).json({
            message: "Failed to load broker statistics",
            error: error.message
        });
    }
});


// ================= ADMIN: SET BROKER COMMISSION RATE =================

router.patch("/:id/commission-rate", protect, authorize("admin"), async (req, res) => {
    try {
        const { commissionRate } = req.body;

        const allowedRates = [2, 3, 5];

        if (!allowedRates.includes(Number(commissionRate))) {
            return res.status(400).json({
                message: "Commission rate must be 2%, 3%, or 5%"
            });
        }

        const broker = await Broker.findById(req.params.id);

        if (!broker) {
            return res.status(404).json({ message: "Broker not found" });
        }

        broker.commissionRate = Number(commissionRate);
        await broker.save();

        res.json({
            message: "Broker commission rate updated successfully",
            broker
        });

    } catch (error) {
        console.error("Commission Rate Update Error:", error);
        res.status(500).json({
            message: "Failed to update commission rate",
            error: error.message
        });
    }
});


// ================= ADMIN: APPROVE / REJECT BROKER =================

router.patch("/:id/review", protect, authorize("admin"), async (req, res) => {
    try {
        const { status } = req.body;

        if (!["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({
                message: "Status must be Approved or Rejected"
            });
        }

        const broker = await Broker.findById(req.params.id);

        if (!broker) {
            return res.status(404).json({ message: "Broker not found" });
        }

        broker.status = status;
        await broker.save();

        res.json({
            message: `Broker ${status.toLowerCase()} successfully`,
            broker
        });

    } catch (error) {
        console.error("Broker Review Error:", error);
        res.status(500).json({ message: "Failed to review broker" });
    }
});

module.exports = router;
