
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const RentalApplication = require("../models/RentalApplication");
const Property = require("../models/Property");
const Lease = require("../models/Lease");
const Agreement = require("../models/Agreement");
const Broker = require("../models/Broker");
const Commission = require("../models/Commission");

const { protect, authorize } = require("../middleware/authMiddleware");


// ================= TENANT: APPLY FOR PROPERTY =================

router.post("/", protect, authorize("tenant"), async (req, res) => {
    try {
        const { propertyId, message, brokerId } = req.body;

        if (!propertyId || !brokerId) {
            return res.status(400).json({
                message: "Property and approved broker are required"
            });
        }

        const broker = await Broker.findOne({
            _id: brokerId,
            status: "Approved"
        });

        if (!broker) {
            return res.status(400).json({
                message: "Invalid or unapproved broker"
            });
        }

        const property = await Property.findOne({
            _id: propertyId,
            status: "Available"
        });

        if (!property) {
            return res.status(404).json({
                message: "Property is not available"
            });
        }

        const existingApplication = await RentalApplication.findOne({
            property: propertyId,
            tenant: req.user._id,
            status: "Pending"
        });

        if (existingApplication) {
            return res.status(400).json({
                message: "You already have a pending application"
            });
        }

        const application = await RentalApplication.create({
            property: property._id,
            tenant: req.user._id,
            landlord: property.landlord,
            broker: broker._id,
            message: message || ""
        });

        res.status(201).json({
            message: "Rental application submitted successfully",
            application
        });

    } catch (error) {
        console.error("Rental Application Error:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ================= TENANT: VIEW OWN APPLICATIONS =================

router.get("/my-applications", protect, authorize("tenant"), async (req, res) => {
    try {
        const applications = await RentalApplication.find({
            tenant: req.user._id
        })
        .populate("property")
        .populate("landlord", "name email")
        .populate({
            path: "broker",
            select: "phone commissionRate status",
            populate: {
                path: "user",
                select: "name email"
            }
        })
        .sort({ createdAt: -1 });

        res.json({
            count: applications.length,
            applications
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});


// ================= LANDLORD: VIEW APPLICATIONS =================

router.get("/landlord", protect, authorize("landlord"), async (req, res) => {
    try {
        const applications = await RentalApplication.find({
            landlord: req.user._id
        })
        .populate("property")
        .populate("tenant", "name email")
        .populate({
            path: "broker",
            select: "phone commissionRate status",
            populate: {
                path: "user",
                select: "name email"
            }
        })
        .sort({ createdAt: -1 });

        res.json({
            count: applications.length,
            applications
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});


// ================= BROKER: VIEW OWN RENTAL REQUESTS =================

router.get("/broker", protect, authorize("broker"), async (req, res) => {
    try {
        // Find the logged-in user's broker profile
        const broker = await Broker.findOne({
            user: req.user._id
        });

        if (!broker) {
            return res.status(404).json({
                message: "Broker profile not found"
            });
        }

        // Only return applications assigned to this broker
        const applications = await RentalApplication.find({
            broker: broker._id
        })
        .populate("property", "title address rent propertyType")
        .populate("tenant", "name email")
        .populate("landlord", "name email")
        .sort({ createdAt: -1 });

        res.json({
            count: applications.length,
            applications
        });

    } catch (error) {
        console.error("Broker Rental Requests Error:", error);

        res.status(500).json({
            message: "Failed to load broker rental requests",
            error: error.message
        });
    }
});


// ================= LANDLORD: APPROVE / REJECT APPLICATION =================

router.patch("/:id/review", protect, authorize("landlord", "admin"), async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { status, startDate, endDate } = req.body;

        if (!["Approved", "Rejected"].includes(status)) {
            return res.status(400).json({
                message: "Status must be Approved or Rejected"
            });
        }

        if (status === "Approved" && (!startDate || !endDate)) {
            return res.status(400).json({
                message: "Lease start date and end date are required"
            });
        }

        let responseMessage = "";
        let createdLeaseId = null;
        let createdAgreementId = null;

        await session.withTransaction(async () => {
            const application = await RentalApplication.findById(
                req.params.id
            ).session(session);

            if (!application) {
                throw new Error("Application not found");
            }

            if (
                req.user.role === "landlord" &&
                application.landlord.toString() !== req.user._id.toString()
            ) {
                throw new Error("You cannot review this application");
            }

            if (application.status !== "Pending") {
                throw new Error("This application has already been reviewed");
            }

            // REJECT APPLICATION

            if (status === "Rejected") {
                application.status = "Rejected";

                await application.save({ session });

                responseMessage = "Application rejected successfully";
                return;
            }

            // VALIDATE LEASE DATES

            const start = new Date(startDate);
            const end = new Date(endDate);

            if (
                isNaN(start.getTime()) ||
                isNaN(end.getTime()) ||
                end <= start
            ) {
                throw new Error("Invalid lease dates");
            }

            // FIND AVAILABLE PROPERTY

            const property = await Property.findOne({
                _id: application.property,
                status: "Available"
            }).session(session);

            if (!property) {
                throw new Error("This property is no longer available");
            }

            // FIND SELECTED BROKER

            const broker = await Broker.findOne({
                _id: application.broker,
                status: "Approved"
            }).session(session);

            if (!broker) {
                throw new Error("The selected broker is no longer approved");
            }

            // CHECK EXISTING LEASE

            const existingLease = await Lease.findOne({
                property: application.property,
                tenant: application.tenant,
                landlord: application.landlord,
                status: {
                    $nin: ["Rejected", "Terminated"]
                }
            }).session(session);

            if (existingLease) {
                throw new Error(
                    "A lease already exists for this tenant and property"
                );
            }

            // CREATE ACTIVE LEASE

            const lease = new Lease({
                property: application.property,
                tenant: application.tenant,
                landlord: application.landlord,
                broker: broker._id,
                startDate: start,
                endDate: end,
                monthlyRent: property.rent,
                securityDeposit: 0,
                status: "Active"
            });

            await lease.save({ session });

            // GENERATE UNIQUE AGREEMENT NUMBER

            const agreementNumber =
                "AGR-" +
                Date.now() +
                "-" +
                Math.floor(1000 + Math.random() * 9000);

            // CREATE LEASE AGREEMENT

            const agreement = new Agreement({
                agreementNumber,
                lease: lease._id,
                property: property._id,
                tenant: application.tenant,
                landlord: application.landlord,
                monthlyRent: lease.monthlyRent,
                securityDeposit: lease.securityDeposit,
                startDate: lease.startDate,
                endDate: lease.endDate,
                status: "Pending"
            });

            await agreement.save({ session });

            createdLeaseId = lease._id;
            createdAgreementId = agreement._id;

            // CALCULATE ONE-TIME COMMISSION

            const commissionRate = Number(broker.commissionRate);

            if (
                !Number.isFinite(commissionRate) ||
                commissionRate < 0
            ) {
                throw new Error("Invalid broker commission rate");
            }

            const commissionAmount = Number(
                (property.rent * commissionRate / 100).toFixed(2)
            );

            // SAVE COMMISSION HISTORY

            const commission = new Commission({
                broker: broker._id,
                lease: lease._id,
                property: property._id,
                tenant: application.tenant,
                landlord: application.landlord,
                monthlyRent: property.rent,
                commissionRate,
                commissionAmount
            });

            await commission.save({ session });

            // UPDATE BROKER TOTAL COMMISSION

            broker.totalCommission =
                Number(broker.totalCommission || 0) + commissionAmount;

            await broker.save({ session });

            // UPDATE PROPERTY STATUS

            property.status = "Rented";
            await property.save({ session });

            // UPDATE APPLICATION STATUS

            application.status = "Approved";
            await application.save({ session });

            responseMessage =
                "Application approved, Active Lease created, Lease Agreement generated and broker commission recorded successfully";
        });

        res.json({
            success: true,
            message: responseMessage,
            leaseId: createdLeaseId,
            agreementId: createdAgreementId
        });

    } catch (error) {
        console.error("Application Review Error:", error);

        res.status(400).json({
            success: false,
            message: error.message
        });

    } finally {
        await session.endSession();
    }
});

module.exports = router;
