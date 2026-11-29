
const express = require("express");
const router = express.Router();

const mongoose = require("mongoose");
const Agreement = require("../models/Agreement");
const Lease = require("../models/Lease");
const { protect, authorize } = require("../middleware/authMiddleware");
const PDFDocument = require("pdfkit");

// ================= HELPER FUNCTIONS =================

function generateAgreementNumber() {
    return "AGR-" + Date.now() + "-" +
        Math.floor(1000 + Math.random() * 9000);
}

function formatDate(date) {
    if (!date) return "N/A";

    return new Date(date).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
}

function canAccessAgreement(agreement, user) {
    if (user.role === "admin") return true;

    const userId = user._id.toString();

    return (
        agreement.tenant?._id?.toString() === userId ||
        agreement.landlord?._id?.toString() === userId ||
        agreement.tenant?.toString() === userId ||
        agreement.landlord?.toString() === userId
    );
}


// ================= CREATE AGREEMENT =================

router.post(
    "/generate/:leaseId",
    protect,
    authorize("admin", "landlord"),
    async (req, res) => {
        try {
            const { leaseId } = req.params;

            if (!isValidId(leaseId)) {
                return res.status(400).json({
                    message: "Invalid lease ID"
                });
            }

            const lease = await Lease.findById(leaseId)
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

            if (!lease.property || !lease.tenant || !lease.landlord) {
                return res.status(400).json({
                    message: "Lease information is incomplete"
                });
            }

            // Check existing agreement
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
        if (!isValidId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid agreement ID"
            });
        }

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

        if (!canAccessAgreement(agreement, req.user)) {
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
        if (!isValidId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid agreement ID"
            });
        }

        const agreement = await Agreement.findById(req.params.id)
            .populate("property")
            .populate("tenant", "name email")
            .populate("landlord", "name email");

        if (!agreement) {
            return res.status(404).json({
                message: "Agreement not found"
            });
        }

        if (!canAccessAgreement(agreement, req.user)) {
            return res.status(403).json({
                message: "You cannot download this agreement"
            });
        }

        res.setHeader("Content-Type", "application/pdf");

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${agreement.agreementNumber}.pdf"`
        );

        const doc = new PDFDocument({
            size: "A4",
            margins: {
                top: 50,
                bottom: 50,
                left: 50,
                right: 50
            },
            bufferPages: true
        });

        doc.pipe(res);

        // ================= PAGE 1 =================

        doc.font("Helvetica-Bold")
            .fontSize(22)
            .text("LEASE AGREEMENT", {
                align: "center"
            });

        doc.moveDown(1);

        doc.font("Helvetica")
            .fontSize(11)
            .text("Agreement Number: " + agreement.agreementNumber)
            .text("Created Date: " + formatDate(agreement.createdAt))
            .text("Agreement Status: " + agreement.status);

        doc.moveDown(1.5);

        // PARTIES

        doc.font("Helvetica-Bold")
            .fontSize(15)
            .text("1. PARTIES");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(11)
            .text("Tenant: " + (agreement.tenant?.name || "N/A"))
            .text("Tenant Email: " + (agreement.tenant?.email || "N/A"))
            .text("Landlord: " + (agreement.landlord?.name || "N/A"))
            .text("Landlord Email: " + (agreement.landlord?.email || "N/A"));

        doc.moveDown(1.2);

        // PROPERTY DETAILS

        doc.font("Helvetica-Bold")
            .fontSize(15)
            .text("2. PROPERTY DETAILS");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(11)
            .text("Property: " + (agreement.property?.title || "N/A"))
            .text("Address: " + (agreement.property?.address || "N/A"));

        doc.moveDown(1.2);

        // RENT DETAILS

        doc.font("Helvetica-Bold")
            .fontSize(15)
            .text("3. RENT AND LEASE PERIOD");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(11)
            .text(
                "Monthly Rent: BDT " +
                Number(agreement.monthlyRent || 0).toLocaleString()
            )
            .text(
                "Security Deposit: BDT " +
                Number(agreement.securityDeposit || 0).toLocaleString()
            )
            .text("Start Date: " + formatDate(agreement.startDate))
            .text("End Date: " + formatDate(agreement.endDate));

        doc.moveDown(1.2);

        // TERMS AND CONDITIONS

        doc.font("Helvetica-Bold")
            .fontSize(15)
            .text("4. TERMS AND CONDITIONS");

        doc.moveDown(0.5);

        const terms = agreement.termsAndConditions || [];

        if (terms.length === 0) {
            doc.font("Helvetica")
                .fontSize(11)
                .text("No additional terms provided.");
        } else {
            terms.forEach((term, index) => {
                doc.font("Helvetica")
                    .fontSize(11)
                    .text(`${index + 1}. ${term}`, {
                        width: 490,
                        lineGap: 3
                    });

                doc.moveDown(0.3);
            });
        }

        // ================= SIGNATURE PAGE =================

        doc.addPage();

        doc.font("Helvetica-Bold")
            .fontSize(22)
            .text("AGREEMENT SIGNATURES", {
                align: "center"
            });

        doc.moveDown(1.5);

        doc.font("Helvetica")
            .fontSize(11)
            .text("Agreement Number: " + agreement.agreementNumber)
            .text("Agreement Status: " + agreement.status);

        // TENANT SIGNATURE

        doc.font("Helvetica-Bold")
            .fontSize(14)
            .text("TENANT SIGNATURE", 50, 200);

        doc.font("Helvetica")
            .fontSize(16)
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

        doc.font("Helvetica")
            .fontSize(10)
            .text("Tenant Acknowledgement", 50, 305);

        // LANDLORD SIGNATURE

        doc.font("Helvetica-Bold")
            .fontSize(14)
            .text("LANDLORD SIGNATURE", 320, 200);

        doc.font("Helvetica")
            .fontSize(16)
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

        doc.font("Helvetica")
            .fontSize(10)
            .text("Landlord Acknowledgement", 320, 305);

        // SIGNED DATE

        if (agreement.signedAt) {
            doc.font("Helvetica-Bold")
                .fontSize(12)
                .text(
                    "Agreement Signed Date: " +
                    formatDate(agreement.signedAt),
                    50,
                    380
                );
        }

        // FINAL STATUS

        doc.font("Helvetica-Bold")
            .fontSize(12)
            .text(
                "Final Status: " + agreement.status,
                50,
                430
            );

        // FOOTER

        doc.font("Helvetica")
            .fontSize(9)
            .text(
                "Generated by Property Leasing & Maintenance Ecosystem.",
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
            if (!isValidId(req.params.id)) {
                return res.status(400).json({
                    message: "Invalid agreement ID"
                });
            }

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

            // Both parties must sign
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
