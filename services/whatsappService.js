////import fs from 'fs';
////import pkg from "whatsapp-web.js"
////const { Client, LocalAuth } = pkg;

////// ================= WHATSAPP CLIENT =================
////let whatsappReady = false;
////let messageQueue = [];
////let client = null;

////// IMPROVED phone formatting with validation
////function formatPhoneForWhatsApp(number) {
////  if (!number) return null;

////  // Remove all non-digits
////  let digits = String(number).replace(/\D/g, '');

////  // Handle different Indian phone number formats
////  if (digits.length === 10) {
////    // Standard 10-digit Indian mobile (add country code)
////    digits = '91' + digits;
////  } else if (digits.length === 11 && digits.startsWith('0')) {
////    // Remove leading 0 and add country code
////    digits = '91' + digits.substring(1);
////  } else if (digits.length === 12 && digits.startsWith('91')) {
////    // Already has country code
////    digits = digits;
////  } else if (digits.length === 13 && digits.startsWith('911')) {
////    // Has extra 1, remove it
////    digits = digits.substring(1);
////  } else {
////    console.log(`⚠️ Unusual phone format: ${number} (${digits})`);
////  }

////  // Validate final format
////  if (digits.length !== 12 || !digits.startsWith('91')) {
////    console.log(`❌ Invalid phone format after processing: ${digits}`);
////    return null;
////  }

////  console.log(`📱 Formatted phone: ${number} -> ${digits}@c.us`);
////  return `${digits}@c.us`;
////}

////function logToFile(message) {
////  const logLine = `[${new Date().toLocaleString()}] ${message}\n`;
////  fs.appendFile('whatsapp-reminders.log', logLine, (err) => {
////    if (err) console.log('Failed to write log:', err);
////  });
////}

////export function initializeWhatsApp() {
////  client = new Client({
////    authStrategy: new LocalAuth(),
////    puppeteer: {
////      headless: true,
////      args: ['--no-sandbox', '--disable-setuid-sandbox']
////    }
////  });

////  client.on('qr', (qr) => {
////    console.log('📱 Scan this QR code with WhatsApp:');

////  });

////  client.on("ready", async () => {
////    whatsappReady = true;
////    console.log("✅ WhatsApp client is ready!");
////    logToFile("WhatsApp client ready");

////    // Send queued messages
////    if (messageQueue.length > 0) {
////      console.log(`📤 Processing ${messageQueue.length} queued messages...`);
////      for (const { to, body } of messageQueue) {
////        try {
////          await sendDirectMessage(to, body);
////          await new Promise(resolve => setTimeout(resolve, 2000)); // 2 second delay
////        } catch (err) {
////          console.log(`❌ Failed to send queued message to ${to}: ${err.message}`);
////        }
////      }
////      messageQueue = [];
////    }
////  });

////  client.on("auth_failure", msg => {
////    console.log("❌ WhatsApp auth failure:", msg);
////    logToFile(`Auth failure: ${msg}`);
////  });

////  client.on("disconnected", reason => {
////    whatsappReady = false;
////    console.log("⚠️ WhatsApp disconnected:", reason);
////    logToFile(`Disconnected: ${reason}`);
////  });

////  client.initialize();
////}

////// Enhanced chat initialization and sync
////async function initializeChatAndSend(chatId, body, retries = 2) {
////  try {
////    // Step 1: Try to get existing chat
////    let chat;
////    try {
////      chat = await client.getChatById(chatId);
////      console.log(`📱 Found existing chat for ${chatId}`);
////    } catch (error) {
////      console.log(`📝 No existing chat found for ${chatId}, will create new`);
////    }

////    // Step 2: Send message with proper chat context
////    const message = await client.sendMessage(chatId, body);

////    // Step 3: Force sync by sending a seen indicator
////    try {
////      await client.sendSeen(chatId);
////      console.log(`👁️ Sent seen indicator for sync`);
////    } catch (syncError) {
////      console.log(`⚠️ Sync operation failed: ${syncError.message}`);
////    }

////    // Step 4: Verify message was properly sent
////    if (message && message.id) {
////      console.log(`✅ Message sent with ID: ${message.id._serialized}`);

////      // Wait and verify message exists in chat
////      setTimeout(async () => {
////        try {
////          const sentMessage = await client.getMessageById(message.id._serialized);
////          console.log(`🔍 Message verification - ACK: ${sentMessage.ack}`);
////          logToFile(`Message ACK status: ${sentMessage.ack} for ${chatId}`);
////        } catch (verifyError) {
////          console.log(`❌ Could not verify message: ${verifyError.message}`);
////        }
////      }, 3000);
////    }

////    return { success: true, messageId: message.id._serialized, message };

////  } catch (error) {
////    console.log(`❌ Send attempt failed: ${error.message}`);

////    if (retries > 0 && !error.message.includes('not registered')) {
////      console.log(`🔄 Retrying... (${retries} attempts left)`);
////      await new Promise(resolve => setTimeout(resolve, 2000));
////      return initializeChatAndSend(chatId, body, retries - 1);
////    }

////    throw error;
////  }
////}

////// Enhanced direct message sending with better sync handling
////async function sendDirectMessage(to, body) {
////  const chatId = formatPhoneForWhatsApp(to);
////  if (!chatId) {
////    throw new Error(`Invalid phone number format: ${to}`);
////  }

////  try {
////    // Check if number exists on WhatsApp
////    console.log(`🔍 Checking if ${to} is registered...`);
////    const numberExists = await client.isRegisteredUser(chatId);
////    if (!numberExists) {
////      throw new Error(`Phone number ${to} is not registered on WhatsApp`);
////    }
////    console.log(`✅ Number ${to} is registered on WhatsApp`);

////    // Check if blocked
////    try {
////      const chat = await client.getChatById(chatId);
////      if (chat.isBlocked) {
////        throw new Error(`You are blocked by ${to}`);
////      }
////    } catch (chatError) {
////      console.log(`⚠️ Could not get chat info for ${to}: ${chatError.message}`);
////    }

////    // Use enhanced sending with sync
////    const result = await initializeChatAndSend(chatId, body);

////    console.log(`✅ Message sent successfully to ${to}`);
////    logToFile(`Message sent to ${to}: ${body.substring(0, 50)}...`);
////    return result;

////  } catch (err) {
////    console.log(`❌ Send error for ${to}: ${err.message}`);
////    logToFile(`Send error for ${to}: ${err.message}`);
////    throw err;
////  }
////}

////// Force WhatsApp sync
////export async function forceWhatsAppSync() {
////  try {
////    if (!whatsappReady || !client) {
////      console.log('❌ WhatsApp client not ready for sync');
////      return false;
////    }

////    console.log('🔄 Forcing WhatsApp sync...');

////    // Get all chats and refresh them
////    const chats = await client.getChats();
////    console.log(`📱 Found ${chats.length} chats to sync`);

////    // Force refresh by accessing recent messages (limit to 5 chats to avoid overload)
////    for (let i = 0; i < Math.min(chats.length, 5); i++) {
////      try {
////        await chats[i].fetchMessages({ limit: 1 });
////        await new Promise(resolve => setTimeout(resolve, 500));
////      } catch (e) {
////        // Ignore individual chat errors
////      }
////    }

////    console.log('✅ WhatsApp sync completed');
////    return true;

////  } catch (error) {
////    console.log(`❌ Sync failed: ${error.message}`);
////    return false;
////  }
////}

////// Main export function - enhanced with sync
////export async function sendWhatsAppMessage(to, body) {
////  try {
////    if (!whatsappReady) {
////      console.log(`📥 WhatsApp not ready. Queuing message for ${to}`);
////      messageQueue.push({ to, body });
////      logToFile(`Message queued for ${to}`);
////      return { success: true, queued: true };
////    }

////    // Force sync before sending important messages
////    await forceWhatsAppSync();

////    const result = await sendDirectMessage(to, body);
////    return { ...result, queued: false };

////  } catch (err) {
////    console.log(`❌ Failed to send message to ${to}: ${err.message}`);
////    logToFile(`Failed to send to ${to}: ${err.message}`);

////    // Queue the message if it's a temporary issue
////    if (err.message.includes('not registered')) {
////      throw err; // Don't queue if number doesn't exist
////    } else {
////      messageQueue.push({ to, body });
////      return { success: false, queued: true };
////    }
////  }
////}

////// Add debugging function
////export function getWhatsAppStatus() {
////  return {
////    ready: whatsappReady,
////    queueLength: messageQueue.length,
////    clientState: client ? client.info : null
////  };
////}

////// Function to send message with delivery confirmation
////export async function sendWithConfirmation(to, body) {
////  try {
////    const result = await sendWhatsAppMessage(to, body);

////    if (result.success && result.messageId) {
////      // Wait for delivery confirmation
////      return new Promise((resolve) => {
////        const checkDelivery = async () => {
////          try {
////            const message = await client.getMessageById(result.messageId);
////            const deliveryStatus = {
////              messageId: result.messageId,
////              ack: message.ack,
////              status: message.ack >= 2 ? 'delivered' : 'pending',
////              timestamp: message.timestamp,
////              to: to
////            };

////            console.log(`📊 Final delivery status:`, deliveryStatus);
////            logToFile(`Delivery confirmation: ${JSON.stringify(deliveryStatus)}`);

////            resolve({ ...result, deliveryStatus });
////          } catch (err) {
////            console.log(`⚠️ Could not confirm delivery: ${err.message}`);
////            resolve({ ...result, deliveryStatus: { status: 'unknown', error: err.message } });
////          }
////        };

////        // Check delivery after 8 seconds
////        setTimeout(checkDelivery, 8000);
////      });
////    }

////    return result;

////  } catch (error) {
////    throw error;
////  }
////}

//export { formatPhoneForWhatsApp, logToFile };
