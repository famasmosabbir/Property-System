
const express = require("express");
const router = express.Router();

const Cart = require("../models/Cart");
const Property = require("../models/Property");
const { protect, authorize } = require("../middleware/authMiddleware");


// ================= TENANT: ADD PROPERTY TO CART =================

router.post("/add", protect, authorize("tenant"), async (req, res) => {
    try {
        const { propertyId } = req.body;

        if (!propertyId) {
            return res.status(400).json({
                success: false,
                message: "Property ID is required"
            });
        }

        const property = await Property.findOne({
            _id: propertyId,
            status: "Available"
        });

        if (!property) {
            return res.status(404).json({
                success: false,
                message: "Property is not available"
            });
        }

        let cart = await Cart.findOne({
            tenant: req.user.id
        });

        if (!cart) {
            cart = new Cart({
                tenant: req.user.id,
                properties: []
            });
        }

        const alreadyAdded = cart.properties.some(
            id => id.toString() === propertyId
        );

        if (alreadyAdded) {
            return res.status(400).json({
                success: false,
                message: "Property is already in your cart"
            });
        }

        cart.properties.push(propertyId);
        await cart.save();

        res.status(200).json({
            success: true,
            message: "Property added to cart successfully",
            cart
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ================= TENANT: VIEW MY CART =================

router.get("/my", protect, authorize("tenant"), async (req, res) => {
    try {
        const cart = await Cart.findOne({
            tenant: req.user.id
        })
        .populate("properties")
        .populate("tenant", "name email");

        res.status(200).json({
            success: true,
            cart: cart || {
                tenant: req.user.id,
                properties: []
            },
            count: cart ? cart.properties.length : 0
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ================= TENANT: REMOVE PROPERTY FROM CART =================

router.delete("/remove/:propertyId", protect, authorize("tenant"), async (req, res) => {
    try {
        const { propertyId } = req.params;

        const cart = await Cart.findOne({
            tenant: req.user.id
        });

        if (!cart) {
            return res.status(404).json({
                success: false,
                message: "Cart not found"
            });
        }

        cart.properties = cart.properties.filter(
            id => id.toString() !== propertyId
        );

        await cart.save();

        res.status(200).json({
            success: true,
            message: "Property removed from cart",
            count: cart.properties.length
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


// ================= ADMIN: VIEW ALL TENANT CARTS =================

router.get("/admin/all", protect, authorize("admin"), async (req, res) => {
    try {
        const carts = await Cart.find()
            .populate("tenant", "name email")
            .populate("properties");

        res.status(200).json({
            success: true,
            count: carts.length,
            carts
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});


module.exports = router;
