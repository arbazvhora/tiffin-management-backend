import express from "express";
import db from "../db.js";
//import { sendWhatsAppMessage } from "../services/whatsappService.js";

const router = express.Router();

// Get unpaid customers with detailed order information
router.get("/reminders/unpaid", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT c.id, c.name, c.phone, IFNULL(SUM(o.notPaid),0) AS due,
             COUNT(CASE WHEN o.delivered = 1 AND o.notPaid > 0 THEN 1 END) AS unpaid_orders
      FROM customers c
      LEFT JOIN orders o ON o.customer_id = c.id AND o.delivered = 1
      GROUP BY c.id
      HAVING due > 0
      ORDER BY due DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch unpaid customers" });
  }
});

// Get detailed customer order information with proper menu names
router.get("/reminders/customer-details/:customerId", async (req, res) => {
  try {
    const customerId = req.params.customerId;

    const [unpaidOrders] = await db.query(
      `
      SELECT 
        o.id,
        DATE_FORMAT(o.date, '%d/%m/%Y') as order_date,
        o.notPaid as due_amount,
        o.total as order_total,
        CASE 
          WHEN assigned_menu.menu_name IS NOT NULL 
          THEN assigned_menu.menu_name
          WHEN o.menu_id IS NOT NULL AND mt.name IS NOT NULL 
          THEN mt.name
          WHEN o.menu_description IS NOT NULL AND TRIM(o.menu_description) != '' 
          THEN o.menu_description
          ELSE 'Tiffin Service'
        END as menu_description,
        DATEDIFF(CURDATE(), o.date) as days_ago,
        o.menu_id,
        mt.name as template_name,
        assigned_menu.menu_name as assigned_menu_name
      FROM orders o
      LEFT JOIN menu_templates mt ON o.menu_id = mt.id
      LEFT JOIN (
        SELECT m.date, m.customer_id, t.name as menu_name
        FROM menus m
        JOIN menu_templates t ON m.menu_template_id = t.id
      ) assigned_menu ON DATE(o.date) = assigned_menu.date AND o.customer_id = assigned_menu.customer_id
      WHERE o.customer_id = ? AND o.delivered = 1 AND o.notPaid > 0
      ORDER BY o.date DESC
      LIMIT 15
    `,
      [customerId]
    );

    const [totalDue] = await db.query(
      `
      SELECT IFNULL(SUM(o.notPaid),0) AS total_due
      FROM orders o
      WHERE o.customer_id = ? AND o.delivered = 1
    `,
      [customerId]
    );

    const [lastPayment] = await db.query(
      `
      SELECT 
        DATE_FORMAT(o.date, '%d/%m/%Y') as last_payment_date,
        (o.total - o.notPaid) as last_payment_amount
      FROM orders o
      WHERE o.customer_id = ? AND o.delivered = 1 AND (o.total - o.notPaid) > 0
      ORDER BY o.date DESC
      LIMIT 1
    `,
      [customerId]
    );

    console.log(
      `Customer ${customerId} unpaid orders:`,
      unpaidOrders.map((order) => ({
        date: order.order_date,
        menu_id: order.menu_id,
        template_name: order.template_name,
        assigned_menu_name: order.assigned_menu_name,
        menu_description: order.menu_description,
        due_amount: order.due_amount,
      }))
    );

    res.json({
      unpaid_orders: unpaidOrders,
      total_due: totalDue[0]?.total_due || 0,
      last_payment: lastPayment[0] || null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch customer details" });
  }
});

// FIXED: Send WhatsApp reminders with clean message formatting
//router.post('/reminders/whatsapp', async (req, res) => {
//  console.log("Incoming WhatsApp request:", req.body);

//  const { mode, customers: selectedIds, message, includeDetails = false } = req.body;

//  try {
//    let targets = [];

//    if (mode === 'unpaid') {
//      const [rows] = await db.query(`
//        SELECT c.id, c.name, c.phone, IFNULL(SUM(o.notPaid),0) AS due
//        FROM customers c
//        LEFT JOIN orders o ON o.customer_id = c.id AND o.delivered = 1
//        GROUP BY c.id
//        HAVING due > 0
//        ORDER BY due DESC
//      `);
//      targets = rows;
//    }
//    else if (mode === 'selected') {
//      console.log("Selected IDs received:", selectedIds);
//      if (!Array.isArray(selectedIds) || !selectedIds.length) {
//        return res.status(400).json({ error: 'No customer IDs provided' });
//      }

//      const placeholders = selectedIds.map(() => '?').join(',');
//      const [rows] = await db.query(`
//        SELECT c.id, c.name, c.phone, IFNULL(SUM(o.notPaid),0) AS due
//        FROM customers c
//        LEFT JOIN orders o ON o.customer_id = c.id AND o.delivered = 1
//        WHERE c.id IN (${placeholders}) AND c.phone IS NOT NULL
//        GROUP BY c.id
//      `, selectedIds);
//      targets = rows;
//    }

//    console.log("Customers found in DB:", targets);

//    if (!targets.length) {
//      return res.json({ sent: 0, queued: 0 });
//    }

//    console.log(`Customers to send to: ${targets.length}`);

//    let sentCount = 0;
//    let queuedCount = 0;
//    let processedCount = 0;

//    for (const cust of targets) {
//      if (!cust.phone) continue;

//      let personalizedMessage = message
//        .replace(/\{name\}/g, cust.name)
//        .replace(/\{due\}/g, `Rs.${cust.due || 0}`);

//      try {
//        // Get customer order details
//        const [unpaidOrders] = await db.query(`
//          SELECT
//            DATE_FORMAT(o.date, '%d/%m/%Y') as order_date,
//            o.notPaid as due_amount,
//            o.total as order_total,
//            o.menu_id,
//            CASE
//              WHEN assigned_menu.menu_name IS NOT NULL
//              THEN assigned_menu.menu_name
//              WHEN o.menu_id IS NOT NULL AND mt.name IS NOT NULL
//              THEN mt.name
//              WHEN o.menu_description IS NOT NULL AND TRIM(o.menu_description) != ''
//              THEN o.menu_description
//              ELSE 'Tiffin Service'
//            END as menu_item,
//            DATEDIFF(CURDATE(), o.date) as days_ago,
//            assigned_menu.menu_name as assigned_menu,
//            mt.name as template_menu
//          FROM orders o
//          LEFT JOIN menu_templates mt ON o.menu_id = mt.id
//          LEFT JOIN (
//            SELECT m.date, m.customer_id, t.name as menu_name
//            FROM menus m
//            JOIN menu_templates t ON m.menu_template_id = t.id
//          ) assigned_menu ON DATE(o.date) = assigned_menu.date AND o.customer_id = assigned_menu.customer_id
//          WHERE o.customer_id = ? AND o.delivered = 1 AND o.notPaid > 0
//          ORDER BY o.date ASC
//          LIMIT 15
//        `, [cust.id]);

//        const [lastPayment] = await db.query(`
//          SELECT
//            DATE_FORMAT(o.date, '%d/%m/%Y') as payment_date,
//            (o.total - o.notPaid) as amount_paid
//          FROM orders o
//          WHERE o.customer_id = ? AND o.delivered = 1 AND (o.total - o.notPaid) > 0
//          ORDER BY o.date DESC
//          LIMIT 1
//        `, [cust.id]);

//        // Build CLEAN order details (no emojis, no asterisks)
//        let orderDetails = '';
//        let currentDue = 0;

//        if (unpaidOrders && unpaidOrders.length > 0) {
//          orderDetails += '\n\nPending Orders:\n';  // Clean heading
//          unpaidOrders.forEach((order, index) => {
//            currentDue += parseFloat(order.due_amount) || 0;
//            orderDetails += `\n${index + 1}. Date: ${order.order_date}`;
//            orderDetails += `\n   Menu: ${order.menu_item}`;
//            orderDetails += `\n   Due: Rs.${order.due_amount}`;
//            orderDetails += `\n   ${order.days_ago} days ago\n`;
//          });

//          orderDetails += `\nTotal Due Amount: Rs.${currentDue}`;
//        }

//        if (lastPayment && lastPayment[0]) {
//          orderDetails += `\n\nLast Payment: Rs.${lastPayment[0].amount_paid} on ${lastPayment[0].payment_date}`;
//        }

//        // Replace placeholders with clean details
//        personalizedMessage = personalizedMessage
//          .replace(/\{order_details\}/g, orderDetails)
//          .replace(/\{date_wise_menu\}/g, orderDetails)
//          .replace(/\{current_due\}/g, `Rs.${currentDue}`)
//          .replace(/\{grand_total\}/g, `Rs.${currentDue}`)
//          .replace(/\{last_payment\}/g, lastPayment && lastPayment[0] ?
//            `Rs.${lastPayment[0].amount_paid} on ${lastPayment[0].payment_date}` : 'No recent payments');

//        console.log(`Final message for ${cust.name}:`, personalizedMessage.substring(0, 200) + '...');

//      } catch (detailError) {
//        console.error(`Error getting details for customer ${cust.id}:`, detailError);
//      }

//      // Clean up the message (no double escaping needed)
//      personalizedMessage = personalizedMessage
//        .replace(/\*/g, '')  // Remove asterisks
//        .replace(/\n\s*\n\s*\n/g, '\n\n')  // Clean up multiple newlines
//        .trim()
//        .substring(0, 1800);  // Limit length for WhatsApp

//      try {
//        console.log(`Sending to ${cust.name} (${cust.phone})`);
//        const result = await sendWhatsAppMessage(cust.phone, personalizedMessage);

//        if (result && result.queued) {
//          queuedCount++;
//          console.log(`Message queued for ${cust.name}`);
//        } else {
//          sentCount++;
//          console.log(`Message sent immediately to ${cust.name}`);
//        }

//        processedCount++;

//        await new Promise(resolve => setTimeout(resolve, 1000));
//      } catch (sendError) {
//        console.error(`Failed to send to ${cust.name}:`, sendError);
//        queuedCount++;
//        processedCount++;
//      }
//    }

//    console.log(`Final Results: ${processedCount} processed, ${sentCount} sent immediately, ${queuedCount} queued`);

//    const response = {
//      sent: sentCount,
//      queued: queuedCount,
//      processed: processedCount
//    };

//    res.json(response);

//  } catch (err) {
//    console.error("Error processing WhatsApp request:", err);
//    res.status(500).json({ error: err.message || 'Failed to send messages' });
//  }
//});

export default router;
