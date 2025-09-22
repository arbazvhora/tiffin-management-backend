import express from "express";
import db from "../db.js";

const router = express.Router();

// =======================
// MENU TEMPLATE ROUTES
// =======================

router.get('/menu-templates', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM menu_templates ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load menu templates' });
  }
});

// GET individual menu template by ID (for CustomerHistory component)
router.get('/menu-templates/:id', async (req, res) => {
  try {
    const menuId = req.params.id;
    const [rows] = await db.query('SELECT * FROM menu_templates WHERE id = ?', [menuId]);
    
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Menu template not found' });
    }
    
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching menu template:', err);
    res.status(500).json({ error: 'Failed to fetch menu template' });
  }
});

router.post('/menu-templates', async (req, res) => {
  const { name } = req.body;
  try {
    await db.query(`INSERT INTO menu_templates (name) VALUES (?)`, [name]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add menu template' });
  }
});

// =======================
// DAILY MENUS ROUTES
// =======================

// POST /api/menus - Add customer_id
router.post('/menus', async (req, res) => {
  const { date, menu_template_id, customer_id } = req.body;
  
  if (!customer_id) {
    return res.status(400).json({ error: 'Customer ID is required' });
  }
  
  try {
    await db.query(`
      INSERT INTO menus (date, menu_template_id, customer_id)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE menu_template_id = VALUES(menu_template_id)
    `, [date, menu_template_id, customer_id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to assign menu' });
  }
});

// GET /api/menus - Add customer filtering
router.get('/menus', async (req, res) => {
  const { customer_id } = req.query;
  
  try {
    let query = `
      SELECT m.id, DATE_FORMAT(m.date, '%Y-%m-%d') AS date, 
             t.name AS menu, t.id AS template_id, m.customer_id
      FROM menus m
      JOIN menu_templates t ON m.menu_template_id = t.id
    `;
    let params = [];
    
    if (customer_id) {
      query += ` WHERE m.customer_id = ?`;
      params.push(customer_id);
    }
    
    query += ` ORDER BY m.date DESC`;
    
    const [rows] = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load menus' });
  }
});

// GET individual menu assignment by ID (for CustomerHistory component)
// This route handles requests like GET /api/menus/1, GET /api/menus/32, etc.
router.get('/menus/:id', async (req, res) => {
  try {
    const menuId = req.params.id;
    
    // Check if this is requesting a menu template directly
    // First try to find it in the menus table (daily assignments)
    const [menuRows] = await db.query(`
      SELECT m.id, DATE_FORMAT(m.date, '%Y-%m-%d') AS date, 
             t.name AS menu, t.id AS template_id, m.customer_id,
             t.title, t.description, t.menu_type
      FROM menus m
      JOIN menu_templates t ON m.menu_template_id = t.id
      WHERE m.id = ?
    `, [menuId]);
    
    if (menuRows.length > 0) {
      return res.json(menuRows[0]);
    }
    
    // If not found in menus table, try menu_templates table directly
    // (CustomerHistory might be requesting template info directly)
    const [templateRows] = await db.query(`
      SELECT id, name, title, description, menu_type
      FROM menu_templates 
      WHERE id = ?
    `, [menuId]);
    
    if (templateRows.length > 0) {
      return res.json(templateRows[0]);
    }
    
    // If still not found, return 404
    res.status(404).json({ error: 'Menu not found' });
    
  } catch (err) {
    console.error('Error fetching menu:', err);
    res.status(500).json({ error: 'Failed to fetch menu' });
  }
});

// UPDATE menu assignment
router.put('/menus/:id', async (req, res) => {
  const { date, menu_template_id, customer_id } = req.body;
  const menuId = req.params.id;
  
  try {
    const [result] = await db.query(`
      UPDATE menus 
      SET date = ?, menu_template_id = ?, customer_id = ?
      WHERE id = ?
    `, [date, menu_template_id, customer_id, menuId]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Menu assignment not found' });
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update menu assignment' });
  }
});

// DELETE menu assignment
router.delete('/menus/:id', async (req, res) => {
  const menuId = req.params.id;
  
  try {
    const [result] = await db.query('DELETE FROM menus WHERE id = ?', [menuId]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Menu assignment not found' });
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete menu assignment' });
  }
});
// Add these routes to your backend router
router.put('/menu-templates/:id', async (req, res) => {
  const { name, description, menu_type } = req.body;
  const templateId = req.params.id;
  
  try {
    const [result] = await db.query(`
      UPDATE menu_templates 
      SET name = ?, description = ?, menu_type = ?
      WHERE id = ?
    `, [name, description, menu_type, templateId]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Menu template not found' });
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update menu template' });
  }
});

router.delete('/menu-templates/:id', async (req, res) => {
  const templateId = req.params.id;
  
  try {
    const [result] = await db.query('DELETE FROM menu_templates WHERE id = ?', [templateId]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Menu template not found' });
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete menu template' });
  }
});

export default router;