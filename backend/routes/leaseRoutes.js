
const express = require("express");
const router = express.Router();

const Lease = require("../models/Lease");
const Property = require("../models/Property");
const { protect, authorize } = require("../middleware/authMiddleware");

// ================= CREATE LEASE REQUEST =================

router.post("/", protect, authorize("tenant"), async (req, res) => {
    try {
        const { propertyId, startDate, endDate } = req.body;

        if (!propertyId || !startDate || !endDate) {
            return res.status(400).json({
                message: "Property ID, start date and end date are required"
            });
        }

        const start = new Date(startDate);
        const end = new Date(endDate);

        if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
            return res.status(400).json({
                message: "Please provide valid lease dates"
            });
        }

        const property = await Property.findById(propertyId);

        if (!property) {
            return res.status(404).json({
                message: "Property not found"
            });
        }

        if (property.status !== "Available") {
            return res.status(400).json({
                message: "Property is not available"
            });
        }

        const existingLease = await Lease.findOne({
            property: propertyId,
            tenant: req.user._id,
            status: { $in: ["Pending", "Approved", "Active"] }
        });

        if (existingLease) {
            return res.status(409).json({
                message: "You already have an active request for this property"
            });
        }

        const lease = await Lease.create({
            property: property._id,
            tenant: req.user._id,
            landlord: property.landlord,
            startDate: start,
            endDate: end,
            monthlyRent: property.rent
        });

        res.status(201).json({
            message: "Lease request submitted successfully",
            lease
        });

    } catch (error) {
        console.error("Lease request error:", error.message);
        res.status(500).json({
            message: "Failed to create lease request"
        });
    }
});


// ================= ADMIN: VIEW ALL LEASES =================

router.get("/", protect, authorize("admin"), async (req, res) => {
    try {
        const leases = await Lease.find()
            .populate("property", "title address rent status")
            .populate("tenant", "name email")
            .populate("landlord", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: leases.length,
            leases
        });

    } catch (error) {
        console.error("Admin lease fetch error:", error.message);

        res.status(500).json({
            message: "Failed to fetch all leases"
        });
    }
});


// ================= VIEW MY LEASES =================

router.get("/my-leases", protect, async (req, res) => {
    try {
        const filter = req.user.role === "tenant"
            ? { tenant: req.user._id }
            : { landlord: req.user._id };

        const leases = await Lease.find(filter)
            .populate("property")
            .populate("tenant", "name email")
            .populate("landlord", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json({
            count: leases.length,
            leases
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch leases"
        });
    }
});


// ================= LANDLORD: APPROVE OR REJECT LEASE =================

router.patch("/:id/status", protect, authorize("landlord"), async (req, res) => {
    try {
        const { status } = req.body;

        if (!["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({
                message: "Status must be Approved or Rejected"
            });
        }

        const lease = await Lease.findById(req.params.id);

        if (!lease) {
            return res.status(404).json({
                message: "Lease not found"
            });
        }

        if (lease.landlord.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                message: "You cannot manage this lease"
            });
        }

        if (lease.status !== "Pending") {
            return res.status(400).json({
                message: "Only pending requests can be updated"
            });
        }

        if (status === "Approved") {
            const property = await Property.findById(lease.property);

            if (!property || property.status !== "Available") {
                return res.status(409).json({
                    message: "Property is no longer available"
                });
            }

            property.status = "Rented";
            await property.save();
        }

        lease.status = status;
        await lease.save();

        res.status(200).json({
            message: `Lease ${status.toLowerCase()} successfully`,
            lease
        });

    } catch (error) {
        console.error("Lease update error:", error.message);

        res.status(500).json({
            message: "Failed to update lease"
        });
    }
});


// ================= ADMIN: UPDATE LEASE STATUS =================

router.patch("/:id/admin-status", protect, authorize("admin"), async (req, res) => {
    try {
        const { status } = req.body;

        const allowedStatuses = [
            "Approved",
            "Active",
            "Completed",
            "Rejected"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid lease status"
            });
        }

        const lease = await Lease.findById(req.params.id);

        if (!lease) {
            return res.status(404).json({
                message: "Lease not found"
            });
        }

        const property = await Property.findById(lease.property);

        if (!property) {
            return res.status(404).json({
                message: "Related property not found"
            });
        }

        // Prevent two approved/active leases for the same property
        if (["Approved", "Active"].includes(status)) {
            const existingLease = await Lease.findOne({
                _id: { $ne: lease._id },
                property: lease.property,
                status: { $in: ["Approved", "Active"] }
            });

            if (existingLease) {
                return res.status(409).json({
                    message: "Another approved or active lease already exists for this property"
                });
            }

            property.status = "Rented";
            await property.save();
        }

        lease.status = status;
        await lease.save();

        // Make property available if no other approved/active lease exists
        if (["Completed", "Rejected"].includes(status)) {
            const otherActiveLease = await Lease.findOne({
                _id: { $ne: lease._id },
                property: lease.property,
                status: { $in: ["Approved", "Active"] }
            });

            if (!otherActiveLease) {
                property.status = "Available";
                await property.save();
            }
        }

        res.status(200).json({
            success: true,
            message: `Lease status updated to ${status}`,
            lease
        });

    } catch (error) {
        console.error("Admin lease update error:", error.message);

        res.status(500).json({
            message: "Failed to update lease status"
        });
    }
});


module.exports = router;
