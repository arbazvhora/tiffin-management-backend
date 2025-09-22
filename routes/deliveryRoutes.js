// 🔥 FIND THIS ROUTE IN YOUR BACKEND AND REPLACE IT COMPLETELY
// This could be in routes/orderRoutes.js OR routes/deliveryRoutes.js

import express from "express";
import db from "../db.js";

const router = express.Router();

router.put("/orders/:id/delivered", async (req, res) => {
  const { id } = req.params;
  const { customer_id } = req.body;

  try {
    console.log(`📦 Processing delivery for order ${id}, customer ${customer_id}`);

    // 🔥 STEP 1: Get order and customer details BEFORE updating
    const [orderRows] = await db.query(`
      SELECT o.id, o.total, o.customer_id, o.date, o.paidAmount, o.notPaid,
             c.name, c.phone,
             COALESCE(t.name, m.menu_name, 'Menu not available') AS menu
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      LEFT JOIN menus m ON o.menu_id = m.id
      LEFT JOIN menu_templates t ON m.menu_template_id = t.id
      WHERE o.id = ?
    `, [id]);

    if (orderRows.length === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = orderRows[0];
    console.log(`📋 Found order for: ${order.name} (${order.phone})`);

    // 🔥 STEP 2: Update order as delivered
    const [result] = await db.query(
      "UPDATE orders SET delivered = 1 WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    console.log(`✅ Order ${id} marked as delivered in database`);

    // 🔥 STEP 3: Get updated due amount for this customer
    const [dueResult] = await db.query(`
      SELECT SUM(notPaid) AS due
      FROM orders
      WHERE customer_id = ? AND delivered = 1
    `, [order.customer_id]);

    const totalDue = dueResult[0]?.due || 0;
    console.log(`💰 Customer total due: ₹${totalDue}`);

    // 🔥 STEP 4: Create WhatsApp message (but don't send it)
    const dateStr = new Date().toLocaleDateString("en-GB");
    const timeStr = new Date().toLocaleTimeString("en-GB", {
      hour: '2-digit',
      minute: '2-digit'
    });
        
    const deliveryMessage = `Assalamu Alaikum ${order.name},

🍽️ Your order has been delivered successfully!

📅 Date: ${dateStr}
🕒 Time: ${timeStr}
🍛 Menu: ${order.menu}
💰 Total: ₹${order.total}

${totalDue > 0 ? `⚠️ Remaining Due: ₹${totalDue}` : '✅ All payments complete'}

JazakAllah Khair for your order! 😊

- Ghar Ka Khana Team`;

    // 🔥 STEP 5: Return SUCCESS with WhatsApp data for frontend
    const response = {
      success: true, 
      message: "Order marked as delivered",
      orderId: id,
      order: order,
      totalDue: totalDue,
      // 🔥 THIS IS THE KEY PART - WhatsApp data for frontend
      whatsappMessage: order.phone ? {
        customerName: order.name,
        phone: order.phone,
        message: deliveryMessage
      } : null
    };

    console.log(`📱 WhatsApp message prepared for: ${order.name}`);
    console.log(`🎯 Response includes WhatsApp data:`, !!response.whatsappMessage);

    res.json(response);

  } catch (err) {
    console.error("❌ Deliver update error:", err);
    res.status(500).json({ error: "Failed to mark delivered" });
  }
});

export default router;