import express from "express";
import db from "../db.js";

const router = express.Router();

// ======= Reports: Daily, Range & Monthly =======

// ===== DAILY REPORT =====
router.get("/reports/daily", async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: "Date is required" });

  try {
    const [rows] = await db.query(
      `
      SELECT 
        c.id AS customer_id, 
        c.name, 
        c.phone,
        DATE_FORMAT(o.date, '%Y-%m-%d') AS date,
        o.tiffinRate, o.extras, o.extraRate, o.total, o.paidAmount, o.notPaid, o.delivered,
        COALESCE(direct_menu.name, date_menu.name, 'No menu assigned') AS menu,
        COALESCE(direct_menu.id, date_menu.id) AS menu_template_id
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      LEFT JOIN menus m_direct ON o.menu_id = m_direct.id
      LEFT JOIN menu_templates direct_menu ON m_direct.menu_template_id = direct_menu.id
      LEFT JOIN menus m_date ON m_date.date = o.date AND m_date.customer_id = o.customer_id
      LEFT JOIN menu_templates date_menu ON m_date.menu_template_id = date_menu.id
      WHERE DATE_FORMAT(o.date, '%Y-%m-%d') = ?
      ORDER BY c.name, o.date
    `,
      [date]
    );

    const map = {};
    let grandMenus = 0,
      grandPaid = 0,
      grandDue = 0;

    for (const r of rows) {
      if (!map[r.customer_id]) {
        map[r.customer_id] = {
          id: r.customer_id,
          name: r.name,
          phone: r.phone,
          orders: [],
          totalMenus: 0,
          totalPaid: 0,
          totalDue: 0,
        };
      }

      map[r.customer_id].orders.push({
        date: r.date,
        menu: r.menu,
        tiffinRate: r.tiffinRate,
        extras: r.extras,
        extraRate: r.extraRate,
        total: r.total,
        paidAmount: r.paidAmount,
        notPaid: r.notPaid,
        delivered: r.delivered,
      });

      map[r.customer_id].totalMenus += 1;
      grandMenus += 1;

      if (r.delivered) {
        map[r.customer_id].totalPaid += r.paidAmount || 0;
        map[r.customer_id].totalDue += r.notPaid || 0;

        grandPaid += r.paidAmount || 0;
        grandDue += r.notPaid || 0;
      }
    }

    res.json({ data: Object.values(map), grandMenus, grandPaid, grandDue });
  } catch (err) {
    console.error("Daily report error:", err);
    res.status(500).json({ error: "Failed to load daily report" });
  }
});

// ===== RANGE REPORT =====
router.get("/reports/range", async (req, res) => {
  const { start, end } = req.query;
  if (!start || !end)
    return res.status(400).json({ error: "Start and end are required" });

  try {
    const [rows] = await db.query(
      `
      SELECT 
        c.id AS customer_id, 
        c.name, 
        c.phone,
        DATE_FORMAT(o.date, '%Y-%m-%d') AS date,
        o.tiffinRate, o.extras, o.extraRate, o.total, o.paidAmount, o.notPaid, o.delivered,
        COALESCE(direct_menu.name, date_menu.name, 'No menu assigned') AS menu,
        COALESCE(direct_menu.id, date_menu.id) AS menu_template_id
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      LEFT JOIN menus m_direct ON o.menu_id = m_direct.id
      LEFT JOIN menu_templates direct_menu ON m_direct.menu_template_id = direct_menu.id
      LEFT JOIN menus m_date ON m_date.date = o.date AND m_date.customer_id = o.customer_id
      LEFT JOIN menu_templates date_menu ON m_date.menu_template_id = date_menu.id
      WHERE DATE(o.date) BETWEEN ? AND ?
      ORDER BY c.name, o.date
    `,
      [start, end]
    );

    const map = {};
    let grandMenus = 0,
      grandPaid = 0,
      grandDue = 0;

    for (const r of rows) {
      if (!map[r.customer_id]) {
        map[r.customer_id] = {
          id: r.customer_id,
          name: r.name,
          phone: r.phone,
          orders: [],
          totalMenus: 0,
          totalPaid: 0,
          totalDue: 0,
        };
      }

      map[r.customer_id].orders.push({
        date: r.date,
        menu: r.menu,
        tiffinRate: r.tiffinRate,
        extras: r.extras,
        extraRate: r.extraRate,
        total: r.total,
        paidAmount: r.paidAmount,
        notPaid: r.notPaid,
        delivered: r.delivered,
      });

      map[r.customer_id].totalMenus += 1;
      grandMenus += 1;

      if (r.delivered) {
        map[r.customer_id].totalPaid += r.paidAmount || 0;
        map[r.customer_id].totalDue += r.notPaid || 0;

        grandPaid += r.paidAmount || 0;
        grandDue += r.notPaid || 0;
      }
    }

    res.json({ data: Object.values(map), grandMenus, grandPaid, grandDue });
  } catch (err) {
    console.error("Range report error:", err);
    res.status(500).json({ error: "Failed to load range report" });
  }
});

// ===== MONTHLY DETAILED REPORT =====
router.get("/reports/monthly/detailed", async (req, res) => {
  const { month } = req.query;
  if (!month) return res.status(400).json({ error: "Month is required" });

  try {
    const [customers] = await db.query(`SELECT id, name, phone FROM customers`);

    const response = [];
    let grandMenus = 0,
      grandPaid = 0,
      grandDue = 0;

    for (const c of customers) {
      const [orders] = await db.query(
        `
        SELECT 
          DATE_FORMAT(o.date, '%Y-%m-%d') AS date, 
          o.tiffinRate, o.extras, o.extraRate, o.total, o.paidAmount, o.notPaid, o.delivered,
          COALESCE(direct_menu.name, date_menu.name, 'No menu assigned') AS menu,
          CASE WHEN o.paidAmount > 0 THEN DATE_FORMAT(o.date, '%d-%m-%Y') ELSE NULL END AS paymentDate
        FROM orders o
        LEFT JOIN menus m_direct ON o.menu_id = m_direct.id
        LEFT JOIN menu_templates direct_menu ON m_direct.menu_template_id = direct_menu.id
        LEFT JOIN menus m_date ON m_date.date = o.date AND m_date.customer_id = o.customer_id
        LEFT JOIN menu_templates date_menu ON m_date.menu_template_id = date_menu.id
        WHERE o.customer_id = ? AND DATE_FORMAT(o.date, '%Y-%m') = ?
        ORDER BY o.date ASC
      `,
        [c.id, month]
      );

      const totalMenus = orders.length;
      const totalPaid = orders.reduce(
        (sum, o) => sum + (o.delivered ? o.paidAmount : 0),
        0
      );
      const totalDue = orders.reduce(
        (sum, o) => sum + (o.delivered ? o.notPaid : 0),
        0
      );

      grandMenus += totalMenus;
      grandPaid += totalPaid;
      grandDue += totalDue;

      if (orders.length > 0) {
        response.push({ ...c, totalMenus, totalPaid, totalDue, orders });
      }
    }

    res.json({ data: response, grandMenus, grandPaid, grandDue });
  } catch (err) {
    console.error("Monthly detailed report error:", err);
    res.status(500).json({ error: "Failed to load detailed monthly report" });
  }
});

export default router;
