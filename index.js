'use strict';

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  Browsers
} = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const express = require('express');
const pino = require('pino');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

let sock = null;
let pairingCodeRequested = false;
let currentPairingCode = null;
let botStatus = 'iniciando';

// Ruta web básica para que Railway sepa que el servicio está vivo
app.get('/', (req, res) => {
  res.json({
    status: botStatus,
    pairingCode: currentPairingCode,
    message: 'Valeria WhatsApp Bot activo en Railway'
  });
});

// Ruta para solicitar el código de emparejamiento de 8 dígitos por HTTP
// Ejemplo: https://tu-app.railway.app/pair?phone=5491122334455
app.get('/pair', async (req, res) => {
  const phoneNumber = req.query.phone;
  if (!phoneNumber) {
    return res.status(400).json({ error: 'Falta el parámetro phone (ej: ?phone=5491122334455)' });
  }

  if (!sock) {
    return res.status(500).json({ error: 'El socket de WhatsApp aún no está listo. Intenta de nuevo en unos segundos.' });
  }

  try {
    if (!sock.authState.creds.registered) {
      // Damos un pequeño respiro antes de pedir el código
      await new Promise(resolve => setTimeout(resolve, 3000));
      const code = await sock.requestPairingCode(phoneNumber.replace(/[^0-9]/g, ''));
      currentPairingCode = code;
      return res.json({ success: true, pairingCode: code });
    } else {
      return res.json({ success: true, message: 'El bot ya está registrado y conectado.' });
    }
  } catch (error) {
    console.error('Error al generar código de emparejamiento:', error);
    return res.status(500).json({ error: error.message });
  }
});

async function startWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth_info_baileys');

  sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    auth: state,
    browser: Browsers.macOS('Chrome')
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === 'close') {
      const shouldReconnect = (lastDisconnect?.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
      botStatus = 'desconectado';
      console.log('Conexión cerrada. ¿Reconectar?:', shouldReconnect);
      if (shouldReconnect) {
        startWhatsApp();
      }
    } else if (connection === 'open') {
      botStatus = 'conectado';
      currentPairingCode = null;
      console.log('¡Valeria conectada a WhatsApp exitosamente!');
    }
  });

  // Tareas básicas: Manejador de mensajes entrantes
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const remoteJid = msg.key.remoteJid;
      const messageText = 
        msg.message.conversation || 
        msg.message.extendedTextMessage?.text || '';

      const text = messageText.trim().toLowerCase();
      if (!text) continue;

      console.log(`Mensaje recibido de ${remoteJid}: ${text}`);

      // Comandos básicos
      if (text === '/hola' || text === 'hola') {
        await sock.sendMessage(remoteJid, { text: '¡Hola! Soy Valeria, tu bot de WhatsApp funcionando en Railway. 🚀 Escribe /ayuda para ver los comandos.' });
      } else if (text === '/ayuda' || text === 'ayuda') {
        await sock.sendMessage(remoteJid, { 
          text: '📋 *Comandos disponibles de Valeria:*\n\n' +
                '• /hola - Saludo inicial\n' +
                '• /estado - Muestra el estado del bot\n' +
                '• /hora - Muestra la hora actual del servidor' 
        });
      } else if (text === '/estado') {
        await sock.sendMessage(remoteJid, { text: `🟢 Estado del bot: *${botStatus}*\n☁️ Servidor: Railway` });
      } else if (text === '/hora') {
        const now = new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
        await sock.sendMessage(remoteJid, { text: `🕒 Hora actual del servidor: ${now}` });
      }
    }
  });
}

app.listen(PORT, () => {
  console.log(`Servidor HTTP corriendo en el puerto ${PORT}`);
  startWhatsApp();
});
