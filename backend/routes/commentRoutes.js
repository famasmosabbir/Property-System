
const express = require("express");
const router = express.Router();

const Comment = require("../models/Comment");
const Lease = require("../models/Lease");

const { protect, authorize } = require("../middleware/authMiddleware");

// ================= ADMIN: GET ALL REVIEWS =================

router.get("/admin/all", protect, authorize("admin"), async (req, res) => {
    try {
        const comments = await Comment.find()
            .populate("tenant", "name email")
            .populate("property")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: comments.length,
            comments
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ================= PUBLIC: GET ALL REVIEWS =================
// Everyone can see reviews from all properties.

router.get("/public/all", async (req, res) => {
    try {
        const comments = await Comment.find()
            .populate("tenant", "name")
            .populate("property", "title address rent status")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: comments.length,
            comments
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ================= ADMIN: DELETE REVIEW =================

router.delete("/:id", protect, authorize("admin"), async (req, res) => {
    try {
        const comment = await Comment.findById(req.params.id);

        if (!comment) {
            return res.status(404).json({
                success: false,
                message: "Review not found."
            });
        }

        await comment.deleteOne();

        res.status(200).json({
            success: true,
            message: "Review deleted successfully."
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ================= PUBLIC: GET PROPERTY REVIEWS =================

router.get("/:propertyId", async (req, res) => {
    try {
        const comments = await Comment.find({
            property: req.params.propertyId
        })
            .populate("tenant", "name")
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: comments.length,
            comments
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ================= TENANT: POST REVIEW =================

router.post("/", protect, authorize("tenant"), async (req, res) => {
    try {
        const { propertyId, comment } = req.body;

        if (!propertyId || !comment || !comment.trim()) {
            return res.status(400).json({
                message: "Property and comment are required."
            });
        }

        if (comment.trim().length > 1000) {
            return res.status(400).json({
                message: "Comment cannot exceed 1000 characters."
            });
        }

        const lease = await Lease.findOne({
            property: propertyId,
            tenant: req.user._id,
            status: { $in: ["Active", "Completed"] }
        });

        if (!lease) {
            return res.status(403).json({
                message: "You can review only a property you have leased."
            });
        }

        const newComment = await Comment.create({
            property: propertyId,
            tenant: req.user._id,
            lease: lease._id,
            comment: comment.trim()
        });

        await newComment.populate("tenant", "name");

        res.status(201).json({
            success: true,
            message: "Review shared successfully!",
            comment: newComment
        });
    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

module.exports = router;
