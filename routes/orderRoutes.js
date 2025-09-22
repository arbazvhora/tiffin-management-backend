import express from "express";
import db from "../db.js";

const router = express.Router();

// =======================
// ORDER ROUTES
// =======================

router.post("/orders", async (req, res) => {
  const {
    date,
    customer_id,
    menu_id,
    tiffinRate,
    extras,
    extraRate,
    total,
    paidAmount,
    notPaid,
  } = req.body;

  if (!date || !customer_id) {
    return res.status(400).json({ error: "Date and customer_id are required" });
  }

  try {
    const [result] = await db.query(
      `
      INSERT INTO orders (
        date, customer_id, menu_id,
        tiffinRate, extras, extraRate,
        total, paidAmount, notPaid
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        date,
        customer_id,
        menu_id || null,
        tiffinRate,
        extras,
        extraRate,
        total,
        paidAmount,
        notPaid,
      ]
    );

    res.json({ success: true, orderId: result.insertId });
  } catch (err) {
    console.error("Single order insert error:", err);
    res.status(500).json({ error: err.message });
  }
});
// DELETE an order
router.delete("/orders/:id", async (req, res) => {
  const { id } = req.params;

  try {
    // Check if order exists
    const [orderRows] = await db.query("SELECT * FROM orders WHERE id = ?", [
      id,
    ]);
    if (orderRows.length === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    // Delete the order
    const [result] = await db.query("DELETE FROM orders WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(500).json({ error: "Failed to delete order" });
    }

    console.log(`Order ${id} deleted successfully`);
    res.json({ success: true, message: `Order ${id} deleted successfully` });
  } catch (err) {
    console.error("Delete order error:", err);
    res.status(500).json({ error: "Failed to delete order" });
  }
});

router.post("/orders/bulk", async (req, res) => {
  const { date, orders } = req.body;

  if (!date || !Array.isArray(orders) || orders.length === 0) {
    return res
      .status(400)
      .json({ error: "Invalid bulk data: date and orders array required" });
  }

  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    if (!order.customer_id) {
      return res.status(400).json({
        error: `Invalid order at index ${i}: customer_id is required`,
      });
    }
  }

  try {
    const values = orders.map((o) => [
      date,
      o.customer_id,
      o.menu_id || null,
      o.tiffinRate,
      o.extras || "",
      o.extraRate || 0,
      o.total,
      o.paidAmount,
      o.notPaid,
    ]);

    const [result] = await db.query(
      `
      INSERT INTO orders (
        date, customer_id, menu_id,
        tiffinRate, extras, extraRate,
        total, paidAmount, notPaid
      ) VALUES ?
    `,
      [values]
    );

    const ordersWithMenus = orders.filter((o) => o.menu_id).length;
    const ordersWithoutMenus = orders.filter((o) => !o.menu_id).length;

    console.log(`Bulk insert successful: ${result.affectedRows} orders added`);
    console.log(`   - With menus: ${ordersWithMenus}`);
    console.log(`   - Without menus: ${ordersWithoutMenus}`);

    res.json({
      success: true,
      insertedCount: result.affectedRows,
      ordersWithMenus: ordersWithMenus,
      ordersWithoutMenus: ordersWithoutMenus,
      message: `${result.affectedRows} orders added successfully (${ordersWithMenus} with menus, ${ordersWithoutMenus} without menus)`,
    });
  } catch (err) {
    console.error("Bulk insert error:", err);
    res.status(500).json({
      error: "Bulk insert failed",
      details: err.message,
    });
  }
});

router.get("/orders", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT o.*, c.name AS name, t.name AS menu
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      LEFT JOIN menus m ON o.menu_id = m.id
      LEFT JOIN menu_templates t ON m.menu_template_id = t.id
      ORDER BY o.date DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to load orders" });
  }
});

// FIXED PAYMENT ROUTE
router.put("/orders/:id/payment", async (req, res) => {
  const { id } = req.params;
  const { paidAmount } = req.body;

  if (isNaN(paidAmount) || paidAmount < 0) {
    return res.status(400).json({ error: "Invalid payment amount" });
  }

  try {
    const [rows] = await db.query(
      `
      SELECT o.total, o.paidAmount, o.notPaid, o.customer_id, c.name 
      FROM orders o 
      JOIN customers c ON o.customer_id = c.id 
      WHERE o.id = ?
    `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = rows[0];

    if (paidAmount > order.notPaid) {
      return res.status(400).json({
        error: `Payment amount Rs.${paidAmount} cannot exceed due amount Rs.${order.notPaid}`,
      });
    }

    const newTotalPaid = order.paidAmount + paidAmount;
    const newDue = order.total - newTotalPaid;

    console.log(`Payment calculation for Order ${id}:`);
    console.log(`   - Order total: Rs.${order.total}`);
    console.log(`   - Previous paid: Rs.${order.paidAmount}`);
    console.log(`   - New payment: Rs.${paidAmount}`);
    console.log(`   - New total paid: Rs.${newTotalPaid}`);
    console.log(`   - New due: Rs.${newDue}`);

    const finalDue = Math.max(0, newDue);

    await db.query(
      "UPDATE orders SET paidAmount = ?, notPaid = ? WHERE id = ?",
      [newTotalPaid, finalDue, id]
    );

    const [totalDueRows] = await db.query(
      `
      SELECT 
        SUM(notPaid) as totalDue,
        SUM(total) as totalAmount,
        SUM(paidAmount) as totalPaid
      FROM orders 
      WHERE customer_id = ?
    `,
      [order.customer_id]
    );

    const totals = totalDueRows[0] || {};
    const totalCustomerDue = Math.max(0, totals.totalDue || 0);

    console.log(`Customer ${order.name} summary:`);
    console.log(`   - Total ordered: Rs.${totals.totalAmount || 0}`);
    console.log(`   - Total paid: Rs.${totals.totalPaid || 0}`);
    console.log(`   - Total due: Rs.${totalCustomerDue}`);

    res.json({
      success: true,
      message: "Payment updated successfully",
      orderId: id,
      paymentAmount: paidAmount,
      newTotalPaid: newTotalPaid,
      orderDue: finalDue,
      totalCustomerDue: totalCustomerDue,
      customerName: order.name,
    });
  } catch (err) {
    console.error("Payment update error:", err);
    res.status(500).json({ error: "Failed to update payment" });
  }
});

// FIXED DELIVERY ROUTE - Clean WhatsApp message
router.put("/orders/:id/delivered", async (req, res) => {
  const { id } = req.params;
  const { customer_id } = req.body;

  try {
    console.log(`Processing delivery for order ${id}, customer ${customer_id}`);

    // Get order details first
    const [orderRows] = await db.query(
      `
      SELECT o.*, c.name, c.phone
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      WHERE o.id = ?
    `,
      [id]
    );

    if (orderRows.length === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    const order = orderRows[0];
    console.log(`Found order for: ${order.name} (${order.phone})`);

    // Update order as delivered
    const [result] = await db.query(
      "UPDATE orders SET delivered = 1 WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    console.log(`Order ${id} marked as delivered in database`);

    // Create CLEAN WhatsApp message (no emojis, no special formatting)
    const orderDate = new Date(order.date).toLocaleDateString("en-GB");
    const currentTime = new Date().toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const deliveryMessage = `Assalamu Alaikum ${order.name},

Your order has been delivered successfully!

Order Date: ${orderDate}
Delivery Time: ${currentTime}
Total: Rs.${order.total}

JazakAllah Khair for your order!

- Ghar Ka Khana Team`;

    // Return success response with WhatsApp data
    const response = {
      success: true,
      message: "Order marked as delivered",
      orderId: id,
      order: order,
      whatsappMessage: order.phone
        ? {
            customerName: order.name,
            phone: order.phone,
            message: deliveryMessage,
          }
        : null,
    };

    console.log(`WhatsApp message prepared for: ${order.name}`);
    console.log(`Response includes WhatsApp data:`, !!response.whatsappMessage);

    res.json(response);
  } catch (err) {
    console.error("Delivery update error:", err);
    res.status(500).json({ error: "Failed to mark delivered" });
  }
});

// Get total due amount for a customer
router.get("/customers/:id/due", async (req, res) => {
  const { id } = req.params;

  try {
    const [rows] = await db.query(
      `
      SELECT 
        SUM(notPaid) as totalDue,
        SUM(total) as totalAmount,
        SUM(paidAmount) as totalPaid,
        COUNT(*) as totalOrders
      FROM orders 
      WHERE customer_id = ?
    `,
      [id]
    );

    const data = rows[0] || {};
    const totalDue = Math.max(0, data.totalDue || 0);

    console.log(`Customer ${id} due calculation:`, {
      totalOrders: data.totalOrders || 0,
      totalAmount: data.totalAmount || 0,
      totalPaid: data.totalPaid || 0,
      totalDue: totalDue,
    });

    res.json({
      customerId: id,
      totalDue: totalDue,
      totalAmount: data.totalAmount || 0,
      totalPaid: data.totalPaid || 0,
      totalOrders: data.totalOrders || 0,
      message: `Total due: Rs.${totalDue}`,
    });
  } catch (err) {
    console.error("Error getting customer due:", err);
    res.status(500).json({ error: "Failed to get due amount" });
  }
});

// Get customer orders (for order history)
router.get("/customers/:id/orders", async (req, res) => {
  const { id } = req.params;

  try {
    const [rows] = await db.query(
      `
      SELECT 
        o.*,
        COALESCE(
          direct_menu.name,
          date_menu.name, 
          'No menu assigned'
        ) AS menu,
        COALESCE(
          direct_menu.id,
          date_menu.id
        ) AS menu_template_id
      FROM orders o
      LEFT JOIN menus direct_m ON o.menu_id = direct_m.id
      LEFT JOIN menu_templates direct_menu ON direct_m.menu_template_id = direct_menu.id
      -- Left join for date-based menu assignment (when menu is assigned by date + customer)
      LEFT JOIN menus date_m ON (date_m.date = o.date AND date_m.customer_id = o.customer_id)
      LEFT JOIN menu_templates date_menu ON date_m.menu_template_id = date_menu.id
      WHERE o.customer_id = ?
      ORDER BY o.date DESC
    `,
      [id]
    );

    console.log(`Customer ${id} orders: ${rows.length} found`);
    res.json(rows);
  } catch (err) {
    console.error("Error getting customer orders:", err);
    res.status(500).json({ error: "Failed to get customer orders" });
  }
});

// Improved backend route with customer_id validation
router.put("/orders/:id", async (req, res) => {
  const { id } = req.params;
  const {
    date,
    customer_id,
    menu_id,
    tiffinRate,
    extras,
    extraRate,
    total,
    paidAmount,
    notPaid,
    delivered,
    menu_description,
  } = req.body;

  try {
    // Validate that customer_id exists if provided
    if (customer_id) {
      const [customerCheck] = await db.query(
        "SELECT id FROM customers WHERE id = ?",
        [customer_id]
      );

      if (customerCheck.length === 0) {
        return res.status(400).json({
          error: "Invalid customer_id: Customer does not exist",
        });
      }
    }

    const [result] = await db.query(
      `UPDATE orders 
       SET date = ?, customer_id = ?, menu_id = ?, tiffinRate = ?, 
           extras = ?, extraRate = ?, total = ?, paidAmount = ?, 
           notPaid = ?, delivered = ?, menu_description = ? 
       WHERE id = ?`,
      [
        date,
        customer_id || null, // Allow null but validate if provided
        menu_id || null,
        tiffinRate,
        extras || "",
        extraRate || 0,
        total,
        paidAmount,
        notPaid,
        delivered ?? 0,
        menu_description || "Regular Tiffin",
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Order not found" });
    }

    res.json({ success: true, message: "Order updated successfully" });
  } catch (err) {
    console.error("Update order error:", err);

    // Provide more specific error messages
    if (err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        error: "Invalid customer_id: Customer does not exist",
      });
    }

    res.status(500).json({
      error: err.message || "Failed to update order",
    });
  }
});
// Add this route to your orders.js backend file

// Get orders by date and menu template
router.get("/orders/daily-overview", async (req, res) => {
  const { date, menuTemplateId } = req.query;

  if (!date || !menuTemplateId) {
    return res.status(400).json({
      error: "Date and menuTemplateId are required",
    });
  }

  try {
    const [rows] = await db.query(
      `
      SELECT 
        o.id,
        o.customer_id,
        o.date,
        o.menu_id,
        o.tiffinRate,
        o.extras,
        o.extraRate,
        o.total,
        o.paidAmount,
        o.notPaid,
        o.delivered,
        c.name as customerName,
        c.phone as customerPhone,
        c.rate as customerRate,
        mt.name as menuName
      FROM orders o
      INNER JOIN customers c ON o.customer_id = c.id
      INNER JOIN menus m ON (m.date = o.date AND m.customer_id = o.customer_id)
      INNER JOIN menu_templates mt ON m.menu_template_id = mt.id
      WHERE DATE_FORMAT(o.date, '%Y-%m-%d') = ? 
        AND mt.id = ?
      ORDER BY c.name
      `,
      [date, menuTemplateId]
    );

    console.log(
      `Found ${rows.length} orders for date ${date} and menu template ${menuTemplateId}`
    );
    res.json(rows);
  } catch (err) {
    console.error("Daily overview error:", err);
    res.status(500).json({ error: "Failed to load daily overview" });
  }
});
export default router;
