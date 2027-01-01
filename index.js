const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@baileys');
const { Boom } = require('@hapi/boom');
const pino = require('pino');

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    
    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true,
        auth: state
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Conexión cerrada debido a ', lastDisconnect.error, ', reconectando:', shouldReconnect);
            if (shouldReconnect) {
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('¡Bot conectado a WhatsApp exitosamente!');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0];
        if (!m.message || m.key.fromMe) return;

        const messageContent = m.message.conversation || m.message.extendedTextMessage?.text;
        const sender = m.key.remoteJid;

        if (messageContent) {
            console.log(`Mensaje recibido de ${sender}: ${messageContent}`);

            // Respuesta automática básica
            if (messageContent.toLowerCase() === 'hola') {
                await sock.sendMessage(sender, { text: '¡Hola! Soy Valeria, tu bot de WhatsApp. ¿En qué puedo ayudarte hoy?' });
            }
        }
    });
}

connectToWhatsApp().catch(err => console.log('Error al iniciar el bot:', err));
