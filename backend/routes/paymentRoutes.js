
const express = require("express");
const router = express.Router();

const Payment = require("../models/Payment");
const Lease = require("../models/Lease");
const Broker = require("../models/Broker");
const BrokerCommission = require("../models/BrokerCommission");

const { protect, authorize } = require("../middleware/authMiddleware");


// ================= CREATE PAYMENT =================

router.post("/", protect, authorize("tenant"), async (req, res) => {
    try {
        const {
            leaseId,
            amount,
            paymentMethod,
            transactionId,
            billingMonth,
            dueDate
        } = req.body;

        if (!leaseId || amount === undefined || !paymentMethod) {
            return res.status(400).json({
                message: "Lease ID, amount and payment method are required"
            });
        }

        const paymentAmount = Number(amount);

        if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
            return res.status(400).json({
                message: "Please provide a valid payment amount"
            });
        }

        const allowedMethods = [
            "Cash",
            "Bank Transfer",
            "Mobile Banking"
        ];

        if (!allowedMethods.includes(paymentMethod)) {
            return res.status(400).json({
                message: "Invalid payment method"
            });
        }

        const lease = await Lease.findById(leaseId);

        if (!lease) {
            return res.status(404).json({
                message: "Lease not found"
            });
        }

        if (lease.tenant.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                message: "You cannot pay for another tenant's lease"
            });
        }

        if (!["Approved", "Active"].includes(lease.status)) {
            return res.status(400).json({
                message: "Payment is allowed only for approved or active leases"
            });
        }

        if (paymentAmount !== Number(lease.monthlyRent)) {
            return res.status(400).json({
                message: "Payment amount must match the monthly rent"
            });
        }

        // Billing Month
        const now = new Date();

        const selectedMonth = billingMonth ||
            `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) {
            return res.status(400).json({
                message: "Billing month must be in YYYY-MM format"
            });
        }

        const [year, month] = selectedMonth.split("-").map(Number);

        // Due Date
        let finalDueDate;

        if (dueDate) {
            finalDueDate = new Date(dueDate);

            if (isNaN(finalDueDate.getTime())) {
                return res.status(400).json({
                    message: "Invalid due date"
                });
            }

            if (
                finalDueDate.getFullYear() !== year ||
                finalDueDate.getMonth() + 1 !== month
            ) {
                return res.status(400).json({
                    message: "Due date must belong to the selected billing month"
                });
            }
        } else {
            const leaseStart = new Date(lease.startDate);

            const startDay = !isNaN(leaseStart.getTime())
                ? leaseStart.getDate()
                : 1;

            const lastDay = new Date(year, month, 0).getDate();

            finalDueDate = new Date(
                year,
                month - 1,
                Math.min(startDay, lastDay)
            );
        }

        // Prevent Duplicate Payment
        const existingPayment = await Payment.findOne({
            lease: lease._id,
            billingMonth: selectedMonth
        });

        if (existingPayment) {
            return res.status(409).json({
                message: "Payment already exists for this billing month"
            });
        }

        // Create Payment
        const payment = await Payment.create({
            lease: lease._id,
            tenant: req.user._id,
            landlord: lease.landlord,
            amount: paymentAmount,
            paymentMethod,
            transactionId,
            billingMonth: selectedMonth,
            dueDate: finalDueDate,
            reminderSentAt: null,
            status: "Completed"
        });

        // Broker Commission
        let commission = null;

        if (lease.broker) {
            const broker = await Broker.findById(lease.broker);

            if (broker && broker.status === "Approved") {
                const commissionRate = broker.commissionRate || 5;

                const commissionAmount =
                    (payment.amount * commissionRate) / 100;

                try {
                    commission = await BrokerCommission.create({
                        broker: broker._id,
                        landlord: payment.landlord,
                        property: lease.property,
                        payment: payment._id,
                        rentAmount: payment.amount,
                        commissionRate,
                        commissionAmount,
                        status: "Pending"
                    });

                    await Broker.updateOne(
                        { _id: broker._id },
                        {
                            $inc: {
                                totalCommission: commissionAmount
                            }
                        }
                    );

                } catch (commissionError) {
                    if (commissionError.code !== 11000) {
                        throw commissionError;
                    }

                    commission = await BrokerCommission.findOne({
                        payment: payment._id
                    });
                }
            }
        }

        res.status(201).json({
            message: "Payment submitted and completed successfully",
            payment,
            commission
        });

    } catch (error) {
        console.error("Payment error:", error);

        res.status(500).json({
            message: "Failed to create payment",
            error: error.message
        });
    }
});


// ================= VIEW MY PAYMENTS =================

router.get("/my-payments", protect, async (req, res) => {
    try {
        let filter = {};

        if (req.user.role === "tenant") {
            filter.tenant = req.user._id;
        }
        else if (req.user.role === "landlord") {
            filter.landlord = req.user._id;
        }
        else if (req.user.role !== "admin") {
            return res.status(403).json({
                message: "You are not allowed to view payments"
            });
        }

        // DEBUG: LOGIN USER INFORMATION
        console.log("========== PAYMENT DEBUG ==========");
        console.log("PAYMENT USER ROLE:", req.user.role);
        console.log("PAYMENT USER ID:", req.user._id);
        console.log("PAYMENT FILTER:", filter);

        const totalPayments = await Payment.countDocuments();

        const landlordPayments = await Payment.countDocuments({
            landlord: req.user._id
        });

        console.log("TOTAL PAYMENTS:", totalPayments);
        console.log("LANDLORD MATCHING PAYMENTS:", landlordPayments);

        // DEBUG: CHECK PAYMENT, LEASE AND PROPERTY OWNERSHIP
        const allPaymentRecords = await Payment.find()
            .select("_id landlord tenant lease")
            .populate({
                path: "lease",
                select: "landlord property",
                populate: {
                    path: "property",
                    select: "title landlord"
                }
            });

        console.log(
            "PAYMENT OWNERSHIP CHECK:",
            JSON.stringify(allPaymentRecords, null, 2)
        );

        console.log("===================================");

        // Fetch payments
        const payments = await Payment.find(filter)
            .populate({
                path: "lease",
                populate: {
                    path: "property",
                    model: "Property",
                    select: "title address propertyType rent"
                }
            })
            .populate("tenant", "name email")
            .populate("landlord", "name email")
            .sort({ createdAt: -1 });

        const updatedPayments = payments.map(payment => {
            const paymentData = payment.toObject();

            if (!paymentData.billingMonth) {
                const date = new Date(
                    paymentData.paymentDate || paymentData.createdAt
                );

                paymentData.billingMonth =
                    `${date.getFullYear()}-${String(
                        date.getMonth() + 1
                    ).padStart(2, "0")}`;
            }

            if (!paymentData.dueDate) {
                const leaseStart = new Date(
                    paymentData.lease?.startDate
                );

                const [year, month] =
                    paymentData.billingMonth.split("-").map(Number);

                const startDay = !isNaN(leaseStart.getTime())
                    ? leaseStart.getDate()
                    : 1;

                const lastDay = new Date(year, month, 0).getDate();

                paymentData.dueDate = new Date(
                    year,
                    month - 1,
                    Math.min(startDay, lastDay)
                );
            }

            return paymentData;
        });

        res.status(200).json({
            count: updatedPayments.length,
            payments: updatedPayments
        });

    } catch (error) {
        console.error("Fetch Payments Error:", error);

        res.status(500).json({
            message: "Failed to fetch payments",
            error: error.message
        });
    }
});


// ================= UPDATE PAYMENT STATUS =================

router.patch("/:id/status", protect, authorize("landlord"), async (req, res) => {
    try {
        const { status } = req.body;

        if (!["Completed", "Failed"].includes(status)) {
            return res.status(400).json({
                message: "Status must be Completed or Failed"
            });
        }

        const payment = await Payment.findById(req.params.id);

        if (!payment) {
            return res.status(404).json({
                message: "Payment not found"
            });
        }

        if (payment.landlord.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                message: "You cannot update this payment"
            });
        }

        if (payment.status !== "Pending") {
            return res.status(400).json({
                message: "Only pending payments can be updated"
            });
        }

        const lease = await Lease.findById(payment.lease);

        if (!lease) {
            return res.status(404).json({
                message: "Related lease not found"
            });
        }

        let commission = null;

        if (status === "Completed" && lease.broker) {
            const broker = await Broker.findById(lease.broker);

            if (broker && broker.status === "Approved") {
                const existingCommission = await BrokerCommission.findOne({
                    payment: payment._id
                });

                if (existingCommission) {
                    commission = existingCommission;
                } else {
                    const commissionRate = broker.commissionRate || 5;

                    const commissionAmount =
                        (payment.amount * commissionRate) / 100;

                    try {
                        commission = await BrokerCommission.create({
                            broker: broker._id,
                            landlord: payment.landlord,
                            property: lease.property,
                            payment: payment._id,
                            rentAmount: payment.amount,
                            commissionRate,
                            commissionAmount,
                            status: "Pending"
                        });

                        await Broker.updateOne(
                            { _id: broker._id },
                            {
                                $inc: {
                                    totalCommission: commissionAmount
                                }
                            }
                        );

                    } catch (commissionError) {
                        if (commissionError.code !== 11000) {
                            throw commissionError;
                        }

                        commission = await BrokerCommission.findOne({
                            payment: payment._id
                        });
                    }
                }
            }
        }

        payment.status = status;
        await payment.save();

        res.status(200).json({
            message: status === "Completed"
                ? "Payment completed successfully"
                : "Payment marked as failed",
            payment,
            commission
        });

    } catch (error) {
        console.error("Payment status error:", error);

        res.status(500).json({
            message: "Failed to update payment status",
            error: error.message
        });
    }
});


// ================= RENT DUE REMINDERS =================

router.get("/due-reminders", protect, async (req, res) => {
    try {
        let filter = {
            status: "Pending",
            dueDate: { $ne: null }
        };

        if (req.user.role === "tenant") {
            filter.tenant = req.user._id;
        }
        else if (req.user.role === "landlord") {
            filter.landlord = req.user._id;
        }
        else {
            return res.status(403).json({
                message: "Only tenants and landlords can view rent reminders"
            });
        }

        const payments = await Payment.find(filter)
            .populate({
                path: "lease",
                populate: {
                    path: "property",
                    model: "Property",
                    select: "title address propertyType rent"
                }
            })
            .populate("tenant", "name email")
            .populate("landlord", "name email")
            .sort({ dueDate: 1 });

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const reminders = payments.map(payment => {
            const due = new Date(payment.dueDate);
            due.setHours(0, 0, 0, 0);

            let reminderStatus;

            if (due < today) {
                reminderStatus = "Overdue";
            }
            else if (due.getTime() === today.getTime()) {
                reminderStatus = "Due Today";
            }
            else {
                reminderStatus = "Upcoming";
            }

            return {
                ...payment.toObject(),
                reminderStatus
            };
        });

        res.status(200).json({
            count: reminders.length,
            reminders
        });

    } catch (error) {
        console.error("Rent Reminder Error:", error);

        res.status(500).json({
            message: "Failed to fetch payments reminders",
            error: error.message
        });
    }
});


// ================= EXPORT ROUTER =================

module.exports = router;
