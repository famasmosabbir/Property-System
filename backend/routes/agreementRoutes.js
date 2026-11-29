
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

    const tenantId = agreement.tenant?._id
        ? agreement.tenant._id.toString()
        : agreement.tenant?.toString();

    const landlordId = agreement.landlord?._id
        ? agreement.landlord._id.toString()
        : agreement.landlord?.toString();

    return tenantId === userId || landlordId === userId;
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
                lease.landlord?._id.toString() !== req.user._id.toString()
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

            let agreement = await Agreement.findOne({
                lease: lease._id
            });

            if (agreement) {
                return res.status(200).json({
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

            return res.status(201).json({
                message: "Lease agreement generated successfully",
                agreement
            });

        } catch (error) {
            console.error("Generate Agreement Error:", error);

            return res.status(500).json({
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

        return res.status(200).json({
            count: agreements.length,
            agreements
        });

    } catch (error) {
        console.error("Fetch Agreements Error:", error);

        return res.status(500).json({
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

        return res.status(200).json({ agreement });

    } catch (error) {
        console.error("Single Agreement Error:", error);

        return res.status(500).json({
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

        const safeFileName = String(
            agreement.agreementNumber || "Lease-Agreement"
        ).replace(/[^a-zA-Z0-9_-]/g, "_");

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${safeFileName}.pdf"`
        );

        const doc = new PDFDocument({
            size: "A4",
            margins: {
                top: 55,
                bottom: 60,
                left: 55,
                right: 55
            },
            bufferPages: true,
            autoFirstPage: true
        });

        doc.on("error", error => {
            console.error("PDF stream error:", error);
            if (!res.headersSent) {
                res.status(500).end();
            } else {
                res.end();
            }
        });

        doc.pipe(res);

        // ================= PAGE 1: AGREEMENT DETAILS =================

        doc.font("Helvetica-Bold")
            .fontSize(22)
            .fillColor("#243b64")
            .text("LEASE AGREEMENT", {
                align: "center"
            });

        doc.moveDown(1);

        doc.font("Helvetica")
            .fontSize(10)
            .fillColor("#333333")
            .text("Agreement Number: " + agreement.agreementNumber)
            .text("Created Date: " + formatDate(agreement.createdAt))
            .text("Agreement Status: " + agreement.status);

        doc.moveDown(1.5);

        // PARTIES

        doc.font("Helvetica-Bold")
            .fontSize(14)
            .fillColor("#243b64")
            .text("1. PARTIES");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(11)
            .fillColor("#222222")
            .text("Tenant: " + (agreement.tenant?.name || "N/A"))
            .text("Tenant Email: " + (agreement.tenant?.email || "N/A"))
            .text("Landlord: " + (agreement.landlord?.name || "N/A"))
            .text("Landlord Email: " + (agreement.landlord?.email || "N/A"));

        doc.moveDown(1.2);

        // PROPERTY

        doc.font("Helvetica-Bold")
            .fontSize(14)
            .fillColor("#243b64")
            .text("2. PROPERTY DETAILS");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(11)
            .fillColor("#222222")
            .text("Property: " + (agreement.property?.title || "N/A"), {
                width: 485
            })
            .text("Address: " + (agreement.property?.address || "N/A"), {
                width: 485
            });

        doc.moveDown(1.2);

        // RENT AND DATES

        doc.font("Helvetica-Bold")
            .fontSize(14)
            .fillColor("#243b64")
            .text("3. RENT AND LEASE PERIOD");

        doc.moveDown(0.5);

        doc.font("Helvetica")
            .fontSize(11)
            .fillColor("#222222")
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

        // ================= PAGE 2+: TERMS AND CONDITIONS =================
        // Terms start on a fresh page and may continue onto more pages.

        doc.addPage();

        doc.font("Helvetica-Bold")
            .fontSize(18)
            .fillColor("#243b64")
            .text("4. TERMS AND CONDITIONS", {
                align: "center"
            });

        doc.moveDown(1);

        const terms = Array.isArray(agreement.termsAndConditions)
            ? agreement.termsAndConditions
            : [];

        if (!terms.length) {
            doc.font("Helvetica")
                .fontSize(11)
                .fillColor("#222222")
                .text("No additional terms provided.", {
                    width: 485
                });
        } else {
            terms.forEach((term, index) => {
                const text = `${index + 1}. ${String(term)}`;

                doc.font("Helvetica")
                    .fontSize(11)
                    .fillColor("#222222")
                    .text(text, {
                        width: 485,
                        lineGap: 4,
                        paragraphGap: 8
                    });

                doc.moveDown(0.4);
            });
        }

        // ================= FINAL PAGE: SIGNATURES =================

        doc.addPage();

        doc.font("Helvetica-Bold")
            .fontSize(21)
            .fillColor("#243b64")
            .text("AGREEMENT SIGNATURES", {
                align: "center"
            });

        doc.moveDown(1.5);

        doc.font("Helvetica")
            .fontSize(11)
            .fillColor("#222222")
            .text("Agreement Number: " + agreement.agreementNumber)
            .text("Agreement Status: " + agreement.status);

        // TENANT SIGNATURE

        doc.font("Helvetica-Bold")
            .fontSize(13)
            .fillColor("#243b64")
            .text("TENANT SIGNATURE", 55, 220);

        doc.font("Helvetica")
            .fontSize(16)
            .fillColor("#111111")
            .text(
                agreement.tenantSignature || "Not signed yet",
                55,
                260,
                {
                    width: 210
                }
            );

        doc.moveTo(55, 315)
            .lineTo(255, 315)
            .strokeColor("#333333")
            .stroke();

        doc.font("Helvetica")
            .fontSize(10)
            .fillColor("#333333")
            .text("Tenant Acknowledgement", 55, 325);

        // LANDLORD SIGNATURE

        doc.font("Helvetica-Bold")
            .fontSize(13)
            .fillColor("#243b64")
            .text("LANDLORD SIGNATURE", 325, 220);

        doc.font("Helvetica")
            .fontSize(16)
            .fillColor("#111111")
            .text(
                agreement.landlordSignature || "Not signed yet",
                325,
                260,
                {
                    width: 210
                }
            );

        doc.moveTo(325, 315)
            .lineTo(525, 315)
            .strokeColor("#333333")
            .stroke();

        doc.font("Helvetica")
            .fontSize(10)
            .fillColor("#333333")
            .text("Landlord Acknowledgement", 325, 325);

        // SIGNED DATE

        doc.font("Helvetica-Bold")
            .fontSize(11)
            .fillColor("#222222");

        if (agreement.signedAt) {
            doc.text(
                "Agreement Signed Date: " + formatDate(agreement.signedAt),
                55,
                400
            );
        }

        // FINAL STATUS

        doc.text(
            "Final Status: " + agreement.status,
            55,
            435
        );

        // ================= FOOTERS AND PAGE NUMBERS =================

        const pageRange = doc.bufferedPageRange();

        for (
            let pageIndex = pageRange.start;
            pageIndex < pageRange.start + pageRange.count;
            pageIndex++
        ) {
            doc.switchToPage(pageIndex);

            doc.font("Helvetica")
                .fontSize(8)
                .fillColor("#777777")
                .text(
                    "Generated by Property Leasing & Maintenance Ecosystem.",
                    55,
                    780,
                    {
                        width: 485,
                        align: "center",
                        lineBreak: false
                    }
                );

            doc.text(
                `Page ${pageIndex + 1} of ${pageRange.count}`,
                55,
                795,
                {
                    width: 485,
                    align: "center",
                    lineBreak: false
                }
            );
        }

        doc.end();

    } catch (error) {
        console.error("Agreement PDF Error:", error);

        if (!res.headersSent) {
            return res.status(500).json({
                message: error.message
            });
        }

        res.end();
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

            if (
                agreement.tenantSignature &&
                agreement.landlordSignature
            ) {
                agreement.status = "Signed";
                agreement.signedAt = new Date();
            }

            await agreement.save();

            return res.status(200).json({
                success: true,
                message: "Signature saved successfully",
                agreement
            });

        } catch (error) {
            console.error("Sign Agreement Error:", error);

            return res.status(500).json({
                message: error.message
            });
        }
    }
);

module.exports = router;
