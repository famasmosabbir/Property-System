
const express = require("express");
const router = express.Router();

const Agreement = require("../models/Agreement");
const Lease = require("../models/Lease");
const { protect, authorize } = require("../middleware/authMiddleware");
const PDFDocument = require("pdfkit");

// ================= GENERATE AGREEMENT NUMBER =================

function generateAgreementNumber() {
    return "AGR-" + Date.now() + "-" +
        Math.floor(1000 + Math.random() * 9000);
}


// ================= CREATE AGREEMENT =================

router.post(
    "/generate/:leaseId",
    protect,
    authorize("admin", "landlord"),
    async (req, res) => {
        try {
            const lease = await Lease.findById(req.params.leaseId)
                .populate("property")
                .populate("tenant", "name email")
                .populate("landlord", "name email");

            if (!lease) {
                return res.status(404).json({
                    message: "Lease not found"
                });
            }

            if (
                req.user.role === "landlord" &&
                lease.landlord._id.toString() !== req.user._id.toString()
            ) {
                return res.status(403).json({
                    message: "You cannot generate agreement for this lease"
                });
            }

            if (lease.status !== "Active") {
                return res.status(400).json({
                    message: "Agreement can only be generated for an Active Lease"
                });
            }

            let agreement = await Agreement.findOne({
                lease: lease._id
            });

            if (agreement) {
                return res.json({
                    message: "Agreement already exists",
                    agreement
                });
            }

            agreement = await Agreement.create({
                agreementNumber: generateAgreementNumber(),
                lease: lease._id,
                property: lease.property._id,
                tenant: lease.tenant._id,
                landlord: lease.landlord._id,
                monthlyRent: lease.monthlyRent,
                securityDeposit: lease.securityDeposit || 0,
                startDate: lease.startDate,
                endDate: lease.endDate
            });

            res.status(201).json({
                message: "Lease agreement generated successfully",
                agreement
            });

        } catch (error) {
            console.error("Generate Agreement Error:", error);

            res.status(500).json({
                message: error.message
            });
        }
    }
);


// ================= VIEW MY AGREEMENTS =================

router.get("/my", protect, async (req, res) => {
    try {
        let filter = {};

        if (req.user.role === "tenant") {
            filter.tenant = req.user._id;
        } else if (req.user.role === "landlord") {
            filter.landlord = req.user._id;
        } else if (req.user.role !== "admin") {
            return res.status(403).json({
                message: "Access denied"
            });
        }

        const agreements = await Agreement.find(filter)
            .populate("property")
            .populate("tenant", "name email")
            .populate("landlord", "name email")
            .populate("lease")
            .sort({ createdAt: -1 });

        res.json({
            count: agreements.length,
            agreements
        });

    } catch (error) {
        console.error("Fetch Agreements Error:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ================= VIEW SINGLE AGREEMENT =================

router.get("/:id", protect, async (req, res) => {
    try {
        const agreement = await Agreement.findById(req.params.id)
            .populate("property")
            .populate("tenant", "name email")
            .populate("landlord", "name email")
            .populate("lease");

        if (!agreement) {
            return res.status(404).json({
                message: "Agreement not found"
            });
        }

        const userId = req.user._id.toString();

        if (
            req.user.role !== "admin" &&
            agreement.tenant._id.toString() !== userId &&
            agreement.landlord._id.toString() !== userId
        ) {
            return res.status(403).json({
                message: "You cannot access this agreement"
            });
        }

        res.json({ agreement });

    } catch (error) {
        console.error("Single Agreement Error:", error);

        res.status(500).json({
            message: error.message
        });
    }
});


// ================= DOWNLOAD AGREEMENT PDF =================

router.get("/:id/pdf", protect, async (req, res) => {
    try {
        const agreement = await Agreement.findById(req.params.id)
            .populate("property")
            .populate("tenant", "name email")
            .populate("landlord", "name email");

        if (!agreement) {
            return res.status(404).json({
                message: "Agreement not found"
            });
        }

        const userId = req.user._id.toString();

        if (
            req.user.role !== "admin" &&
            agreement.tenant._id.toString() !== userId &&
            agreement.landlord._id.toString() !== userId
        ) {
            return res.status(403).json({
                message: "You cannot download this agreement"
            });
        }

        // CHECK SIGNATURE DATA

        console.log("PDF Tenant Signature:", agreement.tenantSignature);
        console.log("PDF Landlord Signature:", agreement.landlordSignature);

        res.setHeader("Content-Type", "application/pdf");

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${agreement.agreementNumber}.pdf"`
        );

        const doc = new PDFDocument({
            margin: 50,
            size: "A4"
        });

        doc.pipe(res);

        // ================= PAGE 1 =================

        doc.fontSize(22)
            .font("Helvetica-Bold")
            .text("LEASE AGREEMENT", {
                align: "center"
            });

        doc.moveDown();

        doc.fontSize(12)
            .font("Helvetica")
            .text(`Agreement Number: ${agreement.agreementNumber}`)
            .text(`Created Date: ${new Date(agreement.createdAt).toLocaleDateString()}`)
            .text(`Agreement Status: ${agreement.status}`);

        doc.moveDown();

        // PARTIES

        doc.fontSize(16)
            .font("Helvetica-Bold")
            .text("1. PARTIES");

        doc.moveDown(0.5);

        doc.fontSize(12)
            .font("Helvetica")
            .text(`Tenant: ${agreement.tenant?.name || "N/A"}`)
            .text(`Tenant Email: ${agreement.tenant?.email || "N/A"}`)
            .text(`Landlord: ${agreement.landlord?.name || "N/A"}`)
            .text(`Landlord Email: ${agreement.landlord?.email || "N/A"}`);

        doc.moveDown();

        // PROPERTY DETAILS

        doc.fontSize(16)
            .font("Helvetica-Bold")
            .text("2. PROPERTY DETAILS");

        doc.moveDown(0.5);

        doc.fontSize(12)
            .font("Helvetica")
            .text(`Property: ${agreement.property?.title || "N/A"}`)
            .text(`Address: ${agreement.property?.address || "N/A"}`);

        doc.moveDown();

        // RENT DETAILS

        doc.fontSize(16)
            .font("Helvetica-Bold")
            .text("3. RENT AND LEASE PERIOD");

        doc.moveDown(0.5);

        doc.fontSize(12)
            .font("Helvetica")
            .text(`Monthly Rent: BDT ${Number(agreement.monthlyRent).toLocaleString()}`)
            .text(`Security Deposit: BDT ${Number(agreement.securityDeposit || 0).toLocaleString()}`)
            .text(`Start Date: ${new Date(agreement.startDate).toLocaleDateString()}`)
            .text(`End Date: ${new Date(agreement.endDate).toLocaleDateString()}`);

        doc.moveDown();

        // TERMS AND CONDITIONS

        doc.fontSize(16)
            .font("Helvetica-Bold")
            .text("4. TERMS AND CONDITIONS");

        doc.moveDown(0.5);

        (agreement.termsAndConditions || []).forEach((term, index) => {
            doc.fontSize(11)
                .font("Helvetica")
                .text(`${index + 1}. ${term}`, {
                    width: 490,
                    lineGap: 3
                });

            doc.moveDown(0.3);
        });

        // ================= PAGE 2 - SIGNATURES =================

        doc.addPage();

        doc.fontSize(22)
            .font("Helvetica-Bold")
            .text("AGREEMENT SIGNATURES", {
                align: "center"
            });

        doc.moveDown(1);

        doc.fontSize(12)
            .font("Helvetica")
            .text(`Agreement Number: ${agreement.agreementNumber}`)
            .text(`Agreement Status: ${agreement.status}`);

        doc.moveDown(3);

        // TENANT SIGNATURE

        doc.fontSize(14)
            .font("Helvetica-Bold")
            .text("TENANT SIGNATURE", 50, 200);

        doc.fontSize(18)
            .font("Helvetica")
            .fillColor("black")
            .text(
                agreement.tenantSignature || "Not signed yet",
                50,
                240,
                {
                    width: 220
                }
            );

        doc.moveTo(50, 290)
            .lineTo(250, 290)
            .stroke();

        doc.fontSize(11)
            .text("Tenant Acknowledgement", 50, 305);

        // LANDLORD SIGNATURE

        doc.fontSize(14)
            .font("Helvetica-Bold")
            .text("LANDLORD SIGNATURE", 320, 200);

        doc.fontSize(18)
            .font("Helvetica")
            .fillColor("black")
            .text(
                agreement.landlordSignature || "Not signed yet",
                320,
                240,
                {
                    width: 220
                }
            );

        doc.moveTo(320, 290)
            .lineTo(520, 290)
            .stroke();

        doc.fontSize(11)
            .text("Landlord Acknowledgement", 320, 305);

        // SIGNED DATE

        if (agreement.signedAt) {
            doc.fontSize(12)
                .font("Helvetica-Bold")
                .text(
                    `Agreement Signed Date: ${new Date(agreement.signedAt).toLocaleDateString()}`,
                    50,
                    380
                );
        }

        // STATUS

        doc.fontSize(12)
            .font("Helvetica-Bold")
            .text(
                `Final Status: ${agreement.status}`,
                50,
                430
            );

        // FOOTER

        doc.fontSize(9)
            .font("Helvetica")
            .text(
                "This document is generated by the Property Leasing & Maintenance Ecosystem.",
                50,
                750,
                {
                    width: 500,
                    align: "center"
                }
            );

        doc.end();

    } catch (error) {
        console.error("Agreement PDF Error:", error);

        if (!res.headersSent) {
            res.status(500).json({
                message: error.message
            });
        }
    }
});


// ================= SIGN AGREEMENT =================

router.patch(
    "/:id/sign",
    protect,
    authorize("tenant", "landlord"),
    async (req, res) => {
        try {
            const { signature } = req.body;

            if (
                typeof signature !== "string" ||
                !signature.trim()
            ) {
                return res.status(400).json({
                    message: "Signature is required"
                });
            }

            if (signature.trim().length > 100) {
                return res.status(400).json({
                    message: "Signature cannot exceed 100 characters"
                });
            }

            const agreement = await Agreement.findById(req.params.id);

            if (!agreement) {
                return res.status(404).json({
                    message: "Agreement not found"
                });
            }

            if (agreement.status === "Cancelled") {
                return res.status(400).json({
                    message: "Cancelled agreement cannot be signed"
                });
            }

            const userId = req.user._id.toString();

            if (req.user.role === "tenant") {

                if (agreement.tenant.toString() !== userId) {
                    return res.status(403).json({
                        message: "This agreement does not belong to you"
                    });
                }

                if (agreement.tenantSignature) {
                    return res.status(400).json({
                        message: "Tenant has already signed this agreement"
                    });
                }

                agreement.tenantSignature = signature.trim();

            } else if (req.user.role === "landlord") {

                if (agreement.landlord.toString() !== userId) {
                    return res.status(403).json({
                        message: "This agreement does not belong to you"
                    });
                }

                if (agreement.landlordSignature) {
                    return res.status(400).json({
                        message: "Landlord has already signed this agreement"
                    });
                }

                agreement.landlordSignature = signature.trim();
            }

            if (
                agreement.tenantSignature &&
                agreement.landlordSignature
            ) {
                agreement.status = "Signed";
                agreement.signedAt = new Date();
            }

            await agreement.save();

            res.json({
                message: "Signature saved successfully",
                agreement
            });

        } catch (error) {
            console.error("Sign Agreement Error:", error);

            res.status(500).json({
                message: error.message
            });
        }
    }
);


module.exports = router;
