import express from "express";
import db from "../db.js";

const router = express.Router();

// ==========================
// Customer Management Routes
// ==========================

// Get all customers
router.get("/customers", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM customers ORDER BY id ASC");
    res.json(rows);
  } catch (err) {
    console.error("Error fetching customers:", err);
    res.status(500).json({ error: "Database error" });
  }
});

// Add new customer (return inserted row)
router.post("/customers", async (req, res) => {
  try {
    const { name, rate, phone } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ error: "Name and phone are required" });
    }

    const [result] = await db.query(
      "INSERT INTO customers (name, rate, phone) VALUES (?, ?, ?)",
      [name, rate || null, phone]
    );

    const [newCustomer] = await db.query(
      "SELECT * FROM customers WHERE id = ?",
      [result.insertId]
    );

    res.status(201).json(newCustomer[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ error: "Phone number already exists" });
    }
    console.error("Error adding customer:", err);
    res.status(500).json({ error: "Database error" });
  }
});

// Update customer (return updated row)
router.put("/customers/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, rate, phone } = req.body;

    await db.query(
      "UPDATE customers SET name = ?, rate = ?, phone = ? WHERE id = ?",
      [name, rate, phone, id]
    );

    const [updatedCustomer] = await db.query(
      "SELECT * FROM customers WHERE id = ?",
      [id]
    );

    if (updatedCustomer.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    res.json(updatedCustomer[0]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ error: "Phone number already exists" });
    }
    console.error("Error updating customer:", err);
    res.status(500).json({ error: "Database error" });
  }
});

// Delete customer (return deleted id)
router.delete("/customers/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.query("DELETE FROM customers WHERE id = ?", [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    res.json({ success: true, id: parseInt(id, 10) });
  } catch (err) {
    console.error("Error deleting customer:", err);
    res.status(500).json({ error: "Database error" });
  }
});

// Get customer balance
router.get("/customers/:id/balance", async (req, res) => {
  const customerId = req.params.id;
  try {
    const [rows] = await db.query(
      `
      SELECT SUM(notPaid) as totalDue
      FROM orders
      WHERE customer_id = ? AND delivered = 1
    `,
      [customerId]
    );

    res.json({
      totalDue: rows[0]?.totalDue || 0,
      customerId: parseInt(customerId),
    });
  } catch (err) {
    console.error("Error fetching customer balance:", err);
    res.status(500).json({ error: "Failed to fetch customer balance" });
  }
});

// 🔧 FIXED: Get customer orders with proper menu resolution
router.get("/customers/:id/orders", async (req, res) => {
  const customerId = req.params.id;
  try {
    // Updated query with better menu resolution logic
    const [rows] = await db.query(
      `
    SELECT 
  o.id, 
  DATE_FORMAT(o.date, '%Y-%m-%d') AS date,
  o.menu_id,
  o.tiffinRate, 
  o.extras, 
  o.extraRate,
  o.total, 
  o.paidAmount, 
  o.notPaid, 
  o.delivered,
  COALESCE(dm.name, dm_by_date.name, 'No menu assigned') AS menu,
  COALESCE(dm.id, dm_by_date.id) AS menu_template_id
FROM orders o
LEFT JOIN menus m_direct ON o.menu_id = m_direct.id
LEFT JOIN menu_templates dm ON m_direct.menu_template_id = dm.id
LEFT JOIN menus m_date ON m_date.date = o.date AND m_date.customer_id = o.customer_id
LEFT JOIN menu_templates dm_by_date ON m_date.menu_template_id = dm_by_date.id
WHERE o.customer_id = ?
ORDER BY o.date DESC;

    `,
      [customerId]
    );

    console.log(`📊 Found ${rows.length} orders for customer ${customerId}`);
    console.log("Sample order:", rows[0]); // Debug log

    res.json(rows);
  } catch (err) {
    console.error("Error fetching customer orders:", err);
    res.status(500).json({ error: "Failed to fetch customer orders" });
  }
});

// Get customer due amount
router.get("/customers/:id/due", async (req, res) => {
  const customerId = req.params.id;
  try {
    const [rows] = await db.query(
      `
      SELECT SUM(notPaid) as total_due
      FROM orders
      WHERE customer_id = ?
    `,
      [customerId]
    );
    res.json({ due: rows[0].total_due || 0 });
    console.log(
      "Current server timezone:",
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
    console.log("Database timezone setting needed");
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch due" });
  }
});

export default router;
